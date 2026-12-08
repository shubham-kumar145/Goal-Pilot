import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3, Bell, Boxes, ChevronRight, ClipboardList, CreditCard, FileClock, Gauge, LayoutDashboard, LogOut, Menu, Moon, Package,
  ReceiptIndianRupee, Settings, ShieldCheck, Sparkles, Star, Store, Sun, TicketPercent, User, Users, X, History, Wallet, ExternalLink, GalleryHorizontal,
} from 'lucide-react';
import { Avatar, Badge, Button } from '@shared/ui';
import { cn } from '@shared/cn';
import { useTheme } from '@shared/theme';
import { useAuth, ROLE_INFO } from '../lib/auth';
import { api, useGetQuery, useSendMutation } from '../api';
import { useAppDispatch, useAppSelector } from '../store';
import { gp } from '../goalpilot/gpSlice';
import { connectSocket, disconnectSocket, setNavigator } from '../lib/socket';
import { GoalBox } from '../goalpilot/GoalBox';
import { GoalPanel } from '../goalpilot/GoalPanel';

type NavItem = { to: string; label: string; icon: any; perm?: string; count?: string };
const STAFF_NAV: { title: string; items: NavItem[] }[] = [
  { title: 'Overview', items: [{ to: '/admin', label: 'Dashboard', icon: LayoutDashboard }, { to: '/admin/analytics', label: 'All stats', icon: Gauge }] },
  { title: 'Sales', items: [{ to: '/admin/orders', label: 'Orders', icon: ClipboardList }, { to: '/admin/payments', label: 'Payments', icon: CreditCard, count: 'failed' }, { to: '/admin/refunds', label: 'Refunds', icon: ReceiptIndianRupee, count: 'refunds' }] },
  { title: 'Catalogue', items: [{ to: '/admin/products', label: 'Products', icon: Package }, { to: '/admin/coupons', label: 'Coupons', icon: TicketPercent }, { to: '/admin/banners', label: 'Store banners', icon: GalleryHorizontal, perm: 'banner.manage' }, { to: '/admin/reviews', label: 'Reviews', icon: Star }] },
  { title: 'People', items: [{ to: '/admin/customers', label: 'Customers', icon: Users }, { to: '/admin/sellers', label: 'Sellers', icon: Store }, { to: '/admin/team', label: 'Team & roles', icon: ShieldCheck, perm: 'user.manage' }] },
  { title: 'Insights', items: [{ to: '/admin/reports', label: 'Reports', icon: BarChart3 }, { to: '/admin/goalpilot', label: 'GoalPilot history', icon: History }, { to: '/admin/audit', label: 'Audit log', icon: FileClock }] },
  { title: 'Setup', items: [{ to: '/admin/settings', label: 'Settings', icon: Settings }] },
];
const SELLER_NAV: { title: string; items: NavItem[] }[] = [
  { title: 'My shop', items: [{ to: '/seller', label: 'Dashboard', icon: LayoutDashboard }, { to: '/seller/products', label: 'My products', icon: Boxes }, { to: '/seller/orders', label: 'My orders', icon: ClipboardList, count: 'toShip' }, { to: '/seller/reviews', label: 'Reviews', icon: Star }] },
  { title: 'Account', items: [{ to: '/seller/earnings', label: 'Earnings', icon: Wallet }, { to: '/seller/profile', label: 'Profile', icon: User }] },
];

function Brand({ seller }: { seller?: boolean }) {
  return (
    <Link to={seller ? '/seller' : '/admin'} className="flex items-center gap-2.5 px-2">
      <svg width="30" height="30" viewBox="0 0 64 64" aria-hidden><rect width="64" height="64" rx="16" fill={seller ? '#0E9F6E' : '#2F5BFF'} /><path d="M14 40 L32 14 L50 40 L32 33 Z" fill="#fff" /><circle cx="32" cy="46" r="5" fill="#FFC83D" /></svg>
      <span className="leading-tight">
        <span className="block font-display text-[17px] font-bold">GoalPilot</span>
        <span className="block text-[11px] text-ink-muted dark:text-white/50">{seller ? 'Seller Portal' : 'Staff Admin'}</span>
      </span>
    </Link>
  );
}

const STORE_URL = (import.meta as any).env?.VITE_STORE_URL || 'http://localhost:5173';

