import { z } from 'zod';
import { define, pageUrl } from './_define';
import { paymentsReport, salesReport, stockReport } from '../../modules/reports.service';

export default define({
  name: 'getReport',
  description: 'Get a sales, payments or stock report. Sales can be grouped by day, category, product or brand and filtered by brands/categories.',
  inputSchema: z.object({
    report: z.enum(['sales', 'payments', 'stock']),
    groupBy: z.enum(['day', 'category', 'product', 'brand']).optional(),
    from: z.string().optional(), to: z.string().optional(), days: z.number().int().positive().optional(),
    brands: z.array(z.string()).optional(), categories: z.array(z.string()).optional(), maxStock: z.number().optional(),
  }),
  permission: 'report.read',
  risk: 'safe',
  clicksSaved: (i) => 6 + (i.brands?.length ?? 0) * 2,
  title: (i) => `Get ${i.report} report${i.groupBy ? ` by ${i.groupBy}` : ''}${i.brands?.length ? ` for ${i.brands.join(' vs ')}` : ''}${i.days ? ` (last ${i.days} days)` : ''}`,
  page: (i) => pageUrl('reports', { tab: i.report, groupBy: i.groupBy, days: i.days, brands: i.brands }),
  async run(i) {
    if (i.report === 'payments') {
      const r = await paymentsReport(i);
      return { ...r, rows: r.rows };
    }
    if (i.report === 'stock') return stockReport({ maxStock: i.maxStock });
    return salesReport({ ...i, groupBy: i.groupBy ?? 'day' });
  },
  describe: (o, i) => {
    if (i.report === 'sales' && o.rows?.length && i.groupBy && i.groupBy !== 'day')
      return `Sales ${o.from} to ${o.to}: ${o.rows.slice(0, 4).map((r: any) => `${r.key} ₹${r.revenue.toLocaleString('en-IN')} (${r.units} units)`).join(', ')}`;
    if (i.report === 'sales') return `Sales ${o.from} to ${o.to}: ₹${o.totalRevenue?.toLocaleString('en-IN')} from ${o.totalUnits} units`;
    if (i.report === 'payments') return `${o.failed} of ${o.total} payments failed (${Math.round(o.failRate * 100)}%)`;
    return `${o.rows?.length} products in stock report`;
  },
});
