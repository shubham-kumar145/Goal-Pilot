import { Coupon } from '../models/Shop';
import { Product } from '../models/Product';
import { Actor, audit } from '../lib/actor';
import { badRequest, notFound } from '../lib/errors';
import { paginate, ListQuery } from '../lib/paginate';

export interface CouponInput {
  code: string; type: 'percent' | 'flat'; value: number; minOrder?: number;
  appliesTo?: { kind: 'all' | 'category' | 'products'; categories?: string[]; productIds?: string[] };
  validFrom?: string; validTo?: string; maxUses?: number;
}

export async function createCoupon(actor: Actor, input: CouponInput) {
  const code = input.code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!code) throw badRequest('Coupon code is required');
  if (await Coupon.exists({ code })) throw badRequest(`Coupon ${code} already exists`);
  if (input.type === 'percent' && (input.value <= 0 || input.value > 90)) throw badRequest('Percent must be between 1 and 90');
  const c = await Coupon.create({
    ...input, code, validFrom: input.validFrom ? new Date(input.validFrom) : new Date(),
    validTo: input.validTo ? new Date(input.validTo) : undefined, active: true,
  });
  await audit(actor, { action: 'coupon.create', targetType: 'coupon', targetId: String(c._id), targetLabel: code, after: { type: c.type, value: c.value, validTo: c.validTo }, undoable: true });
  return c.toObject();
}

export async function updateCoupon(actor: Actor, id: string, changes: Partial<CouponInput> & { active?: boolean }) {
  const c = await Coupon.findById(id);
  if (!c) throw notFound('Coupon');
  const before = { value: c.value, validTo: c.validTo, active: c.active, minOrder: c.minOrder };
  Object.assign(c, changes);
  await c.save();
  await audit(actor, { action: 'coupon.update', targetType: 'coupon', targetId: String(c._id), targetLabel: c.code, before, after: changes, undoable: true });
  return c.toObject();
}

export async function expireCoupon(actor: Actor, codeOrId: string) {
  const c = (await Coupon.findOne({ code: codeOrId.toUpperCase() })) ?? (codeOrId.length === 24 ? await Coupon.findById(codeOrId) : null);
  if (!c) throw notFound(`Coupon ${codeOrId}`);
  const before = { active: c.active, validTo: c.validTo };
  c.active = false;
  c.validTo = new Date();
  await c.save();
  await audit(actor, { action: 'coupon.expire', targetType: 'coupon', targetId: String(c._id), targetLabel: c.code, before, after: { active: false }, undoable: true });
  return c.toObject();
}

export const listCoupons = (s: ListQuery & { q?: string; active?: string }) => {
  const f: Record<string, unknown> = {};
  if (s.q) f.code = { $regex: s.q, $options: 'i' };
  if (s.active) f.active = s.active === 'true';
  return paginate(Coupon, f, s);
};

/** Check a coupon against cart lines and return the discount in rupees. */
export async function applyCoupon(code: string, lines: { productId: string; price: number; qty: number }[]) {
  const c = await Coupon.findOne({ code: code.toUpperCase() }).lean();
  const now = new Date();
  if (!c || !c.active) throw badRequest('This coupon is not valid');
  if (c.validFrom && c.validFrom > now) throw badRequest('This coupon is not active yet');
  if (c.validTo && c.validTo < now) throw badRequest('This coupon has expired');
  if (c.maxUses && c.usedCount >= c.maxUses) throw badRequest('This coupon has been fully used');
  let eligible = lines;
  if (c.appliesTo?.kind === 'category') {
    const prods = await Product.find({ _id: { $in: lines.map((l) => l.productId) } }).select('category').lean();
    const ok = new Set(prods.filter((p) => c.appliesTo!.categories!.includes(p.category)).map((p) => String(p._id)));
    eligible = lines.filter((l) => ok.has(String(l.productId)));
  } else if (c.appliesTo?.kind === 'products') {
    const ok = new Set((c.appliesTo.productIds ?? []).map(String));
    eligible = lines.filter((l) => ok.has(String(l.productId)));
  }
  const base = eligible.reduce((s, l) => s + l.price * l.qty, 0);
  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
  if (subtotal < (c.minOrder ?? 0)) throw badRequest(`Minimum order for this coupon is ₹${c.minOrder}`);
  if (!base) throw badRequest('This coupon does not apply to items in your cart');
  const discount = Math.round(c.type === 'percent' ? (base * (c.value ?? 0)) / 100 : Math.min(base, c.value ?? 0));
  return { code: c.code, discount, type: c.type, value: c.value };
}
