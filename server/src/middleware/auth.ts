import type { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { User } from '../models/User';
import { ADMIN_ROLES, can, Permission, Role } from '../lib/rbac';
import { Actor } from '../lib/actor';
import { HttpError } from '../lib/errors';

// Store and admin use different cookie names, so a customer login on the store
// does not log out the admin on the same machine.
export const cookieName = (req: Request) => (req.get('x-app') === 'admin' || req.query?.app === 'admin' ? 'gp_admin' : 'gp_store');

export function setAuthCookie(req: Request, res: Response, userId: string) {
  const token = jwt.sign({ sub: userId }, env.JWT_SECRET, { expiresIn: '7d' });
  res.cookie(cookieName(req), token, {
    httpOnly: true,
    sameSite: env.isProd ? 'none' : 'lax',
    secure: env.isProd,
    maxAge: 7 * 24 * 3600 * 1000,
  });
}

// ---- Visitor (guest) cart cookie: a random id, no personal data. The cart itself is in MongoDB. ----
export const GUEST_COOKIE = 'gp_guest';
const guestOk = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{32}$/.test(v);

/** Whose cart this request is about. For a visitor, create the cookie only when `create` (adding items). */
export function cartOwner(req: Request, res: Response, create: boolean): { userId: string } | { guestId: string } {
  if (req.user) return { userId: req.user.id };
  let id = req.cookies?.[GUEST_COOKIE];
  if (!guestOk(id)) {
    id = crypto.randomBytes(16).toString('hex');
    if (create) {
      res.cookie(GUEST_COOKIE, id, { httpOnly: true, sameSite: env.isProd ? 'none' : 'lax', secure: env.isProd, maxAge: 30 * 24 * 3600 * 1000 });
      req.cookies[GUEST_COOKIE] = id;
    }
  }
  return { guestId: id };
}

/** The visitor's cart id, if they had one (used at login to merge it into the account). */
export const guestIdOf = (req: Request) => (guestOk(req.cookies?.[GUEST_COOKIE]) ? (req.cookies[GUEST_COOKIE] as string) : undefined);

export interface AuthUser { id: string; name: string; email: string; role: Role }
declare module 'express-serve-static-core' {
  interface Request { user?: AuthUser }
}

export async function loadUser(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[cookieName(req)];
  if (!token) return next();
  try {
    const p = jwt.verify(token, env.JWT_SECRET) as { sub: string };
    const u = await User.findById(p.sub).lean();
    if (u && !u.blocked) req.user = { id: String(u._id), name: u.name, email: u.email, role: u.role as Role };
  } catch {
    /* bad or old token: treat as logged out */
  }
  next();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(new HttpError(401, 'Please log in'));
  next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(new HttpError(401, 'Please log in'));
  if (!ADMIN_ROLES.includes(req.user.role)) return next(new HttpError(403, 'Admin panel is for staff only'));
  next();
}

// Server-side permission check (the UI hides buttons too, but this is the real guard).
export const requirePerm = (perm: Permission) => (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user) return next(new HttpError(401, 'Please log in'));
  if (!can(req.user.role, perm)) return next(new HttpError(403, `Your role (${req.user.role}) cannot do this (needs ${perm})`));
  next();
};

export const actorOf = (req: Request): Actor => ({
  id: req.user!.id,
  name: req.user!.name,
  role: req.user!.role,
  type: 'human',
});
