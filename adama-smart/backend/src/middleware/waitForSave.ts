import type { NextFunction, Request, Response } from 'express';
import { flushDatabase, hasPendingWrites } from '../database';

/** Sends a response only after its data is committed, so a "success" answer is never lost. */
export function waitForSave(_req: Request, res: Response, next: NextFunction): void {
  const end = res.end.bind(res) as (...args: unknown[]) => Response;
  res.end = ((...args: unknown[]) => {
    res.end = end as typeof res.end;
    if (!hasPendingWrites()) return end(...args);
    flushDatabase().then(
      () => end(...args),
      () => {
        if (res.headersSent) return end(...args);
        for (const name of res.getHeaderNames()) {
          if (name.startsWith('content-') || name === 'etag') res.removeHeader(name);
        }
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return end(JSON.stringify({ error: 'Could not save your changes. Please try again.' }));
      }
    );
    return res;
  }) as typeof res.end;
  next();
}
