import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Avatar, Button, Card, Field, Input } from '@shared/ui';
import { cn } from '@shared/cn';
import { errMsg } from '@shared/api';
import { useSendMutation } from '../api';
import { PageHeader } from '../components/Layout';
import { ROLE_INFO, useAuth } from '../lib/auth';

const COLORS = ['#2F5BFF', '#0E9F6E', '#F59F00', '#EC4899', '#7C3AED', '#0EA5E9', '#14162B'];

export default function Profile() {
  const { user } = useAuth();
  const [send, { isLoading }] = useSendMutation();
  const [f, setF] = useState({ name: '', phone: '', city: '', avatarColor: '', storeName: '', gstin: '' });
  const [pw, setPw] = useState({ current: '', next: '' });
  useEffect(() => { if (user) setF({ name: user.name, phone: user.phone ?? '', city: user.city ?? '', avatarColor: user.avatarColor ?? COLORS[0], storeName: user.seller?.storeName ?? '', gstin: user.seller?.gstin ?? '' }); }, [user]);
  if (!user) return null;
  const seller = user.role === 'seller';
  const save = async () => { try { await send({ path: '/auth/me', method: 'PATCH', body: seller ? f : { name: f.name, phone: f.phone, city: f.city, avatarColor: f.avatarColor } }).unwrap(); toast.success('Profile saved'); } catch (e) { toast.error(errMsg(e)); } };
  const changePw = async () => { try { await send({ path: '/auth/me/password', body: pw }).unwrap(); toast.success('Password changed'); setPw({ current: '', next: '' }); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <>
      <PageHeader title="My profile" text={ROLE_INFO[user.role]?.text} />
      <div className="grid gap-4 lg:grid-cols-[1fr,1fr]">
        <Card className="space-y-4 p-5">
          <div className="flex items-center gap-4">
            <Avatar name={f.name} color={f.avatarColor} size={64} />
            <div>
              <p className="font-display text-xl font-semibold">{user.name}</p>
              <p className="text-sm text-ink-muted">{user.email} · {ROLE_INFO[user.role]?.label}{user.refundLimit ? ` · refund limit ₹${user.refundLimit.toLocaleString('en-IN')}` : ''}</p>
            </div>
          </div>
          <div className="flex gap-2" role="radiogroup" aria-label="Avatar colour">
            {COLORS.map((c) => <button key={c} role="radio" aria-checked={f.avatarColor === c} aria-label={c} onClick={() => setF({ ...f, avatarColor: c })} className={cn('h-7 w-7 rounded-full ring-offset-2 dark:ring-offset-night', f.avatarColor === c && 'ring-2 ring-ink dark:ring-white')} style={{ background: c }} />)}
          </div>
          <Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Phone"><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
            <Field label="City"><Input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></Field>
          </div>
          {seller && <div className="grid gap-4 sm:grid-cols-2"><Field label="Store name"><Input value={f.storeName} onChange={(e) => setF({ ...f, storeName: e.target.value })} /></Field><Field label="GSTIN"><Input value={f.gstin} onChange={(e) => setF({ ...f, gstin: e.target.value })} /></Field></div>}
          <Button variant={seller ? 'seller' : 'primary'} onClick={save} loading={isLoading}>Save profile</Button>
        </Card>
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">Change password</h2>
          <Field label="Current password"><Input type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
          <Field label="New password" hint="At least 6 characters"><Input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
          <Button variant="outline" onClick={changePw} disabled={pw.next.length < 6}>Change password</Button>
          <div className="rounded-field bg-paper p-3 text-sm dark:bg-night">
            <p className="font-semibold">What you can do</p>
            <p className="mt-1 text-ink-muted">{user.permissions?.join(', ') || '—'}</p>
          </div>
        </Card>
      </div>
    </>
  );
}
