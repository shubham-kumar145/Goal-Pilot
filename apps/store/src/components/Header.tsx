import { useState } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { Heart, LogOut, Menu, Moon, Package, Search, ShoppingCart, Sun, User, X, Store } from 'lucide-react';
import { Avatar, Button } from '@shared/ui';
import { cn } from '@shared/cn';
import { useTheme } from '@shared/theme';
import { api, useMeQuery, useSendMutation } from '../api';
import { useAppDispatch } from '../store';
import { useCart } from '../lib/cart';
import { disconnectLive } from '../lib/live';

export const CATS = [
  ['headphones', 'Headphones'], ['earbuds', 'Earbuds'], ['speakers', 'Speakers'], ['smartwatches', 'Smartwatches'],
  ['phones', 'Phones'], ['laptops', 'Laptops'], ['tablets', 'Tablets'], ['accessories', 'Accessories'],
] as const;

export function Logo() {
  return (
    <Link to="/" className="flex shrink-0 items-center gap-2" aria-label="GoalPilot Gadgets home">
      <svg width="32" height="32" viewBox="0 0 64 64" aria-hidden><rect width="64" height="64" rx="16" fill="#14162B" /><path d="M14 40 L32 14 L50 40 L32 33 Z" fill="#2F5BFF" /><circle cx="32" cy="46" r="5" fill="#FFC83D" /></svg>
      <span className="font-display text-lg font-bold leading-none">GoalPilot<span className="block text-[11px] font-medium text-ink-muted dark:text-white/50">Gadgets</span></span>
    </Link>
  );
}

