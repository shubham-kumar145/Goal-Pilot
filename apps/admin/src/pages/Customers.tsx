import { Ban, Unlock } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, Badge, Button } from '@shared/ui';
import { inr, date } from '@shared/format';
import { errMsg } from '@shared/api';
import { useSendMutation } from '../api';
import { DataTable, type Column } from '../components/DataTable';
import { PageHeader } from '../components/Layout';
import { useAuth } from '../lib/auth';

export default function Customers() {
  const { can } = useAuth();
  const [send] = useSendMutation();
  const block = async (id: string, blocked: boolean) => { try { await send({ path: `/admin/customers/${id}/block`, method: 'PATCH', body: { blocked } }).unwrap(); toast.success(blocked ? 'Customer blocked' : 'Customer unblocked'); } catch (e) { toast.error(errMsg(e)); } };
  const columns: Column[] = [
    { key: 'name', header: 'Customer', sortable: true, render: (c) => <span className="flex items-center gap-3"><Avatar name={c.name} color={c.avatarColor} size={32} /><span>{c.name}<span className="block text-xs font-normal text-ink-muted">{c.email}</span></span></span>, csv: (c) => c.name },
    { key: 'city', header: 'City', sortable: true },
    { key: 'orders', header: 'Orders', sortable: true },
    { key: 'spend', header: 'Total spend', sortable: true, render: (c) => <b className="tabular-nums">{inr(c.spend)}</b> },
    { key: 'cancelled', header: 'Cancelled', sortable: true, render: (c) => (c.cancelled >= 3 ? <Badge tone="red">{c.cancelled}</Badge> : c.cancelled) },
    { key: 'blocked', header: 'Status', render: (c) => (c.blocked ? <Badge tone="red">Blocked</Badge> : <Badge tone="green">Active</Badge>) },
    { key: 'createdAt', header: 'Joined', sortable: true, render: (c) => date(c.createdAt), defaultHidden: true },
  ];
  return (
    <>
      <PageHeader title="Customers" text="Who buys, how much, and who cancels a lot. Order counts follow the date filter." />
      <DataTable path="/admin/customers" columns={columns} selectType="customer" rowLink={(c) => `/admin/customers/${c._id}`} exportName="customers" serverExport="customers" searchPlaceholder="Search name or email"
        filters={[
          { key: 'city', label: 'City', type: 'text' }, { key: 'minSpend', label: 'Spent at least ₹', type: 'number' },
          { key: 'minCancelled', label: 'Cancelled at least', type: 'number' }, { key: 'from', label: 'Orders from', type: 'date' }, { key: 'to', label: 'Orders to', type: 'date' },
          { key: 'blocked', label: 'Status', type: 'select', options: [{ value: 'false', label: 'Active' }, { value: 'true', label: 'Blocked' }] },
        ]}
        actions={(c) => can('customer.block') ? (c.blocked ? <Button size="sm" variant="ghost" onClick={() => block(c._id, false)}><Unlock className="h-3.5 w-3.5" /> Unblock</Button> : <Button size="sm" variant="ghost" data-gp-id={`block-${c._id}`} onClick={() => block(c._id, true)}><Ban className="h-3.5 w-3.5" /> Block</Button>) : null} />
    </>
  );
}
