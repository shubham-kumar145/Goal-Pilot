import { Payment, Refund } from '../models/Shop';
import { Actor, audit } from '../lib/actor';
import { badRequest, forbidden, notFound } from '../lib/errors';
import { dateFilter, paginate, ListQuery } from '../lib/paginate';
import { inr } from '../lib/format';
import { REFUND_LIMIT, ROLE_LABEL } from '../lib/rbac';
import { findOrder } from './orders.service';
import { emitToUser } from '../lib/socket';

/** How much can still be refunded on this order? */
export async function refundableAmount(idOrNo: string | number) {
  const order = await findOrder(idOrNo);
  return { order, max: Math.max(0, (order.total ?? 0) - (order.refundedAmount ?? 0)) };
}

/** Server-side money limit check. Used by routes AND by GoalPilot's policy stage. */
export function checkRefundLimit(actor: Actor, amount: number): { ok: boolean; reason?: string } {
  if (actor.approvedBy) return { ok: true }; // a Manager/Admin approved this exact step
  const limit = REFUND_LIMIT[actor.role];
  if (amount <= limit) return { ok: true };
  return {
    ok: false,
    reason: `${ROLE_LABEL[actor.role]} can refund up to ${inr(limit)}; this is ${inr(amount)}. Ask a Manager.`,
  };
}

export async function createRefund(actor: Actor, input: { orderId: string | number; amount?: number; reason?: string }) {
  const { order, max } = await refundableAmount(input.orderId);
  if (order.paymentStatus !== 'success') throw badRequest(`Order #${order.orderNo} was never paid, nothing to refund`);
  const amount = input.amount ?? max;
  if (amount <= 0) throw badRequest(`Order #${order.orderNo} is already fully refunded`);
  if (amount > max) throw badRequest(`Max refundable for order #${order.orderNo} is ${inr(max)}`);
  const lim = checkRefundLimit(actor, amount);
  if (!lim.ok) throw forbidden(lim.reason);

  const before = { refundedAmount: order.refundedAmount };
  const refund = await Refund.create({
    orderId: order._id, orderNo: order.orderNo, paymentId: order.paymentId, userId: order.userId,
    customerName: order.customerName, amount, reason: input.reason || 'Refund by staff', status: 'done',
    createdBy: { actorId: actor.id, actorName: actor.name, actorType: actor.type, goalRunId: actor.goalRunId },
    decidedBy: actor.approvedBy || actor.name, decidedAt: new Date(),
  });
  order.refundedAmount = (order.refundedAmount ?? 0) + amount;
  await order.save();
  await audit(actor, {
    action: 'refund.create', targetType: 'order', targetId: String(order._id), targetLabel: `#${order.orderNo}`,
    before, after: { refundedAmount: order.refundedAmount, refund: inr(amount), approvedBy: actor.approvedBy },
  });
  emitToUser(String(order.userId), 'order:update', { orderNo: order.orderNo, refunded: amount });
  return refund.toObject();
}

export const ISSUE_LABEL: Record<string, string> = {
  damaged: 'Arrived damaged', defective: 'Not working / defective', wrong_item: 'Wrong item sent', missing_parts: 'Missing parts or accessories',
  not_as_described: 'Not as described', late_delivery: 'Delivered too late', changed_mind: 'Changed my mind', other: 'Other',
};

export async function requestRefund(
  userId: string,
  orderId: string,
  input: { reason?: string; productIds?: string[]; issue?: string; details?: string; photos?: string[] },
) {
  const order = await findOrder(orderId);
  if (String(order.userId) !== userId) throw notFound('Order');
  if (order.paymentStatus !== 'success') throw badRequest('This order was not paid');
  const open = await Refund.findOne({ orderId: order._id, status: 'requested' });
  if (open) throw badRequest('A refund request is already open for this order');
  const max = (order.total ?? 0) - (order.refundedAmount ?? 0);
  if (max <= 0) throw badRequest('Already refunded');
  // Which products have the problem? Default: the whole order.
  const picked = input.productIds?.length ? order.items.filter((it) => input.productIds!.includes(String(it.productId))) : order.items;
  if (!picked.length) throw badRequest('Pick the product that has the problem');
  const wholeOrder = picked.length === order.items.length;
  const itemsValue = picked.reduce((s, it) => s + (it.price ?? 0) * (it.qty ?? 0), 0);
  // Discounts are shared out, so a partial refund is the item value scaled to what was actually paid
  const amount = Math.min(max, Math.round(wholeOrder ? max : itemsValue * ((order.total ?? 0) / (order.subtotal || order.total || 1))));
  const issueLabel = input.issue ? ISSUE_LABEL[input.issue] ?? input.issue : '';
  const reason = (input.reason || [issueLabel, input.details].filter(Boolean).join(': ')).slice(0, 500) || 'Refund requested';
  return Refund.create({
    orderId: order._id, orderNo: order.orderNo, paymentId: order.paymentId, userId: order.userId,
    customerName: order.customerName, amount, reason, status: 'requested',
    items: picked.map((it) => ({ productId: it.productId, name: it.name, brand: it.brand, price: it.price, qty: it.qty })),
    issue: input.issue, details: input.details, photos: (input.photos ?? []).slice(0, 4),
    createdBy: { actorId: userId, actorName: order.customerName, actorType: 'human' },
  });
}

