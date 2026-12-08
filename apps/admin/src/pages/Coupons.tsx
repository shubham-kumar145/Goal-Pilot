import { useState } from 'react';
import { Plus, TimerOff } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Field, Input, Modal, Select } from '@shared/ui';
import { date, inr } from '@shared/format';
import { errMsg } from '@shared/api';
import { useSendMutation } from '../api';
import { DataTable, type Column } from '../components/DataTable';
import { PageHeader } from '../components/Layout';
import { CATEGORIES } from '../components/ProductForm';
import { useAuth } from '../lib/auth';

export default function Coupons() {
  const { can } = useAuth();
  const [send, { isLoading }] = useSendMutation();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ code: '', type: 'percent', value: '10', minOrder: '0', category: '', validTo: '', maxUses: '' });
  const create = async () => {
    try {
      await send({ path: '/admin/coupons', body: { code: f.code, type: f.type, value: Number(f.value), minOrder: Number(f.minOrder) || 0, appliesTo: f.category ? { kind: 'category', categories: [f.category] } : { kind: 'all' }, validTo: f.validTo ? new Date(f.validTo + 'T23:59:59').toISOString() : undefined, maxUses: f.maxUses ? Number(f.maxUses) : undefined } }).unwrap();
      toast.success(`Coupon ${f.code.toUpperCase()} created`);
      setOpen(false);
    } catch (e) { toast.error(errMsg(e)); }
  };
  const expire = async (id: string) => { try { await send({ path: `/admin/coupons/${id}/expire` }).unwrap(); toast.success('Coupon expired'); } catch (e) { toast.error(errMsg(e)); } };
  const columns: Column[] = [
    { key: 'code', header: 'Code', sortable: true, render: (c) => <span className="rounded-md bg-tag px-2 py-0.5 font-mono text-xs font-bold text-ink">{c.code}</span> },
    { key: 'value', header: 'Discount', render: (c) => (c.type === 'percent' ? `${c.value}% off` : `${inr(c.value)} off`) },
    { key: 'appliesTo', header: 'Applies to', render: (c) => (c.appliesTo?.kind === 'category' ? c.appliesTo.categories.join(', ') : c.appliesTo?.kind === 'products' ? `${c.appliesTo.productIds.length} products` : 'Everything'), csv: (c) => c.appliesTo?.kind },
    { key: 'minOrder', header: 'Min order', render: (c) => (c.minOrder ? inr(c.minOrder) : '—') },
    { key: 'usedCount', header: 'Used', sortable: true, render: (c) => `${c.usedCount}${c.maxUses ? ` / ${c.maxUses}` : ''}` },
    { key: 'validTo', header: 'Valid till', sortable: true, render: (c) => date(c.validTo) },
    { key: 'active', header: 'Status', render: (c) => (c.active && (!c.validTo || new Date(c.validTo) > new Date()) ? <Badge tone="green">Active</Badge> : <Badge>Expired</Badge>) },
  ];
  return (
    <>
      <PageHeader title="Coupons" text="Discount codes customers type at checkout." actions={can('coupon.create') ? <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> New coupon</Button> : null} />
      <DataTable path="/admin/coupons" columns={columns} exportName="coupons" searchPlaceholder="Search code" filters={[{ key: 'active', label: 'Status', type: 'select', options: [{ value: 'true', label: 'Active' }, { value: 'false', label: 'Expired' }] }]}
        actions={(c) => can('coupon.update') && c.active ? <Button size="sm" variant="ghost" onClick={() => expire(c._id)}><TimerOff className="h-3.5 w-3.5" /> Expire</Button> : null} />
      <Modal open={open} onClose={() => setOpen(false)} title="New coupon" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={create} loading={isLoading} disabled={f.code.length < 3}>Create coupon</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Code"><Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} placeholder="DIWALI20" /></Field>
          <Field label="Type"><Select className="w-full" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="percent">Percent off</option><option value="flat">Flat ₹ off</option></Select></Field>
          <Field label={f.type === 'percent' ? 'Percent' : 'Rupees'}><Input type="number" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} /></Field>
          <Field label="Minimum order (₹)"><Input type="number" value={f.minOrder} onChange={(e) => setF({ ...f, minOrder: e.target.value })} /></Field>
          <Field label="Only for category"><Select className="w-full" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}><option value="">All products</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label="Valid till"><Input type="date" value={f.validTo} onChange={(e) => setF({ ...f, validTo: e.target.value })} /></Field>
          <Field label="Max uses (optional)"><Input type="number" value={f.maxUses} onChange={(e) => setF({ ...f, maxUses: e.target.value })} /></Field>
        </div>
      </Modal>
    </>
  );
}
