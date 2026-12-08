import { z } from 'zod';
import type { ActionDef } from '../types';

/** Helper so TypeScript knows each action's input type from its Zod schema. */
export const define = <S extends z.ZodObject<any>>(def: ActionDef<S>) => def;

/** Build an admin page URL with filters in the query string. */
export function pageUrl(page: string, filters: Record<string, unknown> = {}) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) {
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) continue;
    qs.set(k, Array.isArray(v) ? v.join(',') : String(v));
  }
  const s = qs.toString();
  return `/admin/${page}${s ? `?${s}` : ''}`;
}

export const ids = z.array(z.string()).describe('List of record ids (can be a link like "$1.ids")');
export const dateStr = z.string().describe('Date as YYYY-MM-DD');
