// Product chatbot: answers from our real catalogue and policy only (read-only).
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { MessageCircle, Send, X, ShoppingCart, Bot, RotateCcw, Star } from 'lucide-react';
import { PriceTag } from '@shared/ui';
import { cn } from '@shared/cn';
import { apiUrl } from '@shared/api';
import { inr } from '@shared/format';
import { useCart } from '../lib/cart';
import { img } from './ProductCard';

type Msg = { role: 'user' | 'bot'; text: string; suggestions?: string[]; products?: any[]; table?: { columns: string[]; rows: (string | number)[][] }; order?: any; links?: { label: string; href: string }[] };

const STARTERS = ['Which headphones under ₹3,000 have the best battery?', 'Best earbuds under ₹2,000', 'Compare boAt Rockerz 450 and JBL Tune 510BT', 'Where is my order?', 'What is your return policy?'];
const HELLO: Msg = { role: 'bot', text: "Hi! 👋 I'm the shop helper. Tell me what you're looking for and your budget — I'll suggest products, compare them and tell you which one I'd pick." };

export function ChatBubble() {
  const [open, setOpen] = useState(false);
  // Product pages have a sticky buy bar on phones: sit above it
  const onProduct = useLocation().pathname.startsWith('/p/');
  const [msgs, setMsgs] = useState<Msg[]>([HELLO]);
  // Remember the products from the last answer, so "which one is best?" knows what "one" means
  const ctx = useRef<{ productIds?: string[]; category?: string }>({});
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const { add } = useCart();
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs]);

  const ask = async (q: string) => {
    if (!q.trim() || busy) return;
    setText('');
    setBusy(true);
    setMsgs((m) => [...m, { role: 'user', text: q }, { role: 'bot', text: '' }]);
    const update = (fn: (m: Msg) => Msg) => setMsgs((all) => [...all.slice(0, -1), fn(all[all.length - 1])]);
    try {
      const res = await fetch(apiUrl('/chat/product'), { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', 'x-app': 'store' }, body: JSON.stringify({ message: q, context: ctx.current }) });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({})))?.error ?? 'Chat is not available');
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line);
          if (ev.type === 'text') update((m) => ({ ...m, text: m.text + ev.delta }));
          if (ev.type === 'products') {
            update((m) => ({ ...m, products: ev.items }));
            const cats = [...new Set(ev.items.map((p: any) => p.category))];
            ctx.current = { productIds: ev.items.map((p: any) => p.id), category: cats.length === 1 ? (cats[0] as string) : ctx.current.category };
          }
          if (ev.type === 'suggestions') update((m) => ({ ...m, suggestions: ev.items }));
          if (ev.type === 'table') update((m) => ({ ...m, table: { columns: ev.columns, rows: ev.rows } }));
          if (ev.type === 'order') update((m) => ({ ...m, order: ev.order }));
          if (ev.type === 'link') update((m) => ({ ...m, links: [...(m.links ?? []), { label: ev.label, href: ev.href }] }));
        }
      }
    } catch (e) {
      update((m) => ({ ...m, text: (e as Error).message }));
    } finally { setBusy(false); }
  };

  return (
    <>
      {!open && (
        <button onClick={() => setOpen(true)} className={cn('fixed right-5 z-40 flex items-center gap-2 rounded-full bg-cobalt-500 px-4 py-3 font-semibold text-white shadow-float hover:bg-cobalt-600', onProduct ? 'bottom-20 md:bottom-5' : 'bottom-5')} aria-label="Open shop helper chat">
          <MessageCircle className="h-5 w-5" /> <span className="hidden sm:inline">Ask about products</span>
        </button>
      )}
      {open && (
        <section aria-label="Shop helper chat" className="fixed inset-x-0 bottom-0 z-50 flex h-[85vh] flex-col overflow-hidden rounded-t-2xl border border-paper-line bg-white shadow-float dark:border-night-line dark:bg-night-card sm:inset-x-auto sm:bottom-5 sm:right-5 sm:h-[600px] sm:w-[400px] sm:rounded-2xl">
          <header className="flex items-center gap-3 bg-ink px-4 py-3 text-white">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-cobalt-500"><Bot className="h-5 w-5" /></span>
            <div className="flex-1"><p className="font-semibold">Shop helper</p><p className="text-xs text-white/60">Answers only from our real products</p></div>
            {msgs.length > 1 && <button aria-label="Start a new chat" title="New chat" onClick={() => { setMsgs([HELLO]); ctx.current = {}; }} className="rounded-lg p-1 hover:bg-white/10"><RotateCcw className="h-4 w-4" /></button>}
            <button aria-label="Close chat" onClick={() => setOpen(false)} className="rounded-lg p-1 hover:bg-white/10"><X className="h-5 w-5" /></button>
          </header>
          <div className="scroll-thin flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
            {msgs.map((m, i) => (
              <div key={i} className={cn('flex', m.role === 'user' && 'justify-end')}>
                <div className={cn('max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm', m.role === 'user' ? 'rounded-br-md bg-cobalt-500 text-white' : 'rounded-bl-md bg-paper dark:bg-night')}>
                  {m.text ? <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p> : busy && i === msgs.length - 1 ? <span className="flex gap-1 py-1" aria-label="Typing">{[0, 1, 2].map((d) => <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-ink-muted/60" style={{ animationDelay: `${d * 0.15}s` }} />)}</span> : null}
                  {m.table && (
                    <div className="mt-2 overflow-x-auto rounded-lg border border-paper-line bg-white text-xs dark:border-night-line dark:bg-night-card">
                      <table className="w-full"><thead><tr>{m.table.columns.map((c) => <th key={c} className="p-1.5 text-left font-semibold">{c}</th>)}</tr></thead>
                        <tbody>{m.table.rows.map((r, k) => <tr key={k} className="border-t border-paper-line dark:border-night-line">{r.map((c, j) => <td key={j} className={cn('p-1.5', j === 0 && 'text-ink-muted')}>{c}</td>)}</tr>)}</tbody></table>
                    </div>
                  )}
                  {m.products?.map((p) => (
                    <div key={p.id} className="mt-2 flex gap-2.5 rounded-xl border border-paper-line bg-white p-2 dark:border-night-line dark:bg-night-card">
                      <Link to={`/p/${p.slug}`} onClick={() => setOpen(false)}><img src={img(p.image)} alt="" className="h-16 w-16 rounded-lg object-cover" /></Link>
                      <div className="min-w-0 flex-1">
                        <Link to={`/p/${p.slug}`} onClick={() => setOpen(false)} className="line-clamp-1 font-semibold hover:text-cobalt-600">{p.name}</Link>
                        <p className="flex items-center gap-1 text-xs text-ink-muted"><Star className="h-3 w-3 fill-tag text-tag-deep" />{p.rating}{p.reviewCount ? ` (${p.reviewCount})` : ''} · {p.stock > 0 ? (p.stock <= 5 ? `Only ${p.stock} left` : 'In stock') : 'Out of stock'}</p>
                        <div className="mt-1 flex items-center justify-between gap-2"><PriceTag price={p.price} size="sm" />
                          <button disabled={!p.stock} onClick={() => add({ _id: p.id, name: p.name, slug: p.slug, price: p.price, mrp: p.mrp, images: [p.image], stock: p.stock, brand: p.brand })} className="inline-flex items-center gap-1 rounded-full bg-ink px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-40 dark:bg-white dark:text-ink"><ShoppingCart className="h-3 w-3" /> Add</button>
                        </div>
                      </div>
                    </div>
                  ))}
                  {m.order && <Link to={`/orders/${m.order.id}`} onClick={() => setOpen(false)} className="mt-2 block rounded-xl border border-paper-line bg-white p-2.5 dark:border-night-line dark:bg-night-card"><b>Order #{m.order.orderNo}</b> · {inr(m.order.total)}<span className="block text-xs capitalize text-ink-muted">{m.order.status.replace('_', ' ')} · {m.order.items.join(', ')}</span></Link>}
                  {m.links?.map((l) => <Link key={l.href} to={l.href} onClick={() => setOpen(false)} className="mt-2 inline-block font-semibold text-cobalt-600 underline">{l.label}</Link>)}
                </div>
              </div>
            ))}
            {msgs.length === 1 && <div className="flex flex-wrap gap-2">{STARTERS.map((s) => <button key={s} onClick={() => ask(s)} className="rounded-full border border-paper-line px-3 py-1.5 text-left text-xs hover:border-cobalt-400 dark:border-night-line">{s}</button>)}</div>}
            {msgs.length > 1 && !busy && !!msgs[msgs.length - 1].suggestions?.length && (
              <div className="flex flex-wrap gap-2 pl-1">{msgs[msgs.length - 1].suggestions!.map((s) => <button key={s} onClick={() => ask(s)} className="rounded-full border border-cobalt-100 bg-cobalt-50 px-3 py-1.5 text-left text-xs font-medium text-cobalt-700 hover:border-cobalt-400 dark:border-cobalt-500/30 dark:bg-cobalt-500/10 dark:text-cobalt-100">{s}</button>)}</div>
            )}
            <div ref={end} />
          </div>
          <form onSubmit={(e) => { e.preventDefault(); ask(text); }} className="flex gap-2 border-t border-paper-line p-3 dark:border-night-line">
            <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Your question" placeholder="Ask about a product…" className="h-10 flex-1 rounded-full border border-paper-line bg-paper px-4 text-sm outline-none focus:border-cobalt-500 dark:border-night-line dark:bg-night" />
            <button type="submit" disabled={busy || !text.trim()} aria-label="Send" className="grid h-10 w-10 place-items-center rounded-full bg-cobalt-500 text-white disabled:opacity-40"><Send className="h-4 w-4" /></button>
          </form>
        </section>
      )}
    </>
  );
}
