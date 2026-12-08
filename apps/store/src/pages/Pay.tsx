// Mock payment gateway. Test values make it fail on purpose, so the admin has failed payments to fix.
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2, CreditCard, Landmark, Lock, QrCode, Smartphone, Timer, XCircle } from 'lucide-react';
import { qrMatrix, qrPath } from '@shared/qr';
import { toast } from 'sonner';
import { Button, Card, Field, Input, Select } from '@shared/ui';
import { cn } from '@shared/cn';
import { inr } from '@shared/format';
import { errMsg } from '@shared/api';
import { useGetQuery, useSendMutation } from '../api';

// Demo payee. The "@example" handle is not a real UPI bank, so scanning this demo QR can never send money anywhere.
// Set VITE_UPI_VPA to a real merchant UPI ID only with a real payment gateway behind it.
const UPI_VPA = (import.meta as any).env?.VITE_UPI_VPA || 'goalpilot.demo@example';
const UPI_APPS: [string, string, string][] = [['Google Pay', '@okaxis', '#1A73E8'], ['PhonePe', '@ybl', '#5F259F'], ['Paytm', '@paytm', '#00B9F1'], ['BHIM', '@upi', '#F47920']];

function UpiQr({ total, orderNo }: { total: number; orderNo: string | null }) {
  const link = `upi://pay?pa=${encodeURIComponent(UPI_VPA)}&pn=${encodeURIComponent('GoalPilot Gadgets')}&am=${total.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Order ${orderNo ?? ''}`)}`;
  const qr = useMemo(() => qrPath(qrMatrix(link)), [link]);
  const [left, setLeft] = useState(300);
  useEffect(() => { const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000); return () => clearInterval(t); }, []);
  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative rounded-2xl border border-paper-line bg-white p-3 shadow-sm dark:border-night-line">
        <svg viewBox={`0 0 ${qr.size} ${qr.size}`} width={208} height={208} shapeRendering="crispEdges" role="img" aria-label="UPI QR code">
          <rect width={qr.size} height={qr.size} fill="#fff" /><path d={qr.d} fill="#14162B" />
        </svg>
        <span className="absolute left-1/2 top-1/2 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-lg bg-white shadow"><svg width="26" height="26" viewBox="0 0 64 64" aria-hidden><rect width="64" height="64" rx="14" fill="#14162B" /><path d="M14 40 L32 14 L50 40 L32 33 Z" fill="#2F5BFF" /><circle cx="32" cy="46" r="5" fill="#FFC83D" /></svg></span>
        {left === 0 && <div className="absolute inset-0 grid place-items-center rounded-2xl bg-white/95 text-sm font-semibold text-ink">QR expired<button onClick={() => setLeft(300)} className="ml-1 text-cobalt-600 underline">Refresh</button></div>}
      </div>
      <p className="mt-3 text-sm font-medium">Scan with any UPI app</p>
      <div className="mt-1.5 flex gap-1.5">{UPI_APPS.map(([n, , c]) => <span key={n} className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white" style={{ background: c }}>{n}</span>)}</div>
      <p className={cn('mt-2 inline-flex items-center gap-1 text-xs', left < 60 ? 'text-rose' : 'text-ink-muted')}><Timer className="h-3.5 w-3.5" /> Expires in {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</p>
      <p className="mt-1 text-[11px] text-ink-muted">Demo store: this QR does not take real money.</p>
    </div>
  );
}

const REASON: Record<string, string> = { card_declined: 'Your bank declined the card.', insufficient_funds: 'Not enough balance on this account.', upi_failed: 'The UPI request failed or was not approved.', bank_timeout: 'Your bank did not respond in time.' };

export default function Pay() {
  const { paymentId } = useParams();
  const [sp] = useSearchParams();
  const [method, setMethod] = useState<'upi' | 'card' | 'netbanking'>((sp.get('method') as any) ?? 'upi');
  const [card, setCard] = useState({ number: '', expiry: '', holder: '', cvv: '' });
  const [savedCard, setSavedCard] = useState('');
  const [saveCard, setSaveCard] = useState(true);
  const [upi, setUpi] = useState('');
  const [upiMode, setUpiMode] = useState<'qr' | 'id'>('qr');
  const [bank, setBank] = useState('SBI');
  const [result, setResult] = useState<any>(null);
  const { data: profile } = useGetQuery({ path: '/me/profile' });
  const [send, { isLoading }] = useSendMutation();
  const total = Number(sp.get('total'));

  const pay = async () => {
    const saved = profile?.cards?.find((c: any) => c._id === savedCard);
    const body = method === 'card'
      ? { method, cardNumber: saved ? `400000000000${saved.last4}` : card.number, expiry: card.expiry, holder: card.holder, saveCard: !saved && saveCard }
      : method === 'upi' ? { method, upiId: upiMode === 'qr' ? 'qr-scan@upi' : upi } : { method, bank };
    try { setResult(await send({ path: `/payments/${paymentId}/pay`, body }).unwrap()); } catch (e) { toast.error(errMsg(e)); }
  };

  if (result) {
    const ok = result.status === 'success';
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        {ok ? <CheckCircle2 className="mx-auto h-16 w-16 text-mint" /> : <XCircle className="mx-auto h-16 w-16 text-rose" />}
        <h1 className="mt-4 text-3xl font-bold">{ok ? 'Order placed!' : 'Payment failed'}</h1>
        <p className="mt-2 text-ink-muted">{ok ? `Order #${sp.get('no')} is confirmed. We will tell you when it ships.` : `${REASON[result.errorReason] ?? 'The payment did not go through.'} No money was taken. You can try again, or our team can retry it for you.`}</p>
        <div className="mt-8 flex justify-center gap-3">
          {!ok && <Button onClick={() => setResult(null)}>Try again</Button>}
          <Link to={`/orders/${sp.get('order')}`}><Button variant={ok ? 'primary' : 'outline'}>View order</Button></Link>
          {ok && <Link to="/products"><Button variant="outline">Keep shopping</Button></Link>}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between bg-ink px-5 py-4 text-white">
          <span className="flex items-center gap-2 font-semibold"><Lock className="h-4 w-4 text-tag" /> GoalPay (demo gateway)</span>
          <span className="font-display text-xl font-bold">{inr(total)}</span>
        </div>
        <div className="p-5">
          <p className="mb-4 text-sm text-ink-muted">Order #{sp.get('no')}</p>
          <div className="mb-5 grid grid-cols-3 gap-2">
            {([['upi', 'UPI', Smartphone], ['card', 'Card', CreditCard], ['netbanking', 'Netbanking', Landmark]] as const).map(([v, l, Icon]) => (
              <button key={v} onClick={() => setMethod(v)} aria-pressed={method === v} className={cn('flex flex-col items-center gap-1 rounded-field border-2 py-3 text-sm font-semibold', method === v ? 'border-cobalt-500' : 'border-paper-line dark:border-night-line')}><Icon className="h-5 w-5" />{l}</button>
            ))}
          </div>
          {method === 'card' && (
            <div className="space-y-3">
              {!!profile?.cards?.length && (
                <div className="space-y-2">
                  {profile.cards.map((c: any) => (
                    <label key={c._id} className={cn('flex cursor-pointer items-center gap-3 rounded-field border-2 p-3 text-sm', savedCard === c._id ? 'border-cobalt-500' : 'border-paper-line dark:border-night-line')}>
                      <input type="radio" name="card" checked={savedCard === c._id} onChange={() => setSavedCard(c._id)} /><b>{c.brand} •••• {c.last4}</b><span className="text-ink-muted">exp {String(c.expMonth).padStart(2, '0')}/{String(c.expYear).slice(2)}</span>
                    </label>
                  ))}
                  <label className={cn('flex cursor-pointer items-center gap-3 rounded-field border-2 p-3 text-sm', !savedCard ? 'border-cobalt-500' : 'border-paper-line dark:border-night-line')}><input type="radio" name="card" checked={!savedCard} onChange={() => setSavedCard('')} />Use a new card</label>
                </div>
              )}
              {!savedCard && <>
                <Field label="Card number"><Input inputMode="numeric" autoComplete="cc-number" value={card.number} onChange={(e) => setCard({ ...card, number: e.target.value.replace(/[^\d ]/g, '').slice(0, 19) })} placeholder="4242 4242 4242 4242" /></Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Expiry"><Input value={card.expiry} onChange={(e) => setCard({ ...card, expiry: e.target.value.slice(0, 5) })} placeholder="MM/YY" autoComplete="cc-exp" /></Field>
                  <Field label="CVV"><Input type="password" inputMode="numeric" maxLength={4} value={card.cvv} onChange={(e) => setCard({ ...card, cvv: e.target.value })} autoComplete="cc-csc" /></Field>
                </div>
                <Field label="Name on card"><Input value={card.holder} onChange={(e) => setCard({ ...card, holder: e.target.value })} autoComplete="cc-name" /></Field>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={saveCard} onChange={(e) => setSaveCard(e.target.checked)} /> Save card for next time (only the last 4 digits are kept)</label>
              </>}
            </div>
          )}
          {method === 'upi' && (
            <div>
              <div className="mb-4 grid grid-cols-2 gap-1 rounded-field bg-ink/5 p-1 dark:bg-white/5" role="tablist">
                {([['qr', 'Scan QR code', QrCode], ['id', 'Enter UPI ID', Smartphone]] as const).map(([v, l, Icon]) => (
                  <button key={v} role="tab" aria-selected={upiMode === v} onClick={() => setUpiMode(v)} className={cn('flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition', upiMode === v ? 'bg-white shadow-sm dark:bg-night-card' : 'text-ink-muted')}><Icon className="h-4 w-4" />{l}</button>
                ))}
              </div>
              {upiMode === 'qr' ? <UpiQr total={total} orderNo={sp.get('no')} /> : (
                <>
                  <Field label="UPI ID" hint="We send a payment request to your UPI app"><Input value={upi} onChange={(e) => setUpi(e.target.value.trim())} placeholder="yourname@okaxis" autoComplete="off" /></Field>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {UPI_APPS.map(([n, h]) => <button key={n} type="button" onClick={() => setUpi((u) => (u.split('@')[0] || 'yourname') + h)} className="rounded-full border border-paper-line px-2.5 py-1 text-xs font-medium hover:border-cobalt-400 dark:border-night-line">{n} <span className="text-ink-muted">{h}</span></button>)}
                  </div>
                </>
              )}
            </div>
          )}
          {method === 'netbanking' && <Field label="Bank"><Select className="w-full" value={bank} onChange={(e) => setBank(e.target.value)}>{['SBI', 'HDFC', 'ICICI', 'Axis', 'Kotak'].map((b) => <option key={b}>{b}</option>)}<option value="TIMEOUT">Test bank (times out)</option></Select></Field>}
          <Button size="lg" className="mt-5 w-full justify-center" onClick={pay} loading={isLoading} disabled={method === 'card' && !savedCard && card.number.replace(/\s/g, '').length < 12 || method === 'upi' && upiMode === 'id' && !/^[\w.-]{2,}@[a-z]{2,}$/i.test(upi)}>{method === 'upi' && upiMode === 'qr' ? `I have paid ${inr(total)}` : `Pay ${inr(total)}`}</Button>
          <details className="mt-4 text-xs text-ink-muted">
            <summary className="cursor-pointer font-semibold">Test values (demo)</summary>
            <p className="mt-2">Card ending 0002 = declined · ending 9995 = not enough balance · any other card works. UPI fail@upi = fails. Netbanking "Test bank" = bank timeout.</p>
          </details>
        </div>
      </Card>
    </div>
  );
}
