// Stage 1 — Understand the goal (Intent interpretation) + resolve names to real records.
import { env } from '../config/env';
import { Product } from '../models/Product';
import { Order } from '../models/Shop';
import { searchCustomers } from '../modules/customers.service';
import { aiIntent, backupNote } from './ai/llm';
import { offlineIntent } from './ai/offline';
import type { GoalContext, Intent } from './types';

let brandCache: { at: number; brands: string[] } | null = null;
export async function knownBrands() {
  if (!brandCache || Date.now() - brandCache.at > 5 * 60_000) {
    brandCache = { at: Date.now(), brands: (await Product.distinct('brand')) as string[] };
  }
  return brandCache.brands;
}

export interface Question { text: string; options: string[]; values?: string[]; field: string }

export async function understand(goal: string, ctx: GoalContext): Promise<{ intent: Intent; aiMode: string; question?: Question; notes: string[] }> {
  const brands = await knownBrands();
  const notes: string[] = [];
  let intent: Intent;
  let aiMode: string = env.aiMode;
  if (env.aiEnabled) {
    // Gemini first, then the Groq backup; if both fail, the built-in planner
    try {
      const r = await aiIntent(goal, ctx);
      intent = r.value;
      aiMode = r.provider;
      const note = backupNote(r);
      if (note) notes.push(note);
    } catch (e) {
      intent = offlineIntent(goal, ctx, { brands });
      aiMode = 'offline-fallback';
      notes.push(`AI was not available (${(e as Error).message}); used the built-in planner.`);
    }
  } else {
    intent = offlineIntent(goal, ctx, { brands });
  }
  const e = intent.entities ?? (intent.entities = {});
  // Clean up: match brands to real brand names, lowercase category
  if (e.brands?.length) e.brands = e.brands.map((b) => brands.find((x) => x.toLowerCase() === b.toLowerCase()) ?? b);
  if (e.category) e.category = e.category.toLowerCase();
  for (const k of Object.keys(e) as (keyof typeof e)[]) if (e[k] === null || e[k] === '') delete e[k];

  // Resolve a customer name to one real customer (ask if there are several)
  if (e.customerName && !e.customerId) {
    const r = await searchCustomers({ name: e.customerName, limit: 6, sort: '-orders' });
    if (r.total === 0) {
      notes.push(`No customer named "${e.customerName}" was found.`);
      delete e.customerName;
    } else if (r.total === 1) {
      e.customerId = String(r.items[0]._id);
      e.customerName = r.items[0].name;
    } else {
      return {
        intent, aiMode, notes,
        question: {
          text: `I found ${r.total} customers named "${e.customerName}". Which one?`,
          options: r.items.map((c) => `${c.name} · ${c.city ?? ''} · ${c.email}`),
          values: r.items.map((c) => String(c._id)),
          field: 'customerId',
        },
      };
    }
  }
  if (e.orderNo && !(await Order.exists({ orderNo: e.orderNo }))) {
    return { intent, aiMode, notes, question: { text: `Order #${e.orderNo} does not exist. Which order number did you mean?`, options: [], field: 'orderNo' } };
  }
  return { intent, aiMode, notes };
}