function Sidebar({ seller, onNav }: { seller?: boolean; onNav?: () => void }) {
  const { can } = useAuth();
  const nav = seller ? SELLER_NAV : STAFF_NAV;
  // Small live counters next to menu items (work waiting for you)
  const { data: dash } = useGetQuery({ path: '/admin/dashboard' }, { skip: seller || !can('dashboard.read'), pollingInterval: 60000 });
  const { data: sum } = useGetQuery({ path: '/seller/orders-summary' }, { skip: !seller, pollingInterval: 60000 });
  const counts: Record<string, number | undefined> = { failed: dash?.failedTotal, refunds: dash?.pendingRefunds, toShip: sum ? sum.counts.placed + sum.counts.packed : undefined };
  return (
    <nav aria-label="Main" className="scroll-thin flex h-full flex-col gap-5 overflow-y-auto px-3 py-5">
      <Brand seller={seller} />
      {nav.map((g) => (
        <div key={g.title}>
          <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-ink-muted/80 dark:text-white/40">{g.title}</p>
          {g.items.filter((i) => !i.perm || can(i.perm)).map((i) => {
            const n = i.count ? counts[i.count] : undefined;
            return (
              <NavLink key={i.to} to={i.to} end={i.to === '/admin' || i.to === '/seller'} onClick={onNav}
                className={({ isActive }) => cn('group flex items-center gap-3 rounded-field px-3 py-2 text-sm font-medium transition-colors',
                  isActive ? (seller ? 'bg-emerald-500 text-white shadow-sm' : 'bg-ink text-white shadow-sm dark:bg-white dark:text-ink') : 'text-ink-soft hover:bg-ink/5 dark:text-white/70 dark:hover:bg-white/5')}>
                {({ isActive }) => <>
                  <i.icon className="h-[18px] w-[18px]" /> <span className="flex-1">{i.label}</span>
                  {!!n && <span className={cn('min-w-[22px] rounded-full px-1.5 text-center text-[11px] font-bold tabular-nums', isActive ? 'bg-white/20 text-current' : i.count === 'failed' ? 'bg-rose-soft text-rose dark:bg-rose/15' : 'bg-amber-soft text-[#9A6200] dark:bg-amber/15 dark:text-amber')}>{n > 99 ? '99+' : n}</span>}
                </>}
              </NavLink>
            );
          })}
        </div>
      ))}
      <a href={STORE_URL} target="_blank" rel="noreferrer" className="mt-auto flex items-center gap-2 rounded-field border border-dashed border-paper-line px-3 py-2 text-sm text-ink-muted hover:border-ink/30 hover:text-ink dark:border-night-line dark:hover:text-white">
        <ExternalLink className="h-4 w-4" /> Visit the store
      </a>
    </nav>
  );
}

