/**
 * Groq adapter: the backup AI when Gemini is out of quota, slow or down.
 * Uses the same rules and prompts as Gemini (gemini.ts). Differences:
 *  - Groq's free plan allows about 8K tokens a minute, and the full function list is ~7K tokens,
 *    so actions are sent as a short text catalog instead of JSON-schema tools.
 *  - The plan comes back as JSON ({ steps: [...] }) instead of parallel tool calls, which the
 *    production Groq models do not all support. validatePlan() checks every step against the
 *    registry (names + Zod schemas) afterwards, so the model still cannot invent actions.
 * Plain fetch, no extra package. Errors go through groqGate (short message, pause on quota).
 */
import { zodToJsonSchema } from 'zod-to-json-schema';
import { env } from '../../config/env';
import { groqGate } from '../../lib/geminiGate';
import { registry, actionNames } from '../registry';
import type { GoalContext, Intent, PlannedStep } from '../types';
import { INTENT_RULES, OUTPUTS, PLAN_RULES, intentPrompt, planPrompt, repairPrompt, summaryPrompt } from './gemini';

const URL = 'https://api.groq.com/openai/v1/chat/completions';
export const groqEnabled = () => !!env.GROQ_API_KEY;

/** One Groq chat call. Throws a short GeminiUnavailable-style error on any problem. */
async function chat(messages: { role: 'system' | 'user'; content: string }[], opts: { json?: boolean; maxTokens: number; temperature?: number }, ms = 25000): Promise<string> {
  groqGate.assertOpen();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const reasoning = /gpt-oss|qwen3/i.test(env.GROQ_MODEL);
    const res = await fetch(URL, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.GROQ_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: env.GROQ_MODEL,
        messages,
        temperature: opts.temperature ?? 0.1,
        max_completion_tokens: opts.maxTokens,
        ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
        // Reasoning models: think briefly (thinking counts against the per-minute token limit)
        ...(reasoning ? { reasoning_effort: 'low' } : {}),
      }),
      signal: ctrl.signal,
    });
    const text = await res.text();
    if (!res.ok) {
      const err: any = new Error(text.slice(0, 800));
      err.status = res.status;
      err.retryAfter = res.headers.get('retry-after');
      throw err;
    }
    const content: string = JSON.parse(text).choices?.[0]?.message?.content ?? '';
    if (!content.trim()) throw new Error('Groq returned an empty answer');
    return content;
  } catch (e) {
    throw groqGate.toError(e);
  } finally {
    clearTimeout(timer);
  }
}

