import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../src/app';
import { connectDB } from '../src/lib/db';
import { seed } from '../src/seed/seed';
import { GoalRun } from '../src/models/System';

export const app = createApp();
let ready: Promise<void> | null = null;

/** Connect + seed the test database once per test file. */
export function setupDB() {
  ready ??= (async () => {
    if (mongoose.connection.readyState !== 1) await connectDB();
    await seed({ quiet: true });
  })();
  return ready;
}

/** A logged-in supertest agent for a demo role. */
export async function as(role: 'viewer' | 'support' | 'manager' | 'admin' | 'seller' | 'customer') {
  const agent = request.agent(app);
  const appHeader = role === 'customer' ? 'store' : 'admin';
  await agent.post('/api/v1/auth/demo-login').set('x-app', appHeader).send({ role }).expect(200);
  const call = (method: 'get' | 'post' | 'patch' | 'delete', url: string, body?: unknown) => {
    const r = agent[method](url).set('x-app', appHeader);
    return body ? r.send(body) : r;
  };
  return { agent, get: (u: string) => call('get', u), post: (u: string, b?: unknown) => call('post', u, b ?? {}), patch: (u: string, b?: unknown) => call('patch', u, b ?? {}) };
}

/** Wait until a goal run leaves the "running" state. */
export async function waitRun(id: string, ms = 60_000) {
  const end = Date.now() + ms;
  for (;;) {
    const r = await GoalRun.findById(id).lean();
    if (r && r.status !== 'running') return r;
    if (Date.now() > end) throw new Error(`run ${id} still running`);
    await new Promise((res) => setTimeout(res, 300));
  }
}
