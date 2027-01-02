import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { attachUser } from './middleware/auth';
import { cors } from './middleware/cors';
import { waitForSave } from './middleware/waitForSave';
import { registerRoutes } from './routes';

const FRONTEND_DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/dist');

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

  if (fs.existsSync(FRONTEND_DIST)) {
    app.use(express.static(FRONTEND_DIST));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
    });
  }

  return app;
}
