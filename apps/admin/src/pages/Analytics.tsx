// "All stats": every number about the shop on one page.
import { Banknote, Boxes, Building2, ClipboardList, MessageSquare, PackageX, ReceiptIndianRupee, Store, Users, UserCog, Wallet, Star } from 'lucide-react';
import { Card, Skeleton } from '@shared/ui';
import { inr, num, pct } from '@shared/format';
import { useGetQuery } from '../api';
import { PageHeader, Stat } from '../components/Layout';
import { Bars, Donut, Lines } from '../components/Charts';

export default function Analytics() {
  const { data: s } = useGetQuery({ path: '/admin/stats' });
  const { data: gp } = useGetQuery({ path: '/goalpilot/runs', params: { mine: 'false' } });
  if (!s) return <><PageHeader title="All stats" /><div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-6">{Array.from({ length: 12 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div></>;
  const c = s.counts;
  return (
    <>
      <PageHeader title="All stats" text="Everything about the shop: money, people, catalogue, payments and GoalPilot. Last 60 days unless noted." />
      <h2 className="mb-3 font-semibold">Money</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Lifetime revenue" value={inr(s.money.lifetimeRevenue)} icon={Banknote} />
        <Stat label="Average order value" value={inr(s.money.avgOrderValue)} icon={Wallet} />
        <Stat label="Total refunded" value={inr(s.money.refunded)} sub={`${c.refundsOpen} requests open`} tone={c.refundsOpen ? 'warn' : undefined} icon={ReceiptIndianRupee} />
        <Stat label="Payment failure (30d)" value={pct(s.payments.failRate)} sub={`${num(s.payments.failed)} of ${num(s.payments.total)} payments`} tone={s.payments.failRate > 0.08 ? 'down' : 'up'} icon={ClipboardList} />
      </div>
      <h2 className="mb-3 mt-8 font-semibold">People and catalogue</h2>
      <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-6">
        <Stat label="Customers" value={num(c.customers)} icon={Users} />
        <Stat label="Sellers" value={num(c.sellers)} icon={Store} />
        <Stat label="Staff" value={num(c.staff)} icon={UserCog} />
        <Stat label="Live products" value={num(c.products)} icon={Boxes} />
        <Stat label="Out of stock" value={num(c.outOfStock)} tone={c.outOfStock ? 'down' : undefined} sub={c.outOfStock ? 'Needs restock' : 'All good'} icon={PackageX} />
        <Stat label="Reviews" value={num(c.reviews)} sub={`${c.hiddenReviews} hidden as spam`} icon={MessageSquare} />
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        <Card className="p-5"><h2 className="mb-3 font-semibold">Revenue by category</h2><Bars data={s.byCategory} /></Card>
        <Card className="p-5"><h2 className="mb-3 font-semibold">Revenue by brand (top 10)</h2><Bars data={s.byBrand} horizontal height={300} /></Card>
        <Card className="p-5"><h2 className="mb-3 flex items-center gap-2 font-semibold"><Building2 className="h-4 w-4" /> Top cities</h2><Bars data={s.topCities} /></Card>
        <Card className="p-5"><h2 className="mb-3 font-semibold">Payments per day (30d)</h2><Lines data={s.payments.rows} ys={['success', 'failed']} /></Card>
        <Card className="p-5"><h2 className="mb-1 font-semibold">Why payments fail</h2><Donut data={Object.entries(s.payments.byReason).map(([name, value]) => ({ name: name.replace('_', ' '), value: value as number }))} /></Card>
        <Card className="p-5">
          <h2 className="mb-3 font-semibold">Payment methods</h2>
          <Bars data={Object.entries(s.payments.byMethod).map(([key, v]: any) => ({ key, success: v.success, failed: v.failed }))} ys={['success', 'failed']} moneyAxis={false} />
        </Card>
      </div>

      <h2 className="mb-3 mt-8 flex items-center gap-2 font-semibold"><Star className="h-4 w-4 text-tag-deep" /> GoalPilot</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Goals completed" value={num(gp?.stats?.done ?? 0)} />
        <Stat label="Clicks saved" value={num(gp?.stats?.clicksSaved ?? 0)} tone="up" sub="Compared with doing it by hand" />
        <Stat label="Average time per goal" value={`${gp?.stats?.avgSeconds ?? 0}s`} />
      </div>
    </>
  );
}
