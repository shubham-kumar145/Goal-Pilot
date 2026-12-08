import { useState } from 'react';
import { Ban, CheckCircle2, Mail, MapPin, Package, Star } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, Badge, Button, Drawer, InfoList, Skeleton, StatusBadge, Tabs } from '@shared/ui';
import { date, dateTime, inr, num } from '@shared/format';
import { errMsg, imgSrc } from '@shared/api';
import { useGetQuery, useSendMutation } from '../api';
import { DataTable, type Column } from '../components/DataTable';
import { PageHeader } from '../components/Layout';
import { RevenueArea } from '../components/Charts';
import { useAuth } from '../lib/auth';

const columns: Column[] = [
  { key: 'name', header: 'Seller', render: (s) => <span className="flex items-center gap-3"><Avatar name={s.seller?.storeName ?? s.name} color={s.avatarColor} size={32} /><span><b>{s.seller?.storeName}</b><span className="block text-xs text-ink-muted">{s.name} · {s.email}</span></span></span>, csv: (s) => s.seller?.storeName },
  { key: 'gstin', header: 'GSTIN', render: (s) => <span className="font-mono text-xs">{s.seller?.gstin ?? '—'}</span>, csv: (s) => s.seller?.gstin },
  { key: 'products', header: 'Products' },
  { key: 'unitsSold', header: 'Units sold', render: (s) => num(s.unitsSold) },
  { key: 'stockValue', header: 'Stock value', render: (s) => inr(s.stockValue) },
  { key: 'blocked', header: 'Status', render: (s) => (s.blocked ? <Badge tone="red">Blocked</Badge> : <Badge tone="emerald">Active</Badge>) },
  { key: 'createdAt', header: 'Joined', render: (s) => date(s.createdAt) },
];

function SellerDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { can } = useAuth();
  const [tab, setTab] = useState<'overview' | 'products' | 'orders'>('overview');
  const [send, { isLoading }] = useSendMutation();
  const { currentData: d } = useGetQuery({ path: `/admin/sellers/${id}` }, { skip: !id });
  const s = d?.seller;
  const toggleBlock = async () => {
    if (!s.blocked && !confirm(`Block ${s.seller?.storeName}? Their products will be hidden from the store.`)) return;
    try { await send({ path: `/admin/sellers/${s._id}/block`, method: 'PATCH', body: { blocked: !s.blocked } }).unwrap(); toast.success(s.blocked ? 'Seller unblocked' : 'Seller blocked and products hidden'); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Drawer open={!!id} onClose={() => { setTab('overview'); onClose(); }} width="max-w-2xl"
      title={s ? <>{s.seller?.storeName ?? s.name} {s.blocked ? <Badge tone="red">Blocked</Badge> : <Badge tone="emerald">Active</Badge>}</> : 'Seller'}
      subtitle={s ? `Seller since ${date(s.createdAt)}` : undefined}
      footer={s && <>
        <a href={`mailto:${s.email}`}><Button variant="outline"><Mail className="h-4 w-4" /> Email seller</Button></a>
        {can('customer.block') && <Button variant={s.blocked ? 'success' : 'danger'} loading={isLoading} onClick={toggleBlock}>{s.blocked ? <><CheckCircle2 className="h-4 w-4" /> Unblock</> : <><Ban className="h-4 w-4" /> Block seller</>}</Button>}
      </>}>
      {!d ? <div className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-56" /></div> : (
        <div className="space-y-5">
          <div className="flex items-center gap-4">
            <Avatar name={s.seller?.storeName ?? s.name} color={s.avatarColor ?? '#0E9F6E'} size={56} />
            <div className="min-w-0 text-sm">
              <p className="font-semibold">{s.name}</p>
              <p className="text-ink-muted">{s.email}{s.phone ? ` · ${s.phone}` : ''}</p>
              {s.city && <p className="flex items-center gap-1 text-ink-muted"><MapPin className="h-3.5 w-3.5" /> {s.city}</p>}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[['Sales (30d)', inr(d.stats.revenue)], ['Seller earnings', inr(d.stats.earnings)], ['Units (30d)', num(d.stats.units)], ['To ship', d.stats.pendingToShip]].map(([k, v]) => (
              <div key={k as string} className="rounded-field border border-paper-line p-3 dark:border-night-line"><p className="text-xs text-ink-muted">{k}</p><p className="font-display text-lg font-bold tabular-nums">{v}</p></div>
            ))}
          </div>
          <Tabs value={tab} onChange={setTab} tabs={[{ value: 'overview', label: 'Overview' }, { value: 'products', label: `Products (${d.products.length})` }, { value: 'orders', label: `Orders (${d.orderCount})` }]} />
          {tab === 'overview' && (
            <>
              <div className="rounded-card border border-paper-line p-4 dark:border-night-line"><p className="mb-2 text-sm font-semibold">Daily sales, last 30 days</p><RevenueArea data={d.stats.salesByDay} color="#0E9F6E" height={180} /></div>
              <InfoList rows={[
                ['Store name', s.seller?.storeName],
                ['GSTIN', <span className="font-mono text-xs">{s.seller?.gstin ?? '—'}</span>],
                ['Bank account', s.seller?.bankLast4 ? `•••• ${s.seller.bankLast4}` : 'Not added'],
                ['Products live', `${d.products.filter((p: any) => p.active).length} of ${d.products.length}`],
                ['Average rating', <span className="inline-flex items-center gap-1">{d.stats.avgRating} <Star className="h-3.5 w-3.5 fill-tag text-tag-deep" /></span>],
                ['Low stock items', d.stats.lowStock.length || 'None'],
                ['Store fee', `${d.stats.commission * 100}% of each sale`],
              ]} />
            </>
          )}
          {tab === 'products' && (
            d.products.length === 0 ? <p className="text-sm text-ink-muted">No products listed yet.</p> : (
              <ul className="divide-y divide-paper-line rounded-field border border-paper-line dark:divide-night-line dark:border-night-line">
                {d.products.map((p: any) => (
                  <li key={p._id} className="flex items-center gap-3 p-2.5 text-sm">
                    <img src={imgSrc(p.images?.[0])} alt="" className="h-11 w-11 rounded-lg object-cover" />
                    <span className="min-w-0 flex-1"><span className="line-clamp-1 font-medium">{p.name}</span><span className="text-xs capitalize text-ink-muted">{p.category} · {p.rating}★ · {p.soldCount} sold</span></span>
                    <span className="text-right"><b className="tabular-nums">{inr(p.price)}</b><span className="block"><Badge tone={p.stock === 0 ? 'red' : p.stock <= 10 ? 'amber' : 'green'}>{p.stock} in stock</Badge></span></span>
                    {!p.active && <Badge>Hidden</Badge>}
                  </li>
                ))}
              </ul>
            )
          )}
          {tab === 'orders' && (
            d.recentOrders.length === 0 ? <p className="text-sm text-ink-muted">No orders yet.</p> : (
              <ul className="divide-y divide-paper-line rounded-field border border-paper-line dark:divide-night-line dark:border-night-line">
                {d.recentOrders.map((o: any) => (
                  <li key={o._id} className="flex items-center justify-between gap-3 p-2.5 text-sm">
                    <span className="min-w-0"><b>#{o.orderNo}</b> <span className="text-ink-muted">· {o.customerName} · {dateTime(o.createdAt)}</span><span className="line-clamp-1 block text-xs text-ink-muted"><Package className="mr-1 inline h-3 w-3" />{o.items.map((i: any) => `${i.qty}× ${i.name}`).join(', ')}</span></span>
                    <span className="flex shrink-0 items-center gap-2"><b className="tabular-nums">{inr(o.amount)}</b><StatusBadge status={o.status} /></span>
                  </li>
                ))}
              </ul>
            )
          )}
        </div>
      )}
    </Drawer>
  );
}

export default function Sellers() {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <PageHeader title="Sellers" text="Marketplace sellers and how their products are doing. Click a seller to see their shop, products and orders." />
      <DataTable path="/admin/sellers" columns={columns} exportName="sellers" onRowClick={(s) => setOpen(s._id)} activeId={open ?? undefined} />
      <SellerDrawer id={open} onClose={() => setOpen(null)} />
    </>
  );
}
