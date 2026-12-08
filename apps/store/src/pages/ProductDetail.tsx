import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BadgeCheck, Check, ChevronRight, Heart, Home, MapPin, Minus, Plus, RotateCcw, Share2, ShieldCheck, ShoppingCart, Star, Store, Truck, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, Empty, Skeleton, Stars, Textarea } from '@shared/ui';
import { cn } from '@shared/cn';
import { date, inr, offPct } from '@shared/format';
import { errMsg } from '@shared/api';
import { useGetQuery, useMeQuery, useSendMutation } from '../api';
import { useCart } from '../lib/cart';
import { ProductCard, img } from '../components/ProductCard';

const LABEL: Record<string, string> = { batteryHours: 'Battery (hours)', batteryDays: 'Battery (days)', batteryMah: 'Battery (mAh)', driverMm: 'Driver (mm)', anc: 'Noise cancelling', bluetooth: 'Bluetooth', weightG: 'Weight (g)', ipRating: 'Water resistance', latencyMs: 'Latency (ms)', watts: 'Output (W)', displayIn: 'Display (inch)', gps: 'GPS', waterproof: 'Waterproof', calling: 'Bluetooth calling', ramGb: 'RAM (GB)', storageGb: 'Storage (GB)', cameraMp: 'Camera (MP)', cpu: 'Processor', weightKg: 'Weight (kg)', gpu: 'Graphics', pen: 'Stylus support', cellular: 'Cellular', capacityMah: 'Capacity (mAh)', outputW: 'Output (W)', ports: 'Ports', gan: 'GaN', lengthM: 'Length (m)', braided: 'Braided', dpi: 'DPI', wireless: 'Wireless', batteryMonths: 'Battery (months)', multiDevice: 'Devices', capacityGb: 'Capacity (GB)', speedMBps: 'Speed (MB/s)', material: 'Material', adjustable: 'Adjustable', maxInch: 'Fits up to (inch)', colour: 'Colour' };
// Short, human highlight lines from the specs
const HIGHLIGHT: Record<string, (v: any) => string | null> = {
  batteryHours: (v) => `Up to ${v} hours of battery`, batteryDays: (v) => `Up to ${v} days of battery`, batteryMah: (v) => `${v} mAh battery`,
  anc: (v) => (v ? 'Active noise cancellation' : null), driverMm: (v) => `${v} mm drivers for rich sound`, bluetooth: (v) => `Bluetooth ${v}`,
  ipRating: (v) => `${v} water and sweat resistant`, watts: (v) => `${v} W powerful output`, displayIn: (v) => `${v}" display`,
  gps: (v) => (v ? 'Built-in GPS' : null), calling: (v) => (v ? 'Bluetooth calling' : null), ramGb: (v) => `${v} GB RAM`, storageGb: (v) => `${v} GB storage`,
  cameraMp: (v) => `${v} MP camera`, cpu: (v) => `${v} processor`, capacityMah: (v) => `${v} mAh capacity`, outputW: (v) => `${v} W fast charging`,
  gan: (v) => (v ? 'GaN: small and cool-running' : null), latencyMs: (v) => `${v} ms low-latency mode`, weightG: (v) => `Light: just ${v} g`,
};
const val = (v: unknown) => (v === true ? 'Yes' : v === false ? 'No' : String(v));
const deliveryDate = (pin: string) => {
  // Metro pincodes (Delhi, Mumbai, Bengaluru, Chennai, Kolkata, Hyderabad) get it a day sooner
  const metro = /^(11|40|56|60|70|50)/.test(pin);
  const d = new Date(); d.setDate(d.getDate() + (metro ? 2 : 4));
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
};

