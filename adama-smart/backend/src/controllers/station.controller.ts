import type { Request, Response } from 'express';
import { getDb } from '../database';
import { reconcileScheduledNews } from '../services/news.service';
import { sseClients } from '../services/realtime.service';
import { runEscalationCheck } from '../services/sos.service';
import { buildPublicStationPayload } from '../services/station.service';

export function getPublicStation(_req: Request, res: Response) {
  const db = getDb();
  runEscalationCheck(db);
  reconcileScheduledNews(db);
  res.json(buildPublicStationPayload(db));
}

// Real-time SSE stream pushing verified station, minibus, gate, and occupancy updates immediately
export function streamStationUpdates(req: Request, res: Response) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  sseClients.add(res);
  res.write('retry: 4000\n\n');

  try {
    const initialPayload = buildPublicStationPayload(getDb());
    res.write(`event: station_update\ndata: ${JSON.stringify(initialPayload)}\n\n`);
  } catch {
    // initial snapshot best-effort
  }

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(res);
    }
  }, 25_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
}
