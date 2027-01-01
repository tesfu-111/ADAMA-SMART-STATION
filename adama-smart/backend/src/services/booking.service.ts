import crypto from 'crypto';
import { TICKET_SIGNING_SECRET } from '../config/env';
import type { StationDatabase } from '../types/database';
import type { ScheduleTrip } from '../types/models';

export const SEAT_HOLD_TTL_MS = 30 * 60 * 1000; // 30 minutes

export function normalizePhone(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\s()-]+/g, '').trim();
}

export function isValidPassengerPhone(phone: string): boolean {
  return /^\+?[0-9]{9,15}$/.test(phone);
}

export function releaseExpiredSeatHolds(db: StationDatabase, nowMs = Date.now()): boolean {
  let changed = false;
  const nowIso = new Date(nowMs).toISOString();
  const awaitingHoldIds = new Set(
    db.ticketPayments
      .filter((p) => p.status === 'AWAITING_REVIEW')
      .map((p) => p.holdId)
  );
  for (const hold of db.seatHolds) {
    // Keep seats held while an uploaded receipt is waiting for staff confirmation
    if (awaitingHoldIds.has(hold.id)) continue;
    if (hold.status === 'ACTIVE' && new Date(hold.expiresAt).getTime() <= nowMs) {
      hold.status = 'EXPIRED';
      hold.updatedAt = nowIso;
      changed = true;
    }
  }
  return changed;
}

export function getActiveHeldSeats(db: StationDatabase, scheduleId: string, nowMs = Date.now(), excludeHoldId?: string): Set<number> {
  const held = new Set<number>();
  for (const hold of db.seatHolds) {
    if (
      hold.scheduleId === scheduleId &&
      hold.status === 'ACTIVE' &&
      hold.id !== excludeHoldId &&
      new Date(hold.expiresAt).getTime() > nowMs
    ) {
      for (const s of hold.seatNumbers) {
        held.add(s);
      }
    }
  }
  return held;
}

export function getFreeSeatNumbers(db: StationDatabase, schedule: ScheduleTrip, nowMs = Date.now(), excludeHoldId?: string): number[] {
  const reserved = new Set(schedule.reservedSeats);
  const held = getActiveHeldSeats(db, schedule.id, nowMs, excludeHoldId);
  const free: number[] = [];
  for (let i = 1; i <= schedule.totalSeats; i += 1) {
    if (!reserved.has(i) && !held.has(i)) {
      free.push(i);
    }
  }
  return free;
}

export function signTicketData(ticketCode: string, scheduleId: string, seatNumbers: number[]): string {
  const seatsKey = seatNumbers
    .slice()
    .sort((a, b) => a - b)
    .join(',');
  return crypto
    .createHmac('sha256', TICKET_SIGNING_SECRET)
    .update(`${ticketCode}|${scheduleId}|${seatsKey}`)
    .digest('hex')
    .slice(0, 16)
    .toUpperCase();
}

export function verifyTicketSignatureHex(expected: string, provided: string): boolean {
  const a = Buffer.from(expected.toUpperCase(), 'utf8');
  const b = Buffer.from(provided.toUpperCase(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
