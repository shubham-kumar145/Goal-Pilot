// Small shadcn-style UI kit shared by store and admin (Tailwind only, no extra deps).
import { forwardRef, useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Star, X } from 'lucide-react';
import { cn } from './cn';
import { inr, offPct } from './format';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success' | 'outline' | 'seller';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-cobalt-500 text-white hover:bg-cobalt-600 shadow-sm',
  secondary: 'bg-ink text-white hover:bg-ink-soft dark:bg-white dark:text-ink dark:hover:bg-paper',
  ghost: 'hover:bg-ink/5 dark:hover:bg-white/10 text-ink dark:text-white',
  outline: 'border border-paper-line dark:border-night-line bg-white dark:bg-night-card hover:border-cobalt-400 text-ink dark:text-white',
  danger: 'bg-rose text-white hover:brightness-95',
  success: 'bg-mint text-white hover:brightness-95',
  seller: 'bg-emerald-500 text-white hover:bg-emerald-600 shadow-sm',
};
const SIZES = { sm: 'h-8 px-3 text-sm gap-1.5', md: 'h-10 px-4 text-sm gap-2', lg: 'h-12 px-6 text-base gap-2', icon: 'h-9 w-9 justify-center' };

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: Variant; size?: keyof typeof SIZES; loading?: boolean }
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({ variant = 'primary', size = 'md', loading, className, children, disabled, ...p }, ref) => (
  <button
    ref={ref}
    disabled={disabled || loading}
    className={cn('inline-flex items-center rounded-field font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-night disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap', VARIANTS[variant], SIZES[size], className)}
    {...p}
  >
    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
    {children}
  </button>
));

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} className={cn('h-10 w-full rounded-field border border-paper-line bg-white px-3 text-sm text-ink placeholder:text-ink-muted/70 focus:border-cobalt-500 focus:outline-none focus:ring-2 focus:ring-cobalt-500/20 dark:border-night-line dark:bg-night dark:text-white', className)} {...p} />
));
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => (
  <textarea ref={ref} className={cn('w-full rounded-field border border-paper-line bg-white px-3 py-2 text-sm text-ink focus:border-cobalt-500 focus:outline-none focus:ring-2 focus:ring-cobalt-500/20 dark:border-night-line dark:bg-night dark:text-white', className)} {...p} />
));
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...p }, ref) => (
  <select ref={ref} className={cn('h-10 rounded-field border border-paper-line bg-white px-3 text-sm text-ink focus:border-cobalt-500 focus:outline-none dark:border-night-line dark:bg-night dark:text-white', className)} {...p}>{children}</select>
));
export const Label = ({ children, className, htmlFor }: { children: ReactNode; className?: string; htmlFor?: string }) => (
  <label htmlFor={htmlFor} className={cn('mb-1.5 block text-sm font-medium text-ink-soft dark:text-white/80', className)}>{children}</label>
);
export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <Label>{label}</Label>
      {children}
      {error ? <p className="mt-1 text-xs text-rose">{error}</p> : hint ? <p className="mt-1 text-xs text-ink-muted">{hint}</p> : null}
    </div>
  );
}

export const Card = ({ className, children, ...p }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('rounded-card border border-paper-line bg-paper-card dark:border-night-line dark:bg-night-card', className)} {...p}>{children}</div>
);

const TONES = {
  gray: 'bg-ink/5 text-ink-soft dark:bg-white/10 dark:text-white/80',
  blue: 'bg-cobalt-50 text-cobalt-700 dark:bg-cobalt-500/15 dark:text-cobalt-100',
  green: 'bg-mint-soft text-[#0B7A59] dark:bg-mint/15 dark:text-mint',
  amber: 'bg-amber-soft text-[#9A6200] dark:bg-amber/15 dark:text-amber',
  red: 'bg-rose-soft text-rose dark:bg-rose/15 dark:text-[#FF8787]',
  yellow: 'bg-tag text-ink',
  emerald: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-50',
};
export type Tone = keyof typeof TONES;
export const Badge = ({ tone = 'gray', children, className }: { tone?: Tone; children: ReactNode; className?: string }) => (
  <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold', TONES[tone], className)}>{children}</span>
);

