import { z } from 'zod';
import { define } from './_define';

// The executor fills this step with a plain-words summary of all earlier step results.
export default define({
  name: 'summarize',
  description: 'Write the final result in plain words. Always the last step.',
  inputSchema: z.object({ focus: z.string().optional().describe('What the summary should focus on') }),
  permission: 'any',
  risk: 'safe',
  clicksSaved: 0,
  title: () => 'Summarize the result',
  async run() { return {}; },
  describe: (o) => o.summary ?? '',
});
