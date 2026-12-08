import { Types } from 'mongoose';
import { Order, Payment, ORDER_STATUSES } from '../models/Shop';
import { Product } from '../models/Product';
import { User } from '../models/User';
import { Actor, audit } from '../lib/actor';
import { badRequest, notFound } from '../lib/errors';
import { dateFilter, numRange, paginate, ListQuery } from '../lib/paginate';
import { escapeRegex } from '../lib/format';
import { emitToUser } from '../lib/socket';

export type OrderStatus = (typeof ORDER_STATUSES)[number];

// Which status can move to which. Keeps both humans and GoalPilot honest.
const NEXT: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: ['placed', 'cancelled'],
  placed: ['packed', 'cancelled'],
  packed: ['shipped', 'placed', 'cancelled'],
  shipped: ['delivered', 'packed'],
  delivered: ['shipped'],
  cancelled: [],
};

export interface OrderSearch extends ListQuery {
  q?: string; status?: string; customer?: string; customerId?: string;
  from?: string; to?: string; minTotal?: number | string; maxTotal?: number | string; orderNo?: number | string;
}

export async function searchOrders(s: OrderSearch) {
  const f: Record<string, unknown> = {};
  if (s.status) f.status = { $in: String(s.status).split(',') };
  if (s.customerId) f.userId = new Types.ObjectId(s.customerId);
  if (s.customer) f.customerName = { $regex: escapeRegex(s.customer), $options: 'i' };
  if (s.orderNo) f.orderNo = Number(s.orderNo);
  const d = dateFilter(s.from, s.to);
  if (d) f.createdAt = d;
  const t = numRange(s.minTotal, s.maxTotal);
  if (t) f.total = t;
  if (s.q) {
    const n = Number(String(s.q).replace('#', ''));
    f.$or = [{ customerName: { $regex: escapeRegex(s.q), $options: 'i' } }, ...(n ? [{ orderNo: n }] : [])];
  }
  return paginate(Order, f, s);
}

/** Find by Mongo id or by order number (1042 or "#1042"). */
export async function findOrder(idOrNo: string | number) {
  const str = String(idOrNo).replace('#', '').trim();
  const order = Types.ObjectId.isValid(str) && str.length === 24
    ? await Order.findById(str)
    : await Order.findOne({ orderNo: Number(str) });
  if (!order) throw notFound(`Order ${idOrNo}`);
  return order;
}

export async function getOrderDetail(idOrNo: string | number) {
  const order = await findOrder(idOrNo);
  const [payment, customer] = await Promise.all([
    order.paymentId ? Payment.findById(order.paymentId).lean() : null,
    User.findById(order.userId).select('name email phone city blocked').lean(),
  ]);
  return { ...order.toObject(), payment, customer };
}

export async function updateOrderStatus(actor: Actor, idOrNo: string | number, status: OrderStatus, note?: string) {
  const order = await findOrder(idOrNo);
  const from = order.status as OrderStatus;
  if (from === status) return order.toObject();
  if (!NEXT[from].includes(status)) throw badRequest(`Cannot move order #${order.orderNo} from "${from}" to "${status}"`);
  if (status === 'cancelled') return cancelOrder(actor, idOrNo, note);
  order.status = status;
  order.statusHistory.push({ status, at: new Date(), by: actor.name, note });
  await order.save();
  await audit(actor, {
    action: 'order.updateStatus', targetType: 'order', targetId: String(order._id), targetLabel: `#${order.orderNo}`,
    before: { status: from }, after: { status }, undoable: true,
  });
  emitToUser(String(order.userId), 'order:update', { orderNo: order.orderNo, status });
  return order.toObject();
}

export async function cancelOrder(actor: Actor, idOrNo: string | number, reason?: string) {
  const order = await findOrder(idOrNo);
  if (!['pending_payment', 'placed', 'packed'].includes(order.status)) {
    throw badRequest(`Order #${order.orderNo} is ${order.status} and cannot be cancelled`);
  }
  const before = order.status;
  // Put items back in stock
  for (const it of order.items) {
    await Product.updateOne({ _id: it.productId }, { $inc: { stock: it.qty ?? 0, soldCount: -(it.qty ?? 0) } });
  }
  order.status = 'cancelled';
  order.statusHistory.push({ status: 'cancelled', at: new Date(), by: actor.name, note: reason });
  await order.save();
  await audit(actor, {
    action: 'order.cancel', targetType: 'order', targetId: String(order._id), targetLabel: `#${order.orderNo}`,
    before: { status: before }, after: { status: 'cancelled', reason },
  });
  emitToUser(String(order.userId), 'order:update', { orderNo: order.orderNo, status: 'cancelled' });
  return order.toObject();
}

export async function addOrderNote(actor: Actor, idOrNo: string, text: string) {
  const order = await findOrder(idOrNo);
  order.notes.push({ text, by: actor.name, at: new Date() });
  await order.save();
  await audit(actor, { action: 'order.note', targetType: 'order', targetId: String(order._id), targetLabel: `#${order.orderNo}`, after: { text } });
  return order.toObject();
}
