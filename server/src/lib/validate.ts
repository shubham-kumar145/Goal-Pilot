import { z, ZodTypeAny } from 'zod';
import { badRequest } from './errors';

const LABELS: Record<string, string> = { line1: 'Address', pincode: 'Pincode', phone: 'Mobile number', name: 'Name', city: 'City', state: 'State', email: 'Email', password: 'Password' };
// Our own messages are already plain English; zod's default ones get the field name in front.
function friendly(i: z.ZodIssue) {
  const key = String(i.path[i.path.length - 1] ?? 'input');
  const label = LABELS[key] ?? key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
  const builtIn = /^(String|Number|Array|Expected|Required|Invalid)/.test(i.message);
  return builtIn ? `${label}: ${i.message.replace('String must contain', 'needs').replace('character(s)', 'characters')}` : i.message;
}

export function parse<T extends ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const r = schema.safeParse(data);
  if (!r.success) {
    const msg = r.error.issues.map(friendly).join('; ');
    throw badRequest(msg, r.error.issues);
  }
  return r.data;
}

/** A temporary failure (timeout etc). GoalPilot retries these with backoff. */
export class TransientError extends Error {
  transient = true;
}
