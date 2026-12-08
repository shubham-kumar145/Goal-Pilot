import { z } from 'zod';
import { define } from './_define';
import { setBlocked } from '../../modules/customers.service';
import { User } from '../../models/User';

export default define({
  name: 'blockCustomer',
  description: 'Block (or unblock with blocked=false) one or more customers. Blocked customers cannot log in.',
  inputSchema: z.object({ customerIds: z.array(z.string()).min(1), blocked: z.boolean().default(true) }),
  permission: 'customer.block',
  risk: 'high',
  clicksSaved: (i) => 4 * i.customerIds.length,
  title: (i) => `${i.blocked === false ? 'Unblock' : 'Block'} ${Array.isArray(i.customerIds) ? i.customerIds.length + ' ' : ''}customer${i.customerIds?.length === 1 ? '' : 's'}`,
  page: () => '/admin/customers',
  async preview(i) {
    const us = await User.find({ _id: { $in: i.customerIds } }).select('name email blocked').lean();
    return us.map((u) => ({ name: u.name, email: u.email, from: u.blocked ? 'blocked' : 'active', to: i.blocked === false ? 'active' : 'blocked' }));
  },
  async run(i, ctx) {
    const changed = [];
    for (const id of i.customerIds) {
      ctx.emit('gp:highlight', { ids: [`row-${id}`], pulse: true });
      const before = await User.findById(id).select('blocked').lean();
      const r = await setBlocked(ctx.actor, id, i.blocked !== false);
      changed.push({ ...r, before: !!before?.blocked });
    }
    return { count: changed.length, changed, ids: changed.map((c) => c.id), customerIds: changed.map((c) => c.id) };
  },
  async verify(i, o) {
    const us = await User.find({ _id: { $in: o.ids } }).select('blocked').lean();
    const want = i.blocked !== false;
    const wrong = us.filter((u) => u.blocked !== want);
    return wrong.length ? { ok: false, detail: `${wrong.length} customers not changed` } : { ok: true, detail: `${o.count} customers are now ${want ? 'blocked' : 'active'}` };
  },
  undoData: (_i, o) => ({ changed: o.changed }),
  async undo(d) { for (const c of d.changed) await User.updateOne({ _id: c.id }, { $set: { blocked: c.before } }); },
  describe: (o, i) => `${i.blocked === false ? 'Unblocked' : 'Blocked'} ${o.count} customers: ${o.changed.map((c: any) => c.name).join(', ')}`,
});
