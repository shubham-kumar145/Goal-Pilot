import { z } from 'zod';
import { Types } from 'mongoose';
import { define } from './_define';
import { Order, Payment } from '../../models/Shop';
import { ERROR_TEXT } from '../../modules/payments.service';
import { badRequest, notFound } from '../../lib/errors';
import { addDays } from '../../lib/format';

// "Find why this payment failed": read the payment and every try, explain the cause in plain words,
// say whether a retry can help, and suggest the next goal. Read-only.

interface Cause { title: string; cause: string; who: 'customer' | 'bank' | 'gateway'; retryHelps: boolean; fix: string; nextGoal?: (orderNo: number) => string }

const CAUSES: Record<string, Cause> = {
  insufficient_funds: {
    title: 'Not enough balance',
    cause: "the customer's bank account did not have enough money for this amount",
    who: 'customer',
    retryHelps: false,
    fix: 'Retrying will fail again until the customer adds money. Send them a payment reminder so they can pay with another card or UPI.',
    nextGoal: () => 'Email them a payment reminder',
  },
  bank_timeout: {
    title: 'Bank did not respond',
    cause: "the customer's bank (netbanking partner) did not answer the primary gateway in time. The customer did nothing wrong",
    who: 'bank',
    retryHelps: true,
    fix: 'This is temporary. Retry it: the primary gateway keeps timing out for this bank, so GoalPilot switches to the backup gateway.',
    nextGoal: (n) => `Retry the failed payment for order #${n}`,
  },
  card_declined: {
    title: 'Card declined',
    cause: "the card's bank declined it (often a temporary block, an online-payment limit or a wrong OTP)",
    who: 'bank',
    retryHelps: true,
    fix: 'A retry usually goes through once the bank lifts the block. If it fails again, ask the customer for another card.',
    nextGoal: (n) => `Retry the failed payment for order #${n}`,
  },
  upi_failed: {
    title: 'UPI request failed',
    cause: 'the UPI collect request expired or was not approved in the customer\'s UPI app',
    who: 'customer',
    retryHelps: true,
    fix: 'Retry the payment; most UPI failures go through on the next try.',
    nextGoal: (n) => `Retry the failed payment for order #${n}`,
  },
};

const errText = (code?: string | null) => (code ? ERROR_TEXT[code] ?? code : '');
const inr = (n?: number | null) => `₹${Math.round(n ?? 0).toLocaleString('en-IN')}`;

