import type { Model, FilterQuery } from 'mongoose';

export interface ListQuery { page?: number; limit?: number; sort?: string }

// Standard list response used by every admin table: { items, total, page, pages }
export async function paginate<T>(
  model: Model<T>,
  filter: FilterQuery<T>,
  q: ListQuery,
  opts: { defaultSort?: string; select?: string; populate?: string } = {},
) {
  const page = Math.max(1, Number(q.page) || 1);
  const limit = Math.min(200, Math.max(1, Number(q.limit) || 20));
  const sortStr = q.sort || opts.defaultSort || '-createdAt';
  const sort: Record<string, 1 | -1> = {};
  for (const part of sortStr.split(',')) {
    if (!part) continue;
    sort[part.replace(/^-/, '')] = part.startsWith('-') ? -1 : 1;
  }
  let query = model.find(filter).sort(sort).skip((page - 1) * limit).limit(limit);
  if (opts.select) query = query.select(opts.select);
  if (opts.populate) query = query.populate(opts.populate);
  const [items, total] = await Promise.all([query.lean(), model.countDocuments(filter)]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / limit)) };
}

// Turn ?from=2026-12-01&to=2026-12-02 into a Mongo date filter on a field.
export function dateFilter(from?: string, to?: string) {
  const f: Record<string, Date> = {};
  if (from) { const d = new Date(from); d.setHours(0, 0, 0, 0); f.$gte = d; }
  if (to) { const d = new Date(to); d.setHours(23, 59, 59, 999); f.$lte = d; }
  return Object.keys(f).length ? f : undefined;
}

export function numRange(min?: string | number, max?: string | number) {
  const f: Record<string, number> = {};
  if (min !== undefined && min !== '') f.$gte = Number(min);
  if (max !== undefined && max !== '') f.$lte = Number(max);
  return Object.keys(f).length ? f : undefined;
}

export function toCSV(rows: Record<string, unknown>[], columns?: string[]) {
  if (!rows.length) return '';
  const cols = columns ?? Object.keys(rows[0]);
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : v instanceof Date ? v.toISOString() : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
}
