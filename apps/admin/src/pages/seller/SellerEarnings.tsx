import { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, CalendarClock, Download, IndianRupee, Landmark, Percent, ReceiptIndianRupee, ShoppingBag, Wallet } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Badge, Button, Card, Empty, Skeleton, Tabs } from '@shared/ui';
import { cn } from '@shared/cn';
import { date, inr, num, pct } from '@shared/format';
import { imgSrc } from '@shared/api';
import { useGetQuery } from '../../api';
import { PageHeader } from '../../components/Layout';
import { Donut } from '../../components/Charts';

const money = (v: number) => (v >= 100000 ? `₹${(v / 100000).toFixed(1)}L` : v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`);

function Kpi({ label, value, sub, icon: Icon, tone }: { label: string; value: string; sub?: React.ReactNode; icon: any; tone?: 'green' | 'red' | 'gray' }) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between text-sm text-ink-muted">{label}
        <span className={cn('grid h-8 w-8 place-items-center rounded-full', tone === 'green' ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15' : tone === 'red' ? 'bg-rose-soft text-rose dark:bg-rose/15' : 'bg-ink/5 text-ink-soft dark:bg-white/10')}><Icon className="h-4 w-4" /></span>
      </div>
      <p className="mt-2 font-display text-2xl font-bold tabular-nums">{value}</p>
      {sub && <div className="mt-1 text-xs text-ink-muted">{sub}</div>}
    </Card>
  );
}

export default function SellerEarnings() {
  const [days, setDays] = useState('30');
  const { currentData: d, isFetching } = useGetQuery({ path: '/seller/earnings', params: { days } });

  const statement = () => {
    if (!d) return;
    const rows = [['Week', 'From', 'To', 'Orders', 'Sales', 'Store fee', 'Payout', 'Status'], ...d.weeks.map((w: any) => [w.week, w.from, w.to, w.orders, w.sales, w.fee, w.payout, w.status])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' }));
    a.download = `earnings-${days}d.csv`;
    a.click();
  };

  return (
    <>
      <PageHeader title="Earnings" text={`The store keeps ${d ? d.commission * 100 : 10}% of each sale. The rest is paid to your bank every Monday for the week before.`}
        actions={<><Tabs value={days} onChange={setDays} tabs={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} /><Button variant="outline" onClick={statement} disabled={!d}><Download className="h-4 w-4" /> Statement</Button></>} />
      {!d ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div> : (
        <div className={cn('space-y-4', isFetching && 'opacity-60')}>
          {/* Payout banner */}
          <div className="flex flex-wrap items-center gap-5 rounded-card bg-gradient-to-br from-emerald-600 to-emerald-700 p-5 text-white">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-white/15"><Wallet className="h-6 w-6" /></span>
            <div className="flex-1">
              <p className="text-sm text-white/80">Your earnings, last {d.days} days (after fee and refunds)</p>
              <p className="font-display text-3xl font-bold tabular-nums">{inr(d.net)}</p>
              {d.growth !== null && (
                <p className="mt-0.5 inline-flex items-center gap-1 text-sm text-white/90">{d.growth >= 0 ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}{pct(Math.abs(d.growth))} {d.growth >= 0 ? 'more' : 'less'} sales than the {d.days} days before</p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-6 text-sm">
              <div><p className="text-white/70">Paid out</p><p className="font-display text-xl font-bold tabular-nums">{inr(d.paidOut)}</p></div>
              <div><p className="text-white/70">Next payout · {date(d.nextPayoutDate)}</p><p className="font-display text-xl font-bold tabular-nums">{inr(d.pending)}</p></div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label="Sales" value={inr(d.revenue)} icon={IndianRupee} sub={`${num(d.orders)} orders · ${num(d.units)} units`} />
            <Kpi label="Store fee" value={`− ${inr(d.fee)}`} icon={Percent} sub={`${d.commission * 100}% of sales`} />
            <Kpi label="Refunds" value={`− ${inr(Math.round(d.refunded * (1 - d.commission)))}`} icon={ReceiptIndianRupee} tone={d.refunded ? 'red' : 'gray'} sub={d.refunded ? `${inr(d.refunded)} refunded to buyers` : 'No refunds, great!'} />
            <Kpi label="Average order" value={inr(d.avgOrderValue)} icon={ShoppingBag} tone="green" sub={d.cancelled ? `${d.cancelled} cancelled` : 'No cancellations'} />
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Card className="p-5 xl:col-span-2">
              <h2 className="mb-3 font-semibold">Sales and your earnings per day</h2>
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart data={d.byDay} margin={{ left: 0, right: 8, top: 8 }}>
                  <defs>
                    <linearGradient id="gs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0E9F6E" stopOpacity={0.3} /><stop offset="1" stopColor="#0E9F6E" stopOpacity={0} /></linearGradient>
                  </defs>
                  <CartesianGrid stroke="#8A90A8" strokeOpacity={0.15} vertical={false} />
                  <XAxis dataKey="key" tick={{ fontSize: 11, fill: '#8A90A8' }} tickFormatter={(v) => String(v).slice(5)} minTickGap={20} />
                  <YAxis tick={{ fontSize: 11, fill: '#8A90A8' }} tickFormatter={money} width={54} />
                  <Tooltip formatter={(v: number, n: string) => [n === 'orders' ? v : inr(v), n]} contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Area type="monotone" dataKey="revenue" name="sales" stroke="#86C9AE" strokeWidth={1.5} fill="none" strokeDasharray="4 3" />
                  <Area type="monotone" dataKey="earnings" name="your earnings" stroke="#0E9F6E" strokeWidth={2} fill="url(#gs)" />
                </AreaChart>
              </ResponsiveContainer>
            </Card>
            <Card className="p-5">
              <h2 className="mb-1 font-semibold">Sales by category</h2>
              {d.categories.length ? <Donut data={d.categories.map((c: any) => ({ name: c.name, value: c.value }))} height={250} /> : <Empty title="No sales yet" />}
            </Card>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-paper-line px-5 py-3 dark:border-night-line">
                <h2 className="flex items-center gap-2 font-semibold"><CalendarClock className="h-4 w-4 text-emerald-600" /> Weekly payouts</h2>
                <span className="flex items-center gap-1 text-xs text-ink-muted"><Landmark className="h-3.5 w-3.5" /> to your bank account</span>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-paper/70 text-xs text-ink-muted dark:bg-night-soft"><tr><th className="px-4 py-2 text-left">Week</th><th className="px-4 py-2 text-right">Orders</th><th className="px-4 py-2 text-right">Sales</th><th className="px-4 py-2 text-right">Payout</th><th className="px-4 py-2 text-right">Status</th></tr></thead>
                <tbody className="divide-y divide-paper-line dark:divide-night-line">
                  {d.weeks.map((w: any) => (
                    <tr key={w.from}><td className="px-4 py-2.5">{w.week}</td><td className="px-4 py-2.5 text-right">{w.orders}</td><td className="px-4 py-2.5 text-right tabular-nums">{inr(w.sales)}</td><td className="px-4 py-2.5 text-right font-semibold tabular-nums">{inr(w.payout)}</td><td className="px-4 py-2.5 text-right">{w.status === 'paid' ? <Badge tone="emerald">Paid</Badge> : <Badge tone="amber">Upcoming</Badge>}</td></tr>
                  ))}
                </tbody>
              </table>
            </Card>
            <Card className="overflow-hidden">
              <div className="border-b border-paper-line px-5 py-3 dark:border-night-line"><h2 className="font-semibold">Earnings by product</h2></div>
              {!d.products.length ? <Empty title="No sales in this period" text="Try a longer period, or add more products." /> : (
                <ul className="scroll-thin max-h-[360px] divide-y divide-paper-line overflow-y-auto dark:divide-night-line">
                  {d.products.map((p: any, i: number) => {
                    const share = d.revenue ? p.revenue / d.revenue : 0;
                    return (
                      <li key={p.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                        <span className="w-4 text-xs text-ink-muted">{i + 1}</span>
                        <img src={imgSrc(p.image)} alt="" className="h-10 w-10 rounded-lg object-cover" />
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-1 font-medium">{p.name}</span>
                          <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-ink/5 dark:bg-white/10"><span className="block h-full rounded-full bg-emerald-500" style={{ width: `${Math.max(3, share * 100)}%` }} /></span>
                        </span>
                        <span className="text-right"><b className="tabular-nums">{inr(p.earnings)}</b><span className="block text-xs text-ink-muted">{p.units} sold · {pct(share)}</span></span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>
          <p className="text-xs text-ink-muted">Demo numbers: payouts are simulated. Paid weeks are ones that have ended; the running week is paid next Monday.</p>
        </div>
      )}
    </>
  );
}
