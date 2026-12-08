import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, X } from 'lucide-react';
import { Button, Empty, Pagination, Select } from '@shared/ui';
import { cn } from '@shared/cn';
import { useGetQuery, useMeQuery } from '../api';
import { ProductCard, CardSkeleton } from '../components/ProductCard';
import { CATS } from '../components/Header';

const SORTS = [['popular', 'Most popular'], ['rating', 'Top rated'], ['price_asc', 'Price: low to high'], ['price_desc', 'Price: high to low'], ['newest', 'Newest']];
const PRICES: [string, string, string][] = [['', '1999', 'Under ₹2,000'], ['2000', '4999', '₹2,000 – ₹5,000'], ['5000', '19999', '₹5,000 – ₹20,000'], ['20000', '49999', '₹20,000 – ₹50,000'], ['50000', '', 'Above ₹50,000']];

export default function Products() {
  const [sp, setSp] = useSearchParams();
  const [drawer, setDrawer] = useState(false);
  const params = Object.fromEntries(sp.entries());
  const { data, isFetching } = useGetQuery({ path: '/products', params: { ...params, limit: 12 } });
  const { data: facets } = useGetQuery({ path: '/products/facets' });
  const { data: me } = useMeQuery();
  const { data: wl } = useGetQuery({ path: '/me/wishlist' }, { skip: !me?.user });
  const wished = new Set((wl?.items ?? []).map((p: any) => p._id));
  const set = (patch: Record<string, string | undefined>) => {
    const n = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) { if (v) n.set(k, v); else n.delete(k); }
    if (!('page' in patch)) n.delete('page');
    setSp(n);
  };
  const brands = (sp.get('brand') ?? '').split(',').filter(Boolean);
  const toggleBrand = (b: string) => set({ brand: (brands.includes(b) ? brands.filter((x) => x !== b) : [...brands, b]).join(',') || undefined });
  const cat = CATS.find(([s]) => s === sp.get('category'));
  const title = sp.get('q') ? `Results for “${sp.get('q')}”` : cat ? cat[1] : 'All products';

  const filters = (
    <div className="space-y-7">
      <fieldset><legend className="mb-2 font-semibold">Category</legend>
        {CATS.map(([s, l]) => (
          <label key={s} className="flex cursor-pointer items-center gap-2 py-1 text-sm"><input type="radio" name="cat" checked={sp.get('category') === s} onChange={() => set({ category: s })} />{l}<span className="ml-auto text-xs text-ink-muted">{facets?.categories.find((c: any) => c.name === s)?.count}</span></label>
        ))}
        {sp.get('category') && <button className="mt-1 text-sm font-medium text-cobalt-600" onClick={() => set({ category: undefined })}>All categories</button>}
      </fieldset>
      <fieldset><legend className="mb-2 font-semibold">Price</legend>
        {PRICES.map(([min, max, l]) => (
          <label key={l} className="flex cursor-pointer items-center gap-2 py-1 text-sm"><input type="radio" name="price" checked={(sp.get('minPrice') ?? '') === min && (sp.get('maxPrice') ?? '') === max} onChange={() => set({ minPrice: min || undefined, maxPrice: max || undefined })} />{l}</label>
        ))}
      </fieldset>
      <fieldset><legend className="mb-2 font-semibold">Brand</legend>
        <div className="max-h-56 space-y-0.5 overflow-y-auto pr-1">
          {facets?.brands.map((b: any) => (
            <label key={b.name} className="flex cursor-pointer items-center gap-2 py-1 text-sm"><input type="checkbox" checked={brands.includes(b.name)} onChange={() => toggleBrand(b.name)} />{b.name}<span className="ml-auto text-xs text-ink-muted">{b.count}</span></label>
          ))}
        </div>
      </fieldset>
      <fieldset><legend className="mb-2 font-semibold">Rating</legend>
        {['4.5', '4', '3'].map((r) => <label key={r} className="flex cursor-pointer items-center gap-2 py-1 text-sm"><input type="radio" name="rating" checked={sp.get('minRating') === r} onChange={() => set({ minRating: r })} />{r}★ and up</label>)}
      </fieldset>
      <label className="flex cursor-pointer items-center gap-2 text-sm font-medium"><input type="checkbox" checked={sp.get('inStock') === 'true'} onChange={(e) => set({ inStock: e.target.checked ? 'true' : undefined })} /> Only in stock</label>
      <Button variant="outline" className="w-full justify-center" onClick={() => setSp(sp.get('q') ? { q: sp.get('q')! } : {})}>Clear all filters</Button>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-3xl font-bold sm:text-4xl">{title}</h1><p className="mt-1 text-sm text-ink-muted">{data ? `${data.total} products` : 'Loading…'}</p></div>
        <div className="flex gap-2">
          <Button variant="outline" className="lg:hidden" onClick={() => setDrawer(true)}><SlidersHorizontal className="h-4 w-4" /> Filters</Button>
          <Select aria-label="Sort by" value={sp.get('sort') ?? 'popular'} onChange={(e) => set({ sort: e.target.value })}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
        </div>
      </div>
      <div className="grid gap-8 lg:grid-cols-[230px,1fr]">
        <aside className="hidden lg:block">{filters}</aside>
        <div>
          <div className={cn('grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3', isFetching && 'opacity-60 transition-opacity')}>
            {!data ? Array.from({ length: 6 }).map((_, i) => <CardSkeleton key={i} />) : data.items.map((p: any) => <ProductCard key={p._id} p={p} wished={wished.has(p._id)} />)}
          </div>
          {data && !data.items.length && <Empty title="No products match" text="Try fewer filters or another word." action={<Button onClick={() => setSp({})}>Show all products</Button>} />}
          {data && <div className="mt-8 flex justify-center"><Pagination page={data.page} pages={data.pages} onPage={(p) => { set({ page: String(p) }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} /></div>}
        </div>
      </div>
      {drawer && (
        <div className="fixed inset-0 z-50 bg-ink/40 lg:hidden" onClick={() => setDrawer(false)}>
          <div className="absolute inset-y-0 right-0 w-80 max-w-full overflow-y-auto bg-white p-5 dark:bg-night-card" onClick={(e) => e.stopPropagation()}>
            <div className="mb-5 flex justify-between"><p className="font-display text-lg font-bold">Filters</p><button aria-label="Close filters" onClick={() => setDrawer(false)}><X className="h-5 w-5" /></button></div>
            {filters}
          </div>
        </div>
      )}
    </div>
  );
}
