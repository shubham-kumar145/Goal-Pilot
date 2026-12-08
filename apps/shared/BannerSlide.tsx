// One store banner (top carousel). Used by the store AND by the admin editor's live preview, so they always match.
import type { ReactNode } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { cn } from './cn';
import { imgSrc } from './api';
import { inr, offPct } from './format';
import { PriceTag } from './ui';

export const BANNER_THEME: Record<string, { bg: string; button: string; label: string; swatch: string }> = {
  violet: { label: 'Violet', bg: 'from-[#2B1B6B] via-[#4C2BB8] to-[#7B5CFF]', button: 'bg-tag text-ink', swatch: '#4C2BB8' },
  emerald: { label: 'Emerald', bg: 'from-[#063B33] via-[#0B7A64] to-[#12B886]', button: 'bg-white text-[#0B5A4B]', swatch: '#0B7A64' },
  midnight: { label: 'Midnight', bg: 'from-[#14162B] via-[#1F2A5A] to-[#2F5BFF]', button: 'bg-tag text-ink', swatch: '#1F2A5A' },
  sunset: { label: 'Sunset', bg: 'from-[#5A1A0B] via-[#C2410C] to-[#F76707]', button: 'bg-white text-[#9A3412]', swatch: '#C2410C' },
  rose: { label: 'Rose', bg: 'from-[#5B0B2E] via-[#BE185D] to-[#F472B6]', button: 'bg-white text-[#9D174D]', swatch: '#BE185D' },
  ocean: { label: 'Ocean', bg: 'from-[#0B3B5B] via-[#0369A1] to-[#38BDF8]', button: 'bg-tag text-ink', swatch: '#0369A1' },
  gold: { label: 'Gold', bg: 'from-[#5A3A00] via-[#B7791F] to-[#F6C344]', button: 'bg-ink text-white', swatch: '#B7791F' },
  graphite: { label: 'Graphite', bg: 'from-[#0E0F12] via-[#2A2D35] to-[#4B5060]', button: 'bg-tag text-ink', swatch: '#2A2D35' },
};

export interface BannerData {
  _id?: string; kicker?: string; title: string; text?: string; buttonText?: string; link?: string; theme?: string; layout?: 'split' | 'image';
  image?: string; category?: string; product?: { name: string; slug: string; price: number; mrp: number; image?: string } | null; fromPrice?: number | null;
}

type LinkFn = (to: string, children: ReactNode, className?: string, tabIndex?: number) => ReactNode;
const plain: LinkFn = (_to, children, className) => <span className={className}>{children}</span>;

export function BannerSlide({ b, active = true, link = plain }: { b: BannerData; active?: boolean; link?: LinkFn }) {
  const t = BANNER_THEME[b.theme ?? 'violet'] ?? BANNER_THEME.violet;
  const to = b.link || (b.product ? `/p/${b.product.slug}` : '/products');
  const tab = active ? 0 : -1;
  const shell = cn('absolute inset-0 transition-opacity duration-700', active ? 'opacity-100' : 'pointer-events-none opacity-0');

  // Full poster image made by the shop (text is inside the picture)
  if (b.layout === 'image' && b.image) {
    return (
      <div className={shell} aria-hidden={!active}>
        {link(to, <img src={imgSrc(b.image)} alt={b.title} className="h-full w-full object-cover" />, 'block h-full w-full', tab)}
      </div>
    );
  }

  const pic = b.image ? imgSrc(b.image) : b.product?.image ? imgSrc(b.product.image) : '';
  const off = b.product ? offPct(b.product.price, b.product.mrp) : 0;
  return (
    <div className={cn(shell, 'bg-gradient-to-br', t.bg)} aria-hidden={!active}>
      <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10 blur-2xl" />
      <div className="absolute -bottom-32 left-1/3 h-80 w-80 rounded-full bg-black/20 blur-3xl" />
      {/* px-16 leaves room for the arrows so they never cover the text */}
      <div className="relative mx-auto grid h-full max-w-7xl items-center gap-6 px-8 sm:px-16 md:grid-cols-[1.15fr,1fr]">
        <div className="min-w-0 text-white">
          {b.kicker && <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider backdrop-blur"><Sparkles className="h-3.5 w-3.5" /> {b.kicker}</span>}
          <h2 className="mt-3 line-clamp-2 font-display text-3xl font-extrabold leading-[1.02] sm:text-5xl">{b.title}</h2>
          {b.text && <p className="mt-3 line-clamp-2 max-w-md text-sm text-white/80 sm:text-base">{b.text}</p>}
          {b.fromPrice ? <p className="mt-3 text-sm text-white/90">Starting at <b className="font-display text-2xl">{inr(b.fromPrice)}</b></p> : null}
          <div className="mt-5 flex flex-wrap items-center gap-4">
            {link(to, <>{b.buttonText || 'Shop now'} <ArrowRight className="h-4 w-4" /></>, cn('inline-flex h-12 items-center gap-2 rounded-field px-6 font-semibold shadow-lg hover:brightness-95', t.button), tab)}
            {b.product && !b.image && link(`/p/${b.product.slug}`, <>See {b.product.name.split(' ').slice(0, 3).join(' ')} →</>, 'hidden text-sm font-semibold text-white underline-offset-4 hover:underline sm:inline', tab)}
          </div>
        </div>
        {pic && (
          <div className="relative hidden justify-center md:flex">
            {link(b.product && !b.image ? `/p/${b.product.slug}` : to, <img src={pic} alt={b.product?.name ?? b.title} className="aspect-[4/3.4] w-full object-cover" />, 'relative block w-[300px] rotate-2 overflow-hidden rounded-[28px] border-4 border-white/20 shadow-2xl transition hover:rotate-0 lg:w-[340px]', -1)}
            {b.product && <div className="absolute -bottom-3 left-6 -rotate-3"><PriceTag price={b.product.price} size="lg" /></div>}
            {off > 0 && <span className="absolute -right-2 top-4 grid h-20 w-20 rotate-12 place-items-center rounded-full bg-rose text-center font-display text-lg font-extrabold leading-none text-white shadow-lg">{off}%<br /><span className="text-xs font-semibold">OFF</span></span>}
          </div>
        )}
      </div>
    </div>
  );
}