export default define({
  name: 'explainPayment',
  description:
    'Explain WHY a payment failed (or what happened to it): reads the payment and every try, gives the cause in plain words, ' +
    'whether a retry can help, how often it happens, and the next step. Use for "why did the payment for order #2455 fail". ' +
    'Give orderNo, or paymentId / orderId of a selected row.',
  inputSchema: z.object({
    orderNo: z.union([z.number(), z.string()]).optional().describe('Order number like 2455'),
    paymentId: z.string().optional().describe('Payment id (e.g. a selected payment row)'),
    orderId: z.string().optional().describe('Order id (e.g. a selected order row)'),
  }),
  permission: 'payment.read',
  risk: 'safe',
  // By hand: open Payments, search the order, open the payment, read each try, look up the error code.
  clicksSaved: 6,
  title: (i) => (i.orderNo ? `Find why the payment for order #${String(i.orderNo).replace('#', '')} failed` : 'Find why the selected payment failed'),
  async run(i, ctx) {
    let p: any = null;
    if (i.paymentId && Types.ObjectId.isValid(i.paymentId)) p = await Payment.findById(i.paymentId).lean();
    else if (i.orderId && Types.ObjectId.isValid(i.orderId)) p = await Payment.findOne({ orderId: i.orderId }).sort({ createdAt: -1 }).lean();
    else if (i.orderNo !== undefined) {
      const n = Number(String(i.orderNo).replace(/\D/g, ''));
      if (!n) throw badRequest('Give an order number like 2455');
      p = await Payment.findOne({ orderNo: n }).sort({ createdAt: -1 }).lean();
      if (!p && !(await Order.exists({ orderNo: n }))) throw notFound(`Order #${n}`);
    } else throw badRequest('Which payment? Give the order number.');
    if (!p) throw notFound('Payment for this order');

    const attempts = (p.attempts ?? []).map((a: any) => ({
      at: a.at, status: a.status, error: errText(a.error) || undefined, gateway: a.gateway ?? 'primary', by: a.by === 'customer' ? 'Customer at checkout' : a.by,
    }));
    const failedTries = attempts.filter((a: any) => a.status === 'failed').length;
    const code: string | undefined = p.errorReason ?? undefined;
    const c = code ? CAUSES[code] : undefined;

    // Patterns that help decide what to do: same problem elsewhere today, and this customer's history.
    const since = addDays(new Date(), -1);
    const [sameToday, customerFails] = await Promise.all([
      code ? Payment.countDocuments({ errorReason: code, status: 'failed', createdAt: { $gte: since }, _id: { $ne: p._id } }) : 0,
      Payment.countDocuments({ userId: p.userId, status: 'failed', createdAt: { $gte: addDays(new Date(), -30) }, _id: { $ne: p._id } }),
    ]);
    const insights: string[] = [];
    if (failedTries > 1) insights.push(`It has failed ${failedTries} times so far${attempts.some((a: any) => a.by !== 'Customer at checkout') ? ', including a retry by staff' : ''}.`);
    if (sameToday > 0) insights.push(`${sameToday} other payment${sameToday === 1 ? '' : 's'} failed for the same reason in the last 24 hours${code === 'bank_timeout' && sameToday >= 3 ? ', so the bank is likely having an outage' : ''}.`);
    if (customerFails > 0) insights.push(`${p.customerName} has ${customerFails} other failed payment${customerFails === 1 ? '' : 's'} in the last 30 days.`);
    else insights.push(`This is ${p.customerName}'s only failed payment in the last 30 days.`);

    let diagnosis: { title: string; cause: string; who?: string; retryHelps: boolean; fix: string; nextGoal?: string; insights: string[] };
    if (p.status === 'success') {
      const earlier = attempts.filter((a: any) => a.status === 'failed');
      diagnosis = {
        title: 'Payment went through',
        cause: earlier.length
          ? `it failed ${earlier.length} time${earlier.length === 1 ? '' : 's'} first (${[...new Set(earlier.map((a: any) => a.error))].join(', ')}) and then succeeded`
          : 'it did not fail: it succeeded on the first try',
        retryHelps: false,
        fix: 'Nothing to do.',
        insights: insights.filter((x) => !x.startsWith('It has failed')),
      };
    } else if (p.status === 'pending') {
      diagnosis = { title: 'Still waiting', cause: 'the customer has not finished paying yet', retryHelps: false, fix: 'Wait for the customer, or send a reminder.', insights };
    } else {
      diagnosis = {
        title: c?.title ?? errText(code) ?? 'Payment failed',
        cause: c?.cause ?? `the gateway returned "${errText(code) || 'an unknown error'}"`,
        who: c?.who,
        retryHelps: c?.retryHelps ?? true,
        fix: c?.fix ?? 'Try a retry; if it fails again, contact the customer.',
        nextGoal: c?.nextGoal?.(p.orderNo),
        insights,
      };
    }

    const out = {
      paymentId: String(p._id), ids: [String(p._id)], paymentIds: [String(p._id)],
      orderId: String(p.orderId), orderIds: [String(p.orderId)], customerIds: [String(p.userId)],
      orderNo: p.orderNo, customer: p.customerName, amount: p.amount, method: p.method, status: p.status, reasonCode: code,
      createdAt: p.createdAt, attempts, diagnosis,
    };

    // Move the real screen to this payment and light up its row.
    if (!ctx.dryRun) {
      ctx.emit('gp:navigate', { path: `/admin/payments?q=${p.orderNo}` });
      await new Promise((r) => setTimeout(r, 900));
      ctx.emit('gp:highlight', { ids: [`row-${p._id}`], pulse: true });
    }
    return out;
  },
  async verify(_i, o) {
    // The explanation must match what the database says right now.
    const now = await Payment.findById(o.paymentId).select('status errorReason attempts').lean();
    if (!now) return { ok: false, detail: 'Payment no longer exists' };
    if (now.status !== o.status || (now.errorReason ?? undefined) !== o.reasonCode) return { ok: false, detail: 'Payment changed while reading it' };
    return { ok: true, detail: `Re-read the payment: ${now.status}${now.errorReason ? ` (${errText(now.errorReason)})` : ''}, ${now.attempts?.length ?? 0} tr${now.attempts?.length === 1 ? 'y' : 'ies'} on record` };
  },
  describe: (o) => {
    const d = o.diagnosis;
    const head = `Order #${o.orderNo} (${o.customer}, ${inr(o.amount)} by ${o.method})`;
    if (o.status === 'success') return `${head}: ${d.cause}.`;
    return `${head} ${o.status === 'failed' ? 'failed because' : 'is pending:'} ${d.cause}. ${d.retryHelps ? 'A retry can fix it' : 'A retry will not help'}. ${d.fix}`;
  },
});
