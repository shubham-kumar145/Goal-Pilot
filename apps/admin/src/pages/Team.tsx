import { useState } from 'react';
import { Ban, Check, CheckCircle2, Clock, Minus, Sparkles, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, Badge, Button, Drawer, Field, InfoList, Input, Modal, Select, Skeleton } from '@shared/ui';
import { cn } from '@shared/cn';
import { date, dateTime, inr } from '@shared/format';
import { errMsg } from '@shared/api';
import { useGetQuery, useSendMutation } from '../api';
import { DataTable, type Column } from '../components/DataTable';
import { PageHeader } from '../components/Layout';
import { ROLE_INFO, useAuth } from '../lib/auth';

const ROLES = ['viewer', 'support', 'manager', 'admin'];
// Permissions grouped the way people think about them
const AREAS: { label: string; perms: [string, string][] }[] = [
  { label: 'Orders & payments', perms: [['order.read', 'See orders'], ['order.update', 'Change order status'], ['order.cancel', 'Cancel orders'], ['payment.read', 'See payments'], ['payment.retry', 'Retry failed payments']] },
  { label: 'Refunds', perms: [['refund.read', 'See refunds'], ['refund.create', 'Give refunds'], ['refund.approve', 'Approve big refunds']] },
  { label: 'Catalogue', perms: [['product.read', 'See products'], ['product.update', 'Edit products, prices, stock'], ['product.delete', 'Delete products'], ['coupon.create', 'Create coupons'], ['review.update', 'Reply to / hide reviews']] },
  { label: 'Customers', perms: [['customer.read', 'See customers'], ['customer.contact', 'Email customers'], ['customer.block', 'Block customers & sellers']] },
  { label: 'Admin', perms: [['report.export', 'Export reports'], ['audit.read', 'See audit log'], ['user.manage', 'Manage team & roles'], ['settings.update', 'Change settings'], ['approval.decide', 'Approve GoalPilot requests']] },
];

