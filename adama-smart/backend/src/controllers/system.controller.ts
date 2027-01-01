import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { PORT } from '../config/env';

// Allowlisted project folder downloads (backend.zip & frontend.zip)
export const EXPORT_ARCHIVES: Record<string, { file: string; downloadName: string }> = {
  backend: {
    file: path.resolve(process.cwd(), 'downloads', 'adama-smart-station-backend.zip'),
    downloadName: 'adama-smart-station-backend.zip',
  },
  frontend: {
    file: path.resolve(process.cwd(), 'downloads', 'adama-smart-station-frontend.zip'),
    downloadName: 'adama-smart-station-frontend.zip',
  },
  fullstack: {
    file: path.resolve(process.cwd(), 'downloads', 'adama-smart-station-fullstack.zip'),
    downloadName: 'adama-smart-station-fullstack.zip',
  },
};

export function exportProject(req: Request, res: Response) {
  const entry = Object.prototype.hasOwnProperty.call(EXPORT_ARCHIVES, req.params.target)
    ? EXPORT_ARCHIVES[req.params.target]
    : null;
  if (!entry || !fs.existsSync(entry.file)) {
    res.status(404).json({ error: 'Export archive not found.' });
    return;
  }
  res.download(entry.file, entry.downloadName);
}

// Standalone API health & root info routes (for Render health checks)
export function getHealth(_req: Request, res: Response) {
  res.json({
    status: 'ok',
    service: 'Adama Smart Station API',
    port: PORT,
  });
}

export function getRoot(_req: Request, res: Response) {
  res.json({
    status: 'ok',
    service: 'Adama Smart Station API',
    port: PORT,
  });
}
