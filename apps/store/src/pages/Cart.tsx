import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, ShoppingBag, Trash2, TicketPercent } from 'lucide-react';
import { Button, Card, Empty, Input, PriceTag } from '@shared/ui';
import { inr } from '@shared/format';
import { useCart } from '../lib/cart';
import { img } from '../components/ProductCard';

export default function Cart() {
  const cart = useCart();
  const [code, setCode] = useState('');
  const navigate = useNavigate();
  const items: any[] = cart.items as any[];
  if (!items.length) return <div className="mx-auto max-w-3xl px-4 py-16"><Empty icon={<ShoppingBag className="h-7 w-7" />} title="Your cart is empty" text="Add something you like and it will wait here." action={<Link to="/products"><Button>Start shopping</Button></Link>} /></div>;
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="mb-6 text-3xl font-bold">Cart <span className="text-ink-muted">({cart.count})</span></h1>
      <div className="grid gap-6 lg:grid-cols-[1fr,360px]">
        <Card className="divide-y divide-paper-line dark:divide-night-line">
          {items.map((l) => (
            <div key={l.productId} className="flex gap-4 p-4">
              <Link to={`/p/${l.product.slug}`}><img src={img(l.product.image)} alt="" className="h-24 w-24 rounded-xl object-cover" /></Link>
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="text-xs text-ink-muted">{l.product.brand}</p>
                <Link to={`/p/${l.product.slug}`} className="font-semibold hover:text-cobalt-600">{l.product.name}</Link>
                {l.product.stock < l.qty && <p className="text-xs text-rose">Only {l.product.stock} left</p>}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div className="flex items-center rounded-full border border-paper-line dark:border-night-line">
                    <button aria-label="Less" className="p-2" onClick={() => cart.setQty(l.productId, l.qty - 1)}><Minus className="h-3.5 w-3.5" /></button>
                    <span className="w-7 text-center text-sm font-semibold">{l.qty}</span>
                    <button aria-label="More" className="p-2" onClick={() => cart.setQty(l.productId, Math.min(10, l.product.stock, l.qty + 1))}><Plus className="h-3.5 w-3.5" /></button>
                  </div>
                  <PriceTag price={l.product.price * l.qty} size="sm" />
                  <button aria-label={`Remove ${l.product.name}`} onClick={() => cart.setQty(l.productId, 0)} className="p-2 text-ink-muted hover:text-rose"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
            </div>
          ))}
        </Card>
        <div className="space-y-4">
          <Card className="p-5">
            <p className="mb-2 flex items-center gap-2 font-semibold"><TicketPercent className="h-4 w-4 text-cobalt-500" /> Coupon</p>
            {cart.couponCode ? (
              <div className="flex items-center justify-between rounded-field bg-tag/20 px-3 py-2 text-sm"><b>{cart.couponCode}</b><button className="font-medium text-rose" onClick={() => cart.applyCoupon(null)}>Remove</button></div>
            ) : (
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (code) cart.applyCoupon(code); }}>
                <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="WELCOME10" aria-label="Coupon code" />
                <Button type="submit" variant="outline">Apply</Button>
              </form>
            )}
            {cart.couponError && <p className="mt-2 text-xs text-rose">{cart.couponError}</p>}
            <p className="mt-2 text-xs text-ink-muted">Try WELCOME10, FESTIVE500 or AUDIO15.</p>
          </Card>
          <Card className="p-5">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-ink-muted">Items</dt><dd className="tabular-nums">{inr(cart.subtotal)}</dd></div>
              {!!cart.discount && <div className="flex justify-between text-mint"><dt>Coupon discount</dt><dd>− {inr(cart.discount)}</dd></div>}
              <div className="flex justify-between"><dt className="text-ink-muted">Delivery</dt><dd>{cart.shipping ? inr(cart.shipping) : 'Free'}</dd></div>
              <div className="flex justify-between border-t border-paper-line pt-3 text-lg font-bold dark:border-night-line"><dt>Total</dt><dd className="tabular-nums">{inr(cart.total)}</dd></div>
            </dl>
            {cart.subtotal < 999 && <p className="mt-2 text-xs text-ink-muted">Add {inr(999 - cart.subtotal)} more for free delivery.</p>}
            <Button size="lg" className="mt-4 w-full justify-center" onClick={() => navigate(cart.loggedIn ? '/checkout' : '/login?next=/checkout')}>{cart.loggedIn ? 'Go to checkout' : 'Log in to check out'}</Button>
          </Card>
        </div>
      </div>
    </div>
  );
}
