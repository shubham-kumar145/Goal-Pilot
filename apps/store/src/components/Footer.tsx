import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Facebook, Gift, HelpCircle, Instagram, Megaphone, Send, Store, Twitter, Youtube } from 'lucide-react';
import { toast } from 'sonner';
import { Logo, CATS } from './Header';

const ADMIN = import.meta.env.VITE_ADMIN_URL || 'http://localhost:5174';

const COLS: { title: string; links: [string, string][] }[] = [
  { title: 'About', links: [['/help#contact', 'Contact us'], ['/help', 'About us'], ['/sell', 'Sell with us'], ['/help#contact', 'Careers'], ['/help#contact', 'Press']] },
  { title: 'Help', links: [['/help#payments', 'Payments'], ['/help#shipping', 'Shipping'], ['/help#returns', 'Cancellation & returns'], ['/orders', 'Track your order'], ['/help', 'FAQ']] },
  { title: 'Consumer policy', links: [['/help#returns', 'Return policy'], ['/help#refunds', 'Refund policy'], ['/help#warranty', 'Warranty'], ['/help#terms', 'Terms of use'], ['/help#terms', 'Privacy'], ['/help#contact', 'Grievance redressal']] },
];
const SOCIAL: [any, string][] = [[Facebook, 'Facebook'], [Twitter, 'X (Twitter)'], [Instagram, 'Instagram'], [Youtube, 'YouTube']];
const PAY = ['UPI', 'VISA', 'Mastercard', 'RuPay', 'Netbanking'];

export function Footer() {
  const [email, setEmail] = useState('');
  return (
    <footer className="mt-20 bg-[#121427] text-white/80 dark:bg-[#0E0F12]">
      {/* Newsletter strip */}
      <div className="border-b border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-6 md:flex-row md:items-center">
          <div><p className="font-display text-lg font-bold text-white">Get deals before everyone else</p><p className="text-sm text-white/60">One email a week. New launches, price drops and coupon codes.</p></div>
          <form className="flex w-full max-w-md gap-2" onSubmit={(e) => { e.preventDefault(); if (!/^\S+@\S+\.\S+$/.test(email)) return toast.error('Enter a valid email'); toast.success('Subscribed! Watch your inbox for deals.'); setEmail(''); }}>
            <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" aria-label="Your email" placeholder="you@example.com" className="h-11 flex-1 rounded-full border border-white/15 bg-white/5 px-4 text-sm text-white outline-none placeholder:text-white/40 focus:border-tag" />
            <button className="inline-flex h-11 items-center gap-2 rounded-full bg-tag px-5 text-sm font-semibold text-ink hover:bg-tag-deep"><Send className="h-4 w-4" /> Subscribe</button>
          </form>
        </div>
      </div>

      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-[repeat(4,1fr),1px,1.3fr,1.3fr]">
        {COLS.map((c) => (
          <div key={c.title}>
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-white/45">{c.title}</p>
            {c.links.map(([to, l]) => <Link key={l} to={to} className="block py-1 text-sm text-white/80 hover:text-white hover:underline">{l}</Link>)}
          </div>
        ))}
        <div>
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-white/45">Shop</p>
          {CATS.map(([s, l]) => <Link key={s} to={`/products?category=${s}`} className="block py-1 text-sm text-white/80 hover:text-white hover:underline">{l}</Link>)}
        </div>
        <div className="hidden bg-white/10 lg:block" aria-hidden />
        <div className="text-sm">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-white/45">Mail us</p>
          <address className="not-italic leading-relaxed text-white/80">GoalPilot Gadgets (demo store)<br />2nd Floor, Main Road<br />Ranchi, Jharkhand 834001<br />India</address>
          <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-white/45">Social</p>
          <div className="flex gap-2">{SOCIAL.map(([Icon, n]) => <a key={n} href="#" onClick={(e) => e.preventDefault()} aria-label={n} className="grid h-9 w-9 place-items-center rounded-full bg-white/10 transition hover:bg-white/20"><Icon className="h-4 w-4" /></a>)}</div>
        </div>
        <div className="text-sm">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-white/45">Customer care</p>
          <p className="leading-relaxed text-white/80">Mon–Sat, 10 am to 7 pm<br />support@goalpilot.dev<br />+91 98765 43210</p>
          <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-white/45">Work with us</p>
          <a href={`${ADMIN}/seller/login`} className="block py-0.5 text-white/80 hover:text-white hover:underline">Seller log in</a>
          <a href={`${ADMIN}/login`} className="block py-0.5 text-white/80 hover:text-white hover:underline">Staff log in</a>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-5 text-sm">
          <Link to="/sell" className="flex items-center gap-1.5 text-white hover:text-tag"><Store className="h-4 w-4 text-tag" /> Become a seller</Link>
          <Link to="/sell" className="flex items-center gap-1.5 text-white hover:text-tag"><Megaphone className="h-4 w-4 text-tag" /> Advertise</Link>
          <Link to="/products?maxPrice=1999" className="flex items-center gap-1.5 text-white hover:text-tag"><Gift className="h-4 w-4 text-tag" /> Gift ideas</Link>
          <Link to="/help" className="flex items-center gap-1.5 text-white hover:text-tag"><HelpCircle className="h-4 w-4 text-tag" /> Help center</Link>
          <span className="text-white/50">© 2026 GoalPilot Gadgets · Demo store for SNH'26 WD-05 · Payments are simulated</span>
          <div className="flex flex-wrap gap-1.5 lg:ml-auto">{PAY.map((p) => <span key={p} className="rounded bg-white px-2 py-1 text-[10px] font-extrabold tracking-wide text-ink">{p}</span>)}</div>
        </div>
      </div>
      <div className="bg-black/20 py-3 text-center"><div className="inline-flex items-center gap-2 opacity-60 [&_span]:!text-white/60"><Logo /></div></div>
    </footer>
  );
}
