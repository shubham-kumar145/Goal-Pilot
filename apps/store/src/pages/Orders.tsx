import { Link } from 'react-router-dom';
import { Package } from 'lucide-react';
import { Button, Card, Empty, Skeleton, StatusBadge } from '@shared/ui';
import { date, inr } from '@shared/format';
import { useGetQuery } from '../api';

export default function Orders() {
  const { data } = useGetQuery({ path: '/me/orders' });
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="mb-6 text-3xl font-bold">My orders</h1>
      {!data ? <Skeleton className="h-64" /> : !data.items.length ? (
        <Empty icon={<Package className="h-7 w-7" />} title="No orders yet" text="When you buy something, it shows up here." action={<Link to="/products"><Button>Start shopping</Button></Link>} />
      ) : (
        <div className="space-y-3">
          {data.items.map((o: any) => (
            <Link key={o._id} to={`/orders/${o._id}`}>
              <Card className="mb-3 flex flex-wrap items-center gap-4 p-4 transition hover:border-ink/20">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">Order #{o.orderNo} <span className="font-normal text-ink-muted">· {date(o.createdAt)}</span></p>
                  <p className="line-clamp-1 text-sm text-ink-muted">{o.items.map((i: any) => `${i.qty}× ${i.name}`).join(', ')}</p>
                </div>
                <b className="tabular-nums">{inr(o.total)}</b>
                <StatusBadge status={o.paymentStatus === 'failed' ? 'failed' : o.status} />
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
