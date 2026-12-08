import { describe, expect, it } from 'vitest';
import { extractEntities, offlineIntent } from '../src/goalpilot/ai/offline';
import { parseDateRange, parseUntil } from '../src/goalpilot/dates';
import { resolveRefs, mergeOutputs } from '../src/goalpilot/refs';
import { validatePlan } from '../src/goalpilot/planner';
import { can, lowestRoleWith } from '../src/lib/rbac';

const NOW = new Date(2026, 11, 3, 10, 0); // Thu 3 Dec 2026
const ctx = { today: '2026-12-03', role: 'support' };

describe('pure helpers', () => {
  it('reads amounts, dates and order numbers', () => {
    const e = extractEntities('Retry all failed payments from yesterday above ₹2,000');
    expect(e.minAmount).toBe(2000);
    expect(e.paymentStatus).toBe('failed');
    expect(extractEntities('refund order #1042 fully').orderNo).toBe(1042);
    expect(extractEntities('payments above 2k').minAmount).toBe(2000);
    expect(extractEntities('5000 se upar wale failed payments').minAmount).toBe(5000);
  });
  it('understands date words', () => {
    expect(parseDateRange('yesterday', NOW)).toMatchObject({ from: '2026-12-02', to: '2026-12-02' });
    expect(parseDateRange('kal ke payments', NOW)).toMatchObject({ from: '2026-12-02' });
    expect(parseDateRange('last 30 days', NOW)).toMatchObject({ from: '2026-11-04', to: '2026-12-03' });
    expect(parseDateRange('this month', NOW)).toMatchObject({ from: '2026-12-01' });
    expect(new Date(parseUntil('10% off till Sunday', NOW)!).getDay()).toBe(0);
  });
  it('classifies intents', () => {
    expect(offlineIntent('Put 10% off on all headphones till Sunday', ctx, { brands: [] }).intent).toBe('discount_products');
    expect(offlineIntent('Which products will run out this week?', ctx, { brands: [] }).intent).toBe('forecast_stock');
    expect(offlineIntent('refund these', { ...ctx, selected: ['a'], selectedType: 'order' }, { brands: [] })).toMatchObject({ intent: 'refund_order', usesSelection: true });
  });
  it('links step outputs', () => {
    expect(resolveRefs({ ids: '$1.ids', first: '$1.ids.0', who: '$last.customerIds' }, [{ ids: ['x', 'y'] }], { customerIds: ['c'] })).toEqual({ ids: ['x', 'y'], first: 'x', who: ['c'] });
    expect(mergeOutputs({ results: [1], succeeded: 1 }, { results: [2], succeeded: 1 })).toEqual({ results: [1, 2], succeeded: 2 });
  });
  it('rejects plans with unknown actions or bad inputs', () => {
    expect(validatePlan([{ action: 'dropDatabase', input: {} }], 15).errors[0]).toMatch(/not an allowed action/);
    expect(validatePlan([{ action: 'createRefund', input: { orderId: 1, amount: -5 } }], 15).errors.length).toBe(1);
    expect(validatePlan([{ action: 'retryPayment', input: { paymentIds: '$2.ids' } }], 15).errors[0]).toMatch(/later step/);
  });
  it('role permissions', () => {
    expect(can('support', 'refund.create')).toBe(true);
    expect(can('support', 'product.update')).toBe(false);
    expect(lowestRoleWith('customer.block')).toBe('admin');
  });
});

