// Seller portal: a seller only sees and edits their own products and the orders for them.
import { Types } from 'mongoose';
import { Product } from '../models/Product';
import { Order } from '../models/Shop';
import { Actor } from '../lib/actor';
import { forbidden } from '../lib/errors';
import { addDays, escapeRegex, startOfDay, ymd } from '../lib/format';
import { dateFilter } from '../lib/paginate';
import { createProduct, getProduct, updateProduct } from './products.service';

export const COMMISSION = 0.1; // store keeps 10%

export async function sellerProductIds(sellerId: string) {
  const ps = await Product.find({ sellerId }).select('_id').lean();
  return ps.map((p) => String(p._id));
}

export async function sellerOrders(sellerId: string, q: { status?: string; page?: number; limit?: number; q?: string; from?: string; to?: string; sort?: string } = {}) {
  const ids = await sellerProductIds(sellerId);
  const idSet = new Set(ids);
  const f: Record<string, unknown> = { 'items.productId': { $in: ids.map((i) => new Types.ObjectId(i)) } };
  if (q.status) f.status = { $in: String(q.status).split(',') };
  else f.status = { $ne: 'pending_payment' }; // unpaid orders are not the seller's job yet
  if (q.q) {
    const n = Number(String(q.q).replace('#', ''));
    f.$or = [{ customerName: { $regex: escapeRegex(String(q.q)), $options: 'i' } }, { 'items.name': { $regex: escapeRegex(String(q.q)), $options: 'i' } }, ...(n ? [{ orderNo: n }] : [])];
  }
  const d = dateFilter(q.from, q.to);
  if (d) f.createdAt = d;
  const page = Math.max(1, Number(q.page) || 1);
  const limit = Math.min(100, Number(q.limit) || 20);
  const [orders, total] = await Promise.all([
    Order.find(f).sort(q.sort === 'createdAt' ? 'createdAt' : '-createdAt').skip((page - 1) * limit).limit(limit).lean(),
    Order.countDocuments(f),
  ]);
  // Only show this seller's lines of each order
  const items = orders.map((o) => {
    const mine = o.items.filter((it) => idSet.has(String(it.productId)));
    const amount = mine.reduce((s, it) => s + (it.price ?? 0) * (it.qty ?? 0), 0);
    const ageH = (Date.now() - new Date(o.createdAt!).getTime()) / 3600000;
    return {
      _id: o._id, orderNo: o.orderNo, customerName: o.customerName, status: o.status, paymentStatus: o.paymentStatus, createdAt: o.createdAt,
      items: mine, amount, city: o.address?.city, units: mine.reduce((s, it) => s + (it.qty ?? 0), 0),
      // Ship within 48 hours of the order: flag the ones running late
      late: ['placed', 'packed'].includes(o.status) && ageH > 48, ageHours: Math.round(ageH),
    };
  });
  return { items, total, page, pages: Math.max(1, Math.ceil(total / limit)) };
}

/** Counts per status for the seller's order tabs. */
export async function sellerOrderSummary(sellerId: string) {
  const ids = (await sellerProductIds(sellerId)).map((i) => new Types.ObjectId(i));
  const rows = await Order.aggregate([{ $match: { 'items.productId': { $in: ids }, status: { $ne: 'pending_payment' } } }, { $group: { _id: '$status', n: { $sum: 1 } } }]);
  const counts: Record<string, number> = { placed: 0, packed: 0, shipped: 0, delivered: 0, cancelled: 0 };
  for (const r of rows) counts[r._id] = r.n;
  const late = await Order.countDocuments({ 'items.productId': { $in: ids }, status: { $in: ['placed', 'packed'] }, createdAt: { $lt: new Date(Date.now() - 48 * 3600000) } });
  return { counts, all: Object.values(counts).reduce((a, b) => a + b, 0), late };
}

/** One order as the seller sees it: only their lines, plus the shipping address they need. */
export async function sellerOrderDetail(sellerId: string, orderNo: number) {
  const ids = await sellerProductIds(sellerId);
  const idSet = new Set(ids);
  const o = await Order.findOne({ orderNo, 'items.productId': { $in: ids.map((i) => new Types.ObjectId(i)) } }).lean();
  if (!o) throw forbidden('This order has none of your products');
  const mine = o.items.filter((it) => idSet.has(String(it.productId)));
  const prods = await Product.find({ _id: { $in: mine.map((i) => i.productId) } }).select('images slug stock').lean();
  const pmap = new Map(prods.map((p) => [String(p._id), p]));
  const amount = mine.reduce((s, it) => s + (it.price ?? 0) * (it.qty ?? 0), 0);
  return {
    _id: o._id, orderNo: o.orderNo, status: o.status, paymentStatus: o.paymentStatus, createdAt: o.createdAt, customerName: o.customerName,
    address: o.address, statusHistory: o.statusHistory,
    items: mine.map((it) => ({ ...it, image: pmap.get(String(it.productId))?.images?.[0], stockLeft: pmap.get(String(it.productId))?.stock })),
    otherSellersItems: o.items.length - mine.length,
    amount, fee: Math.round(amount * COMMISSION), earning: Math.round(amount * (1 - COMMISSION)),
  };
}

