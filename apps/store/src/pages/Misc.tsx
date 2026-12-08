import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Heart, Store, BarChart3, Truck, Wallet } from 'lucide-react';
import { Button, Empty, Skeleton } from '@shared/ui';
import { useGetQuery } from '../api';
import { ProductCard } from '../components/ProductCard';

const ADMIN = import.meta.env.VITE_ADMIN_URL || 'http://localhost:5174';

export function Wishlist() {
  const { data } = useGetQuery({ path: '/me/wishlist' });
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="mb-6 text-3xl font-bold">Wishlist</h1>
      {!data ? <Skeleton className="h-64" /> : !data.items.length ? <Empty icon={<Heart className="h-7 w-7" />} title="Nothing saved yet" text="Tap the heart on any product to save it here." action={<Link to="/products"><Button>Browse products</Button></Link>} /> : (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">{data.items.map((p: any) => <ProductCard key={p._id} p={p} wished />)}</div>
      )}
    </div>
  );
}

export function Sell() {
  return (
    <div className="bg-emerald-50/60 dark:bg-night">
      <div className="mx-auto max-w-5xl px-4 py-16">
        <p className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-3 py-1 text-sm font-semibold text-white"><Store className="h-4 w-4" /> GoalPilot for sellers</p>
        <h1 className="mt-5 max-w-2xl font-display text-5xl font-extrabold leading-[1.02]">Put your gadgets in front of shoppers across India.</h1>
        <p className="mt-4 max-w-xl text-lg text-ink-muted dark:text-white/60">Free to join. List products in minutes. We charge 10% only when you sell.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <a href={`${ADMIN}/seller/signup`}><Button size="lg" variant="seller">Create a seller account</Button></a>
          <a href={`${ADMIN}/seller/login`}><Button size="lg" variant="outline">Seller log in</Button></a>
        </div>
        <div className="mt-14 grid gap-4 sm:grid-cols-3">
          {[[BarChart3, 'See your sales', 'A dashboard with sales, earnings and top products.'], [Truck, 'Ship with ease', 'Mark orders packed and shipped from one page.'], [Wallet, 'Weekly payouts', 'Earnings go to your bank account every week.']].map(([Icon, t, s]: any) => (
            <div key={t} className="rounded-card border border-emerald-500/20 bg-white p-5 dark:bg-night-card"><Icon className="h-6 w-6 text-emerald-500" /><p className="mt-3 font-semibold">{t}</p><p className="mt-1 text-sm text-ink-muted">{s}</p></div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Help() {
  const { hash } = useLocation();
  // Footer links like /help#returns: scroll to that section
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [hash]);
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-4xl font-bold">Help</h1>
      {[['shipping', 'Shipping', 'We ship all over India. Orders above ₹999 ship free; smaller orders cost ₹49. Most orders arrive in 3–5 working days (metro cities 2–3 days).'],
        ['returns', 'Returns and cancellation', 'Cancel any order before it ships from My Orders. Return damaged, faulty or not-as-described items within 7 days of delivery.'],
        ['refunds', 'Refunds', 'Request a refund from My Orders: pick the product, tell us what went wrong and add photos if you can. Approved refunds go back to your original payment method in 5–7 working days.'],
        ['payments', 'Payments', 'We accept UPI (scan a QR code or enter your UPI ID), cards and netbanking. If a payment fails, no money is taken. Try again from your order page, or our team will retry it for you.'],
        ['warranty', 'Warranty', 'Electronics come with the brand warranty, usually 1 year. Keep your invoice (download it from My Orders) for warranty claims at the brand service centre.'],
        ['terms', 'Terms and privacy', 'This is a demo store: payments are simulated and no real money moves. We only keep what we need to deliver your order; saved cards store just the last 4 digits.'],
        ['contact', 'Contact us', 'Email support@goalpilot.dev or call +91 98765 43210, 10am–7pm, Monday to Saturday. Or ask the shop helper in the bottom right corner.']].map(([id, t, s]) => (
        <section key={id} id={id} className="mt-8 scroll-mt-36"><h2 className="text-xl font-bold">{t}</h2><p className="mt-2 leading-relaxed text-ink-soft dark:text-white/70">{s}</p></section>
      ))}
    </div>
  );
}

export function NotFound() {
  return (
    <div className="grid min-h-[60vh] place-items-center px-4 text-center">
      <div>
        <span className="price-tag relative inline-block bg-tag py-2 pl-7 pr-4 font-display text-6xl font-extrabold text-ink">404</span>
        <h1 className="mt-6 text-3xl font-bold">This shelf is empty</h1>
        <p className="mt-2 text-ink-muted">The page you wanted is not here. It may have moved.</p>
        <div className="mt-6 flex justify-center gap-3"><Link to="/"><Button>Go to home</Button></Link><Link to="/products"><Button variant="outline">Browse products</Button></Link></div>
      </div>
    </div>
  );
}
