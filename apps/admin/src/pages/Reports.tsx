import { useSearchParams } from 'react-router-dom';
import { FileDown, Sheet } from 'lucide-react';
import { Badge, Button, Card, Select, Skeleton, Tabs } from '@shared/ui';
import { inr, num, pct } from '@shared/format';
import { apiUrl } from '@shared/api';
import { useGetQuery } from '../api';
import { PageHeader, Stat } from '../components/Layout';
import { Bars, Donut, Lines, RevenueArea } from '../components/Charts';

type Tab = 'sales' | 'payments' | 'stock' | 'forecast';

export default function Reports() {
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get('tab') as Tab) || 'sales';
  const days = sp.get('days') ?? '30';
  const groupBy = sp.get('groupBy') ?? 'day';
  const brands = sp.get('brands') ?? '';
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }); };
  const path = tab === 'forecast' ? '/admin/reports/forecast' : `/admin/reports/${tab}`;
  // currentData (not data): when the tab changes, data still holds the OLD tab's result for a moment,
  // and drawing the payments tab with sales numbers crashed the page (blank screen until refresh).
  const { currentData: data, isFetching, isError } = useGetQuery({ path, params: tab === 'sales' ? { days, groupBy, brands } : tab === 'payments' ? { days } : tab === 'forecast' ? { days: 7 } : {} });
  const exp = (type: string) => apiUrl(`/admin/reports/export?app=admin&report=${tab === 'payments' ? 'payments' : tab}&type=${type}&days=${days}&groupBy=${groupBy}${brands ? `&brands=${brands}` : ''}`);
  return (
    <>
      <PageHeader title="Reports" text="Sales, payments and stock. Export any report as CSV or PDF."
        actions={<><a href={exp('csv')}><Button variant="outline"><Sheet className="h-4 w-4" /> CSV</Button></a><a href={exp('pdf')}><Button variant="outline"><FileDown className="h-4 w-4" /> PDF</Button></a></>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs value={tab} onChange={(v) => set('tab', v)} tabs={[{ value: 'sales', label: 'Sales' }, { value: 'payments', label: 'Payments' }, { value: 'stock', label: 'Stock' }, { value: 'forecast', label: 'Stock forecast' }]} />
        {(tab === 'sales' || tab === 'payments') && (
          <Select aria-label="Period" value={days} onChange={(e) => set('days', e.target.value)}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="60">Last 60 days</option></Select>
        )}
        {tab === 'sales' && <Select aria-label="Group by" value={groupBy} onChange={(e) => set('groupBy', e.target.value)}><option value="day">By day</option><option value="category">By category</option><option value="brand">By brand</option><option value="product">By product</option></Select>}
        {brands && <Badge tone="blue">Brands: {brands} <button aria-label="Clear brands" onClick={() => set('brands', '')}>×</button></Badge>}
      </div>
      {isError ? <Card className="p-8 text-center text-sm text-ink-muted">Could not load this report. Check that the API is running, then try again.</Card> : !data ? <Skeleton className="h-80" /> : (
        <div className={isFetching ? 'opacity-60' : ''}>
          {tab === 'sales' && data.rows && (
            <>
              <div className="mb-4 grid gap-4 sm:grid-cols-3">
                <Stat label="Revenue" value={inr(data.totalRevenue)} sub={`${data.from} to ${data.to}`} />
                <Stat label="Units sold" value={num(data.totalUnits)} />
                <Stat label="Groups" value={data.rows.length} sub={`grouped by ${data.groupBy}`} />
              </div>
              <Card className="p-5">{groupBy === 'day' ? <RevenueArea data={data.rows} height={320} /> : <Bars data={data.rows.slice(0, 20)} horizontal={groupBy === 'product'} height={groupBy === 'product' ? 520 : 320} />}</Card>
              <Card className="mt-4 overflow-x-auto"><table className="w-full text-sm"><thead className="bg-paper/70 text-xs text-ink-muted dark:bg-night/50"><tr><th className="px-4 py-2 text-left">{data.groupBy}</th><th className="px-4 py-2 text-right">Revenue</th><th className="px-4 py-2 text-right">Units</th><th className="px-4 py-2 text-right">Orders</th></tr></thead>
                <tbody className="divide-y divide-paper-line dark:divide-night-line">{data.rows.map((r: any) => <tr key={r.key}><td className="px-4 py-2 capitalize">{r.key}</td><td className="px-4 py-2 text-right tabular-nums">{inr(r.revenue)}</td><td className="px-4 py-2 text-right">{r.units}</td><td className="px-4 py-2 text-right">{r.orders}</td></tr>)}</tbody></table></Card>
            </>
          )}
          {tab === 'payments' && data.byReason && (
            <>
              <div className="mb-4 grid gap-4 sm:grid-cols-3"><Stat label="Payments" value={num(data.total)} /><Stat label="Failed" value={num(data.failed)} tone="down" /><Stat label="Failure rate" value={pct(data.failRate)} /></div>
              <div className="grid gap-4 lg:grid-cols-3">
                <Card className="p-5 lg:col-span-2"><Lines data={data.rows} ys={['success', 'failed']} height={300} /></Card>
                <Card className="p-5"><h2 className="font-semibold">Failure reasons</h2><Donut data={Object.entries(data.byReason).map(([name, value]) => ({ name: name.replace('_', ' '), value: value as number }))} /></Card>
              </div>
            </>
          )}
          {tab === 'stock' && data.rows && (
            <Card className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-paper/70 text-xs text-ink-muted dark:bg-night/50"><tr><th className="px-4 py-2 text-left">Product</th><th className="px-4 py-2 text-left">Brand</th><th className="px-4 py-2 text-right">Stock</th><th className="px-4 py-2 text-right">Sold</th><th className="px-4 py-2 text-right">Stock value</th></tr></thead>
              <tbody className="divide-y divide-paper-line dark:divide-night-line">{data.rows.map((r: any) => <tr key={r._id} data-gp-id={`row-${r._id}`}><td className="px-4 py-2">{r.name}</td><td className="px-4 py-2">{r.brand}</td><td className="px-4 py-2 text-right"><Badge tone={r.stock === 0 ? 'red' : r.stock <= 10 ? 'amber' : 'green'}>{r.stock}</Badge></td><td className="px-4 py-2 text-right">{r.soldCount}</td><td className="px-4 py-2 text-right tabular-nums">{inr(r.stock * r.price)}</td></tr>)}</tbody></table></Card>
          )}
          {tab === 'forecast' && data.atRisk && (
            <>
              <p className="mb-3 text-sm text-ink-muted">Days left = stock ÷ average units sold per day (last 30 days). {data.atRisk.length} products run out within {data.horizonDays} days.</p>
              <Card className="mb-4 p-5"><Bars data={data.atRisk.slice(0, 15).map((r: any) => ({ key: r.name, daysLeft: r.daysLeft }))} ys={['daysLeft']} horizontal moneyAxis={false} height={Math.max(200, data.atRisk.length * 30)} /></Card>
              <Card className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-paper/70 text-xs text-ink-muted dark:bg-night/50"><tr><th className="px-4 py-2 text-left">Product</th><th className="px-4 py-2 text-right">Stock</th><th className="px-4 py-2 text-right">Sold / day</th><th className="px-4 py-2 text-right">Days left</th></tr></thead>
                <tbody className="divide-y divide-paper-line dark:divide-night-line">{data.rows.slice(0, 40).map((r: any) => <tr key={r.id} data-gp-id={`row-${r.id}`}><td className="px-4 py-2">{r.name}</td><td className="px-4 py-2 text-right">{r.stock}</td><td className="px-4 py-2 text-right">{r.perDay}</td><td className="px-4 py-2 text-right">{r.daysLeft === null ? '—' : <Badge tone={r.runsOut ? 'red' : r.daysLeft < 21 ? 'amber' : 'green'}>{r.daysLeft}</Badge>}</td></tr>)}</tbody></table></Card>
            </>
          )}
        </div>
      )}
    </>
  );
}
