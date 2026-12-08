// Staff admin API. Every route checks the permission on the server.
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { ah, badRequest, notFound, forbidden } from '../lib/errors';
import { can, Permission } from '../lib/rbac';
import { parse } from '../lib/validate';
import { actorOf, requireAdmin, requirePerm } from '../middleware/auth';
import { audit } from '../lib/actor';
import { paginate, toCSV, dateFilter } from '../lib/paginate';
import { tablePDF, rs } from '../lib/pdf';
import { ADMIN_ROLES, ROLE_PERMISSIONS, REFUND_LIMIT, type Role } from '../lib/rbac';
import { User } from '../models/User';
import { Review, Refund, MockEmail, Order } from '../models/Shop';
import { Product } from '../models/Product';
import { AuditLog, GoalRun, getSettings, Setting } from '../models/System';
import { sellerDashboard, sellerOrders } from '../modules/seller.service';
import * as banners from '../modules/banners.service';
import * as orders from '../modules/orders.service';
import * as payments from '../modules/payments.service';
import * as refunds from '../modules/refunds.service';
import * as products from '../modules/products.service';
import * as customers from '../modules/customers.service';
import * as coupons from '../modules/coupons.service';
import * as reports from '../modules/reports.service';
import { refreshRating } from '../modules/shop.service';
import { undoAudit } from '../modules/undo.service';
import { escapeRegex } from '../lib/format';
import { cacheGet, cacheSet } from '../lib/redis';

export const adminRouter = Router();
adminRouter.use(requireAdmin);

const q = (req: any) => req.query as Record<string, any>;

// ---------- dashboard ----------
// Heavy numbers are cached for 20 seconds (Redis or memory).
async function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const hit = await cacheGet(key);
  if (hit) return JSON.parse(hit);
  const v = await fn();
  await cacheSet(key, JSON.stringify(v), 20);
  return v;
}
adminRouter.get('/dashboard', requirePerm('dashboard.read'), ah(async (_req, res) => res.json(await cached('stats:dashboard', reports.dashboard))));
adminRouter.get('/notifications', ah(async (_req, res) => res.json({ items: await reports.notifications() })));

// ---------- orders ----------
adminRouter.get('/orders', requirePerm('order.read'), ah(async (req, res) => res.json(await orders.searchOrders(q(req)))));
adminRouter.get('/orders/:id', requirePerm('order.read'), ah(async (req, res) => res.json(await orders.getOrderDetail(req.params.id))));
adminRouter.patch('/orders/:id/status', requirePerm('order.update'), ah(async (req, res) => {
  const b = parse(z.object({ status: z.enum(['pending_payment', 'placed', 'packed', 'shipped', 'delivered', 'cancelled']), note: z.string().optional() }), req.body);
  if (b.status === 'cancelled') throw badRequest('Use the Cancel action to cancel an order');
  res.json(await orders.updateOrderStatus(actorOf(req), req.params.id, b.status, b.note));
}));
adminRouter.post('/orders/:id/cancel', requirePerm('order.cancel'), ah(async (req, res) => {
  res.json(await orders.cancelOrder(actorOf(req), req.params.id, req.body?.reason));
}));
adminRouter.post('/orders/:id/notes', requirePerm('order.update'), ah(async (req, res) => {
  const b = parse(z.object({ text: z.string().min(1).max(500) }), req.body);
  res.json(await orders.addOrderNote(actorOf(req), req.params.id, b.text));
}));
adminRouter.post('/orders/:id/resend-invoice', requirePerm('order.update'), ah(async (req, res) => {
  const o = await orders.findOrder(req.params.id);
  const mail = await customers.sendEmail(actorOf(req), { customerId: String(o.userId), template: 'custom', subject: `Invoice for order #${o.orderNo}`, body: `Hi,\n\nYour invoice for order #${o.orderNo} (total ${rs(o.total ?? 0)}) is attached.\n\nThanks!` });
  res.json(mail);
}));

// ---------- payments ----------
adminRouter.get('/payments', requirePerm('payment.read'), ah(async (req, res) => res.json(await payments.searchPayments(q(req)))));
adminRouter.get('/payments/:id', requirePerm('payment.read'), ah(async (req, res) => res.json(await payments.getPayment(req.params.id))));
adminRouter.post('/payments/:id/retry', requirePerm('payment.retry'), ah(async (req, res) => {
  const gateway = req.body?.gateway === 'backup' ? 'backup' : 'primary';
  try {
    res.json(await payments.retryPayment(actorOf(req), req.params.id, gateway));
  } catch (e: any) {
    if (e.transient) throw badRequest(`${e.message}. Try the backup gateway.`);
    throw e;
  }
}));

