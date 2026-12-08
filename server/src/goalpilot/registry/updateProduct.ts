import { z } from 'zod';
import { define } from './_define';
import { getProduct, updateProduct } from '../../modules/products.service';
import { Product } from '../../models/Product';

export default define({
  name: 'updateProduct',
  description: 'Change one product: price, stock, name or active flag.',
  inputSchema: z.object({
    productId: z.string(), price: z.number().positive().optional(), stock: z.number().int().min(0).optional(),
    name: z.string().optional(), active: z.boolean().optional(),
  }),
  permission: 'product.update',
  risk: 'medium',
  clicksSaved: 6,
  title: (i) => `Update product${i.price ? ` price to ₹${i.price.toLocaleString('en-IN')}` : ''}${i.stock !== undefined ? ` stock to ${i.stock}` : ''}`,
  page: () => '/admin/products',
  async preview(i) {
    const p = await getProduct(i.productId);
    const { productId: _x, ...ch } = i;
    return { product: p.name, before: Object.fromEntries(Object.keys(ch).map((k) => [k, (p as any)[k]])), after: ch };
  },
  async run(i, ctx) {
    const before = (await getProduct(i.productId)).toObject();
    const { productId, ...changes } = i;
    const p = await updateProduct(ctx.actor, productId, changes);
    ctx.emit('gp:highlight', { ids: [`row-${productId}`] });
    return { id: productId, name: p.name, before: Object.fromEntries(Object.keys(changes).map((k) => [k, (before as any)[k]])), after: changes };
  },
  async verify(i, o) {
    const p: any = await Product.findById(o.id).lean();
    const bad = Object.entries(o.after).filter(([k, v]) => p?.[k] !== v);
    return bad.length ? { ok: false, detail: `Fields not saved: ${bad.map(([k]) => k).join(', ')}` } : { ok: true, detail: `${o.name} updated (${Object.keys(o.after).join(', ')})` };
  },
  undoData: (_i, o) => ({ id: o.id, before: o.before }),
  async undo(d) { await Product.updateOne({ _id: d.id }, { $set: d.before }); },
  describe: (o) => `${o.name}: ${Object.entries(o.after).map(([k, v]) => `${k} ${o.before[k]} → ${v}`).join(', ')}`,
});
