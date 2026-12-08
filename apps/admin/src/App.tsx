import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes, Link } from 'react-router-dom';
import { Spinner, Button } from '@shared/ui';
import { useAuth } from './lib/auth';
import { Shell } from './components/Layout';
import Login, { SellerSignup } from './pages/Login';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Orders = lazy(() => import('./pages/Orders'));
const OrderDetail = lazy(() => import('./pages/OrderDetail'));
const Payments = lazy(() => import('./pages/Payments'));
const Refunds = lazy(() => import('./pages/Refunds'));
const Products = lazy(() => import('./pages/Products'));
const Coupons = lazy(() => import('./pages/Coupons'));
const Banners = lazy(() => import('./pages/Banners'));
const Reviews = lazy(() => import('./pages/Reviews'));
const Customers = lazy(() => import('./pages/Customers'));
const CustomerDetail = lazy(() => import('./pages/CustomerDetail'));
const Sellers = lazy(() => import('./pages/Sellers'));
const Team = lazy(() => import('./pages/Team'));
const Reports = lazy(() => import('./pages/Reports'));
const GoalHistory = lazy(() => import('./pages/GoalHistory'));
const Audit = lazy(() => import('./pages/Audit'));
const Settings = lazy(() => import('./pages/Settings'));
const Profile = lazy(() => import('./pages/Profile'));
const SellerDashboard = lazy(() => import('./pages/seller/SellerDashboard'));
const SellerProducts = lazy(() => import('./pages/seller/SellerProducts'));
const SellerOrders = lazy(() => import('./pages/seller/SellerOrders'));
const SellerReviews = lazy(() => import('./pages/seller/SellerReviews'));
const SellerEarnings = lazy(() => import('./pages/seller/SellerEarnings'));

const Loading = () => <div className="grid min-h-[50vh] place-items-center"><Spinner className="h-7 w-7" /></div>;

function Guard({ kind, children }: { kind: 'staff' | 'seller'; children: ReactNode }) {
  const { user, loading, loggedOut } = useAuth();
  if (loading) return <Loading />;
  if (loggedOut || !user) return <Navigate to={kind === 'seller' ? '/seller/login' : '/login'} replace />;
  if (kind === 'seller' && user.role !== 'seller') return <Navigate to="/admin" replace />;
  if (kind === 'staff' && user.role === 'seller') return <Navigate to="/seller" replace />;
  return <>{children}</>;
}

function NotFound() {
  return (
    <div className="grid min-h-[70vh] place-items-center text-center">
      <div>
        <p className="font-display text-8xl font-bold text-cobalt-500">404</p>
        <h1 className="mt-2 text-2xl font-bold">This page is off the flight plan</h1>
        <p className="mt-1 text-ink-muted">The link may be old or mistyped.</p>
        <Link to="/admin"><Button className="mt-6">Go to dashboard</Button></Link>
      </div>
    </div>
  );
}

function Home() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === 'seller' ? '/seller' : '/admin'} replace />;
}

export default function App() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/seller/login" element={<Login initial="seller" />} />
        <Route path="/seller/signup" element={<SellerSignup />} />
        <Route path="/admin" element={<Guard kind="staff"><Shell /></Guard>}>
          <Route index element={<Dashboard />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="orders" element={<Orders />} />
          <Route path="orders/:id" element={<OrderDetail />} />
          <Route path="payments" element={<Payments />} />
          <Route path="refunds" element={<Refunds />} />
          <Route path="products" element={<Products />} />
          <Route path="coupons" element={<Coupons />} />
          <Route path="banners" element={<Banners />} />
          <Route path="reviews" element={<Reviews />} />
          <Route path="customers" element={<Customers />} />
          <Route path="customers/:id" element={<CustomerDetail />} />
          <Route path="sellers" element={<Sellers />} />
          <Route path="team" element={<Team />} />
          <Route path="reports" element={<Reports />} />
          <Route path="goalpilot" element={<GoalHistory />} />
          <Route path="audit" element={<Audit />} />
          <Route path="settings" element={<Settings />} />
          <Route path="profile" element={<Profile />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="/seller" element={<Guard kind="seller"><Shell seller /></Guard>}>
          <Route index element={<SellerDashboard />} />
          <Route path="products" element={<SellerProducts />} />
          <Route path="orders" element={<SellerOrders />} />
          <Route path="reviews" element={<SellerReviews />} />
          <Route path="earnings" element={<SellerEarnings />} />
          <Route path="profile" element={<Profile />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