// ---------- refunds ----------
adminRouter.get('/refunds', requirePerm('refund.read'), ah(async (req, res) => res.json(await refunds.searchRefunds(q(req)))));
adminRouter.post('/refunds', requirePerm('refund.create'), ah(async (req, res) => {
  const b = parse(z.object({ orderId: z.union([z.string(), z.number()]), amount: z.number().positive().optional(), reason: z.string().optional() }), req.body);
  res.status(201).json(await refunds.createRefund(actorOf(req), b));
}));
adminRouter.get('/refunds/:id', requirePerm('refund.read'), ah(async (req, res) => res.json(await refunds.getRefundDetail(req.params.id))));
adminRouter.patch('/refunds/:id', requirePerm('refund.create'), ah(async (req, res) => {
  const b = parse(z.object({ decision: z.enum(['approve', 'reject']), note: z.string().max(500).optional() }), req.body);
  res.json(await refunds.decideRefund(actorOf(req), req.params.id, b.decision, b.note));
}));

// ---------- products ----------
const productBody = z.object({
  name: z.string().min(2), brand: z.string().min(1), category: z.string().min(2), description: z.string().optional(),
  price: z.number().positive(), mrp: z.number().positive().optional(), stock: z.number().int().min(0), images: z.array(z.string()).optional(),
  specs: z.record(z.any()).optional(), featured: z.boolean().optional(), active: z.boolean().optional(),
});
adminRouter.get('/products', requirePerm('product.read'), ah(async (req, res) => res.json(await products.searchProducts({ ...q(req), includeInactive: q(req).active !== 'true' }))));
adminRouter.get('/products/:id', requirePerm('product.read'), ah(async (req, res) => res.json((await products.getProduct(req.params.id)).toObject())));
adminRouter.post('/products', requirePerm('product.update'), ah(async (req, res) => res.status(201).json(await products.createProduct(actorOf(req), parse(productBody, req.body)))));
adminRouter.patch('/products/:id', requirePerm('product.update'), ah(async (req, res) => res.json(await products.updateProduct(actorOf(req), req.params.id, parse(productBody.partial(), req.body)))));
adminRouter.delete('/products/:id', requirePerm('product.delete'), ah(async (req, res) => res.json(await products.deleteProduct(actorOf(req), req.params.id))));
adminRouter.post('/products/bulk-price', requirePerm('product.update'), ah(async (req, res) => {
  const b = parse(z.object({ productIds: z.array(z.string()).min(1), percent: z.number().optional(), amount: z.number().optional(), setPrice: z.number().positive().optional(), until: z.string().optional() }), req.body);
  res.json(await products.bulkUpdatePrice(actorOf(req), b));
}));
adminRouter.post('/products/bulk-stock', requirePerm('product.update'), ah(async (req, res) => {
  const b = parse(z.object({ productIds: z.array(z.string()).min(1), set: z.number().int().min(0).optional(), add: z.number().int().optional() }), req.body);
  res.json(await products.bulkUpdateStock(actorOf(req), b));
}));

// ---------- customers ----------
adminRouter.get('/customers', requirePerm('customer.read'), ah(async (req, res) => res.json(await customers.searchCustomers(q(req)))));
adminRouter.get('/customers/:id', requirePerm('customer.read'), ah(async (req, res) => res.json(await customers.getCustomer(req.params.id))));
adminRouter.patch('/customers/:id/block', requirePerm('customer.block'), ah(async (req, res) => {
  const b = parse(z.object({ blocked: z.boolean() }), req.body);
  res.json(await customers.setBlocked(actorOf(req), req.params.id, b.blocked));
}));
adminRouter.post('/customers/:id/email', requirePerm('customer.contact'), ah(async (req, res) => {
  const b = parse(z.object({ template: z.string().optional(), subject: z.string().optional(), body: z.string().optional(), coupon: z.string().optional() }), req.body);
  res.json(await customers.sendEmail(actorOf(req), { customerId: req.params.id, ...b }));
}));
adminRouter.get('/emails', requirePerm('customer.read'), ah(async (req, res) => res.json(await paginate(MockEmail, {}, q(req)))));

