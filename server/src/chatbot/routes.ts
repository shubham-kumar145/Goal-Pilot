import { Router } from 'express';
import { z } from 'zod';
import { ah, HttpError } from '../lib/errors';
import { parse } from '../lib/validate';
import { rateLimit } from '../lib/redis';
import { answer } from './rag';

export const chatRouter = Router();

// Streams newline-separated JSON events: {type:"text",delta} {type:"products",items} ... {type:"done"}
chatRouter.post('/product', ah(async (req, res) => {
  const b = parse(z.object({
    message: z.string().min(1).max(500),
    context: z.object({ productIds: z.array(z.string().regex(/^[a-f0-9]{24}$/)).max(8).optional(), category: z.string().max(30).optional() }).optional(),
  }), req.body);
  if ((await rateLimit(`chat:${req.user?.id ?? req.ip}`, 40, 600)) < 0) throw new HttpError(429, 'Too many questions, please wait a few minutes.');
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-Accel-Buffering', 'no');
  const userId = req.user?.role === 'customer' ? req.user.id : undefined;
  for await (const ev of answer(b.message, userId, b.context)) res.write(JSON.stringify(ev) + '\n');
  res.end();
}));
