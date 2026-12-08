import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button } from '@shared/ui';
import { inr } from '@shared/format';
import { errMsg, imgSrc } from '@shared/api';
import { useSendMutation } from '../../api';
import { DataTable, type Column } from '../../components/DataTable';
import { PageHeader } from '../../components/Layout';
import { ProductForm, CATEGORIES } from '../../components/ProductForm';

export default function SellerProducts() {
  const [sp, setSp] = useSearchParams();
  const [send, { isLoading }] = useSendMutation();
  const [edit, setEdit] = useState<any | null>(null);
  const [adding, setAdding] = useState(false);
  useEffect(() => { if (sp.get('new')) { setAdding(true); sp.delete('new'); setSp(sp, { replace: true }); } }, [sp, setSp]);
  const save = async (body: any) => {
    try {
      if (edit) await send({ path: `/seller/products/${edit._id}`, method: 'PATCH', body }).unwrap();
      else await send({ path: '/seller/products', body }).unwrap();
      toast.success(edit ? 'Saved' : 'Product is live in the store');
      setEdit(null); setAdding(false);
    } catch (e) { toast.error(errMsg(e)); }
  };
  const columns: Column[] = [
    { key: 'name', header: 'Product', render: (p) => <span className="flex items-center gap-3"><img src={imgSrc(p.images?.[0])} alt="" className="h-11 w-11 rounded-lg border border-paper-line object-cover dark:border-night-line" /><span className="font-semibold">{p.name}<span className="block text-xs text-ink-muted">{p.brand} · {p.category}</span></span></span>, csv: (p) => p.name },
    { key: 'price', header: 'Price', sortable: true, render: (p) => <b>{inr(p.price)}</b> },
    { key: 'stock', header: 'Stock', sortable: true, render: (p) => <Badge tone={p.stock === 0 ? 'red' : p.stock <= 10 ? 'amber' : 'emerald'}>{p.stock}</Badge> },
    { key: 'soldCount', header: 'Sold', sortable: true },
    { key: 'rating', header: 'Rating', render: (p) => `${p.rating}★ (${p.reviewCount})` },
    { key: 'active', header: 'Status', render: (p) => (p.active ? <Badge tone="emerald">Live</Badge> : <Badge>Hidden</Badge>) },
  ];
  return (
    <>
      <PageHeader title="My products" text="Only you can see and edit these. Click a product to change its details or pictures; changes show in the store right away." actions={<Button variant="seller" onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add product</Button>} />
      <DataTable path="/seller/products" columns={columns} exportName="my-products" onRowClick={(p) => setEdit(p)} activeId={edit?._id} filters={[{ key: 'category', label: 'Category', type: 'select', options: CATEGORIES.map((c) => ({ value: c, label: c })) }]}
        actions={(p) => <Button size="sm" variant="ghost" onClick={() => setEdit(p)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>} emptyText="Add your first product to start selling." />
      <ProductForm seller open={adding || !!edit} initial={edit} onClose={() => { setEdit(null); setAdding(false); }} onSave={save} saving={isLoading} />
    </>
  );
}
