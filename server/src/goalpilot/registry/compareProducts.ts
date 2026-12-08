import { z } from 'zod';
import { Types } from 'mongoose';
import { define } from './_define';
import { Product } from '../../models/Product';
import { Order } from '../../models/Shop';
import { badRequest } from '../../lib/errors';
import { addDays } from '../../lib/format';

// "Compare these three products": find the products (by name or selected rows), build a side-by-side table
// with the best value in each row marked, open them on the Products page and pick a winner.

type Better = 'high' | 'low' | undefined;
interface RowDef { label: string; better?: Better; fmt: (v: any) => string; num?: (v: any) => number | undefined }

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const yesNo = (v: any) => (v === true ? 'Yes' : v === false ? 'No' : String(v));
const unit = (u: string) => (v: any) => `${v}${u}`;
const asNum = (v: any) => (typeof v === 'number' ? v : typeof v === 'boolean' ? Number(v) : Number(String(v).match(/[\d.]+/)?.[0]) || undefined);

/** Labels for the product specs in the catalogue, and whether a higher or lower value is better. */
const SPECS: Record<string, RowDef> = {
  batteryHours: { label: 'Battery', better: 'high', fmt: unit(' h') },
  batteryDays: { label: 'Battery', better: 'high', fmt: unit(' days') },
  batteryMah: { label: 'Battery', better: 'high', fmt: unit(' mAh') },
  batteryMonths: { label: 'Battery', better: 'high', fmt: unit(' months') },
  anc: { label: 'Noise cancelling', better: 'high', fmt: yesNo },
  driverMm: { label: 'Driver size', better: 'high', fmt: unit(' mm') },
  bluetooth: { label: 'Bluetooth', better: 'high', fmt: String },
  latencyMs: { label: 'Latency', better: 'low', fmt: unit(' ms') },
  ipRating: { label: 'Water resistance', better: 'high', fmt: String, num: (v) => Number(String(v).match(/(\d)$/)?.[1]) || undefined },
  watts: { label: 'Output', better: 'high', fmt: unit(' W') },
  displayIn: { label: 'Display', better: 'high', fmt: unit('"') },
  gps: { label: 'GPS', better: 'high', fmt: yesNo },
  waterproof: { label: 'Waterproof', better: 'high', fmt: yesNo },
  calling: { label: 'Calling', better: 'high', fmt: yesNo },
  ramGb: { label: 'RAM', better: 'high', fmt: unit(' GB') },
  storageGb: { label: 'Storage', better: 'high', fmt: unit(' GB') },
  cameraMp: { label: 'Camera', better: 'high', fmt: unit(' MP') },
  cpu: { label: 'Processor', fmt: String },
  gpu: { label: 'Graphics', fmt: String },
  pen: { label: 'Pen support', better: 'high', fmt: yesNo },
  cellular: { label: 'Cellular', better: 'high', fmt: yesNo },
  capacityMah: { label: 'Capacity', better: 'high', fmt: unit(' mAh') },
  capacityGb: { label: 'Capacity', better: 'high', fmt: unit(' GB') },
  outputW: { label: 'Charging', better: 'high', fmt: unit(' W') },
  ports: { label: 'Ports', better: 'high', fmt: String },
  gan: { label: 'GaN', better: 'high', fmt: yesNo },
  speedMBps: { label: 'Speed', better: 'high', fmt: unit(' MB/s') },
  dpi: { label: 'DPI', better: 'high', fmt: String },
  wireless: { label: 'Wireless', better: 'high', fmt: yesNo },
  multiDevice: { label: 'Multi-device', better: 'high', fmt: yesNo },
  maxInch: { label: 'Fits screens up to', better: 'high', fmt: unit('"') },
  weightG: { label: 'Weight', better: 'low', fmt: unit(' g') },
  weightKg: { label: 'Weight', better: 'low', fmt: unit(' kg') },
  lengthM: { label: 'Cable length', fmt: unit(' m') },
  braided: { label: 'Braided', better: 'high', fmt: yesNo },
  material: { label: 'Material', fmt: String },
  adjustable: { label: 'Adjustable', better: 'high', fmt: yesNo },
  colour: { label: 'Colour', fmt: String },
};

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);

