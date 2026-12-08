// Customer side: cart, checkout, wishlist, reviews, recommendations.
import { Types } from 'mongoose';
import { Cart, GuestCart, Order, Payment, Review, nextOrderNo, Coupon } from '../models/Shop';
import { Product } from '../models/Product';
import { User } from '../models/User';
import { badRequest, notFound } from '../lib/errors';
import { applyCoupon } from './coupons.service';
import { emitToAdmins } from '../lib/socket';

/** Whose cart: a logged-in customer, or a visitor identified by the gp_guest cookie. */
export type CartOwner = { userId: string } | { guestId: string };
type CartDoc = InstanceType<typeof Cart> | InstanceType<typeof GuestCart>;

async function loadCart(o: CartOwner): Promise<CartDoc> {
  if ('userId' in o) return (await Cart.findOne({ userId: o.userId })) ?? (await Cart.create({ userId: o.userId, items: [] }));
  return (await GuestCart.findOne({ guestId: o.guestId })) ?? (await GuestCart.create({ guestId: o.guestId, items: [] }));
}

export async function getCart(userId: string) {
  return getCartFor({ userId });
}

export async function getCartFor(o: CartOwner) {
  // A visitor with no cart yet gets an empty view; nothing is stored until they add something.
  if ('guestId' in o && !(await GuestCart.exists({ guestId: o.guestId }))) return cartView({ items: [] } as any);
  return cartView(await loadCart(o));
}

/** At login: move the visitor's cart into the account cart (quantities add up), then delete it. */
export async function mergeGuestCart(guestId: string, userId: string) {
  const g = await GuestCart.findOne({ guestId });
  if (!g) return;
  if (g.items.length) await setCartItemsFor({ userId }, g.items.map((i) => ({ productId: String(i.productId), qty: i.qty ?? 1 })), true);
  await GuestCart.deleteOne({ _id: g._id });
}

async function cartView(cart: Pick<CartDoc, 'items' | 'couponCode'>) {
  const products = await Product.find({ _id: { $in: cart.items.map((i) => i.productId) }, active: true }).lean();
  const byId = new Map(products.map((p) => [String(p._id), p]));
  const items = cart.items
    .filter((i) => byId.has(String(i.productId)))
    .map((i) => {
      const p = byId.get(String(i.productId))!;
      return { productId: String(p._id), qty: Math.min(i.qty ?? 1, Math.max(p.stock, 0)) || 0, product: { name: p.name, slug: p.slug, price: p.price, mrp: p.mrp, image: p.images?.[0], stock: p.stock, brand: p.brand } };
    });
  const subtotal = items.reduce((s, i) => s + i.product.price * i.qty, 0);
  let discount = 0;
  let couponError: string | undefined;
  if (cart.couponCode) {
    try {
      discount = (await applyCoupon(cart.couponCode, items.map((i) => ({ productId: i.productId, price: i.product.price, qty: i.qty })))).discount;
    } catch (e) {
      couponError = (e as Error).message;
    }
  }
  const shipping = subtotal - discount >= 999 || subtotal === 0 ? 0 : 49;
  return { items, couponCode: cart.couponCode, couponError, subtotal, discount, shipping, total: Math.max(0, subtotal - discount + shipping) };
}

export async function setCartItems(userId: string, items: { productId: string; qty: number }[], merge = false) {
  return setCartItemsFor({ userId }, items, merge);
}

export async function setCartItemsFor(o: CartOwner, items: { productId: string; qty: number }[], merge = false) {
  const cart = await loadCart(o);
  const map = new Map<string, number>();
  if (merge) for (const i of cart.items) map.set(String(i.productId), i.qty ?? 1);
  for (const i of items) {
    if (!Types.ObjectId.isValid(i.productId)) continue;
    const q = merge ? (map.get(i.productId) ?? 0) + i.qty : i.qty;
    if (q > 0) map.set(i.productId, Math.min(q, 10));
    else map.delete(i.productId);
  }
  cart.items = [...map].map(([productId, qty]) => ({ productId: new Types.ObjectId(productId), qty })) as any;
  await cart.save();
  return cartView(cart);
}

export async function setCartCoupon(userId: string, code: string | null) {
  const cart = (await Cart.findOne({ userId })) ?? (await Cart.create({ userId, items: [] }));
  if (code) {
    const view = await cartView(cart);
    await applyCoupon(code, view.items.map((i) => ({ productId: i.productId, price: i.product.price, qty: i.qty }))); // throws if not valid
  }
  cart.couponCode = code ? code.toUpperCase() : undefined;
  await cart.save();
  return cartView(cart);
}