/** Earnings for a period, with weekly payouts, per-product and per-category numbers and the change vs the period before. */
export async function sellerEarnings(sellerId: string, days = 30) {
  days = [7, 30, 90].includes(days) ? days : 30;
  const products = await Product.find({ sellerId }).select('name category images price').lean();
  const pmap = new Map(products.map((p) => [String(p._id), p]));
  const now = new Date();
  const from = startOfDay(addDays(now, -(days - 1)));
  const prevFrom = addDays(from, -days);
  const orders = await Order.find({ 'items.productId': { $in: products.map((p) => p._id) }, createdAt: { $gte: prevFrom } }).lean();
  const { Refund } = await import('../models/Shop');
  const refunds = await Refund.find({ status: 'done', createdAt: { $gte: from }, 'items.productId': { $in: products.map((p) => p._id) } }).lean();

  const byDay = new Map<string, { revenue: number; orders: number }>();
  for (let d = new Date(from); d <= now; d = addDays(d, 1)) byDay.set(ymd(d), { revenue: 0, orders: 0 });
  let revenue = 0, prevRevenue = 0, units = 0, orderCount = 0, prevOrders = 0, cancelled = 0;
  const perProduct = new Map<string, { id: string; name: string; image?: string; category: string; units: number; revenue: number }>();
  const perCategory = new Map<string, number>();
  for (const o of orders) {
    const mine = o.items.filter((it) => pmap.has(String(it.productId)));
    if (!mine.length) continue;
    const amt = mine.reduce((s, it) => s + (it.price ?? 0) * (it.qty ?? 0), 0);
    const inPeriod = o.createdAt! >= from;
    if (o.status === 'cancelled') { if (inPeriod) cancelled++; continue; }
    if (o.paymentStatus !== 'success') continue;
    if (!inPeriod) { prevRevenue += amt; prevOrders++; continue; }
    revenue += amt;
    orderCount++;
    const day = byDay.get(ymd(o.createdAt!));
    if (day) { day.revenue += amt; day.orders++; }
    for (const it of mine) {
      const p = pmap.get(String(it.productId))!;
      const row = perProduct.get(String(it.productId)) ?? { id: String(it.productId), name: String(it.name), image: p.images?.[0], category: p.category, units: 0, revenue: 0 };
      row.units += it.qty ?? 0;
      row.revenue += (it.price ?? 0) * (it.qty ?? 0);
      perProduct.set(row.id, row);
      perCategory.set(p.category, (perCategory.get(p.category) ?? 0) + (it.price ?? 0) * (it.qty ?? 0));
      units += it.qty ?? 0;
    }
  }
  // Refunds on this seller's lines are taken back from earnings
  const refunded = refunds.reduce((s, r) => s + (r.items ?? []).filter((it) => pmap.has(String(it.productId))).reduce((a, it) => a + (it.price ?? 0) * (it.qty ?? 0), 0), 0);
  const fee = revenue * COMMISSION;
  const net = revenue - fee - refunded * (1 - COMMISSION);

  // Weekly payouts (Monday to Sunday). Past weeks are "paid", the running week is "upcoming".
  const weeks: { week: string; from: string; to: string; sales: number; fee: number; payout: number; orders: number; status: 'paid' | 'upcoming' }[] = [];
  const monday = (d: Date) => { const x = startOfDay(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  for (let w = monday(from); w <= now; w = addDays(w, 7)) {
    const end = addDays(w, 6);
    let sales = 0, n = 0;
    for (const [k, v] of byDay) { const d = new Date(`${k}T00:00:00`); if (d >= w && d <= end) { sales += v.revenue; n += v.orders; } }
    weeks.push({ week: `${ymd(w).slice(5)} – ${ymd(end).slice(5)}`, from: ymd(w), to: ymd(end), sales: Math.round(sales), fee: Math.round(sales * COMMISSION), payout: Math.round(sales * (1 - COMMISSION)), orders: n, status: end < startOfDay(now) ? 'paid' : 'upcoming' });
  }
  const nextPayout = addDays(monday(now), 7);
  const growth = prevRevenue ? (revenue - prevRevenue) / prevRevenue : null;
  return {
    days, commission: COMMISSION,
    revenue: Math.round(revenue), fee: Math.round(fee), refunded: Math.round(refunded), net: Math.round(net),
    orders: orderCount, units, cancelled, avgOrderValue: orderCount ? Math.round(revenue / orderCount) : 0,
    growth, prevRevenue: Math.round(prevRevenue), prevOrders,
    paidOut: weeks.filter((w) => w.status === 'paid').reduce((s, w) => s + w.payout, 0),
    pending: weeks.filter((w) => w.status === 'upcoming').reduce((s, w) => s + w.payout, 0),
    nextPayoutDate: ymd(nextPayout),
    byDay: [...byDay].map(([key, v]) => ({ key, revenue: Math.round(v.revenue), earnings: Math.round(v.revenue * (1 - COMMISSION)), orders: v.orders })),
    weeks: weeks.reverse(),
    products: [...perProduct.values()].sort((a, b) => b.revenue - a.revenue).map((p) => ({ ...p, revenue: Math.round(p.revenue), earnings: Math.round(p.revenue * (1 - COMMISSION)) })),
    categories: [...perCategory].map(([name, value]) => ({ name, value: Math.round(value) })).sort((a, b) => b.value - a.value),
  };
}

export async function sellerDashboard(sellerId: string) {
  const products = await Product.find({ sellerId }).lean();
  const idSet = new Set(products.map((p) => String(p._id)));
  const from = startOfDay(addDays(new Date(), -29));
  const orders = await Order.find({ 'items.productId': { $in: products.map((p) => p._id) }, createdAt: { $gte: from } }).lean();
  const byDay = new Map<string, number>();
  for (let d = new Date(from); d <= new Date(); d = addDays(d, 1)) byDay.set(ymd(d), 0);
  let revenue = 0;
  let units = 0;
  const perProduct = new Map<string, { name: string; units: number; revenue: number }>();
  for (const o of orders) {
    if (o.paymentStatus !== 'success' || o.status === 'cancelled') continue;
    for (const it of o.items) {
      if (!idSet.has(String(it.productId))) continue;
      const amt = (it.price ?? 0) * (it.qty ?? 0);
      revenue += amt;
      units += it.qty ?? 0;
      byDay.set(ymd(o.createdAt!), (byDay.get(ymd(o.createdAt!)) ?? 0) + amt);
      const pp = perProduct.get(String(it.productId)) ?? { name: String(it.name), units: 0, revenue: 0 };
      pp.units += it.qty ?? 0;
      pp.revenue += amt;
      perProduct.set(String(it.productId), pp);
    }
  }
  const pending = orders.filter((o) => ['placed', 'packed'].includes(o.status)).length;
  return {
    revenue: Math.round(revenue), earnings: Math.round(revenue * (1 - COMMISSION)), commission: COMMISSION, units,
    orders: orders.length, pendingToShip: pending,
    products: products.length, lowStock: products.filter((p) => p.stock <= 10).map((p) => ({ id: String(p._id), name: p.name, stock: p.stock })),
    avgRating: products.length ? Math.round((products.reduce((s, p) => s + (p.rating ?? 0), 0) / products.length) * 10) / 10 : 0,
    salesByDay: [...byDay].map(([key, revenue]) => ({ key, revenue: Math.round(revenue) })),
    topProducts: [...perProduct.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5).map((p) => ({ ...p, revenue: Math.round(p.revenue) })),
  };
}

export async function assertOwnProduct(sellerId: string, productId: string) {
  const p = await getProduct(productId);
  if (String(p.sellerId) !== sellerId) throw forbidden('This product belongs to another seller');
  return p;
}

const SELLER_FIELDS = ['name', 'description', 'price', 'mrp', 'stock', 'specs', 'images', 'active'];

export async function sellerUpdateProduct(actor: Actor, productId: string, changes: Record<string, unknown>) {
  await assertOwnProduct(actor.id, productId);
  const clean = Object.fromEntries(Object.entries(changes).filter(([k]) => SELLER_FIELDS.includes(k)));
  return updateProduct(actor, productId, clean);
}

export async function sellerCreateProduct(actor: Actor, storeName: string, data: Record<string, any>) {
  return createProduct(actor, { ...data, sellerId: actor.id, sellerName: storeName });
}
