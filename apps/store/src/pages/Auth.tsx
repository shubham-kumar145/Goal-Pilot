import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Field, Input } from '@shared/ui';
import { errMsg } from '@shared/api';
import { useSendMutation } from '../api';
import { connectLive } from '../lib/live';
import { Logo } from '../components/Header';

const ADMIN = import.meta.env.VITE_ADMIN_URL || 'http://localhost:5174';

function Frame({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-[calc(100vh-8rem)] place-items-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center"><Logo /></div>
        <div className="rounded-2xl border border-paper-line bg-white p-7 dark:border-night-line dark:bg-night-card">
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="mb-6 mt-1 text-sm text-ink-muted">{text}</p>
          {children}
        </div>
        <p className="mt-6 text-center text-xs text-ink-muted">Selling on GoalPilot? <a className="font-semibold text-emerald-600" href={`${ADMIN}/seller/login`}>Seller log in</a> · Shop staff? <a className="font-semibold" href={`${ADMIN}/login`}>Staff log in</a></p>
      </div>
    </div>
  );
}

function useAfterLogin() {
  const [sp] = useSearchParams();
  const navigate = useNavigate();
  return async () => { connectLive(); navigate(sp.get('next') || '/'); };
}

export function Login() {
  const [f, setF] = useState({ email: '', password: '' });
  const [show, setShow] = useState(false);
  const [send, { isLoading }] = useSendMutation();
  const after = useAfterLogin();
  const [sp] = useSearchParams();
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try { const r = await send({ path: '/auth/login', body: { ...f, portal: 'store' } }).unwrap(); toast.success(`Welcome back, ${r.user.name.split(' ')[0]}!`); await after(); } catch (err) { toast.error(errMsg(err)); }
  };
  const demo = async () => { try { await send({ path: '/auth/demo-login', body: { role: 'customer' } }).unwrap(); toast.success('Logged in as Rahul (demo shopper)'); await after(); } catch (err) { toast.error(errMsg(err)); } };
  return (
    <Frame title="Log in to shop" text="Track orders, save addresses and cards, and check out faster.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email"><Input type="email" required autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Password">
          <div className="relative"><Input type={show ? 'text' : 'password'} required autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
            <button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-ink-muted">{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div>
        </Field>
        <Button type="submit" size="lg" className="w-full justify-center" loading={isLoading}>Log in</Button>
      </form>
      <Button variant="outline" className="mt-3 w-full justify-center" onClick={demo}>Try the demo shopper (Rahul)</Button>
      <p className="mt-5 text-center text-sm">New here? <Link to={`/signup${sp.get('next') ? `?next=${sp.get('next')}` : ''}`} className="font-semibold text-cobalt-600">Create an account</Link></p>
    </Frame>
  );
}

export function Signup() {
  const [f, setF] = useState({ name: '', email: '', password: '', phone: '', city: '' });
  const [send, { isLoading }] = useSendMutation();
  const after = useAfterLogin();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await send({ path: '/auth/signup', body: { ...f, accountType: 'customer' } }).unwrap(); toast.success('Account created. Happy shopping!'); await after(); } catch (err) { toast.error(errMsg(err)); }
  };
  return (
    <Frame title="Create your account" text="It takes less than a minute.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Full name"><Input required minLength={2} autoComplete="name" value={f.name} onChange={set('name')} /></Field>
        <Field label="Email"><Input type="email" required autoComplete="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Password" hint="At least 6 characters"><Input type="password" required minLength={6} autoComplete="new-password" value={f.password} onChange={set('password')} /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Phone"><Input inputMode="tel" value={f.phone} onChange={set('phone')} /></Field><Field label="City"><Input value={f.city} onChange={set('city')} /></Field></div>
        <Button type="submit" size="lg" className="w-full justify-center" loading={isLoading}>Create account</Button>
      </form>
      <p className="mt-5 text-center text-sm">Have an account? <Link to="/login" className="font-semibold text-cobalt-600">Log in</Link></p>
    </Frame>
  );
}