function MemberDrawer({ id, onClose, onRole }: { id: string | null; onClose: () => void; onRole: (id: string, role: string) => void }) {
  const { user: me } = useAuth();
  const [send, { isLoading }] = useSendMutation();
  const { currentData: d } = useGetQuery({ path: `/admin/users/${id}` }, { skip: !id });
  const u = d?.user;
  const isMe = u?._id === me?.id;
  const info = u ? ROLE_INFO[u.role] : undefined;
  const has = new Set<string>(d?.permissions ?? []);
  const toggleBlock = async () => {
    try { await send({ path: `/admin/users/${u._id}`, method: 'PATCH', body: { blocked: !u.blocked } }).unwrap(); toast.success(u.blocked ? 'Access restored' : 'Access removed'); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Drawer open={!!id} onClose={onClose} width="max-w-xl"
      title={u ? <>{u.name} {isMe && <Badge tone="blue">You</Badge>} {u.blocked && <Badge tone="red">No access</Badge>}</> : 'Team member'}
      subtitle={u?.email}
      footer={u && !isMe && <Button variant={u.blocked ? 'success' : 'danger'} loading={isLoading} onClick={toggleBlock}>{u.blocked ? <><CheckCircle2 className="h-4 w-4" /> Restore access</> : <><Ban className="h-4 w-4" /> Remove access</>}</Button>}>
      {!d ? <div className="space-y-3"><Skeleton className="h-20" /><Skeleton className="h-64" /></div> : (
        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <Avatar name={u.name} color={u.avatarColor} size={56} />
            <div className="flex-1 text-sm">
              <p className="inline-flex items-center gap-1.5 font-semibold" style={{ color: info?.color }}><span className="h-2 w-2 rounded-full" style={{ background: info?.color }} />{info?.label}</p>
              <p className="text-ink-muted">{info?.text}</p>
            </div>
            {!isMe && (
              <Select aria-label="Change role" value={u.role} onChange={(e) => onRole(u._id, e.target.value)} className="h-9">{ROLES.map((r) => <option key={r} value={r}>{ROLE_INFO[r].label}</option>)}</Select>
            )}
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-field border border-paper-line p-3 dark:border-night-line"><p className="text-xs text-ink-muted">Refund limit</p><p className="font-display text-lg font-bold">{d.refundLimit === null ? 'No limit' : d.refundLimit === 0 ? 'None' : inr(d.refundLimit)}</p></div>
            <div className="rounded-field border border-paper-line p-3 dark:border-night-line"><p className="text-xs text-ink-muted">Actions (30d)</p><p className="font-display text-lg font-bold">{d.actions30d}</p></div>
            <div className="rounded-field border border-paper-line p-3 dark:border-night-line"><p className="flex items-center gap-1 text-xs text-ink-muted"><Sparkles className="h-3 w-3" /> GoalPilot goals</p><p className="font-display text-lg font-bold">{d.goals}</p></div>
          </div>
          <InfoList rows={[['Email', u.email], ['Phone', u.phone], ['City', u.city], ['Added', date(u.createdAt)], ['Last active', d.lastActive ? dateTime(d.lastActive) : 'No activity yet']]} />

          <section>
            <h3 className="mb-2 text-sm font-semibold">What {u.name.split(' ')[0]} can do</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {AREAS.map((a) => (
                <div key={a.label} className="rounded-field border border-paper-line p-3 dark:border-night-line">
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">{a.label}</p>
                  <ul className="space-y-1 text-sm">
                    {a.perms.map(([p, l]) => (
                      <li key={p} className={cn('flex items-center gap-2', !has.has(p) && 'text-ink-muted line-through decoration-ink/20')}>
                        {has.has(p) ? <Check className="h-3.5 w-3.5 shrink-0 text-mint" /> : <Minus className="h-3.5 w-3.5 shrink-0" />}{l}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          {!!d.topActions.length && (
            <section>
              <h3 className="mb-2 text-sm font-semibold">Most done (30 days)</h3>
              <div className="flex flex-wrap gap-2">{d.topActions.map((a: any) => <Badge key={a.action} tone="blue">{a.action.replace('.', ' ')} · {a.n}</Badge>)}</div>
            </section>
          )}
          <section>
            <h3 className="mb-2 text-sm font-semibold">Recent activity</h3>
            {!d.activity.length ? <p className="text-sm text-ink-muted">Nothing yet.</p> : (
              <ol className="relative ml-2 space-y-3 border-l border-paper-line pl-5 dark:border-night-line">
                {d.activity.map((a: any) => (
                  <li key={a._id} className="relative text-sm">
                    <span className={cn('absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-white dark:ring-night-card', a.actorType === 'goalpilot' ? 'bg-tag' : 'bg-cobalt-500')} />
                    <b>{a.action.replace('.', ' ')}</b> <span className="text-ink-muted">· {a.targetLabel}{a.actorType === 'goalpilot' ? ' · via GoalPilot' : ''}</span>
                    <p className="flex items-center gap-1 text-xs text-ink-muted"><Clock className="h-3 w-3" /> {dateTime(a.time)}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      )}
    </Drawer>
  );
}

export default function Team() {
  const { user } = useAuth();
  const [send, { isLoading }] = useSendMutation();
  const [open, setOpen] = useState(false);
  const [member, setMember] = useState<string | null>(null);
  const [f, setF] = useState({ name: '', email: '', role: 'support' });
  const [temp, setTemp] = useState<string | null>(null);
  const invite = async () => {
    try { const r = await send({ path: '/admin/users', body: f }).unwrap(); setTemp(`${r.email} · temporary password: ${r.tempPassword}`); toast.success('Team member added'); } catch (e) { toast.error(errMsg(e)); }
  };
  const setRole = async (id: string, role: string) => { try { await send({ path: `/admin/users/${id}`, method: 'PATCH', body: { role } }).unwrap(); toast.success('Role changed'); } catch (e) { toast.error(errMsg(e)); } };
  const columns: Column[] = [
    { key: 'name', header: 'Member', render: (u) => <span className="flex items-center gap-3"><Avatar name={u.name} color={u.avatarColor} size={32} /><span><b>{u.name}</b><span className="block text-xs text-ink-muted">{u.email}</span></span></span>, csv: (u) => u.name },
    { key: 'role', header: 'Role', render: (u) => u._id === user?.id ? <Badge tone="blue">{ROLE_INFO[u.role]?.label} (you)</Badge> : (
      <select aria-label={`Role of ${u.name}`} value={u.role} onChange={(e) => setRole(u._id, e.target.value)} className="rounded-lg border border-paper-line bg-transparent px-2 py-1 text-sm dark:border-night-line dark:bg-night-card">{ROLES.map((r) => <option key={r} value={r}>{ROLE_INFO[r].label}</option>)}</select>
    ) },
    { key: 'can', wrap: true, header: 'Can do', render: (u) => <span className="text-xs text-ink-muted">{ROLE_INFO[u.role]?.text}</span> },
    { key: 'blocked', header: 'Access', render: (u) => (u.blocked ? <Badge tone="red">Removed</Badge> : <Badge tone="green">Active</Badge>) },
    { key: 'createdAt', header: 'Added', render: (u) => date(u.createdAt) },
  ];
  return (
    <>
      <PageHeader title="Team & roles" text="Who can do what in the admin. Click a member to see their permissions and activity. Money limits are checked on the server." actions={<Button onClick={() => { setTemp(null); setOpen(true); }}><UserPlus className="h-4 w-4" /> Invite member</Button>} />
      <DataTable path="/admin/users" columns={columns} exportName="team" onRowClick={(u) => setMember(u._id)} activeId={member ?? undefined} />
      <MemberDrawer id={member} onClose={() => setMember(null)} onRole={setRole} />
      <Modal open={open} onClose={() => setOpen(false)} title="Invite a team member" footer={temp ? <Button onClick={() => setOpen(false)}>Done</Button> : <><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={invite} loading={isLoading}>Add member</Button></>}>
        {temp ? <p className="rounded-field bg-mint-soft p-3 text-sm dark:bg-mint/15">Share this with them: <b>{temp}</b></p> : (
          <div className="space-y-4">
            <Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
            <Field label="Email"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
            <Field label="Role" hint={ROLE_INFO[f.role].text}><Select className="w-full" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_INFO[r].label}</option>)}</Select></Field>
          </div>
        )}
      </Modal>
    </>
  );
}
