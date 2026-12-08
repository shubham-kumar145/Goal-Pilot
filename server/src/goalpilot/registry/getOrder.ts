import { z } from 'zod';
import { define } from './_define';
import { getOrderDetail } from '../../modules/orders.service';

export default define({
  name: 'getOrder',
  description: "Get one order's full detail by order number (e.g. 1042) or id.",
  inputSchema: z.object({ orderId: z.union([z.string(), z.number()]).describe('Order number like 1042 or a Mongo id') }),
  permission: 'order.read',
  risk: 'safe',
  clicksSaved: 4,
  title: (i) => `Get order #${String(i.orderId).replace('#', '')}`,
  async run(i, ctx) {
    const o: any = await getOrderDetail(i.orderId);
    ctx.emit('gp:navigate', { path: `/admin/orders/${o._id}` });
    return {
      id: String(o._id), orderNo: o.orderNo, ids: [String(o._id)], customerId: String(o.userId), customerIds: [String(o.userId)], customer: o.customerName,
      total: o.total, refundedAmount: o.refundedAmount, refundable: (o.total ?? 0) - (o.refundedAmount ?? 0),
      status: o.status, paymentStatus: o.paymentStatus, paymentId: o.paymentId ? String(o.paymentId) : undefined, items: o.items.map((x: any) => `${x.qty} × ${x.name}`),
    };
  },
  describe: (o) => `Order #${o.orderNo}: ${o.customer}, ₹${o.total?.toLocaleString('en-IN')}, ${o.status}`,
});