function Notifications() {
  const [open, setOpen] = useState(false);
  const { data } = useGetQuery({ path: '/admin/notifications' }, { pollingInterval: 60000 });
  const items = data?.items ?? [];
  return (
    <div className="relative">
      <Button variant="ghost" size="icon" aria-label={`Notifications (${items.length})`} onClick={() => setOpen((o) => !o)}>
        <Bell className="h-5 w-5" />
        {items.length > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose" />}
      </Button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-80 rounded-card border border-paper-line bg-white p-2 shadow-float dark:border-night-line dark:bg-night-card" onMouseLeave={() => setOpen(false)}>
          <p className="px-2 py-1.5 text-sm font-semibold">Notifications</p>
          {!items.length && <p className="px-2 py-3 text-sm text-ink-muted">All clear.</p>}
          {items.map((n: any) => (
            <Link key={n.id} to={`/admin${n.link}`} onClick={() => setOpen(false)} className="flex gap-2.5 rounded-field px-2 py-2 text-sm hover:bg-ink/5 dark:hover:bg-white/5">
              <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.kind === 'danger' ? 'bg-rose' : n.kind === 'warning' ? 'bg-amber' : 'bg-cobalt-500')} />
              {n.text}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function Crumbs() {
  const { pathname } = useLocation();
  const parts = pathname.split('/').filter(Boolean);
  return (
    <ol className="hidden items-center gap-1 text-sm text-ink-muted md:flex" aria-label="Breadcrumb">
      {parts.map((p, i) => (
        <li key={i} className="flex items-center gap-1">
          {i > 0 && <ChevronRight className="h-3.5 w-3.5" />}
          {i < parts.length - 1 ? <Link to={'/' + parts.slice(0, i + 1).join('/')} className="hover:text-ink dark:hover:text-white">{p === 'admin' ? 'Admin' : p === 'seller' ? 'Seller' : p}</Link>
            : <span className="font-medium capitalize text-ink dark:text-white">{p.length > 20 ? 'Detail' : p.replace('-', ' ')}</span>}
        </li>
      ))}
    </ol>
  );
}

export function Shell({ seller }: { seller?: boolean }) {
  const { user } = useAuth();
  const [mobile, setMobile] = useState(false);
  const [send] = useSendMutation();
  const { dark, toggle } = useTheme(user?.prefs?.theme, (theme) => { send({ path: '/auth/me/prefs', method: 'PATCH', body: { theme } }); });
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const panelOpen = useAppSelector((s) => s.gp.panelOpen);
  const role = ROLE_INFO[user?.role ?? 'viewer'];

  useEffect(() => { setNavigator((p) => navigate(p)); }, [navigate]);
  useEffect(() => { if (user && !seller) connectSocket().catch(() => {}); return () => {}; }, [user, seller]);
  useEffect(() => {
    if (seller) return;
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); dispatch(gp.openBox(true)); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [dispatch, seller]);

  // Clear every cached answer (incl. "who am I") so nothing from this account stays on screen
  const logout = async () => { await send({ path: '/auth/logout' }); disconnectSocket(); dispatch(api.util.resetApiState()); navigate(seller ? '/seller/login' : '/login', { replace: true }); };

  return (
    <div className={cn('min-h-screen', seller && 'seller-theme')}>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-paper-line bg-white dark:border-night-line dark:bg-night-card lg:block"><Sidebar seller={seller} /></aside>
      {mobile && (
        <div className="fixed inset-0 z-50 lg:hidden" onClick={() => setMobile(false)}>
          <div className="absolute inset-0 bg-ink/40" />
          <aside className="relative h-full w-64 bg-white dark:bg-night-card" onClick={(e) => e.stopPropagation()}>
            <button aria-label="Close menu" className="absolute right-3 top-4 p-1" onClick={() => setMobile(false)}><X className="h-5 w-5" /></button>
            <Sidebar seller={seller} onNav={() => setMobile(false)} />
          </aside>
        </div>
      )}
      <div className={cn('transition-[padding] lg:pl-60', panelOpen && !seller && 'xl:pr-[420px]')}>
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-paper-line bg-paper/85 px-4 backdrop-blur dark:border-night-line dark:bg-night/85 sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu" onClick={() => setMobile(true)}><Menu className="h-5 w-5" /></Button>
          <Crumbs />
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            {!seller && (
              <button onClick={() => dispatch(gp.openBox(true))} data-gp-id="ask-goalpilot"
                className="group flex h-10 items-center gap-2 rounded-full bg-ink pl-3 pr-2 text-sm font-semibold text-white shadow-pop transition hover:bg-cobalt-600 dark:bg-cobalt-500">
                <Sparkles className="h-4 w-4 text-tag" /> <span className="hidden sm:inline">Ask GoalPilot</span>
                <kbd className="hidden rounded-md bg-white/15 px-1.5 py-0.5 text-[11px] font-medium sm:inline">Ctrl K</kbd>
              </button>
            )}
            {!seller && <Notifications />}
            <Button variant="ghost" size="icon" aria-label={dark ? 'Light mode' : 'Dark mode'} onClick={toggle}>{dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}</Button>
            <div className="flex items-center gap-2 border-l border-paper-line pl-2 dark:border-night-line sm:pl-3">
              <Link to={seller ? '/seller/profile' : '/admin/profile'} className="flex items-center gap-2">
                <Avatar name={user?.name} color={user?.avatarColor} size={34} />
                <span className="hidden text-left leading-tight md:block">
                  <span className="block text-sm font-semibold">{user?.name}</span>
                  <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold" style={{ color: role.color }}><span className="h-1.5 w-1.5 rounded-full" style={{ background: role.color }} />{role.label}{user?.seller?.storeName ? ` · ${user.seller.storeName}` : ''}</span>
                </span>
              </Link>
              <Button variant="ghost" size="icon" aria-label="Log out" onClick={logout}><LogOut className="h-[18px] w-[18px]" /></Button>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6"><Outlet /></main>
      </div>
      {!seller && <GoalBox />}
      {!seller && <GoalPanel />}
    </div>
  );
}

export function PageHeader({ title, text, actions, badge }: { title: string; text?: string; actions?: ReactNode; badge?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold sm:text-[28px]">{title}{badge}</h1>
        {text && <p className="mt-1 max-w-2xl text-sm text-ink-muted dark:text-white/60">{text}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, sub, tone, icon: Icon }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'up' | 'down' | 'warn'; icon?: any }) {
  return (
    <div className="group rounded-card border border-paper-line bg-white p-4 transition hover:border-ink/15 hover:shadow-pop dark:border-night-line dark:bg-night-card dark:hover:border-white/15">
      <div className="flex items-center justify-between text-sm text-ink-muted dark:text-white/60">{label}
        {Icon && <span className={cn('grid h-8 w-8 place-items-center rounded-full', tone === 'down' ? 'bg-rose-soft text-rose dark:bg-rose/15' : tone === 'warn' ? 'bg-amber-soft text-[#9A6200] dark:bg-amber/15 dark:text-amber' : tone === 'up' ? 'bg-mint-soft text-[#0B7A59] dark:bg-mint/15 dark:text-mint' : 'bg-cobalt-50 text-cobalt-600 dark:bg-cobalt-500/15')}><Icon className="h-4 w-4" /></span>}
      </div>
      <div className="mt-2 font-display text-2xl font-bold tabular-nums">{value}</div>
      {sub && <div className={cn('mt-1 text-xs', tone === 'down' ? 'text-rose' : tone === 'warn' ? 'text-[#9A6200] dark:text-amber' : tone === 'up' ? 'text-mint' : 'text-ink-muted')}>{sub}</div>}
    </div>
  );
}

export { Badge };
