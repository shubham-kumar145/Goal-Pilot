import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { app, as, setupDB } from './helpers';

beforeAll(setupDB);
afterAll(() => mongoose.disconnect());

describe('store checkout and mock payments', () => {
  it('lists products with filters', async () => {
    const r = await request(app).get('/api/v1/products?category=headphones&maxPrice=3000&sort=price_asc').expect(200);
    expect(r.body.items.length).toBeGreaterThan(0);
    for (const p of r.body.items) { expect(p.category).toBe('headphones'); expect(p.price).toBeLessThanOrEqual(3000); }
  });

  it('places an order, fails the payment on purpose, then admin retry fixes it', async () => {
    const c = await as('customer');
    const prod = (await request(app).get('/api/v1/products?category=speakers&inStock=true&limit=1')).body.items[0];
    await c.post('/api/v1/cart', { items: [{ productId: prod._id, qty: 1 }], merge: false }).expect(200);
    const order = await c.post('/api/v1/checkout', { address: { name: 'Rahul', phone: '9876543210', line1: '12 MG Road', city: 'Ranchi', state: 'Jharkhand', pincode: '834001' }, method: 'card' }).expect(201);
    const paid = await c.post(`/api/v1/payments/${order.body.paymentId}/pay`, { method: 'card', cardNumber: '4000 0000 0000 0002' }).expect(200);
    expect(paid.body.status).toBe('failed');
    expect(paid.body.errorReason).toBe('card_declined');
    const support = await as('support');
    const retried = await support.post(`/api/v1/admin/payments/${order.body.paymentId}/retry`).expect(200);
    expect(retried.body.status).toBe('success');
    const mine = await c.get(`/api/v1/me/orders/${order.body.orderId}`).expect(200);
    expect(mine.body.status).toBe('placed');
  });

  it('chatbot answers only from real products', async () => {
    const r = await request(app).post('/api/v1/chat/product').send({ message: 'Which headphones under ₹3,000 have the best battery?' }).expect(200);
    const events = r.text.trim().split('\n').map((l) => JSON.parse(l));
    const cards = events.find((e) => e.type === 'products').items;
    expect(cards.length).toBeGreaterThan(0);
    for (const p of cards) expect(p.price).toBeLessThanOrEqual(3000);
    // sorted by battery, best first
    expect(cards[0].specs.batteryHours).toBeGreaterThanOrEqual(cards[cards.length - 1].specs.batteryHours);
  });
});

describe('visitor cart (before login) is stored in MongoDB and joins the account at login', () => {
  it('a visitor adds to cart, logs in, and the items are in their account cart', async () => {
    const { Product } = await import('../src/models/Product');
    const { GuestCart, Cart } = await import('../src/models/Shop');
    const { User } = await import('../src/models/User');
    const p = await Product.findOne({ stock: { $gt: 5 } }).lean();
    const visitor = request.agent(app);
    // Looking at an empty cart stores nothing
    expect((await visitor.get('/api/v1/cart').set('x-app', 'store').expect(200)).body.items).toEqual([]);
    const add = await visitor.post('/api/v1/cart').set('x-app', 'store').send({ items: [{ productId: String(p!._id), qty: 2 }] }).expect(200);
    expect(([] as string[]).concat(add.headers['set-cookie'] ?? []).join(';')).toMatch(/gp_guest=[a-f0-9]{32}; .*HttpOnly/);
    expect(add.body.items[0]).toMatchObject({ productId: String(p!._id), qty: 2 });
    expect(await GuestCart.countDocuments()).toBe(1);
    // Coupons still need an account
    await visitor.post('/api/v1/cart/coupon').set('x-app', 'store').send({ code: 'WELCOME10' }).expect(401);

    const rahul = await User.findOne({ email: 'rahul@example.com' }).lean();
    await Cart.deleteOne({ userId: rahul!._id });
    const login = await visitor.post('/api/v1/auth/login').set('x-app', 'store').send({ email: 'rahul@example.com', password: 'demo1234', portal: 'store' }).expect(200);
    expect(([] as string[]).concat(login.headers['set-cookie'] ?? []).join(';')).toMatch(/gp_guest=;/); // visitor cookie cleared
    const cart = await visitor.get('/api/v1/cart').set('x-app', 'store').expect(200);
    expect(cart.body.items[0]).toMatchObject({ productId: String(p!._id), qty: 2 });
    expect(await GuestCart.countDocuments()).toBe(0);
  });
});
