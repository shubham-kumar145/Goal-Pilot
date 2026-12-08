// Result cards in the GoalPilot panel for "compare these products" and "why did this payment fail".
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, Building2, CheckCircle2, Crown, Landmark, RotateCcw, Scale, Server, User } from 'lucide-react';
import { Badge } from '@shared/ui';
import { cn } from '@shared/cn';
import { imgSrc } from '@shared/api';

interface CompareRow { key: string; label: string; values: string[]; best: number[] }
export interface Comparison {
  products: { id: string; name: string; brand: string; category: string; image?: string; price: number; mrp: number }[];
  rows: CompareRow[];
  winnerIndex: number | null;
  note?: string;
}

/** Side-by-side table. Best value in each row is green; the overall winner's column has a crown. */
export function CompareCard({ data, highlights, winner, tie }: { data: Comparison; highlights?: Record<string, { name: string; value: string } | undefined>; winner?: { name: string; wins: number; outOf: number }; tie?: { names: string[]; wins: number; outOf: number } }) {
  const n = data.products.length;
  const cols = { gridTemplateColumns: `minmax(92px, 0.9fr) repeat(${n}, minmax(0, 1fr))` };
  return (
    <div className="mt-4 overflow-hidden rounded-card border border-paper-line dark:border-night-line">
      <div className="flex items-center gap-2 border-b border-paper-line bg-paper px-3 py-2 dark:border-night-line dark:bg-night">
        <Scale className="h-4 w-4 text-cobalt-500" />
        <p className="text-sm font-semibold">Side-by-side comparison</p>
        <span className="ml-auto text-[11px] text-ink-muted">green = best in row</span>
      </div>

      <div className="text-xs">
        {/* Product headers */}
        <div className="grid gap-1 border-b border-paper-line bg-white p-2 dark:border-night-line dark:bg-night-card" style={cols}>
          <span />
          {data.products.map((p, i) => (
            <Link key={p.id} to={`/admin/products?ids=${p.id}`} className={cn('relative flex flex-col items-center gap-1 rounded-lg p-1.5 text-center transition hover:bg-paper dark:hover:bg-night', data.winnerIndex === i && 'bg-tag/25 ring-1 ring-tag')}>
              {data.winnerIndex === i && <Crown className="absolute -top-1 right-1 h-3.5 w-3.5 text-[#B7791F]" aria-label="Best overall" />}
              {p.image ? <img src={imgSrc(p.image)} alt="" className="h-10 w-10 rounded-md bg-white object-cover" /> : <div className="h-10 w-10 rounded-md bg-paper" />}
              <span className="line-clamp-2 font-semibold leading-tight">{p.name}</span>
              <span className="text-[10px] text-ink-muted">{p.brand}</span>
            </Link>
          ))}
        </div>

        {data.rows.map((r) => (
          <div key={r.key} className="grid items-center gap-1 border-b border-paper-line px-2 py-1.5 last:border-0 dark:border-night-line" style={cols}>
            <span className="text-ink-muted">{r.label}</span>
            {r.values.map((v, i) => {
              const best = r.best.includes(i);
              return (
                <span key={i} className={cn('rounded-md px-1.5 py-1 text-center tabular-nums', best ? 'bg-mint-soft font-semibold text-[#0B7A59] dark:bg-mint/15 dark:text-mint' : v === '—' && 'text-ink-muted/60')}>
                  {v}
                </span>
              );
            })}
          </div>
        ))}
      </div>

      <div className="space-y-1.5 border-t border-paper-line p-3 text-xs dark:border-night-line">
        {winner && (
          <div className="flex items-start gap-2">
            <Crown className="mt-0.5 h-4 w-4 shrink-0 text-[#B7791F]" />
            <div>
              <p className="text-sm font-semibold">Best overall: {winner.name}</p>
              <p className="text-ink-muted">Best in {winner.wins} of {winner.outOf} points compared</p>
            </div>
          </div>
        )}
        {!winner && tie && (
          <div className="flex items-start gap-2">
            <Scale className="mt-0.5 h-4 w-4 shrink-0 text-cobalt-500" />
            <div>
              <p className="text-sm font-semibold">No single winner: {tie.names.join(' and ')} tie</p>
              <p className="text-ink-muted">Each is best in {tie.wins} of {tie.outOf} points compared. Pick by what matters most to you.</p>
            </div>
          </div>
        )}
        <div className="flex flex-wrap gap-1.5">
          {highlights?.cheapest && <Badge tone="green">Cheapest: {highlights.cheapest.name}</Badge>}
          {highlights?.topRated && <Badge tone="blue">Best rated: {highlights.topRated.name}</Badge>}
          {highlights?.bestSeller && <Badge tone="amber">Best seller: {highlights.bestSeller.name}</Badge>}
        </div>
        {data.note && <p className="text-ink-muted">{data.note}</p>}
      </div>
    </div>
  );
}

