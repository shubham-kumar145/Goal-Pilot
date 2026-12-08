// Store banners: the ad posters at the top of the store's home page. Admin + Manager.
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, CalendarClock, ExternalLink, Eye, EyeOff, ImageIcon, LayoutTemplate, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, Empty, Field, Input, Modal, Select, Skeleton, Textarea, Toggle } from '@shared/ui';
import { BannerSlide, BANNER_THEME, type BannerData } from '@shared/BannerSlide';
import { ImageUploader } from '@shared/ImageUploader';
import { cn } from '@shared/cn';
import { date } from '@shared/format';
import { errMsg } from '@shared/api';
import { useGetQuery, useSendMutation } from '../api';
import { PageHeader } from '../components/Layout';
import { CATEGORIES } from '../components/ProductForm';

const STORE_URL = (import.meta as any).env?.VITE_STORE_URL || 'http://localhost:5173';
const EMPTY = { kicker: '', title: '', text: '', buttonText: 'Shop now', link: '', theme: 'violet', layout: 'split', image: '', category: '', productSlug: '', active: true, startsAt: '', endsAt: '' };
const day = (d?: string | null) => (d ? String(d).slice(0, 10) : '');

function status(b: any) {
  const now = Date.now();
  if (!b.active) return <Badge>Hidden</Badge>;
  if (b.startsAt && new Date(b.startsAt).getTime() > now) return <Badge tone="blue">Starts {date(b.startsAt)}</Badge>;
  if (b.endsAt && new Date(b.endsAt).getTime() < now) return <Badge tone="amber">Ended {date(b.endsAt)}</Badge>;
  return <Badge tone="green">Live</Badge>;
}

