import { z } from 'zod';
import { define, pageUrl } from './_define';
import { searchCustomers } from '../../modules/customers.service';

export default define({
  name: 'searchCustomers',
  description: 'Find customers by name, city, total spend or number of cancelled orders in a date range (from/to apply to their orders).',
  inputSchema: z.object({
    name: z.string().optional(), city: z.string().optional(), minSpend: z.number().optional(),
    minOrders: z.number().int().optional(), minCancelled: z.number().int().optional(),
    from: z.string().optional(), to: z.string().optional(), blocked: z.boolean().optional(), ids: z.array(z.string()).optional(),
  }),
  permission: 'customer.read',
  risk: 'safe',
  clicksSaved: (i) => 4 + Object.keys(i).length * 2,
  title: (i) => `Find customers${i.name ? ` named ${i.name}` : ''}${i.minCancelled ? ` with ${i.minCancelled}+ cancelled orders` : ''}${i.city ? ` in ${i.city}` : ''}${i.minSpend ? ` who spent ₹${i.minSpend.toLocaleString('en-IN')}+` : ''}`,
  page: (i) => pageUrl('customers', { q: i.name, city: i.city, minSpend: i.minSpend, minCancelled: i.minCancelled, from: i.from, to: i.to }),
  async run(i) {
    const r = await searchCustomers({ ...i, limit: 200 });
    return {
      count: r.total, ids: r.allIds, customerIds: r.allIds,
      items: r.items.slice(0, 30).map((c) => ({ id: String(c._id), name: c.name, email: c.email, city: c.city, spend: c.spend, orders: c.orders, cancelled: c.cancelled, blocked: c.blocked })),
    };
  },
  describe: (o) => `Found ${o.count} customers${o.items.length ? `: ${o.items.slice(0, 4).map((c: any) => c.name).join(', ')}${o.count > 4 ? '…' : ''}` : ''}`,
});