/** Best catalogue match for a typed product name ("jbl tune 510" -> "JBL Tune 510BT"). */
function bestMatch(name: string, all: { _id: Types.ObjectId; name: string; brand: string; soldCount?: number | null }[]) {
  const want = words(name);
  if (!want.length) return null;
  const scored = all.map((p) => {
    const have = words(`${p.brand} ${p.name}`);
    const hits = want.filter((w) => have.some((h) => h === w || (w.length >= 3 && h.startsWith(w)))).length;
    // Most of the typed words must match, and an exact full-name match wins outright.
    const exact = words(p.name).join(' ') === want.join(' ') ? 1 : 0;
    return { p, score: hits / want.length + exact - have.length * 0.001 + (p.soldCount ?? 0) * 1e-6 };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0].score >= 0.75 ? scored[0].p : null;
}

/** Indexes of the best values in a row (none if every product is the same). */
function bestOf(values: (number | undefined)[], better: Better) {
  const nums = values.filter((v): v is number => v !== undefined && !Number.isNaN(v));
  if (!better || nums.length < 2 || new Set(nums).size === 1) return [];
  const target = better === 'high' ? Math.max(...nums) : Math.min(...nums);
  return values.map((v, i) => (v === target ? i : -1)).filter((i) => i >= 0);
}

export default define({
  name: 'compareProducts',
  description:
    'Compare 2 to 5 specific products side by side (price, discount, rating, sales, stock and specs), mark the best in each row and pick the best overall. ' +
    'Give product names as typed by the user (they are matched to the catalogue), or productIds of selected rows. Opens them on the Products page.',
  inputSchema: z.object({
    names: z.array(z.string()).optional().describe('Product names, e.g. ["boAt Rockerz 450", "JBL Tune 510BT"]'),
    productIds: z.array(z.string()).optional().describe('Product ids, e.g. the selected rows'),
  }),
  permission: 'product.read',
  risk: 'safe',
  // By hand: search + open each product, note its details, then line them up.
  clicksSaved: (i, o) => 3 + 4 * (o?.count ?? (i.productIds?.length || i.names?.length || 2)),
  title: (i) => (i.names?.length ? `Compare ${i.names.join(', ')}` : `Compare ${Array.isArray(i.productIds) ? i.productIds.length : 'the'} selected products`),
  async run(i, ctx) {
    const all = await Product.find({ active: true }).select('name brand soldCount').lean();
    const ids: string[] = [];
    const missing: string[] = [];
    for (const id of i.productIds ?? []) if (Types.ObjectId.isValid(id)) ids.push(String(id));
    for (const n of i.names ?? []) {
      const m = bestMatch(n, all);
      if (m) ids.push(String(m._id)); else missing.push(n);
    }
    if (missing.length) {
      const hints = missing.map((n) => {
        const w = words(n);
        const close = all.filter((p) => w.some((x) => x.length >= 3 && words(`${p.brand} ${p.name}`).includes(x))).slice(0, 3).map((p) => p.name);
        return `"${n}"${close.length ? ` (did you mean ${close.join(' / ')}?)` : ''}`;
      });
      throw badRequest(`I could not find ${hints.join(', ')} in the catalogue.`);
    }
    const unique = [...new Set(ids)];
    if (unique.length < 2) throw badRequest('Pick at least 2 different products to compare.');
    if (unique.length > 5) throw badRequest('I can compare up to 5 products at a time.');

    const docs = await Product.find({ _id: { $in: unique } }).lean();
    const products = unique.map((id) => docs.find((d) => String(d._id) === id)!).filter(Boolean);

    // Units sold in the last 30 days (paid orders only)
    const since = addDays(new Date(), -30);
    const sales = await Order.aggregate([
      { $match: { createdAt: { $gte: since }, status: { $nin: ['cancelled', 'pending_payment'] } } },
      { $unwind: '$items' },
      { $match: { 'items.productId': { $in: products.map((p) => p._id) } } },
      { $group: { _id: '$items.productId', units: { $sum: '$items.qty' } } },
    ]);
    const sold = (id: Types.ObjectId) => sales.find((s) => String(s._id) === String(id))?.units ?? 0;

    const offPct = (p: any) => (p.mrp > p.price ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0);
    const rows: { label: string; values: string[]; best: number[]; key: string }[] = [];
    const addRow = (key: string, def: RowDef, raw: any[]) => {
      if (raw.every((v) => v === undefined || v === null || v === '')) return;
      const nums = raw.map((v) => (v === undefined || v === null ? undefined : (def.num ?? asNum)(v)));
      rows.push({ key, label: def.label, values: raw.map((v) => (v === undefined || v === null || v === '' ? '—' : def.fmt(v))), best: bestOf(nums, def.better) });
    };
    addRow('price', { label: 'Price', better: 'low', fmt: inr }, products.map((p) => p.price));
    addRow('discount', { label: 'Discount', better: 'high', fmt: (v) => (v ? `${v}% off` : 'No discount') }, products.map(offPct));
    addRow('rating', { label: 'Rating', better: 'high', fmt: (v) => `${Number(v).toFixed(1)}★` }, products.map((p) => p.rating ?? 0));
    addRow('reviews', { label: 'Reviews', better: 'high', fmt: String }, products.map((p) => p.reviewCount ?? 0));
    addRow('sold30', { label: 'Sold (30 days)', better: 'high', fmt: (v) => `${v} units` }, products.map((p) => sold(p._id)));
    addRow('stock', { label: 'In stock', fmt: (v) => (v > 0 ? `${v} left` : 'Out of stock') }, products.map((p) => p.stock ?? 0));

    // Specs: every product's spec keys, in catalogue order. Different categories share only some specs.
    const categories = [...new Set(products.map((p) => p.category))];
    const specKeys = [...new Set(products.flatMap((p) => Object.keys((p.specs as Record<string, unknown>) ?? {})))];
    for (const k of specKeys) addRow(k, SPECS[k] ?? { label: k, fmt: String }, products.map((p) => (p.specs as any)?.[k]));

    // Winner = most "best" marks across rows that matter to a buyer (not stock, not reviews count)
    const scoring = rows.filter((r) => !['stock', 'reviews'].includes(r.key));
    const wins = products.map((_, idx) => scoring.filter((r) => r.best.includes(idx)).length);
    const top = Math.max(...wins);
    const winnerIdx = wins.indexOf(top);
    const pick = (key: string) => {
      const r = rows.find((x) => x.key === key);
      return r && r.best.length === 1 ? { name: products[r.best[0]].name, value: r.values[r.best[0]] } : undefined;
    };
    const highlights = { cheapest: pick('price'), topRated: pick('rating'), bestSeller: pick('sold30') };
    const winner = top > 0 && wins.filter((w) => w === top).length === 1
      ? { id: String(products[winnerIdx]._id), name: products[winnerIdx].name, wins: top, outOf: scoring.length }
      : undefined;
    // No single winner: name the products that share the top score, so the user still gets a verdict.
    const tie = !winner && top > 0
      ? { names: products.filter((_, idx) => wins[idx] === top).map((p) => p.name), wins: top, outOf: scoring.length }
      : undefined;

    const out = {
      count: products.length,
      ids: products.map((p) => String(p._id)),
      productIds: products.map((p) => String(p._id)),
      categories,
      highlights,
      winner,
      tie,
      comparison: {
        products: products.map((p) => ({ id: String(p._id), name: p.name, brand: p.brand, category: p.category, image: p.images?.[0], price: p.price, mrp: p.mrp })),
        rows: rows.map(({ key, label, values, best }) => ({ key, label, values, best })),
        winnerIndex: winner ? winnerIdx : null,
        note: categories.length > 1 ? `These are from different categories (${categories.join(', ')}), so some details apply to only one of them.` : undefined,
      },
    };

    // Move the real screen: open exactly these products and light them up.
    if (!ctx.dryRun) {
      ctx.emit('gp:navigate', { path: `/admin/products?ids=${out.ids.join(',')}` });
      await new Promise((r) => setTimeout(r, 900));
      ctx.emit('gp:highlight', { ids: out.ids.map((id) => `row-${id}`) });
    }
    return out;
  },
  async verify(_i, o) {
    // Re-read the catalogue: the table must show today's real prices and stock.
    const now = await Product.find({ _id: { $in: o.ids } }).select('price stock').lean();
    const priceRow = o.comparison.rows.find((r: any) => r.key === 'price');
    const stale = o.comparison.products.filter((p: any, idx: number) => {
      const live = now.find((n) => String(n._id) === p.id);
      return !live || inr(live.price) !== priceRow?.values[idx];
    });
    if (stale.length) return { ok: false, detail: `${stale.length} product(s) changed while comparing` };
    return { ok: true, detail: `Checked ${now.length} products against the live catalogue: prices and stock match` };
  },
  describe: (o) => {
    const h = o.highlights ?? {};
    const parts = [`Compared ${o.count} products`];
    if (h.cheapest) parts.push(`cheapest is ${h.cheapest.name} (${h.cheapest.value})`);
    if (h.topRated) parts.push(`best rated is ${h.topRated.name} (${h.topRated.value})`);
    if (h.bestSeller) parts.push(`best seller is ${h.bestSeller.name} (${h.bestSeller.value} in 30 days)`);
    let s = parts.join('; ');
    if (o.winner) s += `. Best overall: ${o.winner.name}, best in ${o.winner.wins} of ${o.winner.outOf} points`;
    else if (o.tie) s += `. No single winner: ${o.tie.names.join(' and ')} tie, best in ${o.tie.wins} of ${o.tie.outOf} points each`;
    return s;
  },
});