export default function ProductDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { data, isError } = useGetQuery({ path: `/products/${slug}` });
  const p = data?.product;
  const { data: sim } = useGetQuery({ path: `/products/${p?._id}/similar` }, { skip: !p });
  const { data: also } = useGetQuery({ path: `/products/${p?._id}/also-bought` }, { skip: !p });
  const { data: me } = useMeQuery();
  const [send, { isLoading }] = useSendMutation();
  const { add } = useCart();
  const [imgIdx, setImgIdx] = useState(0);
  const [qty, setQty] = useState(1);
  const [rating, setRating] = useState(5);
  const [text, setText] = useState('');
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const { data: meData } = useMeQuery();
  const savedPin = meData?.user?.prefs?.pincode ?? '';
  const [pin, setPin] = useState('');
  const [pinOk, setPinOk] = useState(false);
  useEffect(() => { if (/^\d{6}$/.test(savedPin)) { setPin(savedPin); setPinOk(true); } }, [savedPin]);
  const [buying, setBuying] = useState(false);
  useEffect(() => { if (p) { if (meData?.user) send({ path: '/auth/me/prefs', method: 'PATCH', body: { viewed: { productId: p._id, name: p.name, slug: p.slug, price: p.price, mrp: p.mrp, image: p.images?.[0], rating: p.rating, reviewCount: p.reviewCount, stock: p.stock, brand: p.brand } } }); document.title = `${p.name} · GoalPilot Gadgets`; setImgIdx(0); setQty(1); } }, [p]);

  if (isError) return <Empty title="Product not found" text="It may have been removed." action={<Link to="/products"><Button>Browse products</Button></Link>} />;
  if (!p) return <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 md:grid-cols-2"><Skeleton className="aspect-square" /><Skeleton className="h-96" /></div>;
  const reviews: any[] = data.reviews;
  const dist = [5, 4, 3, 2, 1].map((r) => ({ r, n: reviews.filter((x) => x.rating === r).length }));
  const off = offPct(p.price, p.mrp);
  const highlights = Object.entries(p.specs ?? {}).map(([k, v]) => HIGHLIGHT[k]?.(v)).filter(Boolean).slice(0, 5) as string[];
  const out = p.stock === 0;
  const review = async () => {
    try { await send({ path: `/products/${p._id}/reviews`, body: { rating, text } }).unwrap(); toast.success('Thanks for your review!'); setText(''); } catch (e) { toast.error(errMsg(e)); }
  };
  const wish = async () => { if (!me?.user) return toast.error('Log in to use your wishlist'); await send({ path: `/me/wishlist/${p._id}` }); toast.success('Saved to wishlist'); };
  const share = async () => {
    const url = window.location.href;
    try { if (navigator.share) await navigator.share({ title: p.name, url }); else { await navigator.clipboard.writeText(url); toast.success('Link copied'); } } catch { /* cancelled */ }
  };
  // Buy now = put it in the cart and go straight to checkout (login is asked there if needed)
  const buyNow = async () => {
    setBuying(true);
    try { await add(p, qty); navigate('/checkout'); } finally { setBuying(false); }
  };
  const checkPin = (e: React.FormEvent) => { e.preventDefault(); if (/^\d{6}$/.test(pin)) { setPinOk(true); if (meData?.user) send({ path: '/auth/me/prefs', method: 'PATCH', body: { pincode: pin } }); } else toast.error('Enter a 6-digit pincode'); };
  const ratingTone = p.rating >= 4 ? 'bg-mint' : p.rating >= 3 ? 'bg-amber' : 'bg-rose';

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-5 md:pb-10">
      <nav className="mb-5 flex flex-wrap items-center gap-1 text-sm text-ink-muted" aria-label="Breadcrumb">
        <Link to="/" className="flex items-center gap-1 rounded-full px-2 py-1 hover:bg-ink/5 hover:text-ink dark:hover:bg-white/5 dark:hover:text-white"><Home className="h-3.5 w-3.5" /> Home</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link to={`/products?category=${p.category}`} className="rounded-full px-2 py-1 capitalize hover:bg-ink/5 hover:text-ink dark:hover:bg-white/5 dark:hover:text-white">{p.category}</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link to={`/products?brand=${encodeURIComponent(p.brand)}`} className="rounded-full px-2 py-1 hover:bg-ink/5 hover:text-ink dark:hover:bg-white/5 dark:hover:text-white">{p.brand}</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="line-clamp-1 px-2 font-medium text-ink dark:text-white">{p.name}</span>
      </nav>

      <div className="grid gap-8 md:grid-cols-[1.05fr,1fr] lg:gap-12">
        {/* Gallery */}
        <div className="md:sticky md:top-36 md:self-start">
          <div className="flex gap-3">
            <div className="hidden flex-col gap-2.5 sm:flex">
              {p.images?.map((src: string, i: number) => (
                <button key={src + i} onMouseEnter={() => setImgIdx(i)} onClick={() => setImgIdx(i)} aria-label={`Picture ${i + 1}`} className={cn('overflow-hidden rounded-xl border-2 transition', i === imgIdx ? 'border-cobalt-500' : 'border-paper-line opacity-70 hover:opacity-100 dark:border-night-line')}><img src={img(src)} alt="" className="h-16 w-16 object-cover" /></button>
              ))}
            </div>
            <div className="relative flex-1 overflow-hidden rounded-2xl border border-paper-line bg-white dark:border-night-line dark:bg-night-card"
              onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 }); }}
              onMouseLeave={() => setZoom(null)}>
              <img src={img(p.images?.[imgIdx])} alt={p.name} className="aspect-square w-full object-cover transition-transform duration-200" style={zoom ? { transform: 'scale(1.8)', transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined} />
              <div className="absolute left-3 top-3 flex flex-col gap-1.5">
                {off >= 10 && <Badge tone="green" className="shadow-sm">{off}% off</Badge>}
                {p.soldCount >= 50 && <Badge tone="yellow" className="shadow-sm">Bestseller</Badge>}
                {p.saleEndsAt && <Badge tone="red" className="shadow-sm">Sale ends {date(p.saleEndsAt)}</Badge>}
              </div>
              <div className="absolute right-3 top-3 flex flex-col gap-2">
                <button onClick={wish} aria-label="Save to wishlist" className="grid h-10 w-10 place-items-center rounded-full bg-white/95 shadow-sm transition hover:scale-105 dark:bg-night-card"><Heart className="h-5 w-5" /></button>
                <button onClick={share} aria-label="Share" className="grid h-10 w-10 place-items-center rounded-full bg-white/95 shadow-sm transition hover:scale-105 dark:bg-night-card"><Share2 className="h-5 w-5" /></button>
              </div>
            </div>
          </div>
          <div className="mt-3 flex gap-2 sm:hidden">
            {p.images?.map((src: string, i: number) => <button key={src + i} onClick={() => setImgIdx(i)} aria-label={`Picture ${i + 1}`} className={cn('h-2 rounded-full transition-all', i === imgIdx ? 'w-6 bg-cobalt-500' : 'w-2 bg-ink/20 dark:bg-white/20')} />)}
          </div>
          {/* Desktop buttons under the picture, like big stores */}
          <div className="mt-4 hidden grid-cols-2 gap-3 md:grid">
            <Button size="lg" variant="outline" className="justify-center border-2" onClick={() => add(p, qty)} disabled={out}><ShoppingCart className="h-5 w-5" /> Add to cart</Button>
            <Button size="lg" className="justify-center bg-tag text-ink hover:bg-tag-deep" onClick={buyNow} loading={buying} disabled={out}><Zap className="h-5 w-5" /> Buy now</Button>
          </div>
        </div>

        {/* Details */}
        <div>
          <Link to={`/products?brand=${encodeURIComponent(p.brand)}`} className="text-sm font-semibold text-cobalt-600 hover:underline">Visit the {p.brand} store</Link>
          <h1 className="mt-1 text-2xl font-bold leading-tight sm:text-[32px]">{p.name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <a href="#reviews" className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold text-white', ratingTone)}>{p.rating} <Star className="h-3.5 w-3.5 fill-white" /></a>
            <a href="#reviews" className="text-ink-muted hover:underline">{p.reviewCount} ratings & reviews</a>
            <span className="text-ink-muted">· {p.soldCount}+ bought</span>
          </div>

          <div className="mt-5 rounded-card border border-paper-line bg-white p-5 dark:border-night-line dark:bg-night-card">
            {off > 0 && <p className="mb-1 text-sm font-semibold text-mint">Special price</p>}
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="font-display text-4xl font-bold tabular-nums">{inr(p.price)}</span>
              {off > 0 && <><s className="text-lg text-ink-muted tabular-nums">{inr(p.mrp)}</s><span className="text-lg font-bold text-mint">{off}% off</span></>}
            </div>
            <p className="mt-1 text-xs text-ink-muted">Inclusive of all taxes{off > 0 ? ` · You save ${inr(p.mrp - p.price)}` : ''}</p>
            <div className="mt-3">{out ? <Badge tone="red">Out of stock</Badge> : p.stock <= 5 ? <Badge tone="amber">Hurry, only {p.stock} left</Badge> : <Badge tone="green"><Check className="h-3 w-3" /> In stock</Badge>}</div>
          </div>

          {highlights.length > 0 && (
            <div className="mt-5">
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-muted">Highlights</h2>
              <ul className="grid gap-1.5 sm:grid-cols-2">{highlights.map((h) => <li key={h} className="flex items-start gap-2 text-sm"><BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-cobalt-500" />{h}</li>)}</ul>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <div className="flex items-center rounded-full border border-paper-line bg-white dark:border-night-line dark:bg-night-card" role="group" aria-label="Quantity">
              <button aria-label="Less" className="p-3 disabled:opacity-30" disabled={qty <= 1} onClick={() => setQty((q) => Math.max(1, q - 1))}><Minus className="h-4 w-4" /></button>
              <span className="w-8 text-center font-semibold tabular-nums">{qty}</span>
              <button aria-label="More" className="p-3 disabled:opacity-30" disabled={qty >= Math.min(10, p.stock)} onClick={() => setQty((q) => Math.min(Math.min(10, p.stock), q + 1))}><Plus className="h-4 w-4" /></button>
            </div>
            <Button size="lg" variant="outline" className="md:hidden" onClick={() => add(p, qty)} disabled={out}><ShoppingCart className="h-5 w-5" /> Add to cart</Button>
            <span className="text-sm text-ink-muted">{qty > 1 ? `${qty} × ${inr(p.price)} = ${inr(qty * p.price)}` : 'Max 10 per order'}</span>
          </div>

          {/* Delivery */}
          <div className="mt-6 rounded-card border border-paper-line p-4 dark:border-night-line">
            <form onSubmit={checkPin} className="flex items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0 text-cobalt-500" />
              <input value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, '').slice(0, 6)); setPinOk(false); }} inputMode="numeric" aria-label="Delivery pincode" placeholder="Enter delivery pincode"
                className="h-9 w-40 border-b border-paper-line bg-transparent text-sm font-medium outline-none focus:border-cobalt-500 dark:border-night-line" />
              <button type="submit" className="text-sm font-semibold text-cobalt-600">Check</button>
            </form>
            <p className="mt-2 flex items-center gap-2 text-sm"><Truck className="h-4 w-4 text-ink-muted" />
              {pinOk ? <span>Delivery by <b>{deliveryDate(pin)}</b> · {p.price >= 999 ? <b className="text-mint">Free</b> : '₹49'}</span> : <span className="text-ink-muted">{p.price >= 999 ? 'Free delivery' : 'Delivery ₹49 (free above ₹999)'} in 2–5 days</span>}
            </p>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
            {[[RotateCcw, '7-day returns'], [ShieldCheck, 'Brand warranty'], [BadgeCheck, '100% genuine']].map(([Icon, t]: any) => (
              <div key={t} className="flex flex-col items-center gap-1.5 rounded-field bg-paper p-3 dark:bg-night-soft"><Icon className="h-5 w-5 text-cobalt-500" />{t}</div>
            ))}
          </div>

          <div className="mt-4 flex items-center gap-3 rounded-card border border-paper-line p-4 text-sm dark:border-night-line">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15"><Store className="h-5 w-5" /></span>
            <span className="flex-1">Sold by <b>{p.sellerName ?? 'GoalPilot Retail'}</b><span className="block text-xs text-ink-muted">Ships from India · GST invoice included</span></span>
          </div>

          {p.description && (
            <div className="mt-6">
              <h2 className="mb-2 text-lg font-bold">About this product</h2>
              <p className="leading-relaxed text-ink-soft dark:text-white/75">{p.description}</p>
            </div>
          )}
        </div>
      </div>

      <section className="mt-14 grid gap-8 lg:grid-cols-[1fr,1.2fr]">
        <div>
          <h2 className="mb-4 text-2xl font-bold">Specifications</h2>
          <Card className="overflow-hidden">
            <table className="w-full text-sm"><tbody className="divide-y divide-paper-line dark:divide-night-line">
              <tr><td className="w-1/2 bg-paper/60 px-4 py-2.5 text-ink-muted dark:bg-night-soft">Brand</td><td className="px-4 py-2.5 font-medium">{p.brand}</td></tr>
              <tr><td className="bg-paper/60 px-4 py-2.5 text-ink-muted dark:bg-night-soft">Category</td><td className="px-4 py-2.5 font-medium capitalize">{p.category}</td></tr>
              {Object.entries(p.specs ?? {}).map(([k, v]) => <tr key={k}><td className="bg-paper/60 px-4 py-2.5 text-ink-muted dark:bg-night-soft">{LABEL[k] ?? k}</td><td className="px-4 py-2.5 font-medium">{val(v)}</td></tr>)}
            </tbody></table>
          </Card>
        </div>
        <div id="reviews" className="scroll-mt-36">
          <h2 className="mb-4 text-2xl font-bold">Ratings & reviews</h2>
          <div className="mb-5 flex items-center gap-6 rounded-card border border-paper-line p-4 dark:border-night-line">
            <div className="text-center"><p className="font-display text-5xl font-bold">{p.rating}</p><Stars value={p.rating} /><p className="mt-0.5 text-xs text-ink-muted">{p.reviewCount} reviews</p></div>
            <div className="flex-1 space-y-1">{dist.map((d) => <div key={d.r} className="flex items-center gap-2 text-xs"><span className="w-6">{d.r}★</span><div className="h-2 flex-1 overflow-hidden rounded-full bg-ink/10 dark:bg-white/10"><div className={cn('h-full', d.r >= 4 ? 'bg-mint' : d.r === 3 ? 'bg-tag' : 'bg-rose')} style={{ width: `${reviews.length ? (d.n / reviews.length) * 100 : 0}%` }} /></div><span className="w-6 text-right text-ink-muted">{d.n}</span></div>)}</div>
          </div>
          {me?.user ? (
            <Card className="mb-5 p-4">
              <p className="mb-2 text-sm font-semibold">Write a review</p>
              <div className="mb-2 flex gap-1" role="radiogroup" aria-label="Your rating">{[1, 2, 3, 4, 5].map((r) => <button key={r} role="radio" aria-checked={rating === r} aria-label={`${r} stars`} onClick={() => setRating(r)} className={cn('text-2xl', r <= rating ? 'text-tag-deep' : 'text-ink/20 dark:text-white/20')}>★</button>)}</div>
              <Textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="What did you like or not like?" />
              <Button className="mt-2" size="sm" onClick={review} loading={isLoading} disabled={text.length < 3}>Post review</Button>
            </Card>
          ) : <p className="mb-5 text-sm text-ink-muted"><Link to="/login" className="font-semibold text-cobalt-600">Log in</Link> to write a review.</p>}
          <ul className="space-y-4">
            {reviews.length === 0 && <li className="text-sm text-ink-muted">No reviews yet. Be the first!</li>}
            {reviews.slice(0, 10).map((r) => (
              <li key={r._id} className="border-b border-paper-line pb-4 dark:border-night-line">
                <div className="flex items-center gap-2"><span className={cn('inline-flex items-center gap-0.5 rounded px-1.5 text-xs font-semibold text-white', r.rating >= 4 ? 'bg-mint' : r.rating === 3 ? 'bg-amber' : 'bg-rose')}>{r.rating}<Star className="h-3 w-3 fill-white" /></span><b className="text-sm">{r.userName}</b><span className="text-xs text-ink-muted">{date(r.createdAt)}</span></div>
                <p className="mt-1.5 text-sm">{r.text}</p>
                {r.reply && <p className="mt-2 rounded-field bg-cobalt-50 p-2.5 text-sm dark:bg-cobalt-500/10"><b>Store reply:</b> {r.reply}</p>}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {!!also?.items?.length && <section className="mt-14"><h2 className="mb-5 text-2xl font-bold">Customers also bought</h2><div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">{also.items.slice(0, 4).map((x: any) => <ProductCard key={x._id} p={x} />)}</div></section>}
      {!!sim?.items?.length && <section className="mt-14"><h2 className="mb-5 text-2xl font-bold">Similar {p.category} near {inr(p.price)}</h2><div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">{sim.items.slice(0, 4).map((x: any) => <ProductCard key={x._id} p={x} />)}</div></section>}

      {/* Mobile: price + buttons always at hand */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t border-paper-line bg-white/95 p-3 backdrop-blur dark:border-night-line dark:bg-night-card/95 md:hidden">
        <div className="mr-auto"><p className="font-display text-lg font-bold leading-none tabular-nums">{inr(p.price)}</p>{off > 0 && <p className="text-xs text-mint">{off}% off</p>}</div>
        <Button variant="outline" onClick={() => add(p, qty)} disabled={out} aria-label="Add to cart"><ShoppingCart className="h-4 w-4" /></Button>
        <Button className="bg-tag text-ink hover:bg-tag-deep" onClick={buyNow} loading={buying} disabled={out}><Zap className="h-4 w-4" /> Buy now</Button>
      </div>
    </div>
  );
}
