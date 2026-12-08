import { Link } from 'react-router-dom';
import { Heart, ShoppingCart } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, PriceTag, Stars } from '@shared/ui';
import { cn } from '@shared/cn';
import { API_ORIGIN } from '@shared/api';
import { useCart } from '../lib/cart';
import { useMeQuery, useSendMutation } from '../api';

export const img = (src?: string) => (src?.startsWith('/api') ? `${API_ORIGIN}${src}` : src);

export function ProductCard({ p, wished }: { p: any; wished?: boolean }) {
  const { add } = useCart();
  const { data: me } = useMeQuery();
  const [send] = useSendMutation();
  const wish = async () => {
    if (!me?.user) return toast.error('Log in to save items to your wishlist');
    await send({ path: `/me/wishlist/${p._id}`, method: wished ? 'DELETE' : 'POST' });
    toast.success(wished ? 'Removed from wishlist' : 'Saved to wishlist');
  };
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-card border border-paper-line bg-white transition hover:border-ink/20 dark:border-night-line dark:bg-night-card">
      <Link to={`/p/${p.slug}`} className="relative block aspect-square overflow-hidden bg-paper dark:bg-night">
        <img src={img(p.images?.[0])} alt={p.name} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
        {p.stock === 0 && <span className="absolute inset-0 grid place-items-center bg-white/70 font-semibold text-ink dark:bg-night/70 dark:text-white">Out of stock</span>}
        {p.stock > 0 && p.stock <= 5 && <Badge tone="red" className="absolute left-2.5 top-2.5">Only {p.stock} left</Badge>}
        {p.saleEndsAt && <Badge tone="yellow" className="absolute left-2.5 top-2.5">Sale</Badge>}
      </Link>
      <button onClick={wish} aria-label={wished ? 'Remove from wishlist' : 'Save to wishlist'} className="absolute right-2.5 top-2.5 z-10 rounded-full bg-white/90 p-2 shadow-sm dark:bg-night-card/90">
        <Heart className={cn('h-4 w-4', wished ? 'fill-rose text-rose' : 'text-ink-muted')} />
      </button>
      <div className="flex flex-1 flex-col gap-2 p-3.5">
        <p className="text-xs font-medium text-ink-muted dark:text-white/50">{p.brand}</p>
        <Link to={`/p/${p.slug}`} className="line-clamp-2 min-h-[2.6em] font-semibold leading-snug hover:text-cobalt-600">{p.name}</Link>
        <Stars value={p.rating} count={p.reviewCount} />
        <div className="mt-auto flex items-end justify-between gap-2 pt-1">
          <PriceTag price={p.price} mrp={p.mrp} size="sm" />
          <button onClick={() => add(p)} disabled={p.stock === 0} aria-label={`Add ${p.name} to cart`} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-white transition hover:bg-cobalt-500 disabled:opacity-30 dark:bg-white dark:text-ink">
            <ShoppingCart className="h-4 w-4" />
          </button>
        </div>
      </div>
    </article>
  );
}

export const CardSkeleton = () => (
  <div className="overflow-hidden rounded-card border border-paper-line bg-white dark:border-night-line dark:bg-night-card">
    <div className="aspect-square animate-pulse bg-ink/5 dark:bg-white/5" />
    <div className="space-y-2 p-3.5"><div className="h-3 w-16 animate-pulse rounded bg-ink/5" /><div className="h-4 w-full animate-pulse rounded bg-ink/5" /><div className="h-6 w-24 animate-pulse rounded bg-ink/5" /></div>
  </div>
);
