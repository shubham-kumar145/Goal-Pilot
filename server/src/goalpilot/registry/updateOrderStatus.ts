import { z } from 'zod';
import { define } from './_define';
import { findOrder, updateOrderStatus } from '../../modules/orders.service';
import { Order } from '../../models/Shop';

export default define({
  name: 'updateOrderStatus',
  description: 'Change the status of one order (placed -> packed -> shipped -> delivered). Not for cancelling.',
  inputSchema: z.object({ orderId: z.union([z.string(), z.number()]), status: z.enum(['placed', 'packed', 'shipped', 'delivered']), note: z.string().optional() }),
  permission: 'order.update',
  risk: 'medium',
  clicksSaved: 4,
  title: (i) => `Mark order #${String(i.orderId).replace('#', '')} as ${i.status}`,
  async preview(i) {
    const o = await findOrder(i.orderId);
    return { order: o.orderNo, from: o.status, to: i.status };
  },
  async run(i, ctx) {
    const before = (await findOrder(i.orderId)).status;
    const o = await updateOrderStatus(ctx.actor, i.orderId, i.status, i.note ?? 'By GoalPilot');
    ctx.emit('gp:highlight', { ids: [`row-${o._id}`] });
    return { id: String(o._id), orderNo: o.orderNo, before, status: o.status };
  },
  async verify(i, o) {
    const now = await Order.findById(o.id).select('status').lean();
    return now?.status === i.status ? { ok: true, detail: `Order #${o.orderNo} is now ${i.status}` } : { ok: false, detail: `Order is ${now?.status}, expected ${i.status}` };
  },
  undoData: (_i, o) => ({ id: o.id, status: o.before }),
  async undo(d) {
    await Order.updateOne({ _id: d.id }, { $set: { status: d.status }, $push: { statusHistory: { status: d.status, at: new Date(), by: 'GoalPilot', note: 'Undo' } } });
  },
  describe: (o) => `Order #${o.orderNo}: ${o.before} → ${o.status}`,
});
