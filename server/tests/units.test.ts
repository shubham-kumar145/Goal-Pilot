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