// ---------- sellers ----------
adminRouter.get('/sellers', requirePerm('customer.read'), ah(async (_req, res) => {
  const sellers = await User.find({ role: 'seller' }).select('name email city seller blocked createdAt').lean();
  const prods = await Product.find({ sellerId: { $in: sellers.map((s) => s._id) } }).select('sellerId soldCount price stock').lean();
  const items = sellers.map((s) => {
    const mine = prods.filter((p) => String(p.sellerId) === String(s._id));
    return { ...s, products: mine.length, unitsSold: mine.reduce((a, p) => a + (p.soldCount ?? 0), 0), stockValue: mine.reduce((a, p) => a + p.price * p.stock, 0) };
  });
  res.json({ items, total: items.length, page: 1, pages: 1 });
}));
adminRouter.get('/sellers/:id', requirePerm('customer.read'), ah(async (req, res) => {
  const s = await User.findOne({ _id: req.params.id, role: 'seller' }).select('-passwordHash -cards -wishlist').lean();
  if (!s) throw notFound('Seller');
  const [stats, prods, recent] = await Promise.all([
    sellerDashboard(String(s._id)),
    Product.find({ sellerId: s._id }).select('name slug images price mrp stock soldCount rating reviewCount active category').sort('-soldCount').lean(),
    sellerOrders(String(s._id), { limit: 8 }),
  ]);
  res.json({ seller: s, stats, products: prods, recentOrders: recent.items, orderCount: recent.total });
}));
adminRouter.patch('/sellers/:id/block', requirePerm('customer.block'), ah(async (req, res) => {
  const b = parse(z.object({ blocked: z.boolean() }), req.body);
  const s = await User.findOne({ _id: req.params.id, role: 'seller' });
  if (!s) throw notFound('Seller');
  const before = { blocked: s.blocked };
  s.blocked = b.blocked;
  await s.save();
  // A blocked seller's products leave the store; unblocking does not auto-relist (the seller decides).
  if (b.blocked) await Product.updateMany({ sellerId: s._id }, { $set: { active: false } });
  await audit(actorOf(req), { action: b.blocked ? 'seller.block' : 'seller.unblock', targetType: 'user', targetId: String(s._id), targetLabel: s.seller?.storeName ?? s.email, before, after: b });
  res.json({ id: String(s._id), blocked: s.blocked });
}));

