import { z } from 'zod';
import { define } from './_define';
import { toCSV } from '../../lib/paginate';

export default define({
  name: 'exportCSV',
  description: 'Turn rows from an earlier step (e.g. "$1.rows") into a CSV file the user can download.',
  inputSchema: z.object({ rows: z.array(z.record(z.any())), filename: z.string().default('goalpilot-export.csv') }),
  permission: 'report.export',
  risk: 'safe',
  clicksSaved: 3,
  title: (i) => `Export ${i.filename ?? 'CSV'}`,
  async run(i) {
    const csv = toCSV(i.rows);
    return { filename: i.filename.endsWith('.csv') ? i.filename : `${i.filename}.csv`, rowCount: i.rows.length, csv, download: true };
  },
  describe: (o) => `Exported ${o.rowCount} rows to ${o.filename}`,
});
