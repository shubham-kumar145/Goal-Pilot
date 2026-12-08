// Base for RTK Query in both apps. Cookies carry the login; x-app picks which cookie.
import { fetchBaseQuery } from '@reduxjs/toolkit/query/react';

export const API_ORIGIN: string = (import.meta as any).env?.VITE_API_URL || '';
export const apiUrl = (p: string) => `${API_ORIGIN}/api/v1${p}`;

export const makeBaseQuery = (app: 'admin' | 'store') =>
  fetchBaseQuery({
    baseUrl: `${API_ORIGIN}/api/v1`,
    credentials: 'include',
    prepareHeaders: (h) => { h.set('x-app', app); return h; },
  });

/** Plain fetch helper for one-off calls (same cookies + headers). */
export async function call<T = any>(app: 'admin' | 'store', path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(apiUrl(path), {
    credentials: 'include',
    ...init,
    headers: { 'Content-Type': 'application/json', 'x-app': app, ...(init.headers ?? {}) },
  });
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text();
  if (!res.ok) throw new Error((data as any)?.error ?? `Request failed (${res.status})`);
  return data as T;
}

/** Product pictures can be our own paths (/api/v1/...) or full Cloudinary URLs. */
export const imgSrc = (u?: string | null) => (!u ? '' : /^(https?:|data:|blob:)/.test(u) ? u : `${API_ORIGIN}${u}`);

/** Shrink a picture in the browser (max 1600px, JPEG/WEBP) so uploads stay small and fast. */
async function shrink(file: File, max = 1600): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('Could not read this image')); i.src = url; });
    const k = Math.min(1, max / Math.max(im.width, im.height));
    if (k === 1 && file.size < 900_000 && file.type !== 'image/png') return await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(file); });
    const c = document.createElement('canvas');
    c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
    const ctx = c.getContext('2d')!;
    if (file.type !== 'image/png') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL(file.type === 'image/png' ? 'image/webp' : 'image/jpeg', 0.86);
  } finally { URL.revokeObjectURL(url); }
}

/** Upload one picture. Returns its URL (stored in Cloudinary). */
export async function uploadImage(app: 'admin' | 'store', file: File, folder: 'products' | 'refunds' = 'products'): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file');
  if (file.size > 15 * 1024 * 1024) throw new Error('Image is too big (max 15 MB)');
  const data = await shrink(file);
  const r = await call<{ url: string }>(app, '/uploads/image', { method: 'POST', body: JSON.stringify({ data, folder }) });
  return r.url;
}

export const errMsg = (e: unknown) => (e as any)?.data?.error ?? (e as any)?.message ?? 'Something went wrong';
