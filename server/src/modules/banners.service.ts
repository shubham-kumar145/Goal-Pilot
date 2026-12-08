// Store banners (top carousel). Admin / Manager edit them; the store shows the live ones.
import { Banner } from '../models/Shop';
import { Product } from '../models/Product';
import { AuditLog } from '../models/System';
import { Actor, audit } from '../lib/actor';
import { badRequest, notFound } from '../lib/errors';

export const BANNER_THEMES = ['violet', 'emerald', 'midnight', 'sunset', 'rose', 'ocean', 'gold', 'graphite'] as const;

const DEFAULTS = [
  { kicker: 'Big Sound Days', title: 'Hear every beat.', text: 'Over-ear and wireless headphones with up to 80 hours of battery.', theme: 'violet', category: 'headphones', buttonText: 'Shop headphones', link: '/products?category=headphones&sort=popular' },
  { kicker: 'Smartwatch Fest', title: 'Your health, on your wrist.', text: 'GPS, calling and week-long battery. New arrivals every week.', theme: 'emerald', category: 'smartwatches', buttonText: 'Shop smartwatches', link: '/products?category=smartwatches&sort=popular' },
  { kicker: 'Work & Play', title: 'Laptops that keep up.', text: 'From thin-and-light to gaming beasts. Free delivery on every laptop.', theme: 'midnight', category: 'laptops', buttonText: 'Shop laptops', link: '/products?category=laptops&sort=popular' },
  { kicker: 'Party Mode On', title: 'Bring the bass.', text: 'Portable, waterproof speakers that fill the room.', theme: 'sunset', category: 'speakers', buttonText: 'Shop speakers', link: '/products?category=speakers&sort=popular' },
];

/** First run: create the starter banners (only if nobody has ever edited banners, so deleting them all sticks). */
async function ensureDefaults() {
  if ((await Banner.estimatedDocumentCount()) > 0) return;
  if (await AuditLog.exists({ action: /^banner\./ })) return;
  await Banner.insertMany(DEFAULTS.map((d, i) => ({ ...d, order: i, updatedBy: 'System' })));
}

const off = (p: { price: number; mrp: number }) => (p.mrp > p.price ? (p.mrp - p.price) / p.mrp : 0);

/** Add the product to feature and the "starting at" price. */
async function resolve(b: any) {
  let product: any = null;
  if (b.productSlug) product = await Product.findOne({ slug: b.productSlug, active: true }).select('name slug price mrp images stock').lean();
  let fromPrice: number | null = null;
  if (b.category) {
    const items = await Product.find({ category: b.category, active: true, stock: { $gt: 0 } }).select('name slug price mrp images stock soldCount').sort('-soldCount').limit(12).lean();
    if (items.length) fromPrice = Math.min(...items.map((p) => p.price));
    // No product chosen: feature the best-selling item with a real discount
    if (!product && items.length) product = [...items].sort((a, c) => off(c) * Math.log(2 + (c.soldCount ?? 0)) - off(a) * Math.log(2 + (a.soldCount ?? 0)))[0];
  }
  return { ...b, product: product ? { name: product.name, slug: product.slug, price: product.price, mrp: product.mrp, image: product.images?.[0] } : null, fromPrice };
}

export async function liveBanners() {
  await ensureDefaults();
  const now = new Date();
  const list = await Banner.find({
    active: true,
    $and: [
      { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
      { $or: [{ endsAt: null }, { endsAt: { $gte: now } }] },
    ],
  }).sort('order createdAt').limit(8).lean();
  return Promise.all(list.map(resolve));
}

export async function allBanners() {
  await ensureDefaults();
  const list = await Banner.find().sort('order createdAt').lean();
  return { items: await Promise.all(list.map(resolve)), themes: BANNER_THEMES };
}

const clean = (data: Record<string, unknown>) => {
  const d = { ...data };
  for (const k of ['startsAt', 'endsAt']) if (d[k] === '' || d[k] === undefined) d[k] = null;
  return d;
};

export async function createBanner(actor: Actor, data: Record<string, unknown>) {
  if (data.productSlug && !(await Product.exists({ slug: data.productSlug }))) throw badRequest('No product with that link name (slug)');
  const last = await Banner.findOne().sort('-order').select('order').lean();
  const b = await Banner.create({ ...clean(data), order: (last?.order ?? -1) + 1, updatedBy: actor.name });
  await audit(actor, { action: 'banner.create', targetType: 'banner', targetId: String(b._id), targetLabel: b.title, after: data });
  return b.toObject();
}

export async function updateBanner(actor: Actor, id: string, data: Record<string, unknown>) {
  const b = await Banner.findById(id);
  if (!b) throw notFound('Banner');
  if (data.productSlug && !(await Product.exists({ slug: data.productSlug }))) throw badRequest('No product with that link name (slug)');
  const before = { title: b.title, active: b.active };
  Object.assign(b, clean(data), { updatedBy: actor.name });
  if (b.layout === 'image' && !b.image) throw badRequest('A full-image banner needs a picture');
  await b.save();
  await audit(actor, { action: 'banner.update', targetType: 'banner', targetId: id, targetLabel: b.title, before, after: data });
  return b.toObject();
}

export async function deleteBanner(actor: Actor, id: string) {
  const b = await Banner.findByIdAndDelete(id);
  if (!b) throw notFound('Banner');
  await audit(actor, { action: 'banner.delete', targetType: 'banner', targetId: id, targetLabel: b.title, before: { title: b.title } });
  return { ok: true };
}

export async function reorderBanners(actor: Actor, ids: string[]) {
  await Promise.all(ids.map((id, i) => Banner.updateOne({ _id: id }, { $set: { order: i } })));
  await audit(actor, { action: 'banner.reorder', targetType: 'banner', targetId: 'all', targetLabel: 'Banner order', after: { ids } });
  return allBanners();
}
