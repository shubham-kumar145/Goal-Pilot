// My account: overview, edit profile, password, addresses, saved cards, payment history.
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CreditCard, KeyRound, MapPin, Receipt, Trash2, User, LayoutGrid } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, Button, Card, Empty, Field, Input, Skeleton, StatusBadge } from '@shared/ui';
import { cn } from '@shared/cn';
import { date, dateTime, inr } from '@shared/format';
import { errMsg } from '@shared/api';
import { useGetQuery, useSendMutation } from '../api';
import { AddressForm, EMPTY_ADDRESS, focusFirstError, validateAddress, type Address } from '../components/AddressForm';

const TABS = [['overview', 'Overview', LayoutGrid], ['profile', 'Edit profile', User], ['password', 'Password', KeyRound], ['addresses', 'Addresses', MapPin], ['cards', 'Saved cards', CreditCard], ['payments', 'Payment history', Receipt]] as const;
const COLORS = ['#2F5BFF', '#0E9F6E', '#F59F00', '#EC4899', '#7C3AED', '#0EA5E9'];

const REASON: Record<string, string> = { card_declined: 'Card declined', bank_timeout: 'Bank timeout', upi_failed: 'UPI failed', insufficient_funds: 'Not enough balance' };

export default function Account() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') ?? 'overview';
  const { data: p } = useGetQuery({ path: '/me/profile' });
  const { data: pays } = useGetQuery({ path: '/me/payments' }, { skip: tab !== 'payments' && tab !== 'overview' });
  const [send, { isLoading }] = useSendMutation();
  const [f, setF] = useState({ name: '', phone: '', city: '', avatarColor: '' });
  const [pw, setPw] = useState({ current: '', next: '' });
  const [addr, setAddr] = useState<Address>(EMPTY_ADDRESS);
  const [addrErrors, setAddrErrors] = useState(false);
  const [card, setCard] = useState({ number: '', expiry: '', holder: '' });
  useEffect(() => { if (p) setF({ name: p.name, phone: p.phone ?? '', city: p.city ?? '', avatarColor: p.avatarColor ?? COLORS[0] }); }, [p]);
  const act = async (path: string, body: unknown, ok: string, method = 'POST') => { try { await send({ path, body, method }).unwrap(); toast.success(ok); return true; } catch (e) { toast.error(errMsg(e)); return false; } };
  if (!p) return <div className="mx-auto max-w-5xl px-4 py-8"><Skeleton className="h-96" /></div>;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-8 flex items-center gap-4">
        <Avatar name={p.name} color={p.avatarColor} size={64} />
        <div><h1 className="text-3xl font-bold">{p.name}</h1><p className="text-sm text-ink-muted">{p.email} · member since {date(p.createdAt)}</p></div>
      </div>
      <div className="grid gap-6 md:grid-cols-[220px,1fr]">
        <nav aria-label="Account" className="flex gap-1 overflow-x-auto md:flex-col">
          {TABS.map(([v, l, Icon]) => (
            <button key={v} onClick={() => setSp({ tab: v })} aria-current={tab === v} className={cn('flex shrink-0 items-center gap-2.5 rounded-field px-3 py-2.5 text-left text-sm font-medium', tab === v ? 'bg-ink text-white dark:bg-white dark:text-ink' : 'hover:bg-ink/5 dark:hover:bg-white/5')}><Icon className="h-4 w-4" />{l}</button>
          ))}
        </nav>
        <div>
          {tab === 'overview' && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                {[['Orders', p.stats.orders], ['Delivered', p.stats.delivered], ['Total spent', inr(p.stats.spend)]].map(([l, v]) => <Card key={l as string} className="p-4"><p className="text-sm text-ink-muted">{l}</p><p className="mt-1 font-display text-2xl font-bold">{v}</p></Card>)}
              </div>
              <Card className="p-5"><div className="mb-3 flex justify-between"><h2 className="font-semibold">Recent payments</h2><button className="text-sm font-semibold text-cobalt-600" onClick={() => setSp({ tab: 'payments' })}>See all</button></div>
                {pays?.items?.slice(0, 4).map((x: any) => <div key={x._id} className="flex items-center justify-between border-t border-paper-line py-2 text-sm first:border-0 dark:border-night-line"><span>Order #{x.orderNo} · {dateTime(x.createdAt)}</span><span className="flex items-center gap-2"><b>{inr(x.amount)}</b><StatusBadge status={x.status} /></span></div>)}
              </Card>
              <Link to="/orders"><Button variant="outline">View all orders</Button></Link>
            </div>
          )}
          {tab === 'profile' && (
            <Card className="space-y-4 p-5">
              <div className="flex gap-2" role="radiogroup" aria-label="Avatar colour">{COLORS.map((c) => <button key={c} role="radio" aria-checked={f.avatarColor === c} aria-label={c} onClick={() => setF({ ...f, avatarColor: c })} className={cn('h-8 w-8 rounded-full ring-offset-2', f.avatarColor === c && 'ring-2 ring-ink')} style={{ background: c }} />)}</div>
              <Field label="Full name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
              <div className="grid gap-4 sm:grid-cols-2"><Field label="Phone"><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field><Field label="City"><Input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></Field></div>
              <Field label="Email" hint="Email cannot be changed"><Input value={p.email} disabled /></Field>
              <Button loading={isLoading} onClick={() => act('/auth/me', f, 'Profile saved', 'PATCH')}>Save changes</Button>
            </Card>
          )}
          {tab === 'password' && (
            <Card className="max-w-md space-y-4 p-5">
              <Field label="Current password"><Input type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
              <Field label="New password" hint="At least 6 characters"><Input type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
              <Button loading={isLoading} disabled={pw.next.length < 6} onClick={async () => { if (await act('/auth/me/password', pw, 'Password changed')) setPw({ current: '', next: '' }); }}>Change password</Button>
            </Card>
          )}
          {tab === 'addresses' && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {p.addresses?.map((a: any) => (
                  <Card key={a._id} className="p-4 text-sm"><div className="flex justify-between"><b>{a.label}</b><button aria-label="Delete address" onClick={() => act(`/me/addresses/${a._id}`, undefined, 'Address removed', 'DELETE')} className="text-ink-muted hover:text-rose"><Trash2 className="h-4 w-4" /></button></div><p className="mt-1 text-ink-muted">{a.name}<br />{a.line1}<br />{a.city}, {a.state} {a.pincode}<br />{a.phone}</p></Card>
                ))}
              </div>
              <Card className="p-5">
                <h2 className="mb-3 font-semibold">Add an address</h2>
                <AddressForm value={addr} onChange={setAddr} showErrors={addrErrors} withLabel />
                <Button className="mt-4" loading={isLoading} onClick={async () => {
                  const errs = validateAddress(addr);
                  if (Object.keys(errs).length) { setAddrErrors(true); focusFirstError(errs); return; }
                  if (await act('/me/addresses', addr, 'Address saved')) { setAddr(EMPTY_ADDRESS); setAddrErrors(false); }
                }}>Save address</Button>
              </Card>
            </div>
          )}
          {tab === 'cards' && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {p.cards?.map((c: any) => (
                  <div key={c._id} className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-ink to-cobalt-700 p-5 text-white">
                    <p className="text-sm text-white/70">{c.brand}</p>
                    <p className="mt-6 font-display text-xl tracking-[0.2em]">•••• •••• •••• {c.last4}</p>
                    <div className="mt-4 flex justify-between text-sm"><span>{c.holder}</span><span>{String(c.expMonth).padStart(2, '0')}/{String(c.expYear).slice(2)}</span></div>
                    <button aria-label="Remove card" onClick={() => act(`/me/cards/${c._id}`, undefined, 'Card removed', 'DELETE')} className="absolute right-3 top-3 rounded-full p-1.5 hover:bg-white/10"><Trash2 className="h-4 w-4" /></button>
                  </div>
                ))}
                {!p.cards?.length && <p className="text-sm text-ink-muted">No saved cards yet.</p>}
              </div>
              <Card className="max-w-md space-y-3 p-5">
                <h2 className="font-semibold">Add a card</h2>
                <p className="text-xs text-ink-muted">Demo: only the brand and last 4 digits are saved. The full number is never stored.</p>
                <Field label="Card number"><Input inputMode="numeric" value={card.number} onChange={(e) => setCard({ ...card, number: e.target.value })} placeholder="4242 4242 4242 4242" /></Field>
                <div className="grid grid-cols-2 gap-3"><Field label="Expiry"><Input value={card.expiry} onChange={(e) => setCard({ ...card, expiry: e.target.value.slice(0, 5) })} placeholder="MM/YY" /></Field><Field label="Name on card"><Input value={card.holder} onChange={(e) => setCard({ ...card, holder: e.target.value })} /></Field></div>
                <Button loading={isLoading} onClick={async () => { if (await act('/me/cards', card, 'Card saved')) setCard({ number: '', expiry: '', holder: '' }); }}>Save card</Button>
              </Card>
            </div>
          )}
          {tab === 'payments' && (
            <Card className="overflow-x-auto">
              {!pays ? <Skeleton className="m-4 h-40" /> : !pays.items.length ? <Empty title="No payments yet" /> : (
                <table className="w-full min-w-[560px] text-sm">
                  <thead className="bg-paper/70 text-xs text-ink-muted dark:bg-night/50"><tr><th className="px-4 py-2.5 text-left">Date</th><th className="px-4 py-2.5 text-left">Order</th><th className="px-4 py-2.5 text-left">Method</th><th className="px-4 py-2.5 text-right">Amount</th><th className="px-4 py-2.5 text-left">Status</th></tr></thead>
                  <tbody className="divide-y divide-paper-line dark:divide-night-line">
                    {pays.items.map((x: any) => (
                      <tr key={x._id}>
                        <td className="px-4 py-2.5 text-ink-muted">{dateTime(x.createdAt)}</td>
                        <td className="px-4 py-2.5"><Link to={`/orders/${x.orderId}`} className="font-semibold text-cobalt-600">#{x.orderNo}</Link></td>
                        <td className="px-4 py-2.5 capitalize">{x.method === 'upi' ? 'UPI' : x.method}<span className="block text-xs text-ink-muted">{x.attempts?.length} attempt{x.attempts?.length === 1 ? '' : 's'}</span></td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{inr(x.amount)}</td>
                        <td className="px-4 py-2.5"><StatusBadge status={x.status} />{x.errorReason && <span className="ml-2 text-xs text-ink-muted">{REASON[x.errorReason]}</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
