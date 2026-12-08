// Redis holds rate-limit counters and cached AI plans (short-lived data only).
// Nothing important lives here. If Redis is down, limits are skipped and the cache is empty.
// The in-memory maps are used only by automated tests (no Redis there).
import IORedis from 'ioredis';
import { env } from '../config/env';

let client: IORedis | null = null;
let ready = false;

export function getRedis(): IORedis | null {
  if (!env.REDIS_URL || env.isTest) return null;
  if (!client) {
    client = new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null, lazyConnect: false, enableOfflineQueue: false });
    client.on('ready', () => { ready = true; console.log('✓ Redis connected'); });
    client.on('error', () => { ready = false; });
    client.on('end', () => { ready = false; });
  }
  return client;
}
export const redisReady = () => ready && !!client;

// ---- memory fallbacks ----
const memCounters = new Map<string, { count: number; resetAt: number }>();
const memCache = new Map<string, { value: string; expiresAt: number }>();

/** Fixed-window rate limit. Returns remaining count, or -1 if over the limit. */
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<number> {
  const r = getRedis();
  if (r && redisReady()) {
    const n = await r.incr(key);
    if (n === 1) await r.expire(key, windowSec);
    return n > limit ? -1 : limit - n;
  }
  if (!env.isTest) return limit - 1; // Redis down: do not block users
  const now = Date.now();
  const c = memCounters.get(key);
  if (!c || c.resetAt < now) {
    memCounters.set(key, { count: 1, resetAt: now + windowSec * 1000 });
    return limit - 1;
  }
  c.count++;
  return c.count > limit ? -1 : limit - c.count;
}

export async function cacheGet(key: string): Promise<string | null> {
  const r = getRedis();
  if (r && redisReady()) return r.get(key);
  if (!env.isTest) return null;
  const v = memCache.get(key);
  if (!v || v.expiresAt < Date.now()) return null;
  return v.value;
}

export async function cacheSet(key: string, value: string, ttlSec: number) {
  const r = getRedis();
  if (r && redisReady()) { await r.set(key, value, 'EX', ttlSec); return; }
  if (!env.isTest) return;
  memCache.set(key, { value, expiresAt: Date.now() + ttlSec * 1000 });
}

export function resetMemoryLimits() { memCounters.clear(); memCache.clear(); }
