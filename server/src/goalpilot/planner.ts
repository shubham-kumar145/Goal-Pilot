// Stage 2 — Build the plan (Workflow generation). Only registry actions are allowed.
import { createHash } from 'crypto';
import { z } from 'zod';
import { env } from '../config/env';
import { HttpError } from '../lib/errors';
import { cacheGet, cacheSet } from '../lib/redis';
import { registry } from './registry';
import { aiPlan, backupNote, PROVIDER_LABEL } from './ai/llm';
import { offlinePlan } from './ai/offline';
import { isRef } from './refs';
import type { GoalContext, Intent, PlannedStep } from './types';

const clean = (o: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0)));

/** Validate one step. Fields that link to earlier steps ("$1.ids") are checked later, at run time. */
export function validateStep(step: PlannedStep, index: number): { ok: true; input: Record<string, unknown> } | { ok: false; error: string } {
  const def = registry[step.action];
  if (!def) return { ok: false, error: `Step ${index + 1}: "${step.action}" is not an allowed action` };
  const input = clean(step.input);
  const refKeys = Object.keys(input).filter((k) => {
    const v = input[k];
    return isRef(v) || (Array.isArray(v) && v.length === 1 && isRef(v[0]));
  });
  for (const k of refKeys) {
    const v = String(Array.isArray(input[k]) ? (input[k] as string[])[0] : input[k]);
    const n = v.match(/^\$(\d+)/)?.[1];
    if (n && Number(n) > index) return { ok: false, error: `Step ${index + 1}: "${v}" points to a later step` };
  }
  const schema = refKeys.length ? def.inputSchema.extend(Object.fromEntries(refKeys.map((k) => [k, z.any()]))) : def.inputSchema;
  const r = schema.safeParse(input);
  if (!r.success) return { ok: false, error: `Step ${index + 1} (${step.action}): ${r.error.issues.map((i: { path: (string | number)[]; message: string }) => `${i.path.join('.')} ${i.message}`).join('; ')}` };
  return { ok: true, input: r.data as Record<string, unknown> };
}

export function validatePlan(steps: PlannedStep[], maxSteps: number) {
  const errors: string[] = [];
  const out: PlannedStep[] = [];
  steps.slice(0, maxSteps).forEach((s, i) => {
    const v = validateStep(s, i);
    if (!v.ok) errors.push(v.error);
    else out.push({ action: s.action, input: v.input });
  });
  if (steps.length > maxSteps) errors.push(`Plan has ${steps.length} steps; the limit is ${maxSteps}`);
  if (out.length && out[out.length - 1].action !== 'summarize' && out.length < maxSteps) out.push({ action: 'summarize', input: {} });
  return { steps: out, errors };
}

/** Actions that already move the screen to the exact rows they worked on. */
const OPENS_ITS_OWN_PAGE = new Set(['compareProducts', 'explainPayment']);

/**
 * Drop navigate/highlight steps that come right after an action that opens its own page: they would move the
 * screen away from the exact rows (e.g. from order #2455 back to the full payments list). Only done when no later
 * step links to a step by number, so "$N" links stay correct.
 */
export function dropRedundantNavigation(steps: PlannedStep[]) {
  if (JSON.stringify(steps.map((s) => s.input)).match(/"\$\d/)) return steps;
  return steps.filter((s, i) => !(['navigate', 'highlight'].includes(s.action) && steps.slice(0, i).some((p) => OPENS_ITS_OWN_PAGE.has(p.action))));
}

const SEARCH_PAGE: Record<string, string> = { searchPayments: 'payments', searchOrders: 'orders', searchProducts: 'products', searchCustomers: 'customers' };

/**
 * The screen should show what GoalPilot is working on. If an AI plan searches records but never opens a page
 * (Groq often skips it), add "open the page with the same filters" + "highlight the found rows" right after
 * the first search. Later step links ("$3.ids") are renumbered to match.
 */
export function addMissingNavigation(steps: PlannedStep[]): PlannedStep[] {
  if (steps.some((s) => s.action === 'navigate' || OPENS_ITS_OWN_PAGE.has(s.action))) return steps;
  const i = steps.findIndex((s) => SEARCH_PAGE[s.action]);
  if (i < 0) return steps;
  const filters = Object.fromEntries(Object.entries(steps[i].input ?? {}).filter(([, v]) => v !== undefined && v !== null && !isRef(v) && (typeof v !== 'object' || Array.isArray(v))));
  const n = i + 1; // the search is step n (1-based)
  const added: PlannedStep[] = [
    { action: 'navigate', input: { page: SEARCH_PAGE[steps[i].action], ...(Object.keys(filters).length ? { filters } : {}) } },
    { action: 'highlight', input: { ids: `$${n}.ids` } },
  ];
  const shift = (s: PlannedStep): PlannedStep => ({
    ...s,
    input: JSON.parse(JSON.stringify(s.input ?? {}).replace(/\$(\d+)(?=[."])/g, (m, k) => (Number(k) > n ? `$${Number(k) + 2}` : m))),
  });
  return [...steps.slice(0, n), ...added, ...steps.slice(n).map(shift)];
}

export async function buildPlan(goal: string, intent: Intent, ctx: GoalContext, aiMode: string, maxSteps = 15) {
  const notes: string[] = [];
  // Some goals cannot be planned without one missing fact (which products? which order?). Ask it now,
  // before planning, so the answer becomes part of the goal (an askUser step mid-run could not change the plan).
  if (intent.intent === 'compare_products' || intent.intent === 'explain_payment') {
    const pre = offlinePlan(goal, intent, ctx);
    if (pre.question) return { steps: [], notes: pre.notes, question: { ...pre.question, field: 'clarify' }, aiMode };
  }
  if (env.aiEnabled && (aiMode === 'gemini' || aiMode === 'groq')) {
    const key = 'gp:plan:' + createHash('sha1').update(JSON.stringify({ goal, intent, ctx: { ...ctx, page: undefined } })).digest('hex');
    const cached = await cacheGet(key);
    if (cached) {
      const c = JSON.parse(cached);
      return { steps: c.steps, notes: c.notes, aiMode: `${c.provider ?? 'gemini'} (cached plan)` };
    }
    // Ask the AI (the one that understood the goal first, then the backup); bad output = re-ask once,
    // then fall back to the built-in planner.
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const r = await aiPlan(goal, intent, ctx, aiMode);
        const note = backupNote(r);
        if (note && !notes.includes(note)) notes.push(note);
        const v = validatePlan(addMissingNavigation(dropRedundantNavigation(r.value)), maxSteps);
        if (v.steps.length && !v.errors.length) {
          const result = { steps: v.steps, notes, provider: r.provider };
          await cacheSet(key, JSON.stringify(result), 600);
          return { steps: v.steps, notes, aiMode: r.provider };
        }
        notes.push(`${PROVIDER_LABEL[r.provider]} plan try ${attempt} was not valid: ${v.errors.join(' | ') || 'empty plan'}`);
      } catch (e) {
        notes.push(`AI was not available (${(e as Error).message}); used the built-in planner.`);
        break;
      }
    }
    aiMode = 'offline-fallback';
  }
  const p = offlinePlan(goal, intent, ctx);
  if (p.question) return { steps: [], notes: [...notes, ...p.notes], question: { ...p.question, field: 'clarify' }, aiMode };
  const v = validatePlan(p.steps, maxSteps);
  if (v.errors.length) throw new HttpError(400, `GoalPilot could not build a valid plan: ${v.errors.join('; ')}`);
  return { steps: v.steps, notes: [...notes, ...p.notes], aiMode };
}
