import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Check, Clock, MapPin, Package, Phone, Printer, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Drawer, Field, Input, InfoList, Modal, Select, Skeleton, StatusBadge } from '@shared/ui';
import { cn } from '@shared/cn';
import { dateTime, inr } from '@shared/format';
import { errMsg, imgSrc } from '@shared/api';
import { useGetQuery, useSendMutation } from '../../api';
import { DataTable, type Column } from '../../components/DataTable';
import { PageHeader } from '../../components/Layout';

const FLOW = ['placed', 'packed', 'shipped', 'delivered'];
const COURIERS = ['Delhivery', 'Blue Dart', 'Ekart', 'DTDC', 'India Post', 'Xpressbees', 'Shadowfax'];
const TABS: [string, string][] = [['', 'All'], ['placed', 'To pack'], ['packed', 'To ship'], ['shipped', 'Shipped'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled']];

function useMark() {
  const [send, { isLoading }] = useSendMutation();
  const mark = async (orderNo: number, status: 'packed' | 'shipped', extra?: { courier?: string; tracking?: string }) => {
    try { await send({ path: `/seller/orders/${orderNo}/status`, method: 'PATCH', body: { status, ...extra } }).unwrap(); toast.success(`Order #${orderNo} marked ${status}`); return true; }
    catch (e) { toast.error(errMsg(e)); return false; }
  };
  return { mark, busy: isLoading, send };
}

/** "Mark shipped" asks for the courier and tracking number, so the customer sees them in the order history. */
function ShipModal({ orderNo, onClose }: { orderNo: number | null; onClose: () => void }) {
  const { mark, busy } = useMark();
  const [courier, setCourier] = useState('Delhivery');
  const [tracking, setTracking] = useState('');
  return (
    <Modal open={orderNo !== null} onClose={onClose} title={`Ship order #${orderNo}`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="seller" loading={busy} onClick={async () => { if (await mark(orderNo!, 'shipped', { courier, tracking: tracking.trim() || undefined })) { setTracking(''); onClose(); } }}><Truck className="h-4 w-4" /> Mark shipped</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Courier"><Select className="w-full" value={courier} onChange={(e) => setCourier(e.target.value)}>{COURIERS.map((c) => <option key={c}>{c}</option>)}</Select></Field>
        <Field label="Tracking number" hint="Optional, shown to the customer"><Input value={tracking} onChange={(e) => setTracking(e.target.value.toUpperCase())} placeholder="e.g. DL1234567890" /></Field>
      </div>
    </Modal>
  );
}

function OrderDrawer({ orderNo, onClose, onShip }: { orderNo: number | null; onClose: () => void; onShip: (n: number) => void }) {
  const { mark, busy } = useMark();
  const { currentData: o } = useGetQuery({ path: `/seller/orders/${orderNo}` }, { skip: orderNo === null });
  const step = o ? FLOW.indexOf(o.status) : -1;
  const ageH = o ? (Date.now() - new Date(o.createdAt).getTime()) / 3600000 : 0;
  const late = o && ['placed', 'packed'].includes(o.status) && ageH > 48;
  return (
    <Drawer open={orderNo !== null} onClose={onClose} width="max-w-xl"
      title={o ? <>Order #{o.orderNo} <StatusBadge status={o.status} /></> : `Order #${orderNo}`}
      subtitle={o ? `Placed ${dateTime(o.createdAt)}` : undefined}
      footer={o && <>
        <Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print</Button>
        {o.status === 'placed' && <Button variant="seller" loading={busy} onClick={() => mark(o.orderNo, 'packed')}><Package className="h-4 w-4" /> Mark packed</Button>}
        {o.status === 'packed' && <Button variant="seller" onClick={() => onShip(o.orderNo)}><Truck className="h-4 w-4" /> Mark shipped</Button>}
      </>}>
      {!o ? <div className="space-y-3"><Skeleton className="h-16" /><Skeleton className="h-40" /><Skeleton className="h-32" /></div> : (
        <div className="space-y-6">
          {late && <p className="flex items-center gap-2 rounded-field bg-amber-soft p-3 text-sm dark:bg-amber/10"><AlertTriangle className="h-4 w-4 text-amber" /> This order is {Math.round(ageH / 24)} days old. Please ship it today; late orders lower your seller rating.</p>}
          {o.status !== 'cancelled' && (
            <ol className="grid grid-cols-4 gap-1">
              {FLOW.map((s, i) => (
                <li key={s} className="text-center">
                  <span className={cn('mx-auto grid h-8 w-8 place-items-center rounded-full text-xs font-bold', i <= step ? 'bg-emerald-500 text-white' : 'bg-ink/10 text-ink-muted dark:bg-white/10')}>{i <= step ? <Check className="h-4 w-4" /> : i + 1}</span>
                  <p className={cn('mt-1.5 text-xs capitalize', i <= step ? 'font-semibold' : 'text-ink-muted')}>{s}</p>
                </li>
              ))}
            </ol>
          )}

          <section>
            <h3 className="mb-2 text-sm font-semibold">Your items in this order</h3>
            <ul className="divide-y divide-paper-line rounded-field border border-paper-line dark:divide-night-line dark:border-night-line">
              {o.items.map((it: any) => (
                <li key={it.productId} className="flex items-center gap-3 p-2.5 text-sm">
                  <img src={imgSrc(it.image)} alt="" className="h-12 w-12 rounded-lg object-cover" />
                  <span className="min-w-0 flex-1"><span className="line-clamp-1 font-medium">{it.name}</span><span className="text-xs text-ink-muted">{it.brand} · {it.qty} × {inr(it.price)}{typeof it.stockLeft === 'number' ? ` · ${it.stockLeft} left in stock` : ''}</span></span>
                  <b className="tabular-nums">{inr(it.qty * it.price)}</b>
                </li>
              ))}
            </ul>
            {o.otherSellersItems > 0 && <p className="mt-1.5 text-xs text-ink-muted">This order also has {o.otherSellersItems} item(s) from other sellers; they ship them.</p>}
            <dl className="mt-3 space-y-1 text-sm">
              <div className="flex justify-between"><dt className="text-ink-muted">Your sale</dt><dd className="tabular-nums">{inr(o.amount)}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-muted">Store fee (10%)</dt><dd className="tabular-nums">− {inr(o.fee)}</dd></div>
              <div className="flex justify-between border-t border-paper-line pt-1 font-semibold dark:border-night-line"><dt>You earn</dt><dd className="tabular-nums text-emerald-600">{inr(o.earning)}</dd></div>
            </dl>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold">Ship to</h3>
            <div className="rounded-field border border-paper-line p-3 text-sm dark:border-night-line">
              <p className="font-semibold">{o.address?.name ?? o.customerName}</p>
              <p className="flex gap-1.5 text-ink-muted"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />{o.address?.line1}, {o.address?.city}, {o.address?.state} {o.address?.pincode}</p>
              {o.address?.phone && <p className="flex items-center gap-1.5 text-ink-muted"><Phone className="h-3.5 w-3.5" />{o.address.phone}</p>}
            </div>
          </section>

          <InfoList rows={[['Payment', <StatusBadge status={o.paymentStatus} />], ['Customer', o.customerName], ['Ship by', o.status === 'placed' || o.status === 'packed' ? dateTime(new Date(new Date(o.createdAt).getTime() + 48 * 3600000)) : undefined]]} />

          <section>
            <h3 className="mb-2 text-sm font-semibold">History</h3>
            <ol className="relative ml-2 space-y-3 border-l border-paper-line pl-5 dark:border-night-line">
              {[...(o.statusHistory ?? [])].reverse().map((h: any, i: number) => (
                <li key={i} className="relative text-sm">
                  <span className="absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-4 ring-white dark:ring-night-card" />
                  <b className="capitalize">{h.status.replace('_', ' ')}</b>{h.note && <span className="text-ink-muted"> · {h.note}</span>}
                  <p className="flex items-center gap-1 text-xs text-ink-muted"><Clock className="h-3 w-3" /> {dateTime(h.at)} · {h.by}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </Drawer>
  );
}

export default function SellerOrders() {
  const [sp, setSp] = useSearchParams();
  const { mark, send } = useMark();
  const [open, setOpen] = useState<number | null>(null);
  const [ship, setShip] = useState<number | null>(null);
  const { data: sum } = useGetQuery({ path: '/seller/orders-summary' });
  const status = sp.get('status') ?? '';
  const setTab = (v: string) => { const n = new URLSearchParams(sp); if (v) n.set('status', v); else n.delete('status'); n.delete('page'); setSp(n, { replace: true }); };
  const bulk = async (ids: string[], st: 'packed' | 'shipped', clear: () => void) => {
    try {
      const r = await send({ path: '/seller/orders/bulk-status', body: { ids, status: st } }).unwrap();
      if (r.done.length) toast.success(`${r.done.length} orders marked ${st}`);
      if (r.failed.length) toast.error(`${r.failed.length} skipped: ${r.failed[0].error}`);
      clear();
    } catch (e) { toast.error(errMsg(e)); }
  };
  const columns: Column[] = [
    { key: 'orderNo', header: 'Order', render: (o) => <span className="flex items-center gap-2"><b>#{o.orderNo}</b>{o.late && <Badge tone="amber"><Clock className="h-3 w-3" /> Late</Badge>}</span> },
    { key: 'items', wrap: true, header: 'Your items', render: (o) => <span className="line-clamp-1 max-w-[260px]">{o.items.map((i: any) => `${i.qty}× ${i.name}`).join(', ')}</span>, csv: (o) => o.items.map((i: any) => `${i.qty}x ${i.name}`).join('; ') },
    { key: 'amount', header: 'Amount', render: (o) => <b className="tabular-nums">{inr(o.amount)}</b> },
    { key: 'customerName', header: 'Customer', render: (o) => <span>{o.customerName}<span className="block text-xs text-ink-muted">{o.city}</span></span> },
    { key: 'status', header: 'Status', render: (o) => <StatusBadge status={o.status} /> },
    { key: 'createdAt', header: 'Placed', render: (o) => <span className="text-ink-muted">{dateTime(o.createdAt)}</span> },
  ];
  return (
    <>
      <PageHeader title="My orders" text="Orders that include your products. Click an order for the address and details. Ship within 48 hours." />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <button onClick={() => setTab('placed')} className="rounded-card border border-paper-line bg-white p-4 text-left transition hover:border-emerald-500 dark:border-night-line dark:bg-night-card"><p className="flex items-center gap-2 text-sm text-ink-muted"><Package className="h-4 w-4" /> To pack</p><p className="mt-1 font-display text-2xl font-bold">{sum?.counts.placed ?? '–'}</p></button>
        <button onClick={() => setTab('packed')} className="rounded-card border border-paper-line bg-white p-4 text-left transition hover:border-emerald-500 dark:border-night-line dark:bg-night-card"><p className="flex items-center gap-2 text-sm text-ink-muted"><Truck className="h-4 w-4" /> To ship</p><p className="mt-1 font-display text-2xl font-bold">{sum?.counts.packed ?? '–'}</p></button>
        <div className={cn('rounded-card border p-4', sum?.late ? 'border-amber/40 bg-amber-soft dark:bg-amber/10' : 'border-paper-line bg-white dark:border-night-line dark:bg-night-card')}><p className="flex items-center gap-2 text-sm text-ink-muted"><AlertTriangle className="h-4 w-4" /> Running late (&gt; 48h)</p><p className="mt-1 font-display text-2xl font-bold">{sum?.late ?? '–'}</p></div>
      </div>
      <div className="scroll-thin mb-3 flex gap-1 overflow-x-auto" role="tablist">
        {TABS.map(([v, l]) => (
          <button key={v} role="tab" aria-selected={status === v} onClick={() => setTab(v)}
            className={cn('flex shrink-0 items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-medium transition', status === v ? 'bg-emerald-500 text-white' : 'text-ink-soft hover:bg-ink/5 dark:text-white/70 dark:hover:bg-white/5')}>
            {l}<span className={cn('rounded-full px-1.5 text-xs', status === v ? 'bg-white/20' : 'bg-ink/5 dark:bg-white/10')}>{v ? sum?.counts[v] ?? 0 : sum?.all ?? 0}</span>
          </button>
        ))}
      </div>
      <DataTable path="/seller/orders" columns={columns} exportName="my-orders" selectType="order" searchPlaceholder="Search order number, customer or product"
        onRowClick={(o) => setOpen(o.orderNo)} activeId={undefined}
        filters={[{ key: 'from', label: 'From', type: 'date' }, { key: 'to', label: 'To', type: 'date' }]}
        actions={(o) => o.status === 'placed' ? <Button size="sm" variant="seller" onClick={() => mark(o.orderNo, 'packed')}><Package className="h-3.5 w-3.5" /> Pack</Button> : o.status === 'packed' ? <Button size="sm" variant="seller" onClick={() => setShip(o.orderNo)}><Truck className="h-3.5 w-3.5" /> Ship</Button> : null}
        bulkActions={(ids, clear) => <>
          <Button size="sm" variant="seller" onClick={() => bulk(ids, 'packed', clear)}><Package className="h-3.5 w-3.5" /> Mark packed</Button>
          <Button size="sm" variant="outline" onClick={() => bulk(ids, 'shipped', clear)}><Truck className="h-3.5 w-3.5" /> Mark shipped</Button>
        </>}
        emptyText="No orders here yet." />
      <OrderDrawer orderNo={open} onClose={() => setOpen(null)} onShip={(n) => setShip(n)} />
      <ShipModal orderNo={ship} onClose={() => setShip(null)} />
    </>
  );
}