describe('dropRedundantNavigation', () => {
  it('removes a navigate/highlight that would move the screen away from rows compareProducts/explainPayment opened', async () => {
    const { dropRedundantNavigation } = await import('../src/goalpilot/planner');
    const plan = [
      { action: 'explainPayment', input: { orderNo: 2455 } },
      { action: 'navigate', input: { page: 'payments' } },
      { action: 'summarize', input: {} },
    ];
    expect(dropRedundantNavigation(plan).map((s) => s.action)).toEqual(['explainPayment', 'summarize']);
    // Plans that link steps by number are left alone, and other plans keep their navigate steps
    const linked = [{ action: 'compareProducts', input: { names: ['a', 'b'] } }, { action: 'highlight', input: { ids: '$1.ids' } }];
    expect(dropRedundantNavigation(linked)).toHaveLength(2);
    const normal = [{ action: 'searchPayments', input: {} }, { action: 'navigate', input: { page: 'payments' } }];
    expect(dropRedundantNavigation(normal)).toHaveLength(2);
  });
});

describe('Gemini quota gate', () => {
  it('pauses Gemini after the free daily limit and explains it in one sentence', async () => {
    const { geminiError, assertGeminiOpen, geminiPausedReason, resetGeminiGate } = await import('../src/lib/geminiGate');
    resetGeminiGate();
    const daily = new Error('{"error":{"code":429,"message":"You exceeded your current quota, please check your plan and billing details. * Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 20, model: gemini-3.6-flash, description: Generate content requests per day limit exceeded on Free Tier.\nPlease retry in 20h38m9.731691634s.","status":"RESOURCE_EXHAUSTED"}}');
    const e = geminiError(daily);
    expect(e.message).toMatch(/free daily limit is used up/);
    expect(e.message.length).toBeLessThan(120);
    expect(() => assertGeminiOpen()).toThrow(/daily limit/);
    expect(geminiPausedReason()).toMatch(/resets in about \d+ h/);
    resetGeminiGate();
    expect(() => assertGeminiOpen()).not.toThrow();
  });

  it('per-minute limits pause briefly; other errors are shortened, not paused', async () => {
    const { geminiError, geminiPausedReason, resetGeminiGate } = await import('../src/lib/geminiGate');
    resetGeminiGate();
    expect(geminiError(Object.assign(new Error('Resource exhausted. Please retry in 41.2s.'), { status: 429 })).message).toMatch(/per-minute.*about 42 s/);
    resetGeminiGate();
    expect(geminiError(new Error('Gemini timed out')).message).toBe('Gemini took too long to answer');
    expect(geminiError(Object.assign(new Error('x'.repeat(500)), { status: 400 })).message.length).toBeLessThanOrEqual(141);
    expect(geminiPausedReason()).toBeNull();
  });
});

