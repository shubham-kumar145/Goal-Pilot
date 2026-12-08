import { z } from 'zod';
import { define, pageUrl } from './_define';

export const PAGES = ['dashboard', 'orders', 'payments', 'refunds', 'products', 'customers', 'coupons', 'reviews', 'reports', 'audit', 'goalpilot'] as const;

export default define({
  name: 'navigate',
  description: 'Open an admin page with filters, so the user can see what GoalPilot is working on. Use before acting on a page.',
  inputSchema: z.object({
    page: z.enum(PAGES),
    id: z.string().optional().describe('Open the detail page of one record'),
    filters: z.record(z.union([z.string(), z.number(), z.boolean(), z.array(z.string())])).optional().describe('URL filters, e.g. {status:"failed", from:"2026-12-01", minAmount:2000}'),
  }),
  permission: 'any',
  risk: 'safe',
  clicksSaved: (i) => 2 + Object.keys(i.filters ?? {}).length,
  title: (i) => `Open ${i.page}${i.filters && Object.keys(i.filters).length ? ' with filters' : ''}`,
  async run(i, ctx) {
    const path = i.id ? `/admin/${i.page}/${i.id}` : pageUrl(i.page, i.filters);
    ctx.emit('gp:navigate', { path });
    await new Promise((r) => setTimeout(r, 700)); // give the screen time to load
    return { path };
  },
  describe: (o) => `Opened ${o.path}`,
});
