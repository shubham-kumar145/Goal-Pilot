import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Spinner } from '@shared/ui';
import { useMeQuery } from './api';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { ChatBubble } from './components/ChatBubble';
import { connectLive } from './lib/live';
import Home from './pages/Home';
import { NotFound } from './pages/Misc';

const Products = lazy(() => import('./pages/Products'));
const ProductDetail = lazy(() => import('./pages/ProductDetail'));
const Cart = lazy(() => import('./pages/Cart'));
const Checkout = lazy(() => import('./pages/Checkout'));
const Pay = lazy(() => import('./pages/Pay'));
const Orders = lazy(() => import('./pages/Orders'));
const OrderDetail = lazy(() => import('./pages/OrderDetail'));
const Account = lazy(() => import('./pages/Account'));
const Login = lazy(() => import('./pages/Auth').then((m) => ({ default: m.Login })));
const Signup = lazy(() => import('./pages/Auth').then((m) => ({ default: m.Signup })));
const Wishlist = lazy(() => import('./pages/Misc').then((m) => ({ default: m.Wishlist })));
const Sell = lazy(() => import('./pages/Misc').then((m) => ({ default: m.Sell })));
const Help = lazy(() => import('./pages/Misc').then((m) => ({ default: m.Help })));

const Loading = () => <div className="grid min-h-[50vh] place-items-center"><Spinner className="h-7 w-7" /></div>;

function Private({ children }: { children: ReactNode }) {
  const { data, isLoading, isError } = useMeQuery();
  const loc = useLocation();
  if (isLoading) return <Loading />;
  if (isError || !data?.user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  return <>{children}</>;
}

export default function App() {
  const { data } = useMeQuery();
  const loc = useLocation();
  useEffect(() => { if (data?.user) connectLive(); }, [data?.user]);
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-field focus:bg-white focus:px-3 focus:py-2">Skip to content</a>
      <Header />
      <main id="main" className="flex-1">
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/products" element={<Products />} />
            <Route path="/p/:slug" element={<ProductDetail />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/sell" element={<Sell />} />
            <Route path="/help" element={<Help />} />
            <Route path="/checkout" element={<Private><Checkout /></Private>} />
            <Route path="/pay/:paymentId" element={<Private><Pay /></Private>} />
            <Route path="/orders" element={<Private><Orders /></Private>} />
            <Route path="/orders/:id" element={<Private><OrderDetail /></Private>} />
            <Route path="/account" element={<Private><Account /></Private>} />
            <Route path="/wishlist" element={<Private><Wishlist /></Private>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
      <ChatBubble />
    </div>
  );
}
