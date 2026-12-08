import { Router } from 'express';
import { z } from 'zod';
import { Product } from '../models/Product';
import { Order, Payment, Review, Refund } from '../models/Shop';
import { User } from '../models/User';
import { ah, notFound, badRequest } from '../lib/errors';
import { parse } from '../lib/validate';
import { cartOwner, requireAuth } from '../middleware/auth';
import { getProduct, searchProducts } from '../modules/products.service';
import * as shop from '../modules/shop.service';
import { payForOrder } from '../modules/payments.service';
import { requestRefund } from '../modules/refunds.service';
import { invoicePDF } from '../lib/pdf';
import { productSVG } from '../lib/productImage';
import { liveBanners } from '../modules/banners.service';

export const storeRouter = Router();

// ---------- catalogue (public) ----------
storeRouter.get('/banners', ah(async (_req, res) => res.json({ items: await liveBanners() })));

storeRouter.get('/products', ah(async (req, res) => {
  res.json(await searchProducts({ ...(req.query as any), limit: Number(req.query.limit) || 12 }));
}));

storeRouter.get('/products/facets', ah(async (_req, res) => {
  const all = await Product.find({ active: true }).select('category brand price').lean();
  const count = (k: 'category' | 'brand') => Object.entries(all.reduce<Record<string, number>>((m, p) => ((m[p[k]] = (m[p[k]] ?? 0) + 1), m), {})).map(([name, n]) => ({ name, count: n })).sort((a, b) => b.count - a.count);
  res.json({ categories: count('category'), brands: count('brand'), maxPrice: Math.max(0, ...all.map((p) => p.price)) });
}));

storeRouter.get('/products/:slug', ah(async (req, res) => {
  const p = await getProduct(req.params.slug);
  if (!p.active) throw notFound('Product');
  const reviews = await Review.find({ productId: p._id, hidden: false }).sort('-createdAt').limit(30).lean();
  res.json({ product: p.toObject(), reviews });
}));

storeRouter.get('/products/:id/similar', ah(async (req, res) => res.json({ items: await shop.similarProducts(req.params.id) })));
storeRouter.get('/products/:id/also-bought', ah(async (req, res) => res.json({ items: await shop.alsoBought(req.params.id) })));

storeRouter.post('/products/:id/reviews', requireAuth, ah(async (req, res) => {
  const b = parse(z.object({ rating: z.number().int().min(1).max(5), text: z.string().min(3).max(1000) }), req.body);
  res.status(201).json(await shop.addReview(req.user!.id, req.params.id, b.rating, b.text));
}));

// Generated product pictures: /api/v1/img/headphones/1.svg?t=Name
storeRouter.get('/img/:category/:variant.svg', (req, res) => {
  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(productSVG(req.params.category, Number(req.params.variant) || 1, String(req.query.t ?? '')));
});

// ---------- cart & checkout ----------
const lineSchema = z.object({ productId: z.string(), qty: z.number().int().min(0).max(10) });

// Visitors can shop before logging in: their cart is kept in MongoDB under an httpOnly gp_guest cookie.
storeRouter.get('/cart', ah(async (req, res) => res.json(await shop.getCartFor(cartOwner(req, res, false)))));
storeRouter.post('/cart', ah(async (req, res) => {
  const b = parse(z.object({ items: z.array(lineSchema), merge: z.boolean().optional() }), req.body);
  res.json(await shop.setCartItemsFor(cartOwner(req, res, true), b.items, b.merge ?? true));
}));
storeRouter.patch('/cart', ah(async (req, res) => {
  const b = parse(lineSchema, req.body);
  res.json(await shop.setCartItemsFor(cartOwner(req, res, true), [b], false));
}));
storeRouter.delete('/cart', ah(async (req, res) => res.json(await shop.setCartItemsFor(cartOwner(req, res, true), [], false))));
storeRouter.post('/cart/coupon', requireAuth, ah(async (req, res) => {
  const b = parse(z.object({ code: z.string().nullable() }), req.body);
  res.json(await shop.setCartCoupon(req.user!.id, b.code));
}));

