import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { as, setupDB, waitRun } from './helpers';
import { Payment, Order } from '../src/models/Shop';
import { Product } from '../src/models/Product';
import { User } from '../src/models/User';
import { GoalStep } from '../src/models/System';

beforeAll(setupDB);
afterAll(() => mongoose.disconnect());

const plan = async (who: Awaited<ReturnType<typeof as>>, goal: string, context?: unknown) => (await who.post('/api/v1/goalpilot/plan', { goal, context }).expect(201)).body;

describe('GoalPilot engine (8 stages)', () => {
  it('stage 1-4: turns a goal into a checked plan using only registry actions', async () => {
    const support = await as('support');
    const v = await plan(support, 'Retry all failed payments from yesterday above ₹2,000');
    expect(v.run.status).toBe('planned');
    expect(v.steps.map((s: any) => s.action)).toEqual(['searchPayments', 'navigate', 'highlight', 'retryPayment', 'summarize']);
    expect(v.steps[0].input).toMatchObject({ status: 'failed', minAmount: 2000 });
    expect(v.steps[3].input.paymentIds).toBe('$1.ids');
  });

  it('stage 5-8: runs on real data, retries timeouts, re-plans to backup gateway, verifies and logs', async () => {
    const support = await as('support');
    const v = await plan(support, 'Retry all failed payments from yesterday above ₹2,000');
    const before = await Payment.countDocuments({ status: 'failed' });
    await support.post(`/api/v1/goalpilot/runs/${v.run._id}/execute`, {}).expect(202);
    const run = await waitRun(v.run._id);
    expect(run.status).toBe('done');
    expect(run.clicksSaved).toBeGreaterThan(0);
    const after = await Payment.countDocuments({ status: 'failed' });
    expect(after).toBeLessThan(before);
    const retry = await GoalStep.findOne({ goalRunId: v.run._id, action: 'retryPayment' }).lean();
    expect(retry?.verifyResult?.ok).toBe(true);
    // the seed always has bank timeouts on the primary gateway -> recovery happened
    expect(run.recoveryLog.some((l) => l.kind === 'retry')).toBe(true);
    expect(run.recoveryLog.some((l) => l.kind === 'replan')).toBe(true);
  });

  it('stage 3: same goal, different role -> blocked for Support, works after Manager approval', async () => {
    const support = await as('support');
    const v = await plan(support, 'Refund order #1042 fully');
    expect(v.run.status).toBe('blocked');
    const blocked = v.steps.find((s: any) => s.action === 'createRefund');
    expect(blocked.permissionResult.reason).toMatch(/Support can refund up to ₹2,000; this is ₹4,500/);
    await support.post(`/api/v1/goalpilot/runs/${v.run._id}/execute`, {}).expect(400);
    await support.post(`/api/v1/goalpilot/runs/${v.run._id}/request-approval`, { note: 'damaged item' }).expect(200);
    const manager = await as('manager');
    const list = await manager.get('/api/v1/goalpilot/approvals').expect(200);
    const appr = list.body.items.find((a: any) => a.goalRunId === v.run._id);
    await support.post(`/api/v1/goalpilot/approvals/${appr._id}`, { decision: 'approve' }).expect(403);
    await manager.post(`/api/v1/goalpilot/approvals/${appr._id}`, { decision: 'approve' }).expect(200);
    const run = await waitRun(v.run._id);
    expect(run.status).toBe('done');
    expect(run.approvedBy).toBe('Maya Manager');
    expect((await Order.findOne({ orderNo: 1042 }).lean())?.refundedAmount).toBe(4500);
  });

  it('risky steps need the Approve click, and Undo brings old prices back', async () => {
    const manager = await as('manager');
    const v = await plan(manager, 'Put 10% off on all headphones till Sunday');
    const old = await Product.find({ category: 'headphones' }).select('price').lean();
    await manager.post(`/api/v1/goalpilot/runs/${v.run._id}/execute`, {}).expect(400);
    await manager.post(`/api/v1/goalpilot/runs/${v.run._id}/execute`, { confirm: true }).expect(202);
    expect((await waitRun(v.run._id)).status).toBe('done');
    const cut = await Product.find({ category: 'headphones' }).select('price saleEndsAt').lean();
    expect(cut[0].price).toBe(Math.round(old[0].price * 0.9));
    expect(cut[0].saleEndsAt).toBeTruthy();
    await manager.post(`/api/v1/goalpilot/runs/${v.run._id}/undo`).expect(200);
    const back = await Product.find({ category: 'headphones' }).select('price').lean();
    expect(back.map((p) => p.price)).toEqual(old.map((p) => p.price));
  });

  it('asks "Which Rahul?" and continues with the chosen customer', async () => {
    const support = await as('support');
    const v = await plan(support, "Refund Rahul's last order");
    expect(v.run.status).toBe('needs_input');
    expect(v.run.question.options.length).toBe(3);
    const r = await support.post(`/api/v1/goalpilot/runs/${v.run._id}/answer`, { answer: v.run.question.options[1] }).expect(200);
    expect(['planned', 'blocked']).toContain(r.body.run.status);
    const rahulVerma = await User.findOne({ email: 'rahul.verma@example.com' }).lean();
    expect(r.body.steps[0].input.customerId).toBe(String(rahulVerma!._id));
  });

  it('dry run shows changes without changing anything', async () => {
    const admin = await as('admin');
    const v = await plan(admin, 'Block customers with 3+ cancelled orders this month');
    const r = await admin.post(`/api/v1/goalpilot/runs/${v.run._id}/dry-run`).expect(200);
    expect(r.body.results.some((x: any) => x.kind === 'would-change')).toBe(true);
    expect(await User.countDocuments({ role: 'customer', blocked: true })).toBe(0);
  });

  it('follow-up goal uses the last result ("email them a sorry coupon")', async () => {
    const manager = await as('manager');
    const first = await plan(manager, 'Find customers with 3+ cancelled orders this month');
    await manager.post(`/api/v1/goalpilot/runs/${first.run._id}/execute`, {}).expect(202);
    await waitRun(first.run._id);
    const v = await plan(manager, 'now email them a sorry coupon', { lastRunId: first.run._id });
    expect(v.steps.map((s: any) => s.action)).toEqual(['createCoupon', 'sendEmail', 'summarize']);
    await manager.post(`/api/v1/goalpilot/runs/${v.run._id}/execute`, {}).expect(202);
    const run = await waitRun(v.run._id);
    expect(run.status).toBe('done');
    expect(run.summary).toMatch(/Sent \d+ emails/);
  });

  it('understands simple Hinglish and reports', async () => {
    const viewer = await as('viewer');
    const v = await plan(viewer, 'kal ke failed UPI payments dikhao');
    expect(v.steps[0]).toMatchObject({ action: 'searchPayments', input: { status: 'failed', method: 'upi' } });
    const r = await plan(viewer, 'Compare sales of boAt vs JBL last 30 days and export');
    expect(r.steps.map((s: any) => s.action)).toContain('exportCSV');
    await viewer.post(`/api/v1/goalpilot/runs/${r.run._id}/execute`, {}).expect(202);
    expect((await waitRun(r.run._id)).status).toBe('done');
  });
});

