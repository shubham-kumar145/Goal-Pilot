import { z } from 'zod';
import { define } from './_define';
import { cancelOrder, findOrder } from '../../modules/orders.service';
import { Order } from '../../models/Shop';

export default define({
  name: 'cancelOrder',
  description: 'Cancel an order and put its items back in stock. Cannot be undone.',
  inputSchema: z.object({ orderId: z.union([z.string(), z.number()]), reason: z.string().optional() }),
  permission: 'order.cancel',
  risk: 'high',
  clicksSaved: 5,
  title: (i) => `Cancel order #${String(i.orderId).replace('#', '')}`,
  async preview(i) {
    const o = await findOrder(i.orderId);
    return { order: o.orderNo, status: o.status, restock: o.items.map((x) => `${x.qty} × ${x.name}`) };
  },
  async run(i, ctx) {
    const o = await cancelOrder(ctx.actor, i.orderId, i.reason ?? 'Cancelled by GoalPilot');
    return { id: String(o._id), orderNo: o.orderNo, status: o.status };
  },
  async verify(_i, o) {
    const now = await Order.findById(o.id).select('status').lean();
    return now?.status === 'cancelled' ? { ok: true, detail: `Order #${o.orderNo} is cancelled` } : { ok: false, detail: `Order is still ${now?.status}` };
  },
  describe: (o) => `Cancelled order #${o.orderNo}`,
});
