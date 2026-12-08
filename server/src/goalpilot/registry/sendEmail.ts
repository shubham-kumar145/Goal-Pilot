import { z } from 'zod';
import { define } from './_define';
import { sendEmail } from '../../modules/customers.service';
import { MockEmail } from '../../models/Shop';

export default define({
  name: 'sendEmail',
  description: 'Send a templated email to customers (mock inbox). Templates: apology (needs coupon code), payment_retry, custom (needs subject + body).',
  inputSchema: z.object({
    customerIds: z.array(z.string()).min(1),
    template: z.enum(['apology', 'payment_retry', 'custom']).default('custom'),
    subject: z.string().optional(), body: z.string().optional(), coupon: z.string().optional().describe('Coupon code, e.g. "$2.code"'),
  }),
  permission: 'customer.contact',
  risk: 'medium',
  clicksSaved: (i) => 5 * i.customerIds.length,
  title: (i) => `Email ${Array.isArray(i.customerIds) ? i.customerIds.length + ' ' : ''}customers (${i.template ?? 'custom'})`,
  async preview(i) { return { recipients: i.customerIds.length, template: i.template, coupon: i.coupon }; },
  async run(i, ctx) {
    const sent = [];
    for (const id of [...new Set(i.customerIds)].slice(0, 100)) {
      const m = await sendEmail(ctx.actor, { customerId: id, template: i.template, subject: i.subject, body: i.body, coupon: i.coupon });
      sent.push({ id: String(m._id), to: m.to });
    }
    return { count: sent.length, sent, emailIds: sent.map((s) => s.id) };
  },
  async verify(_i, o) {
    const n = await MockEmail.countDocuments({ _id: { $in: o.emailIds } });
    return n === o.count ? { ok: true, detail: `${n} emails are in the outbox` } : { ok: false, detail: `Only ${n} of ${o.count} emails saved` };
  },
  describe: (o) => `Sent ${o.count} emails`,
});