// The problem statement's own example goals: "I need to compare these three products" and "Find why this payment failed".
describe('Problem-statement examples', () => {
  const exec = async (who: Awaited<ReturnType<typeof as>>, id: string) => {
    await who.post(`/api/v1/goalpilot/runs/${id}/execute`, {}).expect(202);
    return waitRun(id);
  };

  it('"Compare these three products" by name: matched to the catalogue, best values marked, verified', async () => {
    const viewer = await as('viewer');
    const names = ['boAt Rockerz 450', 'JBL Tune 510BT', 'Sony WH-CH520'];
    const v = await plan(viewer, `Compare ${names[0]}, ${names[1]} and ${names[2]}`);
    expect(v.steps.map((s: any) => s.action)).toEqual(['compareProducts', 'summarize']);
    expect(v.steps[0].input.names).toEqual(names);
    const run = await exec(viewer, v.run._id);
    expect(run.status).toBe('done');
    const step = await GoalStep.findOne({ goalRunId: v.run._id, action: 'compareProducts' }).lean();
    expect(step?.verifyResult?.ok).toBe(true);
    const out: any = step?.output;
    expect(out.comparison.products.map((p: any) => p.name)).toEqual(names);
    // The cheapest product in the database is the one marked best on price
    const docs = await Product.find({ name: { $in: names } }).lean();
    const cheapest = docs.sort((a, b) => a.price - b.price)[0].name;
    const priceRow = out.comparison.rows.find((r: any) => r.key === 'price');
    expect(out.comparison.products[priceRow.best[0]].name).toBe(cheapest);
    expect(out.comparison.rows.some((r: any) => r.label === 'Battery')).toBe(true);
    expect(run.summary).toMatch(/Compared 3 products/);
  });

  it('"compare these" uses the rows selected on the Products page', async () => {
    const viewer = await as('viewer');
    const picked = (await Product.find({ category: 'speakers' }).limit(3).lean()).map((p) => String(p._id));
    const v = await plan(viewer, 'compare these', { selected: picked, selectedType: 'product' });
    expect(v.steps[0]).toMatchObject({ action: 'compareProducts', input: { productIds: picked } });
    expect((await exec(viewer, v.run._id)).status).toBe('done');
  });

  it('asks which products when none are named, and explains an unknown name', async () => {
    const viewer = await as('viewer');
    const ask = await plan(viewer, 'I need to compare these three products');
    expect(ask.run.status).toBe('needs_input');
    expect(ask.run.question.text).toMatch(/Which products should I compare/);
    const bad = await plan(viewer, 'Compare boAt Rockerz 450 and Zebronics Nonexistent 9000');
    const run = await exec(viewer, bad.run._id);
    expect(run.status).toBe('failed');
    const step = await GoalStep.findOne({ goalRunId: bad.run._id, action: 'compareProducts' }).lean();
    expect(step?.error).toMatch(/could not find "Zebronics Nonexistent 9000"/);
  });

  it('"Find why this payment failed": cause, retry advice and every try, without changing anything', async () => {
    const support = await as('support');
    const p = await Payment.findOne({ status: 'failed', errorReason: 'insufficient_funds' }).lean();
    const v = await plan(support, `Find why the payment for order #${p!.orderNo} failed`);
    expect(v.steps.map((s: any) => s.action)).toEqual(['explainPayment', 'summarize']);
    const run = await exec(support, v.run._id);
    expect(run.status).toBe('done');
    const step = await GoalStep.findOne({ goalRunId: v.run._id, action: 'explainPayment' }).lean();
    const out: any = step?.output;
    expect(out.orderNo).toBe(p!.orderNo);
    expect(out.diagnosis.title).toBe('Not enough balance');
    expect(out.diagnosis.retryHelps).toBe(false);
    expect(out.attempts.length).toBe(p!.attempts.length);
    expect(step?.verifyResult?.ok).toBe(true);
    expect(run.summary).toMatch(/failed because/);
    const after = await Payment.findById(p!._id).lean();
    expect(after?.status).toBe('failed'); // read-only
    expect(after?.attempts.length).toBe(p!.attempts.length);
  });

  it('a bank timeout is explained as retryable, and the suggested next goal retries just that payment', async () => {
    const support = await as('support');
    const p = await Payment.findOne({ status: 'failed', errorReason: 'bank_timeout' }).lean();
    const v = await plan(support, `why did order ${p!.orderNo} payment fail?`);
    const run = await exec(support, v.run._id);
    const out: any = (await GoalStep.findOne({ goalRunId: v.run._id, action: 'explainPayment' }).lean())?.output;
    expect(run.status).toBe('done');
    expect(out.diagnosis.retryHelps).toBe(true);
    expect(out.diagnosis.nextGoal).toBe(`Retry the failed payment for order #${p!.orderNo}`);
    const next = await plan(support, out.diagnosis.nextGoal);
    expect(next.steps.map((s: any) => s.action)).toEqual(['searchPayments', 'navigate', 'highlight', 'retryPayment', 'summarize']);
    expect(next.steps[0].input).toMatchObject({ status: 'failed', q: String(p!.orderNo) });
    expect((await exec(support, next.run._id)).status).toBe('done');
    expect((await Payment.findById(p!._id).lean())?.status).toBe('success');
  });

  it('typing the product names as the answer to "Which products?" builds the comparison', async () => {
    const viewer = await as('viewer');
    const ask = await plan(viewer, 'I need to compare these three products');
    const r = await viewer.post(`/api/v1/goalpilot/runs/${ask.run._id}/answer`, { answer: 'boAt Rockerz 450, JBL Tune 510BT and Sony WH-CH520' }).expect(200);
    expect(r.body.run.status).toBe('planned');
    expect(r.body.steps[0]).toMatchObject({ action: 'compareProducts', input: { names: ['boAt Rockerz 450', 'JBL Tune 510BT', 'Sony WH-CH520'] } });
    // ...and the order number as the answer to "Which payment?"
    const why = await plan(viewer, 'why did this payment fail?');
    expect(why.run.status).toBe('needs_input');
    const p = await Payment.findOne({ status: 'failed' }).lean();
    const r2 = await viewer.post(`/api/v1/goalpilot/runs/${why.run._id}/answer`, { answer: String(p!.orderNo) }).expect(200);
    expect(r2.body.steps[0]).toMatchObject({ action: 'explainPayment', input: { orderNo: p!.orderNo } });
  });

  it('after "why did it fail?", the suggested "Email them a payment reminder" emails that customer', async () => {
    const manager = await as('manager');
    const p = await Payment.findOne({ status: 'failed', errorReason: 'insufficient_funds' }).lean();
    const v = await plan(manager, `Find why the payment for order #${p!.orderNo} failed`);
    const run = await exec(manager, v.run._id);
    const out: any = (await GoalStep.findOne({ goalRunId: v.run._id, action: 'explainPayment' }).lean())?.output;
    expect(out.diagnosis.nextGoal).toBe('Email them a payment reminder');
    const next = await plan(manager, out.diagnosis.nextGoal, { lastRunId: String(run._id) });
    expect(next.steps[0]).toMatchObject({ action: 'sendEmail', input: { customerIds: '$last.customerIds', template: 'payment_retry' } });
    expect((await exec(manager, next.run._id)).status).toBe('done');
  });

  it('"Compare sales of boAt vs JBL" is still a sales report, not a product comparison', async () => {
    const viewer = await as('viewer');
    const v = await plan(viewer, 'Compare sales of boAt vs JBL last 30 days');
    expect(v.steps[0].action).toBe('getReport');
    const brandsOnly = await plan(viewer, 'Compare boAt vs JBL');
    expect(brandsOnly.steps[0].action).toBe('getReport');
  });
});
