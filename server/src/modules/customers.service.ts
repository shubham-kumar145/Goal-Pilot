import { Types } from 'mongoose';
import { User } from '../models/User';
import { Order, MockEmail } from '../models/Shop';
import { Actor, audit } from '../lib/actor';
import { badRequest, notFound } from '../lib/errors';
import { escapeRegex } from '../lib/format';
import { dateFilter } from '../lib/paginate';

export interface CustomerSearch {
  q?: string; name?: string; email?: string; city?: string; blocked?: string | boolean;
  minSpend?: number | string; minOrders?: number | string; minCancelled?: number | string;
  from?: string; to?: string; ids?: string[]; page?: number; limit?: number; sort?: string;
}

/**
 * Customer search with order stats (spend, order count, cancelled count).
 * Stats are computed in code so this works on any MongoDB-compatible database.
 */
export async function searchCustomers(s: CustomerSearch) {
  const f: Record<string, unknown> = { role: 'customer' };
  const text = s.q || s.name;
  if (text) f.$or = [{ name: { $regex: escapeRegex(text), $options: 'i' } }, { email: { $regex: escapeRegex(text), $options: 'i' } }];
  if (s.email) f.email = s.email.toLowerCase();
  if (s.city) f.city = { $regex: `^${escapeRegex(s.city)}$`, $options: 'i' };
  if (s.blocked !== undefined && s.blocked !== '') f.blocked = s.blocked === true || s.blocked === 'true';
  if (s.ids?.length) f._id = { $in: s.ids.map((i) => new Types.ObjectId(i)) };
  const users = await User.find(f).select('name email city phone blocked createdAt').lean();

  const of: Record<string, unknown> = { userId: { $in: users.map((u) => u._id) } };
  const d = dateFilter(s.from, s.to);
  if (d) of.createdAt = d;
  const orders = await Order.find(of).select('userId total status paymentStatus').lean();
  const stats = new Map<string, { spend: number; orders: number; cancelled: number }>();
  for (const o of orders) {
    const k = String(o.userId);
    const st = stats.get(k) ?? { spend: 0, orders: 0, cancelled: 0 };
    st.orders++;
    if (o.status === 'cancelled') st.cancelled++;
    else if (o.paymentStatus === 'success') st.spend += o.total ?? 0;
    stats.set(k, st);
  }
  let rows = users.map((u) => ({ ...u, ...(stats.get(String(u._id)) ?? { spend: 0, orders: 0, cancelled: 0 }) }));
  if (s.minSpend) rows = rows.filter((r) => r.spend >= Number(s.minSpend));
  if (s.minOrders) rows = rows.filter((r) => r.orders >= Number(s.minOrders));
  if (s.minCancelled) rows = rows.filter((r) => r.cancelled >= Number(s.minCancelled));

  const sort = s.sort || '-spend';
  const key = sort.replace('-', '') as keyof (typeof rows)[number];
  const dir = sort.startsWith('-') ? -1 : 1;
  rows.sort((a, b) => ((a[key] as any) > (b[key] as any) ? dir : (a[key] as any) < (b[key] as any) ? -dir : 0));
  const page = Math.max(1, Number(s.page) || 1);
  const limit = Math.min(200, Number(s.limit) || 20);
  return { items: rows.slice((page - 1) * limit, page * limit), total: rows.length, page, pages: Math.max(1, Math.ceil(rows.length / limit)), allIds: rows.map((r) => String(r._id)) };
}

export async function getCustomer(id: string) {
  const u = await User.findOne({ _id: id, role: 'customer' }).select('-passwordHash').lean();
  if (!u) throw notFound('Customer');
  const orders = await Order.find({ userId: u._id }).sort('-createdAt').lean();
  const emails = await MockEmail.find({ customerId: u._id }).sort('-createdAt').limit(20).lean();
  const spend = orders.filter((o) => o.paymentStatus === 'success' && o.status !== 'cancelled').reduce((s, o) => s + (o.total ?? 0), 0);
  return { ...u, orders, emails, spend, orderCount: orders.length };
}

export async function setBlocked(actor: Actor, id: string, blocked: boolean) {
  const u = await User.findOne({ _id: id, role: 'customer' });
  if (!u) throw notFound('Customer');
  const before = { blocked: u.blocked };
  u.blocked = blocked;
  await u.save();
  await audit(actor, {
    action: blocked ? 'customer.block' : 'customer.unblock', targetType: 'customer', targetId: String(u._id), targetLabel: u.name,
    before, after: { blocked }, undoable: true,
  });
  return { id: String(u._id), name: u.name, blocked };
}

const TEMPLATES: Record<string, { subject: string; body: string }> = {
  apology: { subject: 'Sorry for the trouble, {name}', body: 'Hi {name},\n\nWe are sorry for the trouble with your recent order. Please use code {coupon} on your next purchase.\n\n— Team {store}' },
  payment_retry: { subject: 'Your payment went through', body: 'Hi {name},\n\nGood news: we retried your payment and it was successful. Your order is now being packed.\n\n— Team {store}' },
  custom: { subject: '{subject}', body: '{body}' },
};

export async function sendEmail(
  actor: Actor,
  input: { customerId: string; template?: string; subject?: string; body?: string; coupon?: string },
) {
  const u = await User.findById(input.customerId);
  if (!u) throw notFound('Customer');
  const t = TEMPLATES[input.template ?? 'custom'] ?? TEMPLATES.custom;
  if ((input.template ?? 'custom') === 'custom' && !input.body) throw badRequest('Email body is required');
  const fill = (s: string) =>
    s.replace(/{name}/g, u.name.split(' ')[0]).replace(/{coupon}/g, input.coupon ?? '').replace(/{store}/g, 'GoalPilot Gadgets')
      .replace(/{subject}/g, input.subject ?? 'Message from GoalPilot Gadgets').replace(/{body}/g, input.body ?? '');
  const mail = await MockEmail.create({
    customerId: u._id, to: u.email, toName: u.name, subject: fill(t.subject), body: fill(t.body), sentBy: actor.name, sentByType: actor.type,
  });
  await audit(actor, { action: 'customer.email', targetType: 'customer', targetId: String(u._id), targetLabel: u.name, after: { subject: mail.subject } });
  return mail.toObject();
}
