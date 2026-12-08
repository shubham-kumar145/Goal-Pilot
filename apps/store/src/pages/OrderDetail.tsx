import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Ban, Check, Download, ReceiptIndianRupee, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, Modal, Skeleton, StatusBadge, Textarea } from '@shared/ui';
import { cn } from '@shared/cn';
import { dateTime, inr } from '@shared/format';
import { apiUrl, errMsg } from '@shared/api';
import { ImageUploader } from '@shared/ImageUploader';
import { useGetQuery, useSendMutation } from '../api';

const ISSUES: [string, string][] = [['damaged', 'Arrived damaged'], ['defective', 'Not working'], ['wrong_item', 'Wrong item'], ['missing_parts', 'Missing parts'], ['not_as_described', 'Not as described'], ['late_delivery', 'Came too late'], ['changed_mind', 'Changed my mind'], ['other', 'Something else']];
const FLOW = [['placed', 'Placed'], ['packed', 'Packed'], ['shipped', 'Shipped'], ['delivered', 'Delivered']];

export default function OrderDetail() {
  const { id } = useParams();
  const { data: o } = useGetQuery({ path: `/me/orders/${id}` });
  const [send, { isLoading }] = useSendMutation();
  const [refund, setRefund] = useState(false);
  const [reason, setReason] = useState('');
  const [issue, setIssue] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [photos, setPhotos] = useState<string[]>([]);
  const navigate = useNavigate();
  if (!o) return <div className="mx-auto max-w-4xl px-4 py-8"><Skeleton className="h-96" /></div>;
  const idx = FLOW.findIndex(([s]) => s === o.status);
  const at = (s: string) => o.statusHistory?.find((h: any) => h.status === s)?.at;
  const openRefund = o.refunds?.find((r: any) => r.status === 'requested');
  const act = async (path: string, body: unknown, ok: string) => { try { await send({ path, body }).unwrap(); toast.success(ok); return true; } catch (e) { toast.error(errMsg(e)); return false; } };
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <Link to="/orders" className="text-sm font-semibold text-cobalt-600">All orders</Link>
      <div className="mb-6 mt-2 flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-3xl font-bold">Order #{o.orderNo}</h1><p className="text-sm text-ink-muted">Placed {dateTime(o.createdAt)}</p></div>
        <div className="flex flex-wrap gap-2">
          {o.paymentStatus === 'success' && <a href={apiUrl(`/me/orders/${o._id}/invoice`)}><Button variant="outline"><Download className="h-4 w-4" /> Invoice (PDF)</Button></a>}
          {['pending_payment', 'placed', 'packed'].includes(o.status) && <Button variant="outline" onClick={() => confirm('Cancel this order?') && act(`/me/orders/${o._id}/cancel`, {}, 'Order cancelled')}><Ban className="h-4 w-4" /> Cancel order</Button>}
          {o.status === 'delivered' && o.paymentStatus === 'success' && !openRefund && o.refundedAmount < o.total && <Button variant="outline" onClick={() => setRefund(true)}><ReceiptIndianRupee className="h-4 w-4" /> Request refund</Button>}
        </div>
      </div>

      {o.paymentStatus === 'failed' && o.status === 'pending_payment' && (
        <Card className="mb-4 flex flex-wrap items-center gap-3 border-rose/40 bg-rose-soft p-4 dark:bg-rose/10">
          <p className="flex-1 text-sm"><b>Payment failed.</b> No money was taken. Try again now, or wait: our team retries failed payments for you.</p>
          <Button onClick={() => navigate(`/pay/${o.paymentId}?order=${o._id}&no=${o.orderNo}&total=${o.total}&method=${o.payment?.method}`)}><RefreshCw className="h-4 w-4" /> Pay again</Button>
        </Card>
      )}

      {o.status === 'cancelled' ? <Card className="mb-4 p-4"><Badge tone="red">Cancelled</Badge> <span className="text-sm text-ink-muted">Items went back to stock. Prepaid amount is refunded automatically.</span></Card> : (
        <Card className="mb-4 p-5">
          <ol className="grid grid-cols-4">
            {FLOW.map(([s, l], i) => (
              <li key={s} className="relative text-center">
                {i > 0 && <span className={cn('absolute right-1/2 top-3.5 h-1 w-full', i <= idx ? 'bg-mint' : 'bg-ink/10 dark:bg-white/10')} />}
                <span className={cn('relative z-10 mx-auto grid h-8 w-8 place-items-center rounded-full', i <= idx ? 'bg-mint text-white' : 'bg-ink/10 text-ink-muted dark:bg-white/10')}>{i <= idx ? <Check className="h-4 w-4" /> : i + 1}</span>
                <p className={cn('mt-2 text-sm', i <= idx ? 'font-semibold' : 'text-ink-muted')}>{l}</p>
                {at(s) && <p className="text-[11px] text-ink-muted">{dateTime(at(s))}</p>}
              </li>
            ))}
          </ol>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-[1fr,300px]">
        <Card className="p-5">
          <ul className="divide-y divide-paper-line dark:divide-night-line">{o.items.map((i: any) => <li key={i.productId} className="flex justify-between gap-3 py-3 text-sm"><span>{i.name}<span className="block text-xs text-ink-muted">Qty {i.qty} × {inr(i.price)}</span></span><b>{inr(i.qty * i.price)}</b></li>)}</ul>
          <dl className="mt-3 space-y-1 border-t border-paper-line pt-3 text-sm dark:border-night-line">
            <div className="flex justify-between"><dt className="text-ink-muted">Items</dt><dd>{inr(o.subtotal)}</dd></div>
            {!!o.discount && <div className="flex justify-between text-mint"><dt>Discount {o.couponCode}</dt><dd>− {inr(o.discount)}</dd></div>}
            <div className="flex justify-between font-bold"><dt>Total</dt><dd>{inr(o.total)}</dd></div>
            {!!o.refundedAmount && <div className="flex justify-between text-mint"><dt>Refunded</dt><dd>{inr(o.refundedAmount)}</dd></div>}
          </dl>
        </Card>
        <div className="space-y-4">
          <Card className="p-5 text-sm"><p className="mb-1 font-semibold">Delivering to</p><p className="text-ink-muted">{o.address?.name}<br />{o.address?.line1}<br />{o.address?.city}, {o.address?.state} {o.address?.pincode}<br />{o.address?.phone}</p></Card>
          <Card className="p-5 text-sm"><p className="mb-1 flex items-center justify-between font-semibold">Payment <StatusBadge status={o.payment?.status} /></p><p className="capitalize text-ink-muted">{o.payment?.method === 'upi' ? 'UPI' : o.payment?.method} · {inr(o.payment?.amount)}</p></Card>
          {!!o.refunds?.length && <Card className="p-5 text-sm"><p className="mb-1 font-semibold">Refunds</p>{o.refunds.map((r: any) => <div key={r._id} className="mt-1.5"><p className="flex justify-between gap-2 text-ink-muted"><span>{inr(r.amount)} · {r.reason}</span><StatusBadge status={r.status} /></p>{r.decisionNote && <p className="mt-1 rounded-lg bg-paper p-2 text-xs dark:bg-night">Store: {r.decisionNote}</p>}</div>)}</Card>}
        </div>
      </div>
      <Modal open={refund} onClose={() => setRefund(false)} title="Request a refund" wide
        footer={<><Button variant="ghost" onClick={() => setRefund(false)}>Cancel</Button><Button loading={isLoading} disabled={!issue || (o.items.length > 1 && !picked.length) || (issue === 'other' && reason.trim().length < 3)} onClick={async () => {
          const body = { productIds: o.items.length > 1 ? picked : o.items.map((i: any) => String(i.productId)), issue, details: reason.trim() || undefined, photos };
          if (await act(`/me/orders/${o._id}/refund-request`, body, 'Refund requested. We will reply within 2 days.')) { setRefund(false); setIssue(''); setReason(''); setPhotos([]); setPicked([]); }
        }}>Send request</Button></>}>
        <div className="space-y-5">
          {o.items.length > 1 && (
            <div>
              <p className="mb-2 text-sm font-semibold">1. Which product has the problem?</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {o.items.map((it: any) => {
                  const id = String(it.productId); const on = picked.includes(id);
                  return (
                    <label key={id} className={cn('flex cursor-pointer items-center gap-3 rounded-field border-2 p-2.5 text-sm', on ? 'border-cobalt-500 bg-cobalt-50/50 dark:bg-cobalt-500/10' : 'border-paper-line dark:border-night-line')}>
                      <input type="checkbox" checked={on} onChange={() => setPicked((p) => (on ? p.filter((x) => x !== id) : [...p, id]))} />
                      <span className="min-w-0 flex-1"><span className="line-clamp-1 font-medium">{it.name}</span><span className="text-xs text-ink-muted">{it.qty} × {inr(it.price)}</span></span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
          <div>
            <p className="mb-2 text-sm font-semibold">{o.items.length > 1 ? '2.' : '1.'} What went wrong?</p>
            <div className="flex flex-wrap gap-2">
              {ISSUES.map(([v, l]) => <button key={v} type="button" onClick={() => setIssue(v)} aria-pressed={issue === v} className={cn('rounded-full border px-3 py-1.5 text-sm', issue === v ? 'border-cobalt-500 bg-cobalt-500 text-white' : 'border-paper-line hover:border-ink/30 dark:border-night-line')}>{l}</button>)}
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold">Tell us more <span className="font-normal text-ink-muted">{issue === 'other' ? '(needed)' : '(optional)'}</span></p>
            <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} placeholder="e.g. The left earbud does not charge in the case" />
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold">Add photos <span className="font-normal text-ink-muted">(optional, up to 4, helps us decide faster)</span></p>
            <ImageUploader app="store" folder="refunds" value={photos} onChange={setPhotos} max={4} allowUrl={false} compact />
          </div>
          <p className="text-xs text-ink-muted">Refunds go back to your original payment method in 5–7 days after approval.</p>
        </div>
      </Modal>
    </div>
  );
}
