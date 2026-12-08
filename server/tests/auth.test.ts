import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { app, as, setupDB } from './helpers';

beforeAll(setupDB);
afterAll(() => mongoose.disconnect());

describe('auth and roles', () => {
  it('health check works', async () => {
    const r = await request(app).get('/api/v1/health').expect(200);
    expect(r.body.ok).toBe(true);
    expect(r.body.ai).toBe('offline');
  });

  it('logs in with email + password and returns permissions', async () => {
    const r = await request(app).post('/api/v1/auth/login').set('x-app', 'admin').send({ email: 'support@goalpilot.dev', password: 'demo1234', portal: 'staff' }).expect(200);
    expect(r.body.user.role).toBe('support');
    expect(r.body.user.permissions).toContain('payment.retry');
    expect(r.body.user.refundLimit).toBe(2000);
  });

  it('keeps each portal for its own account type', async () => {
    const r = await request(app).post('/api/v1/auth/login').send({ email: 'rahul@example.com', password: 'demo1234', portal: 'staff' }).expect(403);
    expect(r.body.error).toMatch(/customer account/);
    await request(app).post('/api/v1/auth/login').send({ email: 'seller@goalpilot.dev', password: 'demo1234', portal: 'seller' }).expect(200);
  });

  it('rejects a wrong password', async () => {
    await request(app).post('/api/v1/auth/login').send({ email: 'admin@goalpilot.dev', password: 'nope', portal: 'staff' }).expect(401);
  });

  it('signs up a customer and a seller', async () => {
    const c = await request(app).post('/api/v1/auth/signup').send({ name: 'Test Buyer', email: 'buyer@test.dev', password: 'secret1' }).expect(201);
    expect(c.body.user.role).toBe('customer');
    const s = await request(app).post('/api/v1/auth/signup').set('x-app', 'admin').send({ name: 'Test Seller', email: 'shop@test.dev', password: 'secret1', accountType: 'seller', storeName: 'Test Shop' }).expect(201);
    expect(s.body.user.role).toBe('seller');
  });

  it('checks permissions on the server', async () => {
    const viewer = await as('viewer');
    await viewer.get('/api/v1/admin/orders').expect(200);
    const products = await viewer.get('/api/v1/admin/products?limit=1');
    await viewer.patch(`/api/v1/admin/products/${products.body.items[0]._id}`, { price: 1 }).expect(403);
    const customer = await as('customer');
    await customer.get('/api/v1/admin/orders').expect(403);
  });

  it('enforces the Support refund limit on the server', async () => {
    const support = await as('support');
    const r = await support.post('/api/v1/admin/refunds', { orderId: 1042 }).expect(403);
    expect(r.body.error).toMatch(/up to ₹2,000/);
  });

  it('seller only sees their own products', async () => {
    const seller = await as('seller');
    const mine = await seller.get('/api/v1/seller/products?limit=100').expect(200);
    expect(mine.body.total).toBeGreaterThan(0);
    const other = await (await as('manager')).get('/api/v1/admin/products?limit=100&q=Sony WH-1000XM5');
    const notMine = other.body.items.find((p: any) => p.sellerName !== 'TechBazaar');
    if (notMine) await seller.patch(`/api/v1/seller/products/${notMine._id}`, { price: 10 }).expect(403);
  });
});