function Editor({ open, initial, onClose }: { open: boolean; initial: any | null; onClose: () => void }) {
  const [f, setF] = useState<any>(EMPTY);
  const [send, { isLoading }] = useSendMutation();
  const { data: prods } = useGetQuery({ path: '/admin/products', params: { limit: 100, category: f.category || undefined, sort: '-soldCount' } }, { skip: !open });
  useEffect(() => { if (open) setF(initial ? { ...EMPTY, ...initial, startsAt: day(initial.startsAt), endsAt: day(initial.endsAt), image: initial.image ?? '', productSlug: initial.productSlug ?? '', category: initial.category ?? '' } : EMPTY); }, [open, initial]);
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
  const picked = prods?.items?.find((p: any) => p.slug === f.productSlug);
  // Live preview: the chosen product (or the category's best seller from the saved banner)
  const preview: BannerData = {
    ...f,
    product: picked ? { name: picked.name, slug: picked.slug, price: picked.price, mrp: picked.mrp, image: picked.images?.[0] } : !f.productSlug && f.category ? (f.category === initial?.category ? initial?.product : prods?.items?.[0] ? { name: prods.items[0].name, slug: prods.items[0].slug, price: prods.items[0].price, mrp: prods.items[0].mrp, image: prods.items[0].images?.[0] } : null) : null,
    fromPrice: f.category && prods?.items?.length ? Math.min(...prods.items.filter((p: any) => p.stock > 0 && p.active).map((p: any) => p.price)) : null,
  };
  const save = async () => {
    const body = { ...f, startsAt: f.startsAt ? new Date(f.startsAt + 'T00:00:00').toISOString() : null, endsAt: f.endsAt ? new Date(f.endsAt + 'T23:59:59').toISOString() : null };
    for (const k of ['_id', 'product', 'fromPrice', 'order', 'createdAt', 'updatedAt', 'updatedBy', '__v']) delete body[k];
    try {
      if (initial?._id) await send({ path: `/admin/banners/${initial._id}`, method: 'PATCH', body }).unwrap();
      else await send({ path: '/admin/banners', body }).unwrap();
      toast.success(initial ? 'Banner saved. The store shows it right away.' : 'Banner added to the store');
      onClose();
    } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Modal open={open} onClose={onClose} title={initial ? 'Edit banner' : 'New banner'} wide
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} loading={isLoading} disabled={f.title.trim().length < 2 || (f.layout === 'image' && !f.image)}>{initial ? 'Save banner' : 'Add banner'}</Button></>}>
      <div className="space-y-5">
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">Live preview</p>
          <div className="relative h-[220px] overflow-hidden rounded-2xl [&_h2]:!text-3xl"><BannerSlide b={preview.title ? preview : { ...preview, title: 'Your headline here' }} /></div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {([['split', 'Text + picture', LayoutTemplate, 'You write the text; the product photo or your picture shows on the right'], ['image', 'Full poster image', ImageIcon, 'Upload one finished poster (1600×400 works well)']] as const).map(([v, l, Icon, hint]) => (
            <button key={v} type="button" onClick={() => set('layout', v)} aria-pressed={f.layout === v} className={cn('flex items-start gap-3 rounded-field border-2 p-3 text-left', f.layout === v ? 'border-cobalt-500 bg-cobalt-50/50 dark:bg-cobalt-500/10' : 'border-paper-line dark:border-night-line')}>
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-cobalt-500" /><span><b className="text-sm">{l}</b><span className="block text-xs text-ink-muted">{hint}</span></span>
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Small label (optional)" hint="e.g. Big Sound Days"><Input value={f.kicker} maxLength={40} onChange={(e) => set('kicker', e.target.value)} /></Field>
          <Field label="Headline" hint={`${f.title.length}/70`}><Input value={f.title} maxLength={70} onChange={(e) => set('title', e.target.value)} placeholder="Hear every beat." /></Field>
          <div className="sm:col-span-2"><Field label="Text (optional)" hint={`${f.text.length}/160`}><Textarea rows={2} maxLength={160} value={f.text} onChange={(e) => set('text', e.target.value)} /></Field></div>
          <Field label="Button text"><Input value={f.buttonText} maxLength={30} onChange={(e) => set('buttonText', e.target.value)} /></Field>
          <Field label="Button link" hint="A store page like /products?category=earbuds, or empty to open the product"><Input value={f.link} onChange={(e) => set('link', e.target.value)} placeholder="/products?category=headphones" /></Field>
          <Field label="Category (optional)" hint="Shows “Starting at ₹…” and picks a product if none is chosen">
            <Select className="w-full capitalize" value={f.category} onChange={(e) => { set('category', e.target.value); set('productSlug', ''); }}><option value="">None</option>{CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</Select>
          </Field>
          <Field label="Featured product (optional)" hint="Its photo, price tag and % off show on the banner">
            <Select className="w-full" value={f.productSlug} onChange={(e) => set('productSlug', e.target.value)}><option value="">{f.category ? 'Auto: best deal in the category' : 'None'}</option>{prods?.items?.map((p: any) => <option key={p._id} value={p.slug}>{p.name}</option>)}</Select>
          </Field>
        </div>

        <div>
          <p className="mb-1.5 text-sm font-medium text-ink-soft dark:text-white/80">Colour</p>
          <div className="flex flex-wrap gap-2">
            {Object.entries(BANNER_THEME).map(([k, t]) => (
              <button key={k} type="button" onClick={() => set('theme', k)} aria-pressed={f.theme === k} className={cn('flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm', f.theme === k ? 'border-ink ring-2 ring-ink/20 dark:border-white' : 'border-paper-line dark:border-night-line')}>
                <span className="h-4 w-4 rounded-full" style={{ background: t.swatch }} />{t.label}
              </button>
            ))}
          </div>
        </div>

        <Field label={f.layout === 'image' ? 'Poster image (needed)' : 'Picture (optional)'} hint={f.layout === 'image' ? 'Wide image, about 1600×400. Put the text inside the picture.' : 'Replaces the product photo on the right.'}>
          <ImageUploader app="admin" value={f.image ? [f.image] : []} onChange={(v) => set('image', v[v.length - 1] ?? '')} max={1} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Show from (optional)"><Input type="date" value={f.startsAt} onChange={(e) => set('startsAt', e.target.value)} /></Field>
          <Field label="Show until (optional)"><Input type="date" value={f.endsAt} min={f.startsAt || undefined} onChange={(e) => set('endsAt', e.target.value)} /></Field>
          <label className="flex items-end gap-2 pb-2 text-sm">Visible in store <Toggle checked={f.active} onChange={(v) => set('active', v)} label="Visible in store" /></label>
        </div>
      </div>
    </Modal>
  );
}

export default function Banners() {
  const { data } = useGetQuery({ path: '/admin/banners' });
  const [send] = useSendMutation();
  const [edit, setEdit] = useState<any | null>(null);
  const [adding, setAdding] = useState(false);
  const items: any[] = data?.items ?? [];
  const run = async (p: Promise<unknown>, ok: string) => { try { await p; toast.success(ok); } catch (e) { toast.error(errMsg(e)); } };
  const move = (i: number, d: -1 | 1) => {
    const ids = items.map((b) => b._id);
    [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
    run(send({ path: '/admin/banners/reorder', body: { ids } }).unwrap(), 'Order saved');
  };
  return (
    <>
      <PageHeader title="Store banners" text="The ad posters at the top of the store's home page. Changes show in the store right away. They rotate in this order."
        actions={<><a href={STORE_URL} target="_blank" rel="noreferrer"><Button variant="outline"><ExternalLink className="h-4 w-4" /> View store</Button></a><Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> New banner</Button></>} />
      {!data ? <div className="space-y-4">{[0, 1].map((i) => <Skeleton key={i} className="h-40" />)}</div> : !items.length ? (
        <Card><Empty icon={<ImageIcon className="h-6 w-6" />} title="No banners" text="The store shows no banner at the top. Add one to advertise a product or sale." action={<Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> New banner</Button>} /></Card>
      ) : (
        <div className="space-y-4">
          {items.map((b, i) => (
            <Card key={b._id} className={cn('overflow-hidden', !b.active && 'opacity-70')}>
              <div className="grid gap-0 lg:grid-cols-[1fr,300px]">
                <button onClick={() => setEdit(b)} className="relative h-[180px] overflow-hidden text-left [&_h2]:!text-2xl" aria-label={`Edit ${b.title}`}><BannerSlide b={b} /></button>
                <div className="flex flex-col gap-2 border-t border-paper-line p-4 text-sm dark:border-night-line lg:border-l lg:border-t-0">
                  <div className="flex items-center justify-between gap-2"><b className="line-clamp-1">{i + 1}. {b.title}</b>{status(b)}</div>
                  <p className="text-xs text-ink-muted">{b.layout === 'image' ? 'Full poster image' : `Text + ${b.image ? 'own picture' : b.product ? `product: ${b.product.name}` : 'no picture'}`}</p>
                  {(b.startsAt || b.endsAt) && <p className="flex items-center gap-1 text-xs text-ink-muted"><CalendarClock className="h-3.5 w-3.5" />{b.startsAt ? date(b.startsAt) : 'now'} → {b.endsAt ? date(b.endsAt) : 'no end'}</p>}
                  <p className="text-xs text-ink-muted">Last change by {b.updatedBy ?? '—'}</p>
                  <div className="mt-auto flex flex-wrap gap-1.5 pt-2">
                    <Button size="sm" variant="outline" onClick={() => setEdit(b)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
                    <Button size="sm" variant="ghost" aria-label={b.active ? 'Hide' : 'Show'} onClick={() => run(send({ path: `/admin/banners/${b._id}`, method: 'PATCH', body: { active: !b.active } }).unwrap(), b.active ? 'Banner hidden' : 'Banner is live')}>{b.active ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}{b.active ? 'Hide' : 'Show'}</Button>
                    <Button size="icon" variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" aria-label="Delete" className="ml-auto text-rose" onClick={() => confirm(`Delete the banner "${b.title}"?`) && run(send({ path: `/admin/banners/${b._id}`, method: 'DELETE' }).unwrap(), 'Banner deleted')}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
      <Editor open={adding || !!edit} initial={edit} onClose={() => { setEdit(null); setAdding(false); }} />
    </>
  );
}
