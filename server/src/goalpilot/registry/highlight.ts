import { z } from 'zod';
import { define } from './_define';

export default define({
  name: 'highlight',
  description: 'Make rows or buttons glow on screen, so the user sees which records GoalPilot will act on.',
  inputSchema: z.object({ ids: z.array(z.string()).describe('Record ids, e.g. "$1.ids"'), label: z.string().optional() }),
  permission: 'any',
  risk: 'safe',
  clicksSaved: 0,
  title: (i) => `Highlight ${Array.isArray(i.ids) ? i.ids.length + ' ' : ''}${i.label ?? 'rows'}`,
  async run(i, ctx) {
    ctx.emit('gp:highlight', { ids: i.ids.slice(0, 100).map((id) => `row-${id}`) });
    await new Promise((r) => setTimeout(r, 600));
    return { count: i.ids.length };
  },
  describe: (o) => `Highlighted ${o.count} rows`,
});