export function Header() {
  const { data, isError } = useMeQuery();
  // After logout /auth/me fails, but RTK Query keeps the last good answer in `data`: ignore it on error.
  const user = isError ? undefined : data?.user;
  const dispatch = useAppDispatch();
  const { count } = useCart();
  const [q, setQ] = useState('');
  const [menu, setMenu] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [send] = useSendMutation();
  const { dark, toggle } = useTheme(user?.prefs?.theme, user ? (theme) => { send({ path: '/auth/me/prefs', method: 'PATCH', body: { theme } }); } : undefined);
  const navigate = useNavigate();
  const loc = useLocation();
  const search = (e: React.FormEvent) => { e.preventDefault(); navigate(`/products?q=${encodeURIComponent(q)}`); setMenu(false); };
  const logout = async () => {
    await send({ path: '/auth/logout' });
    disconnectLive();
    setUserMenu(false);
    // Forget everything cached for this account (profile, cart, orders) so the header updates at once
    dispatch(api.util.resetApiState());
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-paper-line bg-white/90 backdrop-blur dark:border-night-line dark:bg-night/90">
      <div className="bg-ink py-1.5 text-center text-xs font-medium text-white">Free delivery above ₹999 · 7-day easy returns · Pay by UPI, card or netbanking</div>
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:gap-5">
        <Button variant="ghost" size="icon" className="md:hidden" aria-label="Menu" onClick={() => setMenu(true)}><Menu className="h-5 w-5" /></Button>
        <Logo />
        <form onSubmit={search} className="relative hidden flex-1 md:block" role="search">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search products" placeholder="Search headphones, phones, brands…" className="h-11 w-full rounded-full border border-paper-line bg-paper pl-10 pr-4 text-sm outline-none focus:border-cobalt-500 focus:bg-white dark:border-night-line dark:bg-night-card" />
        </form>
        <nav className="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label={dark ? 'Light mode' : 'Dark mode'} onClick={toggle}>{dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}</Button>
          <Link to="/wishlist" aria-label="Wishlist" className="hidden rounded-field p-2 hover:bg-ink/5 dark:hover:bg-white/10 sm:block"><Heart className="h-5 w-5" /></Link>
          <Link to="/cart" aria-label={`Cart, ${count} items`} className="relative rounded-field p-2 hover:bg-ink/5 dark:hover:bg-white/10">
            <ShoppingCart className="h-5 w-5" />
            {count > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-tag px-1 text-[11px] font-bold text-ink">{count}</span>}
          </Link>
          {user ? (
            <div className="relative">
              <button onClick={() => setUserMenu((m) => !m)} aria-label="Account menu" aria-expanded={userMenu} className="ml-1 flex items-center gap-2 rounded-full p-0.5 pr-2 hover:bg-ink/5 dark:hover:bg-white/10">
                <Avatar name={user.name} color={user.avatarColor} size={32} /><span className="hidden text-sm font-semibold lg:inline">{user.name.split(' ')[0]}</span>
              </button>
              {userMenu && (
                <div className="absolute right-0 mt-2 w-56 rounded-card border border-paper-line bg-white p-1.5 shadow-float dark:border-night-line dark:bg-night-card" onMouseLeave={() => setUserMenu(false)}>
                  <p className="px-3 py-2 text-xs text-ink-muted">Signed in as<br /><b className="text-sm text-ink dark:text-white">{user.email}</b></p>
                  {[['/account', 'My account', User], ['/orders', 'My orders', Package], ['/wishlist', 'Wishlist', Heart]].map(([to, label, Icon]: any) => (
                    <Link key={to} to={to} onClick={() => setUserMenu(false)} className="flex items-center gap-2.5 rounded-field px-3 py-2 text-sm hover:bg-ink/5 dark:hover:bg-white/5"><Icon className="h-4 w-4" />{label}</Link>
                  ))}
                  <button onClick={logout} className="flex w-full items-center gap-2.5 rounded-field px-3 py-2 text-sm text-rose hover:bg-rose-soft dark:hover:bg-rose/10"><LogOut className="h-4 w-4" />Log out</button>
                </div>
              )}
            </div>
          ) : (
            <Link to={`/login?next=${encodeURIComponent(loc.pathname)}`}><Button size="sm" variant="secondary" className="ml-1">Log in</Button></Link>
          )}
        </nav>
      </div>
      <nav aria-label="Categories" className="mx-auto hidden max-w-7xl gap-1 overflow-x-auto px-4 pb-2 md:flex">
        {CATS.map(([slug, label]) => (
          <NavLink key={slug} to={`/products?category=${slug}`} className={() => cn('whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium text-ink-soft hover:bg-ink/5 dark:text-white/70 dark:hover:bg-white/10', loc.search.includes(`category=${slug}`) && 'bg-ink text-white hover:bg-ink dark:bg-white dark:text-ink')}>{label}</NavLink>
        ))}
        <Link to="/products?sort=price_asc&maxPrice=1999" className="ml-auto whitespace-nowrap rounded-full bg-tag px-3 py-1.5 text-sm font-semibold text-ink">Under ₹1,999</Link>
      </nav>
      {menu && (
        <div className="fixed inset-0 z-50 bg-ink/40 md:hidden" onClick={() => setMenu(false)}>
          <div className="h-full w-72 bg-white p-4 dark:bg-night-card" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between"><Logo /><button aria-label="Close menu" onClick={() => setMenu(false)}><X className="h-5 w-5" /></button></div>
            <form onSubmit={search} role="search"><input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search products" placeholder="Search products" className="mb-4 h-11 w-full rounded-full border border-paper-line bg-paper px-4 text-sm dark:border-night-line dark:bg-night" /></form>
            {CATS.map(([slug, label]) => <Link key={slug} to={`/products?category=${slug}`} onClick={() => setMenu(false)} className="block rounded-field px-3 py-2.5 font-medium hover:bg-ink/5">{label}</Link>)}
            <Link to="/sell" onClick={() => setMenu(false)} className="mt-4 flex items-center gap-2 rounded-field px-3 py-2.5 font-medium text-emerald-600"><Store className="h-4 w-4" /> Sell on GoalPilot</Link>
          </div>
        </div>
      )}
    </header>
  );
}
