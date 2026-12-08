import { z } from 'zod';
import { define, pageUrl } from './_define';
import { searchOrders } from '../../modules/orders.service';

export default define({
  name: 'searchOrders',
  description: 'Find orders by customer, status, date range or total amount. Returns ids for later steps.',
  inputSchema: z.object({
    status: z.string().optional().describe('pending_payment, placed, packed, shipped, delivered, cancelled (comma list ok)'),
    customerId: z.string().optional(),
    customer: z.string().optional().describe('Customer name (text search)'),
    from: z.string().optional(), to: z.string().optional(),
    minTotal: z.number().optional(), maxTotal: z.number().optional(),
    orderNo: z.number().optional(),
  }),
  permission: 'order.read',
  risk: 'safe',
  clicksSaved: (i) => 3 + Object.keys(i).length,
  title: (i) => `Find orders${i.status ? ` (${i.status})` : ''}${i.customer ? ` for ${i.customer}` : ''}`,
  page: (i) => pageUrl('orders', i),
  async run(i) {
    const r = await searchOrders({ ...i, limit: 100 });
    return {
      count: r.total, ids: r.items.map((o) => String(o._id)), orderNos: r.items.map((o) => o.orderNo),
      customerIds: [...new Set(r.items.map((o) => String(o.userId)))],
      items: r.items.slice(0, 20).map((o) => ({ id: String(o._id), orderNo: o.orderNo, customer: o.customerName, total: o.total, status: o.status, paymentStatus: o.paymentStatus })),
    };
  },
  describe: (o) => `Found ${o.count} orders`,
});
