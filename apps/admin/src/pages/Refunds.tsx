import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowUpRight, Camera, Check, PackageX, ShieldAlert, X } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, Badge, Button, Drawer, InfoList, Skeleton, StatusBadge, Textarea } from '@shared/ui';
import { cn } from '@shared/cn';
import { date, dateTime, inr } from '@shared/format';
import { errMsg, imgSrc } from '@shared/api';
import { useGetQuery, useSendMutation } from '../api';
import { DataTable, type Column } from '../components/DataTable';
import { PageHeader } from '../components/Layout';
import { useAuth } from '../lib/auth';

const ISSUE_TONE: Record<string, 'red' | 'amber' | 'gray'> = { damaged: 'red', defective: 'red', wrong_item: 'red', missing_parts: 'amber', not_as_described: 'amber', late_delivery: 'amber', changed_mind: 'gray', other: 'gray' };
const ISSUE_LABEL: Record<string, string> = {
  damaged: 'Arrived damaged', defective: 'Not working', wrong_item: 'Wrong item', missing_parts: 'Missing parts',
  not_as_described: 'Not as described', late_delivery: 'Late delivery', changed_mind: 'Changed mind', other: 'Other',
};

function useDecide() {
  const [send, { isLoading }] = useSendMutation();
  const decide = async (id: string, decision: 'approve' | 'reject', note?: string) => {
    try { await send({ path: `/admin/refunds/${id}`, method: 'PATCH', body: { decision, note: note || undefined } }).unwrap(); toast.success(decision === 'approve' ? 'Refund approved and paid' : 'Refund rejected'); return true; }
    catch (e) { toast.error(errMsg(e)); return false; }
  };
  return { decide, busy: isLoading };
}

function RefundDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { can, user } = useAuth();
  const { decide, busy } = useDecide();
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const { currentData: d } = useGetQuery({ path: `/admin/refunds/${id}` }, { skip: !id });
  const r = d?.refund;
  const overLimit = !!(r && user?.refundLimit && r.amount > user.refundLimit);
  const problems = (d?.items ?? []).filter((i: any) => i.problem);
  const daysSinceDelivery = d?.order?.deliveredAt ? Math.floor((Date.now() - new Date(d.order.deliveredAt).getTime()) / 86400000) : null;
  const act = async (decision: 'approve' | 'reject') => { if (await decide(r._id, decision, note)) { setNote(''); onClose(); } };
  return (
    <Drawer open={!!id} onClose={() => { setNote(''); onClose(); }} width="max-w-2xl"
      title={r ? <>Refund for #{r.orderNo} <StatusBadge status={r.status} /></> : 'Refund'}
      subtitle={r ? `${r.customerName} · asked ${dateTime(r.createdAt)}` : undefined}
      footer={r && <>
        {d.order && <Link to={`/admin/orders/${d.order._id}`}><Button variant="outline"><ArrowUpRight className="h-4 w-4" /> Open order</Button></Link>}
        {r.status === 'requested' && can('refund.create') && <>
          <Button variant="ghost" loading={busy} onClick={() => act('reject')}><X className="h-4 w-4" /> Reject</Button>
          <Button variant="success" loading={busy} disabled={overLimit} onClick={() => act('approve')}><Check className="h-4 w-4" /> Approve {inr(r.amount)}</Button>
        </>}
      </>}>
      {!d ? <div className="space-y-3"><Skeleton className="h-28" /><Skeleton className="h-48" /><Skeleton className="h-32" /></div> : (
        <div className="space-y-6">
          {/* The problem, in the customer's words */}
          <section className="rounded-card border border-paper-line p-4 dark:border-night-line">
            <div className="flex flex-wrap items-center gap-2">
              <PackageX className="h-5 w-5 text-rose" />
              <h3 className="font-semibold">What went wrong</h3>
              {r.issue && <Badge tone={ISSUE_TONE[r.issue] ?? 'gray'}>{ISSUE_LABEL[r.issue] ?? r.issue}</Badge>}
              <span className="ml-auto font-display text-xl font-bold tabular-nums">{inr(r.amount)}</span>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{r.details || r.reason}</p>
            {!!r.photos?.length && (
              <div className="mt-3">
                <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-ink-muted"><Camera className="h-3.5 w-3.5" /> Customer photos</p>
                <div className="flex flex-wrap gap-2">
                  {r.photos.map((src: string) => <button key={src} onClick={() => setPhoto(src)} className="overflow-hidden rounded-lg border border-paper-line dark:border-night-line"><img src={imgSrc(src)} alt="Customer photo of the problem" className="h-24 w-24 object-cover transition hover:scale-105" /></button>)}
                </div>
              </div>
            )}
          </section>

          {/* Which product */}
          <section>
            <h3 className="mb-2 text-sm font-semibold">Problem {problems.length === 1 ? 'product' : 'products'} <span className="font-normal text-ink-muted">· {problems.length} of {d.items.length} in the order</span></h3>
            <ul className="space-y-2">
              {d.items.map((it: any) => (
                <li key={it.productId} className={cn('flex items-center gap-3 rounded-field border p-2.5', it.problem ? 'border-rose/40 bg-rose-soft/50 dark:bg-rose/10' : 'border-paper-line opacity-60 dark:border-night-line')}>
                  <img src={imgSrc(it.image)} alt="" className="h-14 w-14 rounded-lg object-cover" />
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="line-clamp-1 font-semibold">{it.name}</span>
                    <span className="block text-xs text-ink-muted">{it.brand} · sold by {it.sellerName} · {it.qty} × {inr(it.price)}</span>
                  </span>
                  {it.problem ? <Badge tone="red">Has problem</Badge> : <span className="text-xs text-ink-muted">OK</span>}
                </li>
              ))}
            </ul>
          </section>

          {/* Checks before approving */}
          <section className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-field border border-paper-line p-3 dark:border-night-line"><p className="text-xs text-ink-muted">Delivered</p><p className="font-semibold">{daysSinceDelivery === null ? 'Not yet' : daysSinceDelivery === 0 ? 'Today' : `${daysSinceDelivery} days ago`}</p>{daysSinceDelivery !== null && daysSinceDelivery > 7 && <p className="text-xs text-amber">Outside 7-day window</p>}</div>
            <div className="rounded-field border border-paper-line p-3 dark:border-night-line"><p className="text-xs text-ink-muted">Earlier refunds</p><p className="font-semibold">{d.risk.previousRefunds}</p>{d.risk.refundedBefore > 0 && <p className="text-xs text-ink-muted">{inr(d.risk.refundedBefore)} paid back</p>}</div>
            <div className="rounded-field border border-paper-line p-3 dark:border-night-line"><p className="text-xs text-ink-muted">Paid by</p><p className="font-semibold capitalize">{d.payment?.method === 'upi' ? 'UPI' : d.payment?.method ?? '—'}</p><p className="text-xs text-ink-muted">Refund goes back here</p></div>
          </section>
          {d.risk.previousRefunds >= 3 && <p className="flex items-center gap-2 rounded-field bg-amber-soft p-3 text-sm dark:bg-amber/10"><ShieldAlert className="h-4 w-4 text-amber" /> This customer asked for {d.risk.previousRefunds} refunds before. Check the photos carefully.</p>}
          {overLimit && <p className="flex items-center gap-2 rounded-field bg-rose-soft p-3 text-sm dark:bg-rose/10"><AlertTriangle className="h-4 w-4 text-rose" /> Your limit is {inr(user!.refundLimit!)}. A Manager has to approve this one.</p>}

          <section>
            <h3 className="mb-2 text-sm font-semibold">Order</h3>
            <InfoList rows={[
              ['Order', `#${d.order?.orderNo} · ${dateTime(d.order?.createdAt)}`],
              ['Status', <StatusBadge status={d.order?.status} />],
              ['Order total', inr(d.order?.total ?? 0)],
              ['Discount', d.order?.discount ? `${inr(d.order.discount)} ${d.order.couponCode ?? ''}` : undefined],
              ['Already refunded', d.order?.refundedAmount ? inr(d.order.refundedAmount) : undefined],
              ['Ship to', d.order?.address ? `${d.order.address.city}, ${d.order.address.state} ${d.order.address.pincode}` : undefined],
            ]} />
          </section>

          {d.customer && (
            <section>
              <h3 className="mb-2 text-sm font-semibold">Customer</h3>
              <Link to={`/admin/customers/${d.customer._id}`} className="flex items-center gap-3 rounded-field border border-paper-line p-3 text-sm hover:border-cobalt-400 dark:border-night-line">
                <Avatar name={d.customer.name} color={d.customer.avatarColor} size={36} />
                <span className="flex-1"><b>{d.customer.name}</b> {d.customer.blocked && <Badge tone="red">Blocked</Badge>}<span className="block text-ink-muted">{d.customer.email} · customer since {date(d.customer.createdAt)}</span></span>
                <ArrowUpRight className="h-4 w-4 text-ink-muted" />
              </Link>
              {!!d.history.length && (
                <ul className="mt-2 divide-y divide-paper-line rounded-field border border-paper-line text-sm dark:divide-night-line dark:border-night-line">
                  {d.history.map((h: any) => <li key={h._id} className="flex items-center justify-between gap-2 px-3 py-2"><span>#{h.orderNo} · <span className="text-ink-muted">{h.reason}</span></span><span className="flex items-center gap-2 tabular-nums">{inr(h.amount)} <StatusBadge status={h.status} /></span></li>)}
                </ul>
              )}
            </section>
          )}

          {r.status === 'requested' && can('refund.create') && (
            <section>
              <h3 className="mb-2 text-sm font-semibold">Note to the customer <span className="font-normal text-ink-muted">(optional, saved with the decision)</span></h3>
              <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Approved. Please keep the box for pickup." />
            </section>
          )}
          {r.status !== 'requested' && (
            <InfoList rows={[['Decided by', r.decidedBy], ['Decided at', r.decidedAt ? dateTime(r.decidedAt) : undefined], ['Note', r.decisionNote]]} />
          )}
        </div>
      )}
      {photo && <div className="fixed inset-0 z-[70] grid place-items-center bg-black/80 p-6" onClick={() => setPhoto(null)}><img src={imgSrc(photo)} alt="Customer photo" className="max-h-full max-w-full rounded-xl" /></div>}
    </Drawer>
  );
}

export default function Refunds() {
  const { can } = useAuth();
  const { decide } = useDecide();
  const [open, setOpen] = useState<string | null>(null);
  const columns: Column[] = [
    { key: 'orderNo', header: 'Order', sortable: true, render: (r) => <b>#{r.orderNo}</b> },
    { key: 'customerName', header: 'Customer' },
    { key: 'product', header: 'Product', wrap: true, render: (r) => <span className="line-clamp-1 max-w-[200px]">{r.items?.length ? r.items.map((i: any) => i.name).join(', ') : <span className="text-ink-muted">Whole order</span>}</span>, csv: (r) => r.items?.map((i: any) => i.name).join('; ') },
    { key: 'amount', header: 'Amount', sortable: true, render: (r) => <b className="tabular-nums">{inr(r.amount)}</b> },
    { key: 'reason', wrap: true, header: 'Problem', render: (r) => <span className="flex items-center gap-2">{r.issue && <Badge tone={ISSUE_TONE[r.issue] ?? 'gray'}>{ISSUE_LABEL[r.issue]}</Badge>}<span className="line-clamp-1 max-w-[220px] text-ink-muted">{r.details || r.reason}</span>{!!r.photos?.length && <Camera className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-label="Has photos" />}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'createdBy', header: 'Created by', render: (r) => <span className="text-ink-muted">{r.createdBy?.actorType === 'goalpilot' ? `GoalPilot (${r.createdBy.actorName})` : r.createdBy?.actorName}</span>, csv: (r) => r.createdBy?.actorName, defaultHidden: true },
    { key: 'decidedBy', header: 'Decided by', render: (r) => r.decidedBy ?? '—', defaultHidden: true },
    { key: 'createdAt', header: 'Date', sortable: true, render: (r) => <span className="text-ink-muted">{dateTime(r.createdAt)}</span> },
  ];
  return (
    <>
      <PageHeader title="Refunds" text="Click a refund to see the problem product, the customer's photos and the order. Support can approve up to ₹2,000." />
      <DataTable path="/admin/refunds" columns={columns} selectType="refund" exportName="refunds" searchPlaceholder="Search by customer or order"
        onRowClick={(r) => setOpen(r._id)} activeId={open ?? undefined}
        filters={[{ key: 'status', label: 'Status', type: 'select', options: ['requested', 'done', 'rejected'].map((v) => ({ value: v, label: v })) }, { key: 'from', label: 'From', type: 'date' }, { key: 'to', label: 'To', type: 'date' }]}
        actions={(r) => r.status === 'requested' && can('refund.create') ? <>
          <Button size="sm" variant="success" data-gp-id={`approve-${r._id}`} onClick={() => decide(r._id, 'approve')}><Check className="h-3.5 w-3.5" /> Approve</Button>
          <Button size="sm" variant="ghost" onClick={() => decide(r._id, 'reject')}><X className="h-3.5 w-3.5" /> Reject</Button>
        </> : null}
      />
      <RefundDrawer id={open} onClose={() => setOpen(null)} />
    </>
  );
}
