import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ShieldCheck, Store, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Field, Input } from '@shared/ui';
import { cn } from '@shared/cn';
import { errMsg } from '@shared/api';
import { useSendMutation } from '../api';
import { ROLE_INFO } from '../lib/auth';

const STORE_URL = import.meta.env.VITE_STORE_URL || 'http://localhost:5173';

export default function Login({ initial = 'staff' }: { initial?: 'staff' | 'seller' }) {
  const [portal, setPortal] = useState<'staff' | 'seller'>(initial);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [send, { isLoading }] = useSendMutation();
  const navigate = useNavigate();
  const seller = portal === 'seller';

  const go = (role: string) => navigate(role === 'seller' ? '/seller' : '/admin');
  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await send({ path: '/auth/login', body: { email, password, portal } }).unwrap();
      toast.success(`Welcome back, ${r.user.name.split(' ')[0]}`);
      go(r.user.role);
    } catch (err) { toast.error(errMsg(err)); }
  };
  const demo = async (role: string) => {
    try {
      const r = await send({ path: '/auth/demo-login', body: { role } }).unwrap();
      toast.success(`Logged in as ${ROLE_INFO[role].label}`);
      go(r.user.role);
    } catch (err) { toast.error(errMsg(err)); }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr,1fr]">
      {/* Left: what this portal is */}
      <section className={cn('relative hidden flex-col justify-between overflow-hidden p-10 text-white lg:flex', seller ? 'bg-emerald-700' : 'bg-ink')}>
        <div className="flex items-center gap-2.5">
          <svg width="34" height="34" viewBox="0 0 64 64" aria-hidden><rect width="64" height="64" rx="16" fill={seller ? '#fff' : '#2F5BFF'} /><path d="M14 40 L32 14 L50 40 L32 33 Z" fill={seller ? '#0E9F6E' : '#fff'} /><circle cx="32" cy="46" r="5" fill="#FFC83D" /></svg>
          <span className="font-display text-xl font-bold">GoalPilot {seller ? 'Seller Portal' : 'Staff Admin'}</span>
        </div>
        {seller ? (
          <div className="max-w-md">
            <h1 className="font-display text-5xl font-bold leading-[1.05]">Sell your gadgets to shoppers across India.</h1>
            <p className="mt-5 text-lg text-white/80">Add products, keep stock right, ship orders and see what you earn. The store keeps a 10% fee; the rest is yours.</p>
          </div>
        ) : (
          <div className="max-w-lg">
            <p className="mb-6 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm"><Sparkles className="h-4 w-4 text-tag" /> Type a goal. GoalPilot does the clicks.</p>
            <div className="rounded-2xl bg-white/[.06] p-5 ring-1 ring-white/10">
              <p className="font-display text-2xl leading-snug">"Retry all failed payments from yesterday above ₹2,000"</p>
              <ol className="mt-5 space-y-3 text-sm">
                {['Find 15 failed payments', 'Open Payments with filters', 'Retry each one, switch gateway on timeout', 'Check every new status'].map((t, i) => (
                  <li key={t} className="flex items-center gap-3"><span className="grid h-6 w-6 place-items-center rounded-full bg-mint text-xs font-bold">{i + 1}</span>{t}</li>
                ))}
              </ol>
              <p className="mt-5 font-display text-3xl font-bold text-tag">58 clicks → 1 sentence</p>
            </div>
          </div>
        )}
        <p className="text-sm text-white/50">SNH'26 · WD-05 WebIntentOS</p>
      </section>

      {/* Right: the form */}
      <section className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div role="tablist" className="mb-8 grid grid-cols-2 gap-1 rounded-field bg-ink/5 p-1 dark:bg-white/5">
            {(['staff', 'seller'] as const).map((p) => (
              <button key={p} role="tab" aria-selected={portal === p} onClick={() => setPortal(p)}
                className={cn('flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition', portal === p ? (p === 'seller' ? 'bg-emerald-500 text-white' : 'bg-ink text-white dark:bg-white dark:text-ink') : 'text-ink-muted')}>
                {p === 'staff' ? <ShieldCheck className="h-4 w-4" /> : <Store className="h-4 w-4" />} {p === 'staff' ? 'Staff' : 'Seller'}
              </button>
            ))}
          </div>
          <h2 className="text-3xl font-bold">{seller ? 'Seller log in' : 'Staff log in'}</h2>
          <p className="mt-1 text-sm text-ink-muted">{seller ? 'For marketplace sellers. Shoppers use the store login.' : 'For shop staff: Viewer, Support, Manager and Admin.'}</p>

          <form onSubmit={login} className="mt-6 space-y-4">
            <Field label="Email"><Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={seller ? 'seller@goalpilot.dev' : 'support@goalpilot.dev'} /></Field>
            <Field label="Password">
              <div className="relative">
                <Input type={showPw ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" aria-label={showPw ? 'Hide password' : 'Show password'} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-ink-muted" onClick={() => setShowPw((s) => !s)}>{showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
              </div>
            </Field>
            <Button type="submit" size="lg" variant={seller ? 'seller' : 'secondary'} className="w-full justify-center" loading={isLoading}>Log in</Button>
          </form>

          <div className="mt-8">
            <p className="mb-3 text-sm font-semibold">One-click demo {seller ? 'seller' : 'staff'} login <span className="font-normal text-ink-muted">(password demo1234)</span></p>
            <div className="grid gap-2 sm:grid-cols-2">
              {(seller ? ['seller'] : ['viewer', 'support', 'manager', 'admin']).map((r) => (
                <button key={r} onClick={() => demo(r)} className="rounded-field border border-paper-line bg-white p-3 text-left transition hover:border-ink/30 dark:border-night-line dark:bg-night-card">
                  <span className="flex items-center gap-2 text-sm font-semibold"><span className="h-2 w-2 rounded-full" style={{ background: ROLE_INFO[r].color }} />Login as {ROLE_INFO[r].label}</span>
                  <span className="mt-0.5 block text-xs text-ink-muted">{ROLE_INFO[r].text}</span>
                </button>
              ))}
            </div>
          </div>

          <p className="mt-8 text-sm text-ink-muted">
            {seller ? <>New seller? <Link to="/seller/signup" className="font-semibold text-emerald-600 hover:underline">Create a seller account</Link> · </> : null}
            Shopping? <a href={`${STORE_URL}/login`} className="font-semibold text-cobalt-600 hover:underline">Go to the store</a>
          </p>
        </div>
      </section>
    </div>
  );
}