/** Everything staff need to judge a refund: the order, the problem products (with pictures), payment and history. */
export async function getRefundDetail(id: string) {
  const r = await Refund.findById(id).lean();
  if (!r) throw notFound('Refund');
  const { Order, Payment } = await import('../models/Shop');
  const { Product } = await import('../models/Product');
  const { User } = await import('../models/User');
  const [order, payment, customer, history] = await Promise.all([
    Order.findById(r.orderId).lean(),
    Payment.findById(r.paymentId).lean(),
    User.findById(r.userId).select('name email phone city blocked createdAt avatarColor').lean(),
    Refund.find({ userId: r.userId, _id: { $ne: r._id } }).sort('-createdAt').limit(10).select('orderNo amount status reason createdAt').lean(),
  ]);
  const ids = (order?.items ?? []).map((i) => i.productId);
  const products = await Product.find({ _id: { $in: ids } }).select('name slug images category rating reviewCount sellerName').lean();
  const pmap = new Map(products.map((p) => [String(p._id), p]));
  const problemIds = new Set((r.items?.length ? r.items : order?.items ?? []).map((i) => String(i.productId)));
  const orderItems = (order?.items ?? []).map((it) => {
    const p = pmap.get(String(it.productId));
    return { ...it, image: p?.images?.[0], slug: p?.slug, rating: p?.rating, sellerName: p?.sellerName ?? 'GoalPilot Retail', problem: problemIds.has(String(it.productId)) };
  });
  const refundedBefore = history.filter((h) => h.status === 'done').reduce((s, h) => s + (h.amount ?? 0), 0);
  return {
    refund: { ...r, issueLabel: r.issue ? ISSUE_LABEL[r.issue] : undefined },
    order: order ? { _id: order._id, orderNo: order.orderNo, status: order.status, total: order.total, subtotal: order.subtotal, discount: order.discount, couponCode: order.couponCode, refundedAmount: order.refundedAmount, createdAt: order.createdAt, address: order.address, statusHistory: order.statusHistory, deliveredAt: order.statusHistory?.find((h) => h.status === 'delivered')?.at } : null,
    items: orderItems,
    payment: payment ? { _id: payment._id, method: payment.method, status: payment.status, amount: payment.amount } : null,
    customer,
    history,
    risk: { previousRefunds: history.length, refundedBefore, approvedBefore: history.filter((h) => h.status === 'done').length },
  };
}

export async function decideRefund(actor: Actor, refundId: string, decision: 'approve' | 'reject', note?: string) {
  const r = await Refund.findById(refundId);
  if (!r) throw notFound('Refund');
  if (r.status !== 'requested') throw badRequest(`Refund is already ${r.status}`);
  if (decision === 'reject') {
    r.status = 'rejected';
  } else {
    const lim = checkRefundLimit(actor, r.amount ?? 0);
    if (!lim.ok) throw forbidden(lim.reason);
    const order = await findOrder(String(r.orderId));
    const max = (order.total ?? 0) - (order.refundedAmount ?? 0);
    if ((r.amount ?? 0) > max) throw badRequest(`Max refundable is ${inr(max)}`);
    order.refundedAmount = (order.refundedAmount ?? 0) + (r.amount ?? 0);
    await order.save();
    r.status = 'done';
  }
  r.decidedBy = actor.name;
  r.decidedAt = new Date();
  if (note) r.decisionNote = note.slice(0, 500);
  await r.save();
  await audit(actor, {
    action: `refund.${decision}`, targetType: 'refund', targetId: String(r._id), targetLabel: `Order #${r.orderNo}`,
    before: { status: 'requested' }, after: { status: r.status },
  });
  return r.toObject();
}

export async function searchRefunds(s: ListQuery & { status?: string; from?: string; to?: string; q?: string }) {
  const f: Record<string, unknown> = {};
  if (s.status) f.status = { $in: s.status.split(',') };
  const d = dateFilter(s.from, s.to);
  if (d) f.createdAt = d;
  if (s.q) {
    const n = Number(String(s.q).replace('#', ''));
    f.$or = [{ customerName: { $regex: s.q, $options: 'i' } }, ...(n ? [{ orderNo: n }] : [])];
  }
  return paginate(Refund, f, s);
}

export const paymentOfOrder = (orderId: string) => Payment.findOne({ orderId }).lean();
