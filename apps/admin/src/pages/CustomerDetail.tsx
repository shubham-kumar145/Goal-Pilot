import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, Badge, Button, Card, Field, Input, Modal, Select, Skeleton, StatusBadge, Textarea } from '@shared/ui';
import { date, dateTime, inr } from '@shared/format';
import { errMsg } from '@shared/api';
import { useGetQuery, useSendMutation } from '../api';
import { PageHeader, Stat } from '../components/Layout';
import { useAuth } from '../lib/auth';

export default function CustomerDetail() {
  const { id } = useParams();
  const { data: c } = useGetQuery({ path: `/admin/customers/${id}` });
  const { can } = useAuth();
  const [send, { isLoading }] = useSendMutation();
  const [open, setOpen] = useState(false);
  const [m, setM] = useState({ template: 'custom', subject: '', body: '', coupon: '' });
  if (!c) return <Skeleton className="h-96" />;
  const email = async () => {
    try { await send({ path: `/admin/customers/${c._id}/email`, body: m }).unwrap(); toast.success('Email sent (mock inbox)'); setOpen(false); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <>
      <PageHeader title={c.name} badge={c.blocked ? <Badge tone="red">Blocked</Badge> : <Badge tone="green">Active</Badge>} text={`${c.email} · ${c.phone ?? ''} · ${c.city ?? ''} · joined ${date(c.createdAt)}`}
        actions={<>
          {can('customer.contact') && <Button variant="outline" onClick={() => setOpen(true)}><Mail className="h-4 w-4" /> Send email</Button>}
          {can('customer.block') && <Button variant={c.blocked ? 'outline' : 'danger'} onClick={async () => { try { await send({ path: `/admin/customers/${c._id}/block`, method: 'PATCH', body: { blocked: !c.blocked } }).unwrap(); toast.success('Saved'); } catch (e) { toast.error(errMsg(e)); } }}>{c.blocked ? 'Unblock' : 'Block'}</Button>}
        </>} />
      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <Stat label="Total spend" value={inr(c.spend)} />
        <Stat label="Orders" value={c.orderCount} />
        <Stat label="Cancelled" value={c.orders.filter((o: any) => o.status === 'cancelled').length} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <h2 className="mb-3 font-semibold">Order history</h2>
          <table className="w-full text-sm"><tbody className="divide-y divide-paper-line dark:divide-night-line">
            {c.orders.map((o: any) => (
              <tr key={o._id} data-gp-id={`row-${o._id}`}><td className="py-2.5"><Link className="font-semibold text-cobalt-600" to={`/admin/orders/${o._id}`}>#{o.orderNo}</Link></td><td className="text-ink-muted">{dateTime(o.createdAt)}</td><td className="text-right tabular-nums">{inr(o.total)}</td><td className="pl-3 text-right"><StatusBadge status={o.status} /></td></tr>
            ))}
          </tbody></table>
        </Card>
        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center gap-3"><Avatar name={c.name} color={c.avatarColor} size={44} /><div><p className="font-semibold">{c.name}</p><p className="text-sm text-ink-muted">{c.email}</p></div></div>
            <h3 className="mb-1 mt-4 text-sm font-semibold">Addresses</h3>
            {c.addresses?.map((a: any) => <p key={a._id} className="text-sm text-ink-muted">{a.label}: {a.line1}, {a.city} {a.pincode}</p>)}
            <h3 className="mb-1 mt-4 text-sm font-semibold">Saved cards</h3>
            {c.cards?.length ? c.cards.map((k: any) => <p key={k._id} className="text-sm text-ink-muted">{k.brand} •••• {k.last4}</p>) : <p className="text-sm text-ink-muted">None</p>}
          </Card>
          <Card className="p-5">
            <h2 className="mb-2 font-semibold">Emails sent</h2>
            {!c.emails.length && <p className="text-sm text-ink-muted">No emails yet.</p>}
            {c.emails.map((e: any) => <div key={e._id} className="border-t border-paper-line py-2 text-sm first:border-0 dark:border-night-line"><p className="font-medium">{e.subject}</p><p className="text-xs text-ink-muted">{dateTime(e.createdAt)} · by {e.sentBy}</p></div>)}
          </Card>
        </div>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title={`Email ${c.name}`} footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={email} loading={isLoading}>Send email</Button></>}>
        <div className="space-y-4">
          <Field label="Template"><Select className="w-full" value={m.template} onChange={(e) => setM({ ...m, template: e.target.value })}><option value="custom">Write my own</option><option value="apology">Sorry + coupon</option><option value="payment_retry">Payment went through</option></Select></Field>
          {m.template === 'custom' && <><Field label="Subject"><Input value={m.subject} onChange={(e) => setM({ ...m, subject: e.target.value })} /></Field><Field label="Message"><Textarea rows={5} value={m.body} onChange={(e) => setM({ ...m, body: e.target.value })} /></Field></>}
          {m.template === 'apology' && <Field label="Coupon code"><Input value={m.coupon} onChange={(e) => setM({ ...m, coupon: e.target.value.toUpperCase() })} placeholder="WELCOME10" /></Field>}
        </div>
      </Modal>
    </>
  );
}
