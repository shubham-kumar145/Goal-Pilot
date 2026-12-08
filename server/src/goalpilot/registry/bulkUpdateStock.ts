import { z } from 'zod';
import { define } from './_define';
import { bulkUpdateStock, restoreStock } from '../../modules/products.service';
import { Product } from '../../models/Product';

export default define({
  name: 'bulkUpdateStock',
  description: 'Change stock of many products: "set" to an exact number or "add" units (negative to remove).',
  inputSchema: z.object({ productIds: z.array(z.string()).min(1), set: z.number().int().min(0).optional(), add: z.number().int().optional() }),
  permission: 'product.update',
  risk: 'medium',
  clicksSaved: (i) => 2 + 3 * i.productIds.length,
  title: (i) => `${i.set !== undefined ? `Set stock to ${i.set}` : `Add ${i.add} units`} for ${Array.isArray(i.productIds) ? i.productIds.length + ' ' : ''}products`,
  page: () => '/admin/products',
  async preview(i) {
    const ps = await Product.find({ _id: { $in: i.productIds } }).select('name stock').lean();
    return ps.map((p) => ({ name: p.name, before: p.stock, after: Math.max(0, i.set ?? p.stock + (i.add ?? 0)) }));
  },
  async run(i, ctx) {
    ctx.emit('gp:highlight', { ids: i.productIds.map((id) => `row-${id}`) });
    const r = await bulkUpdateStock(ctx.actor, i);
    return { count: r.changes.length, changes: r.changes, ids: r.changes.map((c) => c.id) };
  },
  async verify(_i, o) {
    const ps = await Product.find({ _id: { $in: o.changes.map((c: any) => c.id) } }).select('stock').lean();
    const byId = new Map(ps.map((p) => [String(p._id), p.stock]));
    const wrong = o.changes.filter((c: any) => byId.get(c.id) !== c.after);
    return wrong.length ? { ok: false, detail: `${wrong.length} stock values did not change` } : { ok: true, detail: `Stock updated for ${o.count} products` };
  },
  undoData: (_i, o) => ({ changes: o.changes }),
  async undo(d) { await restoreStock(d.changes); },
  describe: (o) => `Stock changed for ${o.count} products (${o.changes.slice(0, 3).map((c: any) => `${c.name}: ${c.before} → ${c.after}`).join('; ')})`,
});
