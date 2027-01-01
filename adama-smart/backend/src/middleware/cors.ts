import type { NextFunction, Request, Response } from 'express';
import { CORS_ORIGIN } from '../config/env';

const allowedOrigins = CORS_ORIGIN.split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

export function cors(req: Request, res: Response, next: NextFunction): void {
  const origin = req.headers.origin;
  const normalizedOrigin = origin ? origin.replace(/\/+$/, '') : '';
  const allowAll = allowedOrigins.includes('*');
  if (origin && (allowAll || allowedOrigins.includes(normalizedOrigin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    if (!allowAll) {
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Scanner-Api-Key,X-Idempotency-Key');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
}
