// Reports and dashboard numbers. Done with simple queries + JS grouping so it is easy to read
// and works on any MongoDB-compatible database. Fine for thousands of orders.
import { Order, Payment, Refund } from '../models/Shop';
import { Product } from '../models/Product';
import { AuditLog, GoalRun } from '../models/System';
import { addDays, endOfDay, startOfDay, ymd } from '../lib/format';

export interface SalesQuery {
  from?: string; to?: string; days?: number;
  groupBy?: 'day' | 'category' | 'product' | 'brand';
  brands?: string[]; categories?: string[];
}

function range(q: { from?: string; to?: string; days?: number }) {
  const to = q.to ? endOfDay(new Date(q.to)) : endOfDay(new Date());
  const from = q.from ? startOfDay(new Date(q.from)) : startOfDay(addDays(to, -((q.days ?? 30) - 1)));
  return { from, to };
}

const PAID = { paymentStatus: 'success', status: { $ne: 'cancelled' } };

export async function salesReport(q: SalesQuery) {
  const { from, to } = range(q);
  const groupBy = q.groupBy ?? 'day';
  const orders = await Order.find({ ...PAID, createdAt: { $gte: from, $lte: to } }).select('items total createdAt').lean();
  const brandSet = q.brands?.length ? new Set(q.brands.map((b) => b.toLowerCase())) : null;
  const catSet = q.categories?.length ? new Set(q.categories.map((c) => c.toLowerCase())) : null;
  const map = new Map<string, { key: string; revenue: number; units: number; orders: number }>();
  if (groupBy === 'day') for (let d = new Date(from); d <= to; d = addDays(d, 1)) map.set(ymd(d), { key: ymd(d), revenue: 0, units: 0, orders: 0 });
  let totalRevenue = 0;
  let totalUnits = 0;
  for (const o of orders) {
    const seen = new Set<string>();
    for (const it of o.items) {
      if (brandSet && !brandSet.has(String(it.brand).toLowerCase())) continue;
      if (catSet && !catSet.has(String(it.category).toLowerCase())) continue;
      const key = groupBy === 'day' ? ymd(o.createdAt!) : groupBy === 'category' ? String(it.category) : groupBy === 'brand' ? String(it.brand) : String(it.name);
      const row = map.get(key) ?? { key, revenue: 0, units: 0, orders: 0 };
      const amt = (it.price ?? 0) * (it.qty ?? 0);
      row.revenue += amt;
      row.units += it.qty ?? 0;
      if (!seen.has(key)) { row.orders++; seen.add(key); }
      map.set(key, row);
      totalRevenue += amt;
      totalUnits += it.qty ?? 0;
    }
  }
  let rows = [...map.values()].map((r) => ({ ...r, revenue: Math.round(r.revenue) }));
  if (groupBy !== 'day') rows.sort((a, b) => b.revenue - a.revenue);
  if (groupBy === 'product') rows = rows.slice(0, 50);
  return { from: ymd(from), to: ymd(to), groupBy, rows, totalRevenue: Math.round(totalRevenue), totalUnits };
}

export async function stockReport(q: { maxStock?: number; category?: string } = {}) {
  const f: Record<string, unknown> = { active: true };
  if (q.maxStock !== undefined) f.stock = { $lte: Number(q.maxStock) };
  if (q.category) f.category = q.category;
  const rows = await Product.find(f).select('name brand category stock price soldCount').sort('stock').lean();
  return { rows };
}

export async function paymentsReport(q: { from?: string; to?: string; days?: number }) {
  const { from, to } = range({ days: 14, ...q });
  const pays = await Payment.find({ createdAt: { $gte: from, $lte: to } }).select('status method errorReason amount createdAt').lean();
  const byDay = new Map<string, { key: string; success: number; failed: number; pending: number }>();
  for (let d = new Date(from); d <= to; d = addDays(d, 1)) byDay.set(ymd(d), { key: ymd(d), success: 0, failed: 0, pending: 0 });
  const byReason: Record<string, number> = {};
  const byMethod: Record<string, { success: number; failed: number }> = {};
  for (const p of pays) {
    const row = byDay.get(ymd(p.createdAt!));
    if (row) row[p.status as 'success' | 'failed' | 'pending']++;
    if (p.status === 'failed') byReason[p.errorReason ?? 'unknown'] = (byReason[p.errorReason ?? 'unknown'] ?? 0) + 1;
    byMethod[p.method ?? 'card'] ??= { success: 0, failed: 0 };
    if (p.status !== 'pending') byMethod[p.method ?? 'card'][p.status as 'success' | 'failed']++;
  }
  const failed = pays.filter((p) => p.status === 'failed').length;
  return { from: ymd(from), to: ymd(to), rows: [...byDay.values()], byReason, byMethod, failed, total: pays.length, failRate: pays.length ? failed / pays.length : 0 };
}