// Indian delivery address. Phone is stored as 10 digits ("+91 98765-43210" is accepted and cleaned).
const addressSchema = z.object({
  name: z.string().trim().min(2, 'Enter the full name of the person receiving the order').max(80),
  phone: z.string().transform((v) => v.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, ''))
    .pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number (starts with 6, 7, 8 or 9)')),
  line1: z.string().trim().min(6, 'Enter house number, street and area').max(200),
  city: z.string().trim().min(2, 'Enter your town or city').max(60).refine((v) => !/\d/.test(v), 'Town or city cannot have numbers'),
  state: z.string().trim().min(2, 'Pick your state').max(60),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a 6-digit pincode'),
});

storeRouter.post('/checkout', requireAuth, ah(async (req, res) => {
  const b = parse(z.object({ address: addressSchema, method: z.enum(['card', 'upi', 'netbanking']) }), req.body);
  res.status(201).json(await shop.checkout(req.user!.id, b));
}));

storeRouter.post('/payments/:id/pay', requireAuth, ah(async (req, res) => {
  const b = parse(z.object({
    method: z.enum(['card', 'upi', 'netbanking']), cardNumber: z.string().optional(), expiry: z.string().optional(), holder: z.string().optional(),
    upiId: z.string().optional(), bank: z.string().optional(), forceFail: z.boolean().optional(), saveCard: z.boolean().optional(),
  }), req.body);
  const p = await payForOrder(req.user!.id, req.params.id, b);
  // Save only brand + last 4 (mock "saved cards")
  if (b.saveCard && b.method === 'card' && b.cardNumber && p.status === 'success') {
    const digits = b.cardNumber.replace(/\D/g, '');
    const [mm, yy] = (b.expiry ?? '12/30').split('/').map(Number);
    const brand = digits.startsWith('4') ? 'Visa' : digits.startsWith('5') ? 'Mastercard' : digits.startsWith('6') ? 'RuPay' : 'Card';
    await User.updateOne({ _id: req.user!.id, 'cards.last4': { $ne: digits.slice(-4) } }, { $push: { cards: { brand, last4: digits.slice(-4), expMonth: mm || 12, expYear: 2000 + (yy || 30), holder: b.holder } } });
  }
  res.json(p);
}));

// ---------- my account ----------
storeRouter.get('/me/orders', requireAuth, ah(async (req, res) => {
  const items = await Order.find({ userId: req.user!.id }).sort('-createdAt').limit(100).lean();
  res.json({ items });
}));

storeRouter.get('/me/orders/:id', requireAuth, ah(async (req, res) => {
  const o = await Order.findOne({ _id: req.params.id, userId: req.user!.id }).lean();
  if (!o) throw notFound('Order');
  const [payment, refunds] = await Promise.all([Payment.findById(o.paymentId).lean(), Refund.find({ orderId: o._id }).lean()]);
  res.json({ ...o, payment, refunds });
}));

storeRouter.post('/me/orders/:id/cancel', requireAuth, ah(async (req, res) => res.json(await shop.cancelMyOrder(req.user!.id, req.params.id))));

storeRouter.post('/me/orders/:id/refund-request', requireAuth, ah(async (req, res) => {
  const b = parse(z.object({
    reason: z.string().max(500).optional(),
    productIds: z.array(z.string()).max(20).optional(),
    issue: z.enum(['damaged', 'defective', 'wrong_item', 'missing_parts', 'not_as_described', 'late_delivery', 'changed_mind', 'other']).optional(),
    details: z.string().max(1000).optional(),
    photos: z.array(z.string().max(500)).max(4).optional(),
  }).refine((x) => (x.reason?.trim().length ?? 0) >= 3 || !!x.issue, { message: 'Tell us what went wrong' }), req.body);
  res.status(201).json(await requestRefund(req.user!.id, req.params.id, b));
}));

