// Seller Portal API: a seller sees only their own products and orders.
import { Router } from 'express';
import { z } from 'zod';
import { ah, HttpError } from '../lib/errors';
import { parse } from '../lib/validate';
import { actorOf, requirePerm } from '../middleware/auth';
import { User } from '../models/User';
import { Product } from '../models/Product';
import { Review } from '../models/Shop';
import { paginate } from '../lib/paginate';
import { productFilter } from '../modules/products.service';
import * as seller from '../modules/seller.service';
import { updateOrderStatus } from '../modules/orders.service';

export const sellerRouter = Router();
sellerRouter.use(requirePerm('seller.portal'));

sellerRouter.get('/dashboard', ah(async (req, res) => res.json(await seller.sellerDashboard(req.user!.id))));

sellerRouter.get('/products', ah(async (req, res) => {
  const f = { ...productFilter({ ...(req.query as any), includeInactive: true }), sellerId: req.user!.id };
  res.json(await paginate(Product, f, req.query as any));
}));

const body = z.object({
  name: z.string().min(2), category: z.string().min(2), brand: z.string().min(1), description: z.string().optional(),
  price: z.number().positive(), mrp: z.number().positive().optional(), stock: z.number().int().min(0), specs: z.record(z.any()).optional(), active: z.boolean().optional(),
  images: z.array(z.string().max(500)).max(8).optional(),
});

sellerRouter.get('/earnings', ah(async (req, res) => res.json(await seller.sellerEarnings(req.user!.id, Number((req.query as any).days) || 30))));

sellerRouter.post('/products', ah(async (req, res) => {
  const u = await User.findById(req.user!.id).lean();
  res.status(201).json(await seller.sellerCreateProduct(actorOf(req), u?.seller?.storeName ?? u?.name ?? 'Seller', parse(body, req.body)));
}));
sellerRouter.patch('/products/:id', ah(async (req, res) => res.json(await seller.sellerUpdateProduct(actorOf(req), req.params.id, parse(body.partial(), req.body)))));

sellerRouter.get('/orders', ah(async (req, res) => res.json(await seller.sellerOrders(req.user!.id, req.query as any))));
sellerRouter.get('/orders-summary', ah(async (req, res) => res.json(await seller.sellerOrderSummary(req.user!.id))));
sellerRouter.get('/orders/:orderNo', ah(async (req, res) => res.json(await seller.sellerOrderDetail(req.user!.id, Number(req.params.orderNo)))));

// Sellers move their orders forward only: placed → packed → shipped (with optional courier details)
const NEXT: Record<string, string> = { placed: 'packed', packed: 'shipped' };
async function sellerMark(req: any, orderNo: number, status: 'packed' | 'shipped', note?: string) {
  const ids = await seller.sellerProductIds(req.user!.id);
  const { Order } = await import('../models/Shop');
  const o = await Order.findOne({ orderNo, 'items.productId': { $in: ids } }).select('status').lean();
  if (!o) throw new HttpError(403, `Order #${orderNo} has none of your products`);
  if (NEXT[o.status] !== status) throw new HttpError(400, `Order #${orderNo} is ${o.status.replace('_', ' ')}, it cannot be marked ${status}`);
  return updateOrderStatus(actorOf(req), String(orderNo), status, note);
}
sellerRouter.patch('/orders/:orderNo/status', ah(async (req, res) => {
  const b = parse(z.object({ status: z.enum(['packed', 'shipped']), courier: z.string().max(60).optional(), tracking: z.string().max(60).optional() }), req.body);
  const note = b.status === 'shipped' && (b.courier || b.tracking) ? `Shipped via ${b.courier || 'courier'}${b.tracking ? `, tracking ${b.tracking}` : ''}` : undefined;
  res.json(await sellerMark(req, Number(req.params.orderNo), b.status, note));
}));
sellerRouter.post('/orders/bulk-status', ah(async (req, res) => {
  const b = parse(z.object({ ids: z.array(z.string().regex(/^[a-f0-9]{24}$/)).min(1).max(50), status: z.enum(['packed', 'shipped']) }), req.body);
  const { Order } = await import('../models/Shop');
  const nos = (await Order.find({ _id: { $in: b.ids } }).select('orderNo').lean()).map((o) => o.orderNo as number);
  const done: number[] = [];
  const failed: { orderNo: number; error: string }[] = [];
  for (const n of nos) {
    try { await sellerMark(req, n, b.status); done.push(n); } catch (e: any) { failed.push({ orderNo: n, error: e.message }); }
  }
  res.json({ done, failed });
}));

sellerRouter.get('/reviews', ah(async (req, res) => {
  const ids = await seller.sellerProductIds(req.user!.id);
  res.json(await paginate(Review, { productId: { $in: ids }, hidden: false }, req.query as any));
}));
