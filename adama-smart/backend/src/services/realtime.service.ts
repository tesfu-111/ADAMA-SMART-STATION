import type { Response } from 'express';
import { getDb } from '../database';
import { buildPublicStationPayload } from './station.service';
import type { StationDatabase } from '../types/database';

// Real-Time Server-Sent Events (SSE) clients for live passenger updates
export const sseClients = new Set<Response>();

export function broadcastPublicStationUpdate(db?: StationDatabase) {
  if (sseClients.size === 0) return;
  try {
    const payload = buildPublicStationPayload(db || getDb());
    const frame = `event: station_update\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(frame);
      } catch {
        sseClients.delete(client);
      }
    }
  } catch {
    // ignore serialization/broadcast errors
  }
}
