import { z } from 'zod';
import { define } from './_define';

// Special: the executor pauses the run here and waits for the user's answer.
export default define({
  name: 'askUser',
  description: 'Ask the user a short question with button options when information is missing. The answer becomes this step output {answer}.',
  inputSchema: z.object({ question: z.string(), options: z.array(z.string()).max(6).default([]) }),
  permission: 'any',
  risk: 'safe',
  clicksSaved: 0,
  title: (i) => `Ask: ${i.question}`,
  async run() { return {}; },
  describe: (o) => `User answered: ${o.answer}`,
});
