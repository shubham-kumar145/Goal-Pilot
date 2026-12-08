import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Check, MapPin, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card } from '@shared/ui';
import { cn } from '@shared/cn';
import { inr } from '@shared/format';
import { errMsg } from '@shared/api';
import { useGetQuery, useSendMutation } from '../api';
import { useCart } from '../lib/cart';
import { img } from '../components/ProductCard';
import { AddressForm, EMPTY_ADDRESS, focusFirstError, validateAddress, type Address } from '../components/AddressForm';

export default function Checkout() {
  const cart = useCart();
  const { data: profile } = useGetQuery({ path: '/me/profile' });
  const [send, { isLoading }] = useSendMutation();
  const navigate = useNavigate();
  const [addrId, setAddrId] = useState<string>('new');
  const [a, setA] = useState<Address>(EMPTY_ADDRESS);
  const [showErrors, setShowErrors] = useState(false);
  const [save, setSave] = useState(true);
  const placed = useRef(false); // after placing, the cart is empty on purpose: do not bounce to /cart
  useEffect(() => { if (profile?.addresses?.length) setAddrId(profile.addresses[0]._id); else if (profile) setA((x) => ({ ...x, name: x.name || profile.name, phone: x.phone || (profile.phone ?? '').replace(/\D/g, '').slice(-10) })); }, [profile]);
  if (!placed.current && !cart.busy && !(cart.items as any[]).length) return <Navigate to="/cart" replace />;
  const address = addrId === 'new' ? a : profile?.addresses?.find((x: any) => x._id === addrId);
  const place = async () => {
    // New address: check it here first and point at the wrong field, instead of a server error in the corner
    if (addrId === 'new') {
      const errs = validateAddress(a);
      if (Object.keys(errs).length) { setShowErrors(true); focusFirstError(errs); toast.error('Please fix the highlighted address fields'); return; }
    }
    try {
      const { _id: _ignoreId, label: _ignoreLabel, ...clean } = address ?? {};
      placed.current = true;
      if (addrId === 'new' && save) await send({ path: '/me/addresses', body: a }).unwrap().catch(() => { /* saving is a bonus; still place the order */ });
      // The method is only a default here; the customer picks the real one on the payment page.
      const r = await send({ path: '/checkout', body: { address: clean, method: 'upi' } }).unwrap();
      navigate(`/pay/${r.paymentId}?order=${r.orderId}&no=${r.orderNo}&total=${r.total}&method=upi`);
    } catch (e) { placed.current = false; toast.error(errMsg(e)); }
  };
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">Checkout</h1>
        <ol className="flex items-center gap-2 text-sm" aria-label="Steps">
          {['Cart', 'Address', 'Payment'].map((s, i) => (
            <li key={s} className="flex items-center gap-2">
              {i > 0 && <span className="h-px w-6 bg-paper-line dark:bg-night-line" />}
              <span className={cn('grid h-6 w-6 place-items-center rounded-full text-xs font-bold', i === 0 ? 'bg-mint text-white' : i === 1 ? 'bg-cobalt-500 text-white' : 'bg-ink/10 text-ink-muted dark:bg-white/10')}>{i === 0 ? <Check className="h-3.5 w-3.5" /> : i + 1}</span>
              <span className={i === 1 ? 'font-semibold' : 'text-ink-muted'}>{s}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr,360px]">
        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold"><MapPin className="h-5 w-5 text-cobalt-500" /> Delivery address</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {profile?.addresses?.map((x: any) => (
                <label key={x._id} className={cn('cursor-pointer rounded-field border-2 p-3 text-sm', addrId === x._id ? 'border-cobalt-500 bg-cobalt-50/50 dark:bg-cobalt-500/10' : 'border-paper-line dark:border-night-line')}>
                  <input type="radio" name="addr" className="sr-only" checked={addrId === x._id} onChange={() => setAddrId(x._id)} />
                  <b>{x.label} · {x.name}</b><br /><span className="text-ink-muted">{x.line1}, {x.city}, {x.state} {x.pincode}<br />{x.phone}</span>
                </label>
              ))}
              <label className={cn('cursor-pointer rounded-field border-2 border-dashed p-3 text-sm font-semibold', addrId === 'new' ? 'border-cobalt-500' : 'border-paper-line dark:border-night-line')}>
                <input type="radio" name="addr" className="sr-only" checked={addrId === 'new'} onChange={() => setAddrId('new')} />+ New address
              </label>
            </div>
            {addrId === 'new' && (
              <div className="mt-5 border-t border-paper-line pt-5 dark:border-night-line">
                <AddressForm value={a} onChange={setA} showErrors={showErrors} withLabel={save} />
                <label className="mt-4 flex items-center gap-2 text-sm"><input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} /> Save this address for next time</label>
              </div>
            )}
          </Card>
          <Card className="flex items-start gap-3 p-5 text-sm">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-mint" />
            <p className="text-ink-muted"><b className="text-ink dark:text-white">You choose how to pay on the next screen</b> — UPI (scan a QR code or enter your UPI ID), card or netbanking. If a payment fails, no money is taken and you can try again.</p>
          </Card>
        </div>
        <Card className="h-fit p-5">
          <h2 className="mb-3 font-semibold">Order summary</h2>
          <ul className="mb-4 space-y-3">{(cart.items as any[]).map((l) => <li key={l.productId} className="flex items-center gap-3 text-sm"><img src={img(l.product.image)} alt="" className="h-12 w-12 rounded-lg object-cover" /><span className="flex-1">{l.product.name}<span className="block text-xs text-ink-muted">Qty {l.qty}</span></span><b>{inr(l.product.price * l.qty)}</b></li>)}</ul>
          <dl className="space-y-1.5 border-t border-paper-line pt-3 text-sm dark:border-night-line">
            <div className="flex justify-between"><dt className="text-ink-muted">Items</dt><dd>{inr(cart.subtotal)}</dd></div>
            {!!cart.discount && <div className="flex justify-between text-mint"><dt>Discount</dt><dd>− {inr(cart.discount)}</dd></div>}
            <div className="flex justify-between"><dt className="text-ink-muted">Delivery</dt><dd>{cart.shipping ? inr(cart.shipping) : 'Free'}</dd></div>
            <div className="flex justify-between pt-2 text-lg font-bold"><dt>Total</dt><dd>{inr(cart.total)}</dd></div>
          </dl>
          <Button size="lg" className="mt-4 w-full justify-center" onClick={place} loading={isLoading} disabled={!address}>Continue to payment · {inr(cart.total)}</Button>
        </Card>
      </div>
    </div>
  );
}
