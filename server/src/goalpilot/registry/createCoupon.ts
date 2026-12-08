import { z } from 'zod';
import { define } from './_define';
import { createCoupon } from '../../modules/coupons.service';
import { Coupon } from '../../models/Shop';

export default define({
  name: 'createCoupon',
  description: 'Create a discount coupon (percent or flat rupees), optionally only for some categories or products, with an end date.',
  inputSchema: z.object({
    code: z.string().optional().describe('Leave empty to auto-generate'),
    type: z.enum(['percent', 'flat']).default('percent'),
    value: z.number().positive(),
    minOrder: z.number().min(0).optional(),
    categories: z.array(z.string()).optional(),
    productIds: z.array(z.string()).optional(),
    validTo: z.string().optional().describe('ISO date when it expires'),
    maxUses: z.number().int().positive().optional(),
  }),
  permission: 'coupon.create',
  risk: 'medium',
  clicksSaved: 10,
  title: (i) => `Create coupon ${i.code ?? ''} ${i.type === 'flat' ? `₹${i.value} off` : `${i.value}% off`}${i.categories?.length ? ` on ${i.categories.join(', ')}` : ''}`.replace('  ', ' '),
  page: () => '/admin/coupons',
  async run(i, ctx) {
    const code = (i.code ?? `GP${i.type === 'flat' ? 'FLAT' : ''}${i.value}${Math.random().toString(36).slice(2, 6)}`).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const c = await createCoupon(ctx.actor, {
      code, type: i.type, value: i.value, minOrder: i.minOrder, validTo: i.validTo, maxUses: i.maxUses,
      appliesTo: i.productIds?.length ? { kind: 'products', productIds: i.productIds } : i.categories?.length ? { kind: 'category', categories: i.categories.map((x) => x.toLowerCase()) } : { kind: 'all' },
    });
    ctx.emit('gp:highlight', { ids: [`row-${c._id}`] });
    return { id: String(c._id), code: c.code, type: c.type, value: c.value, validTo: c.validTo };
  },
  async verify(_i, o) {
    const c = await Coupon.findById(o.id).lean();
    return c?.active ? { ok: true, detail: `Coupon ${o.code} is active` } : { ok: false, detail: 'Coupon not found or not active' };
  },
  undoData: (_i, o) => ({ id: o.id }),
  async undo(d) { await Coupon.updateOne({ _id: d.id }, { $set: { active: false } }); },
  describe: (o) => `Created coupon ${o.code} (${o.type === 'flat' ? `₹${o.value}` : `${o.value}%`} off${o.validTo ? `, valid till ${new Date(o.validTo).toLocaleDateString('en-IN')}` : ''})`,
});
