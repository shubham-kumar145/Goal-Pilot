import { z } from 'zod';
import { define } from './_define';
import { expireCoupon } from '../../modules/coupons.service';
import { Coupon } from '../../models/Shop';

export default define({
  name: 'expireCoupon',
  description: 'End a coupon right now.',
  inputSchema: z.object({ code: z.string() }),
  permission: 'coupon.update',
  risk: 'medium',
  clicksSaved: 4,
  title: (i) => `Expire coupon ${i.code.toUpperCase()}`,
  page: () => '/admin/coupons',
  async run(i, ctx) {
    const before = await Coupon.findOne({ code: i.code.toUpperCase() }).lean();
    const c = await expireCoupon(ctx.actor, i.code);
    return { id: String(c._id), code: c.code, before: { active: before?.active, validTo: before?.validTo } };
  },
  async verify(_i, o) {
    const c = await Coupon.findById(o.id).lean();
    return c && !c.active ? { ok: true, detail: `${o.code} is no longer active` } : { ok: false, detail: `${o.code} is still active` };
  },
  undoData: (_i, o) => ({ id: o.id, before: o.before }),
  async undo(d) { await Coupon.updateOne({ _id: d.id }, { $set: d.before }); },
  describe: (o) => `Expired coupon ${o.code}`,
});
