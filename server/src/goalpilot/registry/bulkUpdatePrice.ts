import { z } from 'zod';
import { define } from './_define';
import { bulkUpdatePrice, restorePrices } from '../../modules/products.service';
import { Product } from '../../models/Product';

export default define({
  name: 'bulkUpdatePrice',
  description: 'Change the price of many products at once: percent (e.g. -10 for 10% off), amount (+/- rupees) or setPrice. "until" (ISO date) makes it a time-limited sale that ends automatically.',
  inputSchema: z.object({
    productIds: z.array(z.string()).min(1).describe('Usually "$1.ids" from searchProducts'),
    percent: z.number().min(-90).max(200).optional(), amount: z.number().optional(), setPrice: z.number().positive().optional(),
    until: z.string().optional().describe('ISO date-time when the sale ends'),
  }),
  permission: 'product.update',
  risk: 'high',
  clicksSaved: (i) => 3 + 3 * i.productIds.length,
  title: (i) => `Change price of ${Array.isArray(i.productIds) ? i.productIds.length + ' ' : ''}products ${i.percent !== undefined ? `by ${i.percent}%` : i.amount !== undefined ? `by ₹${i.amount}` : `to ₹${i.setPrice}`}${i.until ? ` till ${new Date(i.until).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}` : ''}`,
  page: () => '/admin/products',
  async preview(i) {
    const ps = await Product.find({ _id: { $in: i.productIds } }).select('name price').lean();
    return ps.map((p) => {
      const next = i.setPrice ?? (i.percent !== undefined ? p.price * (1 + i.percent / 100) : p.price + (i.amount ?? 0));
      return { name: p.name, before: p.price, after: Math.max(1, Math.round(next)) };
    });
  },
  async run(i, ctx) {
    ctx.emit('gp:highlight', { ids: i.productIds.map((id) => `row-${id}`) });
    const r = await bulkUpdatePrice(ctx.actor, i);
    return { count: r.changes.length, changes: r.changes, until: r.until, ids: r.changes.map((c) => c.id) };
  },
  async verify(_i, o) {
    const ps = await Product.find({ _id: { $in: o.changes.map((c: any) => c.id) } }).select('price').lean();
    const byId = new Map(ps.map((p) => [String(p._id), p.price]));
    const wrong = o.changes.filter((c: any) => byId.get(c.id) !== c.after);
    return wrong.length ? { ok: false, detail: `${wrong.length} prices did not change` } : { ok: true, detail: `All ${o.count} new prices are live` };
  },
  undoData: (_i, o) => ({ changes: o.changes }),
  async undo(d, ctx) { await restorePrices(ctx.actor, d.changes); },
  describe: (o) => `Changed ${o.count} prices (e.g. ${o.changes.slice(0, 2).map((c: any) => `${c.name} ₹${c.before} → ₹${c.after}`).join('; ')})${o.until ? `, sale ends ${new Date(o.until).toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })}` : ''}`,
});
