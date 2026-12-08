/**
 * Which AI answers: Gemini first, then Groq (backup), each only if its key is set.
 * A provider whose quota is used up is paused by its gate (lib/geminiGate.ts) and skipped at once.
 * If every provider fails, the caller uses the built-in planner (ai/offline.ts).
 */
import { env } from '../../config/env';
import { AiUnavailable } from '../../lib/geminiGate';
import type { GoalContext, Intent, PlannedStep } from '../types';
import { geminiIntent, geminiPlan, geminiRepair, geminiSummarize } from './gemini';
import { groqIntent, groqPlan, groqRepair, groqSummarize } from './groq';

export type Provider = 'gemini' | 'groq';
export const PROVIDER_LABEL: Record<Provider, string> = { gemini: 'Gemini', groq: 'Groq' };

/** Providers with a key, in order; `prefer` goes first (e.g. the one that understood the goal). */
export function providers(prefer?: string): Provider[] {
  const list: Provider[] = [];
  if (env.GEMINI_API_KEY) list.push('gemini');
  if (env.GROQ_API_KEY) list.push('groq');
  const p = list.find((x) => prefer?.startsWith(x));
  return p ? [p, ...list.filter((x) => x !== p)] : list;
}

export interface AiResult<T> { value: T; provider: Provider; skipped: string[] }

/** Try each provider in turn; `skipped` says why earlier ones were not used. */
async function firstWorking<T>(fns: Record<Provider, () => Promise<T>>, prefer?: string): Promise<AiResult<T>> {
  const skipped: string[] = [];
  for (const p of providers(prefer)) {
    try {
      return { value: await fns[p](), provider: p, skipped };
    } catch (e) {
      skipped.push(`${(e as Error).message}`);
    }
  }
  throw new AiUnavailable(skipped.join('; ') || 'no AI key is set');
}

/** Note for the run when a backup provider answered. */
export const backupNote = (r: AiResult<unknown>) =>
  r.skipped.length ? `${r.skipped.join('; ')}. Used ${PROVIDER_LABEL[r.provider]} instead.` : null;

export function aiIntent(goal: string, ctx: GoalContext) {
  const check = (i: Intent) => {
    if (!i?.intent || !i.entities) throw new Error('the AI returned an unclear answer');
    return i;
  };
  return firstWorking<Intent>({
    gemini: async () => check(await geminiIntent(goal, ctx)),
    groq: async () => check(await groqIntent(goal, ctx)),
  });
}

export function aiPlan(goal: string, intent: Intent, ctx: GoalContext, prefer?: string) {
  return firstWorking<PlannedStep[]>({ gemini: () => geminiPlan(goal, intent, ctx), groq: () => groqPlan(goal, intent, ctx) }, prefer);
}

export function aiRepair(goal: string, step: PlannedStep, error: string, ctx: GoalContext, prefer?: string) {
  return firstWorking({ gemini: () => geminiRepair(goal, step, error, ctx), groq: () => groqRepair(goal, step, error, ctx) }, prefer);
}

export function aiSummarize(goal: string, lines: string[], prefer?: string) {
  return firstWorking<string>({ gemini: () => geminiSummarize(goal, lines), groq: () => groqSummarize(goal, lines) }, prefer);
}
