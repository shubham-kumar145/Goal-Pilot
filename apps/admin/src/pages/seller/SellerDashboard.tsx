import { Link } from 'react-router-dom';
import { Boxes, IndianRupee, PackageCheck, Star, Truck, Wallet, Plus } from 'lucide-react';
import { Badge, Button, Card, Skeleton } from '@shared/ui';
import { inr, num } from '@shared/format';
import { useGetQuery } from '../../api';
import { PageHeader, Stat } from '../../components/Layout';
import { Bars, RevenueArea } from '../../components/Charts';
import { useAuth } from '../../lib/auth';

export default function SellerDashboard() {
  const { data: d } = useGetQuery({ path: '/seller/dashboard' });
  const { user } = useAuth();
  if (!d) return <div className="grid gap-4 sm:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div>;
  return (
    <>
      <PageHeader title={user?.seller?.storeName ?? 'My shop'} text="How your products are doing in the last 30 days."
        actions={<Link to="/seller/products?new=1"><Button variant="seller"><Plus className="h-4 w-4" /> Add product</Button></Link>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Sales (30d)" value={inr(d.revenue)} sub={`${num(d.units)} units`} icon={IndianRupee} />
        <Stat label="Your earnings" value={inr(d.earnings)} tone="up" sub="after 10% store fee" icon={Wallet} />
        <Stat label="To ship" value={d.pendingToShip} sub="placed or packed orders" tone={d.pendingToShip ? 'warn' : undefined} icon={Truck} />
        <Stat label="Products" value={d.products} sub={`avg rating ${d.avgRating}★`} icon={Boxes} />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2"><h2 className="mb-3 font-semibold">Sales per day</h2><RevenueArea data={d.salesByDay} color="#0E9F6E" /></Card>
        <Card className="p-5">
          <h2 className="mb-3 flex items-center gap-2 font-semibold"><PackageCheck className="h-4 w-4 text-emerald-500" /> Low stock</h2>
          {!d.lowStock.length && <p className="text-sm text-ink-muted">All your products have enough stock.</p>}
          <ul className="space-y-2">{d.lowStock.map((p: any) => <li key={p.id} className="flex justify-between text-sm"><span>{p.name}</span><Badge tone={p.stock ? 'amber' : 'red'}>{p.stock} left</Badge></li>)}</ul>
          <Link to="/seller/products" className="mt-4 block text-sm font-semibold text-emerald-600">Update stock</Link>
        </Card>
      </div>
      <Card className="mt-4 p-5"><h2 className="mb-3 flex items-center gap-2 font-semibold"><Star className="h-4 w-4 text-tag-deep" /> Top products</h2>{d.topProducts.length ? <Bars data={d.topProducts.map((p: any) => ({ key: p.name, revenue: p.revenue }))} horizontal height={220} color="#0E9F6E" /> : <p className="text-sm text-ink-muted">No sales yet.</p>}</Card>
    </>
  );
}