// ---------- store banners (top carousel), Admin + Manager ----------
const bannerBody = z.object({
  kicker: z.string().max(40).optional(),
  title: z.string().trim().min(2, 'Add a headline').max(70, 'Keep the headline under 70 characters'),
  text: z.string().max(160, 'Keep the text under 160 characters').optional(),
  buttonText: z.string().max(30).optional(),
  link: z.string().max(300).refine((v) => !v || v.startsWith('/') || /^https:\/\//.test(v), 'Link must start with / (a store page) or https://').optional(),
  theme: z.enum(banners.BANNER_THEMES).optional(),
  layout: z.enum(['split', 'image']).optional(),
  image: z.string().max(500).optional(),
  category: z.string().max(30).optional(),
  productSlug: z.string().max(120).optional(),
  active: z.boolean().optional(),
  startsAt: z.string().nullable().optional(),
  endsAt: z.string().nullable().optional(),
});
adminRouter.get('/banners', requirePerm('banner.manage'), ah(async (_req, res) => res.json(await banners.allBanners())));
adminRouter.post('/banners', requirePerm('banner.manage'), ah(async (req, res) => {
  const b = parse(bannerBody, req.body);
  if (b.layout === 'image' && !b.image) throw badRequest('A full-image banner needs a picture');
  res.status(201).json(await banners.createBanner(actorOf(req), b));
}));
adminRouter.post('/banners/reorder', requirePerm('banner.manage'), ah(async (req, res) => {
  res.json(await banners.reorderBanners(actorOf(req), parse(z.object({ ids: z.array(z.string()).min(1).max(50) }), req.body).ids));
}));
adminRouter.patch('/banners/:id', requirePerm('banner.manage'), ah(async (req, res) => res.json(await banners.updateBanner(actorOf(req), req.params.id, parse(bannerBody.partial(), req.body)))));
adminRouter.delete('/banners/:id', requirePerm('banner.manage'), ah(async (req, res) => res.json(await banners.deleteBanner(actorOf(req), req.params.id))));

// ---------- coupons ----------
const couponBody = z.object({
  code: z.string().min(3).max(20), type: z.enum(['percent', 'flat']), value: z.number().positive(), minOrder: z.number().min(0).optional(),
  appliesTo: z.object({ kind: z.enum(['all', 'category', 'products']), categories: z.array(z.string()).optional(), productIds: z.array(z.string()).optional() }).optional(),
  validFrom: z.string().optional(), validTo: z.string().optional(), maxUses: z.number().int().positive().optional(),
});
adminRouter.get('/coupons', requirePerm('coupon.read'), ah(async (req, res) => res.json(await coupons.listCoupons(q(req)))));
adminRouter.post('/coupons', requirePerm('coupon.create'), ah(async (req, res) => res.status(201).json(await coupons.createCoupon(actorOf(req), parse(couponBody, req.body)))));
adminRouter.patch('/coupons/:id', requirePerm('coupon.update'), ah(async (req, res) => res.json(await coupons.updateCoupon(actorOf(req), req.params.id, parse(couponBody.partial().extend({ active: z.boolean().optional() }), req.body) as any))));
adminRouter.post('/coupons/:id/expire', requirePerm('coupon.update'), ah(async (req, res) => res.json(await coupons.expireCoupon(actorOf(req), req.params.id))));

// ---------- reviews ----------
adminRouter.get('/reviews', requirePerm('review.read'), ah(async (req, res) => {
  const f: Record<string, unknown> = {};
  if (q(req).hidden) f.hidden = q(req).hidden === 'true';
  if (q(req).maxRating) f.rating = { $lte: Number(q(req).maxRating) };
  if (q(req).q) f.$or = [{ text: { $regex: escapeRegex(q(req).q), $options: 'i' } }, { productName: { $regex: escapeRegex(q(req).q), $options: 'i' } }];
  res.json(await paginate(Review, f, q(req)));
}));
adminRouter.patch('/reviews/:id', requirePerm('review.update'), ah(async (req, res) => {
  const b = parse(z.object({ hidden: z.boolean().optional(), reply: z.string().max(1000).optional() }), req.body);
  const r = await Review.findById(req.params.id);
  if (!r) throw notFound('Review');
  const before = { hidden: r.hidden, reply: r.reply };
  Object.assign(r, b);
  await r.save();
  await refreshRating(String(r.productId));
  await audit(actorOf(req), { action: 'review.update', targetType: 'review', targetId: String(r._id), targetLabel: r.productName ?? '', before, after: b });
  res.json(r.toObject());
}));

// ---------- reports ----------
adminRouter.get('/reports/sales', requirePerm('report.read'), ah(async (req, res) => {
  const x = q(req);
  res.json(await reports.salesReport({ ...x, days: x.days ? Number(x.days) : undefined, brands: x.brands ? String(x.brands).split(',') : undefined, categories: x.categories ? String(x.categories).split(',') : undefined }));
}));
adminRouter.get('/reports/stock', requirePerm('report.read'), ah(async (req, res) => res.json(await reports.stockReport({ maxStock: q(req).maxStock !== undefined ? Number(q(req).maxStock) : undefined }))));
adminRouter.get('/reports/payments', requirePerm('report.read'), ah(async (req, res) => res.json(await reports.paymentsReport({ ...q(req), days: q(req).days ? Number(q(req).days) : undefined }))));
adminRouter.get('/reports/forecast', requirePerm('report.read'), ah(async (req, res) => res.json(await reports.forecastStock({ days: Number(q(req).days) || 7 }))));

adminRouter.get('/reports/export', requirePerm('report.export'), ah(async (req, res) => {
  const x = q(req);
  const kind = x.report ?? 'sales';
  let cols: string[] = [];
  let rows: Record<string, unknown>[] = [];
  if (kind === 'sales') {
    const r = await reports.salesReport({ ...x, days: x.days ? Number(x.days) : 30, brands: x.brands ? String(x.brands).split(',') : undefined });
    cols = ['key', 'revenue', 'units', 'orders']; rows = r.rows;
  } else if (kind === 'stock') {
    const r = await reports.stockReport();
    cols = ['name', 'brand', 'category', 'stock', 'price', 'soldCount']; rows = r.rows as any;
  } else if (kind === 'forecast') {
    const r = await reports.forecastStock({ days: Number(x.days) || 7 });
    cols = ['name', 'brand', 'stock', 'perDay', 'daysLeft']; rows = r.rows as any;
  } else if (kind === 'orders') {
    const r = await orders.searchOrders({ ...x, limit: 200 });
    cols = ['orderNo', 'customerName', 'status', 'paymentStatus', 'total', 'createdAt']; rows = r.items as any;
  } else if (kind === 'payments') {
    const r = await payments.searchPayments({ ...x, limit: 200 });
    cols = ['orderNo', 'customerName', 'amount', 'method', 'status', 'errorReason', 'createdAt']; rows = r.items as any;
  } else if (kind === 'customers') {
    const r = await customers.searchCustomers({ ...x, limit: 200 });
    cols = ['name', 'email', 'city', 'orders', 'spend', 'cancelled', 'blocked']; rows = r.items as any;
  } else if (kind === 'audit') {
    const r = await paginate(AuditLog, {}, { limit: 200, sort: '-time' });
    cols = ['time', 'actorName', 'actorType', 'action', 'targetLabel']; rows = r.items as any;
  } else throw badRequest('Unknown report');
  if (x.type === 'pdf') return tablePDF(res, `${kind} report`, cols, rows.map((r) => cols.map((c) => (r[c] instanceof Date ? (r[c] as Date).toLocaleString('en-IN') : (r[c] as any) ?? ''))));
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename=${kind}-report.csv`);
  res.send(toCSV(rows, cols));
}));

// ---------- team & roles (admin only) ----------
adminRouter.get('/users', requirePerm('user.manage'), ah(async (req, res) => {
  res.json(await paginate(User, { role: { $in: ADMIN_ROLES } }, q(req), { select: '-passwordHash' }));
}));
adminRouter.get('/users/:id', requirePerm('user.manage'), ah(async (req, res) => {
  const u = await User.findOne({ _id: req.params.id, role: { $in: ADMIN_ROLES } }).select('-passwordHash -cards -wishlist -addresses').lean();
  if (!u) throw notFound('Team member');
  const since = new Date(Date.now() - 30 * 86400000);
  const [activity, actions30d, byAction, goals] = await Promise.all([
    AuditLog.find({ actorId: String(u._id) }).sort('-time').limit(15).lean(),
    AuditLog.countDocuments({ actorId: String(u._id), time: { $gte: since } }),
    AuditLog.aggregate([{ $match: { actorId: String(u._id), time: { $gte: since } } }, { $group: { _id: '$action', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 6 }]),
    GoalRun.countDocuments({ userId: String(u._id) }),
  ]);
  const role = u.role as Role;
  res.json({
    user: u,
    permissions: ROLE_PERMISSIONS[role] ?? [],
    refundLimit: Number.isFinite(REFUND_LIMIT[role]) ? REFUND_LIMIT[role] : null,
    activity, actions30d, topActions: byAction.map((a) => ({ action: a._id, n: a.n })), goals,
    lastActive: activity[0]?.time ?? null,
  });
}));
adminRouter.post('/users', requirePerm('user.manage'), ah(async (req, res) => {
  const b = parse(z.object({ name: z.string().min(2), email: z.string().email(), role: z.enum(['viewer', 'support', 'manager', 'admin']) }), req.body);
  if (await User.exists({ email: b.email.toLowerCase() })) throw badRequest('Email already in use');
  const tempPassword = Math.random().toString(36).slice(2, 10);
  const u = await User.create({ ...b, passwordHash: await bcrypt.hash(tempPassword, 10) });
  await audit(actorOf(req), { action: 'user.invite', targetType: 'user', targetId: String(u._id), targetLabel: u.email, after: { role: b.role } });
  res.status(201).json({ id: String(u._id), email: u.email, role: u.role, tempPassword });
}));
adminRouter.patch('/users/:id', requirePerm('user.manage'), ah(async (req, res) => {
  const b = parse(z.object({ role: z.enum(['viewer', 'support', 'manager', 'admin']).optional(), blocked: z.boolean().optional() }), req.body);
  if (req.params.id === req.user!.id) throw badRequest('You cannot change your own role');
  const u = await User.findOne({ _id: req.params.id, role: { $in: ADMIN_ROLES } });
  if (!u) throw notFound('Team member');
  const before = { role: u.role, blocked: u.blocked };
  Object.assign(u, b);
  await u.save();
  await audit(actorOf(req), { action: 'user.update', targetType: 'user', targetId: String(u._id), targetLabel: u.email, before, after: b });
  res.json({ id: String(u._id), role: u.role, blocked: u.blocked });
}));

// ---------- audit log ----------
adminRouter.get('/audit', requirePerm('audit.read'), ah(async (req, res) => {
  const x = q(req);
  const f: Record<string, unknown> = {};
  if (x.actorType) f.actorType = x.actorType;
  if (x.action) f.action = { $regex: escapeRegex(x.action), $options: 'i' };
  if (x.goalRunId) f.goalRunId = x.goalRunId;
  if (x.q) f.$or = [{ targetLabel: { $regex: escapeRegex(x.q), $options: 'i' } }, { actorName: { $regex: escapeRegex(x.q), $options: 'i' } }];
  const d = dateFilter(x.from, x.to);
  if (d) f.time = d;
  res.json(await paginate(AuditLog, f, { ...x, sort: x.sort || '-time' }));
}));
adminRouter.post('/audit/:id/undo', ah(async (req, res) => {
  const e = await AuditLog.findById(req.params.id).lean();
  if (!e) throw notFound('Audit entry');
  const perm: Permission = e.action?.startsWith('order') ? 'order.update' : e.action?.startsWith('product') ? 'product.update' : e.action?.startsWith('coupon') ? 'coupon.update' : 'customer.block';
  if (!can(req.user!.role, perm)) throw forbidden(`Your role cannot undo this (needs ${perm})`);
  res.json(await undoAudit(actorOf(req), req.params.id));
}));

// ---------- settings ----------
adminRouter.get('/settings', requirePerm('settings.read'), ah(async (_req, res) => res.json(await getSettings())));
adminRouter.patch('/settings', requirePerm('settings.update'), ah(async (req, res) => {
  const b = parse(z.object({
    store: z.object({ name: z.string(), email: z.string(), phone: z.string(), address: z.string() }).partial().optional(),
    ai: z.object({ enabled: z.boolean(), model: z.string(), maxSteps: z.number().int().min(1).max(15), extraApprovalActions: z.array(z.string()) }).partial().optional(),
  }), req.body);
  const before = await getSettings();
  const set: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(b.store ?? {})) set[`store.${k}`] = v;
  for (const [k, v] of Object.entries(b.ai ?? {})) set[`ai.${k}`] = v;
  await Setting.updateOne({ _id: 'main' }, { $set: set });
  await audit(actorOf(req), { action: 'settings.update', targetType: 'settings', targetId: 'main', targetLabel: 'Settings', before, after: b });
  res.json(await getSettings());
}));

// ---------- overview counts for the admin "everything" stats page ----------
adminRouter.get('/stats', requirePerm('dashboard.read'), ah(async (_req, res) => res.json(await cached('stats:all', allStats))));

async function allStats() {
  const [customersN, sellersN, staffN, productsN, outOfStock, ordersN, refundsDone, refundsOpen, reviewsN, hiddenReviews] = await Promise.all([
    User.countDocuments({ role: 'customer' }), User.countDocuments({ role: 'seller' }), User.countDocuments({ role: { $in: ADMIN_ROLES } }),
    Product.countDocuments({ active: true }), Product.countDocuments({ active: true, stock: 0 }), Order.countDocuments({}),
    Refund.find({ status: 'done' }).select('amount').lean(), Refund.countDocuments({ status: 'requested' }),
    Review.countDocuments({}), Review.countDocuments({ hidden: true }),
  ]);
  const allOrders = await Order.find({}).select('total paymentStatus status address.city createdAt').lean();
  const paid = allOrders.filter((o) => o.paymentStatus === 'success' && o.status !== 'cancelled');
  const lifetime = paid.reduce((s, o) => s + (o.total ?? 0), 0);
  const cities: Record<string, number> = {};
  for (const o of paid) cities[o.address?.city ?? 'Other'] = (cities[o.address?.city ?? 'Other'] ?? 0) + (o.total ?? 0);
  const byCategory = await reports.salesReport({ days: 60, groupBy: 'category' });
  const byBrand = await reports.salesReport({ days: 60, groupBy: 'brand' });
  const pay = await reports.paymentsReport({ days: 30 });
  return {
    counts: { customers: customersN, sellers: sellersN, staff: staffN, products: productsN, outOfStock, orders: ordersN, refundsOpen, reviews: reviewsN, hiddenReviews },
    money: { lifetimeRevenue: Math.round(lifetime), avgOrderValue: paid.length ? Math.round(lifetime / paid.length) : 0, refunded: Math.round(refundsDone.reduce((s, r) => s + (r.amount ?? 0), 0)) },
    topCities: Object.entries(cities).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([key, revenue]) => ({ key, revenue: Math.round(revenue) })),
    byCategory: byCategory.rows, byBrand: byBrand.rows.slice(0, 10), payments: pay,
  };
}
