import { Order, Payment } from '../models/Shop';
import { Actor, audit } from '../lib/actor';
import { badRequest, notFound } from '../lib/errors';
import { dateFilter, numRange, paginate, ListQuery } from '../lib/paginate';
import { escapeRegex } from '../lib/format';
import { TransientError } from '../lib/validate';
import { emitToUser } from '../lib/socket';

export const ERROR_TEXT: Record<string, string> = {
  card_declined: 'Card declined by bank',
  bank_timeout: 'Bank did not respond in time',
  upi_failed: 'UPI request failed',
  insufficient_funds: 'Not enough balance',
};

export interface PaymentSearch extends ListQuery {
  q?: string; status?: string; method?: string; from?: string; to?: string;
  minAmount?: number | string; maxAmount?: number | string; errorReason?: string;
}

export async function searchPayments(s: PaymentSearch) {
  const f: Record<string, unknown> = {};
  if (s.status) f.status = { $in: String(s.status).split(',') };
  if (s.method) f.method = { $in: String(s.method).split(',') };
  if (s.errorReason) f.errorReason = s.errorReason;
  const d = dateFilter(s.from, s.to);
  if (d) f.createdAt = d;
  const a = numRange(s.minAmount, s.maxAmount);
  if (a) f.amount = a;
  if (s.q) {
    const n = Number(String(s.q).replace('#', ''));
    f.$or = [{ customerName: { $regex: escapeRegex(s.q), $options: 'i' } }, ...(n ? [{ orderNo: n }] : [])];
  }
  return paginate(Payment, f, s);
}

export async function getPayment(id: string) {
  const p = await Payment.findById(id).lean();
  if (!p) throw notFound('Payment');
  return p;
}

/**
 * Mock payment gateway used for admin retries.
 * - bank_timeout on the primary gateway always times out (a temporary error), the backup gateway works.
 * - insufficient_funds fails again (a real, final failure).
 * - everything else succeeds.
 */
function gatewayRetry(p: { errorReason?: string | null }, gateway: 'primary' | 'backup') {
  if (p.errorReason === 'bank_timeout' && gateway === 'primary') {
    throw new TransientError('Bank timeout on primary gateway (netbanking partner not responding)');
  }
  if (p.errorReason === 'insufficient_funds') return { ok: false, error: 'insufficient_funds' };
  return { ok: true };
}

export async function retryPayment(actor: Actor, id: string, gateway: 'primary' | 'backup' = 'primary') {
  const p = await Payment.findById(id);
  if (!p) throw notFound('Payment');
  if (p.status === 'success') throw badRequest(`Payment for order #${p.orderNo} is already successful`);
  const before = { status: p.status, errorReason: p.errorReason };
  let result: { ok: boolean; error?: string };
  try {
    result = gatewayRetry(p, gateway);
  } catch (e) {
    p.attempts.push({ at: new Date(), status: 'failed', error: (e as Error).message, gateway, by: actor.name });
    await p.save();
    throw e;
  }
  p.attempts.push({ at: new Date(), status: result.ok ? 'success' : 'failed', error: result.error, gateway, by: actor.name });
  if (result.ok) {
    p.status = 'success';
    p.errorReason = undefined;
    await Order.updateOne(
      { _id: p.orderId, status: 'pending_payment' },
      { $set: { status: 'placed', paymentStatus: 'success' }, $push: { statusHistory: { status: 'placed', at: new Date(), by: actor.name, note: 'Payment retried successfully' } } },
    );
    await Order.updateOne({ _id: p.orderId }, { $set: { paymentStatus: 'success' } });
  } else {
    p.status = 'failed';
    p.errorReason = result.error;
  }
  await p.save();
  await audit(actor, {
    action: 'payment.retry', targetType: 'payment', targetId: String(p._id), targetLabel: `Order #${p.orderNo}`,
    before, after: { status: p.status, errorReason: p.errorReason, gateway },
  });
  emitToUser(String(p.userId), 'order:update', { orderNo: p.orderNo, paymentStatus: p.status });
  return p.toObject();
}

/** Customer checkout payment (mock). Test values make it fail on purpose. */
export async function payForOrder(
  userId: string,
  paymentId: string,
  body: { method: 'card' | 'upi' | 'netbanking'; cardNumber?: string; upiId?: string; bank?: string; forceFail?: boolean },
) {
  const p = await Payment.findOne({ _id: paymentId, userId });
  if (!p) throw notFound('Payment');
  if (p.status === 'success') return p.toObject();
  let error: string | undefined;
  const card = (body.cardNumber || '').replace(/\s/g, '');
  if (body.forceFail) error = 'card_declined';
  else if (body.method === 'card' && card.endsWith('0002')) error = 'card_declined';
  else if (body.method === 'card' && card.endsWith('9995')) error = 'insufficient_funds';
  else if (body.method === 'upi' && body.upiId === 'fail@upi') error = 'upi_failed';
  else if (body.method === 'netbanking' && body.bank === 'TIMEOUT') error = 'bank_timeout';
  p.method = body.method;
  p.attempts.push({ at: new Date(), status: error ? 'failed' : 'success', error, gateway: 'primary', by: 'customer' });
  p.status = error ? 'failed' : 'success';
  p.errorReason = error;
  await p.save();
  if (!error) {
    await Order.updateOne(
      { _id: p.orderId },
      { $set: { status: 'placed', paymentStatus: 'success' }, $push: { statusHistory: { status: 'placed', at: new Date(), by: 'customer', note: 'Payment received' } } },
    );
  } else {
    await Order.updateOne({ _id: p.orderId }, { $set: { paymentStatus: 'failed' } });
  }
  return p.toObject();
}