storeRouter.get('/me/orders/:id/invoice', requireAuth, ah(async (req, res) => {
  const o = await Order.findOne({ _id: req.params.id, userId: req.user!.id }).lean();
  if (!o) throw notFound('Order');
  invoicePDF(res, o);
}));

storeRouter.get('/me/payments', requireAuth, ah(async (req, res) => {
  const items = await Payment.find({ userId: req.user!.id }).sort('-createdAt').limit(100).lean();
  res.json({ items });
}));

storeRouter.get('/me/profile', requireAuth, ah(async (req, res) => {
  const u = await User.findById(req.user!.id).select('-passwordHash').lean();
  const orders = await Order.find({ userId: req.user!.id }).select('total status paymentStatus').lean();
  const spend = orders.filter((o) => o.paymentStatus === 'success' && o.status !== 'cancelled').reduce((s, o) => s + (o.total ?? 0), 0);
  res.json({ ...u, stats: { orders: orders.length, spend, delivered: orders.filter((o) => o.status === 'delivered').length } });
}));

storeRouter.post('/me/addresses', requireAuth, ah(async (req, res) => {
  const b = parse(addressSchema.extend({ label: z.string().max(20).optional() }), req.body);
  await User.updateOne({ _id: req.user!.id }, { $push: { addresses: b } });
  res.status(201).json((await User.findById(req.user!.id).select('addresses').lean())!.addresses);
}));
storeRouter.delete('/me/addresses/:id', requireAuth, ah(async (req, res) => {
  await User.updateOne({ _id: req.user!.id }, { $pull: { addresses: { _id: req.params.id } } });
  res.json((await User.findById(req.user!.id).select('addresses').lean())!.addresses);
}));

storeRouter.post('/me/cards', requireAuth, ah(async (req, res) => {
  const b = parse(z.object({ number: z.string().min(12), expiry: z.string().regex(/^\d{2}\/\d{2}$/, 'MM/YY'), holder: z.string().min(2) }), req.body);
  const digits = b.number.replace(/\D/g, '');
  if (digits.length < 12 || digits.length > 19) throw badRequest('Card number looks wrong');
  const [mm, yy] = b.expiry.split('/').map(Number);
  const brand = digits.startsWith('4') ? 'Visa' : digits.startsWith('5') ? 'Mastercard' : digits.startsWith('6') ? 'RuPay' : 'Card';
  await User.updateOne({ _id: req.user!.id }, { $push: { cards: { brand, last4: digits.slice(-4), expMonth: mm, expYear: 2000 + yy, holder: b.holder } } });
  res.status(201).json((await User.findById(req.user!.id).select('cards').lean())!.cards);
}));
storeRouter.delete('/me/cards/:id', requireAuth, ah(async (req, res) => {
  await User.updateOne({ _id: req.user!.id }, { $pull: { cards: { _id: req.params.id } } });
  res.json((await User.findById(req.user!.id).select('cards').lean())!.cards);
}));

storeRouter.get('/me/wishlist', requireAuth, ah(async (req, res) => {
  const u = await User.findById(req.user!.id).select('wishlist').lean();
  const items = await Product.find({ _id: { $in: u?.wishlist ?? [] }, active: true }).lean();
  res.json({ items });
}));
storeRouter.post('/me/wishlist/:productId', requireAuth, ah(async (req, res) => {
  await User.updateOne({ _id: req.user!.id }, { $addToSet: { wishlist: req.params.productId } });
  res.json({ ok: true });
}));
storeRouter.delete('/me/wishlist/:productId', requireAuth, ah(async (req, res) => {
  await User.updateOne({ _id: req.user!.id }, { $pull: { wishlist: req.params.productId } });
  res.json({ ok: true });
}));
