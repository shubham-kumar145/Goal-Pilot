// The cart lives in MongoDB: on the customer's account, or (before login) under a visitor cookie.
// At login the visitor's cart is merged into the account on the server.
import { toast } from 'sonner';
import { useGetQuery, useMeQuery, useSendMutation } from '../api';
import { errMsg } from '@shared/api';

export interface MiniProduct { _id: string; name: string; slug: string; price: number; mrp: number; images?: string[]; stock: number; brand: string }

export function useCart() {
  const { data: me } = useMeQuery();
  const loggedIn = !!me?.user;
  const { data: server, isFetching } = useGetQuery({ path: '/cart' });
  const [send, sendState] = useSendMutation();

  const view = server ?? { items: [], subtotal: 0, discount: 0, shipping: 0, total: 0 };

  const add = async (p: MiniProduct, qty = 1) => {
    if (p.stock <= 0) return toast.error('Out of stock');
    try { await send({ path: '/cart', body: { items: [{ productId: p._id, qty }], merge: true } }).unwrap(); } catch (e) { return toast.error(errMsg(e)); }
    toast.success('Added to cart', { description: p.name });
  };
  const setQty = async (id: string, qty: number) => {
    try { await send({ path: '/cart', method: 'PATCH', body: { productId: id, qty } }).unwrap(); } catch (e) { toast.error(errMsg(e)); }
  };
  const applyCoupon = async (code: string | null) => {
    if (!loggedIn) return toast.error('Please log in to use a coupon');
    try { await send({ path: '/cart/coupon', body: { code } }).unwrap(); if (code) toast.success(`Coupon ${code.toUpperCase()} applied`); } catch (e) { toast.error(errMsg(e)); }
  };
  const count = (view.items as any[]).reduce((s: number, l: any) => s + l.qty, 0);
  return { ...view, add, setQty, applyCoupon, count, loggedIn, busy: sendState.isLoading || isFetching };
}
