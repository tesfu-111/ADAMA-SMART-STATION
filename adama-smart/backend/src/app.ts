import express from 'express';
import { attachUser } from './middleware/auth';
import { cors } from './middleware/cors';
import { waitForSave } from './middleware/waitForSave';
import { registerRoutes } from './routes';

export function createApp() {
  const app = express();
  app.use(cors);
  // Trust upstream reverse proxy TLS headers so Secure cookies work cleanly behind Nginx
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: false }));
  app.use(waitForSave);
  app.use(attachUser);
  registerRoutes(app);
  return app;
}
