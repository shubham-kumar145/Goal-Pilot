import { useMeQuery, type Me } from '../api';

export function useAuth() {
  const { data, isLoading, isError } = useMeQuery();
  const user = data?.user as Me | undefined;
  const can = (perm: string) => !!user?.permissions?.includes(perm);
  return { user, loading: isLoading, loggedOut: isError || (!isLoading && !user), can };
}

export const ROLE_INFO: Record<string, { label: string; color: string; text: string }> = {
  viewer: { label: 'Viewer', color: '#5B6178', text: 'See dashboards and reports. Cannot change data.' },
  support: { label: 'Support', color: '#2F5BFF', text: 'Orders, payment retries, refunds up to ₹2,000.' },
  manager: { label: 'Manager', color: '#7C3AED', text: 'Any refund, products, prices, stock, coupons.' },
  admin: { label: 'Admin', color: '#14162B', text: 'Everything, incl. team, roles and AI settings.' },
  seller: { label: 'Seller', color: '#0E9F6E', text: 'Your own products, orders and earnings.' },
};
