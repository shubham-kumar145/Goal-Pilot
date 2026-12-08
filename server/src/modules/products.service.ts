import { Types } from 'mongoose';
import { Product } from '../models/Product';
import { Actor, audit } from '../lib/actor';
import { badRequest, notFound } from '../lib/errors';
import { escapeRegex } from '../lib/format';
import { numRange, paginate, ListQuery } from '../lib/paginate';

export interface ProductSearch extends ListQuery {
  q?: string; category?: string; brand?: string; minPrice?: number | string; maxPrice?: number | string;
  minRating?: number | string; inStock?: string | boolean; maxStock?: number | string; ids?: string[] | string; includeInactive?: boolean;
}

export function productFilter(s: ProductSearch) {
  const f: Record<string, unknown> = {};
  if (!s.includeInactive) f.active = true;
  if (s.q) {
    const rx = { $regex: escapeRegex(s.q), $options: 'i' };
    f.$or = [{ name: rx }, { brand: rx }, { category: rx }];
  }
  if (s.category) f.category = { $in: String(s.category).toLowerCase().split(',') };
  if (s.brand) f.brand = { $in: String(s.brand).split(',').map((b) => new RegExp(`^${escapeRegex(b)}$`, 'i')) };
  const p = numRange(s.minPrice, s.maxPrice);
  if (p) f.price = p;
  if (s.minRating) f.rating = { $gte: Number(s.minRating) };
  if (s.inStock === true || s.inStock === 'true') f.stock = { $gt: 0 };
  if (s.maxStock !== undefined && s.maxStock !== '') f.stock = { $lte: Number(s.maxStock) };
  const ids = (typeof s.ids === 'string' ? s.ids.split(',') : s.ids ?? []).filter((i) => Types.ObjectId.isValid(i));
  if (ids.length) f._id = { $in: ids.map((i) => new Types.ObjectId(i)) };
  return f;
}

const SORTS: Record<string, string> = {
  price_asc: 'price', price_desc: '-price', rating: '-rating', newest: '-createdAt', popular: '-soldCount', name: 'name',
};

export function searchProducts(s: ProductSearch) {
  return paginate(Product, productFilter(s), { ...s, sort: SORTS[s.sort ?? ''] ?? s.sort ?? '-soldCount' });
}

export async function getProduct(idOrSlug: string) {
  const p = Types.ObjectId.isValid(idOrSlug) && idOrSlug.length === 24
    ? await Product.findById(idOrSlug)
    : await Product.findOne({ slug: idOrSlug });
  if (!p) throw notFound('Product');
  return p;
}

const EDITABLE = ['name', 'brand', 'category', 'description', 'price', 'mrp', 'stock', 'images', 'specs', 'featured', 'active'] as const;

export async function updateProduct(actor: Actor, id: string, changes: Record<string, unknown>) {
  const p = await getProduct(id);
  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};
  for (const k of EDITABLE) {
    if (changes[k] === undefined) continue;
    if (k === 'price' || k === 'mrp' || k === 'stock') {
      const n = Number(changes[k]);
      if (!Number.isFinite(n) || n < 0) throw badRequest(`${k} must be a positive number`);
    }
    before[k] = (p as any)[k];
    (p as any)[k] = changes[k];
    after[k] = changes[k];
  }
  if (p.price > p.mrp) p.mrp = p.price;
  await p.save();
  await audit(actor, {
    action: 'product.update', targetType: 'product', targetId: String(p._id), targetLabel: p.name, before, after, undoable: true,
  });
  return p.toObject();
}

