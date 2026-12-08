// Runs go through a BullMQ queue on Redis (good for long bulk jobs, survives a busy API).
// If Redis is not available, runs start directly in this process.
import { Queue, Worker } from 'bullmq';
import { env } from '../config/env';
import type { Actor } from '../lib/actor';
import { executeRun } from './executor';
import { GoalRun } from '../models/System';

let queue: Queue | null = null;

export async function startQueue() {
  if (!env.REDIS_URL || env.isTest) return;
  try {
    const url = new URL(env.REDIS_URL);
    const connection = {
      host: url.hostname, port: Number(url.port || 6379), password: url.password || undefined, username: url.username || undefined,
      tls: url.protocol === 'rediss:' ? {} : undefined, maxRetriesPerRequest: null as null,
    };
    queue = new Queue('goalpilot', { connection });
    await queue.waitUntilReady();
    new Worker('goalpilot', async (job) => {
      await executeRun(job.data.runId, job.data.actor, job.data.watcherId);
    }, { connection, concurrency: 4 });
    console.log('✓ BullMQ queue ready');
  } catch (e) {
    queue = null;
    console.warn('! Redis queue not available, running goals in-process:', (e as Error).message);
  }
}

export async function enqueueRun(runId: string, actor: Actor, watcherId?: string) {
  const fail = async (e: unknown) => {
    console.error('run failed', e);
    await GoalRun.updateOne({ _id: runId }, { $set: { status: 'failed', summary: `Internal error: ${(e as Error).message}` } });
  };
  if (queue) {
    try {
      await queue.add('run', { runId, actor, watcherId }, { removeOnComplete: 100, removeOnFail: 100 });
      return;
    } catch { /* fall back below */ }
  }
  setImmediate(() => { executeRun(runId, actor, watcherId).catch(fail); });
}
