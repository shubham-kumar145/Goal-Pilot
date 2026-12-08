import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Clock, RotateCcw, ShieldCheck, Smartphone, Store, Truck } from 'lucide-react';
import { BannerSlide, type BannerData } from '@shared/BannerSlide';
import { Button } from '@shared/ui';
import { cn } from '@shared/cn';
import { inr, offPct } from '@shared/format';
import { useGetQuery } from '../api';
import { ProductCard, CardSkeleton, img } from '../components/ProductCard';
import { CATS } from '../components/Header';
import { useMeQuery } from '../api';

// ---------- Ad posters (top carousel). Admin / Manager edit them in Admin > Store banners. ----------
const routerLink = (to: string, children: React.ReactNode, className?: string, tabIndex?: number) =>
  /^https?:/.test(to) ? <a href={to} className={className} tabIndex={tabIndex} target="_blank" rel="noreferrer">{children}</a> : <Link to={to} className={className} tabIndex={tabIndex}>{children}</Link>;

function PosterCarousel() {
  const { data } = useGetQuery({ path: '/banners' });
  const items: BannerData[] = data?.items ?? [];
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = items.length;
  useEffect(() => { if (paused || n < 2) return; const t = setInterval(() => setI((x) => (x + 1) % n), 5500); return () => clearInterval(t); }, [paused, n]);
  useEffect(() => { if (i >= n && n) setI(0); }, [i, n]);
  if (data && !n) return null; // the shop switched every banner off
  const go = (d: number) => setI((x) => (x + d + n) % n);
  return (
    <section aria-roledescription="carousel" aria-label="Offers" className="mx-auto max-w-7xl px-4 pt-4" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="relative h-[300px] overflow-hidden rounded-3xl bg-ink/5 dark:bg-white/5 sm:h-[340px]">
        {!data && <div className="absolute inset-0 animate-pulse" />}
        {items.map((b, k) => <BannerSlide key={b._id ?? k} b={b} active={k === i} link={routerLink} />)}
        {n > 1 && <>
          <button onClick={() => go(-1)} aria-label="Previous offer" className="absolute left-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/20 text-white backdrop-blur transition hover:bg-white/35 sm:grid"><ChevronLeft className="h-5 w-5" /></button>
          <button onClick={() => go(1)} aria-label="Next offer" className="absolute right-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/20 text-white backdrop-blur transition hover:bg-white/35 sm:grid"><ChevronRight className="h-5 w-5" /></button>
          <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-1.5">
            {items.map((b, k) => <button key={b._id ?? k} onClick={() => setI(k)} aria-label={`Offer ${k + 1}`} aria-current={k === i} className={cn('h-2 rounded-full bg-white transition-all', k === i ? 'w-7' : 'w-2 opacity-50 hover:opacity-80')} />)}
          </div>
        </>}
      </div>
    </section>
  );
}

// ---------- Deals of the day with a countdown to midnight ----------
function useCountdown() {
  const end = useMemo(() => { const d = new Date(); d.setHours(23, 59, 59, 999); return d.getTime(); }, []);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const s = Math.max(0, Math.floor((end - now) / 1000));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0'));
}

function Deals({ items }: { items: any[] }) {
  const [h, m, s] = useCountdown();
  const row = useRef<HTMLDivElement>(null);
  const scroll = (d: number) => row.current?.scrollBy({ left: d * row.current.clientWidth * 0.8, behavior: 'smooth' });
  return (
    <section className="mx-auto mt-10 max-w-7xl px-4">
      <div className="rounded-3xl border border-paper-line bg-white p-5 dark:border-night-line dark:bg-night-card sm:p-6">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h2 className="text-2xl font-bold">Deals of the day</h2>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-soft px-3 py-1 text-sm font-semibold text-rose dark:bg-rose/15"><Clock className="h-4 w-4" /> Ends in <span className="font-mono tabular-nums">{h}:{m}:{s}</span></span>
          <div className="ml-auto flex gap-2">
            <button onClick={() => scroll(-1)} aria-label="Scroll left" className="grid h-9 w-9 place-items-center rounded-full border border-paper-line hover:bg-ink/5 dark:border-night-line dark:hover:bg-white/5"><ChevronLeft className="h-4 w-4" /></button>
            <button onClick={() => scroll(1)} aria-label="Scroll right" className="grid h-9 w-9 place-items-center rounded-full border border-paper-line hover:bg-ink/5 dark:border-night-line dark:hover:bg-white/5"><ChevronRight className="h-4 w-4" /></button>
            <Link to="/products?sort=popular"><Button size="sm" variant="secondary">View all</Button></Link>
          </div>
        </div>
        <div ref={row} className="scroll-thin -mx-1 flex snap-x gap-4 overflow-x-auto px-1 pb-2">
          {(items.length ? items : Array.from({ length: 6 })).map((p: any, k: number) => p ? (
            <Link key={p._id} to={`/p/${p.slug}`} className="group w-44 shrink-0 snap-start sm:w-48">
              <div className="relative overflow-hidden rounded-2xl bg-paper dark:bg-night"><img src={img(p.images?.[0])} alt="" loading="lazy" className="aspect-square w-full object-cover transition duration-300 group-hover:scale-105" />
                <span className="absolute left-2 top-2 rounded-md bg-rose px-1.5 py-0.5 text-xs font-bold text-white">{offPct(p.price, p.mrp)}% off</span></div>
              <p className="mt-2 line-clamp-1 text-sm font-medium">{p.name}</p>
              <p className="text-sm"><b className="tabular-nums">{inr(p.price)}</b> <s className="text-xs text-ink-muted">{inr(p.mrp)}</s></p>
              {p.stock <= 10 && <div className="mt-1.5"><div className="h-1.5 overflow-hidden rounded-full bg-ink/10 dark:bg-white/10"><div className="h-full rounded-full bg-rose" style={{ width: `${Math.max(12, 100 - p.stock * 8)}%` }} /></div><p className="mt-0.5 text-[11px] text-rose">Only {p.stock} left</p></div>}
            </Link>
          ) : <div key={k} className="w-44 shrink-0 sm:w-48"><div className="aspect-square animate-pulse rounded-2xl bg-ink/5 dark:bg-white/5" /></div>)}
        </div>
      </div>
    </section>
  );
}