export async function createProduct(actor: Actor, data: Record<string, any>) {
  const slug = String(data.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') + '-' + Date.now().toString(36);
  const p = await Product.create({ ...data, slug, mrp: data.mrp ?? data.price, images: data.images?.length ? data.images : [`/api/v1/img/${data.category}/1.svg?t=${encodeURIComponent(data.name)}`] });
  await audit(actor, { action: 'product.create', targetType: 'product', targetId: String(p._id), targetLabel: p.name, after: { price: p.price, stock: p.stock } });
  return p.toObject();
}

export async function deleteProduct(actor: Actor, id: string) {
  const p = await getProduct(id);
  p.active = false; // soft delete keeps old orders readable
  await p.save();
  await audit(actor, { action: 'product.delete', targetType: 'product', targetId: String(p._id), targetLabel: p.name, before: { active: true }, after: { active: false }, undoable: true });
  return { ok: true };
}

export interface BulkPriceInput { productIds: string[]; percent?: number; amount?: number; setPrice?: number; until?: string }

/** Change price of many products. Returns before/after list (used for undo). */
export async function bulkUpdatePrice(actor: Actor, input: BulkPriceInput) {
  if (!input.productIds?.length) throw badRequest('No products selected');
  const products = await Product.find({ _id: { $in: input.productIds } });
  const until = input.until ? new Date(input.until) : undefined;
  const changes: { id: string; name: string; before: number; after: number }[] = [];
  for (const p of products) {
    const old = p.price;
    let next = old;
    if (input.setPrice !== undefined) next = input.setPrice;
    else if (input.percent !== undefined) next = old * (1 + input.percent / 100);
    else if (input.amount !== undefined) next = old + input.amount;
    next = Math.max(1, Math.round(next));
    if (until) {
      if (!p.regularPrice) p.regularPrice = old;
      p.saleEndsAt = until;
    }
    p.price = next;
    if (p.price > p.mrp) p.mrp = p.price;
    await p.save();
    changes.push({ id: String(p._id), name: p.name, before: old, after: next });
  }
  await audit(actor, {
    action: 'product.bulkPrice', targetType: 'product', targetId: input.productIds.join(','), targetLabel: `${changes.length} products`,
    before: changes.map((c) => ({ id: c.id, name: c.name, price: c.before })), after: changes.map((c) => ({ id: c.id, name: c.name, price: c.after })), undoable: true,
  });
  return { changes, until };
}

/** Put prices back (used by Undo and by rollback). */
export async function restorePrices(actor: Actor, changes: { id: string; before: number }[]) {
  for (const c of changes) {
    await Product.updateOne({ _id: c.id }, { $set: { price: c.before }, $unset: { saleEndsAt: 1, regularPrice: 1 } });
  }
  await audit(actor, {
    action: 'product.restorePrice', targetType: 'product', targetId: changes.map((c) => c.id).join(','), targetLabel: `${changes.length} products`,
    after: changes.map((c) => ({ id: c.id, price: c.before })),
  });
}

export async function bulkUpdateStock(actor: Actor, input: { productIds: string[]; set?: number; add?: number }) {
  if (!input.productIds?.length) throw badRequest('No products selected');
  const products = await Product.find({ _id: { $in: input.productIds } });
  const changes: { id: string; name: string; before: number; after: number }[] = [];
  for (const p of products) {
    const old = p.stock;
    const next = Math.max(0, input.set !== undefined ? input.set : old + (input.add ?? 0));
    p.stock = next;
    await p.save();
    changes.push({ id: String(p._id), name: p.name, before: old, after: next });
  }
  await audit(actor, {
    action: 'product.bulkStock', targetType: 'product', targetId: input.productIds.join(','), targetLabel: `${changes.length} products`,
    before: changes.map((c) => ({ id: c.id, name: c.name, stock: c.before })), after: changes.map((c) => ({ id: c.id, name: c.name, stock: c.after })), undoable: true,
  });
  return { changes };
}

export async function restoreStock(changes: { id: string; before: number }[]) {
  for (const c of changes) await Product.updateOne({ _id: c.id }, { $set: { stock: c.before } });
}

/** Called every minute: ends time-limited sales ("10% off till Sunday"). */
export async function endExpiredSales() {
  const due = await Product.find({ saleEndsAt: { $lte: new Date() } });
  for (const p of due) {
    if (p.regularPrice) p.price = p.regularPrice;
    p.saleEndsAt = undefined;
    p.regularPrice = undefined;
    await p.save();
  }
  return due.length;
}
