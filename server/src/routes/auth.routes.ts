import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User';
import { ah, HttpError } from '../lib/errors';
import { parse } from '../lib/validate';
import { cookieName, GUEST_COOKIE, guestIdOf, requireAuth, setAuthCookie } from '../middleware/auth';
import { mergeGuestCart } from '../modules/shop.service';
import { ADMIN_ROLES, ROLE_PERMISSIONS, REFUND_LIMIT, Role } from '../lib/rbac';
import { socketToken } from '../lib/socket';
import { rateLimit } from '../lib/redis';

export const authRouter = Router();

// Each app only accepts its own kind of account:
//   store  -> customers,  seller portal -> sellers,  admin -> staff
type Portal = 'store' | 'seller' | 'staff';
const PORTAL_ROLES: Record<Portal, Role[]> = { store: ['customer'], seller: ['seller'], staff: ADMIN_ROLES };
const PORTAL_NAME: Record<Portal, string> = { store: 'the store', seller: 'the Seller Portal', staff: 'the Staff Admin' };

const publicUser = (u: any) => ({
  id: String(u._id), name: u.name, email: u.email, role: u.role, phone: u.phone, city: u.city,
  avatarColor: u.avatarColor, prefs: { theme: u.prefs?.theme ?? 'light', pincode: u.prefs?.pincode ?? '', recent: u.prefs?.recent ?? [] }, seller: u.role === 'seller' ? u.seller : undefined,
  permissions: ROLE_PERMISSIONS[u.role as Role],
  refundLimit: Number.isFinite(REFUND_LIMIT[u.role as Role]) ? REFUND_LIMIT[u.role as Role] : null,
});

/** Log the user in; a shopper's visitor cart (from before login) moves into their account cart. */
async function signIn(req: Parameters<typeof setAuthCookie>[0], res: Parameters<typeof setAuthCookie>[1], u: { _id: unknown; role?: string | null }) {
  setAuthCookie(req, res, String(u._id));
  const guestId = guestIdOf(req);
  if (guestId && u.role === 'customer' && cookieName(req) === 'gp_store') {
    await mergeGuestCart(guestId, String(u._id));
    res.clearCookie(GUEST_COOKIE);
  }
}

const signupSchema = z.object({
  name: z.string().min(2).max(60),
  email: z.string().email(),
  password: z.string().min(6).max(100),
  phone: z.string().max(20).optional(),
  city: z.string().max(60).optional(),
  accountType: z.enum(['customer', 'seller']).default('customer'),
  storeName: z.string().max(80).optional(),
  gstin: z.string().max(20).optional(),
});

authRouter.post('/signup', ah(async (req, res) => {
  const b = parse(signupSchema, req.body);
  if (b.accountType === 'seller' && !b.storeName) throw new HttpError(400, 'Store name is required for sellers');
  if (await User.exists({ email: b.email.toLowerCase() })) throw new HttpError(409, 'An account with this email already exists');
  const u = await User.create({
    name: b.name, email: b.email, phone: b.phone, city: b.city, role: b.accountType,
    passwordHash: await bcrypt.hash(b.password, 10),
    seller: b.accountType === 'seller' ? { storeName: b.storeName, gstin: b.gstin, approved: true } : undefined,
    avatarColor: ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#0ea5e9'][Math.floor(Math.random() * 5)],
  });
  await signIn(req, res, u);
  res.status(201).json({ user: publicUser(u) });
}));

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1), portal: z.enum(['store', 'seller', 'staff']).default('store') });

authRouter.post('/login', ah(async (req, res) => {
  const b = parse(loginSchema, req.body);
  if ((await rateLimit(`login:${req.ip}`, 30, 600)) < 0) throw new HttpError(429, 'Too many login tries. Wait 10 minutes.');
  const u = await User.findOne({ email: b.email.toLowerCase() });
  if (!u || !(await bcrypt.compare(b.password, u.passwordHash))) throw new HttpError(401, 'Wrong email or password');
  if (u.blocked) throw new HttpError(403, 'This account is blocked. Please contact support.');
  if (!PORTAL_ROLES[b.portal].includes(u.role as Role)) {
    const right = (Object.keys(PORTAL_ROLES) as Portal[]).find((p) => PORTAL_ROLES[p].includes(u.role as Role))!;
    throw new HttpError(403, `This is a ${u.role} account. Please log in through ${PORTAL_NAME[right]}.`);
  }
  await signIn(req, res, u);
  res.json({ user: publicUser(u) });
}));