function Shelf({ title, text, params, link }: { title: string; text?: string; params: Record<string, unknown>; link: string }) {
  const { data } = useGetQuery({ path: '/products', params: { limit: 8, ...params } });
  return (
    <section className="mx-auto mt-14 max-w-7xl px-4">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div><h2 className="text-2xl font-bold sm:text-3xl">{title}</h2>{text && <p className="mt-1 text-ink-muted dark:text-white/60">{text}</p>}</div>
        <Link to={link} className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-cobalt-600 hover:underline">See all <ArrowRight className="h-4 w-4" /></Link>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
        {!data ? Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />) : data.items.slice(0, 8).map((p: any) => <ProductCard key={p._id} p={p} />)}
      </div>
    </section>
  );
}

const CAT_BG = ['from-violet-500 to-fuchsia-500', 'from-sky-500 to-indigo-500', 'from-orange-500 to-rose-500', 'from-emerald-500 to-teal-500', 'from-slate-600 to-indigo-600', 'from-slate-800 to-slate-600', 'from-pink-500 to-purple-500', 'from-amber-400 to-orange-500'];

export default function Home() {
  const { data: all } = useGetQuery({ path: '/products', params: { limit: 80, sort: 'popular' } });
  const items: any[] = all?.items ?? [];
  const deals = items.filter((p) => p.stock > 0 && offPct(p.price, p.mrp) >= 15).sort((a, b) => offPct(b.price, b.mrp) - offPct(a.price, a.mrp)).slice(0, 12);
  const brands = [...new Map(items.map((p) => [p.brand, p])).keys()].slice(0, 14);
  const minIn = (cat: string) => { const xs = items.filter((p) => p.category === cat); return xs.length ? Math.min(...xs.map((p) => p.price)) : null; };
  const maxOff = (cat: string) => Math.max(0, ...items.filter((p) => p.category === cat).map((p) => offPct(p.price, p.mrp)));
  // A real photo of the category: a top seller's picture (falls back to the drawn icon)
  const catPhoto = (cat: string, fallback: string, nth = 0) => items.filter((p) => p.category === cat && /^https?:/.test(p.images?.[0] ?? ""))[nth]?.images[0] ?? fallback;
  const { data: me } = useMeQuery();
  const recent = (me?.user?.prefs?.recent ?? []).map((r) => ({ _id: r.productId, name: r.name, slug: r.slug, price: r.price, mrp: r.mrp, images: r.image ? [r.image] : [], rating: r.rating ?? 0, reviewCount: r.reviewCount ?? 0, stock: r.stock ?? 0, brand: r.brand ?? '' }));
  return (
    <>
      <PosterCarousel />

      {/* Categories */}
      <section className="mx-auto mt-8 max-w-7xl px-4" aria-label="Shop by category">
        <div className="scroll-thin flex justify-between gap-4 overflow-x-auto pb-2">
          {CATS.map(([slug, label], i) => (
            <Link key={slug} to={`/products?category=${slug}`} className="group flex w-20 shrink-0 flex-col items-center sm:w-24">
              <div className={cn('grid h-20 w-20 place-items-center overflow-hidden rounded-full bg-gradient-to-br p-0.5 shadow-sm transition group-hover:-translate-y-1 group-hover:shadow-pop sm:h-24 sm:w-24', CAT_BG[i])}>
                <img src={img(catPhoto(slug, `/api/v1/img/${slug}/${(i % 3) + 1}.svg`))} alt="" className="h-full w-full rounded-full bg-white object-cover" />
              </div>
              <p className="mt-2 text-center text-sm font-semibold">{label}</p>
              {minIn(slug) !== null && <p className="text-[11px] text-ink-muted">from {inr(minIn(slug))}</p>}
            </Link>
          ))}
        </div>
      </section>

      <Deals items={deals} />

      {/* Promo banners */}
      <section className="mx-auto mt-10 grid max-w-7xl gap-4 px-4 md:grid-cols-3">
        {[
          { to: '/products?category=earbuds&sort=price_asc', k: 'Truly wireless', t: `Earbuds from ${minIn('earbuds') ? inr(minIn('earbuds')) : '₹999'}`, bg: 'bg-gradient-to-br from-sky-500 to-indigo-600', cat: 'earbuds' },
          { to: '/products?category=speakers&sort=popular', k: 'Loud & proud', t: `Speakers up to ${maxOff('speakers') || 50}% off`, bg: 'bg-gradient-to-br from-orange-500 to-rose-600', cat: 'speakers' },
          { to: '/products?category=smartwatches&sort=rating', k: 'Top rated', t: 'Smartwatches people love', bg: 'bg-gradient-to-br from-emerald-500 to-teal-700', cat: 'smartwatches' },
        ].map((b) => (
          <Link key={b.to} to={b.to} className={cn('group relative flex h-40 overflow-hidden rounded-2xl p-5 text-white', b.bg)}>
            <div className="relative z-10 flex flex-col">
              <span className="text-xs font-semibold uppercase tracking-wider text-white/80">{b.k}</span>
              <span className="mt-1 max-w-[60%] font-display text-2xl font-bold leading-tight">{b.t}</span>
              <span className="mt-auto inline-flex items-center gap-1 text-sm font-semibold">Shop now <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></span>
            </div>
            <img src={img(catPhoto(b.cat, `/api/v1/img/${b.cat}/2.svg`, 1))} alt="" className="absolute -bottom-6 -right-6 h-44 w-44 rotate-12 rounded-3xl object-cover opacity-90 shadow-xl transition group-hover:rotate-6" />
          </Link>
        ))}
      </section>

      <Shelf title="Best sellers" text="What most people are buying this month." params={{ sort: 'popular' }} link="/products?sort=popular" />

      {/* Brands */}
      {brands.length > 0 && (
        <section className="mx-auto mt-14 max-w-7xl px-4">
          <h2 className="mb-4 text-2xl font-bold">Shop by brand</h2>
          <div className="flex flex-wrap gap-2.5">
            {brands.map((b) => <Link key={b} to={`/products?brand=${encodeURIComponent(b)}`} className="rounded-full border border-paper-line bg-white px-4 py-2 text-sm font-semibold transition hover:-translate-y-0.5 hover:border-ink/30 hover:shadow-sm dark:border-night-line dark:bg-night-card">{b}</Link>)}
          </div>
        </section>
      )}

      <section className="mx-auto mt-14 max-w-7xl px-4">
        <div className="grid gap-px overflow-hidden rounded-card border border-paper-line bg-paper-line dark:border-night-line dark:bg-night-line sm:grid-cols-2 lg:grid-cols-4">
          {[[Truck, 'Free delivery above ₹999', '2–5 days across India'], [RotateCcw, '7-day returns', 'For damaged or faulty items'], [ShieldCheck, 'Brand warranty', 'Usually 1 year on electronics'], [Smartphone, 'UPI, cards, netbanking', 'Failed payment? Money is never taken']].map(([Icon, t, s]: any) => (
            <div key={t} className="flex items-start gap-3 bg-white p-5 dark:bg-night-card"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-cobalt-50 text-cobalt-500 dark:bg-cobalt-500/15"><Icon className="h-5 w-5" /></span><div><p className="font-semibold">{t}</p><p className="text-sm text-ink-muted dark:text-white/60">{s}</p></div></div>
          ))}
        </div>
      </section>

      <Shelf title="Top rated" text="4 stars and up from real buyers." params={{ sort: 'rating', minRating: 4 }} link="/products?sort=rating&minRating=4" />
      <Shelf title="Under ₹1,999" text="Small price, big upgrade." params={{ maxPrice: 1999, sort: 'popular' }} link="/products?maxPrice=1999" />

      {recent.length > 0 && (
        <section className="mx-auto mt-14 max-w-7xl px-4">
          <h2 className="mb-5 text-2xl font-bold">You looked at</h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">{recent.slice(0, 4).map((p: any) => <ProductCard key={p._id} p={p} />)}</div>
        </section>
      )}

      <section className="mx-auto mt-14 max-w-7xl px-4">
        <div className="relative flex flex-col items-start justify-between gap-5 overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-700 to-emerald-900 p-8 text-white sm:flex-row sm:items-center">
          <div className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-white/10" />
          <div className="relative"><h2 className="flex items-center gap-2 text-2xl font-bold"><Store className="h-6 w-6" /> Have gadgets to sell?</h2><p className="mt-1 text-white/80">List your products on GoalPilot and reach shoppers across India. 10% fee, no monthly cost.</p></div>
          <Link to="/sell" className="relative"><Button size="lg" className="bg-white text-emerald-700 hover:bg-emerald-50">Become a seller</Button></Link>
        </div>
      </section>
    </>
  );
}