export async function checkout(
  userId: string,
  body: { address: { name: string; phone: string; line1: string; city: string; state: string; pincode: string }; method: 'card' | 'upi' | 'netbanking' },
) {
  const user = await User.findById(userId);
  if (!user) throw notFound('User');
  const cart = await Cart.findOne({ userId });
  if (!cart || !cart.items.length) throw badRequest('Your cart is empty');
  const view = await cartView(cart);
  if (!view.items.length) throw badRequest('Your cart is empty');
  // Reserve stock (simple check + decrement)
  for (const i of view.items) {
    if (i.qty <= 0 || i.product.stock < i.qty) throw badRequest(`${i.product.name} is out of stock`);
  }
  const products = await Product.find({ _id: { $in: view.items.map((i) => i.productId) } }).lean();
  const byId = new Map(products.map((p) => [String(p._id), p]));
  for (const i of view.items) await Product.updateOne({ _id: i.productId }, { $inc: { stock: -i.qty, soldCount: i.qty } });

  const orderNo = await nextOrderNo();
  const order = await Order.create({
    orderNo, userId, customerName: user.name,
    items: view.items.map((i) => ({ productId: i.productId, name: i.product.name, brand: i.product.brand, category: byId.get(i.productId)?.category, price: i.product.price, qty: i.qty })),
    subtotal: view.subtotal, discount: view.discount, total: view.total, couponCode: view.couponCode,
    status: 'pending_payment', statusHistory: [{ status: 'pending_payment', at: new Date(), by: 'customer' }],
    address: body.address, paymentStatus: 'pending',
  });
  const payment = await Payment.create({ orderId: order._id, orderNo, userId, customerName: user.name, amount: view.total, method: body.method, status: 'pending', attempts: [] });
  order.paymentId = payment._id;
  await order.save();
  if (view.couponCode && view.discount) await Coupon.updateOne({ code: view.couponCode }, { $inc: { usedCount: 1 } });
  cart.items = [] as any;
  cart.couponCode = undefined;
  await cart.save();
  if (!user.addresses.some((a) => a.line1 === body.address.line1 && a.pincode === body.address.pincode)) {
    user.addresses.push({ label: 'Home', ...body.address });
    await user.save();
  }
  emitToAdmins('order:new', { orderNo, total: view.total, customerName: user.name });
  return { orderId: String(order._id), orderNo, paymentId: String(payment._id), total: view.total };
}

export async function cancelMyOrder(userId: string, orderId: string) {
  const order = await Order.findOne({ _id: orderId, userId });
  if (!order) throw notFound('Order');
  const { cancelOrder } = await import('./orders.service');
  const user = await User.findById(userId);
  return cancelOrder({ id: userId, name: user?.name ?? 'Customer', role: 'customer', type: 'human' }, orderId, 'Cancelled by customer');
}

export async function addReview(userId: string, productId: string, rating: number, text: string) {
  const user = await User.findById(userId);
  const product = await Product.findById(productId);
  if (!user || !product) throw notFound('Product');
  if (await Review.exists({ productId, userId })) throw badRequest('You already reviewed this product');
  const r = await Review.create({ productId, productName: product.name, userId, userName: user.name, rating, text });
  await refreshRating(productId);
  return r.toObject();
}

export async function refreshRating(productId: string) {
  const all = await Review.find({ productId, hidden: false }).select('rating').lean();
  const avg = all.length ? all.reduce((s, r) => s + (r.rating ?? 0), 0) / all.length : 0;
  await Product.updateOne({ _id: productId }, { $set: { rating: Math.round(avg * 10) / 10, reviewCount: all.length } });
}

export async function similarProducts(id: string) {
  const p = await Product.findById(id).lean();
  if (!p) throw notFound('Product');
  const items = await Product.find({ _id: { $ne: p._id }, category: p.category, active: true }).limit(20).lean();
  // closest price first
  items.sort((a, b) => Math.abs(a.price - p.price) - Math.abs(b.price - p.price));
  return items.slice(0, 6);
}

/** "Customers also bought": products that appear in the same orders. */
export async function alsoBought(id: string) {
  const orders = await Order.find({ 'items.productId': new Types.ObjectId(id), paymentStatus: 'success' }).select('items').limit(300).lean();
  const count = new Map<string, number>();
  for (const o of orders) for (const it of o.items) if (String(it.productId) !== id) count.set(String(it.productId), (count.get(String(it.productId)) ?? 0) + 1);
  const ids = [...count].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k]) => k);
  const prods = await Product.find({ _id: { $in: ids }, active: true }).lean();
  return ids.map((i) => prods.find((p) => String(p._id) === i)).filter(Boolean);
}
