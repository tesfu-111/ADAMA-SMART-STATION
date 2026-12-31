import type { SOSIncidentType } from '../types';
import { apiRequest } from './api';

const OFFLINE_SOS_QUEUE_KEY = 'adama_offline_sos_queue_v1';

export interface OfflineSosItem {
  localId: string;
  endpoint: '/api/sos' | '/api/sos/passenger';
  payload: {
    tripId?: string;
    incidentType: SOSIncidentType;
    description?: string;
    reporterName?: string;
    reporterPhone?: string;
    vehicleRegNumber?: string;
    gateNumber?: string;
    lat?: number;
    lng?: number;
    submittedVia: 'offline_retry';
  };
  smsText: string;
  queuedAt: string;
  attempts: number;
  lastError?: string;
}

export function getOfflineSosQueue(): OfflineSosItem[] {
  try {
    const raw = window.localStorage.getItem(OFFLINE_SOS_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveOfflineSosQueue(items: OfflineSosItem[]): void {
  try {
    window.localStorage.setItem(OFFLINE_SOS_QUEUE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

export function formatEmergencySmsText(opts: {
  callerRole: 'Driver' | 'Passenger';
  name: string;
  phone: string;
  incidentType: SOSIncidentType;
  vehiclePlate?: string;
  routeOrGate?: string;
  lat?: number;
  lng?: number;
  description?: string;
}): string {
  const gpsPart =
    typeof opts.lat === 'number' && typeof opts.lng === 'number'
      ? `GPS:${opts.lat.toFixed(4)},${opts.lng.toFixed(4)}`
      : 'GPS:Unavailable';
  return [
    `ADAMA SMART STATION SOS (${opts.callerRole.toUpperCase()})`,
    `Type: ${opts.incidentType}`,
    `Caller: ${opts.name} (${opts.phone})`,
    opts.vehiclePlate ? `Bus: ${opts.vehiclePlate}` : null,
    opts.routeOrGate ? `Loc: ${opts.routeOrGate}` : null,
    gpsPart,
    opts.description ? `Note: ${opts.description.slice(0, 80)}` : null,
  ]
    .filter(Boolean)
    .join(' | ');
}

export function buildSmsHref(gatewayPhone: string, smsBody: string): string {
  const cleanedPhone = gatewayPhone.replace(/[^+\d]/g, '');
  return `sms:${cleanedPhone}?body=${encodeURIComponent(smsBody)}`;
}

export function enqueueOfflineSos(
  endpoint: '/api/sos' | '/api/sos/passenger',
  payload: OfflineSosItem['payload'],
  smsText: string
): OfflineSosItem {
  const queue = getOfflineSosQueue();
  const item: OfflineSosItem = {
    localId: `OFFLINE-SOS-${Math.floor(1000 + Math.random() * 8999)}`,
    endpoint,
    payload: { ...payload, submittedVia: 'offline_retry' },
    smsText,
    queuedAt: new Date().toISOString(),
    attempts: 0,
  };
  queue.unshift(item);
  saveOfflineSosQueue(queue);
  return item;
}

export async function flushOfflineSosQueue(token: string | null): Promise<{
  synced: number;
  remaining: OfflineSosItem[];
}> {
  const queue = getOfflineSosQueue();
  if (queue.length === 0) return { synced: 0, remaining: [] };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { synced: 0, remaining: queue };
  }

  let synced = 0;
  const remaining: OfflineSosItem[] = [];

  for (const item of queue) {
    // Driver SOS requires auth token; passenger SOS can sync with or without token
    if (item.endpoint === '/api/sos' && !token) {
      remaining.push({ ...item, lastError: 'Sign in required to sync driver SOS.' });
      continue;
    }
    try {
      await apiRequest(item.endpoint, {
        method: 'POST',
        token: item.endpoint === '/api/sos' ? token : token || undefined,
        body: item.payload,
      });
      synced += 1;
    } catch (err) {
      remaining.push({
        ...item,
        attempts: item.attempts + 1,
        lastError: err instanceof Error ? err.message : 'Network retry pending',
      });
    }
  }

  saveOfflineSosQueue(remaining);
  return { synced, remaining };
}
