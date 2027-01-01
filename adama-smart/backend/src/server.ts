import { PORT } from './config/env';
import { createApp } from './app';
import { closeDatabase, initDatabase } from './database';
import { startBackgroundJobs } from './jobs/backgroundJobs';

async function startServer() {
  await initDatabase();
  const app = createApp();
  startBackgroundJobs();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Adama Smart Station server running on http://localhost:${PORT} (0.0.0.0:${PORT})`);
  });
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void closeDatabase().finally(() => process.exit(0));
  });
}

startServer().catch((error) => {
  console.error('Server could not start:', error);
  process.exit(1);
});
