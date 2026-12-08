import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Ban, Check, Mail, MessageSquarePlus, ReceiptIndianRupee } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, Input, Modal, Select, Skeleton, StatusBadge, Field } from '@shared/ui';
import { cn } from '@shared/cn';
import { dateTime, inr } from '@shared/format';
import { errMsg } from '@shared/api';
import { useGetQuery, useSendMutation } from '../api';
import { PageHeader } from '../components/Layout';
import { useAuth } from '../lib/auth';

const FLOW = ['pending_payment', 'placed', 'packed', 'shipped', 'delivered'];
const NEXT: Record<string, string[]> = { pending_payment: ['placed'], placed: ['packed'], packed: ['shipped', 'placed'], shipped: ['delivered', 'packed'], delivered: ['shipped'] };

export default function OrderDetail() {
  const { id } = useParams();
  const { data: o } = useGetQuery({ path: `/admin/orders/${id}` });
  const { can, user } = useAuth();
  const [send, { isLoading }] = useSendMutation();
  const [refundOpen, setRefundOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const run = async (path: string, body: unknown, ok: string, method = 'POST') => {
    try { await send({ path, body, method }).unwrap(); toast.success(ok); return true; } catch (e) { toast.error(errMsg(e)); return false; }
  };
  if (!o) return <Skeleton className="h-96" />;
  const refundable = (o.total ?? 0) - (o.refundedAmount ?? 0);
  const step = FLOW.indexOf(o.status);
  return (
    <>
      <PageHeader title={`Order #${o.orderNo}`} badge={<StatusBadge status={o.status} />} text={`Placed ${dateTime(o.createdAt)} by ${o.customerName}`}
        actions={<>
          {can('order.update') && NEXT[o.status]?.map((s) => (
            <Button key={s} variant="outline" data-gp-id={`status-${s}`} onClick={() => run(`/admin/orders/${o._id}/status`, { status: s }, `Marked as ${s}`, 'PATCH')}><Check className="h-4 w-4" /> Mark {s}</Button>
          ))}
          {can('refund.create') && o.paymentStatus === 'success' && refundable > 0 && <Button variant="outline" data-gp-id="refund-btn" onClick={() => { setAmount(String(refundable)); setRefundOpen(true); }}><ReceiptIndianRupee className="h-4 w-4" /> Refund</Button>}
          {can('order.update') && <Button variant="ghost" onClick={() => run(`/admin/orders/${o._id}/resend-invoice`, {}, 'Invoice sent to the customer (mock inbox)')}><Mail className="h-4 w-4" /> Resend invoice</Button>}
          {can('order.cancel') && ['pending_payment', 'placed', 'packed'].includes(o.status) && <Button variant="danger" onClick={() => confirm('Cancel this order and restock items?') && run(`/admin/orders/${o._id}/cancel`, { reason: 'Cancelled by staff' }, 'Order cancelled')}><Ban className="h-4 w-4" /> Cancel</Button>}
        </>}
      />
      {o.status !== 'cancelled' && (
        <Card className="mb-4 p-5">
          <ol className="grid grid-cols-5 gap-2">
            {FLOW.map((s, i) => (
              <li key={s} className="text-center">
                <div className={cn('mx-auto h-2 rounded-full', i <= step ? 'bg-mint' : 'bg-ink/10 dark:bg-white/10')} />
                <p className={cn('mt-2 text-xs capitalize', i <= step ? 'font-semibold' : 'text-ink-muted')}>{s.replace('_', ' ')}</p>
              </li>
            ))}
          </ol>
        </Card>
      )}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <h2 className="mb-3 font-semibold">Items</h2>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-paper-line dark:divide-night-line">
              {o.items.map((it: any) => (
                <tr key={it.productId}><td className="py-2.5">{it.name}<span className="block text-xs text-ink-muted">{it.brand} · {it.category}</span></td><td className="text-right text-ink-muted">{it.qty} × {inr(it.price)}</td><td className="w-28 text-right font-semibold tabular-nums">{inr(it.qty * it.price)}</td></tr>
              ))}
            </tbody>
          </table>
          <dl className="ml-auto mt-4 w-64 space-y-1 text-sm">
            <div className="flex justify-between"><dt className="text-ink-muted">Subtotal</dt><dd>{inr(o.subtotal)}</dd></div>
            {!!o.discount && <div className="flex justify-between"><dt className="text-ink-muted">Discount {o.couponCode}</dt><dd>− {inr(o.discount)}</dd></div>}
            <div className="flex justify-between border-t border-paper-line pt-1 font-semibold dark:border-night-line"><dt>Total</dt><dd>{inr(o.total)}</dd></div>
            {!!o.refundedAmount && <div className="flex justify-between text-rose"><dt>Refunded</dt><dd>{inr(o.refundedAmount)}</dd></div>}
          </dl>
          <h2 className="mb-2 mt-6 font-semibold">History</h2>
          <ul className="space-y-2 text-sm">
            {[...o.statusHistory].reverse().map((h: any, i: number) => (
              <li key={i} className="flex gap-3"><span className="mt-1.5 h-2 w-2 rounded-full bg-cobalt-500" /><span><b className="capitalize">{h.status.replace('_', ' ')}</b> <span className="text-ink-muted">· {dateTime(h.at)} · {h.by}{h.note ? ` · ${h.note}` : ''}</span></span></li>
            ))}
          </ul>
          <h2 className="mb-2 mt-6 font-semibold">Notes</h2>
          {o.notes?.map((n: any, i: number) => <p key={i} className="mb-2 rounded-field bg-paper p-2.5 text-sm dark:bg-night">{n.text}<span className="block text-xs text-ink-muted">{n.by} · {dateTime(n.at)}</span></p>)}
          {can('order.update') && (
            <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (note && await run(`/admin/orders/${o._id}/notes`, { text: note }, 'Note added')) setNote(''); }}>
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note for the team" />
              <Button type="submit" variant="outline"><MessageSquarePlus className="h-4 w-4" /> Add</Button>
            </form>
          )}
        </Card>
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="mb-2 font-semibold">Customer</h2>
            <Link to={`/admin/customers/${o.customer?._id}`} className="font-semibold text-cobalt-600">{o.customer?.name}</Link>
            <p className="text-sm text-ink-muted">{o.customer?.email}<br />{o.address?.line1}, {o.address?.city}, {o.address?.state} {o.address?.pincode}<br />{o.address?.phone}</p>
            {o.customer?.blocked && <Badge tone="red" className="mt-2">Blocked</Badge>}
          </Card>
          <Card className="p-5">
            <h2 className="mb-2 flex items-center justify-between font-semibold">Payment <StatusBadge status={o.payment?.status} /></h2>
            <p className="text-sm capitalize text-ink-muted">{o.payment?.method} · {inr(o.payment?.amount)}{o.payment?.errorReason ? ` · ${o.payment.errorReason.replace('_', ' ')}` : ''}</p>
            <ul className="mt-3 space-y-1.5 text-xs text-ink-muted">
              {o.payment?.attempts?.map((a: any, i: number) => <li key={i}>{dateTime(a.at)} — {a.status} via {a.gateway}{a.error ? ` (${a.error})` : ''} by {a.by}</li>)}
            </ul>
            {o.payment?.status === 'failed' && <Link to={`/admin/payments?q=${o.orderNo}`}><Button size="sm" variant="outline" className="mt-3">Go to payment</Button></Link>}
          </Card>
        </div>
      </div>
      <Modal open={refundOpen} onClose={() => setRefundOpen(false)} title={`Refund order #${o.orderNo}`}
        footer={<><Button variant="ghost" onClick={() => setRefundOpen(false)}>Cancel</Button><Button loading={isLoading} onClick={async () => { if (await run('/admin/refunds', { orderId: o.orderNo, amount: Number(amount), reason: 'Refund by staff' }, 'Refund done')) setRefundOpen(false); }}>Refund {inr(Number(amount))}</Button></>}>
        <Field label="Amount (₹)" hint={`Up to ${inr(refundable)}${user?.refundLimit ? `. Your limit is ${inr(user.refundLimit)}; bigger refunds need a Manager.` : ''}`}>
          <Input type="number" min={1} max={refundable} value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Select className="mt-3 w-full" onChange={(e) => setAmount(e.target.value)} defaultValue=""><option value="" disabled>Quick pick</option><option value={refundable}>Full: {inr(refundable)}</option><option value={Math.round(refundable / 2)}>Half: {inr(refundable / 2)}</option></Select>
      </Modal>
    </>
  );
}
