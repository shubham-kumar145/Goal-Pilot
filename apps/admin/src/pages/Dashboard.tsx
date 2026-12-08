import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, BarChart3, CreditCard, IndianRupee, MousePointerClick, Package, ReceiptIndianRupee, ShoppingBag, Sparkles, TicketPercent, Truck } from 'lucide-react';
import { Badge, Card, Skeleton, Button, StatusBadge } from '@shared/ui';
import { dateTime, inr, num, pct } from '@shared/format';
import { useGetQuery } from '../api';
import { PageHeader, Stat } from '../components/Layout';
import { Bars, Donut, RevenueArea } from '../components/Charts';
import { useAuth } from '../lib/auth';
import { useAppDispatch } from '../store';
import { gp } from '../goalpilot/gpSlice';

export default function Dashboard() {
  const { data: d } = useGetQuery({ path: '/admin/dashboard' }, { pollingInterval: 60000 });
  const { user, can } = useAuth();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { data: recent } = useGetQuery({ path: '/admin/orders', params: { limit: 7, sort: '-createdAt' } }, { pollingInterval: 60000 });
  const QUICK: [string, string, any, string?][] = [
    ['Orders to pack', '/admin/orders?status=placed', Truck],
    ['Failed payments', '/admin/payments?status=failed', CreditCard, 'payment.read'],
    ['Refund requests', '/admin/refunds?status=requested', ReceiptIndianRupee, 'refund.read'],
    ['Low stock', '/admin/products?maxStock=10', Package, 'product.read'],
    ['New coupon', '/admin/coupons', TicketPercent, 'coupon.create'],
    ['Sales report', '/admin/reports', BarChart3, 'report.read'],
  ];
  const hour = new Date().getHours();
  return (
    <>
      <PageHeader
        title={`Good ${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}, ${user?.name.split(' ')[0]}`}
        text="Your shop today. Ask GoalPilot to handle anything below in one sentence."
        actions={<Button onClick={() => dispatch(gp.openBox(true))}><Sparkles className="h-4 w-4" /> Ask GoalPilot</Button>}
      />
      {!d ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Revenue today" value={inr(d.revenue.today)} sub={`${num(d.ordersToday)} orders today`} icon={IndianRupee} />
            <Stat label="Revenue this week" value={inr(d.revenue.week)} sub={`${inr(d.revenue.month)} in 30 days`} icon={ShoppingBag} />
            <Stat label="Failed payment rate (7d)" value={pct(d.failedPaymentRate)} sub={`${d.failedToday} failed today, ${d.failedTotal} open in total`} tone={d.failedPaymentRate > 0.08 ? 'down' : 'up'} icon={CreditCard} />
            <Stat label="Saved by GoalPilot (7d)" value={`${num(d.goalpilot.clicksSavedThisWeek)} clicks`} sub={`${d.goalpilot.goalsThisWeek} goals done`} tone="up" icon={MousePointerClick} />
          </div>

          {d.failedToday + d.pendingRefunds > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-card bg-gradient-to-r from-ink to-[#2A2E5A] p-4 text-white dark:from-cobalt-700 dark:to-cobalt-600">
              <Sparkles className="h-5 w-5 text-tag" />
              <p className="flex-1 text-sm">{d.failedTotal} payments are still failed and {d.pendingRefunds} refund requests are waiting.</p>
              <Button variant="primary" size="sm" className="bg-tag text-ink hover:bg-tag-deep" onClick={() => dispatch(gp.openBox(true))}>Let GoalPilot fix it</Button>
            </div>
          )}

          <div className="mt-4 grid gap-4 xl:grid-cols-3">
            <Card className="p-5 xl:col-span-2">
              <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Revenue, last 30 days</h2><Link to="/admin/reports" className="text-sm font-medium text-cobalt-600">Open reports</Link></div>
              <RevenueArea data={d.salesByDay} />
            </Card>
            <Card className="p-5">
              <h2 className="mb-1 font-semibold">Orders by status</h2>
              <Donut data={Object.entries(d.byStatus).map(([name, value]) => ({ name: name.replace('_', ' '), value: value as number }))} />
            </Card>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-3">
            <Card className="p-5 xl:col-span-2">
              <h2 className="mb-3 font-semibold">Top products, last 30 days</h2>
              <Bars data={d.topProducts} horizontal height={260} />
            </Card>
            <Card className="p-5">
              <div className="mb-3 flex items-center justify-between"><h2 className="flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4 text-amber" /> Low stock</h2><Link to="/admin/products?maxStock=10" className="text-sm font-medium text-cobalt-600">See all</Link></div>
              {d.lowStock.length === 0 && <p className="text-sm text-ink-muted">Stock looks healthy.</p>}
              <ul className="divide-y divide-paper-line dark:divide-night-line">
                {d.lowStock.map((p: any) => (
                  <li key={p._id} className="flex items-center justify-between py-2.5 text-sm">
                    <span className="flex items-center gap-2"><Package className="h-4 w-4 text-ink-muted" />{p.name}</span>
                    <Badge tone={p.stock === 0 ? 'red' : 'amber'}>{p.stock === 0 ? 'Out of stock' : `${p.stock} left`}</Badge>
                  </li>
                ))}
              </ul>
              <Link to="/admin/refunds?status=requested" className="mt-4 flex items-center justify-between rounded-field bg-paper px-3 py-2.5 text-sm dark:bg-night">
                <span className="flex items-center gap-2"><ReceiptIndianRupee className="h-4 w-4" /> Refund requests</span><b>{d.pendingRefunds}</b>
              </Link>
            </Card>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-3">
            <Card className="overflow-hidden xl:col-span-2">
              <div className="flex items-center justify-between border-b border-paper-line px-5 py-3 dark:border-night-line"><h2 className="font-semibold">Latest orders</h2><Link to="/admin/orders" className="text-sm font-medium text-cobalt-600">All orders</Link></div>
              <ul className="divide-y divide-paper-line dark:divide-night-line">
                {!recent && Array.from({ length: 5 }).map((_, i) => <li key={i} className="px-5 py-3"><Skeleton className="h-5" /></li>)}
                {recent?.items.map((o: any) => (
                  <li key={o._id}>
                    <button onClick={() => navigate(`/admin/orders/${o._id}`)} className="flex w-full items-center gap-4 px-5 py-2.5 text-left text-sm transition hover:bg-paper/70 dark:hover:bg-white/[.03]">
                      <b className="w-14">#{o.orderNo}</b>
                      <span className="min-w-0 flex-1"><span className="line-clamp-1">{o.customerName}</span><span className="line-clamp-1 text-xs text-ink-muted">{o.items.map((i: any) => i.name).join(', ')}</span></span>
                      <span className="hidden text-xs text-ink-muted sm:block">{dateTime(o.createdAt)}</span>
                      <StatusBadge status={o.status} />
                      <b className="w-24 text-right tabular-nums">{inr(o.total)}</b>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
            <Card className="p-5">
              <h2 className="mb-3 font-semibold">Quick actions</h2>
              <div className="grid grid-cols-2 gap-2">
                {QUICK.filter(([, , , perm]) => !perm || can(perm)).map(([label, to, Icon]) => (
                  <Link key={to} to={to} className="group flex flex-col gap-2 rounded-field border border-paper-line p-3 text-sm font-medium transition hover:border-cobalt-400 hover:bg-cobalt-50/40 dark:border-night-line dark:hover:bg-cobalt-500/5">
                    <Icon className="h-5 w-5 text-cobalt-500" />
                    <span className="flex items-center justify-between">{label}<ArrowRight className="h-3.5 w-3.5 opacity-0 transition group-hover:opacity-100" /></span>
                  </Link>
                ))}
              </div>
            </Card>
          </div>
        </>
      )}
    </>
  );
}
