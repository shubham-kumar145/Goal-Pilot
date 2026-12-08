import { z } from 'zod';
import { define } from './_define';
import { checkRefundLimit, createRefund, refundableAmount } from '../../modules/refunds.service';
import { Order } from '../../models/Shop';

export default define({
  name: 'createRefund',
  description: 'Refund an order fully (leave amount empty) or partly (give amount in rupees). Support can refund up to ₹2,000.',
  inputSchema: z.object({
    orderId: z.union([z.string(), z.number()]).describe('Order number like 1042 or id'),
    amount: z.number().positive().optional().describe('Rupees. Empty = full refund'),
    reason: z.string().optional(),
  }),
  permission: 'refund.create',
  risk: 'high',
  clicksSaved: 7,
  title: (i) => `Refund ${i.amount ? `₹${i.amount.toLocaleString('en-IN')} on` : 'full amount of'} order #${String(i.orderId).replace('#', '')}`,
  async limitCheck(i, actor) {
    // Money limit is checked BEFORE anything runs (and again in the service).
    const { order, max } = await refundableAmount(i.orderId);
    if (order.paymentStatus !== 'success') return { ok: false, reason: `Order #${order.orderNo} was never paid` };
    if (max <= 0) return { ok: false, reason: `Order #${order.orderNo} is already fully refunded` };
    return checkRefundLimit(actor, i.amount ?? max);
  },
  async preview(i) {
    const { order, max } = await refundableAmount(i.orderId);
    return { order: order.orderNo, customer: order.customerName, refund: i.amount ?? max, alreadyRefunded: order.refundedAmount };
  },
  async run(i, ctx) {
    const r = await createRefund(ctx.actor, { ...i, reason: i.reason ?? 'Refund by GoalPilot' });
    ctx.emit('gp:navigate', { path: `/admin/refunds?q=${r.orderNo}` });
    return { refundId: String(r._id), orderId: String(r.orderId), orderNo: r.orderNo, amount: r.amount, customerId: String(r.userId), customerIds: [String(r.userId)] };
  },
  async verify(_i, o) {
    const ord = await Order.findById(o.orderId).select('refundedAmount').lean();
    return (ord?.refundedAmount ?? 0) >= o.amount ? { ok: true, detail: `Order #${o.orderNo} now shows ₹${ord!.refundedAmount!.toLocaleString('en-IN')} refunded` } : { ok: false, detail: 'Refund not visible on the order' };
  },
  describe: (o) => `Refunded ₹${o.amount.toLocaleString('en-IN')} on order #${o.orderNo}`,
});
