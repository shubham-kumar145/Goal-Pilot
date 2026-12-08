import { z } from 'zod';
import { define } from './_define';
import { forecastStock } from '../../modules/reports.service';

export default define({
  name: 'forecastStock',
  description: 'Work out days of stock left for every product from its sales rate, and which will run out within N days.',
  inputSchema: z.object({ days: z.number().int().min(1).max(90).default(7), category: z.string().optional() }),
  permission: 'report.read',
  risk: 'safe',
  clicksSaved: 18,
  title: (i) => `Forecast stock for the next ${i.days ?? 7} days`,
  page: () => '/admin/reports?tab=forecast',
  async run(i) {
    const r = await forecastStock({ days: i.days, category: i.category });
    return {
      horizonDays: r.horizonDays, count: r.atRisk.length, ids: r.atRisk.map((x) => x.id),
      rows: r.atRisk.map((x) => ({ name: x.name, stock: x.stock, perDay: x.perDay, daysLeft: x.daysLeft })),
    };
  },
  describe: (o) => o.count ? `${o.count} products will run out in ${o.horizonDays} days: ${o.rows.slice(0, 4).map((r: any) => `${r.name} (${r.daysLeft} days)`).join(', ')}` : `No product will run out in the next ${o.horizonDays} days`,
});
