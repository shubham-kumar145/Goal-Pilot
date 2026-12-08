import { z } from 'zod';
import { define, pageUrl } from './_define';
import { searchPayments } from '../../modules/payments.service';

export default define({
  name: 'searchPayments',
  description: 'Find payments by status (pending/success/failed), date range, method (card/upi/netbanking), amount, or q (an order number like "2455" or a customer name). Use this instead of opening many pages.',
  inputSchema: z.object({
    status: z.enum(['pending', 'success', 'failed']).optional(),
    method: z.enum(['card', 'upi', 'netbanking']).optional(),
    from: z.string().optional().describe('YYYY-MM-DD'), to: z.string().optional().describe('YYYY-MM-DD'),
    minAmount: z.number().optional(), maxAmount: z.number().optional(),
    errorReason: z.string().optional(),
    q: z.string().optional().describe('Order number (e.g. "2455") or customer name'),
  }),
  permission: 'payment.read',
  risk: 'safe',
  clicksSaved: (i) => 3 + Object.keys(i).length,
  title: (i) => `Find ${i.status ?? ''} payment${/^#?\d{3,6}$/.test(i.q ?? '') ? ` for order #${i.q!.replace('#', '')}` : `s${i.q ? ` matching "${i.q}"` : ''}`}${i.from ? ` from ${i.from === i.to ? i.from : `${i.from} to ${i.to}`}` : ''}${i.minAmount ? ` above ₹${i.minAmount.toLocaleString('en-IN')}` : ''}`.replace('  ', ' '),
  page: (i) => pageUrl('payments', i),
  async run(i) {
    const r = await searchPayments({ ...i, limit: 200, sort: '-amount' });
    return {
      count: r.total, ids: r.items.map((p) => String(p._id)), totalAmount: r.items.reduce((s, p) => s + (p.amount ?? 0), 0),
      customerIds: [...new Set(r.items.map((p) => String(p.userId)))], orderIds: r.items.map((p) => String(p.orderId)),
      items: r.items.slice(0, 25).map((p) => ({ id: String(p._id), orderNo: p.orderNo, customer: p.customerName, amount: p.amount, method: p.method, status: p.status, errorReason: p.errorReason })),
    };
  },
  describe: (o) => `Found ${o.count} payments worth ₹${Math.round(o.totalAmount).toLocaleString('en-IN')}`,
});
