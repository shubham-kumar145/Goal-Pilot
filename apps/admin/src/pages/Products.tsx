import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Pencil, Plus, Tags, Boxes, Scale, X } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Field, Input, Modal, Select } from '@shared/ui';
import { inr } from '@shared/format';
import { errMsg, imgSrc } from '@shared/api';
import { useSendMutation } from '../api';
import { DataTable, type Column } from '../components/DataTable';
import { PageHeader } from '../components/Layout';
import { ProductForm, CATEGORIES } from '../components/ProductForm';
import { useAuth } from '../lib/auth';

export default function Products() {
  const { can } = useAuth();
  const [send, { isLoading }] = useSendMutation();
  const [sp, setSp] = useSearchParams();
  const pickedIds = (sp.get('ids') ?? '').split(',').filter(Boolean);
  const [edit, setEdit] = useState<any | null>(null);
  const [adding, setAdding] = useState(false);
  const [bulk, setBulk] = useState<{ ids: string[]; kind: 'price' | 'stock'; clear: () => void } | null>(null);
  const [bv, setBv] = useState({ mode: 'percent', value: '-10', until: '' });
  const save = async (body: any) => {
    try {
      if (edit) await send({ path: `/admin/products/${edit._id}`, method: 'PATCH', body }).unwrap();
      else await send({ path: '/admin/products', body }).unwrap();
      toast.success(edit ? 'Product saved' : 'Product added');
      setEdit(null); setAdding(false);
    } catch (e) { toast.error(errMsg(e)); }
  };
  const runBulk = async () => {
    if (!bulk) return;
    const n = Number(bv.value);
    const body = bulk.kind === 'price'
      ? { productIds: bulk.ids, ...(bv.mode === 'percent' ? { percent: n } : bv.mode === 'amount' ? { amount: n } : { setPrice: n }), until: bv.until ? new Date(bv.until + 'T23:59:59').toISOString() : undefined }
      : { productIds: bulk.ids, ...(bv.mode === 'add' ? { add: n } : { set: n }) };
    try {
      const r = await send({ path: `/admin/products/bulk-${bulk.kind}`, body }).unwrap();
      toast.success(`Updated ${r.changes.length} products. You can undo this from the Audit log for 10 minutes.`);
      bulk.clear(); setBulk(null);
    } catch (e) { toast.error(errMsg(e)); }
  };
  const columns: Column[] = [
    { key: 'name', header: 'Product', sortable: true, render: (p) => (
      <span className="flex items-center gap-3"><img src={imgSrc(p.images?.[0])} alt="" className="h-11 w-11 rounded-lg border border-paper-line object-cover dark:border-night-line" /><span className="font-semibold">{p.name}<span className="block text-xs font-normal text-ink-muted">{p.brand} · {p.sellerName ?? 'GoalPilot Retail'}</span></span></span>
    ), csv: (p) => p.name },
    { key: 'category', header: 'Category', sortable: true, render: (p) => <span className="capitalize">{p.category}</span> },
    { key: 'price', header: 'Price', sortable: true, render: (p) => <span className="tabular-nums"><b>{inr(p.price)}</b>{p.saleEndsAt && <Badge tone="yellow" className="ml-2">Sale</Badge>}<span className="block text-xs text-ink-muted line-through">{p.mrp > p.price ? inr(p.mrp) : ''}</span></span> },
    { key: 'stock', header: 'Stock', sortable: true, render: (p) => <Badge tone={p.stock === 0 ? 'red' : p.stock <= 10 ? 'amber' : 'green'}>{p.stock === 0 ? 'Out' : p.stock}</Badge> },
    { key: 'soldCount', header: 'Sold', sortable: true },
    { key: 'rating', header: 'Rating', sortable: true, render: (p) => `${p.rating}★ (${p.reviewCount})` },
    { key: 'active', header: 'Live', render: (p) => (p.active ? <Badge tone="green">Live</Badge> : <Badge>Hidden</Badge>), defaultHidden: true },
  ];
  return (
    <>
      <PageHeader title="Products" text="Catalogue, prices, pictures and stock. Click a product to edit it; select several for bulk price or stock changes."
        actions={can('product.update') ? <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add product</Button> : null} />
      {pickedIds.length > 0 && (
        <div className="mb-3 flex items-center gap-2 rounded-card border border-cobalt-400/40 bg-cobalt-50 px-4 py-2.5 text-sm text-cobalt-700 dark:bg-cobalt-500/15 dark:text-cobalt-100">
          <Scale className="h-4 w-4 shrink-0" />
          <span>Showing the <b>{pickedIds.length} product{pickedIds.length === 1 ? '' : 's'}</b> GoalPilot picked{pickedIds.length > 1 ? ' to compare' : ''}. The side-by-side table is in the GoalPilot panel.</span>
          <button onClick={() => { const n = new URLSearchParams(sp); n.delete('ids'); setSp(n); }} className="ml-auto flex items-center gap-1 font-semibold hover:underline"><X className="h-3.5 w-3.5" /> Show all products</button>
        </div>
      )}
      <DataTable path="/admin/products" columns={columns} selectType="product" onRowClick={can('product.update') ? (p) => setEdit(p) : undefined} activeId={edit?._id} exportName="products" serverExport="stock" searchPlaceholder="Search name, brand or category"
        filters={[
          { key: 'category', label: 'Category', type: 'select', options: CATEGORIES.map((c) => ({ value: c, label: c })) },
          { key: 'brand', label: 'Brand', type: 'text', placeholder: 'e.g. boAt' },
          { key: 'maxStock', label: 'Stock at most', type: 'number' },
          { key: 'minPrice', label: 'Min ₹', type: 'number' }, { key: 'maxPrice', label: 'Max ₹', type: 'number' },
        ]}
        actions={(p) => can('product.update') ? <Button size="sm" variant="ghost" aria-label={`Edit ${p.name}`} onClick={() => setEdit(p)}><Pencil className="h-3.5 w-3.5" /> Edit</Button> : null}
        bulkActions={(ids, clear) => can('product.update') ? <>
          <Button size="sm" variant="outline" onClick={() => { setBv({ mode: 'percent', value: '-10', until: '' }); setBulk({ ids, kind: 'price', clear }); }}><Tags className="h-3.5 w-3.5" /> Change price</Button>
          <Button size="sm" variant="outline" onClick={() => { setBv({ mode: 'set', value: '50', until: '' }); setBulk({ ids, kind: 'stock', clear }); }}><Boxes className="h-3.5 w-3.5" /> Change stock</Button>
        </> : null}
      />
      <ProductForm open={adding || !!edit} initial={edit} onClose={() => { setEdit(null); setAdding(false); }} onSave={save} saving={isLoading} />
      <Modal open={!!bulk} onClose={() => setBulk(null)} title={bulk?.kind === 'price' ? `Change price of ${bulk?.ids.length} products` : `Change stock of ${bulk?.ids.length} products`}
        footer={<><Button variant="ghost" onClick={() => setBulk(null)}>Cancel</Button><Button onClick={runBulk} loading={isLoading}>Apply to {bulk?.ids.length} products</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="How"><Select className="w-full" value={bv.mode} onChange={(e) => setBv({ ...bv, mode: e.target.value })}>
            {bulk?.kind === 'price' ? <><option value="percent">By percent (−10 = 10% off)</option><option value="amount">By rupees (+/−)</option><option value="set">Set exact price</option></> : <><option value="set">Set stock to</option><option value="add">Add units</option></>}
          </Select></Field>
          <Field label="Value"><Input type="number" value={bv.value} onChange={(e) => setBv({ ...bv, value: e.target.value })} /></Field>
          {bulk?.kind === 'price' && <div className="sm:col-span-2"><Field label="Sale ends on (optional)" hint="Prices go back automatically after this day"><Input type="date" value={bv.until} onChange={(e) => setBv({ ...bv, until: e.target.value })} /></Field></div>}
        </div>
      </Modal>
    </>
  );
}