interface Attempt { at: string; status: string; error?: string; gateway: string; by: string }
export interface PaymentWhy {
  orderNo: number; orderId: string; customer: string; amount: number; method: string; status: string; createdAt: string;
  attempts: Attempt[];
  diagnosis: { title: string; cause: string; who?: string; retryHelps: boolean; fix: string; nextGoal?: string; insights: string[] };
}

const WHO: Record<string, { label: string; icon: typeof User }> = {
  customer: { label: "Customer's side", icon: User },
  bank: { label: "Bank's side", icon: Landmark },
  gateway: { label: 'Payment gateway', icon: Server },
};
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const when = (d: string) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** "Why did this payment fail": cause, who is responsible, whether retry helps, every try, and the next goal. */
export function PaymentWhyCard({ data, onAsk }: { data: PaymentWhy; onAsk?: (goal: string) => void }) {
  const d = data.diagnosis;
  const ok = data.status === 'success';
  const who = d.who ? WHO[d.who] : undefined;
  return (
    <div className="mt-4 overflow-hidden rounded-card border border-paper-line dark:border-night-line">
      <div className={cn('flex items-start gap-3 p-3', ok ? 'bg-mint-soft dark:bg-mint/10' : 'bg-rose-soft dark:bg-rose/10')}>
        {ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0B7A59]" /> : <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose" />}
        <div className="min-w-0">
          <p className="text-xs text-ink-muted">
            <Link to={`/admin/orders/${data.orderId}`} className="font-semibold text-ink hover:underline dark:text-white">Order #{data.orderNo}</Link> · {data.customer} · {inr(data.amount)} · {data.method}
          </p>
          <p className={cn('mt-0.5 font-display text-base font-bold', ok ? 'text-[#0B7A59] dark:text-mint' : 'text-rose')}>{d.title}</p>
          <p className="mt-1 text-sm leading-snug">{d.cause.charAt(0).toUpperCase() + d.cause.slice(1)}.</p>
        </div>
      </div>

      {!ok && (
        <div className="flex flex-wrap gap-1.5 border-b border-paper-line px-3 py-2 dark:border-night-line">
          {who && <Badge tone="gray"><who.icon className="h-3 w-3" /> {who.label}</Badge>}
          <Badge tone={d.retryHelps ? 'green' : 'red'}><RotateCcw className="h-3 w-3" /> {d.retryHelps ? 'Retry can fix it' : 'Retry will not help'}</Badge>
        </div>
      )}

      <div className="space-y-3 p-3 text-xs">
        <div>
          <p className="mb-1 font-semibold uppercase tracking-wide text-ink-muted">What to do</p>
          <p className="text-sm leading-snug">{d.fix}</p>
        </div>

        {data.attempts.length > 0 && (
          <div>
            <p className="mb-1.5 font-semibold uppercase tracking-wide text-ink-muted">Every try ({data.attempts.length})</p>
            <ol className="relative space-y-2 border-l border-paper-line pl-3 dark:border-night-line">
              {data.attempts.map((a, i) => (
                <li key={i} className="relative">
                  <span className={cn('absolute -left-[17px] top-1 h-2 w-2 rounded-full ring-2 ring-white dark:ring-night-card', a.status === 'success' ? 'bg-mint' : 'bg-rose')} />
                  <p className="flex flex-wrap items-center gap-x-1.5">
                    <span className="font-semibold">{a.status === 'success' ? 'Paid' : a.error ?? 'Failed'}</span>
                    <span className="text-ink-muted">· {when(a.at)} · {a.by}</span>
                    {a.gateway === 'backup' && <Badge tone="blue" className="!py-0 text-[10px]"><Building2 className="h-2.5 w-2.5" /> backup gateway</Badge>}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        )}

        {d.insights.length > 0 && (
          <ul className="space-y-1 rounded-lg bg-paper p-2 text-ink-soft dark:bg-night dark:text-white/70">
            {d.insights.map((x) => <li key={x}>• {x}</li>)}
          </ul>
        )}

        {d.nextGoal && onAsk && (
          <button onClick={() => onAsk(d.nextGoal!)} className="flex w-full items-center justify-between gap-2 rounded-field border border-cobalt-400 px-3 py-2 text-left text-sm font-semibold text-cobalt-600 transition hover:bg-cobalt-50 dark:text-cobalt-100 dark:hover:bg-cobalt-500/15">
            <span>Next: “{d.nextGoal}”</span>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </button>
        )}
      </div>
    </div>
  );
}
