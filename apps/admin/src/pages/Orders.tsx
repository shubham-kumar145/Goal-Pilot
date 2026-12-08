import { StatusBadge } from '@shared/ui';
import { dateTime, inr } from '@shared/format';
import { DataTable, type Column } from '../components/DataTable';
import { PageHeader } from '../components/Layout';

export const ORDER_STATUS = ['pending_payment', 'placed', 'packed', 'shipped', 'delivered', 'cancelled'].map((v) => ({ value: v, label: v.replace('_', ' ') }));

const columns: Column[] = [
  { key: 'orderNo', header: 'Order', sortable: true, render: (o) => `#${o.orderNo}`, csv: (o) => o.orderNo },
  { key: 'customerName', header: 'Customer', sortable: true },
  { key: 'items', wrap: true, header: 'Items', render: (o) => <span className="line-clamp-1 max-w-[240px] text-ink-muted">{o.items.map((i: any) => `${i.qty}× ${i.name}`).join(', ')}</span>, csv: (o) => o.items.map((i: any) => `${i.qty}x ${i.name}`).join('; ') },
  { key: 'total', header: 'Total', sortable: true, render: (o) => <b className="tabular-nums">{inr(o.total)}</b>, className: 'text-right' },
  { key: 'paymentStatus', header: 'Payment', render: (o) => <StatusBadge status={o.paymentStatus} /> },
  { key: 'status', header: 'Status', sortable: true, render: (o) => <StatusBadge status={o.status} /> },
  { key: 'city', header: 'City', render: (o) => o.address?.city, defaultHidden: true, csv: (o) => o.address?.city },
  { key: 'createdAt', header: 'Placed', sortable: true, render: (o) => <span className="text-ink-muted">{dateTime(o.createdAt)}</span> },
];

export default function Orders() {
  return (
    <>
      <PageHeader title="Orders" text="Every order in the shop. Select rows and ask GoalPilot to act on “these”." />
      <DataTable path="/admin/orders" columns={columns} selectType="order" rowLink={(o) => `/admin/orders/${o._id}`} exportName="orders" serverExport="orders" searchPlaceholder="Search by customer or order number"
        filters={[
          { key: 'status', label: 'Status', type: 'select', options: ORDER_STATUS },
          { key: 'from', label: 'From', type: 'date' }, { key: 'to', label: 'To', type: 'date' },
          { key: 'minTotal', label: 'Min total ₹', type: 'number' }, { key: 'maxTotal', label: 'Max total ₹', type: 'number' },
        ]} />
    </>
  );
}
