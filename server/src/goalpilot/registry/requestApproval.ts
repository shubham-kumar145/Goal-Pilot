import { z } from 'zod';
import { define } from './_define';

// Special: the executor creates an Approval for the run and stops until a Manager/Admin decides.
export default define({
  name: 'requestApproval',
  description: 'Send a blocked step to a Manager or Admin for approval.',
  inputSchema: z.object({ stepIndex: z.number().int().optional(), reason: z.string().optional() }),
  permission: 'any',
  risk: 'safe',
  clicksSaved: 3,
  title: () => 'Send to Manager for approval',
  async run() { return { requested: true }; },
  describe: () => 'Approval requested',
});
