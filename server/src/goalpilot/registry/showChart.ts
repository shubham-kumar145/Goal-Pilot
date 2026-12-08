import { z } from 'zod';
import { define } from './_define';

export default define({
  name: 'showChart',
  description: 'Draw a bar or line chart in the GoalPilot result panel from rows of an earlier step.',
  inputSchema: z.object({
    title: z.string(), type: z.enum(['bar', 'line']).default('bar'),
    rows: z.array(z.record(z.any())), xKey: z.string().default('key'), yKeys: z.array(z.string()).default(['revenue']),
  }),
  permission: 'report.read',
  risk: 'safe',
  clicksSaved: 4,
  title: (i) => `Show chart: ${i.title}`,
  async run(i) {
    return { chart: { title: i.title, type: i.type, xKey: i.xKey, yKeys: i.yKeys, data: i.rows.slice(0, 60) } };
  },
  describe: (_o, i) => `Drew chart "${i.title}"`,
});
