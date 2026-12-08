import { z } from 'zod';
import { define } from './_define';
import { retryPayment, ERROR_TEXT } from '../../modules/payments.service';
import { Payment } from '../../models/Shop';
import { StepError } from '../types';

export default define({
  name: 'retryPayment',
  description: 'Retry one or more failed payments. gateway "backup" can be used if the primary gateway times out.',
  inputSchema: z.object({
    paymentIds: z.array(z.string()).min(1).describe('Payment ids, usually "$1.ids" from searchPayments'),
    gateway: z.enum(['primary', 'backup']).default('primary'),
  }),
  permission: 'payment.retry',
  risk: 'medium',
  clicksSaved: (i, o) => 3 * (o?.results?.length ?? i.paymentIds.length),
  title: (i) => `Retry ${Array.isArray(i.paymentIds) ? i.paymentIds.length : 'the'} failed payment${i.paymentIds?.length === 1 ? '' : 's'}${i.gateway === 'backup' ? ' (backup gateway)' : ''}`,
  async preview(i) {
    const ps = await Payment.find({ _id: { $in: i.paymentIds } }).select('orderNo amount status errorReason').lean();
    return { wouldRetry: ps.filter((p) => p.status === 'failed').map((p) => `#${p.orderNo} ₹${p.amount} (${p.errorReason})`) };
  },
  async run(i, ctx) {
    const results: { id: string; orderNo?: number; ok: boolean; status: string; error?: string }[] = [];
    const timedOut: string[] = [];
    let lastError = '';
    for (const id of i.paymentIds) {
      ctx.emit('gp:highlight', { ids: [`row-${id}`], pulse: true });
      try {
        const p = await retryPayment(ctx.actor, id, i.gateway);
        results.push({ id, orderNo: p.orderNo ?? undefined, ok: p.status === 'success', status: p.status, error: p.errorReason ? ERROR_TEXT[p.errorReason] ?? p.errorReason : undefined });
      } catch (e: any) {
        if (e.transient) { timedOut.push(id); lastError = e.message; }
        else results.push({ id, ok: false, status: 'skipped', error: e.message });
      }
      ctx.emit('gp:progress', { done: results.length + timedOut.length, total: i.paymentIds.length });
    }
    const partial = { results, succeeded: results.filter((r) => r.ok).length, stillFailed: results.filter((r) => !r.ok).length };
    // Some payments hit a temporary error: tell the executor to retry only those.
    if (timedOut.length) throw new StepError(`${timedOut.length} payment(s): ${lastError}`, { transient: true, partialOutput: partial, remainingInput: { ...i, paymentIds: timedOut } });
    return partial;
  },
  async verify(_i, o) {
    // Re-read every payment and compare with what the gateway told us.
    const ids = (o.results ?? []).map((r: any) => r.id);
    const now = await Payment.find({ _id: { $in: ids } }).select('status').lean();
    const byId = new Map(now.map((p) => [String(p._id), p.status]));
    const wrong = (o.results ?? []).filter((r: any) => r.ok && byId.get(r.id) !== 'success');
    if (wrong.length) return { ok: false, detail: `${wrong.length} payments say success but are not success in the database` };
    return { ok: true, detail: `Checked ${ids.length} payments: ${o.succeeded} now successful${o.stillFailed ? `, ${o.stillFailed} still failed` : ''}` };
  },
  describe: (o) => `Retried ${(o.results ?? []).length} payments: ${o.succeeded} succeeded${o.stillFailed ? `, ${o.stillFailed} still failed (${[...new Set((o.results ?? []).filter((r: any) => !r.ok).map((r: any) => r.error))].join(', ')})` : ''}`,
});