/** Read the first JSON object in a reply (tolerates ```json fences). */
function parseJson(text: string): any {
  const t = text.replace(/```(?:json)?/gi, '').trim();
  try {
    return JSON.parse(t);
  } catch {
    const a = t.indexOf('{');
    const b = t.lastIndexOf('}');
    if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
    throw new Error('Groq did not return JSON');
  }
}

/** A JSON schema as a short type, e.g. {orderNo?: number|string, ids: string[]}. */
function typeText(s: any): string {
  if (!s || typeof s !== 'object') return 'any';
  if (s.enum) return s.enum.map((v: unknown) => JSON.stringify(v)).join('|');
  if (s.anyOf) return [...new Set(s.anyOf.map(typeText))].join('|');
  if (Array.isArray(s.type)) return s.type.join('|');
  if (s.type === 'array') return `${typeText(s.items)}[]`;
  if (s.type === 'object' && s.properties) {
    const req: string[] = s.required ?? [];
    return `{${Object.entries(s.properties).map(([k, v]: [string, any]) => `${k}${req.includes(k) ? '' : '?'}: ${typeText(v)}`).join(', ')}}`;
  }
  return s.type ?? 'any';
}

let catalogCache: string | null = null;
/** Every registry action in one short line: name, inputs (with hints), what it does, what it returns. */
export function actionCatalog(names: string[] = actionNames): string {
  if (names === actionNames && catalogCache) return catalogCache;
  const lines = names.map((name) => {
    const a = registry[name];
    const js: any = zodToJsonSchema(a.inputSchema, { $refStrategy: 'none' });
    const req: string[] = js.required ?? [];
    const fields = Object.entries(js.properties ?? {}).map(([k, v]: [string, any]) => {
      const hint = v.description ? ` "${String(v.description).slice(0, 70)}"` : '';
      return `${k}${req.includes(k) ? '' : '?'}: ${typeText(v)}${hint}`;
    });
    return `- ${name}(${fields.join('; ')}) — ${a.description} [permission ${a.permission}, risk ${a.risk}]${OUTPUTS[name] ? ` Returns ${OUTPUTS[name]}.` : ''}`;
  });
  const text = lines.join('\n');
  if (names === actionNames) catalogCache = text;
  return text;
}

const INTENT_SHAPE = `Return ONLY a JSON object of this shape (leave out unknown fields):
{"intent": "snake_case name, e.g. retry_payments, refund_order, discount_products, forecast_stock, block_customers, compare_sales, compare_products, explain_payment",
 "confidence": 0-1, "usesSelection": boolean, "usesLastResult": boolean,
 "entities": {"customerName": string, "orderNo": integer, "orderStatus": string, "paymentStatus": string, "from": "YYYY-MM-DD", "to": "YYYY-MM-DD",
  "minAmount": number, "maxAmount": number, "percent": number, "amount": number, "until": "ISO date-time", "category": string, "brands": [string],
  "productName": string, "productNames": [string], "couponCode": string, "stockValue": integer, "days": integer, "method": string, "minCancelled": integer, "export": boolean}}`;

export async function groqIntent(goal: string, ctx: GoalContext): Promise<Intent> {
  const out = await chat(
    [{ role: 'system', content: `${INTENT_RULES}\n${INTENT_SHAPE}` }, { role: 'user', content: intentPrompt(goal, ctx) }],
    { json: true, maxTokens: 1200 },
  );
  return parseJson(out) as Intent;
}

const toSteps = (raw: any): PlannedStep[] =>
  (Array.isArray(raw?.steps) ? raw.steps : Array.isArray(raw) ? raw : [])
    .filter((s: any) => s && typeof s.action === 'string')
    .map((s: any) => ({ action: s.action, input: (s.input && typeof s.input === 'object' ? s.input : {}) as Record<string, unknown> }));

export async function groqPlan(goal: string, intent: Intent, ctx: GoalContext): Promise<PlannedStep[]> {
  const system = `${PLAN_RULES}

Available functions (name(inputs) — what it does):
${actionCatalog()}

Any input may instead be a link string like "$1.ids" to an earlier step's output.
Return ONLY JSON: {"steps": [{"action": "<function name>", "input": {...}}, ...]} in the order to run them.`;
  const out = await chat([{ role: 'system', content: system }, { role: 'user', content: planPrompt(goal, intent, ctx) }], { json: true, maxTokens: 2500 });
  return toSteps(parseJson(out));
}

export async function groqRepair(goal: string, step: PlannedStep, error: string, ctx: GoalContext): Promise<{ step?: PlannedStep; note: string } | null> {
  const names = actionNames.filter((n) => n !== 'summarize');
  const system = `${PLAN_RULES}

Available functions:
${actionCatalog(names)}

Return ONLY JSON: {"action": "<function name>", "input": {...}} for ONE function, or {"action": null} if nothing else can work.`;
  const out = parseJson(await chat([{ role: 'system', content: system }, { role: 'user', content: repairPrompt(goal, step, error, ctx) }], { json: true, maxTokens: 1500, temperature: 0.2 }));
  if (!out?.action || !names.includes(out.action)) return null;
  const input = (out.input ?? {}) as Record<string, unknown>;
  if (out.action === step.action && JSON.stringify(input) === JSON.stringify(step.input)) return null;
  return { step: { action: out.action, input }, note: `Re-planned with Groq: ${out.action}` };
}

export async function groqSummarize(goal: string, lines: string[]): Promise<string> {
  return (await chat([{ role: 'user', content: summaryPrompt(goal, lines) }], { maxTokens: 700, temperature: 0.3 }, 15000)).trim();
}
