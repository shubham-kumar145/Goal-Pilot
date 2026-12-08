// Add / edit product form (used by staff and sellers). Pictures go to Cloudinary.
import { useEffect, useState } from 'react';
import { ImageIcon } from 'lucide-react';
import { Button, Field, Input, Modal, PriceTag, Select, Textarea, Toggle } from '@shared/ui';
import { ImageUploader } from '@shared/ImageUploader';
import { imgSrc } from '@shared/api';
import { offPct } from '@shared/format';

export const CATEGORIES = ['headphones', 'earbuds', 'speakers', 'smartwatches', 'phones', 'laptops', 'tablets', 'accessories'];

export function ProductForm({ open, onClose, initial, onSave, saving, seller }: { open: boolean; onClose: () => void; initial?: any; onSave: (body: any) => void; saving?: boolean; seller?: boolean }) {
  const [f, setF] = useState<any>({});
  const [specs, setSpecs] = useState('');
  const [images, setImages] = useState<string[]>([]);
  useEffect(() => {
    if (!open) return;
    setF(initial ?? { name: '', brand: '', category: 'headphones', price: '', mrp: '', stock: 10, description: '', active: true, featured: false });
    setSpecs(Object.entries(initial?.specs ?? {}).map(([k, v]) => `${k}: ${v}`).join('\n'));
    setImages(initial?.images ?? []);
  }, [open, initial]);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const submit = () => {
    const sp = Object.fromEntries(specs.split('\n').map((l) => l.split(':')).filter((p) => p.length >= 2 && p[0].trim()).map(([k, ...v]) => { const val = v.join(':').trim(); return [k.trim(), isNaN(Number(val)) || val === '' ? (val === 'true' ? true : val === 'false' ? false : val) : Number(val)]; }));
    onSave({
      name: f.name, brand: f.brand, category: f.category, description: f.description, price: Number(f.price), mrp: Number(f.mrp || f.price), stock: Number(f.stock), specs: sp, active: f.active,
      // Empty list = keep the generated picture for new products
      ...(images.length ? { images } : {}),
      ...(seller ? {} : { featured: f.featured }),
    });
  };
  const price = Number(f.price) || 0;
  const mrp = Number(f.mrp) || price;
  const mrpLow = mrp > 0 && price > mrp;
  return (
    <Modal open={open} onClose={onClose} title={initial ? `Edit ${initial.name}` : 'Add product'} wide
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant={seller ? 'seller' : 'primary'} onClick={submit} loading={saving} disabled={!f.name || !f.price || !f.brand || mrpLow}>{initial ? 'Save changes' : 'Add product'}</Button></>}>
      <div className="grid gap-6 lg:grid-cols-[1fr,260px]">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Name"><Input value={f.name ?? ''} onChange={set('name')} placeholder="e.g. boAt Rockerz 450" /></Field></div>
          <Field label="Brand"><Input value={f.brand ?? ''} onChange={set('brand')} disabled={!!initial && seller} /></Field>
          <Field label="Category"><Select className="w-full capitalize" value={f.category} onChange={set('category')} disabled={!!initial && seller}>{CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</Select></Field>
          <Field label="Price (₹)"><Input type="number" min={1} value={f.price ?? ''} onChange={set('price')} /></Field>
          <Field label="MRP (₹)" error={mrpLow ? 'MRP cannot be lower than the price' : undefined} hint="Shown struck out, for the % off"><Input type="number" min={1} value={f.mrp ?? ''} onChange={set('mrp')} /></Field>
          <Field label="Stock"><Input type="number" min={0} value={f.stock ?? 0} onChange={set('stock')} /></Field>
          <div className="flex items-end gap-6 pb-2">
            <label className="flex items-center gap-2 text-sm">Live in store <Toggle checked={!!f.active} onChange={(v) => setF({ ...f, active: v })} label="Live in store" /></label>
            {!seller && <label className="flex items-center gap-2 text-sm">Featured <Toggle checked={!!f.featured} onChange={(v) => setF({ ...f, featured: v })} label="Featured" /></label>}
          </div>
          <div className="sm:col-span-2">
            <Field label="Pictures" hint="Up to 6. The first one is the cover in the store. Square photos on a plain background look best.">
              <ImageUploader app="admin" value={images} onChange={setImages} accent={seller ? 'emerald' : 'cobalt'} />
            </Field>
          </div>
          <div className="sm:col-span-2"><Field label="Description"><Textarea rows={3} value={f.description ?? ''} onChange={set('description')} placeholder="What is it, who is it for, what makes it good" /></Field></div>
          <div className="sm:col-span-2"><Field label="Specs" hint="One per line, like: batteryHours: 40"><Textarea rows={5} value={specs} onChange={(e) => setSpecs(e.target.value)} className="font-mono text-xs" /></Field></div>
        </div>

        {/* How it will look in the store */}
        <aside className="hidden lg:block">
          <p className="mb-2 text-sm font-medium text-ink-soft dark:text-white/80">Store preview</p>
          <div className="sticky top-0 overflow-hidden rounded-card border border-paper-line bg-white dark:border-night-line dark:bg-night">
            <div className="grid aspect-square place-items-center bg-paper dark:bg-night-soft">
              {images[0] ? <img src={imgSrc(images[0])} alt="" className="h-full w-full object-cover" /> : initial?.images?.[0] ? <img src={imgSrc(initial.images[0])} alt="" className="h-full w-full object-cover" /> : <span className="flex flex-col items-center gap-1 text-xs text-ink-muted"><ImageIcon className="h-8 w-8" />A picture is made for you if you skip this</span>}
            </div>
            <div className="space-y-1.5 p-3">
              <p className="text-xs text-ink-muted">{f.brand || 'Brand'}</p>
              <p className="line-clamp-2 text-sm font-semibold">{f.name || 'Product name'}</p>
              {price > 0 && <PriceTag price={price} mrp={mrp} size="sm" />}
              {price > 0 && mrp > price && <p className="text-xs text-mint">{offPct(price, mrp)}% off</p>}
              <p className="text-xs text-ink-muted">{Number(f.stock) > 0 ? `${f.stock} in stock` : 'Out of stock'}{!f.active ? ' · hidden' : ''}</p>
            </div>
          </div>
        </aside>
      </div>
    </Modal>
  );
}