describe('Groq backup AI', () => {
  const DAILY_429 = '{"error":{"code":429,"message":"You exceeded your current quota. Generate content requests per day limit exceeded on Free Tier. Please retry in 20h38m9.7s.","status":"RESOURCE_EXHAUSTED"}}';

  it('sends a short action catalog (fits Groq free per-minute tokens)', async () => {
    const { actionCatalog } = await import('../src/goalpilot/ai/groq');
    const { functionDeclarations } = await import('../src/goalpilot/ai/gemini');
    const { actionNames } = await import('../src/goalpilot/registry');
    const cat = actionCatalog();
    for (const n of actionNames) expect(cat).toContain(`- ${n}(`);
    expect(cat).toContain('orderNo?: number|string "Order number like 2455"');
    expect(cat.length).toBeLessThan(JSON.stringify(functionDeclarations()).length * 0.6);
  });

  it('Gemini out of daily quota → Groq makes the plan; Groq rate limit → short message and pause', async () => {
    const { env } = await import('../src/config/env');
    const gate = await import('../src/lib/geminiGate');
    const { aiPlan, aiIntent, backupNote } = await import('../src/goalpilot/ai/llm');
    const old = { g: env.GEMINI_API_KEY, q: env.GROQ_API_KEY, fetch: globalThis.fetch };
    env.GEMINI_API_KEY = 'test-gemini';
    env.GROQ_API_KEY = 'test-groq';
    gate.resetGeminiGate();
    gate.groqGate.reset();
    try {
      gate.geminiError(new Error(DAILY_429)); // Gemini now paused for ~21 h
      const sent: any[] = [];
      globalThis.fetch = (async (_url: string, init: any) => {
        sent.push(JSON.parse(init.body));
        const content = JSON.stringify({ steps: [{ action: 'searchPayments', input: { status: 'failed' } }, { action: 'summarize', input: {} }] });
        return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
      }) as any;
      const ctx = { today: '2026-12-08', role: 'support' };
      const r = await aiPlan('Retry failed payments', { intent: 'retry_payments', entities: {}, confidence: 1 } as any, ctx);
      expect(r.provider).toBe('groq');
      expect(r.value.map((s) => s.action)).toEqual(['searchPayments', 'summarize']);
      expect(backupNote(r)).toMatch(/Gemini's free daily limit is used up.*Used Groq instead/);
      expect(sent[0].response_format).toEqual({ type: 'json_object' });
      expect(sent[0].messages[0].content).toContain('- retryPayment(');

      // Groq hits its per-minute token limit → short message, Groq paused, then nothing left
      globalThis.fetch = (async () => new Response(JSON.stringify({ error: { message: 'Rate limit reached for model `openai/gpt-oss-120b` in organization `org_x` service tier `on_demand` on tokens per minute (TPM): Limit 8000, Used 7900, Requested 2400. Please try again in 17.5s.' } }), { status: 429 })) as any;
      await expect(aiIntent('Retry failed payments', ctx)).rejects.toThrow(/Groq's per-minute limit was reached; it is available again in about 18 s/);
      expect(gate.groqGate.pausedReason()).toMatch(/Groq/);
    } finally {
      env.GEMINI_API_KEY = old.g;
      env.GROQ_API_KEY = old.q;
      globalThis.fetch = old.fetch;
      gate.resetGeminiGate();
      gate.groqGate.reset();
    }
  });
});

describe('addMissingNavigation', () => {
  it('adds "open the page + highlight" after a search when the AI plan skipped it, and renumbers links', async () => {
    const { addMissingNavigation } = await import('../src/goalpilot/planner');
    // The plan Groq made live for "Retry all failed payments from yesterday above 2000"
    const groq = [
      { action: 'searchPayments', input: { status: 'failed', from: '2026-12-07', to: '2026-12-07', minAmount: 2000 } },
      { action: 'retryPayment', input: { paymentIds: '$1.ids' } },
      { action: 'summarize', input: {} },
    ];
    const out = addMissingNavigation(groq);
    expect(out.map((s) => s.action)).toEqual(['searchPayments', 'navigate', 'highlight', 'retryPayment', 'summarize']);
    expect(out[1].input).toEqual({ page: 'payments', filters: { status: 'failed', from: '2026-12-07', to: '2026-12-07', minAmount: 2000 } });
    expect(out[2].input).toEqual({ ids: '$1.ids' });
    expect(out[3].input).toEqual({ paymentIds: '$1.ids' });

    const linked = [
      { action: 'searchCustomers', input: { name: 'Rahul' } },
      { action: 'searchOrders', input: { customerId: '$1.ids.0' } },
      { action: 'sendEmail', input: { customerIds: '$2.customerIds' } },
    ];
    const l = addMissingNavigation(linked);
    expect(l.map((s) => s.action)).toEqual(['searchCustomers', 'navigate', 'highlight', 'searchOrders', 'sendEmail']);
    expect(l[3].input).toEqual({ customerId: '$1.ids.0' });
    expect(l[4].input).toEqual({ customerIds: '$4.customerIds' }); // was $2, now step 4

    const hasNav = [{ action: 'searchPayments', input: {} }, { action: 'navigate', input: { page: 'payments' } }];
    expect(addMissingNavigation(hasNav)).toHaveLength(2);
    expect(addMissingNavigation([{ action: 'compareProducts', input: { names: ['a', 'b'] } }])).toHaveLength(1);
  });
});