/** Days of stock left = stock / average units sold per day (last N days). */
export async function forecastStock(q: { days?: number; lookbackDays?: number; category?: string } = {}) {
  const horizon = q.days ?? 7;
  const lookback = q.lookbackDays ?? 30;
  const from = startOfDay(addDays(new Date(), -lookback + 1));
  const orders = await Order.find({ ...PAID, createdAt: { $gte: from } }).select('items').lean();
  const sold = new Map<string, number>();
  for (const o of orders) for (const it of o.items) sold.set(String(it.productId), (sold.get(String(it.productId)) ?? 0) + (it.qty ?? 0));
  const pf: Record<string, unknown> = { active: true };
  if (q.category) pf.category = q.category;
  const products = await Product.find(pf).select('name brand category stock price').lean();
  const rows = products.map((p) => {
    const perDay = (sold.get(String(p._id)) ?? 0) / lookback;
    const daysLeft = perDay > 0 ? p.stock / perDay : Infinity;
    return {
      id: String(p._id), name: p.name, brand: p.brand, category: p.category, stock: p.stock,
      perDay: Math.round(perDay * 100) / 100, daysLeft: Number.isFinite(daysLeft) ? Math.round(daysLeft * 10) / 10 : null,
      runsOut: Number.isFinite(daysLeft) && daysLeft <= horizon,
    };
  });
  rows.sort((a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999));
  return { horizonDays: horizon, rows, atRisk: rows.filter((r) => r.runsOut) };
}

export async function dashboard() {
  const now = new Date();
  const today = startOfDay(now);
  const week = startOfDay(addDays(now, -6));
  const month = startOfDay(addDays(now, -29));
  const orders = await Order.find({ createdAt: { $gte: month } }).select('total status paymentStatus createdAt items').lean();
  const rev = (from: Date) => Math.round(orders.filter((o) => o.createdAt! >= from && o.paymentStatus === 'success' && o.status !== 'cancelled').reduce((s, o) => s + (o.total ?? 0), 0));
  const allStatus = await Order.find({}).select('status').lean();
  const byStatus: Record<string, number> = {};
  for (const o of allStatus) byStatus[o.status] = (byStatus[o.status] ?? 0) + 1;
  const pays = await Payment.find({ createdAt: { $gte: week } }).select('status createdAt').lean();
  const failedToday = await Payment.countDocuments({ status: 'failed', createdAt: { $gte: today } });
  const failedTotal = await Payment.countDocuments({ status: 'failed' });
  const lowStock = await Product.find({ active: true, stock: { $lte: 10 } }).select('name stock brand').sort('stock').limit(8).lean();
  const sales = await salesReport({ days: 30, groupBy: 'day' });
  const top = await salesReport({ days: 30, groupBy: 'product' });
  const gpWeek = await GoalRun.find({ createdAt: { $gte: week }, status: 'done' }).select('clicksSaved timeTakenMs').lean();
  const pendingRefunds = await Refund.countDocuments({ status: 'requested' });
  return {
    revenue: { today: rev(today), week: rev(week), month: rev(month) },
    ordersToday: orders.filter((o) => o.createdAt! >= today).length,
    byStatus,
    failedPaymentRate: pays.length ? pays.filter((p) => p.status === 'failed').length / pays.length : 0,
    failedToday, failedTotal, pendingRefunds,
    lowStock,
    salesByDay: sales.rows,
    topProducts: top.rows.slice(0, 6),
    goalpilot: { goalsThisWeek: gpWeek.length, clicksSavedThisWeek: gpWeek.reduce((s, g) => s + (g.clicksSaved ?? 0), 0) },
  };
}

export async function notifications() {
  const items: { id: string; kind: string; text: string; link: string }[] = [];
  const low = await Product.countDocuments({ active: true, stock: { $lte: 5 } });
  if (low) items.push({ id: 'low-stock', kind: 'warning', text: `${low} products have 5 or fewer units left`, link: '/products?maxStock=5' });
  const since = addDays(new Date(), -1);
  const failed = await Payment.countDocuments({ status: 'failed', createdAt: { $gte: since } });
  if (failed >= 3) items.push({ id: 'failed-payments', kind: 'danger', text: `${failed} payments failed in the last 24 hours`, link: `/payments?status=failed&from=${ymd(since)}` });
  const refunds = await Refund.countDocuments({ status: 'requested' });
  if (refunds) items.push({ id: 'refund-requests', kind: 'info', text: `${refunds} refund requests are waiting`, link: '/refunds?status=requested' });
  const recentGp = await AuditLog.countDocuments({ actorType: 'goalpilot', time: { $gte: since } });
  if (recentGp) items.push({ id: 'gp', kind: 'info', text: `GoalPilot did ${recentGp} actions in the last 24 hours`, link: '/audit?actorType=goalpilot' });
  return items;
}
