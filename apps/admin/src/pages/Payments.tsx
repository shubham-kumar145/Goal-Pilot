import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowUpRight, CheckCircle2, CreditCard, Landmark, RefreshCw, Smartphone, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, Button, Drawer, InfoList, Skeleton, StatusBadge } from '@shared/ui';
import { cn } from '@shared/cn';
import { dateTime, inr } from '@shared/format';
import { errMsg } from '@shared/api';
import { useGetQuery, useSendMutation } from '../api';
import { DataTable, type Column } from '../components/DataTable';
import { PageHeader } from '../components/Layout';
import { useAuth } from '../lib/auth';

export const REASON: Record<string, string> = { card_declined: 'Card declined', bank_timeout: 'Bank timeout', upi_failed: 'UPI failed', insufficient_funds: 'Not enough balance' };
const REASON_HELP: Record<string, string> = {
  card_declined: 'The bank refused the card. A retry usually works if the customer has since cleared it with their bank.',
  bank_timeout: 'The bank did not answer in time. The primary gateway keeps timing out; use the backup gateway.',
  upi_failed: 'The UPI request was not approved in the app. A retry sends a fresh request.',
  insufficient_funds: 'Not enough money in the account. Retrying will fail again until the customer adds funds; consider emailing them.',
};
const METHOD_ICON: Record<string, any> = { card: CreditCard, upi: Smartphone, netbanking: Landmark };

function useRetry() {
  const [send, { isLoading }] = useSendMutation();
  const retry = async (id: string, gateway: 'primary' | 'backup' = 'primary') => {
    try {
      const p = await send({ path: `/admin/payments/${id}/retry`, body: { gateway } }).unwrap();
      if (p.status === 'success') toast.success(`Payment for #${p.orderNo} succeeded`); else toast.error(`Still failed: ${REASON[p.errorReason] ?? p.errorReason}`);
    } catch (e) {
      const m = errMsg(e);
      toast.error(m, m.includes('backup') ? { action: { label: 'Use backup gateway', onClick: () => retry(id, 'backup') } } : undefined);
    }
  };
  return { retry, busy: isLoading };
}

function PaymentDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { can } = useAuth();
  const { retry, busy } = useRetry();
  const { currentData: p } = useGetQuery({ path: `/admin/payments/${id}` }, { skip: !id });
  const { currentData: o } = useGetQuery({ path: `/admin/orders/${p?.orderId}` }, { skip: !p?.orderId });
  const Icon = METHOD_ICON[p?.method] ?? CreditCard;
  return (
    <Drawer open={!!id} onClose={onClose}
      title={p ? <>Payment for #{p.orderNo} <StatusBadge status={p.status} /></> : 'Payment'}
      subtitle={p ? `${p.customerName} · ${dateTime(p.createdAt)}` : undefined}
      footer={p && <>
        {o && <Link to={`/admin/orders/${o._id}`}><Button variant="outline"><ArrowUpRight className="h-4 w-4" /> Open order</Button></Link>}
        {can('payment.retry') && p.status === 'failed' && <>
          {p.errorReason === 'bank_timeout' && <Button variant="outline" loading={busy} onClick={() => retry(p._id, 'backup')}>Retry on backup gateway</Button>}
          <Button loading={busy} onClick={() => retry(p._id)}><RefreshCw className="h-4 w-4" /> Retry payment</Button>
        </>}
      </>}>
      {!p ? <div className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-40" /><Skeleton className="h-40" /></div> : (
        <div className="space-y-6">
          <div className={cn('flex items-center gap-4 rounded-card p-4', p.status === 'success' ? 'bg-mint-soft dark:bg-mint/10' : p.status === 'failed' ? 'bg-rose-soft dark:bg-rose/10' : 'bg-amber-soft dark:bg-amber/10')}>
            <span className="grid h-12 w-12 place-items-center rounded-full bg-white dark:bg-night-card"><Icon className="h-6 w-6" /></span>
            <div className="flex-1">
              <p className="font-display text-2xl font-bold tabular-nums">{inr(p.amount)}</p>
              <p className="text-sm capitalize text-ink-muted">{p.method === 'upi' ? 'UPI' : p.method} · {p.attempts?.length ?? 0} {p.attempts?.length === 1 ? 'try' : 'tries'}</p>
            </div>
            {p.status === 'success' ? <CheckCircle2 className="h-7 w-7 text-mint" /> : p.status === 'failed' ? <XCircle className="h-7 w-7 text-rose" /> : null}
          </div>

          {p.status === 'failed' && (
            <div className="flex gap-3 rounded-card border border-rose/30 p-4 text-sm">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose" />
              <div><p className="font-semibold">{REASON[p.errorReason] ?? 'Payment failed'}</p><p className="mt-0.5 text-ink-muted">{REASON_HELP[p.errorReason] ?? 'Retry the payment, or contact the customer.'}</p></div>
            </div>
          )}

          <section>
            <h3 className="mb-2 text-sm font-semibold">Payment details</h3>
            <InfoList rows={[
              ['Payment ID', <span className="font-mono text-xs">{p._id}</span>],
              ['Method', <span className="capitalize">{p.method === 'upi' ? 'UPI' : p.method}</span>],
              ['Amount', inr(p.amount)],
              ['Status', <StatusBadge status={p.status} />],
              ['Error', p.errorReason ? REASON[p.errorReason] ?? p.errorReason : undefined],
              ['Created', dateTime(p.createdAt)],
              ['Last update', dateTime(p.updatedAt)],
            ]} />
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold">Attempts</h3>
            {!p.attempts?.length ? <p className="text-sm text-ink-muted">The customer has not tried to pay yet.</p> : (
              <ol className="relative ml-2 space-y-4 border-l border-paper-line pl-5 dark:border-night-line">
                {[...p.attempts].reverse().map((a: any, i: number) => (
                  <li key={i} className="relative">
                    <span className={cn('absolute -left-[27px] top-1 h-3 w-3 rounded-full ring-4 ring-white dark:ring-night-card', a.status === 'success' ? 'bg-mint' : 'bg-rose')} />
                    <p className="text-sm"><b className="capitalize">{a.status}</b> via {a.gateway} gateway{a.error ? <span className="text-rose"> · {REASON[a.error] ?? a.error}</span> : ''}</p>
                    <p className="text-xs text-ink-muted">{dateTime(a.at)} · by {a.by}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section>
            <h3 className="mb-2 flex items-center justify-between text-sm font-semibold">Order {o && <StatusBadge status={o.status} />}</h3>
            {!o ? <Skeleton className="h-32" /> : (
              <div className="rounded-field border border-paper-line dark:border-night-line">
                <ul className="divide-y divide-paper-line text-sm dark:divide-night-line">
                  {o.items.map((it: any) => (
                    <li key={it.productId} className="flex items-center justify-between gap-3 px-3 py-2.5">
                      <span className="min-w-0"><span className="line-clamp-1 font-medium">{it.name}</span><span className="text-xs text-ink-muted">{it.brand} · {it.qty} × {inr(it.price)}</span></span>
                      <b className="tabular-nums">{inr(it.qty * it.price)}</b>
                    </li>
                  ))}
                </ul>
                <dl className="space-y-1 border-t border-paper-line px-3 py-2.5 text-sm dark:border-night-line">
                  <div className="flex justify-between"><dt className="text-ink-muted">Subtotal</dt><dd>{inr(o.subtotal)}</dd></div>
                  {!!o.discount && <div className="flex justify-between"><dt className="text-ink-muted">Discount {o.couponCode}</dt><dd>− {inr(o.discount)}</dd></div>}
                  <div className="flex justify-between font-semibold"><dt>Total</dt><dd>{inr(o.total)}</dd></div>
                  {!!o.refundedAmount && <div className="flex justify-between text-rose"><dt>Refunded</dt><dd>{inr(o.refundedAmount)}</dd></div>}
                </dl>
              </div>
            )}
          </section>

          {o && (
            <section>
              <h3 className="mb-2 text-sm font-semibold">Customer</h3>
              <Link to={`/admin/customers/${o.customer?._id}`} className="flex items-start gap-3 rounded-field border border-paper-line p-3 text-sm hover:border-cobalt-400 dark:border-night-line">
                <Avatar name={o.customer?.name} color={o.customer?.avatarColor} size={36} />
                <span className="min-w-0 flex-1"><b>{o.customer?.name}</b><span className="block text-ink-muted">{o.customer?.email}</span><span className="block text-ink-muted">{o.address?.phone} · {o.address?.city}, {o.address?.state}</span></span>
                <ArrowUpRight className="h-4 w-4 text-ink-muted" />
              </Link>
            </section>
          )}
        </div>
      )}
    </Drawer>
  );
}

export default function Payments() {
  const { can } = useAuth();
  const { retry } = useRetry();
  const [open, setOpen] = useState<string | null>(null);
  const columns: Column[] = [
    { key: 'orderNo', header: 'Order', sortable: true, render: (p) => <b>#{p.orderNo}</b> },
    { key: 'customerName', header: 'Customer', sortable: true },
    { key: 'amount', header: 'Amount', sortable: true, render: (p) => <b className="tabular-nums">{inr(p.amount)}</b> },
    { key: 'method', header: 'Method', render: (p) => <span className="capitalize">{p.method === 'upi' ? 'UPI' : p.method}</span> },
    { key: 'status', header: 'Status', sortable: true, render: (p) => <StatusBadge status={p.status} /> },
    { key: 'errorReason', header: 'Error reason', render: (p) => <span className="text-ink-muted">{REASON[p.errorReason] ?? '—'}</span> },
    { key: 'attempts', header: 'Tries', render: (p) => p.attempts?.length ?? 0, defaultHidden: true },
    { key: 'createdAt', header: 'Time', sortable: true, render: (p) => <span className="text-ink-muted">{dateTime(p.createdAt)}</span> },
  ];
  return (
    <>
      <PageHeader title="Payments" text="Click any payment to see its tries, the order and the customer. Retry failed ones here, or ask GoalPilot to retry many at once." />
      <DataTable path="/admin/payments" columns={columns} selectType="payment" exportName="payments" serverExport="payments" searchPlaceholder="Search by customer or order number"
        onRowClick={(p) => setOpen(p._id)} activeId={open ?? undefined}
        filters={[
          { key: 'status', label: 'Status', type: 'select', options: [{ value: 'failed', label: 'Failed' }, { value: 'success', label: 'Success' }, { value: 'pending', label: 'Pending' }] },
          { key: 'method', label: 'Method', type: 'select', options: [{ value: 'card', label: 'Card' }, { value: 'upi', label: 'UPI' }, { value: 'netbanking', label: 'Netbanking' }] },
          { key: 'errorReason', label: 'Error', type: 'select', options: Object.entries(REASON).map(([value, label]) => ({ value, label })) },
          { key: 'from', label: 'From', type: 'date' }, { key: 'to', label: 'To', type: 'date' },
          { key: 'minAmount', label: 'Min ₹', type: 'number' }, { key: 'maxAmount', label: 'Max ₹', type: 'number' },
        ]}
        actions={(p) => can('payment.retry') && p.status === 'failed' ? <Button size="sm" variant="outline" data-gp-id={`retry-${p._id}`} onClick={() => retry(p._id)}><RefreshCw className="h-3.5 w-3.5" /> Retry</Button> : null}
        bulkActions={(ids, clear) => can('payment.retry') ? <Button size="sm" onClick={async () => { for (const id of ids) await retry(id); clear(); }}>Retry selected</Button> : null}
      />
      <PaymentDrawer id={open} onClose={() => setOpen(null)} />
    </>
  );
}