// One-click demo logins so judges can switch roles fast.
const DEMO_EMAIL: Record<string, string> = {
  viewer: 'viewer@goalpilot.dev', support: 'support@goalpilot.dev', manager: 'manager@goalpilot.dev',
  admin: 'admin@goalpilot.dev', seller: 'seller@goalpilot.dev', customer: 'rahul@example.com',
};
authRouter.post('/demo-login', ah(async (req, res) => {
  const { role } = parse(z.object({ role: z.enum(['viewer', 'support', 'manager', 'admin', 'seller', 'customer']) }), req.body);
  const u = await User.findOne({ email: DEMO_EMAIL[role] });
  if (!u) throw new HttpError(404, 'Demo users not found. Run "npm run seed" first.');
  await signIn(req, res, u);
  res.json({ user: publicUser(u) });
}));

authRouter.post('/logout', (req, res) => {
  res.clearCookie(cookieName(req));
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, ah(async (req, res) => {
  const u = await User.findById(req.user!.id).lean();
  res.json({ user: publicUser(u) });
}));

authRouter.get('/socket-token', requireAuth, (req, res) => {
  res.json({ token: socketToken(req.user!.id, req.user!.role) });
});

// ---- profile (all account types) ----
authRouter.patch('/me', requireAuth, ah(async (req, res) => {
  const b = parse(z.object({ name: z.string().min(2).max(60).optional(), phone: z.string().max(20).optional(), city: z.string().max(60).optional(), avatarColor: z.string().max(10).optional(), storeName: z.string().max(80).optional(), gstin: z.string().max(20).optional() }), req.body);
  const u = await User.findById(req.user!.id);
  if (!u) throw new HttpError(404, 'User not found');
  if (b.name) u.name = b.name;
  if (b.phone !== undefined) u.phone = b.phone;
  if (b.city !== undefined) u.city = b.city;
  if (b.avatarColor) u.avatarColor = b.avatarColor;
  if (u.role === 'seller' && (b.storeName || b.gstin)) u.seller = { ...(u.seller as any), ...(b.storeName ? { storeName: b.storeName } : {}), ...(b.gstin ? { gstin: b.gstin } : {}) };
  await u.save();
  res.json({ user: publicUser(u) });
}));

authRouter.patch('/me/prefs', requireAuth, ah(async (req, res) => {
  const recentItem = z.object({ productId: z.string().max(40), name: z.string().max(200), slug: z.string().max(200), price: z.number(), mrp: z.number(), image: z.string().max(500).optional(), rating: z.number().optional(), reviewCount: z.number().optional(), stock: z.number().optional(), brand: z.string().max(80).optional() });
  const b = parse(z.object({ theme: z.enum(['light', 'dark']).optional(), pincode: z.string().regex(/^\d{6}$/).optional(), viewed: recentItem.optional() }), req.body);
  const u = await User.findById(req.user!.id);
  if (!u) throw new HttpError(404, 'User not found');
  const prefs: any = u.prefs ?? {};
  if (b.theme) prefs.theme = b.theme;
  if (b.pincode) prefs.pincode = b.pincode;
  if (b.viewed) prefs.recent = [b.viewed, ...(prefs.recent ?? []).filter((x: any) => x.productId !== b.viewed!.productId)].slice(0, 8);
  u.set('prefs', prefs);
  await u.save();
  res.json({ user: publicUser(u) });
}));

authRouter.post('/me/password', requireAuth, ah(async (req, res) => {
  const b = parse(z.object({ current: z.string(), next: z.string().min(6).max(100) }), req.body);
  const u = await User.findById(req.user!.id);
  if (!u || !(await bcrypt.compare(b.current, u.passwordHash))) throw new HttpError(400, 'Current password is wrong');
  u.passwordHash = await bcrypt.hash(b.next, 10);
  await u.save();
  res.json({ ok: true });
}));
