import http from 'http';
import { env } from './config/env';
import { connectDB } from './lib/db';
import { createApp } from './app';
import { initSocket } from './lib/socket';
import { getRedis } from './lib/redis';
import { endExpiredSales } from './modules/products.service';
import { startQueue } from './goalpilot/queue';
import { runScheduledGoals } from './goalpilot/scheduler';

async function main() {
  await connectDB();
  getRedis();
  const app = createApp();
  const server = http.createServer(app);
  initSocket(server);
  await startQueue();

  // Every minute: end time-limited sales and run scheduled goals.
  setInterval(() => {
    endExpiredSales().catch((e) => console.error('sale ticker', e));
    runScheduledGoals().catch((e) => console.error('scheduler', e));
  }, 60_000);

  server.listen(env.PORT, () => {
    console.log(`✓ GoalPilot API on http://localhost:${env.PORT}  (AI mode: ${env.aiMode})`);
  });
}

main().catch((e) => {
  console.error('Failed to start:', e);
  process.exit(1);
});
