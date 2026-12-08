import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import mongoose from 'mongoose';
import { z, ZodError } from 'zod';
import { env } from './config/env';
import { ah, HttpError } from './lib/errors';
import { parse } from './lib/validate';
import { rateLimit } from './lib/redis';
import { uploadImage, cloudinaryEnabled } from './lib/upload';
import { loadUser, requireAdmin, requireAuth } from './middleware/auth';
import { authRouter } from './routes/auth.routes';
import { storeRouter } from './routes/store.routes';
import { adminRouter } from './routes/admin.routes';
import { sellerRouter } from './routes/seller.routes';
import { goalpilotRouter } from './goalpilot/routes';
import { chatRouter } from './chatbot/routes';
import { redisReady } from './lib/redis';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: env.origins, credentials: true }));
  app.use(compression({ filter: (req, res) => (req.path.includes('/chat/') ? false : compression.filter(req, res)) }));
  // Image uploads send a base64 picture, so that one route gets a bigger body limit.
  const smallJson = express.json({ limit: '1mb' });
  const bigJson = express.json({ limit: '8mb' });
  app.use((req, res, next) => (req.path === '/api/v1/uploads/image' ? bigJson : smallJson)(req, res, next));
  app.use(cookieParser());
  if (!env.isTest) app.use(morgan('dev'));
  app.use(loadUser);

  // Local fallback storage for uploaded images (when Cloudinary is not configured)
  app.post('/api/v1/uploads/image', requireAuth, ah(async (req, res) => {
    const b = parse(z.object({ data: z.string().min(30), folder: z.enum(['products', 'refunds', 'misc']).optional() }), req.body);
    const role = req.user!.role;
    // Customers may only upload refund photos; staff and sellers may upload product pictures.
    const folder = role === 'customer' ? 'refunds' : b.folder ?? 'products';
    if ((await rateLimit(`upload:${req.user!.id}`, 60, 600)) < 0) throw new HttpError(429, 'Too many uploads, please wait a few minutes.');
    res.status(201).json(await uploadImage(b.data, folder));
  }));
  app.get('/api/v1/uploads/status', (_req, res) => res.json({ provider: 'cloudinary', configured: cloudinaryEnabled() }));

  app.get('/api/v1/health', (_req, res) => {
    res.json({ ok: true, db: mongoose.connection.readyState === 1, redis: redisReady(), ai: env.aiMode, aiBackup: env.GEMINI_API_KEY && env.GROQ_API_KEY ? 'groq' : null, time: new Date().toISOString() });
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1', storeRouter);
  app.use('/api/v1/chat', chatRouter);
  app.use('/api/v1/admin', adminRouter);
  app.use('/api/v1/seller', sellerRouter);
  app.use('/api/v1/goalpilot', requireAdmin, goalpilotRouter);

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Route not found' }));

  // One error handler for everything
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, details: err.details });
    if (err instanceof ZodError) return res.status(400).json({ error: 'Invalid input', details: err.issues });
    if ((err as any)?.name === 'CastError') return res.status(400).json({ error: 'Invalid id' });
    if ((err as any)?.code === 11000) return res.status(409).json({ error: 'Already exists' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server' });
  });
  return app;
}