export function SellerSignup() {
  const [f, setF] = useState({ name: '', email: '', password: '', phone: '', city: '', storeName: '', gstin: '' });
  const [send, { isLoading }] = useSendMutation();
  const navigate = useNavigate();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await send({ path: '/auth/signup', body: { ...f, accountType: 'seller' } }).unwrap();
      toast.success('Seller account created. Add your first product!');
      navigate('/seller/products?new=1');
    } catch (err) { toast.error(errMsg(err)); }
  };
  return (
    <div className="min-h-screen bg-emerald-50/50 px-4 py-10 dark:bg-night">
      <div className="mx-auto max-w-xl">
        <Link to="/seller/login" className="text-sm font-semibold text-emerald-700">Back to seller log in</Link>
        <h1 className="mt-4 text-4xl font-bold">Become a seller</h1>
        <p className="mt-2 text-ink-muted">Takes two minutes. You can start listing products right away.</p>
        <form onSubmit={submit} className="mt-8 grid gap-4 rounded-card border border-paper-line bg-white p-6 dark:border-night-line dark:bg-night-card sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Store name"><Input required value={f.storeName} onChange={set('storeName')} placeholder="e.g. Sharma Electronics" /></Field></div>
          <Field label="Your name"><Input required minLength={2} value={f.name} onChange={set('name')} /></Field>
          <Field label="Phone"><Input value={f.phone} onChange={set('phone')} inputMode="tel" /></Field>
          <Field label="Email"><Input type="email" required value={f.email} onChange={set('email')} /></Field>
          <Field label="Password" hint="At least 6 characters"><Input type="password" required minLength={6} value={f.password} onChange={set('password')} /></Field>
          <Field label="City"><Input value={f.city} onChange={set('city')} /></Field>
          <Field label="GSTIN (optional)"><Input value={f.gstin} onChange={set('gstin')} /></Field>
          <div className="sm:col-span-2"><Button type="submit" variant="seller" size="lg" className="w-full justify-center" loading={isLoading}>Create seller account</Button></div>
        </form>
      </div>
    </div>
  );
}