const STATUS_TONE: Record<string, Tone> = {
  success: 'green', done: 'green', delivered: 'green', active: 'green', approved: 'green', allowed: 'green',
  failed: 'red', cancelled: 'red', rejected: 'red', blocked: 'red',
  pending: 'amber', pending_payment: 'amber', requested: 'amber', needs_approval: 'amber', awaiting_approval: 'amber', needs_input: 'amber', running: 'blue',
  placed: 'blue', packed: 'blue', shipped: 'blue', planned: 'blue', undone: 'gray', skipped: 'gray', rolled_back: 'gray',
};
export const StatusBadge = ({ status }: { status?: string }) => (
  <Badge tone={STATUS_TONE[status ?? ''] ?? 'gray'}>{(status ?? '—').replace(/_/g, ' ')}</Badge>
);

export const Skeleton = ({ className }: { className?: string }) => (
  <div className={cn('relative overflow-hidden rounded-field bg-ink/5 dark:bg-white/5', className)}>
    <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.4s_infinite] bg-gradient-to-r from-transparent via-white/50 to-transparent dark:via-white/5" />
  </div>
);
export const Spinner = ({ className }: { className?: string }) => <Loader2 className={cn('h-5 w-5 animate-spin text-cobalt-500', className)} />;

export function Empty({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {icon && <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-cobalt-50 text-cobalt-500 dark:bg-cobalt-500/10">{icon}</div>}
      <h3 className="font-display text-lg font-semibold text-ink dark:text-white">{title}</h3>
      {text && <p className="mt-1 max-w-sm text-sm text-ink-muted dark:text-white/60">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal aria-label={title} onMouseDown={(e) => e.stopPropagation()} className={cn('max-h-[92vh] w-full overflow-auto rounded-t-2xl bg-white shadow-float animate-rise dark:bg-night-card sm:rounded-2xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
        <div className="flex items-center justify-between border-b border-paper-line px-5 py-4 dark:border-night-line">
          <h2 className="font-display text-lg font-semibold text-ink dark:text-white">{title}</h2>
          <button aria-label="Close" onClick={onClose} className="rounded-lg p-1.5 hover:bg-ink/5 dark:hover:bg-white/10"><X className="h-5 w-5" /></button>
        </div>
        <div className="p-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-paper-line px-5 py-3 dark:border-night-line">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/** Side panel that slides in from the right (row details in admin tables). */
export function Drawer({ open, onClose, title, subtitle, children, footer, width = 'max-w-xl' }: { open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode; width?: string }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[55] flex justify-end bg-ink/30 backdrop-blur-[1px]" onMouseDown={onClose}>
      <aside role="dialog" aria-modal aria-label={typeof title === 'string' ? title : 'Details'} onMouseDown={(e) => e.stopPropagation()}
        className={cn('flex h-full w-full flex-col bg-white shadow-float animate-slide-in dark:bg-night-card', width)}>
        <header className="flex items-start justify-between gap-3 border-b border-paper-line px-5 py-4 dark:border-night-line">
          <div className="min-w-0">
            <h2 className="flex flex-wrap items-center gap-2 font-display text-lg font-semibold text-ink dark:text-white">{title}</h2>
            {subtitle && <div className="mt-0.5 text-sm text-ink-muted">{subtitle}</div>}
          </div>
          <button aria-label="Close" onClick={onClose} className="rounded-lg p-1.5 hover:bg-ink/5 dark:hover:bg-white/10"><X className="h-5 w-5" /></button>
        </header>
        <div className="scroll-thin flex-1 overflow-y-auto p-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-paper-line px-5 py-3 dark:border-night-line">{footer}</div>}
      </aside>
    </div>,
    document.body,
  );
}

/** Small "label: value" list used inside drawers. */
export function InfoList({ rows, className }: { rows: [ReactNode, ReactNode][]; className?: string }) {
  return (
    <dl className={cn('divide-y divide-paper-line rounded-field border border-paper-line text-sm dark:divide-night-line dark:border-night-line', className)}>
      {rows.filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v], i) => (
        <div key={i} className="flex items-start justify-between gap-4 px-3 py-2">
          <dt className="shrink-0 text-ink-muted">{k}</dt>
          <dd className="min-w-0 text-right font-medium text-ink dark:text-white">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, className }: { tabs: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="tablist" className={cn('inline-flex gap-1 rounded-field bg-ink/5 p-1 dark:bg-white/5', className)}>
      {tabs.map((t) => (
        <button key={t.value} role="tab" aria-selected={value === t.value} onClick={() => onChange(t.value)}
          className={cn('rounded-lg px-3 py-1.5 text-sm font-medium transition', value === t.value ? 'bg-white text-ink shadow-sm dark:bg-night-card dark:text-white' : 'text-ink-muted hover:text-ink dark:text-white/60 dark:hover:text-white')}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export const Avatar = ({ name, color, size = 36 }: { name?: string; color?: string; size?: number }) => (
  <span className="inline-grid shrink-0 place-items-center rounded-full font-semibold text-white" style={{ width: size, height: size, background: color ?? '#2F5BFF', fontSize: size * 0.38 }} aria-hidden>
    {(name ?? '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()}
  </span>
);

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={cn('relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition', checked ? 'bg-cobalt-500' : 'bg-ink/20 dark:bg-white/20')}>
      <span className={cn('inline-block h-5 w-5 rounded-full bg-white shadow transition', checked ? 'translate-x-5' : 'translate-x-0.5')} />
    </button>
  );
}

export function Stars({ value, size = 14, count }: { value: number; size?: number; count?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} style={{ width: size, height: size }} className={i <= Math.round(value) ? 'fill-tag text-tag-deep' : 'text-ink/20 dark:text-white/20'} />
      ))}
      {count !== undefined && <span className="ml-1 text-xs text-ink-muted dark:text-white/60">({count})</span>}
    </span>
  );
}

/** The store's signature element: an MRP-sticker price tag. */
export function PriceTag({ price, mrp, size = 'md' }: { price: number; mrp?: number; size?: 'sm' | 'md' | 'lg' }) {
  const off = mrp ? offPct(price, mrp) : 0;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className={cn('price-tag relative inline-flex items-center bg-tag font-display font-bold tabular-nums text-ink', size === 'lg' ? 'py-1.5 pl-5 pr-3 text-2xl' : size === 'sm' ? 'py-0.5 pl-3.5 pr-2 text-sm' : 'py-1 pl-4 pr-2.5 text-lg')}>
        {inr(price)}
      </span>
      {off > 0 && (
        <span className="text-sm text-ink-muted dark:text-white/60">
          <s className="tabular-nums">{inr(mrp)}</s> <b className="font-semibold text-mint">{off}% off</b>
        </span>
      )}
    </div>
  );
}

export function Pagination({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);
  return (
    <nav aria-label="Pages" className="flex items-center gap-1">
      <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
      {nums.map((n, i) => (
        <span key={n} className="flex items-center">
          {i > 0 && nums[i - 1] !== n - 1 && <span className="px-1 text-ink-muted">…</span>}
          <button onClick={() => onPage(n)} aria-current={n === page} className={cn('h-8 min-w-8 rounded-lg px-2 text-sm font-medium', n === page ? 'bg-ink text-white dark:bg-white dark:text-ink' : 'hover:bg-ink/5 dark:hover:bg-white/10')}>{n}</button>
        </span>
      ))}
      <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</Button>
    </nav>
  );
}
