import { GoogleGenAI, Type } from '@google/genai';
import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import {
  checkAssistantRateLimit,
  cleanUserMessage,
  runStationAssistant,
  type AssistantLanguage,
  type AssistantTurn,
} from './server/assistant';
import {
  buildAuthorizeUrl,
  consumeExchangeCode,
  consumeOAuthState,
  createExchangeCode,
  exchangeAndVerifySocialCode,
  findOrCreateSocialPassenger,
  isAllowedRequestOrigin,
  isSocialProviderConfigured,
  isTokenJtiRevoked,
  parseCookies,
  renderOAuthCallbackHtml,
  revokeTokenJti,
  SOCIAL_FALLBACK_COOKIE_NAME,
  STATE_COOKIE_NAME,
  type SocialProvider,
} from './server/socialAuth';
import {
  buildOtpAuthUri,
  decryptTotpSecret,
  encryptTotpSecret,
  formatManualKey,
  generateBase32Secret,
  verifyTotpCode,
} from './server/totp';
import { checkTranslateRateLimit, translateBatchServerSide } from './server/translate';
import { normalizeVehicleCategory, normalizeVehicleLevelValue } from './src/lib/vehicleLevels';
import {
  cleanText,
  detectImageExtensionByMagicBytes,
  formatMayorSummary,
  hasMayorChanged,
  toCitySlug,
  validateCityPayload,
  validateCityRoutePayload,
  validateMayorPayload,
} from './server/cities';
import {
  appendAudit,
  CITY_MEDIA_DIR,
  createScannerApiKey,
  createVehicleQrToken,
  ensureDriverBadge,
  ensureDriverWallet,
  ensureRouteIdentity,
  ensureVehicleIdentity,
  getDb,
  hashPassword,
  hashQrToken,
  NEWS_MEDIA_DIR,
  RECEIPTS_DIR,
  runEscalationCheck,
  sanitizeScannerDevice,
  sanitizeUser,
  saveDb,
  setOnDbChangeListener,
  type StationDatabase,
  type StoredParcelShipment,
  type StoredScannerDevice,
  type StoredUser,
  verifyPassword,
} from './server/db';
import {
  assertNoSensitivePaymentFields,
  buildExitFeeCsv,
  chargeExitFeeAtomic,
  createWalletTopUp,
  MANUAL_PAYMENT_METHODS,
  refundExitTicket,
  resolveOfficialExitFee,
  TOPUP_PROVIDERS,
  upsertExitFeeRule,
  verifyExitTicketOnRoad,
} from './server/exitFees';
import type {
  DestinationAvailabilitySummary,
  DestinationTariffOverviewBundle,
  GateDashboardBundle,
  GateDestinationGroup,
  GatePeriodReport,
  GateVehicleSummary,
  ParcelOperationsBundle,
  ParcelPriceEstimateResponse,
  PublicAvailableVehicle,
  PublicGateActivityItem,
  PublicScheduleView,
  PublicStationBundle,
  RoadDistanceCalculationResult,
  StationTrafficSummary,
} from './src/lib/api';
import {
  NEWS_CATEGORIES,
  PARCEL_CATEGORIES,
  PARCEL_PAYMENT_METHODS,
  PARCEL_SIZES,
  type BarrierActionStatus,
  type BarrierCommand,
  type BarrierState,
  type CapacityState,
  type DeviceErrorLog,
  type DriverEmergencyAlert,
  type ExitTicket,
  type ExitTicketPaymentMethod,
  type FareHistoryRecord,
  type GateDirection,
  type GateScanMethod,
  type GateSecurityAttempt,
  type GateStatus,
  type WalletPaymentProvider,
  type LostFoundStatus,
  type NewsAudienceTarget,
  type NewsCategory,
  type NewsFareDetails,
  type NewsMediaItem,
  type NewsPost,
  type NewsPriority,
  type NewsStatus,
  type OccupancySourceType,
  type ParcelCategory,
  type ParcelComplaint,
  type ParcelComplaintIssueType,
  type ParcelDeliveryStatus,
  type ParcelPaymentMethod,
  type ParcelPaymentRecord,
  type ParcelPricingRule,
  type ParcelScanEventType,
  type ParcelServiceType,
  type ParcelShipment,
  type ParcelSize,
  type PaymentProvider,
  type PlateVerificationStatus,
  type PublicParcelTrackingView,
  type PublicVehicleStatus,
  type QueueEntry,
  type QueueEntryStatus,
  type RefundRequest,
  type RefundRequestStatus,
  type ReportStatus,
  type Route,
  type SafetySensorState,
  type ScannerType,
  type ScheduleTrip,
  type SeatHold,
  type SOSIncidentType,
  type SOSStatus,
  type Tariff,
  type TariffServiceType,
  type Ticket,
  type TicketPayment,
  type TransportCompany,
  type TripStatus,
  type UserRole,
  type Vehicle,
  type VehicleLevel,
  type VehicleGateLog,
  type VehiclePresenceStatus,
  type VehicleVisit,
  type VerificationStatus,
} from './src/types';

dotenv.config();

const PORT = Number(process.env.PORT || 5000);
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TICKET_SIGNING_SECRET = process.env.TICKET_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');
const SEAT_HOLD_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_RECEIPT_BYTES = 5 * 1024 * 1024; // 5 MB
const VALID_PAYMENT_PROVIDERS: PaymentProvider[] = ['telebirr', 'cbe_birr', 'chapa'];

function detectReceiptTypeByMagicBytes(buf: Buffer): { ext: '.jpg' | '.png' | '.pdf'; mime: string } | null {
  if (buf.length < 8) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: '.png', mime: 'image/png' };
  }
  // PDF: %PDF-
  if (
    buf[0] === 0x25 &&
    buf[1] === 0x50 &&
    buf[2] === 0x44 &&
    buf[3] === 0x46 &&
    buf[4] === 0x2d
  ) {
    return { ext: '.pdf', mime: 'application/pdf' };
  }
  return null;
}

function getOfficialReceiverAccount(db: StationDatabase, provider: PaymentProvider): { name: string; number: string } | null {
  const acct = db.settings.paymentAccounts;
  if (!acct) return null;
  if (provider === 'telebirr') {
    const name = (acct.telebirrAccountName || '').trim();
    const number = (acct.telebirrNumber || '').trim();
    return name && number ? { name, number } : null;
  }
  if (provider === 'cbe_birr') {
    const name = (acct.cbeAccountName || '').trim();
    const number = (acct.cbeAccountNumber || '').trim();
    return name && number ? { name, number } : null;
  }
  return null;
}

function isProviderLiveConfigured(provider: PaymentProvider): boolean {
  if (provider === 'telebirr') return Boolean(process.env.TELEBIRR_API_KEY && process.env.TELEBIRR_SECRET_KEY);
  if (provider === 'cbe_birr') return Boolean(process.env.CBE_BIRR_API_KEY && process.env.CBE_BIRR_SECRET_KEY);
  if (provider === 'chapa') return Boolean(process.env.CHAPA_SECRET_KEY);
  return false;
}

function paidStatusLabel(provider: PaymentProvider): Ticket['paymentStatus'] {
  if (provider === 'telebirr') return 'Paid (Telebirr)';
  if (provider === 'cbe_birr') return 'Paid (CBE Birr)';
  return 'Paid (Chapa)';
}

function normalizePhone(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\s()-]+/g, '').trim();
}

function isValidPassengerPhone(phone: string): boolean {
  return /^\+?[0-9]{9,15}$/.test(phone);
}

function releaseExpiredSeatHolds(db: StationDatabase, nowMs = Date.now()): boolean {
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

function getActiveHeldSeats(db: StationDatabase, scheduleId: string, nowMs = Date.now(), excludeHoldId?: string): Set<number> {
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

function getFreeSeatNumbers(db: StationDatabase, schedule: ScheduleTrip, nowMs = Date.now(), excludeHoldId?: string): number[] {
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

function signTicketData(ticketCode: string, scheduleId: string, seatNumbers: number[]): string {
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

function verifyTicketSignatureHex(expected: string, provided: string): boolean {
  const a = Buffer.from(expected.toUpperCase(), 'utf8');
  const b = Buffer.from(provided.toUpperCase(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function createRefundRequestForTicket(
  db: StationDatabase,
  ticket: Ticket,
  reason: string,
  actorName: string
): RefundRequest | null {
  const existing = db.refundRequests.find((r) => r.ticketId === ticket.id);
  if (existing) return existing;
  const isPaidOnline =
    Boolean(ticket.paymentProvider) ||
    ticket.paymentStatus === 'Paid (Telebirr)' ||
    ticket.paymentStatus === 'Paid (CBE Birr)' ||
    ticket.paymentStatus === 'Paid (Chapa)';
  if (!isPaidOnline && ticket.paymentStatus !== 'Paid (Station Desk)') {
    return null;
  }
  const payment = ticket.paymentRef
    ? db.ticketPayments.find((p) => p.paymentRef === ticket.paymentRef)
    : undefined;
  const schedule = db.schedules.find((s) => s.id === ticket.scheduleId);
  const route = schedule ? db.routes.find((r) => r.id === schedule.routeId) : undefined;
  const vehicle = schedule ? db.vehicles.find((v) => v.id === schedule.vehicleId) : undefined;
  const nowIso = new Date().toISOString();
  const refund: RefundRequest = {
    id: `rfd-${crypto.randomUUID().slice(0, 8)}`,
    refundCode: `ADM-RFD-${Math.floor(10000 + Math.random() * 89999)}`,
    ticketId: ticket.id,
    ticketCode: ticket.ticketCode,
    paymentId: payment?.id,
    paymentRef: ticket.paymentRef,
    scheduleId: ticket.scheduleId,
    destination: ticket.destination || route?.destination,
    vehiclePlate: ticket.vehiclePlate || vehicle?.registrationNumber,
    passengerName: ticket.passengerName,
    passengerPhone: ticket.passengerPhone,
    provider: ticket.paymentProvider || payment?.provider || 'station_desk',
    amountEtb: ticket.totalAmountEtb ?? ticket.fareEtb,
    reason,
    status: 'REQUESTED',
    notes: `Recorded automatically by ${actorName}.`,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  db.refundRequests.unshift(refund);
  if (ticket.passengerUserId) {
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: ticket.passengerUserId,
      title: `Refund Request Recorded (${refund.refundCode})`,
      message: `${refund.amountEtb} ETB refund request created for ticket ${ticket.ticketCode}. Reason: ${reason}`,
      category: 'Ticket',
      read: false,
      createdAt: nowIso,
    });
  }
  return refund;
}

function createRefundRequestsForCancelledSchedule(
  db: StationDatabase,
  schedule: ScheduleTrip,
  reason: string,
  actorName: string
): RefundRequest[] {
  const nowIso = new Date().toISOString();
  // Release any active seat holds on this cancelled trip
  for (const hold of db.seatHolds) {
    if (hold.scheduleId === schedule.id && hold.status === 'ACTIVE') {
      hold.status = 'RELEASED';
      hold.updatedAt = nowIso;
    }
  }
  const created: RefundRequest[] = [];
  for (const ticket of db.tickets) {
    if (ticket.scheduleId === schedule.id && (ticket.status === 'Confirmed' || ticket.status === 'Pending')) {
      const rfd = createRefundRequestForTicket(db, ticket, reason, actorName);
      if (rfd) created.push(rfd);
    }
  }
  return created;
}

function issueTicketFromConfirmedPayment(
  db: StationDatabase,
  payment: TicketPayment,
  hold: SeatHold,
  actor: { id: string; name: string; role: UserRole | 'system' }
): { ticket: Ticket; queueEntry?: QueueEntry; alreadyIssued: boolean } | { error: string; status: number } {
  // Strict idempotency: never issue a second ticket for the same payment reference or hold
  const existingByPayment = db.tickets.find((t) => t.paymentRef === payment.paymentRef);
  if (existingByPayment) {
    return { ticket: existingByPayment, alreadyIssued: true };
  }
  if (hold.convertedTicketId) {
    const existingByHold = db.tickets.find((t) => t.id === hold.convertedTicketId);
    if (existingByHold) {
      return { ticket: existingByHold, alreadyIssued: true };
    }
  }

  const schedule = db.schedules.find((s) => s.id === hold.scheduleId);
  if (!schedule) {
    return { error: 'Assigned schedule was not found.', status: 404 };
  }

  // Prevent overselling: verify none of the held seats were sold to another ticket
  const conflictSeats = hold.seatNumbers.filter((s) => schedule.reservedSeats.includes(s));
  if (conflictSeats.length > 0) {
    return {
      error: `Seats ${conflictSeats.join(', ')} are no longer available. Please contact the station desk.`,
      status: 409,
    };
  }
  if (schedule.reservedSeats.length + hold.seatNumbers.length > schedule.totalSeats) {
    return {
      error: 'Not enough seats remaining on this minibus to complete booking.',
      status: 409,
    };
  }

  const nowIso = new Date().toISOString();
  const route = db.routes.find((r) => r.id === schedule.routeId);
  const vehicle = db.vehicles.find((v) => v.id === schedule.vehicleId);
  const gate = db.gates.find((g) => g.id === schedule.gateId);
  const gateCode = gate?.gateNumber || 'G1';
  const existingSeq = db.queues
    .filter((q) => q.gateId === schedule.gateId)
    .reduce((m, q) => Math.max(m, q.sequence), 0);
  const nextSeq = existingSeq + 1;
  const queueNumber = `Q-${gateCode}-${String(nextSeq).padStart(3, '0')}`;

  const sortedSeats = hold.seatNumbers.slice().sort((a, b) => a - b);
  const ticketCode = `ADM-TKT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const ticketId = `tkt-${crypto.randomUUID().slice(0, 8)}`;
  const qrToken = crypto.randomBytes(16).toString('hex').toUpperCase();
  const signature = signTicketData(ticketCode, schedule.id, sortedSeats);
  const qrPayload = `ADAMA-SMART-STATION|${ticketCode}|${schedule.id}|SEATS-${sortedSeats.join(',')}|TOK-${qrToken}|SIG-${signature}`;

  // Always derive authoritative price from the schedule's official fare
  const totalAmountEtb = schedule.officialFareEtb * sortedSeats.length;

  const ticket: Ticket = {
    id: ticketId,
    ticketCode,
    bookingCode: hold.bookingCode,
    qrToken,
    scheduleId: schedule.id,
    passengerUserId: hold.passengerUserId,
    passengerName: hold.passengerName,
    passengerPhone: hold.passengerPhone,
    seatNumber: sortedSeats[0],
    seatNumbers: sortedSeats,
    seatCount: sortedSeats.length,
    fareEtb: schedule.officialFareEtb,
    totalAmountEtb,
    paymentStatus: paidStatusLabel(payment.provider),
    paymentProvider: payment.provider,
    paymentRef: payment.paymentRef,
    paidAt: payment.confirmedAt || nowIso,
    vehiclePlate: vehicle?.registrationNumber,
    destination: route?.destination,
    departureTime: schedule.departureTime,
    signature,
    status: 'Confirmed',
    qrPayload,
    queueNumber,
    createdAt: nowIso,
  };

  const queueEntry: QueueEntry = {
    id: `q-${crypto.randomUUID().slice(0, 8)}`,
    queueNumber,
    sequence: nextSeq,
    scheduleId: schedule.id,
    gateId: schedule.gateId,
    passengerUserId: hold.passengerUserId,
    passengerName: hold.passengerName,
    passengerPhone: hold.passengerPhone,
    ticketCode,
    status: 'Waiting',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  for (const s of sortedSeats) {
    schedule.reservedSeats.push(s);
  }
  schedule.reservedSeats.sort((a, b) => a - b);
  schedule.lastStatusUpdatedAt = nowIso;

  hold.status = 'CONVERTED';
  hold.convertedTicketId = ticket.id;
  hold.updatedAt = nowIso;

  payment.ticketId = ticket.id;
  payment.ticketCode = ticket.ticketCode;
  payment.amountEtb = totalAmountEtb;
  payment.updatedAt = nowIso;

  db.tickets.unshift(ticket);
  db.queues.push(queueEntry);

  if (hold.passengerUserId) {
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: hold.passengerUserId,
      title: `Digital Ticket Paid (${ticketCode})`,
      message: `${sortedSeats.length} seat(s) to ${route?.destination || 'destination'} · ${totalAmountEtb} ETB via ${payment.provider.toUpperCase()} (${payment.paymentRef}).`,
      category: 'Ticket',
      read: false,
      createdAt: nowIso,
    });
  }

  appendAudit(
    db,
    actor,
    'ONLINE_TICKET_ISSUED',
    'Ticket',
    ticketCode,
    `Paid ${totalAmountEtb} ETB via ${payment.provider} (${payment.paymentRef}) for seats ${sortedSeats.join(', ')}.`
  );

  return { ticket, queueEntry, alreadyIssued: false };
}

async function verifyPaymentWithProviderServer(
  payment: TicketPayment,
  simulateOutcome?: 'success' | 'fail'
): Promise<{ verified: boolean; providerTxRef?: string; failureReason?: string }> {
  // Live Chapa server-to-server verification when live secret is configured
  if (payment.provider === 'chapa' && payment.mode === 'live' && process.env.CHAPA_SECRET_KEY) {
    try {
      const response = await fetch(
        `https://api.chapa.co/v1/transaction/verify/${encodeURIComponent(payment.paymentRef)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${process.env.CHAPA_SECRET_KEY}`,
          },
        }
      );
      const payload = (await response.json()) as {
        status?: string;
        data?: { status?: string; amount?: number | string; currency?: string; reference?: string };
      };
      if (
        response.ok &&
        payload?.data?.status === 'success' &&
        Number(payload.data.amount) >= payment.amountEtb &&
        (payload.data.currency || 'ETB').toUpperCase() === 'ETB'
      ) {
        return {
          verified: true,
          providerTxRef: payload.data.reference || payment.paymentRef,
        };
      }
      return {
        verified: false,
        failureReason: 'Payment was not confirmed by Chapa yet. Please retry.',
      };
    } catch {
      return {
        verified: false,
        failureReason: 'Unable to reach Chapa verification service. Please try again.',
      };
    }
  }

  // Test mode verification (no PINs/bank info accepted or stored)
  if (simulateOutcome === 'fail') {
    const providerLabel =
      payment.provider === 'telebirr' ? 'Telebirr' : payment.provider === 'cbe_birr' ? 'CBE Birr' : 'Chapa';
    return {
      verified: false,
      failureReason: `${providerLabel} test payment was declined. No money was charged. Please try again or pick another method.`,
    };
  }

  const prefix = payment.provider === 'telebirr' ? 'TB-TEST' : payment.provider === 'cbe_birr' ? 'CBE-TEST' : 'CHP-TEST';
  return {
    verified: true,
    providerTxRef: `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
  };
}

interface SessionPayload {
  uid: string;
  role: UserRole;
  jti?: string;
  exp: number;
}

function signToken(user: StoredUser): string {
  const payload: SessionPayload = {
    uid: user.id,
    role: user.role,
    jti: crypto.randomUUID(),
    exp: Date.now() + 1000 * 60 * 60 * 12, // 12h automatic expiry
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (Date.now() > parsed.exp) return null;
    if (isTokenJtiRevoked(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface AuthedRequest extends Request {
  currentUser?: StoredUser;
  sessionPayload?: SessionPayload;
}

function attachUser(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    const payload = verifyToken(token);
    if (payload) {
      const db = getDb();
      const user = db.users.find((u) => u.id === payload.uid && u.status === 'Active');
      if (user) {
        req.currentUser = user;
        req.sessionPayload = payload;
      }
    }
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.currentUser) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  next();
}

function requireRoles(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.currentUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.currentUser.role)) {
      res.status(403).json({ error: 'Insufficient permissions for this action.' });
      return;
    }
    next();
  };
}

// Simple sliding-window rate limiter
const rateBuckets = new Map<string, number[]>();
function rateLimit(maxHits: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip || 'local'}:${req.path}`;
    const now = Date.now();
    const hits = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
    if (hits.length >= maxHits) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    hits.push(now);
    rateBuckets.set(key, hits);
    next();
  };
}

function intervalsOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  const s1 = new Date(aStart).getTime();
  const e1 = new Date(aEnd).getTime();
  const s2 = new Date(bStart).getTime();
  const e2 = new Date(bEnd).getTime();
  return s1 < e2 && s2 < e1;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function normalizePlate(plate: string): string {
  return plate.replace(/[^A-Z0-9]/gi, '').toUpperCase();
}

function normalizeVehicleLevel(value: unknown, _vehicleType?: string): VehicleLevel | undefined {
  return normalizeVehicleLevelValue(value);
}

function findMatchingTariff(
  tariffs: Tariff[],
  routeId: string,
  vehicleType: string,
  vehicleLevel?: VehicleLevel,
  serviceType?: TariffServiceType
): Tariff | undefined {
  const byRoute = tariffs.filter((t) => t.routeId === routeId);
  if (byRoute.length === 0) return undefined;
  const targetCat = normalizeVehicleCategory(vehicleType);
  const byExactType = byRoute.filter((t) => t.vehicleType === vehicleType);
  const byCat = byRoute.filter((t) => normalizeVehicleCategory(t.vehicleType) === targetCat);
  const candidates = byExactType.length > 0 ? byExactType : byCat.length > 0 ? byCat : byRoute;
  const byService = serviceType
    ? candidates.filter((t) => (t.serviceType || 'Standard') === serviceType)
    : candidates;
  const servicePool = byService.length > 0 ? byService : candidates;

  if (vehicleLevel) {
    const exactLevel = servicePool.find((t) => t.vehicleLevel === vehicleLevel);
    if (exactLevel) return exactLevel;
    const anyServiceLevel = candidates.find((t) => t.vehicleLevel === vehicleLevel);
    if (anyServiceLevel) return anyServiceLevel;
  }
  return servicePool[0] || candidates[0];
}

function normalizePhoneDigits(phone: string): string {
  const digits = String(phone || '').replace(/[^0-9]/g, '');
  if (digits.length >= 9) return digits.slice(-9);
  return digits;
}

function sanitizeParcel(parcel: StoredParcelShipment): ParcelShipment {
  const { recipientOtpHash: _otpHash, ...safe } = parcel;
  return safe;
}

function extractParcelCode(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (trimmed.toUpperCase().startsWith('ADAMA-PARCEL|')) {
    const parts = trimmed.split('|');
    return (parts[1] || '').trim().toUpperCase();
  }
  return trimmed.toUpperCase();
}

function computeParcelPrice(
  db: StationDatabase,
  destinationCity: string,
  size: ParcelSize,
  weightKg: number,
  serviceType: ParcelServiceType
): ParcelPriceEstimateResponse {
  const rule =
    db.parcelPricingRules.find(
      (r) => r.active && r.destinationCity.toLowerCase() === destinationCity.trim().toLowerCase()
    ) || db.parcelPricingRules[0];
  const safeWeight = Math.max(0.2, Math.min(500, Number(weightKg) || 1));
  const sizeMultiplier = rule?.sizeMultipliers?.[size] || 1;
  const expressMultiplier = serviceType === 'Express' ? rule?.expressMultiplier || 1.45 : 1;
  const baseFeeEtb = rule?.baseFeeEtb || 180;
  const perKgEtb = rule?.perKgEtb || 35;
  const weightChargeEtb = Math.round(safeWeight * perKgEtb);
  const rawTotal = (baseFeeEtb + weightChargeEtb) * sizeMultiplier * expressMultiplier;
  const totalEtb = Math.max(50, Math.round(rawTotal / 5) * 5);
  return {
    destinationCity: rule?.destinationCity || destinationCity,
    stationName: rule?.stationName || `${destinationCity} Bus Terminal`,
    baseFeeEtb,
    weightChargeEtb,
    sizeMultiplier,
    expressMultiplier,
    totalEtb,
    estimatedTransitHours:
      serviceType === 'Express'
        ? rule?.estimatedTransitHoursExpress || 3
        : rule?.estimatedTransitHoursStandard || 5,
  };
}

function isEmployeeAuthorizedForParcel(user: StoredUser, parcel: StoredParcelShipment): boolean {
  if (user.role === 'super_admin' || user.role === 'station_admin') return true;
  if (user.role !== 'station_employee') return false;
  const city = (user.stationCity || '').trim().toLowerCase();
  if (!city || city === 'all stations' || city === 'all') return true;
  return city === 'adama' || parcel.destinationCity.toLowerCase() === city;
}

function isActorAuthorizedForParcel(user: StoredUser, parcel: StoredParcelShipment): boolean {
  if (user.role === 'station_admin' || user.role === 'super_admin') return true;
  if (user.role === 'station_employee') return isEmployeeAuthorizedForParcel(user, parcel);
  if (user.role === 'company_admin') return !parcel.companyId || parcel.companyId === user.companyId;
  if (user.role === 'driver') return parcel.driverId === user.driverId || parcel.companyId === user.companyId;
  const userPhone = normalizePhoneDigits(user.phone);
  const recPhone = normalizePhoneDigits(parcel.recipientPhone);
  return (
    parcel.senderUserId === user.id ||
    parcel.recipientUserId === user.id ||
    (Boolean(userPhone) && userPhone === recPhone)
  );
}

function notifyParcelStakeholders(
  db: StationDatabase,
  parcel: StoredParcelShipment,
  title: string,
  message: string
): void {
  const nowIso = new Date().toISOString();
  const recipientUser =
    (parcel.recipientUserId ? db.users.find((u) => u.id === parcel.recipientUserId) : undefined) ||
    db.users.find(
      (u) =>
        normalizePhoneDigits(u.phone) &&
        normalizePhoneDigits(u.phone) === normalizePhoneDigits(parcel.recipientPhone)
    );

  const targetUserIds = new Set<string>();
  if (parcel.senderUserId) targetUserIds.add(parcel.senderUserId);
  if (recipientUser) targetUserIds.add(recipientUser.id);

  for (const uid of targetUserIds) {
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: uid,
      title,
      message,
      category: 'Parcel',
      parcelId: parcel.id,
      trackingNumber: parcel.trackingNumber,
      read: false,
      createdAt: nowIso,
    });
  }
  if (db.notifications.length > 500) {
    db.notifications.length = 500;
  }
}

function slugifyTitle(title: string, fallbackId: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return base ? `${base}-${fallbackId.slice(-5)}` : fallbackId;
}

function isNewsPostActivePublic(post: NewsPost, nowMs = Date.now()): boolean {
  if (post.status !== 'Published') return false;
  if (post.expiresAt) {
    const expMs = new Date(post.expiresAt).getTime();
    if (!Number.isNaN(expMs) && expMs <= nowMs) return false;
  }
  return true;
}

function sortPublicNews(posts: NewsPost[]): NewsPost[] {
  return [...posts].sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    const ta = new Date(a.publishedAt || a.createdAt).getTime();
    const tb = new Date(b.publishedAt || b.createdAt).getTime();
    return tb - ta;
  });
}

function applyFareUpdateFromNewsPost(db: StationDatabase, post: NewsPost): void {
  if (post.category !== 'Transport Fare Updates' || !post.fareDetails || post.status !== 'Published') {
    return;
  }
  const fd = post.fareDetails;
  const nowIso = new Date().toISOString();
  const alreadyRecorded = db.fareHistory.some(
    (h) =>
      h.newsPostId === post.id &&
      h.newFareEtb === fd.officialFareEtb &&
      h.effectiveDate === fd.effectiveDate &&
      h.authorityRef === fd.authorityRef
  );
  if (alreadyRecorded) return;

  const existingTariff = findMatchingTariff(
    db.tariffs,
    fd.routeId,
    fd.vehicleType,
    fd.vehicleLevel
  );
  const exactTariff = db.tariffs.find(
    (t) =>
      t.routeId === fd.routeId &&
      t.vehicleType === fd.vehicleType &&
      (fd.vehicleType !== 'Minibus' || t.vehicleLevel === fd.vehicleLevel)
  );
  const previousFare = exactTariff
    ? exactTariff.officialFareEtb
    : existingTariff
    ? existingTariff.officialFareEtb
    : fd.previousFareEtb;
  fd.previousFareEtb = previousFare;

  if (exactTariff) {
    exactTariff.previousFareEtb = exactTariff.officialFareEtb;
    exactTariff.officialFareEtb = fd.officialFareEtb;
    exactTariff.effectiveDate = fd.effectiveDate;
    exactTariff.authorityRef = fd.authorityRef;
    exactTariff.notes = fd.approvalNotes || exactTariff.notes;
    exactTariff.updatedAt = nowIso;
  } else {
    db.tariffs.push({
      id: `trf-${crypto.randomUUID().slice(0, 8)}`,
      routeId: fd.routeId,
      vehicleType: fd.vehicleType,
      vehicleLevel: fd.vehicleType === 'Minibus' ? fd.vehicleLevel : undefined,
      officialFareEtb: fd.officialFareEtb,
      previousFareEtb: previousFare,
      effectiveDate: fd.effectiveDate,
      authorityRef: fd.authorityRef,
      notes: fd.approvalNotes,
      updatedAt: nowIso,
    });
  }

  db.fareHistory.unshift({
    id: `fhr-${crypto.randomUUID().slice(0, 8)}`,
    routeId: fd.routeId,
    routeName: fd.routeName,
    vehicleType: fd.vehicleType,
    vehicleLevel: fd.vehicleType === 'Minibus' ? fd.vehicleLevel : undefined,
    previousFareEtb: previousFare,
    newFareEtb: fd.officialFareEtb,
    effectiveDate: fd.effectiveDate,
    authorityRef: fd.authorityRef,
    approvedByName: fd.approvedByName,
    approvedByRole: fd.approvedByRole,
    approvalNotes: fd.approvalNotes,
    newsPostId: post.id,
    newsPostSlug: post.slug,
    recordedAt: nowIso,
  });
}

function dispatchNewsNotifications(db: StationDatabase, post: NewsPost): number {
  if (post.status !== 'Published' || post.notificationSentAt) return 0;
  const shouldNotify =
    post.notifyUsersOnPublish ||
    post.isPinned ||
    post.priority !== 'Normal' ||
    post.category === 'Transport Fare Updates';
  if (!shouldNotify) return 0;

  const nowIso = new Date().toISOString();
  const audience = post.targetAudience && post.targetAudience.length > 0 ? post.targetAudience : (['all'] as NewsAudienceTarget[]);
  const recipients = db.users.filter(
    (u) =>
      u.status === 'Active' &&
      u.notificationPrefs.announcements !== false &&
      (audience.includes('all') || audience.includes(u.role as NewsAudienceTarget))
  );

  const isFare = post.category === 'Transport Fare Updates' && post.fareDetails;
  const notifTitle = isFare
    ? `Official Fare Update: ${post.fareDetails!.routeName} (${post.fareDetails!.officialFareEtb} ETB)`
    : `${post.priority !== 'Normal' ? `[${post.priority}] ` : ''}${post.title}`;
  const notifMessage = isFare
    ? `New ${post.fareDetails!.vehicleType} fare ${post.fareDetails!.officialFareEtb} ETB effective ${post.fareDetails!.effectiveDate} (Ref: ${post.fareDetails!.authorityRef}).`
    : post.summary;

  for (const recipient of recipients) {
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: recipient.id,
      title: notifTitle,
      message: notifMessage,
      category: isFare ? 'Fare' : 'News',
      newsPostId: post.id,
      newsSlug: post.slug,
      read: false,
      createdAt: nowIso,
    });
  }

  post.notificationSentAt = nowIso;
  post.notificationChannels = [
    'Registered User Dashboards',
    'In-App Notification Center',
    'Public Station News Portal',
    ...(post.priority === 'Urgent' ? ['Station Priority Alert Banner'] : []),
  ];
  return recipients.length;
}

function reconcileScheduledNews(db: StationDatabase): boolean {
  const nowMs = Date.now();
  let changed = false;
  for (const post of db.newsPosts) {
    if (post.status === 'Scheduled' && post.scheduledFor) {
      const schedMs = new Date(post.scheduledFor).getTime();
      if (!Number.isNaN(schedMs) && schedMs <= nowMs) {
        const nowIso = new Date().toISOString();
        post.status = 'Published';
        post.publishedAt = post.scheduledFor;
        post.updatedAt = nowIso;
        applyFareUpdateFromNewsPost(db, post);
        const notifiedCount = dispatchNewsNotifications(db, post);
        appendAudit(
          db,
          { id: 'system', name: 'News Scheduler', role: 'system' },
          'NEWS_SCHEDULED_PUBLISHED',
          'NewsPost',
          post.id,
          `Auto-published scheduled post "${post.title}" (${post.category}); notified ${notifiedCount} registered user(s).`
        );
        changed = true;
      }
    }
  }
  if (changed) {
    saveDb(db);
  }
  return changed;
}

function sanitizeMediaFilename(name: string): string {
  const base = path.basename(String(name || 'attachment')).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || 'attachment';
}

function collectReferencedMediaIds(db: StationDatabase): Set<string> {
  const used = new Set<string>();
  for (const p of db.newsPosts) {
    if (p.featuredImage?.id) used.add(p.featuredImage.id);
    for (const img of p.galleryImages || []) used.add(img.id);
    for (const doc of p.documents || []) used.add(doc.id);
  }
  return used;
}

function formatPublicVehicleRef(vehicle?: Pick<Vehicle, 'id' | 'registrationNumber' | 'vehicleType'>, company?: Pick<TransportCompany, 'code'>): string {
  if (!vehicle) return 'UNIT-TBD';
  const compCode = company?.code || 'ADM';
  const typeCode = vehicle.vehicleType === 'Minibus' ? 'MINI' : vehicle.vehicleType === 'Mid-Bus' ? 'MID' : 'BUS';
  const suffix = vehicle.registrationNumber.replace(/[^A-Z0-9]/gi, '').slice(-4).toUpperCase() || vehicle.id.slice(-4).toUpperCase();
  return `${compCode}-${typeCode}-${suffix}`;
}

function computeCapacityInfo(
  schedule: ScheduleTrip,
  tickets: Ticket[],
  queues: QueueEntry[] = [],
  vehicle?: Vehicle
): {
  reservedCount: number;
  boardedCount: number;
  passengersInside: number | null;
  seatsRemaining: number;
  verifiedAvailableSeats: number | null;
  capacityState: CapacityState;
  publicStatus: PublicVehicleStatus;
  isOperating: boolean;
  occupancySource: OccupancySourceType;
  occupancySourceLabel: string;
  lastUpdatedAt: string;
  updatedBy?: string;
  vehiclePresenceStatus?: VehiclePresenceStatus;
  lastGateEventAt?: string;
} {
  const usedTickets = tickets.filter((t) => t.scheduleId === schedule.id && t.status === 'Used');
  const usedCodes = new Set(usedTickets.map((t) => t.ticketCode));
  const extraQueueBoarded = queues.filter(
    (q) => q.scheduleId === schedule.id && q.status === 'Boarded' && (!q.ticketCode || !usedCodes.has(q.ticketCode))
  );
  const boardedCount = usedTickets.length + extraQueueBoarded.length;
  const reservedCount = schedule.reservedSeats.length;

  const boardingTimestamps = [
    ...usedTickets.map((t) => t.boardedAt || t.createdAt),
    ...extraQueueBoarded.map((q) => q.updatedAt),
  ]
    .filter(Boolean)
    .map((iso) => new Date(iso).getTime())
    .filter((ms) => !Number.isNaN(ms));
  const latestBoardingMs = boardingTimestamps.length > 0 ? Math.max(...boardingTimestamps) : 0;

  let passengersInside: number | null = null;
  let occupancySource: OccupancySourceType = 'reservations_only';
  let occupancySourceLabel = 'Reservations Only · No live onboard count';
  let updatedBy: string | undefined;

  const manualUpdate = schedule.occupancy;
  const manualMs = manualUpdate ? new Date(manualUpdate.updatedAt).getTime() : 0;

  if (manualUpdate && manualMs >= latestBoardingMs) {
    passengersInside = Math.min(schedule.totalSeats, Math.max(manualUpdate.passengersInside, boardedCount));
    occupancySource = manualUpdate.source === 'live_verified' ? 'live_verified' : 'manual_update';
    occupancySourceLabel =
      occupancySource === 'live_verified' ? 'Live · QR & Gate Verified' : 'Manually Updated';
    updatedBy = manualUpdate.updatedBy;
  } else if (boardedCount > 0) {
    passengersInside = Math.min(schedule.totalSeats, boardedCount);
    occupancySource = 'live_verified';
    occupancySourceLabel = 'Live · QR & Gate Verified';
    updatedBy = 'QR & Gate Boarding System';
  }

  const occupiedBaseline = Math.max(reservedCount, passengersInside ?? 0);
  const seatsRemaining = Math.max(0, schedule.totalSeats - occupiedBaseline);
  // Only expose verifiedAvailableSeats when backed by live QR or staff-verified occupancy count
  const verifiedAvailableSeats = passengersInside !== null ? seatsRemaining : null;
  const ratio = schedule.totalSeats > 0 ? seatsRemaining / schedule.totalSeats : 0;
  const capacityState: CapacityState =
    seatsRemaining === 0 ? 'Full' : seatsRemaining <= 6 || ratio <= 0.25 ? 'Nearly Full' : 'Available';
  const isOperating = schedule.status !== 'Cancelled' && schedule.status !== 'Arrived';

  let publicStatus: PublicVehicleStatus;
  if (!isOperating || vehicle?.verificationStatus === 'Suspended' || vehicle?.verificationStatus === 'Rejected') {
    publicStatus = 'Not in Service';
  } else if (schedule.status === 'Delayed') {
    publicStatus = 'Delayed';
  } else if (
    schedule.status === 'In Transit' ||
    schedule.status === 'Departed' ||
    vehicle?.stationPresenceStatus === 'In Service'
  ) {
    publicStatus = 'In Service';
  } else if (seatsRemaining === 0) {
    publicStatus = 'Full';
  } else if (capacityState === 'Nearly Full') {
    publicStatus = 'Almost Full';
  } else if (schedule.status === 'Boarding') {
    publicStatus = 'Boarding';
  } else {
    publicStatus = 'Available';
  }

  const lastGateEventAt = vehicle?.lastExitAt || vehicle?.lastEntryAt;
  const candidateTimes = [
    schedule.occupancy?.updatedAt,
    schedule.gps?.updatedAt,
    schedule.lastStatusUpdatedAt,
    schedule.arrivedAt,
    schedule.startedAt,
    vehicle?.lastEntryAt,
    vehicle?.lastExitAt,
    ...usedTickets.map((t) => t.boardedAt || t.createdAt),
    ...extraQueueBoarded.map((q) => q.updatedAt),
  ]
    .filter((v): v is string => Boolean(v))
    .map((v) => ({ iso: v, ms: new Date(v).getTime() }))
    .filter((x) => !Number.isNaN(x.ms));

  candidateTimes.sort((a, b) => b.ms - a.ms);
  const lastUpdatedAt = candidateTimes[0]?.iso || new Date().toISOString();

  return {
    reservedCount,
    boardedCount,
    passengersInside,
    seatsRemaining,
    verifiedAvailableSeats,
    capacityState,
    publicStatus,
    isOperating,
    occupancySource,
    occupancySourceLabel,
    lastUpdatedAt,
    updatedBy,
    vehiclePresenceStatus: vehicle?.stationPresenceStatus,
    lastGateEventAt,
  };
}

const ADAMA_STATION_COORDS = { lat: 8.5400, lng: 39.2700 };

const ETHIOPIAN_HIGHWAY_CORRIDORS: Record<
  string,
  { lat: number; lng: number; roadDistanceKm: number; durationMin: number; notes: string }
> = {
  'addis ababa': { lat: 9.0192, lng: 38.7525, roadDistanceKm: 99, durationMin: 95, notes: 'Adama–Addis Ababa Expressway (A10 / E1)' },
  finfinnee: { lat: 9.0192, lng: 38.7525, roadDistanceKm: 99, durationMin: 95, notes: 'Adama–Addis Ababa Expressway (A10 / E1)' },
  bishoftu: { lat: 8.7523, lng: 38.9785, roadDistanceKm: 52, durationMin: 50, notes: 'Modjo–Bishoftu Highway Corridor' },
  modjo: { lat: 8.5868, lng: 39.1211, roadDistanceKm: 20, durationMin: 25, notes: 'Adama–Modjo Expressway Link' },
  mojo: { lat: 8.5868, lng: 39.1211, roadDistanceKm: 20, durationMin: 25, notes: 'Adama–Modjo Expressway Link' },
  asella: { lat: 7.9500, lng: 39.1333, roadDistanceKm: 76, durationMin: 90, notes: 'Adama–Dera–Iteya–Asella Arsi Highway' },
  assela: { lat: 7.9500, lng: 39.1333, roadDistanceKm: 76, durationMin: 90, notes: 'Adama–Dera–Iteya–Asella Arsi Highway' },
  ziway: { lat: 7.9347, lng: 38.7192, roadDistanceKm: 132, durationMin: 130, notes: 'Modjo–Meki–Ziway (Batu) Rift Valley Highway' },
  batu: { lat: 7.9347, lng: 38.7192, roadDistanceKm: 132, durationMin: 130, notes: 'Modjo–Meki–Batu (Ziway) Rift Valley Highway' },
  meki: { lat: 8.1517, lng: 38.8211, roadDistanceKm: 96, durationMin: 95, notes: 'Modjo–Koka–Meki Rift Valley Highway' },
  shashemene: { lat: 7.2000, lng: 38.6000, roadDistanceKm: 222, durationMin: 225, notes: 'Modjo–Ziway–Arsi Negele–Shashemene Highway' },
  hawassa: { lat: 7.0504, lng: 38.4955, roadDistanceKm: 247, durationMin: 245, notes: 'Modjo–Ziway–Shashemene–Hawassa Expressway Corridor' },
  'bale robe': { lat: 7.1167, lng: 40.0000, roadDistanceKm: 342, durationMin: 400, notes: 'Asella–Bekoji–Dodola–Bale Robe Mountain Highway' },
  robe: { lat: 7.1167, lng: 40.0000, roadDistanceKm: 342, durationMin: 400, notes: 'Asella–Bekoji–Dodola–Bale Robe Mountain Highway' },
  jimma: { lat: 7.6734, lng: 36.8344, roadDistanceKm: 446, durationMin: 465, notes: 'Adama–Addis Ababa–Weliso–Wolkite–Jimma Highway' },
  metehara: { lat: 8.9025, lng: 39.9194, roadDistanceKm: 94, durationMin: 90, notes: 'Adama–Welenchiti–Metehara Awash Highway' },
  awash: { lat: 8.9833, lng: 40.1667, roadDistanceKm: 126, durationMin: 125, notes: 'Adama–Metehara–Awash Arba Highway' },
  chiro: { lat: 9.0706, lng: 40.8650, roadDistanceKm: 226, durationMin: 240, notes: 'Adama–Awash–Meiso–Chiro Eastern Highway' },
  harar: { lat: 9.3139, lng: 42.1182, roadDistanceKm: 422, durationMin: 420, notes: 'Adama–Awash–Chiro–Harar Trunk Highway' },
  'dire dawa': { lat: 9.5931, lng: 41.8661, roadDistanceKm: 356, durationMin: 350, notes: 'Adama–Awash–Mieso–Dire Dawa Trunk Highway' },
  ambo: { lat: 8.9833, lng: 37.8500, roadDistanceKm: 214, durationMin: 220, notes: 'Adama–Addis Ababa–Holeta–Ambo Highway' },
  nekemte: { lat: 9.0833, lng: 36.5500, roadDistanceKm: 418, durationMin: 430, notes: 'Adama–Addis Ababa–Ambo–Nekemte Western Highway' },
  dilla: { lat: 6.4100, lng: 38.3100, roadDistanceKm: 334, durationMin: 340, notes: 'Adama–Hawassa–Yirgalem–Dilla Southern Highway' },
  'wolaita sodo': { lat: 6.8600, lng: 37.7600, roadDistanceKm: 368, durationMin: 375, notes: 'Adama–Shashemene–Alaba–Wolaita Sodo Highway' },
  'bahir dar': { lat: 11.5742, lng: 37.3614, roadDistanceKm: 584, durationMin: 590, notes: 'Adama–Addis Ababa–Debre Markos–Bahir Dar Highway' },
};

async function calculateRoadRouteDistance(
  destinationName: string,
  latInput?: number,
  lngInput?: number,
  existingRoutes: Route[] = []
): Promise<RoadDistanceCalculationResult> {
  const cleanDest = destinationName.trim();
  const key = cleanDest.toLowerCase();
  const knownCorridor = ETHIOPIAN_HIGHWAY_CORRIDORS[key];
  const matchedExisting = existingRoutes.find((r) => r.destination.toLowerCase() === key);

  let targetLat = Number.isFinite(Number(latInput)) ? Number(latInput) : knownCorridor?.lat ?? matchedExisting?.lat;
  let targetLng = Number.isFinite(Number(lngInput)) ? Number(lngInput) : knownCorridor?.lng ?? matchedExisting?.lng;

  if ((targetLat === undefined || targetLng === undefined) && cleanDest) {
    try {
      const geoCtrl = new AbortController();
      const geoTimer = setTimeout(() => geoCtrl.abort(), 3500);
      const geoRes = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=et&q=${encodeURIComponent(cleanDest)}`,
        {
          headers: { 'User-Agent': 'AdamaSmartStation/1.0' },
          signal: geoCtrl.signal,
        }
      );
      clearTimeout(geoTimer);
      if (geoRes.ok) {
        const hits = (await geoRes.json()) as Array<{ lat?: string; lon?: string }>;
        if (hits[0]?.lat && hits[0]?.lon) {
          targetLat = Number(hits[0].lat);
          targetLng = Number(hits[0].lon);
        }
      }
    } catch {
      // Fall through to corridor lookup if offline
    }
  }

  if (targetLat !== undefined && targetLng !== undefined && Number.isFinite(targetLat) && Number.isFinite(targetLng)) {
    try {
      const osrmCtrl = new AbortController();
      const osrmTimer = setTimeout(() => osrmCtrl.abort(), 4000);
      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${ADAMA_STATION_COORDS.lng},${ADAMA_STATION_COORDS.lat};${targetLng},${targetLat}?overview=false`;
      const osrmRes = await fetch(osrmUrl, { signal: osrmCtrl.signal });
      clearTimeout(osrmTimer);
      if (osrmRes.ok) {
        const osrmJson = (await osrmRes.json()) as {
          code?: string;
          routes?: Array<{ distance?: number; duration?: number }>;
        };
        const routeHit = osrmJson.routes?.[0];
        if (osrmJson.code === 'Ok' && routeHit?.distance && routeHit.distance > 0) {
          return {
            origin: 'Adama Smart Station',
            destination: cleanDest,
            distanceKm: Math.round((routeHit.distance / 1000) * 10) / 10,
            estimatedDurationMin: Math.max(20, Math.round((routeHit.duration || 3600) / 60)),
            source: 'OSRM Live Driving Road Route (OpenStreetMap)',
            calculationMethod: 'osrm_driving_route',
            lat: targetLat,
            lng: targetLng,
            notes: knownCorridor?.notes || `Actual driving road path from Adama Smart Station to ${cleanDest}.`,
          };
        }
      }
    } catch {
      // Fall through to verified ERA road corridor table if OSRM is unreachable
    }
  }

  if (knownCorridor) {
    return {
      origin: 'Adama Smart Station',
      destination: cleanDest,
      distanceKm: knownCorridor.roadDistanceKm,
      estimatedDurationMin: knownCorridor.durationMin,
      source: 'Ethiopian Roads Authority (ERA) Highway Corridor Table',
      calculationMethod: 'ethiopian_highway_corridor_verified',
      lat: knownCorridor.lat,
      lng: knownCorridor.lng,
      notes: knownCorridor.notes,
    };
  }

  throw new Error(
    `Unable to fetch live driving road route for "${cleanDest}" right now. Enter verified road kilometers manually or provide destination coordinates.`
  );
}

function buildPublicStationPayload(db: StationDatabase): PublicStationBundle {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const oneHourAgoMs = nowMs - 60 * 60_000;
  const twoHoursAheadMs = nowMs + 120 * 60_000;
  const activeRoutes = db.routes.filter((r) => r.status === 'Active');
  const activeRouteIds = new Set(activeRoutes.map((r) => r.id));

  const formatScheduleView = (s: ScheduleTrip, overrides?: Partial<PublicScheduleView>): PublicScheduleView => {
    const route = activeRoutes.find((r) => r.id === s.routeId);
    const company = db.companies.find((c) => c.id === s.companyId);
    const vehicle = db.vehicles.find((v) => v.id === s.vehicleId);
    const driver = db.drivers.find((d) => d.id === s.driverId);
    const gate = db.gates.find((g) => g.id === s.gateId);
    return {
      ...s,
      route,
      company: company
        ? { id: company.id, name: company.name, code: company.code, verificationStatus: company.verificationStatus }
        : undefined,
      vehicle: vehicle
        ? {
            id: vehicle.id,
            registrationNumber: vehicle.registrationNumber,
            publicVehicleRef: formatPublicVehicleRef(vehicle, company),
            vehicleType: vehicle.vehicleType,
            vehicleLevel: vehicle.vehicleType === 'Minibus' ? vehicle.vehicleLevel : undefined,
            model: vehicle.model,
            capacity: vehicle.capacity,
            verificationStatus: vehicle.verificationStatus,
            stationPresenceStatus: vehicle.stationPresenceStatus,
            lastEntryAt: vehicle.lastEntryAt,
            lastExitAt: vehicle.lastExitAt,
          }
        : undefined,
      // Public driver summary only — never expose private driver phone or license number publicly
      driverPublic: driver
        ? { id: driver.id, fullName: driver.fullName, verificationStatus: driver.verificationStatus }
        : undefined,
      gate,
      capacityInfo: computeCapacityInfo(s, db.tickets, db.queues, vehicle),
      ...overrides,
    };
  };

  const baseSchedules: PublicScheduleView[] = db.schedules
    .filter((s) => s.published && activeRouteIds.has(s.routeId))
    .map((s) => formatScheduleView(s));

  const openVisitByVehicleId = new Map<string, VehicleVisit>();
  for (const visit of db.vehicleVisits || []) {
    if (visit.status === 'OPEN' && !openVisitByVehicleId.has(visit.vehicleId)) {
      openVisitByVehicleId.set(visit.vehicleId, visit);
    }
  }

  // Strictly verified, active vehicles currently INSIDE STATION (auto-published on Entry QR scan without manual entry)
  const verifiedInsideVehicles = db.vehicles.filter((v) => {
    if (v.verificationStatus !== 'Verified') return false;
    if (v.stationPresenceStatus !== 'Inside Station') return false;
    const company = db.companies.find((c) => c.id === v.companyId);
    if (!company || company.verificationStatus !== 'Verified') return false;
    const assignedRoute = activeRoutes.find(
      (r) =>
        r.id === v.assignedRouteId ||
        (v.destination && r.destination.toLowerCase() === v.destination.toLowerCase())
    );
    return Boolean(assignedRoute);
  });

  const availableVehicles: PublicAvailableVehicle[] = [];
  const synthesizedSchedules: PublicScheduleView[] = [];

  for (const v of verifiedInsideVehicles) {
    const company = db.companies.find((c) => c.id === v.companyId)!;
    const assignedRoute = activeRoutes.find(
      (r) =>
        r.id === v.assignedRouteId ||
        (v.destination && r.destination.toLowerCase() === v.destination.toLowerCase())
    )!;
    const openVisit = openVisitByVehicleId.get(v.id);
    const matchingSchedule = baseSchedules.find(
      (s) =>
        s.vehicleId === v.id &&
        ['Scheduled', 'Boarding', 'Boarding Closed', 'Delayed'].includes(s.status) &&
        s.routeId === assignedRoute.id
    );
    const fallbackSchedule =
      matchingSchedule ||
      baseSchedules.find(
        (s) =>
          s.vehicleId === v.id &&
          ['Scheduled', 'Boarding', 'Boarding Closed', 'Delayed'].includes(s.status)
      );

    const resolvedVehicleLevel: VehicleLevel = v.vehicleLevel || (v.vehicleType === 'Minibus' ? 2 : 1);
    const matchedTariff = findMatchingTariff(
      db.tariffs,
      assignedRoute.id,
      v.vehicleType,
      resolvedVehicleLevel
    );
    const officialFareEtb = matchingSchedule?.officialFareEtb ?? matchedTariff?.officialFareEtb ?? 150;
    const enteredAt = openVisit?.entryTime || v.lastEntryAt || nowIso;
    const entryGateCheckpoint = openVisit?.entryGateCheckpoint || 'Entry Gate A';

    const cap = matchingSchedule?.capacityInfo;
    const availableSeats = cap ? cap.seatsRemaining : v.capacity;
    const verifiedAvailableSeats = cap?.verifiedAvailableSeats ?? v.capacity;
    const seatsSourceLabel = matchingSchedule
      ? cap?.occupancySourceLabel || 'Schedule Info'
      : 'Gate Entry QR · Registered Vehicle Capacity';

    const gateNum = matchingSchedule?.gate?.gateNumber;
    const departureTime =
      matchingSchedule?.departureTime ||
      new Date(new Date(enteredAt).getTime() + 20 * 60_000).toISOString();
    const departureInfoLabel = matchingSchedule
      ? `Gate ${gateNum || 'TBD'} · ${matchingSchedule.status}`
      : `Ready for Boarding · Entered ${entryGateCheckpoint}`;

    availableVehicles.push({
      id: `avail-${v.id}`,
      vehicleId: v.id,
      vehicleCode: v.vehicleCode,
      registrationNumber: v.registrationNumber,
      publicVehicleRef: formatPublicVehicleRef(v, company),
      vehicleType: v.vehicleType,
      vehicleLevel: resolvedVehicleLevel,
      model: v.model,
      capacity: v.capacity,
      availableSeats,
      verifiedAvailableSeats,
      seatsSourceLabel,
      companyId: company.id,
      companyName: company.name,
      companyCode: company.code,
      routeId: assignedRoute.id,
      routeName: assignedRoute.name,
      destination: assignedRoute.destination,
      destinationId: assignedRoute.destinationId,
      region: assignedRoute.region,
      zone: assignedRoute.zone,
      distanceKm: assignedRoute.distanceKm,
      estimatedDurationMin: assignedRoute.estimatedDurationMin,
      officialFareEtb,
      stationStatus: 'INSIDE STATION',
      vehiclePresenceStatus: 'Inside Station',
      enteredAt,
      entryGateCheckpoint,
      departureTime,
      departureInfoLabel,
      gateNumber: gateNum,
      scheduleId: matchingSchedule?.id,
      tripStatus: matchingSchedule?.status || 'Boarding',
      autoPublishedFromGate: !matchingSchedule && !fallbackSchedule,
    });

    if (!matchingSchedule) {
      const drv = db.drivers.find((d) => d.assignedVehicleId === v.id);
      const pseudoTrip: ScheduleTrip = {
        id: `auto-veh-${v.id}`,
        routeId: assignedRoute.id,
        companyId: company.id,
        vehicleId: v.id,
        driverId: drv?.id || 'unassigned',
        gateId: db.gates[0]?.id || 'gt-1',
        departureTime,
        expectedArrivalTime: new Date(
          new Date(departureTime).getTime() + (assignedRoute.estimatedDurationMin || 90) * 60_000
        ).toISOString(),
        officialFareEtb,
        totalSeats: v.capacity,
        reservedSeats: [],
        status: 'Boarding',
        published: true,
        lastStatusUpdatedAt: enteredAt,
        occupancy: {
          passengersInside: 0,
          source: 'live_verified',
          updatedAt: enteredAt,
          updatedBy: `Gate Entry Scanner (${entryGateCheckpoint})`,
        },
      };
      synthesizedSchedules.push({
        ...pseudoTrip,
        route: assignedRoute,
        company: {
          id: company.id,
          name: company.name,
          code: company.code,
          verificationStatus: company.verificationStatus,
        },
        vehicle: {
          id: v.id,
          registrationNumber: v.registrationNumber,
          publicVehicleRef: formatPublicVehicleRef(v, company),
          vehicleType: v.vehicleType,
          vehicleLevel: resolvedVehicleLevel,
          model: v.model,
          capacity: v.capacity,
          verificationStatus: v.verificationStatus,
          stationPresenceStatus: v.stationPresenceStatus,
          lastEntryAt: v.lastEntryAt,
          lastExitAt: v.lastExitAt,
        },
        driverPublic: drv
          ? { id: drv.id, fullName: drv.fullName, verificationStatus: drv.verificationStatus }
          : undefined,
        gate: {
          id: 'gate-entry',
          gateNumber: 'ENTRY',
          name: entryGateCheckpoint,
          zone: 'Station Bay',
          status: 'Boarding',
        },
        capacityInfo: {
          reservedCount: 0,
          boardedCount: 0,
          passengersInside: 0,
          seatsRemaining: v.capacity,
          verifiedAvailableSeats: v.capacity,
          capacityState: 'Available',
          publicStatus: 'Available',
          isOperating: true,
          occupancySource: 'live_verified',
          occupancySourceLabel: `Auto-Published · ${entryGateCheckpoint}`,
          lastUpdatedAt: enteredAt,
          updatedBy: 'Automatic Entry Gate Scanner',
          vehiclePresenceStatus: 'Inside Station',
          lastGateEventAt: enteredAt,
        },
        autoPublishedFromGate: true,
        entryGateCheckpoint,
      });
    }
  }

  availableVehicles.sort((a, b) => new Date(b.enteredAt).getTime() - new Date(a.enteredAt).getTime());

  // Combine published schedules with auto-published gate entry vehicles, excluding unverified vehicles from active availability
  const schedules = [
    ...synthesizedSchedules,
    ...baseSchedules.filter(
      (s) => s.vehicle?.verificationStatus === 'Verified' && s.company?.verificationStatus === 'Verified'
    ),
  ];

  const gateQueueSummaries = db.gates.map((g) => {
    const gateEntries = db.queues.filter((q) => q.gateId === g.id);
    return {
      gateId: g.id,
      gateNumber: g.gateNumber,
      waitingCount: gateEntries.filter((q) => q.status === 'Waiting').length,
      calledNumbers: gateEntries.filter((q) => q.status === 'Called').map((q) => q.queueNumber),
      boardedCount: gateEntries.filter((q) => q.status === 'Boarded').length,
    };
  });

  // Confirmed vehicle counts (verified registered fleet only — never unverified/pending placeholders)
  const verifiedVehicles = db.vehicles.filter((v) => v.verificationStatus === 'Verified');
  const confirmedInsideCount = verifiedVehicles.filter((v) => v.stationPresenceStatus === 'Inside Station').length;
  const confirmedInServiceCount = verifiedVehicles.filter((v) => v.stationPresenceStatus === 'In Service').length;
  const confirmedOutsideCount = verifiedVehicles.filter(
    (v) =>
      !v.stationPresenceStatus ||
      v.stationPresenceStatus === 'Outside Station' ||
      v.stationPresenceStatus === 'Departed' ||
      v.stationPresenceStatus === 'Exited' ||
      v.stationPresenceStatus === 'Waiting to Enter'
  ).length;
  const confirmedOutsideTotalCount = confirmedOutsideCount + confirmedInServiceCount;

  // Deduplicated confirmed gate logs within last 60 minutes
  const seenLogIds = new Set<string>();
  const lastHourLogs = db.vehicleGateLogs.filter((l) => {
    if (seenLogIds.has(l.id)) return false;
    seenLogIds.add(l.id);
    const ts = new Date(l.timestamp).getTime();
    return !Number.isNaN(ts) && ts >= oneHourAgoMs && ts <= nowMs + 60_000;
  });
  const confirmedEnteredLastHour = lastHourLogs.filter((l) => l.direction === 'Entry').length;
  const confirmedExitedLastHour = lastHourLogs.filter((l) => l.direction === 'Exit').length;

  // Transparent next-hour prediction: scheduled turnarounds/departures needing station entry + historical hourly average
  const scheduledReturningNextHour = schedules.filter((s) => {
    if (s.status === 'Cancelled' || s.status === 'Arrived' || s.status === 'Departed' || s.status === 'In Transit') {
      return false;
    }
    const depMs = new Date(s.departureTime).getTime();
    const isCurrentlyOutside = s.vehicle?.stationPresenceStatus !== 'Inside Station';
    return isCurrentlyOutside && depMs >= nowMs - 15 * 60_000 && depMs <= twoHoursAheadMs;
  }).length;
  const historicalHourlyBaseline =
    confirmedEnteredLastHour > 0 ? Math.max(2, Math.round(confirmedEnteredLastHour * 0.75)) : 2;
  const estimatedNextHourEntries = historicalHourlyBaseline + scheduledReturningNextHour;

  // Destination breakdown: initialized for all active routes, populated from currently available vehicles (Inside Station + non-departed upcoming schedules)
  const destMap = new Map<string, DestinationAvailabilitySummary>();
  for (const rt of activeRoutes) {
    const routeTariffs = db.tariffs.filter((t) => t.routeId === rt.id);
    const lowestTariff = routeTariffs.length
      ? Math.min(...routeTariffs.map((t) => t.officialFareEtb))
      : 100;
    if (!destMap.has(rt.destination)) {
      destMap.set(rt.destination, {
        destination: rt.destination,
        destinationId: rt.destinationId,
        distanceKm: rt.distanceKm,
        estimatedDurationMin: rt.estimatedDurationMin,
        region: rt.region,
        zone: rt.zone,
        totalVehicles: 0,
        minibusCount: 0,
        busCount: 0,
        insideStationVehicles: 0,
        availableMinibusesInsideCount: 0,
        availableBusesInsideCount: 0,
        availableVehiclesInsideCount: 0,
        operatingVehicles: 0,
        boardingVehicles: 0,
        verifiedOpenSeats: null,
        vehiclesWithVerifiedSeats: 0,
        startingFareEtb: lowestTariff,
      });
    }
  }

  // Track counted vehicles per destination so each available vehicle is counted accurately without double-counting
  const countedDestVehicles = new Map<string, Set<string>>();
  const markCounted = (dest: string, vehicleId: string) => {
    let set = countedDestVehicles.get(dest);
    if (!set) {
      set = new Set();
      countedDestVehicles.set(dest, set);
    }
    if (set.has(vehicleId)) return false;
    set.add(vehicleId);
    return true;
  };

  for (const av of availableVehicles) {
    const entry = destMap.get(av.destination);
    if (!entry) continue;
    markCounted(av.destination, av.vehicleId);
    entry.totalVehicles += 1;
    entry.insideStationVehicles += 1;
    entry.availableVehiclesInsideCount += 1;
    entry.operatingVehicles += 1;
    if (av.tripStatus === 'Boarding') {
      entry.boardingVehicles += 1;
    }
    if (av.vehicleType === 'Minibus') {
      entry.minibusCount += 1;
      entry.availableMinibusesInsideCount += 1;
    } else {
      entry.busCount += 1;
      entry.availableBusesInsideCount += 1;
    }
    if (av.officialFareEtb < entry.startingFareEtb) {
      entry.startingFareEtb = av.officialFareEtb;
    }
    if (av.verifiedAvailableSeats !== null) {
      entry.verifiedOpenSeats = (entry.verifiedOpenSeats ?? 0) + av.verifiedAvailableSeats;
      entry.vehiclesWithVerifiedSeats += 1;
    }
  }

  // Also include upcoming non-departed verified scheduled trips (e.g. Scheduled / Delayed turnarounds not yet inside)
  for (const s of schedules) {
    if (
      s.status === 'Cancelled' ||
      s.status === 'Arrived' ||
      s.status === 'Departed' ||
      s.status === 'In Transit'
    ) {
      continue;
    }
    if (
      s.vehicle?.stationPresenceStatus === 'Departed' ||
      s.vehicle?.stationPresenceStatus === 'Exited' ||
      s.vehicle?.stationPresenceStatus === 'In Service'
    ) {
      continue;
    }
    const dest = s.route?.destination;
    if (!dest || !s.vehicleId) continue;
    const entry = destMap.get(dest);
    if (!entry) continue;
    if (!markCounted(dest, s.vehicleId)) continue;

    entry.totalVehicles += 1;
    if (s.vehicle?.vehicleType === 'Minibus') {
      entry.minibusCount += 1;
    } else {
      entry.busCount += 1;
    }
    if (s.capacityInfo?.isOperating) {
      entry.operatingVehicles += 1;
    }
    if (s.status === 'Boarding') {
      entry.boardingVehicles += 1;
    }
    if (s.officialFareEtb < entry.startingFareEtb) {
      entry.startingFareEtb = s.officialFareEtb;
    }
    if (s.capacityInfo && typeof s.capacityInfo.verifiedAvailableSeats === 'number' && s.capacityInfo.isOperating) {
      entry.verifiedOpenSeats = (entry.verifiedOpenSeats ?? 0) + s.capacityInfo.verifiedAvailableSeats;
      entry.vehiclesWithVerifiedSeats += 1;
    }
  }

  // Recent verified gate activity (privacy-safe: zero driver PII or badge codes exposed)
  const recentGateActivity: PublicGateActivityItem[] = db.vehicleGateLogs.slice(0, 12).map((l) => {
    const vehicle = db.vehicles.find((v) => v.id === l.vehicleId);
    const company = db.companies.find((c) => c.id === l.companyId);
    return {
      id: l.id,
      logCode: l.logCode,
      direction: l.direction,
      gateCheckpoint: l.gateCheckpoint,
      timestamp: l.timestamp,
      vehicleType: vehicle?.vehicleType || 'Coach Bus',
      vehicleLevel: vehicle?.vehicleLevel || (vehicle?.vehicleType === 'Minibus' ? 2 : 1),
      registrationNumber: l.expectedPlate,
      publicVehicleRef: formatPublicVehicleRef(
        vehicle || { id: l.vehicleId, registrationNumber: l.expectedPlate, vehicleType: 'Coach Bus' },
        company
      ),
      companyName: l.companyName,
      newVehicleStatus: l.newVehicleStatus,
      plateVerificationStatus: l.plateVerificationStatus,
    };
  });

  // All-day (last 24h / current EAT day) per-city vehicle entry & exit counts from deduplicated gate logs
  const twentyFourHoursAgoMs = nowMs - 24 * 60 * 60_000;
  const seenDailyLogIds = new Set<string>();
  const dailyGateLogs = db.vehicleGateLogs.filter((l) => {
    if (seenDailyLogIds.has(l.id)) return false;
    seenDailyLogIds.add(l.id);
    const ts = new Date(l.timestamp).getTime();
    return !Number.isNaN(ts) && ts >= twentyFourHoursAgoMs && ts <= nowMs + 60_000;
  });
  const todayEnteredTotal = dailyGateLogs.filter((l) => l.direction === 'Entry').length;
  const todayExitedTotal = dailyGateLogs.filter((l) => l.direction === 'Exit').length;

  const cityFlowMap = new Map<
    string,
    {
      destination: string;
      region?: string;
      zone?: string;
      distanceKm?: number;
      entriesToday: number;
      exitsToday: number;
      totalToday: number;
      netFlow: number;
      insideNow: number;
      scheduledToday: number;
      minibusCount: number;
      busCount: number;
      startingFareEtb: number;
      lastEventAt: string | null;
    }
  >();

  for (const d of destMap.values()) {
    cityFlowMap.set(d.destination, {
      destination: d.destination,
      region: d.region,
      zone: d.zone,
      distanceKm: d.distanceKm,
      entriesToday: 0,
      exitsToday: 0,
      totalToday: 0,
      netFlow: 0,
      insideNow: d.availableVehiclesInsideCount,
      scheduledToday: d.totalVehicles,
      minibusCount: d.minibusCount,
      busCount: d.busCount,
      startingFareEtb: d.startingFareEtb,
      lastEventAt: null,
    });
  }

  for (const log of dailyGateLogs) {
    let destCity = log.destination?.trim();
    if (!destCity && log.assignedTripId) {
      const trip = db.schedules.find((s) => s.id === log.assignedTripId);
      const tripRoute = trip ? db.routes.find((r) => r.id === trip.routeId) : undefined;
      destCity = tripRoute?.destination;
    }
    if (!destCity && log.vehicleId) {
      const vehSchedule = db.schedules.find((s) => s.vehicleId === log.vehicleId);
      const vehRoute = vehSchedule ? db.routes.find((r) => r.id === vehSchedule.routeId) : undefined;
      destCity = vehRoute?.destination;
    }
    if (!destCity && log.assignedRouteName && log.assignedRouteName.includes('→')) {
      destCity = log.assignedRouteName.split('→').pop()?.trim();
    }
    if (!destCity) continue;

    let cityRow = cityFlowMap.get(destCity);
    if (!cityRow) {
      cityRow = {
        destination: destCity,
        entriesToday: 0,
        exitsToday: 0,
        totalToday: 0,
        netFlow: 0,
        insideNow: 0,
        scheduledToday: 0,
        minibusCount: 0,
        busCount: 0,
        startingFareEtb: 0,
        lastEventAt: null,
      };
      cityFlowMap.set(destCity, cityRow);
    }

    if (log.direction === 'Entry') {
      cityRow.entriesToday += 1;
    } else if (log.direction === 'Exit') {
      cityRow.exitsToday += 1;
    }
    cityRow.totalToday = cityRow.entriesToday + cityRow.exitsToday;
    cityRow.netFlow = cityRow.entriesToday - cityRow.exitsToday;
    if (!cityRow.lastEventAt || new Date(log.timestamp).getTime() > new Date(cityRow.lastEventAt).getTime()) {
      cityRow.lastEventAt = log.timestamp;
    }
  }

  const topCityFlows = Array.from(cityFlowMap.values())
    .sort(
      (a, b) =>
        b.totalToday - a.totalToday ||
        b.insideNow - a.insideNow ||
        b.scheduledToday - a.scheduledToday ||
        a.destination.localeCompare(b.destination)
    )
    .slice(0, 10);

  const lastVerifiedEventAt = db.vehicleGateLogs[0]?.timestamp || null;
  const trafficSummary: StationTrafficSummary = {
    confirmedInsideCount,
    confirmedOutsideCount,
    confirmedInServiceCount,
    confirmedOutsideTotalCount,
    confirmedEnteredLastHour,
    confirmedExitedLastHour,
    todayEnteredTotal,
    todayExitedTotal,
    topCityFlows,
    estimatedNextHourEntries,
    predictionBasisLabel: `Estimated from ${historicalHourlyBaseline} historical hourly avg + ${scheduledReturningNextHour} scheduled turnaround arrival(s)`,
    scheduledReturningNextHour,
    historicalHourlyBaseline,
    totalRegisteredVehicles: db.vehicles.length,
    totalVerifiedVehicles: verifiedVehicles.length,
    lastVerifiedEventAt,
    destinationBreakdown: Array.from(destMap.values()).sort(
      (a, b) =>
        b.availableVehiclesInsideCount - a.availableVehiclesInsideCount ||
        b.totalVehicles - a.totalVehicles ||
        a.destination.localeCompare(b.destination)
    ),
  };

  return {
    serverGeneratedAt: nowIso,
    settings: db.settings,
    routes: activeRoutes,
    companies: db.companies.map((c) => ({
      id: c.id,
      name: c.name,
      code: c.code,
      verificationStatus: c.verificationStatus,
      assignedRouteIds: c.assignedRouteIds,
      contactPhone: c.contactPhone,
    })),
    gates: db.gates,
    schedules,
    availableVehicles,
    gateQueueSummaries,
    tariffs: db.tariffs.filter((t) => activeRouteIds.has(t.routeId)),
    facilities: db.facilities,
    announcements: db.announcements,
    latestNews: sortPublicNews(db.newsPosts.filter((p) => isNewsPostActivePublic(p, nowMs))).slice(0, 6),
    fareHistory: db.fareHistory.slice(0, 20),
    lostFound: db.lostFound.map((item) => ({
      ...item,
      contactDetails: item.reportKind === 'Found' ? item.contactDetails : 'Contact via Station Lost & Found Desk',
    })),
    trafficSummary,
    recentGateActivity,
  };
}

async function bootstrapServer() {
  const app = express();
  const allowedOrigins = CORS_ORIGIN.split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  app.use((req, res, next) => {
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
  });
  // Trust upstream reverse proxy TLS headers so Secure cookies work cleanly behind Nginx
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: false }));
  app.use(attachUser);

  // Real-Time Server-Sent Events (SSE) clients for live passenger updates
  const sseClients = new Set<Response>();
  const gateIdempotencyCache = new Map<string, { status: number; body: unknown; expiresAt: number }>();

  function broadcastPublicStationUpdate(db?: StationDatabase) {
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

  setOnDbChangeListener((db) => {
    broadcastPublicStationUpdate(db);
  });

  // Background SOS escalation & scheduled news monitor every 30s
  setInterval(() => {
    try {
      const db = getDb();
      runEscalationCheck(db);
      reconcileScheduledNews(db);
    } catch {
      // ignore periodic check errors
    }
  }, 30_000);

  // -------------------- AUTHENTICATION --------------------
  const OAUTH_STATE_COOKIE_BASE = {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: '/auth/callback',
  };

  const OAUTH_EXCHANGE_COOKIE_BASE = {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: '/',
  };

  // Login failure lockout & admin two-step verification (TOTP) challenge stores
  const LOGIN_WINDOW_MS = 15 * 60_000;
  const LOGIN_LOCKOUT_MS = 15 * 60_000;
  const MAX_ACCOUNT_FAILURES = 5;
  const MAX_IP_FAILURES = 20;
  const TWO_FACTOR_TTL_MS = 5 * 60_000;
  const MAX_TWO_FACTOR_ATTEMPTS = 5;

  type FailureBucket = { count: number; windowStart: number; lockedUntil: number };
  const loginFailures = new Map<string, FailureBucket>();
  const twoFactorChallenges = new Map<
    string,
    {
      userId: string;
      setupRequired: boolean;
      pendingSecret?: string;
      expiresAt: number;
      attempts: number;
    }
  >();

  function getFailureBucket(key: string): FailureBucket {
    const now = Date.now();
    const existing = loginFailures.get(key);
    if (!existing || (existing.lockedUntil <= now && now - existing.windowStart > LOGIN_WINDOW_MS)) {
      const fresh: FailureBucket = { count: 0, windowStart: now, lockedUntil: 0 };
      loginFailures.set(key, fresh);
      return fresh;
    }
    return existing;
  }

  function isKeyLocked(key: string): boolean {
    const bucket = loginFailures.get(key);
    if (!bucket) return false;
    return bucket.lockedUntil > Date.now();
  }

  function recordLoginFailure(key: string, maxAttempts: number): void {
    const bucket = getFailureBucket(key);
    bucket.count += 1;
    if (bucket.count >= maxAttempts) {
      bucket.lockedUntil = Date.now() + LOGIN_LOCKOUT_MS;
    }
  }

  setInterval(() => {
    const now = Date.now();
    for (const [k, b] of loginFailures.entries()) {
      if (b.lockedUntil <= now && now - b.windowStart > LOGIN_WINDOW_MS) {
        loginFailures.delete(k);
      }
    }
    for (const [token, ch] of twoFactorChallenges.entries()) {
      if (ch.expiresAt <= now) {
        twoFactorChallenges.delete(token);
      }
    }
  }, 60_000);

  // Staff sign-in with username or email + password (social passenger accounts cannot use password login)
  app.post('/api/auth/login', rateLimit(25, 60_000), (req, res) => {
    const { email, identifier, password } = req.body || {};
    const rawId = typeof identifier === 'string' && identifier.trim() ? identifier : email;
    if (typeof rawId !== 'string' || typeof password !== 'string' || !rawId.trim() || !password) {
      res.status(401).json({ error: 'Incorrect details' });
      return;
    }
    const normalized = rawId.trim().toLowerCase();
    const clientIp = req.ip || 'unknown';
    const ipKey = `ip:${clientIp}`;
    const acctKey = `acct:${clientIp}:${normalized}`;

    if (isKeyLocked(ipKey) || isKeyLocked(acctKey)) {
      res.status(429).json({ error: 'Too many failed attempts. Please try again later.' });
      return;
    }

    const db = getDb();
    const user = db.users.find((u) => {
      if (!u.passwordHash) return false;
      if (u.authProvider === 'google' || u.authProvider === 'apple') return false;
      return (
        u.email.toLowerCase() === normalized ||
        (typeof u.username === 'string' && u.username.toLowerCase() === normalized)
      );
    });
    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash) || user.status === 'Suspended') {
      recordLoginFailure(acctKey, MAX_ACCOUNT_FAILURES);
      recordLoginFailure(ipKey, MAX_IP_FAILURES);
      if (isKeyLocked(acctKey) || isKeyLocked(ipKey)) {
        res.status(429).json({ error: 'Too many failed attempts. Please try again later.' });
        return;
      }
      res.status(401).json({ error: 'Incorrect details' });
      return;
    }

    loginFailures.delete(acctKey);

    // Require two-step verification (TOTP authenticator app) for agency administrators
    if (user.role === 'station_admin' || user.role === 'super_admin') {
      const challengeToken = crypto.randomBytes(24).toString('base64url');
      const existingSecret = decryptTotpSecret(user.totpSecret);
      const needsSetup = !user.totpEnabled || !existingSecret;
      const pendingSecret = needsSetup ? generateBase32Secret() : undefined;

      twoFactorChallenges.set(challengeToken, {
        userId: user.id,
        setupRequired: needsSetup,
        pendingSecret,
        expiresAt: Date.now() + TWO_FACTOR_TTL_MS,
        attempts: 0,
      });

      const issuer = db.settings.managingAgencyName || 'Adama City Transport Agency';
      if (needsSetup && pendingSecret) {
        res.json({
          requiresTwoFactor: true,
          challengeToken,
          setupRequired: true,
          otpauthUri: buildOtpAuthUri(user.username || user.email, issuer, pendingSecret),
          manualKey: formatManualKey(pendingSecret),
        });
        return;
      }
      res.json({
        requiresTwoFactor: true,
        challengeToken,
        setupRequired: false,
      });
      return;
    }

    const token = signToken(user);
    appendAudit(db, { id: user.id, name: user.fullName, role: user.role }, 'USER_LOGIN', 'User', user.id, 'Authenticated via private staff sign-in.');
    saveDb(db);
    res.json({ token, user: sanitizeUser(user) });
  });

  // Step 2: Verify TOTP code for administrator sign-in (also completes first-time enrollment)
  app.post('/api/auth/2fa/verify', rateLimit(20, 60_000), (req, res) => {
    const { challengeToken, code } = req.body || {};
    if (typeof challengeToken !== 'string' || typeof code !== 'string') {
      res.status(401).json({ error: 'Incorrect details' });
      return;
    }
    const challenge = twoFactorChallenges.get(challengeToken);
    if (!challenge || challenge.expiresAt <= Date.now()) {
      if (challenge) twoFactorChallenges.delete(challengeToken);
      res.status(401).json({ error: 'Incorrect details' });
      return;
    }

    const db = getDb();
    const user = db.users.find((u) => u.id === challenge.userId && u.status === 'Active');
    if (!user || (user.role !== 'station_admin' && user.role !== 'super_admin')) {
      twoFactorChallenges.delete(challengeToken);
      res.status(401).json({ error: 'Incorrect details' });
      return;
    }

    const activeSecret = challenge.setupRequired
      ? challenge.pendingSecret
      : decryptTotpSecret(user.totpSecret);
    if (!activeSecret || !verifyTotpCode(activeSecret, code, 1)) {
      challenge.attempts += 1;
      if (challenge.attempts >= MAX_TWO_FACTOR_ATTEMPTS) {
        twoFactorChallenges.delete(challengeToken);
        res.status(429).json({ error: 'Too many failed attempts. Please try again later.' });
        return;
      }
      res.status(401).json({ error: 'Incorrect details' });
      return;
    }

    if (challenge.setupRequired && challenge.pendingSecret) {
      user.totpSecret = encryptTotpSecret(challenge.pendingSecret);
      user.totpEnabled = true;
      appendAudit(
        db,
        { id: user.id, name: user.fullName, role: user.role },
        'ADMIN_2FA_ENROLLED',
        'User',
        user.id,
        'Administrator enrolled two-step verification.'
      );
    }

    twoFactorChallenges.delete(challengeToken);
    const token = signToken(user);
    appendAudit(db, { id: user.id, name: user.fullName, role: user.role }, 'USER_LOGIN', 'User', user.id, 'Authenticated via private staff sign-in with two-step verification.');
    saveDb(db);
    res.json({ token, user: sanitizeUser(user) });
  });

  // Passenger accounts use Google or Apple social sign-in only; staff accounts are created by agency administrators.
  app.post('/api/auth/register', rateLimit(15, 60_000), (_req, res) => {
    res.status(403).json({
      error: 'Passenger accounts use Continue with Google or Continue with Apple. Staff accounts are created by Adama City Transport Agency administrators.',
    });
  });

  app.post('/api/auth/reset-password', rateLimit(10, 60_000), (req: AuthedRequest, res) => {
    const { email, newPassword } = req.body || {};
    if (typeof email !== 'string' || typeof newPassword !== 'string' || newPassword.length < 6) {
      res.status(400).json({ error: 'Valid email and new password (min 6 characters) required.' });
      return;
    }
    const actor = req.currentUser;
    if (!actor) {
      res.status(401).json({
        error: 'Contact the Station Administrator to reset a staff password.',
      });
      return;
    }
    const db = getDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase() && Boolean(u.passwordHash));
    if (!user) {
      res.status(404).json({ error: 'Password-based account not found.' });
      return;
    }
    const isAdmin = actor.role === 'station_admin' || actor.role === 'super_admin';
    if (!isAdmin && actor.id !== user.id) {
      res.status(403).json({ error: 'Insufficient permissions to reset this password.' });
      return;
    }
    user.passwordHash = hashPassword(newPassword);
    appendAudit(db, { id: actor.id, name: actor.fullName, role: actor.role }, 'PASSWORD_RESET', 'User', user.id, 'Password updated.');
    saveDb(db);
    res.json({ message: 'Password updated successfully.' });
  });

  // Public capability check for social sign-in buttons (never exposes secrets)
  app.get('/api/auth/social/providers', (_req, res) => {
    res.json({
      googleConfigured: isSocialProviderConfigured('google'),
      appleConfigured: isSocialProviderConfigured('apple'),
    });
  });

  // 1. Start Google or Apple OAuth Authorization Code popup flow with browser-bound CSRF state cookie
  app.get('/api/auth/social/url', rateLimit(30, 60_000), (req, res) => {
    const rawProvider = typeof req.query['provider'] === 'string' ? req.query['provider'] : '';
    if (rawProvider !== 'google' && rawProvider !== 'apple') {
      res.status(400).json({ error: 'Invalid sign-in provider.', code: 'INVALID_PROVIDER' });
      return;
    }
    const provider: SocialProvider = rawProvider;
    if (!isSocialProviderConfigured(provider)) {
      res.status(503).json({
        error:
          provider === 'google'
            ? 'Google sign-in is not configured on this server yet.'
            : 'Apple sign-in is not configured on this server yet.',
        code: 'PROVIDER_NOT_CONFIGURED',
      });
      return;
    }
    const { url, cookieNonce } = buildAuthorizeUrl(provider);
    res.cookie(STATE_COOKIE_NAME, cookieNonce, {
      ...OAUTH_STATE_COOKIE_BASE,
      maxAge: 10 * 60 * 1000,
    });
    res.json({ url });
  });

  async function handleSocialCallback(
    provider: SocialProvider,
    req: Request,
    res: Response,
    params: { code?: string; state?: string; error?: string; appleUserJson?: string }
  ) {
    const cookies = parseCookies(req.headers.cookie);
    const stateNonce = cookies[STATE_COOKIE_NAME];
    res.clearCookie(STATE_COOKIE_NAME, OAUTH_STATE_COOKIE_BASE);

    if (params.error) {
      const cancelled =
        params.error === 'access_denied' ||
        params.error === 'user_cancelled_authorize' ||
        params.error === 'cancelled';
      res
        .status(400)
        .type('html')
        .send(
          renderOAuthCallbackHtml({
            type: 'OAUTH_AUTH_ERROR',
            code: cancelled ? 'CANCELLED' : 'PROVIDER_ERROR',
            error: cancelled ? 'Sign-in was cancelled.' : 'Sign-in could not be completed. Please try again.',
          })
        );
      return;
    }

    const stateResult = consumeOAuthState(provider, params.state, stateNonce);
    if (!params.code || !stateResult.valid || !stateResult.oidcNonceHash) {
      res
        .status(400)
        .type('html')
        .send(
          renderOAuthCallbackHtml({
            type: 'OAUTH_AUTH_ERROR',
            code: 'INVALID_STATE',
            error: 'Sign-in session expired or could not be verified. Please try again.',
          })
        );
      return;
    }

    if (!isSocialProviderConfigured(provider)) {
      res
        .status(500)
        .type('html')
        .send(
          renderOAuthCallbackHtml({
            type: 'OAUTH_AUTH_ERROR',
            code: 'PROVIDER_NOT_CONFIGURED',
            error:
              provider === 'google'
                ? 'Google sign-in is not configured on this server yet.'
                : 'Apple sign-in is not configured on this server yet.',
          })
        );
      return;
    }

    try {
      const verified = await exchangeAndVerifySocialCode({
        provider,
        code: params.code,
        oidcNonceHash: stateResult.oidcNonceHash,
        appleUserJson: params.appleUserJson,
      });

      const db = getDb();
      const { user, isNewAccount } = findOrCreateSocialPassenger(db, verified);
      if (user.status === 'Suspended') {
        res
          .status(403)
          .type('html')
          .send(
            renderOAuthCallbackHtml({
              type: 'OAUTH_AUTH_ERROR',
              code: 'ACCOUNT_SUSPENDED',
              error: 'This passenger account is suspended. Contact Adama City Transport Agency.',
            })
          );
        return;
      }

      appendAudit(
        db,
        { id: user.id, name: user.fullName, role: 'passenger' },
        isNewAccount ? 'PASSENGER_SOCIAL_REGISTER' : 'PASSENGER_SOCIAL_LOGIN',
        'User',
        user.id,
        `Passenger authenticated via ${provider === 'google' ? 'Google' : 'Apple'}.`
      );
      saveDb(db);

      const exchangeCode = createExchangeCode(user.id, provider, isNewAccount);
      // Fallback cookie in case a strict COOP header severs window.opener
      res.cookie(SOCIAL_FALLBACK_COOKIE_NAME, exchangeCode, {
        ...OAUTH_EXCHANGE_COOKIE_BASE,
        maxAge: 60 * 1000,
      });
      res
        .type('html')
        .send(renderOAuthCallbackHtml({ type: 'OAUTH_AUTH_SUCCESS', exchangeCode, provider }));
    } catch (err) {
      console.error(`[SocialAuth:${provider}] callback error:`, err instanceof Error ? err.message : err);
      // Avoid 502/503/504 on callback routes (intercepted by upstream proxy warmup page)
      res
        .status(500)
        .type('html')
        .send(
          renderOAuthCallbackHtml({
            type: 'OAUTH_AUTH_ERROR',
            code: 'VERIFICATION_FAILED',
            error: 'Could not verify your account. Please try again.',
          })
        );
    }
  }

  // 2a. Google OAuth callback (GET, both with and without trailing slash)
  app.get(['/auth/callback/google', '/auth/callback/google/'], async (req, res) => {
    await handleSocialCallback('google', req, res, {
      code: typeof req.query['code'] === 'string' ? req.query['code'] : undefined,
      state: typeof req.query['state'] === 'string' ? req.query['state'] : undefined,
      error: typeof req.query['error'] === 'string' ? req.query['error'] : undefined,
    });
  });

  // 2b. Apple OAuth callback (form_post POST + GET fallback, both with and without trailing slash)
  app.post(['/auth/callback/apple', '/auth/callback/apple/'], async (req, res) => {
    await handleSocialCallback('apple', req, res, {
      code: typeof req.body?.code === 'string' ? req.body.code : undefined,
      state: typeof req.body?.state === 'string' ? req.body.state : undefined,
      error: typeof req.body?.error === 'string' ? req.body.error : undefined,
      appleUserJson: typeof req.body?.user === 'string' ? req.body.user : undefined,
    });
  });
  app.get(['/auth/callback/apple', '/auth/callback/apple/'], async (req, res) => {
    await handleSocialCallback('apple', req, res, {
      code: typeof req.query['code'] === 'string' ? req.query['code'] : undefined,
      state: typeof req.query['state'] === 'string' ? req.query['state'] : undefined,
      error: typeof req.query['error'] === 'string' ? req.query['error'] : undefined,
    });
  });

  // 3. Exchange single-use server code for signed in-memory session token (no tokens in postMessage)
  app.post('/api/auth/social/exchange', rateLimit(30, 60_000), (req, res) => {
    const bodyCode = typeof req.body?.exchangeCode === 'string' ? req.body.exchangeCode : undefined;
    const cookies = parseCookies(req.headers.cookie);
    const cookieCode = cookies[SOCIAL_FALLBACK_COOKIE_NAME];

    if (!bodyCode && cookieCode && !isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin.' });
      return;
    }

    const codeToUse = bodyCode || cookieCode;
    res.clearCookie(SOCIAL_FALLBACK_COOKIE_NAME, OAUTH_EXCHANGE_COOKIE_BASE);
    const entry = consumeExchangeCode(codeToUse);
    if (!entry) {
      res.status(400).json({ error: 'Sign-in session expired. Please try again.' });
      return;
    }

    const db = getDb();
    const user = db.users.find((u) => u.id === entry.userId && u.role === 'passenger');
    if (!user || user.status !== 'Active') {
      res.status(403).json({ error: 'Unable to start passenger session.' });
      return;
    }

    const token = signToken(user);
    res.json({ token, user: sanitizeUser(user), isNewAccount: entry.isNewAccount });
  });

  // Server-side sign-out: revoke current token until automatic expiry and clear any fallback cookie
  app.post('/api/auth/logout', (req: AuthedRequest, res) => {
    if (req.sessionPayload?.jti) {
      revokeTokenJti(req.sessionPayload.jti, req.sessionPayload.exp);
    }
    res.clearCookie(SOCIAL_FALLBACK_COOKIE_NAME, OAUTH_EXCHANGE_COOKIE_BASE);
    if (req.currentUser) {
      const db = getDb();
      appendAudit(db, { id: req.currentUser.id, name: req.currentUser.fullName, role: req.currentUser.role }, 'USER_LOGOUT', 'User', req.currentUser.id, 'Signed out and revoked session token.');
      saveDb(db);
    }
    res.json({ ok: true });
  });

  // Passenger self-service account deletion (never permitted for staff accounts)
  app.delete('/api/auth/account', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (actor.role !== 'passenger') {
      res.status(403).json({
        error: 'Staff accounts cannot be self-deleted. Contact the Station Administrator.',
      });
      return;
    }
    const db = getDb();
    const idx = db.users.findIndex((u) => u.id === actor.id && u.role === 'passenger');
    if (idx < 0) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    db.users.splice(idx, 1);
    db.notifications = db.notifications.filter((n) => n.userId !== actor.id);
    if (req.sessionPayload?.jti) {
      revokeTokenJti(req.sessionPayload.jti, req.sessionPayload.exp);
    }
    appendAudit(
      db,
      { id: actor.id, name: 'Deleted Passenger', role: 'passenger' },
      'PASSENGER_ACCOUNT_DELETED',
      'User',
      actor.id,
      'Passenger permanently deleted their own account.'
    );
    saveDb(db);
    res.clearCookie(SOCIAL_FALLBACK_COOKIE_NAME, OAUTH_EXCHANGE_COOKIE_BASE);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: sanitizeUser(req.currentUser!) });
  });

  app.patch('/api/auth/preferences', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.currentUser!.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    // Language choice is strictly per visitor/browser and is never saved on the server.
    const { notificationPrefs } = req.body || {};
    if (notificationPrefs && typeof notificationPrefs === 'object') {
      user.notificationPrefs = {
        departureReminders: Boolean(notificationPrefs.departureReminders),
        gateChanges: Boolean(notificationPrefs.gateChanges),
        boardingAlerts: Boolean(notificationPrefs.boardingAlerts),
        announcements: Boolean(notificationPrefs.announcements),
      };
    }
    saveDb(db);
    res.json({ user: sanitizeUser(user) });
  });

  // -------------------- PUBLIC STATION & PASSENGER DATA --------------------
  app.get('/api/public/station', (_req, res) => {
    const db = getDb();
    runEscalationCheck(db);
    reconcileScheduledNews(db);
    res.json(buildPublicStationPayload(db));
  });

  // -------------------- PUBLIC AI STATION ASSISTANT (NO STORAGE, RATE-LIMITED) --------------------
  app.post('/api/assistant/chat', async (req: Request, res: Response) => {
    const forwarded = req.headers['x-forwarded-for'];
    const clientIp = (
      typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : req.socket.remoteAddress || 'unknown'
    );
    const limit = checkAssistantRateLimit(clientIp);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({
        error: 'Too many questions right now. Please wait a moment and try again.',
      });
      return;
    }

    const cleanedMessage = cleanUserMessage(req.body?.message);
    if (!cleanedMessage) {
      res.status(400).json({
        error: 'Please enter a question about Adama Smart Station.',
      });
      return;
    }

    const rawLang = req.body?.language;
    const uiLanguage: AssistantLanguage =
      rawLang === 'om' || rawLang === 'am' || rawLang === 'ti' || rawLang === 'wal' ? rawLang : 'en';
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const history: AssistantTurn[] = rawHistory
      .slice(-8)
      .filter((t: unknown): t is AssistantTurn => {
        if (!t || typeof t !== 'object') return false;
        const candidate = t as { role?: unknown; text?: unknown };
        return (
          (candidate.role === 'user' || candidate.role === 'assistant') &&
          typeof candidate.text === 'string'
        );
      })
      .map((t: AssistantTurn) => ({ role: t.role, text: t.text.slice(0, 600) }));

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'The station assistant is temporarily unavailable. Please check Live Departures or contact the station desk.',
      });
      return;
    }

    try {
      const db = getDb();
      reconcileScheduledNews(db);
      const bundle = buildPublicStationPayload(db);
      const result = await runStationAssistant({
        ai,
        message: cleanedMessage,
        uiLanguage,
        history,
        bundle,
      });
      res.json({
        reply: result.reply,
        language: result.language,
        stored: false,
      });
    } catch (err) {
      console.error('[StationAssistant] upstream error:', err instanceof Error ? err.message : err);
      res.status(503).json({
        error: 'The station assistant could not respond right now. Please try again shortly or contact the station desk.',
      });
    }
  });

  // -------------------- SERVER-SIDE GOOGLE CLOUD TRANSLATION PROXY (CACHED) --------------------
  app.post('/api/translate', async (req: Request, res: Response) => {
    const forwarded = req.headers['x-forwarded-for'];
    const clientIp =
      typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : req.socket.remoteAddress || 'unknown';
    const limit = checkTranslateRateLimit(clientIp);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({
        error: 'Too many translation requests. Showing English text for now.',
        fallback: true,
        unavailable: true,
      });
      return;
    }

    const targetLang = typeof req.body?.targetLang === 'string' ? req.body.targetLang : '';
    const texts = Array.isArray(req.body?.texts) ? req.body.texts : [];
    const result = await translateBatchServerSide({ targetLang, texts });
    res.json(result);
  });

  // -------------------- NEWS, ANNOUNCEMENTS & TRANSPORT INFORMATION --------------------
  app.get('/api/news', (req, res) => {
    const db = getDb();
    reconcileScheduledNews(db);
    const nowMs = Date.now();
    const activePosts = sortPublicNews(db.newsPosts.filter((p) => isNewsPostActivePublic(p, nowMs)));

    const categoryCounts: Record<string, number> = {};
    for (const cat of NEWS_CATEGORIES) {
      categoryCounts[cat] = 0;
    }
    for (const p of activePosts) {
      categoryCounts[p.category] = (categoryCounts[p.category] || 0) + 1;
    }

    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const featuredOnly = req.query.featured === '1' || req.query.featured === 'true';

    let filtered = activePosts;
    if (category && category !== 'All') {
      filtered = filtered.filter((p) => p.category === category);
    }
    if (featuredOnly) {
      filtered = filtered.filter((p) => p.isFeatured);
    }
    if (q) {
      filtered = filtered.filter((p) => {
        const hay = [
          p.title,
          p.summary,
          p.content,
          p.category,
          p.authorName,
          p.fareDetails?.routeName,
          p.fareDetails?.authorityRef,
          p.translations?.om?.title,
          p.translations?.om?.summary,
          p.translations?.om?.content,
          p.translations?.am?.title,
          p.translations?.am?.summary,
          p.translations?.am?.content,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      });
    }

    res.json({
      posts: filtered,
      featured: activePosts.filter((p) => p.isFeatured).slice(0, 4),
      pinned: activePosts.filter((p) => p.isPinned),
      fareHistory: db.fareHistory,
      categoryCounts,
      totalPublished: activePosts.length,
    });
  });

  app.get('/api/news/media/:id', (req, res) => {
    const mediaId = String(req.params.id || '');
    if (!/^med-[a-zA-Z0-9-]+$/.test(mediaId)) {
      res.status(400).json({ error: 'Invalid media identifier.' });
      return;
    }
    const db = getDb();
    const record = db.newsMedia[mediaId];
    if (!record) {
      res.status(404).json({ error: 'Media attachment not found.' });
      return;
    }
    const baseDir = path.resolve(NEWS_MEDIA_DIR);
    const resolved = path.resolve(baseDir, record.storageName);
    if (!resolved.startsWith(baseDir + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Media file unavailable.' });
      return;
    }
    const safeName = sanitizeMediaFilename(record.fileName);
    const forceDownload = req.query.download === '1' || req.query.download === 'true';
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', record.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader(
      'Content-Disposition',
      `${forceDownload ? 'attachment' : 'inline'}; filename="${safeName}"`
    );
    res.sendFile(resolved);
  });

  app.get('/api/news/:idOrSlug', (req, res) => {
    const db = getDb();
    reconcileScheduledNews(db);
    const nowMs = Date.now();
    const activePosts = sortPublicNews(db.newsPosts.filter((p) => isNewsPostActivePublic(p, nowMs)));
    const key = String(req.params.idOrSlug || '').trim();
    const post = activePosts.find((p) => p.id === key || p.slug === key);
    if (!post) {
      res.status(404).json({ error: 'News article not found or no longer active.' });
      return;
    }
    const sameCategory = activePosts.filter((p) => p.id !== post.id && p.category === post.category);
    const otherRecent = activePosts.filter((p) => p.id !== post.id && p.category !== post.category);
    const related = [...sameCategory, ...otherRecent].slice(0, 4);
    const routeFareHistory = post.fareDetails
      ? db.fareHistory.filter((h) => h.routeId === post.fareDetails!.routeId)
      : [];
    res.json({ post, related, routeFareHistory });
  });

  app.get('/api/admin/news', requireRoles('station_admin', 'super_admin'), (_req: AuthedRequest, res) => {
    const db = getDb();
    reconcileScheduledNews(db);
    const nowMs = Date.now();
    const sorted = [...db.newsPosts].sort(
      (a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime()
    );
    const stats = {
      total: sorted.length,
      published: sorted.filter((p) => isNewsPostActivePublic(p, nowMs)).length,
      scheduled: sorted.filter((p) => p.status === 'Scheduled').length,
      drafts: sorted.filter((p) => p.status === 'Draft').length,
      archived: sorted.filter((p) => p.status === 'Archived').length,
      expired: sorted.filter(
        (p) => p.status === 'Published' && p.expiresAt && new Date(p.expiresAt).getTime() <= nowMs
      ).length,
      pinned: sorted.filter((p) => p.isPinned && p.status !== 'Archived').length,
      fareUpdates: sorted.filter((p) => p.category === 'Transport Fare Updates').length,
    };
    res.json({
      posts: sorted,
      fareHistory: db.fareHistory,
      routes: db.routes,
      tariffs: db.tariffs,
      stats,
    });
  });

  app.post(
    '/api/admin/news/upload',
    requireRoles('station_admin', 'super_admin'),
    rateLimit(40, 60_000),
    (req: AuthedRequest, res) => {
      const { fileName, dataUrl, kind, caption } = req.body || {};
      if (typeof fileName !== 'string' || typeof dataUrl !== 'string' || (kind !== 'image' && kind !== 'pdf')) {
        res.status(400).json({ error: 'Provide a valid file name, kind (image or pdf), and base64 payload.' });
        return;
      }

      let mimeType = '';
      let base64Body = '';
      let ext = '';
      if (kind === 'image') {
        const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
        if (!match) {
          res.status(400).json({ error: 'Images must be PNG, JPEG, or WebP files.' });
          return;
        }
        mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
        base64Body = match[2];
        ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
      } else {
        const match = /^data:(application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
        if (!match) {
          res.status(400).json({ error: 'Documents must be valid PDF files.' });
          return;
        }
        mimeType = 'application/pdf';
        base64Body = match[2];
        ext = 'pdf';
      }

      const buf = Buffer.from(base64Body, 'base64');
      const maxBytes = kind === 'image' ? 3 * 1024 * 1024 : 6 * 1024 * 1024;
      if (buf.length === 0 || buf.length > maxBytes) {
        res.status(400).json({
          error: kind === 'image' ? 'Image size must be under 3 MB.' : 'PDF document size must be under 6 MB.',
        });
        return;
      }

      // Magic-byte signature check
      if (kind === 'pdf') {
        if (buf.subarray(0, 5).toString('ascii') !== '%PDF-') {
          res.status(400).json({ error: 'Invalid PDF file signature.' });
          return;
        }
      } else if (mimeType === 'image/png') {
        if (!(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)) {
          res.status(400).json({ error: 'Invalid PNG image signature.' });
          return;
        }
      } else if (mimeType === 'image/jpeg') {
        if (!(buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)) {
          res.status(400).json({ error: 'Invalid JPEG image signature.' });
          return;
        }
      } else if (mimeType === 'image/webp') {
        if (buf.subarray(0, 4).toString('ascii') !== 'RIFF' || buf.subarray(8, 12).toString('ascii') !== 'WEBP') {
          res.status(400).json({ error: 'Invalid WebP image signature.' });
          return;
        }
      }

      const baseDir = path.resolve(NEWS_MEDIA_DIR);
      if (!fs.existsSync(baseDir)) {
        fs.mkdirSync(baseDir, { recursive: true });
      }
      const mediaId = `med-${crypto.randomUUID().slice(0, 12)}`;
      const storageName = `${mediaId}.${ext}`;
      const targetPath = path.resolve(baseDir, storageName);
      if (!targetPath.startsWith(baseDir + path.sep)) {
        res.status(400).json({ error: 'Invalid storage path.' });
        return;
      }

      fs.writeFileSync(targetPath, buf);
      const item: NewsMediaItem = {
        id: mediaId,
        kind,
        fileName: sanitizeMediaFilename(fileName),
        mimeType,
        sizeBytes: buf.length,
        caption: typeof caption === 'string' && caption.trim() ? caption.trim().slice(0, 140) : undefined,
        uploadedAt: new Date().toISOString(),
      };
      const db = getDb();
      db.newsMedia[mediaId] = { ...item, storageName };
      saveDb(db);
      res.status(201).json({ media: item });
    }
  );

  app.post('/api/admin/news', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const actor = req.currentUser!;
    const {
      title,
      summary,
      content,
      category,
      status,
      priority,
      isFeatured,
      isPinned,
      featuredImage,
      galleryImages,
      documents,
      publishedAt,
      scheduledFor,
      expiresAt,
      authorDepartment,
      translations,
      fareDetails,
      notifyUsersOnPublish,
      targetAudience,
    } = req.body || {};

    if (typeof title !== 'string' || title.trim().length < 4 || typeof content !== 'string' || content.trim().length < 12) {
      res.status(400).json({ error: 'News title (min 4 chars) and detailed description (min 12 chars) are required.' });
      return;
    }
    if (!NEWS_CATEGORIES.includes(category as NewsCategory)) {
      res.status(400).json({ error: 'Select a valid station news category.' });
      return;
    }
    const cleanStatus: NewsStatus = ['Draft', 'Scheduled', 'Published', 'Archived'].includes(status)
      ? status
      : 'Draft';
    const cleanPriority: NewsPriority = ['Normal', 'Important', 'Urgent'].includes(priority) ? priority : 'Normal';

    if (cleanStatus === 'Scheduled') {
      if (!scheduledFor || Number.isNaN(new Date(scheduledFor).getTime())) {
        res.status(400).json({ error: 'Provide a valid future date and time when scheduling a post.' });
        return;
      }
      if (new Date(scheduledFor).getTime() <= Date.now()) {
        res.status(400).json({ error: 'Scheduled publication time must be in the future, or choose Publish Now.' });
        return;
      }
    }

    let validatedFareDetails: NewsFareDetails | undefined;
    if (category === 'Transport Fare Updates') {
      // Strictly enforce authorized officials for official transport fare updates
      if (actor.role !== 'station_admin' && actor.role !== 'super_admin') {
        res.status(403).json({ error: 'Only authorized Transport & Station Officials may publish official transportation fares.' });
        return;
      }
      const routeId = typeof fareDetails?.routeId === 'string' ? fareDetails.routeId : '';
      const route = db.routes.find((r) => r.id === routeId);
      const officialFareEtb = Number(fareDetails?.officialFareEtb);
      const effectiveDate = typeof fareDetails?.effectiveDate === 'string' ? fareDetails.effectiveDate.trim() : '';
      const authorityRef = typeof fareDetails?.authorityRef === 'string' ? fareDetails.authorityRef.trim() : '';
      const vehicleType = typeof fareDetails?.vehicleType === 'string' && fareDetails.vehicleType.trim()
        ? fareDetails.vehicleType.trim()
        : 'Coach Bus';
      const vehicleLevel = normalizeVehicleLevel(fareDetails?.vehicleLevel, vehicleType);

      if (!route || !Number.isFinite(officialFareEtb) || officialFareEtb <= 0 || !effectiveDate || authorityRef.length < 3) {
        res.status(400).json({
          error: 'Official fare updates require a valid route, positive fare (ETB), effective date, and official approval reference.',
        });
        return;
      }
      const existingTariff = findMatchingTariff(db.tariffs, route.id, vehicleType, vehicleLevel);
      validatedFareDetails = {
        routeId: route.id,
        routeName: route.name,
        vehicleType,
        vehicleLevel,
        officialFareEtb: Math.round(officialFareEtb * 100) / 100,
        previousFareEtb: existingTariff ? existingTariff.officialFareEtb : undefined,
        effectiveDate,
        authorityRef,
        approvedByName: actor.fullName,
        approvedByRole: actor.role,
        approvalNotes:
          typeof fareDetails?.approvalNotes === 'string' && fareDetails.approvalNotes.trim()
            ? fareDetails.approvalNotes.trim()
            : undefined,
      };
    }

    const validateMediaRef = (item: unknown): NewsMediaItem | null => {
      if (!item || typeof item !== 'object') return null;
      const id = (item as { id?: string }).id;
      if (typeof id !== 'string' || !db.newsMedia[id]) return null;
      const stored = db.newsMedia[id];
      return {
        id: stored.id,
        kind: stored.kind,
        fileName: stored.fileName,
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        caption: typeof (item as { caption?: string }).caption === 'string' ? (item as { caption?: string }).caption : stored.caption,
        uploadedAt: stored.uploadedAt,
      };
    };

    const cleanFeaturedImg = validateMediaRef(featuredImage);
    const cleanGallery = (Array.isArray(galleryImages) ? galleryImages : [])
      .map(validateMediaRef)
      .filter((m): m is NewsMediaItem => Boolean(m && m.kind === 'image'))
      .slice(0, 8);
    const cleanDocs = (Array.isArray(documents) ? documents : [])
      .map(validateMediaRef)
      .filter((m): m is NewsMediaItem => Boolean(m && m.kind === 'pdf'))
      .slice(0, 6);

    const nowIso = new Date().toISOString();
    const id = `news-${crypto.randomUUID().slice(0, 8)}`;
    const slug = slugifyTitle(title.trim(), id);

    const cleanSummary =
      typeof summary === 'string' && summary.trim().length >= 4
        ? summary.trim()
        : content.trim().slice(0, 180) + (content.trim().length > 180 ? '...' : '');

    const cleanTranslations: NewsPost['translations'] = {};
    if (translations?.om && (translations.om.title?.trim() || translations.om.content?.trim())) {
      cleanTranslations.om = {
        title: String(translations.om.title || '').trim(),
        summary: String(translations.om.summary || '').trim(),
        content: String(translations.om.content || '').trim(),
      };
    }
    if (translations?.am && (translations.am.title?.trim() || translations.am.content?.trim())) {
      cleanTranslations.am = {
        title: String(translations.am.title || '').trim(),
        summary: String(translations.am.summary || '').trim(),
        content: String(translations.am.content || '').trim(),
      };
    }

    const validAudience = (Array.isArray(targetAudience) ? targetAudience : ['all']).filter((a): a is NewsAudienceTarget =>
      ['all', 'passenger', 'driver', 'company_admin'].includes(a)
    );

    const post: NewsPost = {
      id,
      slug,
      title: title.trim(),
      summary: cleanSummary,
      content: content.trim(),
      category: category as NewsCategory,
      status: cleanStatus,
      priority: cleanPriority,
      isFeatured: Boolean(isFeatured),
      isPinned: Boolean(isPinned),
      featuredImage: cleanFeaturedImg,
      galleryImages: cleanGallery,
      documents: cleanDocs,
      publishedAt:
        cleanStatus === 'Scheduled' && scheduledFor
          ? new Date(scheduledFor).toISOString()
          : publishedAt && !Number.isNaN(new Date(publishedAt).getTime())
          ? new Date(publishedAt).toISOString()
          : nowIso,
      scheduledFor: cleanStatus === 'Scheduled' && scheduledFor ? new Date(scheduledFor).toISOString() : undefined,
      expiresAt: expiresAt && !Number.isNaN(new Date(expiresAt).getTime()) ? new Date(expiresAt).toISOString() : undefined,
      authorId: actor.id,
      authorName: actor.fullName,
      authorRole: actor.role,
      authorDepartment:
        typeof authorDepartment === 'string' && authorDepartment.trim()
          ? authorDepartment.trim()
          : db.settings.managingAgencyName || 'Adama City Transport Agency',
      translations: cleanTranslations,
      fareDetails: validatedFareDetails,
      notifyUsersOnPublish: Boolean(notifyUsersOnPublish),
      targetAudience: validAudience.length > 0 ? validAudience : ['all'],
      createdAt: nowIso,
      updatedAt: nowIso,
      archivedAt: cleanStatus === 'Archived' ? nowIso : undefined,
    };

    db.newsPosts.unshift(post);
    if (post.status === 'Published') {
      applyFareUpdateFromNewsPost(db, post);
      dispatchNewsNotifications(db, post);
    }

    appendAudit(
      db,
      { id: actor.id, name: actor.fullName, role: actor.role },
      post.status === 'Published' ? 'NEWS_PUBLISHED' : 'NEWS_CREATED',
      'NewsPost',
      post.id,
      `${post.status} [${post.category}]: ${post.title}`
    );
    saveDb(db);
    res.status(201).json({ post });
  });

  app.patch('/api/admin/news/:id', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const actor = req.currentUser!;
    const post = db.newsPosts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'News post not found.' });
      return;
    }

    const body = req.body || {};
    if (typeof body.title === 'string' && body.title.trim().length >= 4) {
      post.title = body.title.trim();
    }
    if (typeof body.summary === 'string' && body.summary.trim()) {
      post.summary = body.summary.trim();
    }
    if (typeof body.content === 'string' && body.content.trim().length >= 12) {
      post.content = body.content.trim();
    }
    if (NEWS_CATEGORIES.includes(body.category as NewsCategory)) {
      post.category = body.category as NewsCategory;
    }
    if (['Normal', 'Important', 'Urgent'].includes(body.priority)) {
      post.priority = body.priority as NewsPriority;
    }
    if (typeof body.isFeatured === 'boolean') post.isFeatured = body.isFeatured;
    if (typeof body.isPinned === 'boolean') post.isPinned = body.isPinned;
    if (typeof body.notifyUsersOnPublish === 'boolean') post.notifyUsersOnPublish = body.notifyUsersOnPublish;
    if (typeof body.authorDepartment === 'string' && body.authorDepartment.trim()) {
      post.authorDepartment = body.authorDepartment.trim();
    }

    if (body.expiresAt === null || body.expiresAt === '') {
      post.expiresAt = undefined;
    } else if (typeof body.expiresAt === 'string' && !Number.isNaN(new Date(body.expiresAt).getTime())) {
      post.expiresAt = new Date(body.expiresAt).toISOString();
    }

    if (body.translations && typeof body.translations === 'object') {
      const nextTrans: NewsPost['translations'] = {};
      if (body.translations.om && (body.translations.om.title?.trim() || body.translations.om.content?.trim())) {
        nextTrans.om = {
          title: String(body.translations.om.title || '').trim(),
          summary: String(body.translations.om.summary || '').trim(),
          content: String(body.translations.om.content || '').trim(),
        };
      }
      if (body.translations.am && (body.translations.am.title?.trim() || body.translations.am.content?.trim())) {
        nextTrans.am = {
          title: String(body.translations.am.title || '').trim(),
          summary: String(body.translations.am.summary || '').trim(),
          content: String(body.translations.am.content || '').trim(),
        };
      }
      post.translations = nextTrans;
    }

    const validateMediaRef = (item: unknown): NewsMediaItem | null => {
      if (!item || typeof item !== 'object') return null;
      const id = (item as { id?: string }).id;
      if (typeof id !== 'string' || !db.newsMedia[id]) return null;
      const stored = db.newsMedia[id];
      return {
        id: stored.id,
        kind: stored.kind,
        fileName: stored.fileName,
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        caption: typeof (item as { caption?: string }).caption === 'string' ? (item as { caption?: string }).caption : stored.caption,
        uploadedAt: stored.uploadedAt,
      };
    };

    if (body.featuredImage === null) {
      post.featuredImage = null;
    } else if (body.featuredImage !== undefined) {
      post.featuredImage = validateMediaRef(body.featuredImage);
    }
    if (Array.isArray(body.galleryImages)) {
      post.galleryImages = body.galleryImages
        .map(validateMediaRef)
        .filter((m: NewsMediaItem | null): m is NewsMediaItem => Boolean(m && m.kind === 'image'))
        .slice(0, 8);
    }
    if (Array.isArray(body.documents)) {
      post.documents = body.documents
        .map(validateMediaRef)
        .filter((m: NewsMediaItem | null): m is NewsMediaItem => Boolean(m && m.kind === 'pdf'))
        .slice(0, 6);
    }

    if (Array.isArray(body.targetAudience)) {
      const validAudience = body.targetAudience.filter((a: unknown): a is NewsAudienceTarget =>
        typeof a === 'string' && ['all', 'passenger', 'driver', 'company_admin'].includes(a)
      );
      if (validAudience.length > 0) post.targetAudience = validAudience;
    }

    if (post.category === 'Transport Fare Updates' && body.fareDetails) {
      if (actor.role !== 'station_admin' && actor.role !== 'super_admin') {
        res.status(403).json({ error: 'Only authorized officials may update transportation fare directives.' });
        return;
      }
      const route = db.routes.find((r) => r.id === body.fareDetails.routeId);
      const officialFareEtb = Number(body.fareDetails.officialFareEtb);
      const effectiveDate = String(body.fareDetails.effectiveDate || '').trim();
      const authorityRef = String(body.fareDetails.authorityRef || '').trim();
      const vehicleType = String(body.fareDetails.vehicleType || 'Coach Bus').trim();
      const vehicleLevel = normalizeVehicleLevel(body.fareDetails.vehicleLevel, vehicleType);
      if (!route || !Number.isFinite(officialFareEtb) || officialFareEtb <= 0 || !effectiveDate || authorityRef.length < 3) {
        res.status(400).json({ error: 'Provide a valid route, fare (ETB), effective date, and official approval reference.' });
        return;
      }
      const existingTariff = findMatchingTariff(db.tariffs, route.id, vehicleType, vehicleLevel);
      post.fareDetails = {
        routeId: route.id,
        routeName: route.name,
        vehicleType,
        vehicleLevel,
        officialFareEtb: Math.round(officialFareEtb * 100) / 100,
        previousFareEtb: existingTariff ? existingTariff.officialFareEtb : post.fareDetails?.previousFareEtb,
        effectiveDate,
        authorityRef,
        approvedByName: actor.fullName,
        approvedByRole: actor.role,
        approvalNotes:
          typeof body.fareDetails.approvalNotes === 'string' && body.fareDetails.approvalNotes.trim()
            ? body.fareDetails.approvalNotes.trim()
            : undefined,
      };
    } else if (post.category !== 'Transport Fare Updates') {
      post.fareDetails = undefined;
    }

    const nowIso = new Date().toISOString();
    if (['Draft', 'Scheduled', 'Published', 'Archived'].includes(body.status)) {
      const nextStatus = body.status as NewsStatus;
      if (nextStatus === 'Scheduled') {
        const schedStr = body.scheduledFor || post.scheduledFor;
        if (!schedStr || Number.isNaN(new Date(schedStr).getTime()) || new Date(schedStr).getTime() <= Date.now()) {
          res.status(400).json({ error: 'Scheduled publication requires a future date and time.' });
          return;
        }
        post.scheduledFor = new Date(schedStr).toISOString();
        post.publishedAt = post.scheduledFor;
      } else if (nextStatus === 'Published') {
        if (post.status !== 'Published') {
          post.publishedAt =
            typeof body.publishedAt === 'string' && !Number.isNaN(new Date(body.publishedAt).getTime())
              ? new Date(body.publishedAt).toISOString()
              : nowIso;
        }
        post.scheduledFor = undefined;
        post.archivedAt = undefined;
      } else if (nextStatus === 'Archived') {
        post.archivedAt = nowIso;
      }
      post.status = nextStatus;
    } else if (typeof body.publishedAt === 'string' && !Number.isNaN(new Date(body.publishedAt).getTime())) {
      post.publishedAt = new Date(body.publishedAt).toISOString();
    }

    post.updatedAt = nowIso;
    if (post.status === 'Published') {
      applyFareUpdateFromNewsPost(db, post);
      dispatchNewsNotifications(db, post);
    }

    appendAudit(
      db,
      { id: actor.id, name: actor.fullName, role: actor.role },
      'NEWS_UPDATED',
      'NewsPost',
      post.id,
      `Updated "${post.title}" (${post.status}).`
    );
    saveDb(db);
    res.json({ post });
  });

  app.delete('/api/admin/news/:id', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const actor = req.currentUser!;
    const idx = db.newsPosts.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'News post not found.' });
      return;
    }
    const [removed] = db.newsPosts.splice(idx, 1);

    // Garbage-collect orphaned media attachments safely
    const referenced = collectReferencedMediaIds(db);
    const baseDir = path.resolve(NEWS_MEDIA_DIR);
    for (const [mediaId, record] of Object.entries(db.newsMedia)) {
      if (!referenced.has(mediaId)) {
        const resolved = path.resolve(baseDir, record.storageName);
        if (resolved.startsWith(baseDir + path.sep) && fs.existsSync(resolved)) {
          try {
            fs.unlinkSync(resolved);
          } catch {
            // ignore unlink errors
          }
        }
        delete db.newsMedia[mediaId];
      }
    }

    appendAudit(
      db,
      { id: actor.id, name: actor.fullName, role: actor.role },
      'NEWS_DELETED',
      'NewsPost',
      removed.id,
      `Deleted post "${removed.title}".`
    );
    saveDb(db);
    res.json({ ok: true, deletedId: removed.id });
  });

  // Real-time SSE stream pushing verified station, minibus, gate, and occupancy updates immediately
  app.get('/api/public/stream', (req, res) => {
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
  });

  // -------------------- DIGITAL TICKETING & RESERVATIONS --------------------
  app.get('/api/tickets/mine', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = req.currentUser!;
    const tickets =
      user.role === 'station_admin' || user.role === 'super_admin'
        ? db.tickets
        : db.tickets.filter((t) => t.passengerUserId === user.id);
    res.json({ tickets });
  });

  app.post('/api/tickets', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    if (!db.settings.digitalTicketingEnabled) {
      res.status(400).json({ error: 'Digital ticketing is currently disabled by Adama City Transport Agency.' });
      return;
    }
    const { scheduleId, seatNumber, passengerName, passengerPhone } = req.body || {};
    const schedule = db.schedules.find((s) => s.id === scheduleId && s.published);
    if (!schedule) {
      res.status(404).json({ error: 'Schedule not found.' });
      return;
    }
    if (schedule.status === 'Cancelled' || schedule.status === 'Departed' || schedule.status === 'In Transit' || schedule.status === 'Arrived') {
      res.status(400).json({ error: `Cannot book ticket while bus status is ${schedule.status}.` });
      return;
    }
    const seat = Number(seatNumber);
    if (!Number.isInteger(seat) || seat < 1 || seat > schedule.totalSeats) {
      res.status(400).json({ error: `Seat must be between 1 and ${schedule.totalSeats}.` });
      return;
    }
    releaseExpiredSeatHolds(db);
    if (schedule.reservedSeats.includes(seat)) {
      res.status(409).json({ error: `Seat ${seat} is already reserved. Please select another seat.` });
      return;
    }
    if (getActiveHeldSeats(db, schedule.id).has(seat)) {
      res.status(409).json({ error: `Seat ${seat} is temporarily held by another passenger completing payment.` });
      return;
    }

    const ticketCode = `ADM-TKT-${Math.floor(10000 + Math.random() * 89999)}`;
    const ticketId = `tkt-${crypto.randomUUID().slice(0, 8)}`;
    const gate = db.gates.find((g) => g.id === schedule.gateId);
    const gateCode = gate?.gateNumber || 'G1';
    const existingSeq = db.queues.filter((q) => q.gateId === schedule.gateId).reduce((m, q) => Math.max(m, q.sequence), 0);
    const nextSeq = existingSeq + 1;
    const queueNumber = `Q-${gateCode}-${String(nextSeq).padStart(3, '0')}`;
    const pName = (typeof passengerName === 'string' && passengerName.trim()) || req.currentUser!.fullName;
    const pPhone = (typeof passengerPhone === 'string' && passengerPhone.trim()) || req.currentUser!.phone;
    const nowIso = new Date().toISOString();

    const ticket: Ticket = {
      id: ticketId,
      ticketCode,
      scheduleId: schedule.id,
      passengerUserId: req.currentUser!.id,
      passengerName: pName,
      passengerPhone: pPhone,
      seatNumber: seat,
      fareEtb: schedule.officialFareEtb,
      paymentStatus: 'Pay at station' as const,
      status: 'Confirmed' as const,
      qrPayload: `ADAMA-SMART-STATION|${ticketCode}|${schedule.id}|SEAT-${seat}`,
      queueNumber,
      createdAt: nowIso,
    };

    const queueEntry: QueueEntry = {
      id: `q-${crypto.randomUUID().slice(0, 8)}`,
      queueNumber,
      sequence: nextSeq,
      scheduleId: schedule.id,
      gateId: schedule.gateId,
      passengerUserId: req.currentUser!.id,
      passengerName: pName,
      passengerPhone: pPhone,
      ticketCode,
      status: 'Waiting',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    schedule.reservedSeats.push(seat);
    schedule.reservedSeats.sort((a, b) => a - b);
    schedule.lastStatusUpdatedAt = nowIso;
    db.tickets.unshift(ticket);
    db.queues.push(queueEntry);
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: req.currentUser!.id,
      title: `Ticket & Queue Confirmed (${ticketCode})`,
      message: `Seat ${seat} reserved · Queue ${queueNumber} at ${gateCode}. Payment: Pay at station (${schedule.officialFareEtb} ETB).`,
      category: 'Ticket',
      read: false,
      createdAt: nowIso,
    });
    appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'TICKET_BOOKED', 'Ticket', ticketCode, `Reserved seat ${seat}, Queue ${queueNumber}.`);
    saveDb(db);
    res.status(201).json({ ticket, queueEntry });
  });

  app.post('/api/tickets/:id/cancel', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const ticket = db.tickets.find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    const isAdmin = req.currentUser!.role === 'station_admin' || req.currentUser!.role === 'super_admin';
    if (!isAdmin && ticket.passengerUserId !== req.currentUser!.id) {
      res.status(403).json({ error: 'Not authorized to cancel this ticket.' });
      return;
    }
    if (ticket.status !== 'Confirmed' && ticket.status !== 'Pending') {
      res.status(400).json({ error: `Cannot cancel a ticket with status ${ticket.status}.` });
      return;
    }
    ticket.status = 'Cancelled';
    const schedule = db.schedules.find((s) => s.id === ticket.scheduleId);
    const seatsToFree = ticket.seatNumbers && ticket.seatNumbers.length > 0 ? ticket.seatNumbers : [ticket.seatNumber];
    if (schedule) {
      const freeSet = new Set(seatsToFree);
      schedule.reservedSeats = schedule.reservedSeats.filter((s) => !freeSet.has(s));
    }
    const linkedQ = db.queues.find((q) => q.ticketCode === ticket.ticketCode);
    if (linkedQ) {
      linkedQ.status = 'Skipped';
      linkedQ.updatedAt = new Date().toISOString();
    }
    const refundRequest = createRefundRequestForTicket(
      db,
      ticket,
      'Ticket cancelled before departure.',
      req.currentUser!.fullName
    );
    appendAudit(
      db,
      { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
      'TICKET_CANCELLED',
      'Ticket',
      ticket.ticketCode,
      `Released seat(s) ${seatsToFree.join(', ')}.${refundRequest ? ` Refund ${refundRequest.refundCode} requested.` : ''}`
    );
    saveDb(db);
    res.json({ ticket, refundRequest });
  });

  app.post('/api/tickets/verify', requireRoles('driver', 'station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const { ticketCode, scheduleId } = req.body || {};
    if (typeof ticketCode !== 'string' || !ticketCode.trim()) {
      res.status(400).json({ error: 'Ticket code is required.' });
      return;
    }
    const db = getDb();
    const rawTrimmed = ticketCode.trim();
    const rawInput = rawTrimmed.toUpperCase();
    // Support raw ticket code (ADM-TKT-90412) or full QR payload (ADAMA-SMART-STATION|ADM-TKT-90412|sch|SEATS-1,2|SIG-XXXX)
    const parts = rawInput.includes('|') ? rawInput.split('|').map((p) => p.trim()) : [];
    const parsedCode = parts.length > 1 ? parts[1] : rawInput;
    const providedTokPart = parts.find((p) => p.startsWith('TOK-'));
    const providedTok = providedTokPart ? providedTokPart.slice(4) : undefined;
    const providedSigPart = parts.find((p) => p.startsWith('SIG-'));
    const providedSig = providedSigPart ? providedSigPart.slice(4) : undefined;

    const ticket = db.tickets.find(
      (t) =>
        t.ticketCode.toUpperCase() === parsedCode ||
        t.ticketCode.toUpperCase() === rawInput ||
        t.qrPayload.toUpperCase() === rawInput
    );
    if (!ticket) {
      res.status(404).json({ error: 'Invalid or fake ticket: not found in station registry.' });
      return;
    }
    // Verify cryptographically random QR token when present in ticket
    if (ticket.qrToken && providedTok) {
      if (!verifyTicketSignatureHex(ticket.qrToken, providedTok)) {
        res.status(400).json({ error: 'Invalid or tampered QR ticket token. Boarding rejected.' });
        return;
      }
    } else if (ticket.qrToken && parts.length > 1) {
      res.status(400).json({ error: 'Missing QR verification token. Boarding rejected.' });
      return;
    }
    // Verify HMAC signature on signed tickets or when a signature is supplied in QR payload
    if (ticket.signature) {
      const seatList = ticket.seatNumbers && ticket.seatNumbers.length > 0 ? ticket.seatNumbers : [ticket.seatNumber];
      const expectedSig = signTicketData(ticket.ticketCode, ticket.scheduleId, seatList);
      const sigOk = providedSig
        ? verifyTicketSignatureHex(ticket.signature, providedSig) &&
          verifyTicketSignatureHex(expectedSig, providedSig)
        : rawInput === ticket.ticketCode.toUpperCase();
      if (!sigOk) {
        res.status(400).json({ error: 'Invalid or tampered QR ticket signature. Boarding rejected.' });
        return;
      }
    } else if (providedSig) {
      res.status(400).json({ error: 'Unrecognized signed QR payload. Boarding rejected.' });
      return;
    }

    if (scheduleId && ticket.scheduleId !== scheduleId) {
      res.status(400).json({ error: 'Ticket belongs to a different departure schedule.' });
      return;
    }
    if (ticket.status === 'Cancelled' || ticket.status === 'Expired') {
      res.status(400).json({ error: `Ticket is ${ticket.status} and cannot board.` });
      return;
    }
    if (ticket.status === 'Used') {
      res.status(409).json({ error: 'Ticket has already been scanned and used for boarding.' });
      return;
    }
    const nowIso = new Date().toISOString();
    ticket.status = 'Used';
    // Preserve verified online payment status; only mark desk payment if unpaid
    if (ticket.paymentStatus === 'Pay at station') {
      ticket.paymentStatus = 'Paid (Station Desk)';
    }
    ticket.boardedAt = nowIso;
    ticket.verifiedBy = req.currentUser!.fullName;
    const linkedQ = db.queues.find((q) => q.ticketCode === ticket.ticketCode);
    if (linkedQ) {
      linkedQ.status = 'Boarded';
      linkedQ.updatedAt = nowIso;
    }
    const sch = db.schedules.find((s) => s.id === ticket.scheduleId);
    if (sch) {
      sch.lastStatusUpdatedAt = nowIso;
    }
    const seatSummary =
      ticket.seatNumbers && ticket.seatNumbers.length > 0 ? ticket.seatNumbers.join(', ') : String(ticket.seatNumber);
    appendAudit(
      db,
      { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
      'TICKET_BOARDED',
      'Ticket',
      ticket.ticketCode,
      `Verified boarding for seat(s) ${seatSummary} (${ticket.paymentStatus}).`
    );
    saveDb(db);
    res.json({
      ticket,
      message: `Boarding verified for ${ticket.passengerName} (Seat ${seatSummary}) · ${ticket.paymentStatus}.`,
    });
  });

  // -------------------- PASSENGER ONLINE BOOKING, 10-MIN SEAT HOLDS & PAYMENTS --------------------
  app.get('/api/booking/availability', (req, res) => {
    const db = getDb();
    const nowMs = Date.now();
    if (releaseExpiredSeatHolds(db, nowMs)) {
      saveDb(db);
    }
    const destinationFilter =
      typeof req.query.destination === 'string' ? req.query.destination.trim().toLowerCase() : '';

    const bookableSchedules = db.schedules.filter(
      (s) =>
        s.published &&
        s.status !== 'Cancelled' &&
        s.status !== 'Departed' &&
        s.status !== 'In Transit' &&
        s.status !== 'Arrived'
    );

    const items = bookableSchedules
      .map((s) => {
        const route = db.routes.find((r) => r.id === s.routeId);
        const vehicle = db.vehicles.find((v) => v.id === s.vehicleId);
        const company = db.companies.find((c) => c.id === s.companyId);
        const gate = db.gates.find((g) => g.id === s.gateId);
        const freeSeats = getFreeSeatNumbers(db, s, nowMs);
        const heldSeatsCount = getActiveHeldSeats(db, s.id, nowMs).size;
        return {
          scheduleId: s.id,
          destination: route?.destination || 'Unknown',
          routeName: route?.name || 'Adama Intercity',
          distanceKm: route?.distanceKm || 0,
          estimatedDurationMin: route?.estimatedDurationMin || 0,
          vehiclePlate: vehicle?.registrationNumber || 'TBA',
          vehicleType: vehicle?.vehicleType || 'Minibus',
          vehicleLevel: vehicle?.vehicleLevel,
          companyName: company?.name || 'Adama Transport',
          gateNumber: gate?.gateNumber || 'G1',
          departureTime: s.departureTime,
          departureStatus: s.status,
          officialFareEtb: s.officialFareEtb,
          totalSeats: s.totalSeats,
          freeSeatsCount: freeSeats.length,
          heldSeatsCount,
          freeSeatNumbers: freeSeats,
          reservedSeats: s.reservedSeats,
        };
      })
      .filter((item) => !destinationFilter || item.destination.toLowerCase().includes(destinationFilter))
      .sort((a, b) => new Date(a.departureTime).getTime() - new Date(b.departureTime).getTime());

    const destMap = new Map<
      string,
      { destination: string; distanceKm: number; minFareEtb: number; availableCount: number; freeSeatsTotal: number }
    >();
    for (const item of items) {
      const existing = destMap.get(item.destination);
      if (!existing) {
        destMap.set(item.destination, {
          destination: item.destination,
          distanceKm: item.distanceKm,
          minFareEtb: item.officialFareEtb,
          availableCount: 1,
          freeSeatsTotal: item.freeSeatsCount,
        });
      } else {
        existing.minFareEtb = Math.min(existing.minFareEtb, item.officialFareEtb);
        existing.availableCount += 1;
        existing.freeSeatsTotal += item.freeSeatsCount;
      }
    }

    res.json({
      destinations: Array.from(destMap.values()).sort((a, b) => a.destination.localeCompare(b.destination)),
      minibuses: items,
      holdDurationMinutes: 30,
      providers: [
        { id: 'telebirr', name: 'Telebirr', mode: isProviderLiveConfigured('telebirr') ? 'live' : 'test' },
        { id: 'cbe_birr', name: 'CBE Birr', mode: isProviderLiveConfigured('cbe_birr') ? 'live' : 'test' },
        { id: 'chapa', name: 'Chapa', mode: isProviderLiveConfigured('chapa') ? 'live' : 'test' },
      ],
      paymentAccounts: db.settings.paymentAccounts,
      digitalTicketingEnabled: db.settings.digitalTicketingEnabled,
    });
  });

  app.post('/api/booking/holds', rateLimit(30, 60_000), (req: AuthedRequest, res) => {
    const db = getDb();
    const nowMs = Date.now();
    releaseExpiredSeatHolds(db, nowMs);

    if (!db.settings.digitalTicketingEnabled) {
      res.status(400).json({ error: 'Digital ticketing is currently disabled by Adama City Transport Agency.' });
      return;
    }

    const { scheduleId, seatNumbers, seatCount, passengerName, passengerPhone } = req.body || {};
    const schedule = db.schedules.find((s) => s.id === scheduleId && s.published);
    if (!schedule) {
      res.status(404).json({ error: 'Selected minibus schedule was not found.' });
      return;
    }
    if (
      schedule.status === 'Cancelled' ||
      schedule.status === 'Departed' ||
      schedule.status === 'In Transit' ||
      schedule.status === 'Arrived'
    ) {
      res.status(400).json({ error: `Cannot hold seats while departure status is ${schedule.status}.` });
      return;
    }

    const pName = typeof passengerName === 'string' ? passengerName.trim() : '';
    const pPhone = normalizePhone(passengerPhone);
    if (pName.length < 2 || pName.length > 100) {
      res.status(400).json({ error: 'Please enter a valid passenger full name.' });
      return;
    }
    if (!isValidPassengerPhone(pPhone)) {
      res.status(400).json({ error: 'Please enter a valid Ethiopian phone number (e.g. 09XXXXXXXX).' });
      return;
    }

    const freeSeats = getFreeSeatNumbers(db, schedule, nowMs);
    let selectedSeats: number[] = [];

    if (Array.isArray(seatNumbers) && seatNumbers.length > 0) {
      const unique = Array.from(new Set(seatNumbers.map((n) => Number(n))));
      if (unique.some((n) => !Number.isInteger(n) || n < 1 || n > schedule.totalSeats)) {
        res.status(400).json({ error: `Selected seats must be between 1 and ${schedule.totalSeats}.` });
        return;
      }
      if (unique.length > 8) {
        res.status(400).json({ error: 'You can hold up to 8 seats per booking.' });
        return;
      }
      const freeSet = new Set(freeSeats);
      const unavailable = unique.filter((n) => !freeSet.has(n));
      if (unavailable.length > 0) {
        res.status(409).json({
          error: `Seat(s) ${unavailable.join(', ')} are already taken or temporarily held by another passenger.`,
          freeSeatNumbers: freeSeats,
        });
        return;
      }
      selectedSeats = unique.sort((a, b) => a - b);
    } else {
      const qty = Number(seatCount);
      if (!Number.isInteger(qty) || qty < 1 || qty > 8) {
        res.status(400).json({ error: 'Please choose between 1 and 8 seats.' });
        return;
      }
      if (qty > freeSeats.length) {
        res.status(409).json({
          error: `Only ${freeSeats.length} seat(s) free on this minibus.`,
          freeSeatNumbers: freeSeats,
        });
        return;
      }
      selectedSeats = freeSeats.slice(0, qty);
    }

    // Server strictly calculates total price from official schedule fare
    const unitFareEtb = schedule.officialFareEtb;
    const totalAmountEtb = unitFareEtb * selectedSeats.length;
    const nowIso = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + SEAT_HOLD_TTL_MS).toISOString();

    const bookingCode = `ADM-BK-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const hold: SeatHold = {
      id: `hold-${crypto.randomUUID().slice(0, 10)}`,
      bookingCode,
      scheduleId: schedule.id,
      seatNumbers: selectedSeats,
      seatCount: selectedSeats.length,
      passengerUserId: req.currentUser?.id,
      passengerName: pName,
      passengerPhone: pPhone,
      unitFareEtb,
      totalAmountEtb,
      status: 'ACTIVE',
      expiresAt,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.seatHolds.unshift(hold);
    saveDb(db);

    const route = db.routes.find((r) => r.id === schedule.routeId);
    const vehicle = db.vehicles.find((v) => v.id === schedule.vehicleId);
    res.status(201).json({
      hold,
      summary: {
        destination: route?.destination || 'Unknown',
        vehiclePlate: vehicle?.registrationNumber || 'TBA',
        departureTime: schedule.departureTime,
        unitFareEtb,
        seatCount: selectedSeats.length,
        totalAmountEtb,
        currency: 'ETB',
        expiresAt,
        bookingCode,
      },
      paymentAccounts: db.settings.paymentAccounts,
    });
  });

  app.get('/api/booking/holds/:id', (req, res) => {
    const db = getDb();
    const changed = releaseExpiredSeatHolds(db);
    if (changed) saveDb(db);
    const hold = db.seatHolds.find((h) => h.id === req.params.id);
    if (!hold) {
      res.status(404).json({ error: 'Seat hold not found.' });
      return;
    }
    res.json({ hold });
  });

  app.post('/api/booking/holds/:id/release', (req, res) => {
    const db = getDb();
    const hold = db.seatHolds.find((h) => h.id === req.params.id);
    if (!hold) {
      res.status(404).json({ error: 'Seat hold not found.' });
      return;
    }
    if (hold.status === 'ACTIVE') {
      hold.status = 'RELEASED';
      hold.updatedAt = new Date().toISOString();
      saveDb(db);
    }
    res.json({ hold });
  });

  app.post('/api/booking/payments/initiate', rateLimit(30, 60_000), (req, res) => {
    const db = getDb();
    const nowMs = Date.now();
    releaseExpiredSeatHolds(db, nowMs);

    const { holdId, provider, idempotencyKey } = req.body || {};
    if (typeof holdId !== 'string' || !holdId.trim()) {
      res.status(400).json({ error: 'Seat hold ID is required.' });
      return;
    }
    if (!VALID_PAYMENT_PROVIDERS.includes(provider)) {
      res.status(400).json({ error: 'Please choose Telebirr, CBE Birr, or Chapa.' });
      return;
    }

    const hold = db.seatHolds.find((h) => h.id === holdId);
    if (!hold) {
      res.status(404).json({ error: 'Seat hold not found. Please start a new booking.' });
      return;
    }
    if (hold.status === 'EXPIRED') {
      saveDb(db);
      res.status(410).json({ error: 'Your 10-minute seat hold expired and the seats were released. Please select seats again.' });
      return;
    }
    if (hold.status === 'RELEASED') {
      res.status(400).json({ error: 'This seat hold was cancelled. Please select seats again.' });
      return;
    }
    if (hold.status === 'CONVERTED' && hold.convertedTicketId) {
      const existingTicket = db.tickets.find((t) => t.id === hold.convertedTicketId);
      const existingPayment = db.ticketPayments.find((p) => p.holdId === hold.id && p.status === 'CONFIRMED');
      if (existingTicket && existingPayment) {
        res.json({ payment: existingPayment, ticket: existingTicket, duplicatePrevented: true });
        return;
      }
    }

    const cleanIdemKey =
      typeof idempotencyKey === 'string' && idempotencyKey.trim().length >= 8
        ? idempotencyKey.trim().slice(0, 80)
        : `idem-${hold.id}-${provider}`;

    const existingByIdem = db.ticketPayments.find((p) => p.idempotencyKey === cleanIdemKey);
    if (existingByIdem) {
      const existingTicket = existingByIdem.ticketId
        ? db.tickets.find((t) => t.id === existingByIdem.ticketId)
        : undefined;
      res.json({ payment: existingByIdem, ticket: existingTicket, duplicatePrevented: true });
      return;
    }

    const schedule = db.schedules.find((s) => s.id === hold.scheduleId);
    if (!schedule) {
      res.status(404).json({ error: 'Schedule not found.' });
      return;
    }
    // Always recalculate authoritative price from official fare on server
    const authoritativeAmountEtb = schedule.officialFareEtb * hold.seatCount;
    hold.unitFareEtb = schedule.officialFareEtb;
    hold.totalAmountEtb = authoritativeAmountEtb;

    const nowIso = new Date(nowMs).toISOString();
    const mode = isProviderLiveConfigured(provider) ? 'live' : 'test';
    const payment: TicketPayment = {
      id: `pay-${crypto.randomUUID().slice(0, 10)}`,
      paymentRef: `ADM-PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      idempotencyKey: cleanIdemKey,
      holdId: hold.id,
      scheduleId: schedule.id,
      provider,
      mode,
      payerName: hold.passengerName,
      payerPhone: hold.passengerPhone,
      amountEtb: authoritativeAmountEtb,
      currency: 'ETB',
      status: 'PENDING',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.ticketPayments.unshift(payment);
    saveDb(db);

    res.status(201).json({
      payment,
      hold,
      note:
        mode === 'test'
          ? 'Test mode active: no real money is charged, and no PIN or bank details are collected.'
          : 'Complete payment securely with the selected provider.',
    });
  });

  app.post('/api/booking/payments/confirm', rateLimit(30, 60_000), async (req, res) => {
    const db = getDb();
    const nowMs = Date.now();
    releaseExpiredSeatHolds(db, nowMs);

    const { paymentRef, simulateOutcome } = req.body || {};
    if (typeof paymentRef !== 'string' || !paymentRef.trim()) {
      res.status(400).json({ error: 'Payment reference is required.' });
      return;
    }

    const payment = db.ticketPayments.find((p) => p.paymentRef === paymentRef.trim().toUpperCase() || p.paymentRef === paymentRef.trim());
    if (!payment) {
      res.status(404).json({ error: 'Payment record not found.' });
      return;
    }

    // Duplicate confirmation guard: return existing confirmed ticket without creating a second one
    if (payment.status === 'CONFIRMED') {
      const existingTicket = payment.ticketId
        ? db.tickets.find((t) => t.id === payment.ticketId)
        : db.tickets.find((t) => t.paymentRef === payment.paymentRef);
      res.json({
        payment,
        ticket: existingTicket,
        duplicatePrevented: true,
        message: 'Payment was already confirmed. Returning your existing digital ticket.',
      });
      return;
    }

    const hold = db.seatHolds.find((h) => h.id === payment.holdId);
    if (!hold) {
      res.status(404).json({ error: 'Associated seat hold was not found.' });
      return;
    }
    if (hold.status === 'EXPIRED' || new Date(hold.expiresAt).getTime() <= nowMs) {
      hold.status = 'EXPIRED';
      hold.updatedAt = new Date(nowMs).toISOString();
      payment.status = 'FAILED';
      payment.failureReason = 'Your 10-minute seat hold expired before payment completed. Seats were released.';
      payment.updatedAt = hold.updatedAt;
      saveDb(db);
      res.status(410).json({ error: payment.failureReason, payment });
      return;
    }
    if (hold.status === 'RELEASED') {
      res.status(400).json({ error: 'This seat hold was cancelled. Please start a new booking.' });
      return;
    }

    // Verify with payment provider on the server before issuing a ticket
    const verification = await verifyPaymentWithProviderServer(
      payment,
      simulateOutcome === 'fail' ? 'fail' : 'success'
    );
    const nowIso = new Date().toISOString();

    if (!verification.verified) {
      payment.status = 'FAILED';
      payment.failureReason = verification.failureReason || 'Payment could not be confirmed.';
      payment.updatedAt = nowIso;
      saveDb(db);
      res.status(402).json({
        error: payment.failureReason,
        payment,
        hold,
        canRetry: true,
      });
      return;
    }

    payment.status = 'CONFIRMED';
    payment.providerTxRef = verification.providerTxRef;
    payment.failureReason = undefined;
    payment.confirmedAt = nowIso;
    payment.updatedAt = nowIso;

    const result = issueTicketFromConfirmedPayment(db, payment, hold, {
      id: hold.passengerUserId || 'guest',
      name: hold.passengerName,
      role: 'system',
    });

    if ('error' in result) {
      saveDb(db);
      res.status(result.status).json({ error: result.error, payment });
      return;
    }

    saveDb(db);
    res.json({
      payment,
      ticket: result.ticket,
      queueEntry: result.queueEntry,
      duplicatePrevented: result.alreadyIssued,
    });
  });

  // Idempotent payment provider webhook (verifies signature when configured)
  app.post('/api/webhooks/payments/:provider', (req, res) => {
    const provider = req.params.provider as PaymentProvider;
    if (!VALID_PAYMENT_PROVIDERS.includes(provider)) {
      res.status(400).json({ error: 'Unsupported payment provider.' });
      return;
    }
    if (provider === 'chapa' && process.env.CHAPA_WEBHOOK_SECRET) {
      const signatureHeader = String(req.headers['chapa-signature'] || req.headers['x-chapa-signature'] || '');
      const expected = crypto
        .createHmac('sha256', process.env.CHAPA_WEBHOOK_SECRET)
        .update(JSON.stringify(req.body || {}))
        .digest('hex');
      if (!signatureHeader || !verifyTicketSignatureHex(expected, signatureHeader)) {
        res.status(401).json({ error: 'Invalid webhook signature.' });
        return;
      }
    }

    const db = getDb();
    releaseExpiredSeatHolds(db);
    const txRef = String(req.body?.paymentRef || req.body?.tx_ref || req.body?.reference || '').trim();
    const status = String(req.body?.status || '').toLowerCase();
    if (!txRef) {
      res.status(400).json({ error: 'Missing payment reference.' });
      return;
    }
    const payment = db.ticketPayments.find((p) => p.paymentRef === txRef && p.provider === provider);
    if (!payment) {
      res.status(404).json({ error: 'Payment reference not found.' });
      return;
    }
    if (payment.status === 'CONFIRMED') {
      res.json({ ok: true, duplicateIgnored: true, ticketCode: payment.ticketCode });
      return;
    }
    if (status === 'success' || status === 'confirmed' || status === 'paid') {
      const hold = db.seatHolds.find((h) => h.id === payment.holdId);
      if (!hold) {
        res.status(404).json({ error: 'Associated seat hold not found.' });
        return;
      }
      payment.status = 'CONFIRMED';
      payment.providerTxRef = String(req.body?.providerTxRef || req.body?.ref_id || txRef);
      payment.confirmedAt = new Date().toISOString();
      payment.updatedAt = payment.confirmedAt;
      const issued = issueTicketFromConfirmedPayment(db, payment, hold, {
        id: 'webhook',
        name: `${provider.toUpperCase()} Webhook`,
        role: 'system',
      });
      saveDb(db);
      if ('error' in issued) {
        res.status(issued.status).json({ error: issued.error });
        return;
      }
      res.json({ ok: true, ticketCode: issued.ticket.ticketCode, duplicateIgnored: issued.alreadyIssued });
      return;
    }
    res.json({ ok: true, ignored: true });
  });

  // -------------------- MANUAL PAYMENT RECEIPT PROOF & STAFF REVIEW WORKFLOW --------------------
  app.post('/api/booking/manual-receipt', rateLimit(15, 60_000), (req: AuthedRequest, res) => {
    const db = getDb();
    const nowMs = Date.now();
    releaseExpiredSeatHolds(db, nowMs);

    try {
      assertNoSensitivePaymentFields(req.body || {});
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Sensitive payment details are not allowed.' });
      return;
    }

    const { holdId, provider, referenceNumber, fileBase64 } = req.body || {};
    if (typeof holdId !== 'string' || !holdId.trim()) {
      res.status(400).json({ error: 'Seat hold ID is required.' });
      return;
    }
    const normalizedProvider: PaymentProvider | null =
      provider === 'telebirr' ? 'telebirr' : provider === 'cbe' || provider === 'cbe_birr' ? 'cbe_birr' : null;
    if (!normalizedProvider) {
      res.status(400).json({ error: 'Please choose Telebirr or Commercial Bank of Ethiopia (CBE).' });
      return;
    }

    const cleanRef = typeof referenceNumber === 'string' ? referenceNumber.trim().toUpperCase().replace(/\s+/g, '') : '';
    if (!/^[A-Z0-9][A-Z0-9\-_/]{3,63}$/.test(cleanRef)) {
      res.status(400).json({
        error: 'Enter a valid transaction reference number (4–64 letters, numbers, -, _, or /).',
      });
      return;
    }

    const hold = db.seatHolds.find((h) => h.id === holdId.trim());
    if (!hold) {
      res.status(404).json({ error: 'Booking hold not found. Please start a new booking.' });
      return;
    }
    if (hold.status === 'EXPIRED' || (hold.status === 'ACTIVE' && new Date(hold.expiresAt).getTime() <= nowMs)) {
      hold.status = 'EXPIRED';
      hold.updatedAt = new Date(nowMs).toISOString();
      saveDb(db);
      res.status(410).json({ error: 'Booking expired. Please select seats again.' });
      return;
    }
    if (hold.status === 'RELEASED') {
      res.status(400).json({ error: 'This booking was released. Please start a new booking.' });
      return;
    }
    if (hold.status === 'CONVERTED' && hold.convertedTicketId) {
      const existingTicket = db.tickets.find((t) => t.id === hold.convertedTicketId);
      const existingPayment = db.ticketPayments.find((p) => p.holdId === hold.id && p.status === 'CONFIRMED');
      if (existingTicket && existingPayment) {
        res.json({ payment: existingPayment, ticket: existingTicket, statusMessage: 'Payment confirmed' });
        return;
      }
    }

    const schedule = db.schedules.find((s) => s.id === hold.scheduleId);
    if (!schedule) {
      res.status(404).json({ error: 'Schedule not found.' });
      return;
    }
    if (schedule.status === 'Cancelled') {
      res.status(400).json({ error: 'This trip has been cancelled.' });
      return;
    }

    const receiver = getOfficialReceiverAccount(db, normalizedProvider);
    if (!receiver) {
      res.status(400).json({
        error: 'Official payment account details are not configured yet. Please contact Adama City Transport Agency.',
      });
      return;
    }

    // Duplicate reference number check across all confirmed or waiting receipts (different hold)
    const duplicateRef = db.ticketPayments.find(
      (p) =>
        p.receiptReferenceNumber === cleanRef &&
        p.holdId !== hold.id &&
        (p.status === 'CONFIRMED' || p.status === 'AWAITING_REVIEW')
    );
    if (duplicateRef) {
      res.status(409).json({
        error: 'This transaction reference number has already been used. Duplicate receipts cannot create a second ticket.',
      });
      return;
    }

    // Also block exact duplicate if already confirmed on the same hold
    const alreadyConfirmedSameHold = db.ticketPayments.find(
      (p) => p.holdId === hold.id && p.status === 'CONFIRMED'
    );
    if (alreadyConfirmedSameHold) {
      res.status(409).json({ error: 'Payment for this booking is already confirmed.' });
      return;
    }

    if (typeof fileBase64 !== 'string' || !fileBase64.trim()) {
      res.status(400).json({ error: 'Please attach a JPG, PNG, or PDF screenshot/photo of your receipt.' });
      return;
    }

    const stripped = fileBase64.includes(',') ? fileBase64.split(',').pop() || '' : fileBase64;
    let buf: Buffer;
    try {
      buf = Buffer.from(stripped.trim(), 'base64');
    } catch {
      res.status(400).json({ error: 'Invalid receipt file encoding.' });
      return;
    }
    if (buf.length === 0 || buf.length > MAX_RECEIPT_BYTES) {
      res.status(400).json({ error: 'Receipt file must be 5 MB or smaller.' });
      return;
    }

    const detected = detectReceiptTypeByMagicBytes(buf);
    if (!detected) {
      res.status(400).json({ error: 'Only JPG, PNG, or PDF receipt files are accepted (verified by file content).' });
      return;
    }

    if (!fs.existsSync(RECEIPTS_DIR)) {
      fs.mkdirSync(RECEIPTS_DIR, { recursive: true });
    }
    const storedName = `rcp-${crypto.randomBytes(16).toString('hex')}${detected.ext}`;
    const resolvedPath = path.resolve(RECEIPTS_DIR, storedName);
    if (!resolvedPath.startsWith(path.resolve(RECEIPTS_DIR) + path.sep)) {
      res.status(400).json({ error: 'Invalid receipt file path.' });
      return;
    }
    fs.writeFileSync(resolvedPath, buf);

    const authoritativeAmountEtb = schedule.officialFareEtb * hold.seatCount;
    hold.unitFareEtb = schedule.officialFareEtb;
    hold.totalAmountEtb = authoritativeAmountEtb;

    const route = db.routes.find((r) => r.id === schedule.routeId);
    const vehicle = db.vehicles.find((v) => v.id === schedule.vehicleId);
    const nowIso = new Date(nowMs).toISOString();

    const payment: TicketPayment = {
      id: `pay-${crypto.randomUUID().slice(0, 10)}`,
      paymentRef: `ADM-PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      bookingCode: hold.bookingCode,
      idempotencyKey: `manual-${hold.id}-${cleanRef}`,
      holdId: hold.id,
      scheduleId: schedule.id,
      passengerUserId: hold.passengerUserId,
      seatNumbers: hold.seatNumbers.slice().sort((a, b) => a - b),
      seatCount: hold.seatCount,
      destination: route?.destination || 'Unknown',
      vehiclePlate: vehicle?.registrationNumber || 'TBA',
      departureTime: schedule.departureTime,
      provider: normalizedProvider,
      mode: 'manual',
      payerName: hold.passengerName,
      payerPhone: hold.passengerPhone,
      amountEtb: authoritativeAmountEtb,
      currency: 'ETB',
      status: 'AWAITING_REVIEW',
      reviewStatus: 'WAITING',
      receiptReferenceNumber: cleanRef,
      receiptFileName: storedName,
      receiptMimeType: detected.mime,
      receiptSizeBytes: buf.length,
      receiptUploadedAt: nowIso,
      receiverAccountName: receiver.name,
      receiverAccountNumber: receiver.number,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.ticketPayments.unshift(payment);

    if (hold.passengerUserId) {
      db.notifications.unshift({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: hold.passengerUserId,
        title: `Waiting for confirmation (${hold.bookingCode || payment.paymentRef})`,
        message: `Receipt ${cleanRef} (${authoritativeAmountEtb} ETB via ${normalizedProvider === 'telebirr' ? 'Telebirr' : 'CBE'}) uploaded and waiting for station staff review.`,
        category: 'Ticket',
        read: false,
        createdAt: nowIso,
      });
    }

    appendAudit(
      db,
      {
        id: req.currentUser?.id || hold.passengerUserId || 'guest',
        name: req.currentUser?.fullName || hold.passengerName,
        role: req.currentUser?.role || 'passenger',
      },
      'PAYMENT_RECEIPT_UPLOADED',
      'TicketPayment',
      payment.paymentRef,
      `Uploaded ${detected.mime} receipt (${cleanRef}, ${authoritativeAmountEtb} ETB, ${normalizedProvider}) for booking ${hold.bookingCode || hold.id}.`
    );

    saveDb(db);
    // Strip internal filename from public response
    const { receiptFileName: _hidden, ...publicPayment } = payment;
    res.status(201).json({
      payment: publicPayment,
      hold,
      statusMessage: 'Waiting for confirmation',
    });
  });

  app.get('/api/booking/status/:holdId', (req, res) => {
    const db = getDb();
    if (releaseExpiredSeatHolds(db)) {
      saveDb(db);
    }
    const hold = db.seatHolds.find((h) => h.id === req.params.holdId);
    if (!hold) {
      res.status(404).json({ error: 'Booking hold not found.' });
      return;
    }
    const latestPayment = db.ticketPayments
      .filter((p) => p.holdId === hold.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    const ticket = hold.convertedTicketId
      ? db.tickets.find((t) => t.id === hold.convertedTicketId)
      : latestPayment?.ticketId
      ? db.tickets.find((t) => t.id === latestPayment.ticketId)
      : undefined;
    const queueEntry = ticket ? db.queues.find((q) => q.ticketCode === ticket.ticketCode) : undefined;

    const safePayment = latestPayment
      ? (() => {
          const { receiptFileName: _hidden, ...rest } = latestPayment;
          return rest;
        })()
      : null;

    const statusMessage =
      ticket && latestPayment?.status === 'CONFIRMED'
        ? 'Payment confirmed'
        : latestPayment?.status === 'AWAITING_REVIEW'
        ? 'Waiting for confirmation'
        : latestPayment?.status === 'REJECTED'
        ? 'Receipt rejected'
        : hold.status === 'EXPIRED'
        ? 'Booking expired'
        : hold.status;

    res.json({
      hold,
      payment: safePayment,
      ticket: ticket || null,
      queueEntry: queueEntry || null,
      statusMessage,
    });
  });

  // Private receipt viewer — authorized station staff and admins ONLY
  app.get(
    '/api/admin/receipts/:paymentId',
    requireRoles('station_employee', 'station_admin', 'super_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const payment = db.ticketPayments.find((p) => p.id === req.params.paymentId);
      if (!payment || !payment.receiptFileName) {
        res.status(404).json({ error: 'Receipt file not found.' });
        return;
      }
      const safeName = path.basename(payment.receiptFileName);
      const baseDir = path.resolve(RECEIPTS_DIR);
      const target = path.resolve(baseDir, safeName);
      if (!target.startsWith(baseDir + path.sep) || !fs.existsSync(target)) {
        res.status(404).json({ error: 'Receipt file unavailable.' });
        return;
      }
      res.setHeader('Content-Type', payment.receiptMimeType || 'application/octet-stream');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
      res.sendFile(target);
    }
  );

  // Staff/Admin: Payments to Review list
  app.get(
    '/api/admin/payments/to-review',
    requireRoles('station_employee', 'station_admin', 'super_admin'),
    (_req: AuthedRequest, res) => {
      const db = getDb();
      if (releaseExpiredSeatHolds(db)) {
        saveDb(db);
      }
      const serialize = (p: TicketPayment) => {
        const hold = db.seatHolds.find((h) => h.id === p.holdId);
        const schedule = db.schedules.find((s) => s.id === p.scheduleId);
        const { receiptFileName, ...rest } = p;
        return {
          ...rest,
          hasReceiptFile: Boolean(receiptFileName),
          receiptUrl: receiptFileName ? `/api/admin/receipts/${encodeURIComponent(p.id)}` : null,
          expectedOfficialFareEtb: schedule ? schedule.officialFareEtb * (p.seatCount || hold?.seatCount || 1) : p.amountEtb,
          holdStatus: hold?.status || null,
          bookingCode: p.bookingCode || hold?.bookingCode || null,
          duplicateReferenceWarning: Boolean(
            p.receiptReferenceNumber &&
              db.ticketPayments.some(
                (other) =>
                  other.id !== p.id &&
                  other.receiptReferenceNumber === p.receiptReferenceNumber &&
                  other.status === 'CONFIRMED'
              )
          ),
        };
      };

      const manualPayments = db.ticketPayments
        .filter((p) => p.mode === 'manual' || Boolean(p.receiptFileName) || p.status === 'AWAITING_REVIEW' || p.status === 'REJECTED')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      const waiting = manualPayments.filter((p) => p.status === 'AWAITING_REVIEW').map(serialize);
      const recentReviewed = manualPayments
        .filter((p) => p.status === 'CONFIRMED' || p.status === 'REJECTED')
        .slice(0, 50)
        .map(serialize);

      res.json({
        waiting,
        recentReviewed,
        counts: {
          waiting: waiting.length,
          approved: manualPayments.filter((p) => p.status === 'CONFIRMED').length,
          rejected: manualPayments.filter((p) => p.status === 'REJECTED').length,
        },
      });
    }
  );

  // Staff/Admin: Approve receipt & issue single-use QR ticket
  app.post(
    '/api/admin/payments/:paymentId/approve',
    requireRoles('station_employee', 'station_admin', 'super_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const actor = req.currentUser!;
      const payment = db.ticketPayments.find((p) => p.id === req.params.paymentId);
      if (!payment) {
        res.status(404).json({ error: 'Payment record not found.' });
        return;
      }
      if (payment.status === 'CONFIRMED') {
        const existingTicket = payment.ticketId ? db.tickets.find((t) => t.id === payment.ticketId) : undefined;
        res.json({ payment, ticket: existingTicket, message: 'Payment confirmed', duplicatePrevented: true });
        return;
      }
      if (payment.status !== 'AWAITING_REVIEW') {
        res.status(400).json({ error: `Cannot approve a payment with status ${payment.status}.` });
        return;
      }

      // Check duplicate reference number across all confirmed payments
      if (payment.receiptReferenceNumber) {
        const duplicate = db.ticketPayments.find(
          (p) =>
            p.id !== payment.id &&
            p.receiptReferenceNumber === payment.receiptReferenceNumber &&
            p.status === 'CONFIRMED'
        );
        if (duplicate) {
          res.status(409).json({
            error: `Reference number ${payment.receiptReferenceNumber} was already used on confirmed payment ${duplicate.paymentRef}.`,
          });
          return;
        }
      }

      const hold = db.seatHolds.find((h) => h.id === payment.holdId);
      if (!hold) {
        res.status(404).json({ error: 'Associated seat hold was not found.' });
        return;
      }
      const schedule = db.schedules.find((s) => s.id === hold.scheduleId);
      if (!schedule) {
        res.status(404).json({ error: 'Associated schedule was not found.' });
        return;
      }

      // Verify server-calculated official amount matches
      const expectedAmount = schedule.officialFareEtb * hold.seatCount;
      if (payment.amountEtb !== expectedAmount) {
        res.status(400).json({
          error: `Amount mismatch: receipt is ${payment.amountEtb} ETB, official fare total is ${expectedAmount} ETB.`,
        });
        return;
      }

      // Verify receiver account still matches official station payment account
      const officialAccount = getOfficialReceiverAccount(db, payment.provider);
      if (
        officialAccount &&
        payment.receiverAccountNumber &&
        payment.receiverAccountNumber.trim() !== officialAccount.number.trim()
      ) {
        res.status(400).json({
          error: 'Receiver account number does not match the current official station account.',
        });
        return;
      }

      const nowIso = new Date().toISOString();
      payment.status = 'CONFIRMED';
      payment.reviewStatus = 'APPROVED';
      payment.reviewedById = actor.id;
      payment.reviewedByName = actor.fullName;
      payment.reviewedAt = nowIso;
      payment.confirmedAt = nowIso;
      payment.providerTxRef = payment.receiptReferenceNumber;
      payment.updatedAt = nowIso;

      const result = issueTicketFromConfirmedPayment(db, payment, hold, {
        id: actor.id,
        name: actor.fullName,
        role: actor.role,
      });

      if ('error' in result) {
        // Revert status so staff can inspect conflict
        payment.status = 'AWAITING_REVIEW';
        payment.reviewStatus = 'WAITING';
        payment.confirmedAt = undefined;
        saveDb(db);
        res.status(result.status).json({ error: result.error });
        return;
      }

      // Record demo SMS / Email / Notification dispatch log
      const userAccount = hold.passengerUserId
        ? db.users.find((u) => u.id === hold.passengerUserId)
        : undefined;
      payment.deliveryLog = [
        { channel: 'notification', target: hold.passengerUserId || 'guest', sentAt: nowIso, mode: 'live' },
        { channel: 'sms', target: hold.passengerPhone, sentAt: nowIso, mode: 'demo' },
        ...(userAccount?.email
          ? [{ channel: 'email' as const, target: userAccount.email, sentAt: nowIso, mode: 'demo' as const }]
          : []),
      ];

      if (hold.passengerUserId) {
        db.notifications.unshift({
          id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
          userId: hold.passengerUserId,
          title: `Payment confirmed — Ticket ${result.ticket.ticketCode}`,
          message: `Approved by ${actor.fullName}. Your QR boarding pass for ${result.ticket.destination || 'your trip'} (${result.ticket.seatNumbers?.join(', ') || result.ticket.seatNumber}) is ready to download and scan once at boarding.`,
          category: 'Ticket',
          read: false,
          createdAt: nowIso,
        });
      }

      appendAudit(
        db,
        { id: actor.id, name: actor.fullName, role: actor.role },
        'PAYMENT_RECEIPT_APPROVED',
        'TicketPayment',
        payment.paymentRef,
        `Approved receipt ${payment.receiptReferenceNumber} (${payment.amountEtb} ETB) and issued ticket ${result.ticket.ticketCode}.`
      );

      saveDb(db);
      const { receiptFileName: _hidden, ...safePayment } = payment;
      res.json({
        payment: safePayment,
        ticket: result.ticket,
        queueEntry: result.queueEntry,
        message: 'Payment confirmed',
      });
    }
  );

  // Staff/Admin: Reject receipt with reason & let passenger re-upload
  app.post(
    '/api/admin/payments/:paymentId/reject',
    requireRoles('station_employee', 'station_admin', 'super_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const actor = req.currentUser!;
      const payment = db.ticketPayments.find((p) => p.id === req.params.paymentId);
      if (!payment) {
        res.status(404).json({ error: 'Payment record not found.' });
        return;
      }
      if (payment.status !== 'AWAITING_REVIEW') {
        res.status(400).json({ error: `Cannot reject a payment with status ${payment.status}.` });
        return;
      }
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 400) : '';
      if (reason.length < 3) {
        res.status(400).json({ error: 'Please provide a clear rejection reason for the passenger.' });
        return;
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      payment.status = 'REJECTED';
      payment.reviewStatus = 'REJECTED';
      payment.rejectionReason = reason;
      payment.failureReason = reason;
      payment.reviewedById = actor.id;
      payment.reviewedByName = actor.fullName;
      payment.reviewedAt = nowIso;
      payment.updatedAt = nowIso;

      // Ensure passenger has at least 15 minutes left to upload a corrected receipt
      const hold = db.seatHolds.find((h) => h.id === payment.holdId);
      if (hold && hold.status !== 'CONVERTED') {
        hold.status = 'ACTIVE';
        const minExpiry = nowMs + 15 * 60 * 1000;
        if (new Date(hold.expiresAt).getTime() < minExpiry) {
          hold.expiresAt = new Date(minExpiry).toISOString();
        }
        hold.updatedAt = nowIso;
      }

      if (hold?.passengerUserId) {
        db.notifications.unshift({
          id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
          userId: hold.passengerUserId,
          title: `Receipt rejected (${hold.bookingCode || payment.paymentRef})`,
          message: `Reason: ${reason}. Please upload a valid payment receipt to keep your seats.`,
          category: 'Ticket',
          read: false,
          createdAt: nowIso,
        });
      }

      appendAudit(
        db,
        { id: actor.id, name: actor.fullName, role: actor.role },
        'PAYMENT_RECEIPT_REJECTED',
        'TicketPayment',
        payment.paymentRef,
        `Rejected receipt ${payment.receiptReferenceNumber || 'N/A'}. Reason: ${reason}`
      );

      saveDb(db);
      const { receiptFileName: _hidden, ...safePayment } = payment;
      res.json({
        payment: safePayment,
        hold,
        message: 'Receipt rejected',
      });
    }
  );

  // Admin: Telebirr & CBE Payment Account Settings (never stored in code)
  app.get(
    '/api/admin/payment-settings',
    requireRoles('station_admin', 'super_admin'),
    (_req: AuthedRequest, res) => {
      const db = getDb();
      res.json({
        paymentAccounts: db.settings.paymentAccounts || {
          telebirrAccountName: '',
          telebirrNumber: '',
          cbeAccountName: '',
          cbeAccountNumber: '',
          isDemoPaymentAccounts: false,
        },
      });
    }
  );

  app.put(
    '/api/admin/payment-settings',
    requireRoles('station_admin', 'super_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      try {
        assertNoSensitivePaymentFields(req.body || {});
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Sensitive fields are not allowed.' });
        return;
      }
      const telebirrAccountName = cleanText(req.body?.telebirrAccountName, 120);
      const telebirrNumber = cleanText(req.body?.telebirrNumber, 40);
      const cbeAccountName = cleanText(req.body?.cbeAccountName, 120);
      const cbeAccountNumber = cleanText(req.body?.cbeAccountNumber, 40);

      if (!telebirrAccountName || !telebirrNumber) {
        res.status(400).json({ error: 'Telebirr account name and number are required.' });
        return;
      }
      if (!cbeAccountName || !cbeAccountNumber) {
        res.status(400).json({ error: 'CBE account name and account number are required.' });
        return;
      }

      const nowIso = new Date().toISOString();
      db.settings.paymentAccounts = {
        telebirrAccountName,
        telebirrNumber,
        cbeAccountName,
        cbeAccountNumber,
        isDemoPaymentAccounts: Boolean(req.body?.isDemoPaymentAccounts),
        updatedAt: nowIso,
        updatedByName: req.currentUser!.fullName,
      };
      appendAudit(
        db,
        { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
        'PAYMENT_ACCOUNTS_UPDATED',
        'StationSettings',
        'paymentAccounts',
        `Updated Telebirr (${telebirrNumber}) and CBE (${cbeAccountNumber}) receiving accounts.`
      );
      saveDb(db);
      res.json({ paymentAccounts: db.settings.paymentAccounts, message: 'Payment accounts saved' });
    }
  );

  // Admin Finance & Refunds Overview
  app.get('/api/admin/booking-finance', requireRoles('station_admin', 'super_admin', 'station_employee'), (_req: AuthedRequest, res) => {
    const db = getDb();
    if (releaseExpiredSeatHolds(db)) {
      saveDb(db);
    }

    const payments = db.ticketPayments
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(({ receiptFileName: _hidden, ...rest }) => rest);
    const tickets = db.tickets.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const refundRequests = db.refundRequests.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const activeHolds = db.seatHolds.filter((h) => h.status === 'ACTIVE');

    const dailyMap = new Map<
      string,
      {
        date: string;
        bookingsCount: number;
        confirmedRevenueEtb: number;
        confirmedPaymentsCount: number;
        waitingReviewCount: number;
        rejectedPaymentsCount: number;
        failedPaymentsCount: number;
        ticketsSoldCount: number;
        seatsSoldCount: number;
        refundRequestedEtb: number;
        telebirrEtb: number;
        cbeBirrEtb: number;
        chapaEtb: number;
      }
    >();

    const getBucket = (iso: string) => {
      const date = (iso || new Date().toISOString()).slice(0, 10);
      let b = dailyMap.get(date);
      if (!b) {
        b = {
          date,
          bookingsCount: 0,
          confirmedRevenueEtb: 0,
          confirmedPaymentsCount: 0,
          waitingReviewCount: 0,
          rejectedPaymentsCount: 0,
          failedPaymentsCount: 0,
          ticketsSoldCount: 0,
          seatsSoldCount: 0,
          refundRequestedEtb: 0,
          telebirrEtb: 0,
          cbeBirrEtb: 0,
          chapaEtb: 0,
        };
        dailyMap.set(date, b);
      }
      return b;
    };

    for (const h of db.seatHolds) {
      getBucket(h.createdAt).bookingsCount += 1;
    }
    for (const p of payments) {
      const b = getBucket(p.confirmedAt || p.createdAt);
      if (p.status === 'CONFIRMED') {
        b.confirmedRevenueEtb += p.amountEtb;
        b.confirmedPaymentsCount += 1;
        if (p.provider === 'telebirr') b.telebirrEtb += p.amountEtb;
        if (p.provider === 'cbe_birr') b.cbeBirrEtb += p.amountEtb;
        if (p.provider === 'chapa') b.chapaEtb += p.amountEtb;
      } else if (p.status === 'AWAITING_REVIEW') {
        b.waitingReviewCount += 1;
      } else if (p.status === 'REJECTED') {
        b.rejectedPaymentsCount += 1;
      } else if (p.status === 'FAILED') {
        b.failedPaymentsCount += 1;
      }
    }
    for (const t of tickets) {
      if (t.status !== 'Cancelled') {
        const b = getBucket(t.createdAt);
        b.ticketsSoldCount += 1;
        b.seatsSoldCount += t.seatCount || (t.seatNumbers ? t.seatNumbers.length : 1);
      }
    }
    for (const r of refundRequests) {
      if (r.status !== 'REJECTED') {
        const b = getBucket(r.createdAt);
        b.refundRequestedEtb += r.amountEtb;
      }
    }

    const dailyTotals = Array.from(dailyMap.values()).sort((a, b) => b.date.localeCompare(a.date));
    const todayKey = new Date().toISOString().slice(0, 10);
    const todayTotals = dailyMap.get(todayKey) || {
      date: todayKey,
      bookingsCount: 0,
      confirmedRevenueEtb: 0,
      confirmedPaymentsCount: 0,
      waitingReviewCount: 0,
      rejectedPaymentsCount: 0,
      failedPaymentsCount: 0,
      ticketsSoldCount: 0,
      seatsSoldCount: 0,
      refundRequestedEtb: 0,
      telebirrEtb: 0,
      cbeBirrEtb: 0,
      chapaEtb: 0,
    };

    res.json({
      payments,
      tickets,
      refundRequests,
      activeHolds,
      dailyTotals,
      todayTotals,
      summary: {
        totalConfirmedRevenueEtb: payments.filter((p) => p.status === 'CONFIRMED').reduce((s, p) => s + p.amountEtb, 0),
        totalTicketsCount: tickets.length,
        confirmedPaymentsCount: payments.filter((p) => p.status === 'CONFIRMED').length,
        waitingReviewCount: payments.filter((p) => p.status === 'AWAITING_REVIEW').length,
        rejectedPaymentsCount: payments.filter((p) => p.status === 'REJECTED').length,
        failedPaymentsCount: payments.filter((p) => p.status === 'FAILED').length,
        pendingRefundsCount: refundRequests.filter((r) => r.status === 'REQUESTED' || r.status === 'APPROVED').length,
        totalRefundAmountEtb: refundRequests.filter((r) => r.status !== 'REJECTED').reduce((s, r) => s + r.amountEtb, 0),
      },
    });
  });

  app.patch('/api/admin/refunds/:id', requireRoles('station_admin', 'super_admin', 'station_employee'), (req: AuthedRequest, res) => {
    const db = getDb();
    const refund = db.refundRequests.find((r) => r.id === req.params.id);
    if (!refund) {
      res.status(404).json({ error: 'Refund request not found.' });
      return;
    }
    const { status, notes } = req.body || {};
    const valid: RefundRequestStatus[] = ['REQUESTED', 'APPROVED', 'REFUNDED', 'REJECTED'];
    if (!valid.includes(status)) {
      res.status(400).json({ error: 'Invalid refund status.' });
      return;
    }
    const nowIso = new Date().toISOString();
    refund.status = status;
    if (typeof notes === 'string' && notes.trim()) {
      refund.notes = notes.trim().slice(0, 500);
    }
    refund.processedBy = req.currentUser!.fullName;
    refund.processedAt = nowIso;
    refund.updatedAt = nowIso;
    appendAudit(
      db,
      { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
      'REFUND_REQUEST_UPDATED',
      'RefundRequest',
      refund.refundCode,
      `Set status to ${status} for ticket ${refund.ticketCode} (${refund.amountEtb} ETB).`
    );
    saveDb(db);
    res.json({ refund });
  });

  // -------------------- SMART QUEUE MANAGEMENT --------------------
  app.get('/api/queues', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = req.currentUser!;
    const gateId = typeof req.query.gateId === 'string' ? req.query.gateId : undefined;
    const isStaff = user.role === 'station_admin' || user.role === 'super_admin' || user.role === 'driver';
    let entries = isStaff
      ? db.queues
      : db.queues.filter((q) => q.passengerUserId === user.id);
    if (gateId) {
      entries = entries.filter((q) => q.gateId === gateId);
    }
    res.json({ queues: entries });
  });

  app.post('/api/queues/join', rateLimit(25, 60_000), (req: AuthedRequest, res) => {
    const db = getDb();
    const { scheduleId, passengerName, passengerPhone, ticketCode } = req.body || {};
    const schedule = db.schedules.find((s) => s.id === scheduleId && s.published);
    if (!schedule) {
      res.status(404).json({ error: 'Schedule not found.' });
      return;
    }
    const gate = db.gates.find((g) => g.id === schedule.gateId);
    const gateCode = gate?.gateNumber || 'G1';
    const existingSeq = db.queues.filter((q) => q.gateId === schedule.gateId).reduce((m, q) => Math.max(m, q.sequence), 0);
    const nextSeq = existingSeq + 1;
    const queueNumber = `Q-${gateCode}-${String(nextSeq).padStart(3, '0')}`;
    const nowIso = new Date().toISOString();

    const entry: QueueEntry = {
      id: `q-${crypto.randomUUID().slice(0, 8)}`,
      queueNumber,
      sequence: nextSeq,
      scheduleId: schedule.id,
      gateId: schedule.gateId,
      passengerUserId: req.currentUser?.id,
      passengerName: (typeof passengerName === 'string' && passengerName.trim()) || req.currentUser?.fullName || 'Walk-in Passenger',
      passengerPhone: (typeof passengerPhone === 'string' && passengerPhone.trim()) || req.currentUser?.phone || 'Not provided',
      ticketCode: typeof ticketCode === 'string' && ticketCode.trim() ? ticketCode.trim().toUpperCase() : undefined,
      status: 'Waiting',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    db.queues.push(entry);
    appendAudit(db, { id: req.currentUser?.id || 'guest', name: entry.passengerName, role: req.currentUser?.role || 'passenger' }, 'QUEUE_JOINED', 'QueueEntry', queueNumber, `Joined boarding queue at ${gateCode}.`);
    saveDb(db);
    res.status(201).json({ queueEntry: entry });
  });

  app.post('/api/queues/call-next', requireRoles('driver', 'station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const { gateId } = req.body || {};
    const nextWaiting = db.queues.find((q) => (!gateId || q.gateId === gateId) && q.status === 'Waiting');
    if (!nextWaiting) {
      res.status(404).json({ error: 'No waiting passengers in this gate queue.' });
      return;
    }
    const nowIso = new Date().toISOString();
    nextWaiting.status = 'Called';
    nextWaiting.updatedAt = nowIso;
    if (nextWaiting.passengerUserId) {
      db.notifications.unshift({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        userId: nextWaiting.passengerUserId,
        title: `Now Calling Queue ${nextWaiting.queueNumber}`,
        message: 'Proceed to your boarding gate with your QR ticket.',
        category: 'Gate',
        read: false,
        createdAt: nowIso,
      });
    }
    appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'QUEUE_CALLED_NEXT', 'QueueEntry', nextWaiting.queueNumber, 'Called passenger to boarding gate.');
    saveDb(db);
    res.json({ queueEntry: nextWaiting });
  });

  app.post('/api/queues/:id/status', requireRoles('driver', 'station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const entry = db.queues.find((q) => q.id === req.params.id);
    if (!entry) {
      res.status(404).json({ error: 'Queue entry not found.' });
      return;
    }
    const valid: QueueEntryStatus[] = ['Waiting', 'Called', 'Boarded', 'Skipped'];
    if (!valid.includes(req.body?.status)) {
      res.status(400).json({ error: 'Invalid queue status.' });
      return;
    }
    entry.status = req.body.status;
    const nowIso = new Date().toISOString();
    entry.updatedAt = nowIso;
    const sch = db.schedules.find((s) => s.id === entry.scheduleId);
    if (sch) {
      sch.lastStatusUpdatedAt = nowIso;
    }
    appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'QUEUE_STATUS_UPDATED', 'QueueEntry', entry.queueNumber, `Status set to ${entry.status}.`);
    saveDb(db);
    res.json({ queueEntry: entry });
  });

  // -------------------- DRIVER PORTAL & GPS --------------------
  app.get('/api/driver/workspace', requireRoles('driver', 'station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    runEscalationCheck(db);
    const user = req.currentUser!;
    const driver = db.drivers.find((d) => d.id === user.driverId || d.userId === user.id) || db.drivers[0];
    if (!driver) {
      res.status(404).json({ error: 'Driver profile not found.' });
      return;
    }
    ensureDriverBadge(driver, db.vehicles, db.companies);
    const vehicle = db.vehicles.find((v) => v.id === driver.assignedVehicleId);
    if (vehicle) {
      ensureVehicleIdentity(vehicle, db.routes);
    }
    const company = db.companies.find((c) => c.id === driver.companyId);
    const assignedSchedules = db.schedules
      .filter((s) => s.driverId === driver.id)
      .map((s) => {
        const schVehicle = db.vehicles.find((v) => v.id === s.vehicleId);
        return {
          ...s,
          route: db.routes.find((r) => r.id === s.routeId),
          gate: db.gates.find((g) => g.id === s.gateId),
          vehicle: schVehicle,
          capacityInfo: computeCapacityInfo(s, db.tickets, db.queues, schVehicle),
        };
      });
    const mySosAlerts = db.sosAlerts.filter((a) => a.driverId === driver.id);
    const recentGateLogs = db.vehicleGateLogs.filter((l) => l.driverId === driver.id).slice(0, 15);
    res.json({ driver, vehicle, company, schedules: assignedSchedules, sosAlerts: mySosAlerts, recentGateLogs });
  });

  app.post('/api/driver/trips/:id/status', requireRoles('driver', 'station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const schedule = db.schedules.find((s) => s.id === req.params.id);
    if (!schedule) {
      res.status(404).json({ error: 'Trip schedule not found.' });
      return;
    }
    if (req.currentUser!.role === 'driver' && req.currentUser!.driverId && schedule.driverId !== req.currentUser!.driverId) {
      res.status(403).json({ error: 'You can only update trips assigned to you.' });
      return;
    }
    const { status, lat, lng, speedKmh } = req.body || {};
    const validStatuses: TripStatus[] = ['Scheduled', 'Boarding', 'Boarding Closed', 'Departed', 'In Transit', 'Arrived', 'Cancelled', 'Delayed'];
    if (!validStatuses.includes(status)) {
      res.status(400).json({ error: 'Invalid trip status.' });
      return;
    }
    schedule.status = status;
    const nowIso = new Date().toISOString();
    schedule.lastStatusUpdatedAt = nowIso;
    const vehicle = db.vehicles.find((v) => v.id === schedule.vehicleId);
    if (status === 'In Transit' || status === 'Departed') {
      if (!schedule.startedAt) schedule.startedAt = nowIso;
      if (vehicle) {
        vehicle.stationPresenceStatus = 'In Service';
        vehicle.lastExitAt = vehicle.lastExitAt || nowIso;
      }
    }
    if (status === 'Arrived') {
      schedule.arrivedAt = nowIso;
      const gate = db.gates.find((g) => g.id === schedule.gateId);
      if (gate && gate.currentScheduleId === schedule.id) {
        gate.status = 'Available';
        gate.currentScheduleId = undefined;
      }
    }
    let refundsCreated = 0;
    if (status === 'Cancelled') {
      const createdRefunds = createRefundRequestsForCancelledSchedule(
        db,
        schedule,
        'Trip cancelled by station/driver.',
        req.currentUser!.fullName
      );
      refundsCreated = createdRefunds.length;
    }
    if (typeof lat === 'number' && typeof lng === 'number') {
      schedule.gps = { lat, lng, speedKmh: Number(speedKmh) || 0, updatedAt: nowIso };
    }
    appendAudit(
      db,
      { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
      'TRIP_STATUS_UPDATED',
      'Schedule',
      schedule.id,
      `Trip status set to ${status}.${refundsCreated > 0 ? ` Recorded ${refundsCreated} refund request(s).` : ''}`
    );
    saveDb(db);
    res.json({ schedule, refundsCreated });
  });

  app.post('/api/driver/trips/:id/gps', requireRoles('driver', 'station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const schedule = db.schedules.find((s) => s.id === req.params.id);
    if (!schedule) {
      res.status(404).json({ error: 'Trip schedule not found.' });
      return;
    }
    if (req.currentUser!.role === 'driver' && req.currentUser!.driverId && schedule.driverId !== req.currentUser!.driverId) {
      res.status(403).json({ error: 'Not authorized for this trip.' });
      return;
    }
    if (schedule.status !== 'In Transit' && schedule.status !== 'Departed') {
      res.status(400).json({ error: 'GPS tracking is only permitted during an active trip.' });
      return;
    }
    const { lat, lng, speedKmh } = req.body || {};
    if (typeof lat !== 'number' || typeof lng !== 'number' || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
      return;
    }
    const nowIso = new Date().toISOString();
    schedule.lastStatusUpdatedAt = nowIso;
    schedule.gps = {
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      speedKmh: Math.max(0, Math.min(140, Number(speedKmh) || 0)),
      updatedAt: nowIso,
    };
    saveDb(db);
    res.json({ gps: schedule.gps });
  });

  // Authorized Manual Occupancy Update (Driver or Station Staff logs actual passengers inside)
  app.post('/api/trips/:id/occupancy', requireRoles('driver', 'station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const schedule = db.schedules.find((s) => s.id === req.params.id);
    if (!schedule) {
      res.status(404).json({ error: 'Trip schedule not found.' });
      return;
    }
    if (req.currentUser!.role === 'driver' && req.currentUser!.driverId && schedule.driverId !== req.currentUser!.driverId) {
      res.status(403).json({ error: 'Drivers may only update occupancy for their assigned trips.' });
      return;
    }
    const rawCount = Number(req.body?.passengersInside);
    if (!Number.isInteger(rawCount) || rawCount < 0 || rawCount > schedule.totalSeats) {
      res.status(400).json({ error: `Passengers inside must be an integer between 0 and ${schedule.totalSeats}.` });
      return;
    }
    const nowIso = new Date().toISOString();
    const roleLabel = req.currentUser!.role === 'driver' ? 'Driver' : 'Station Staff';
    schedule.occupancy = {
      passengersInside: rawCount,
      source: 'manual_update',
      updatedAt: nowIso,
      updatedBy: `${req.currentUser!.fullName} (${roleLabel})`,
      note: typeof req.body?.note === 'string' && req.body.note.trim() ? req.body.note.trim() : undefined,
    };
    schedule.lastStatusUpdatedAt = nowIso;
    appendAudit(
      db,
      { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
      'OCCUPANCY_UPDATED',
      'Schedule',
      schedule.id,
      `Manually updated passengers inside to ${rawCount}/${schedule.totalSeats}.`
    );
    saveDb(db);
    const vehicle = db.vehicles.find((v) => v.id === schedule.vehicleId);
    res.json({ schedule, capacityInfo: computeCapacityInfo(schedule, db.tickets, db.queues, vehicle) });
  });

  // -------------------- PRIORITY DRIVER EMERGENCY SOS & CITY POLICE --------------------
  app.post('/api/sos', requireRoles('driver', 'station_admin', 'super_admin'), rateLimit(30, 60_000), (req: AuthedRequest, res) => {
    const db = getDb();
    const { tripId, incidentType, description, lat, lng, submittedVia } = req.body || {};
    const validTypes: SOSIncidentType[] = [
      'Robbery or theft on the road',
      'Vehicle hijacking or attempted hijacking',
      'Assault or physical attack',
      'Threats or intimidation',
      'Passenger or cargo theft',
      'Roadside emergency',
      'Other urgent safety incident',
    ];
    if (!validTypes.includes(incidentType)) {
      res.status(400).json({ error: 'Select a valid emergency incident type.' });
      return;
    }

    const driver =
      db.drivers.find((d) => d.id === req.currentUser!.driverId || d.userId === req.currentUser!.id) ||
      db.drivers[0];
    const schedule = db.schedules.find((s) => s.id === tripId) || db.schedules.find((s) => s.driverId === driver.id && s.status === 'In Transit') || db.schedules.find((s) => s.driverId === driver.id);
    if (!driver || !schedule) {
      res.status(400).json({ error: 'Active trip and driver profile required to trigger trip SOS.' });
      return;
    }

    const vehicle = db.vehicles.find((v) => v.id === schedule.vehicleId)!;
    const company = db.companies.find((c) => c.id === schedule.companyId)!;
    const route = db.routes.find((r) => r.id === schedule.routeId)!;
    const nowIso = new Date().toISOString();

    let gpsSnapshot: DriverEmergencyAlert['gpsSnapshot'];
    if (typeof lat === 'number' && typeof lng === 'number') {
      gpsSnapshot = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)), capturedAt: nowIso, isStale: false, ageMinutes: 0 };
    } else if (schedule.gps) {
      const ageMin = Math.round((Date.now() - new Date(schedule.gps.updatedAt).getTime()) / 60_000);
      gpsSnapshot = {
        lat: schedule.gps.lat,
        lng: schedule.gps.lng,
        capturedAt: schedule.gps.updatedAt,
        isStale: ageMin > 5,
        ageMinutes: Math.max(0, ageMin),
      };
    }

    const caseNumber = `SOS-2026-${String(db.sosAlerts.length + 42).padStart(4, '0')}`;
    const alert: DriverEmergencyAlert = {
      id: `sos-${crypto.randomUUID().slice(0, 8)}`,
      caseNumber,
      sourceType: 'driver_sos',
      driverId: driver.id,
      driverName: driver.fullName,
      driverPhone: driver.phone,
      vehicleId: vehicle.id,
      vehicleRegNumber: vehicle.registrationNumber,
      companyId: company.id,
      companyName: company.name,
      tripId: schedule.id,
      routeName: route.name,
      origin: route.origin,
      destination: route.destination,
      incidentType,
      description: typeof description === 'string' && description.trim() ? description.trim() : undefined,
      submittedVia: submittedVia === 'offline_retry' ? 'offline_retry' : 'online',
      gpsSnapshot,
      tripStatusAtIncident: schedule.status,
      status: 'Alert Sent',
      escalationLevel: 0,
      deliveryLogs: [
        { channel: 'Police Dashboard', recipient: 'Adama City Police Emergency Unit', status: 'Delivered', timestamp: nowIso },
        { channel: 'Station Emergency Desk', recipient: 'Adama Smart Station Control', status: 'Delivered', timestamp: nowIso },
        { channel: 'Push / Webhook', recipient: 'Authorized City Police Duty Officers', status: 'Delivered', timestamp: nowIso },
        { channel: 'SMS Gateway (Configured)', recipient: db.settings.smsEmergencyGatewayNumber || db.settings.cityPolicePhone, status: 'Pending Config', timestamp: nowIso },
      ],
      policeNotes: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.sosAlerts.unshift(alert);
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      targetRole: 'city_police',
      title: `URGENT DRIVER SOS: ${caseNumber}`,
      message: `${driver.fullName} (${vehicle.registrationNumber}) on ${route.name}: ${incidentType}.`,
      category: 'SOS',
      read: false,
      createdAt: nowIso,
    });
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      targetRole: 'station_admin',
      title: `Emergency Desk Alert: ${caseNumber}`,
      message: `Driver SOS submitted on ${route.name}. Routed to City Police.`,
      category: 'SOS',
      read: false,
      createdAt: nowIso,
    });
    appendAudit(
      db,
      { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
      'SOS_SUBMITTED',
      'DriverEmergencyAlert',
      caseNumber,
      `Driver SOS (${incidentType}) dispatched via ${alert.submittedVia} to City Police.`
    );
    saveDb(db);
    res.status(201).json({ alert });
  });

  // Passenger Emergency SOS (for passengers inside station or on transit)
  app.post('/api/sos/passenger', rateLimit(25, 60_000), (req: AuthedRequest, res) => {
    const db = getDb();
    const {
      incidentType,
      description,
      reporterName,
      reporterPhone,
      vehicleRegNumber,
      gateNumber,
      lat,
      lng,
      submittedVia,
    } = req.body || {};
    const validTypes: SOSIncidentType[] = [
      'Robbery or theft on the road',
      'Vehicle hijacking or attempted hijacking',
      'Assault or physical attack',
      'Threats or intimidation',
      'Passenger or cargo theft',
      'Roadside emergency',
      'Other urgent safety incident',
    ];
    if (!validTypes.includes(incidentType)) {
      res.status(400).json({ error: 'Select a valid emergency incident type.' });
      return;
    }
    const cleanPhone = (typeof reporterPhone === 'string' && reporterPhone.trim()) || req.currentUser?.phone;
    if (!cleanPhone) {
      res.status(400).json({ error: 'A callback phone number is required for passenger emergency dispatch.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const cleanPlate = typeof vehicleRegNumber === 'string' && vehicleRegNumber.trim() ? vehicleRegNumber.trim().toUpperCase() : 'STATION-PREMISES';
    const matchedVeh = db.vehicles.find((v) => v.registrationNumber.toUpperCase() === cleanPlate);
    const matchedComp = matchedVeh ? db.companies.find((c) => c.id === matchedVeh.companyId) : undefined;
    const caseNumber = `SOS-PAX-${String(db.sosAlerts.length + 42).padStart(4, '0')}`;

    const gpsSnapshot: DriverEmergencyAlert['gpsSnapshot'] =
      typeof lat === 'number' && typeof lng === 'number'
        ? { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)), capturedAt: nowIso, isStale: false, ageMinutes: 0 }
        : undefined;

    const alert: DriverEmergencyAlert = {
      id: `sos-${crypto.randomUUID().slice(0, 8)}`,
      caseNumber,
      sourceType: 'passenger_sos',
      driverId: 'passenger-report',
      driverName: (typeof reporterName === 'string' && reporterName.trim()) || req.currentUser?.fullName || 'Passenger Emergency Caller',
      driverPhone: cleanPhone,
      vehicleId: matchedVeh?.id || 'none',
      vehicleRegNumber: cleanPlate,
      companyId: matchedComp?.id || 'station',
      companyName: matchedComp?.name || 'Adama Smart Station Premises',
      tripId: 'passenger-sos',
      routeName: gateNumber ? `Station Gate ${gateNumber}` : 'Adama Smart Station / Corridor',
      origin: 'Adama',
      destination: 'Emergency Response',
      gateNumber: typeof gateNumber === 'string' && gateNumber.trim() ? gateNumber.trim() : undefined,
      incidentType,
      description: typeof description === 'string' && description.trim() ? description.trim() : undefined,
      submittedVia: submittedVia === 'offline_retry' ? 'offline_retry' : 'online',
      gpsSnapshot,
      tripStatusAtIncident: 'Boarding',
      status: 'Alert Sent',
      escalationLevel: 0,
      deliveryLogs: [
        { channel: 'Police Dashboard', recipient: 'Adama City Police Emergency Unit', status: 'Delivered', timestamp: nowIso },
        { channel: 'Station Emergency Desk', recipient: 'Adama Smart Station Control', status: 'Delivered', timestamp: nowIso },
        { channel: 'SMS Gateway (Configured)', recipient: db.settings.smsEmergencyGatewayNumber || db.settings.cityPolicePhone, status: 'Pending Config', timestamp: nowIso },
      ],
      policeNotes: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.sosAlerts.unshift(alert);
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      targetRole: 'city_police',
      title: `PASSENGER EMERGENCY: ${caseNumber}`,
      message: `${alert.driverName} (${cleanPlate}) reported: ${incidentType}.`,
      category: 'SOS',
      read: false,
      createdAt: nowIso,
    });
    appendAudit(
      db,
      { id: req.currentUser?.id || 'guest', name: alert.driverName, role: req.currentUser?.role || 'passenger' },
      'PASSENGER_SOS_SUBMITTED',
      'DriverEmergencyAlert',
      caseNumber,
      `Passenger SOS (${incidentType}) dispatched via ${alert.submittedVia}.`
    );
    saveDb(db);
    res.status(201).json({ alert });
  });

  // Strictly restricted: only City Police, Super Admin, and Station Emergency Desk (Transport Companies & Passengers blocked)
  app.get('/api/sos', requireRoles('city_police', 'station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    runEscalationCheck(db);
    appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'SOS_INBOX_VIEWED', 'DriverEmergencyAlert', 'ALL', 'Accessed emergency SOS dashboard.');
    saveDb(db);
    res.json({ alerts: db.sosAlerts, escalationMinutes: db.settings.sosEscalationMinutes });
  });

  app.post('/api/sos/:id/action', requireRoles('city_police', 'station_admin', 'super_admin', 'driver'), (req: AuthedRequest, res) => {
    const db = getDb();
    const alert = db.sosAlerts.find((a) => a.id === req.params.id);
    if (!alert) {
      res.status(404).json({ error: 'Emergency alert not found.' });
      return;
    }
    const { action, status, note, assignedOfficer, cancellationReason, outcome } = req.body || {};
    const user = req.currentUser!;
    const nowIso = new Date().toISOString();

    if (user.role === 'driver') {
      // Driver can only mark safe false alarm with mandatory reason on their own SOS
      if (action !== 'cancel_false_alarm' || (user.driverId && alert.driverId !== user.driverId)) {
        res.status(403).json({ error: 'Drivers may only submit a cancellation reason for their own SOS.' });
        return;
      }
      if (typeof cancellationReason !== 'string' || cancellationReason.trim().length < 4) {
        res.status(400).json({ error: 'A clear cancellation reason is required for the audit trail.' });
        return;
      }
      alert.status = 'False Alarm / Cancelled';
      alert.cancellationReason = cancellationReason.trim();
      alert.updatedAt = nowIso;
      appendAudit(db, { id: user.id, name: user.fullName, role: user.role }, 'SOS_CANCELLED_FALSE_ALARM', 'DriverEmergencyAlert', alert.caseNumber, `Reason: ${alert.cancellationReason}`);
      saveDb(db);
      res.json({ alert });
      return;
    }

    if (action === 'escalate') {
      alert.escalationLevel += 1;
      alert.escalatedAt = nowIso;
      alert.updatedAt = nowIso;
      alert.deliveryLogs.push({
        channel: 'Police Dashboard',
        recipient: `Escalation Level ${alert.escalationLevel} — Regional Command & Station Emergency Desk`,
        status: 'Escalated',
        timestamp: nowIso,
      });
      appendAudit(db, { id: user.id, name: user.fullName, role: user.role }, 'SOS_MANUAL_ESCALATED', 'DriverEmergencyAlert', alert.caseNumber, `Escalated to level ${alert.escalationLevel}.`);
      saveDb(db);
      res.json({ alert });
      return;
    }

    // Police status updates & notes
    if (user.role === 'station_admin') {
      res.status(403).json({ error: 'Only authorized City Police or Super Admin officers may modify police response status or investigation notes.' });
      return;
    }

    if (action === 'acknowledge') {
      alert.status = 'Acknowledged by Police';
      alert.acknowledgedBy = user.fullName;
      alert.acknowledgedAt = nowIso;
      alert.assignedOfficer = alert.assignedOfficer || user.fullName;
    }
    if (status) {
      const allowed: SOSStatus[] = ['SOS Submitted', 'Alert Sent', 'Acknowledged by Police', 'Response in Progress', 'Resolved', 'False Alarm / Cancelled'];
      if (!allowed.includes(status)) {
        res.status(400).json({ error: 'Invalid SOS status.' });
        return;
      }
      if (status === 'False Alarm / Cancelled' && (typeof cancellationReason !== 'string' || cancellationReason.trim().length < 4)) {
        res.status(400).json({ error: 'Cancellation requires an audit reason.' });
        return;
      }
      alert.status = status;
      if (cancellationReason) alert.cancellationReason = String(cancellationReason).trim();
    }
    if (typeof assignedOfficer === 'string' && assignedOfficer.trim()) {
      alert.assignedOfficer = assignedOfficer.trim();
    }
    if (typeof note === 'string' && note.trim()) {
      alert.policeNotes.unshift({ author: user.fullName, note: note.trim(), createdAt: nowIso });
    }
    if (typeof outcome === 'string' && outcome.trim()) {
      alert.outcome = outcome.trim();
    }
    alert.updatedAt = nowIso;

    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      targetRole: 'driver',
      title: `SOS Update: ${alert.caseNumber}`,
      message: `City Police updated status to: ${alert.status}.`,
      category: 'SOS',
      read: false,
      createdAt: nowIso,
    });
    appendAudit(db, { id: user.id, name: user.fullName, role: user.role }, 'SOS_UPDATED', 'DriverEmergencyAlert', alert.caseNumber, `Status: ${alert.status}${note ? ' · Note recorded' : ''}`);
    saveDb(db);
    res.json({ alert });
  });

  // -------------------- REPORTS & POLICE CASES --------------------
  app.get('/api/reports', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = req.currentUser!;
    let reports = db.reports;
    if (user.role === 'passenger' || user.role === 'driver') {
      reports = db.reports.filter((r) => r.reporterUserId === user.id);
    } else if (user.role === 'company_admin') {
      // Transport companies see only complaints related to their company, NEVER police investigation notes
      reports = db.reports
        .filter((r) => r.companyId === user.companyId && r.type !== 'stolen_vehicle')
        .map((r) => ({ ...r, investigationNotes: [], outcome: undefined }));
    }
    res.json({ reports });
  });

  app.post('/api/reports', rateLimit(20, 60_000), (req: AuthedRequest, res) => {
    const db = getDb();
    const {
      type,
      reporterName,
      reporterContact,
      vehicleRegNumber,
      driverName,
      destination,
      routeName,
      expectedFareEtb,
      chargedFareEtb,
      lastKnownLocation,
      description,
      companyId,
    } = req.body || {};

    if (!['tariff_violation', 'stolen_vehicle', 'station_incident'].includes(type)) {
      res.status(400).json({ error: 'Invalid report type.' });
      return;
    }
    if (typeof description !== 'string' || description.trim().length < 8) {
      res.status(400).json({ error: 'Please provide a clear description (at least 8 characters).' });
      return;
    }
    const nowIso = new Date().toISOString();
    const prefix = type === 'tariff_violation' ? 'TRF' : type === 'stolen_vehicle' ? 'STN' : 'INC';
    const referenceCode = `RPT-${prefix}-2026-${String(db.reports.length + 15).padStart(3, '0')}`;

    const matchedVehicle = vehicleRegNumber
      ? db.vehicles.find((v) => v.registrationNumber.toLowerCase() === String(vehicleRegNumber).trim().toLowerCase())
      : undefined;
    const matchedDriver = matchedVehicle
      ? db.drivers.find((d) => d.assignedVehicleId === matchedVehicle.id)
      : undefined;
    const cleanDest = typeof destination === 'string' && destination.trim() ? destination.trim() : undefined;
    const matchedRoute =
      (cleanDest && db.routes.find((r) => r.destination.toLowerCase() === cleanDest.toLowerCase())) ||
      (routeName && db.routes.find((r) => r.name.toLowerCase() === String(routeName).trim().toLowerCase())) ||
      (matchedVehicle?.assignedRouteId && db.routes.find((r) => r.id === matchedVehicle.assignedRouteId)) ||
      undefined;

    let resolvedExpectedFare = expectedFareEtb ? Number(expectedFareEtb) : undefined;
    if (type === 'tariff_violation' && (!resolvedExpectedFare || Number.isNaN(resolvedExpectedFare)) && matchedRoute) {
      const matchedTariff = matchedVehicle
        ? findMatchingTariff(
            db.tariffs,
            matchedRoute.id,
            matchedVehicle.vehicleType,
            matchedVehicle.vehicleLevel
          )
        : db.tariffs.find((t) => t.routeId === matchedRoute.id);
      if (matchedTariff) {
        resolvedExpectedFare = matchedTariff.officialFareEtb;
      }
    }

    const resolvedDriverName =
      (typeof driverName === 'string' && driverName.trim()) || matchedDriver?.fullName || undefined;
    const resolvedDestination = cleanDest || matchedRoute?.destination || undefined;
    const resolvedRouteName =
      (typeof routeName === 'string' && routeName.trim()) ||
      matchedRoute?.name ||
      (resolvedDestination ? `Adama → ${resolvedDestination}` : undefined);

    const report = {
      id: `rep-${crypto.randomUUID().slice(0, 8)}`,
      referenceCode,
      type,
      reporterUserId: req.currentUser?.id,
      reporterName: (typeof reporterName === 'string' && reporterName.trim()) || req.currentUser?.fullName || 'Anonymous Passenger',
      reporterContact: (typeof reporterContact === 'string' && reporterContact.trim()) || req.currentUser?.phone || 'Not provided',
      companyId: companyId || matchedVehicle?.companyId,
      vehicleRegNumber: typeof vehicleRegNumber === 'string' && vehicleRegNumber.trim() ? vehicleRegNumber.trim().toUpperCase() : undefined,
      driverName: resolvedDriverName,
      destination: resolvedDestination,
      routeName: resolvedRouteName,
      expectedFareEtb: resolvedExpectedFare,
      chargedFareEtb: chargedFareEtb ? Number(chargedFareEtb) : undefined,
      lastKnownLocation: typeof lastKnownLocation === 'string' && lastKnownLocation.trim() ? lastKnownLocation.trim() : undefined,
      incidentDate: nowIso,
      description: description.trim(),
      verifiedByPolice: false,
      status: 'Submitted' as const,
      investigationNotes: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.reports.unshift(report);
    const targetRole: UserRole = type === 'stolen_vehicle' ? 'city_police' : type === 'tariff_violation' ? 'traffic_police' : 'station_admin';
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      targetRole,
      title: type === 'tariff_violation' ? `Fare Overcharge Complaint: ${referenceCode}` : `New Report: ${referenceCode}`,
      message:
        type === 'tariff_violation'
          ? `Overcharging reported (${report.vehicleRegNumber || 'Plate N/A'}${report.driverName ? ` · Driver: ${report.driverName}` : ''} · ${report.destination || report.routeName || 'Route N/A'}: charged ${report.chargedFareEtb ?? '?'} vs official ${report.expectedFareEtb ?? '?'} ETB).`
          : `${type.replace('_', ' ')} submitted (${vehicleRegNumber || routeName || 'Station'}).`,
      category: type === 'tariff_violation' ? 'Fare' : 'Safety',
      read: false,
      createdAt: nowIso,
    });
    appendAudit(
      db,
      { id: req.currentUser?.id || 'guest', name: report.reporterName, role: req.currentUser?.role || 'passenger' },
      'REPORT_SUBMITTED',
      'PassengerReport',
      referenceCode,
      `Submitted ${type} report.`
    );
    saveDb(db);
    res.status(201).json({ report });
  });

  app.patch('/api/reports/:id', requireRoles('city_police', 'traffic_police', 'station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const report = db.reports.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    const actorRole = req.currentUser!.role;
    if (report.type === 'stolen_vehicle' && (actorRole === 'traffic_police' || actorRole === 'station_admin')) {
      res.status(403).json({ error: 'Only City Police or Super Admin officers may update stolen vehicle cases.' });
      return;
    }
    if (report.type === 'tariff_violation' && actorRole === 'city_police') {
      res.status(403).json({ error: 'Only Traffic Police or Super Admin officers may update tariff violation enforcement cases.' });
      return;
    }
    const { status, verifiedByPolice, note, outcome, assignedTo } = req.body || {};
    const validStatuses: ReportStatus[] = ['Submitted', 'Under Review', 'Verified', 'Assigned', 'Investigating', 'Resolved', 'Rejected'];
    if (status && validStatuses.includes(status)) {
      report.status = status;
    }
    if (typeof verifiedByPolice === 'boolean' && (actorRole === 'city_police' || actorRole === 'traffic_police' || actorRole === 'super_admin')) {
      report.verifiedByPolice = verifiedByPolice;
    }
    if (typeof assignedTo === 'string' && assignedTo.trim()) {
      report.assignedTo = assignedTo.trim();
    }
    if (typeof note === 'string' && note.trim()) {
      report.investigationNotes.unshift({
        author: req.currentUser!.fullName,
        role: actorRole,
        note: note.trim(),
        createdAt: new Date().toISOString(),
      });
    }
    if (typeof outcome === 'string' && outcome.trim()) {
      report.outcome = outcome.trim();
    }
    report.updatedAt = new Date().toISOString();
    appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: actorRole }, 'REPORT_UPDATED', 'PassengerReport', report.referenceCode, `Status: ${report.status}`);
    saveDb(db);
    res.json({ report });
  });

  // Police authorized vehicle & driver registry search
  app.get('/api/police/lookup', requireRoles('city_police', 'traffic_police', 'station_admin', 'super_admin'), (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const db = getDb();
    const vehicles = db.vehicles
      .filter((v) => !q || v.registrationNumber.toLowerCase().includes(q) || v.model.toLowerCase().includes(q))
      .map((v) => ({
        ...v,
        company: db.companies.find((c) => c.id === v.companyId)?.name,
        driver: db.drivers.find((d) => d.assignedVehicleId === v.id),
      }));
    const drivers = db.drivers.filter(
      (d) => !q || d.fullName.toLowerCase().includes(q) || d.licenseNumber.toLowerCase().includes(q)
    );
    res.json({ vehicles, drivers });
  });

  // Police live fleet & active trip compliance monitor
  app.get('/api/police/fleet-monitor', requireRoles('city_police', 'traffic_police', 'super_admin'), (_req, res) => {
    const db = getDb();
    const fleetTrips = db.schedules.map((s) => {
      const vehicle = db.vehicles.find((v) => v.id === s.vehicleId);
      const driver = db.drivers.find((d) => d.id === s.driverId);
      const route = db.routes.find((r) => r.id === s.routeId);
      const company = db.companies.find((c) => c.id === s.companyId);
      const gate = db.gates.find((g) => g.id === s.gateId);
      return {
        scheduleId: s.id,
        routeName: route?.name || 'Route',
        vehicleRegNumber: vehicle?.registrationNumber || 'N/A',
        vehicleVerification: vehicle?.verificationStatus || 'Pending',
        insuranceExpiry: vehicle?.insuranceExpiry || 'N/A',
        driverName: driver?.fullName || 'N/A',
        driverLicense: driver?.licenseNumber || 'N/A',
        driverVerification: driver?.verificationStatus || 'Pending',
        companyName: company?.name || 'N/A',
        gateNumber: gate?.gateNumber || 'TBD',
        status: s.status,
        departureTime: s.departureTime,
        gps: s.gps,
        capacityInfo: computeCapacityInfo(s, db.tickets, db.queues, vehicle),
      };
    });
    res.json({ fleetTrips });
  });

  // -------------------- AUTOMATIC VEHICLE ENTRY & EXIT GATE ACCESS --------------------
  function buildGatePeriodReport(
    period: 'daily' | 'weekly' | 'monthly',
    logs: VehicleGateLog[],
    attempts: GateSecurityAttempt[],
    vehicles: Vehicle[]
  ): GatePeriodReport {
    const now = Date.now();
    const days = period === 'daily' ? 1 : period === 'weekly' ? 7 : 30;
    const cutoffMs = now - days * 24 * 60 * 60_000;
    const periodLogs = logs.filter((l) => {
      const ts = new Date(l.timestamp).getTime();
      return !Number.isNaN(ts) && ts >= cutoffMs;
    });
    const periodAttempts = attempts.filter((a) => {
      const ts = new Date(a.timestamp).getTime();
      return !Number.isNaN(ts) && ts >= cutoffMs;
    });

    const entriesCount = periodLogs.filter((l) => l.direction === 'Entry').length;
    const exitsCount = periodLogs.filter((l) => l.direction === 'Exit').length;
    const uniqueVehicles = new Set(periodLogs.map((l) => l.vehicleId)).size;
    const dwellVals = periodLogs
      .map((l) => l.dwellMinutes)
      .filter((m): m is number => typeof m === 'number' && Number.isFinite(m) && m >= 0);
    const avgDwellMinutes =
      dwellVals.length > 0 ? Math.round(dwellVals.reduce((a, b) => a + b, 0) / dwellVals.length) : null;
    const manualVerificationsCount = periodLogs.filter((l) => l.scanMethod === 'Manual Verification').length;

    const destAcc = new Map<string, { entries: number; exits: number; dwell: number[] }>();
    for (const l of periodLogs) {
      const veh = vehicles.find((v) => v.id === l.vehicleId);
      const dest = l.destination || veh?.destination || 'Unassigned';
      const cur = destAcc.get(dest) || { entries: 0, exits: 0, dwell: [] };
      if (l.direction === 'Entry') cur.entries += 1;
      else cur.exits += 1;
      if (typeof l.dwellMinutes === 'number' && l.dwellMinutes >= 0) {
        cur.dwell.push(l.dwellMinutes);
      }
      destAcc.set(dest, cur);
    }

    const byDestination = Array.from(destAcc.entries())
      .map(([destination, val]) => ({
        destination,
        entries: val.entries,
        exits: val.exits,
        avgDwellMinutes:
          val.dwell.length > 0 ? Math.round(val.dwell.reduce((a, b) => a + b, 0) / val.dwell.length) : null,
      }))
      .sort((a, b) => b.entries + b.exits - (a.entries + a.exits));

    const chartSeries = byDestination.map((row) => ({
      label: row.destination,
      Entries: row.entries,
      Exits: row.exits,
      TotalScans: row.entries + row.exits,
    }));

    const typeLvlAcc = new Map<string, { vehicleType: string; vehicleLevel?: number; entries: number; exits: number }>();
    for (const l of periodLogs) {
      const veh = vehicles.find((v) => v.id === l.vehicleId);
      const cat = normalizeVehicleCategory(l.vehicleType || veh?.vehicleType);
      const lvl = l.vehicleLevel || veh?.vehicleLevel;
      const key = `${cat}|${lvl || ''}`;
      const cur = typeLvlAcc.get(key) || { vehicleType: cat, vehicleLevel: lvl, entries: 0, exits: 0 };
      if (l.direction === 'Entry') cur.entries += 1;
      else cur.exits += 1;
      typeLvlAcc.set(key, cur);
    }
    const byTypeAndLevel = Array.from(typeLvlAcc.values())
      .map((row) => ({ ...row, total: row.entries + row.exits }))
      .sort((a, b) => b.total - a.total);

    return {
      period,
      label: period === 'daily' ? 'Last 24 Hours (Daily)' : period === 'weekly' ? 'Last 7 Days (Weekly)' : 'Last 30 Days (Monthly)',
      entriesCount,
      exitsCount,
      totalScans: periodLogs.length,
      uniqueVehicles,
      avgDwellMinutes,
      manualVerificationsCount,
      rejectedCount: periodAttempts.length,
      chartSeries,
      byDestination,
      byTypeAndLevel,
    };
  }

  function buildGateDashboardPayload(db: StationDatabase, companyFilterId?: string): GateDashboardBundle {
    const rawVehicles = companyFilterId ? db.vehicles.filter((v) => v.companyId === companyFilterId) : db.vehicles;
    const rawDrivers = companyFilterId ? db.drivers.filter((d) => d.companyId === companyFilterId) : db.drivers;
    const rawCompanies = companyFilterId ? db.companies.filter((c) => c.id === companyFilterId) : db.companies;
    const rawLogs = companyFilterId ? db.vehicleGateLogs.filter((l) => l.companyId === companyFilterId) : db.vehicleGateLogs;
    const attempts = db.gateSecurityAttempts || [];

    const enrichedVehicles: GateVehicleSummary[] = rawVehicles.map((v, idx) => {
      ensureVehicleIdentity(v, db.routes, idx + 1);
      const cmp = db.companies.find((c) => c.id === v.companyId);
      const drv = db.drivers.find((d) => d.assignedVehicleId === v.id);
      if (drv) {
        ensureDriverBadge(drv, db.vehicles, db.companies);
      }
      return {
        ...v,
        companyName: cmp?.name || 'Unassigned',
        companyCode: cmp?.code || '—',
        driverId: drv?.id,
        driverName: drv?.fullName,
        driverPhone: drv?.phone,
        driverLicense: drv?.licenseNumber,
        driverBadgeCode: drv?.badgeCode,
        driverBadgeQrPayload: drv?.badgeQrPayload,
        driverVerificationStatus: drv?.verificationStatus,
      };
    });

    const minibuses = enrichedVehicles.filter((v) => v.vehicleType === 'Minibus');
    const insideStationCount = enrichedVehicles.filter((v) => v.stationPresenceStatus === 'Inside Station').length;
    const exitedCount = enrichedVehicles.filter(
      (v) =>
        v.stationPresenceStatus === 'Departed' ||
        v.stationPresenceStatus === 'Exited' ||
        v.stationPresenceStatus === 'Outside Station' ||
        v.stationPresenceStatus === 'In Service'
    ).length;
    const waitingToEnterCount = enrichedVehicles.filter(
      (v) => !v.stationPresenceStatus || v.stationPresenceStatus === 'Waiting to Enter'
    ).length;
    const inServiceCount = enrichedVehicles.filter((v) => v.stationPresenceStatus === 'In Service').length;

    const todayCutoff = Date.now() - 24 * 60 * 60_000;
    const todayLogs = rawLogs.filter((l) => new Date(l.timestamp).getTime() >= todayCutoff);

    const destGroupsMap = new Map<string, GateDestinationGroup>();
    for (const v of enrichedVehicles) {
      const dest = v.destination || 'Unassigned';
      const routeLabel = v.assignedRouteName || `${v.startingStation || 'Adama Main Station'} → ${dest}`;
      const existing = destGroupsMap.get(dest) || {
        destination: dest,
        routeName: routeLabel,
        totalVehicles: 0,
        minibusCount: 0,
        insideCount: 0,
        exitedCount: 0,
        waitingCount: 0,
        vehicles: [],
      };
      existing.totalVehicles += 1;
      if (v.vehicleType === 'Minibus') existing.minibusCount += 1;
      if (v.stationPresenceStatus === 'Inside Station') existing.insideCount += 1;
      else if (v.stationPresenceStatus === 'Waiting to Enter' || !v.stationPresenceStatus) existing.waitingCount += 1;
      else existing.exitedCount += 1;
      existing.vehicles.push(v);
      destGroupsMap.set(dest, existing);
    }

    const groupedByDestination = Array.from(destGroupsMap.values()).sort(
      (a, b) => b.totalVehicles - a.totalVehicles || a.destination.localeCompare(b.destination)
    );

    const openVisits = (db.vehicleVisits || []).filter((v) => v.status === 'OPEN');
    const scanners = (db.scannerDevices || []).map(sanitizeScannerDevice);
    const nowMs = Date.now();
    const onlineControllersCount = scanners.filter(
      (s) => s.status === 'Active' && s.lastSeenAt && nowMs - new Date(s.lastSeenAt).getTime() <= 90_000
    ).length;
    const barrierFaultsCount = scanners.filter(
      (s) => s.barrierState === 'FAULT' || s.safetySensors?.emergencyStopPressed
    ).length;

    return {
      vehicles: enrichedVehicles,
      routes: db.routes,
      companies: rawCompanies,
      drivers: rawDrivers,
      logs: rawLogs,
      securityAttempts: attempts,
      scannerDevices: scanners,
      vehicleVisits: db.vehicleVisits || [],
      barrierCommands: (db.barrierCommands || []).slice(0, 60),
      deviceErrorLogs: (db.deviceErrorLogs || []).slice(0, 60),
      stats: {
        totalRegisteredMinibuses: minibuses.length,
        totalRegisteredVehicles: enrichedVehicles.length,
        verifiedMinibuses: minibuses.filter((v) => v.verificationStatus === 'Verified').length,
        insideStationCount,
        exitedCount,
        waitingToEnterCount,
        inServiceCount,
        totalScans: rawLogs.length,
        todayEntriesCount: todayLogs.filter((l) => l.direction === 'Entry').length,
        todayExitsCount: todayLogs.filter((l) => l.direction === 'Exit').length,
        rejectedAttemptsCount: attempts.length,
        openVisitsCount: openVisits.length,
        barrierFaultsCount,
        onlineControllersCount,
      },
      groupedByDestination,
      reports: {
        daily: buildGatePeriodReport('daily', rawLogs, attempts, rawVehicles),
        weekly: buildGatePeriodReport('weekly', rawLogs, attempts, rawVehicles),
        monthly: buildGatePeriodReport('monthly', rawLogs, attempts, rawVehicles),
      },
    };
  }

  app.get(
    '/api/gate-access/dashboard',
    requireRoles('station_admin', 'super_admin', 'station_employee', 'company_admin', 'city_police', 'traffic_police'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const user = req.currentUser!;
      const companyFilterId = user.role === 'company_admin' && user.companyId ? user.companyId : undefined;
      res.json(buildGateDashboardPayload(db, companyFilterId));
    }
  );

  app.get(
    '/api/gate-access/logs',
    requireRoles('station_admin', 'super_admin', 'station_employee', 'company_admin', 'city_police', 'traffic_police', 'driver'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const user = req.currentUser!;
      let logs = db.vehicleGateLogs;
      if (user.role === 'driver') {
        logs = logs.filter((l) => l.driverId === user.driverId);
      } else if (user.role === 'company_admin' && user.companyId) {
        logs = logs.filter((l) => l.companyId === user.companyId);
      }
      const direction = typeof req.query.direction === 'string' ? req.query.direction : '';
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      if (direction === 'Entry' || direction === 'Exit') {
        logs = logs.filter((l) => l.direction === direction);
      }
      if (q) {
        logs = logs.filter(
          (l) =>
            l.driverName.toLowerCase().includes(q) ||
            l.badgeCode.toLowerCase().includes(q) ||
            (l.vehicleCode || '').toLowerCase().includes(q) ||
            (l.destination || '').toLowerCase().includes(q) ||
            l.expectedPlate.toLowerCase().includes(q) ||
            l.companyName.toLowerCase().includes(q) ||
            l.logCode.toLowerCase().includes(q)
        );
      }
      res.json({ logs });
    }
  );

  app.post(
    '/api/gate-access/recognize-plate',
    requireRoles('station_admin', 'super_admin', 'station_employee'),
    rateLimit(20, 60_000),
    async (req: AuthedRequest, res) => {
      const { imageDataUrl } = req.body || {};
      if (typeof imageDataUrl !== 'string' || imageDataUrl.length > 4_500_000) {
        res.status(400).json({ error: 'Provide a valid vehicle number plate image under 3.5 MB.' });
        return;
      }
      const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(imageDataUrl.trim());
      if (!match) {
        res.status(400).json({ error: 'Image must be a base64 JPEG, PNG, or WebP capture.' });
        return;
      }
      const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
      const base64Data = match[2];

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Camera number plate recognition is unavailable (GEMINI_API_KEY not configured). Proceed with QR code scan or enter the plate manually.',
        });
        return;
      }

      try {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  inlineData: {
                    mimeType,
                    data: base64Data,
                  },
                },
                {
                  text: 'Inspect this vehicle gate camera image and read the license plate / registration number (commonly Ethiopian Oromia plates like OR-3-A48291, ET-..., AA-...). Return clean uppercase alphanumeric characters with hyphens if present, or empty string if unreadable.',
                },
              ],
            },
          ],
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                detected: { type: Type.BOOLEAN },
                plateText: { type: Type.STRING },
                confidence: { type: Type.STRING, enum: ['high', 'medium', 'low'] },
                notes: { type: Type.STRING },
              },
              required: ['detected', 'plateText', 'confidence'],
            },
          },
        });

        const parsed = JSON.parse(response.text || '{}') as {
          detected?: boolean;
          plateText?: string;
          confidence?: string;
          notes?: string;
        };
        const cleanedPlate = (parsed.plateText || '').trim().toUpperCase().replace(/\s+/g, '-');
        const db = getDb();
        appendAudit(
          db,
          { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
          'GATE_PLATE_OCR_RUN',
          'GateCamera',
          cleanedPlate || 'UNREADABLE',
          `Camera OCR confidence: ${parsed.confidence || 'low'}`
        );
        saveDb(db);
        res.json({
          detected: Boolean(parsed.detected && cleanedPlate),
          plateText: cleanedPlate,
          confidence: parsed.confidence || 'low',
          notes: parsed.notes || '',
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Plate recognition failed.';
        res.status(502).json({ error: `Camera number plate recognition error: ${message}` });
      }
    }
  );

  function isSafeBarrierWebhookUrl(rawUrl: string): boolean {
    try {
      const parsed = new URL(rawUrl.trim());
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
      const host = parsed.hostname.toLowerCase();
      if (
        host === '169.254.169.254' ||
        host === '169.254.170.2' ||
        host === 'metadata.google.internal' ||
        host === '0.0.0.0'
      ) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  function maskQrSecret(rawInput: string): string {
    const trimmed = String(rawInput || '').trim();
    if (!trimmed) return 'EMPTY';
    const hashShort = hashQrToken(trimmed).slice(0, 8);
    if (trimmed.startsWith('VQR-') || trimmed.length > 16) {
      return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)} (sha256:${hashShort})`;
    }
    return trimmed.slice(0, 32);
  }

  function signBarrierCommand(payload: {
    commandCode: string;
    gateDeviceCode: string;
    command: 'OPEN_GATE' | 'KEEP_CLOSED';
    issuedAt: string;
    expiresAt: string;
    idempotencyKey: string;
  }): string {
    const canonical = [
      payload.commandCode,
      payload.gateDeviceCode,
      payload.command,
      payload.issuedAt,
      payload.expiresAt,
      payload.idempotencyKey,
    ].join('|');
    return crypto.createHmac('sha256', SESSION_SECRET).update(canonical).digest('hex');
  }

  function issueBarrierCommand(
    db: StationDatabase,
    device: StoredScannerDevice | undefined,
    params: {
      direction: GateDirection;
      gateCheckpoint: string;
      command: 'OPEN_GATE' | 'KEEP_CLOSED';
      source: BarrierCommand['source'];
      idempotencyKey: string;
      authorizedBy: string;
      vehicleId?: string;
      registrationNumber?: string;
      reason?: string;
      bypassCooldown?: boolean;
    }
  ): { barrierStatus: BarrierActionStatus; barrierCommandRecord?: BarrierCommand; blockedReason?: string } {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (!db.barrierCommands) db.barrierCommands = [];
    // Expire any pending commands past TTL
    for (const cmd of db.barrierCommands) {
      if (cmd.executionState === 'PENDING' && new Date(cmd.expiresAt).getTime() <= nowMs) {
        cmd.executionState = 'EXPIRED';
      }
    }

    if (!device) {
      return { barrierStatus: params.command === 'KEEP_CLOSED' ? 'KEEP_CLOSED' : 'NOT_CONFIGURED' };
    }

    if (params.command === 'KEEP_CLOSED') {
      const cmdCode = `BCMD-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      const expiresAt = new Date(nowMs + 15_000).toISOString();
      const record: BarrierCommand = {
        id: `bcmd-${crypto.randomUUID().slice(0, 8)}`,
        commandCode: cmdCode,
        gateDeviceId: device.id,
        gateDeviceCode: device.deviceCode,
        gateCheckpoint: params.gateCheckpoint,
        direction: params.direction,
        command: 'KEEP_CLOSED',
        source: params.source,
        executionState: 'EXECUTED',
        idempotencyKey: params.idempotencyKey || cmdCode,
        issuedAt: nowIso,
        expiresAt,
        acknowledgedAt: nowIso,
        hmacSignature: signBarrierCommand({
          commandCode: cmdCode,
          gateDeviceCode: device.deviceCode,
          command: 'KEEP_CLOSED',
          issuedAt: nowIso,
          expiresAt,
          idempotencyKey: params.idempotencyKey || cmdCode,
        }),
        vehicleId: params.vehicleId,
        registrationNumber: params.registrationNumber,
        authorizedBy: params.authorizedBy,
        reason: params.reason,
      };
      db.barrierCommands.unshift(record);
      if (db.barrierCommands.length > 150) db.barrierCommands.length = 150;
      return { barrierStatus: 'KEEP_CLOSED', barrierCommandRecord: record };
    }

    if (!device.barrierEnabled) {
      return { barrierStatus: 'NOT_CONFIGURED' };
    }

    // Safety interlocks: emergency stop, fault state, manual release, or duplicate activation cooldown
    if (device.safetySensors?.emergencyStopPressed) {
      const msg = `Safety interlock active: Emergency Stop engaged at ${device.gateCheckpoint}.`;
      const cmdCode = `BCMD-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      const expiresAt = new Date(nowMs + 15_000).toISOString();
      const blockedCmd: BarrierCommand = {
        id: `bcmd-${crypto.randomUUID().slice(0, 8)}`,
        commandCode: cmdCode,
        gateDeviceId: device.id,
        gateDeviceCode: device.deviceCode,
        gateCheckpoint: params.gateCheckpoint,
        direction: params.direction,
        command: 'KEEP_CLOSED',
        source: 'SAFETY_INTERLOCK',
        executionState: 'BLOCKED',
        idempotencyKey: params.idempotencyKey || cmdCode,
        issuedAt: nowIso,
        expiresAt,
        hmacSignature: signBarrierCommand({
          commandCode: cmdCode,
          gateDeviceCode: device.deviceCode,
          command: 'KEEP_CLOSED',
          issuedAt: nowIso,
          expiresAt,
          idempotencyKey: params.idempotencyKey || cmdCode,
        }),
        vehicleId: params.vehicleId,
        registrationNumber: params.registrationNumber,
        authorizedBy: params.authorizedBy,
        reason: msg,
        faultCode: 'E_STOP_ACTIVE',
      };
      db.barrierCommands.unshift(blockedCmd);
      return { barrierStatus: 'KEEP_CLOSED', barrierCommandRecord: blockedCmd, blockedReason: msg };
    }

    if (device.barrierState === 'FAULT') {
      const msg = `Barrier fault active at ${device.gateCheckpoint}: ${device.lastFaultMessage || 'Acknowledge fault before opening.'}`;
      return { barrierStatus: 'KEEP_CLOSED', blockedReason: msg };
    }

    if (!params.bypassCooldown && device.lastBarrierActionAt) {
      const secSinceLast = (nowMs - new Date(device.lastBarrierActionAt).getTime()) / 1000;
      if (secSinceLast >= 0 && secSinceLast < 8) {
        const msg = `Duplicate barrier pulse suppressed (${Math.round(secSinceLast)}s since previous activation).`;
        return { barrierStatus: 'KEEP_CLOSED', blockedReason: msg };
      }
    }

    const cmdCode = `BCMD-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const expiresAt = new Date(nowMs + 15_000).toISOString();
    const hmacSignature = signBarrierCommand({
      commandCode: cmdCode,
      gateDeviceCode: device.deviceCode,
      command: 'OPEN_GATE',
      issuedAt: nowIso,
      expiresAt,
      idempotencyKey: params.idempotencyKey || cmdCode,
    });

    const record: BarrierCommand = {
      id: `bcmd-${crypto.randomUUID().slice(0, 8)}`,
      commandCode: cmdCode,
      gateDeviceId: device.id,
      gateDeviceCode: device.deviceCode,
      gateCheckpoint: params.gateCheckpoint,
      direction: params.direction,
      command: 'OPEN_GATE',
      source: params.source,
      executionState: device.barrierControllerUrl ? 'PENDING' : 'EXECUTED',
      idempotencyKey: params.idempotencyKey || cmdCode,
      issuedAt: nowIso,
      expiresAt,
      acknowledgedAt: device.barrierControllerUrl ? undefined : nowIso,
      hmacSignature,
      vehicleId: params.vehicleId,
      registrationNumber: params.registrationNumber,
      authorizedBy: params.authorizedBy,
      reason: params.reason,
    };

    device.lastBarrierActionAt = nowIso;
    device.barrierState = 'OPEN';
    db.barrierCommands.unshift(record);
    if (db.barrierCommands.length > 150) db.barrierCommands.length = 150;

    if (device.barrierControllerUrl && isSafeBarrierWebhookUrl(device.barrierControllerUrl)) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1500);
      fetch(device.barrierControllerUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Barrier-Command-Hmac': hmacSignature,
        },
        body: JSON.stringify({
          commandId: record.id,
          commandCode: record.commandCode,
          command: 'OPEN_GATE',
          deviceCode: device.deviceCode,
          gateCheckpoint: device.gateCheckpoint,
          issuedAt: nowIso,
          expiresAt,
          idempotencyKey: record.idempotencyKey,
        }),
        signal: controller.signal,
      })
        .catch(() => {})
        .finally(() => clearTimeout(timeout));
    }

    return { barrierStatus: 'OPEN_TRIGGERED', barrierCommandRecord: record };
  }

  function triggerBarrierSignal(
    device: StoredScannerDevice | undefined,
    command: 'OPEN_GATE' | 'KEEP_CLOSED',
    metadata: Record<string, unknown>
  ): BarrierActionStatus {
    const db = getDb();
    const res = issueBarrierCommand(db, device, {
      direction: device?.direction || 'Entry',
      gateCheckpoint: device?.gateCheckpoint || 'Entry Gate A',
      command,
      source: 'AUTO_SCAN',
      idempotencyKey: String(metadata.logCode || crypto.randomUUID()),
      authorizedBy: String(metadata.authorizedBy || device?.deviceCode || 'Gate System'),
      vehicleId: typeof metadata.vehicleId === 'string' ? metadata.vehicleId : undefined,
      registrationNumber: typeof metadata.registrationNumber === 'string' ? metadata.registrationNumber : undefined,
      reason: typeof metadata.reason === 'string' ? metadata.reason : undefined,
    });
    return res.barrierStatus;
  }

  interface GateActorContext {
    kind: 'scanner_device' | 'user';
    actorId: string;
    actorName: string;
    actorRole: UserRole;
    driverId?: string;
    scannerDevice?: StoredScannerDevice;
  }

  function resolveGateActor(req: AuthedRequest, requestedScannerId?: string): { ok: true; ctx: GateActorContext } | { ok: false; status: number; error: string } {
    const db = getDb();
    const headerDeviceId =
      (typeof req.headers['x-scanner-device-id'] === 'string' && req.headers['x-scanner-device-id'].trim()) || '';
    const headerApiKey =
      (typeof req.headers['x-scanner-api-key'] === 'string' && req.headers['x-scanner-api-key'].trim()) || '';

    if (headerDeviceId || headerApiKey) {
      if (!headerDeviceId || !headerApiKey) {
        return {
          ok: false,
          status: 401,
          error: 'Both X-Scanner-Device-Id and X-Scanner-Api-Key headers are required for hardware scanner authentication.',
        };
      }
      const device = (db.scannerDevices || []).find(
        (d) => d.id === headerDeviceId || d.deviceCode.toUpperCase() === headerDeviceId.toUpperCase()
      );
      if (!device || !verifyPassword(headerApiKey, device.apiKeyHash)) {
        return {
          ok: false,
          status: 401,
          error: 'Invalid hardware scanner credentials.',
        };
      }
      if (device.status !== 'Active') {
        return {
          ok: false,
          status: 403,
          error: `Scanner device ${device.deviceCode} is disabled by Adama City Transport Agency.`,
        };
      }
      return {
        ok: true,
        ctx: {
          kind: 'scanner_device',
          actorId: device.id,
          actorName: `${device.name} (${device.deviceCode})`,
          actorRole: 'station_admin',
          scannerDevice: device,
        },
      };
    }

    if (!req.currentUser) {
      return {
        ok: false,
        status: 401,
        error: 'Authentication required. Sign in or provide hardware scanner headers.',
      };
    }

    if (!['station_admin', 'super_admin', 'station_employee', 'driver'].includes(req.currentUser.role)) {
      return {
        ok: false,
        status: 403,
        error: 'Insufficient permissions for gate scanning.',
      };
    }

    let boundDevice: StoredScannerDevice | undefined;
    if (typeof requestedScannerId === 'string' && requestedScannerId.trim()) {
      boundDevice = (db.scannerDevices || []).find(
        (d) => d.id === requestedScannerId.trim() || d.deviceCode === requestedScannerId.trim()
      );
      if (!boundDevice) {
        return { ok: false, status: 404, error: 'Selected scanner device was not found.' };
      }
      if (boundDevice.status !== 'Active') {
        return { ok: false, status: 403, error: `Selected scanner device ${boundDevice.deviceCode} is currently Disabled.` };
      }
    }

    return {
      ok: true,
      ctx: {
        kind: 'user',
        actorId: req.currentUser.id,
        actorName: req.currentUser.fullName,
        actorRole: req.currentUser.role,
        driverId: req.currentUser.driverId,
        scannerDevice: boundDevice,
      },
    };
  }

  function processGateScanEvent(
    db: StationDatabase,
    ctx: GateActorContext,
    input: {
      qrTokenOrInput: unknown;
      direction?: unknown;
      gateCheckpoint?: unknown;
      detectedPlate?: unknown;
      plateConfidenceNote?: unknown;
      mismatchOverrideReason?: unknown;
      scanMethod?: unknown;
      manualVerificationReason?: unknown;
      expectedRouteId?: unknown;
      idempotencyKey?: unknown;
      capturedAt?: unknown;
      syncedOffline?: unknown;
      manualPaymentMethod?: unknown;
      exitFeeOverrideReason?: unknown;
    }
  ): { status: number; body: Record<string, unknown> } {
    const rawVal = typeof input.qrTokenOrInput === 'string' ? input.qrTokenOrInput.trim() : '';
    if (!rawVal) {
      return {
        status: 400,
        body: { error: 'Scan a valid Vehicle QR Token or provide manual verification details.' },
      };
    }

    const nowIso = new Date().toISOString();
    const capturedAtIso =
      typeof input.capturedAt === 'string' && !Number.isNaN(new Date(input.capturedAt).getTime())
        ? new Date(input.capturedAt).toISOString()
        : nowIso;
    const syncedOffline = Boolean(input.syncedOffline);
    const scannerDevice = ctx.scannerDevice;

    const requestedDir: GateDirection | 'Auto' =
      input.direction === 'Entry' || input.direction === 'Exit'
        ? input.direction
        : scannerDevice
        ? scannerDevice.direction
        : 'Auto';

    const defaultCheckpoint =
      typeof input.gateCheckpoint === 'string' && input.gateCheckpoint.trim()
        ? input.gateCheckpoint.trim()
        : scannerDevice?.gateCheckpoint || (requestedDir === 'Exit' ? 'Exit Gate B' : 'Entry Gate A');

    const resolvedScanMethod: GateScanMethod =
      input.scanMethod === 'Manual Verification' ? 'Manual Verification' : 'Automatic QR';

    const idempotencyKey = typeof input.idempotencyKey === 'string' ? input.idempotencyKey.trim() : '';
    if (idempotencyKey) {
      const nowCheck = Date.now();
      for (const [k, v] of gateIdempotencyCache.entries()) {
        if (v.expiresAt < nowCheck) gateIdempotencyCache.delete(k);
      }
      const cached = gateIdempotencyCache.get(idempotencyKey);
      if (cached) {
        return {
          status: 200,
          body: { ...(cached.body as Record<string, unknown>), idempotentReplay: true },
        };
      }
    }

    function recordSecurityAttempt(
      status: GateSecurityAttempt['status'],
      reason: string
    ): GateSecurityAttempt {
      const maskedCode = maskQrSecret(rawVal);
      const attempt: GateSecurityAttempt = {
        id: `gsec-${crypto.randomUUID().slice(0, 8)}`,
        scannedCode: maskedCode,
        directionAttempted: requestedDir,
        gateCheckpoint: defaultCheckpoint,
        scannerDeviceId: scannerDevice?.id,
        scannerDeviceCode: scannerDevice?.deviceCode,
        status,
        reason,
        actorName: ctx.actorName,
        timestamp: nowIso,
      };
      if (!db.gateSecurityAttempts) db.gateSecurityAttempts = [];
      db.gateSecurityAttempts.unshift(attempt);
      if (db.gateSecurityAttempts.length > 200) {
        db.gateSecurityAttempts.length = 200;
      }
      appendAudit(
        db,
        { id: ctx.actorId, name: ctx.actorName, role: ctx.actorRole },
        'GATE_SECURITY_REJECTED',
        'GateScanner',
        maskedCode,
        `${status}: ${reason}`
      );
      saveDb(db);
      return attempt;
    }

    // Enforce scanner device direction lock
    if (scannerDevice && requestedDir !== 'Auto' && requestedDir !== scannerDevice.direction) {
      const reason = `Scanner device ${scannerDevice.deviceCode} is locked to ${scannerDevice.direction} Gate only and cannot record ${requestedDir} scans.`;
      const securityAttempt = recordSecurityAttempt('Blocked - Scanner Auth/Direction', reason);
      return {
        status: 403,
        body: {
          error: reason,
          barrierCommand: 'KEEP_CLOSED',
          barrierStatus: triggerBarrierSignal(scannerDevice, 'KEEP_CLOSED', { reason }),
          securityAttempt,
        },
      };
    }

    if (resolvedScanMethod === 'Manual Verification') {
      const isAdmin =
        ctx.kind === 'user' &&
        (ctx.actorRole === 'station_admin' || ctx.actorRole === 'super_admin' || ctx.actorRole === 'station_employee');
      if (!isAdmin) {
        return {
          status: 403,
          body: {
            error: 'Manual gate verification fallback is restricted to authorized Station Administrators.',
            barrierCommand: 'KEEP_CLOSED',
          },
        };
      }
      if (typeof input.manualVerificationReason !== 'string' || input.manualVerificationReason.trim().length < 5) {
        return {
          status: 400,
          body: {
            error: 'Provide a manual verification note (at least 5 characters, e.g. QR sticker damaged / scanner offline).',
            barrierCommand: 'KEEP_CLOSED',
          },
        };
      }
    }

    // Ensure all vehicles have cryptographic qrToken hydrated before lookup
    db.vehicles.forEach((v, idx) => ensureVehicleIdentity(v, db.routes, idx + 1));

    // Check REVOKED QR tokens FIRST before any vehicle resolution
    const tokenHash = hashQrToken(rawVal);
    const vehicleWithRevokedToken = db.vehicles.find((v) =>
      (v.revokedQrTokens || []).some((rev) => rev.tokenHash === tokenHash)
    );
    if (vehicleWithRevokedToken) {
      const revokedEntry = (vehicleWithRevokedToken.revokedQrTokens || []).find((r) => r.tokenHash === tokenHash);
      const reason = `REVOKED QR REJECTED: Presented QR pass (v${revokedEntry?.version || '?'}) for ${vehicleWithRevokedToken.registrationNumber} was revoked on ${revokedEntry?.revokedAt?.slice(0, 10) || 'record'} (${revokedEntry?.reason || 'compromised'}). Present current v${vehicleWithRevokedToken.qrVersion || 1} pass.`;
      const securityAttempt = recordSecurityAttempt('Rejected - Revoked QR', reason);
      db.notifications.unshift({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        targetRole: 'station_admin',
        title: `REVOKED QR ALERT: ${vehicleWithRevokedToken.registrationNumber}`,
        message: `Revoked QR pass scanned at ${defaultCheckpoint}. Gate barrier kept closed.`,
        category: 'Safety',
        read: false,
        createdAt: nowIso,
      });
      saveDb(db);
      return {
        status: 403,
        body: {
          error: reason,
          rejectedRevoked: true,
          barrierCommand: 'KEEP_CLOSED',
          barrierStatus: triggerBarrierSignal(scannerDevice, 'KEEP_CLOSED', { reason }),
          securityAttempt,
        },
      };
    }

    let vehicle: Vehicle | undefined;
    let driver: typeof db.drivers[number] | undefined;

    if (resolvedScanMethod === 'Automatic QR') {
      // Cryptographic token matching ONLY (never trust editable plate strings in automatic QR mode)
      vehicle = db.vehicles.find(
        (v) => v.qrToken === rawVal || v.qrPayload === rawVal
      );
      if (vehicle) {
        driver = db.drivers.find((d) => d.assignedVehicleId === vehicle!.id);
      } else {
        driver = db.drivers.find((d) => d.badgeQrPayload && d.badgeQrPayload === rawVal);
        if (driver?.assignedVehicleId) {
          vehicle = db.vehicles.find((v) => v.id === driver!.assignedVehicleId);
        }
      }
    } else {
      // Admin Manual Verification fallback allows plate / vehicleCode / token lookup
      const tokenUpper = rawVal.toUpperCase();
      const tokenPlateNorm = normalizePlate(rawVal);
      vehicle = db.vehicles.find(
        (v) =>
          v.qrToken === rawVal ||
          (v.vehicleCode && v.vehicleCode.toUpperCase() === tokenUpper) ||
          v.id.toUpperCase() === tokenUpper ||
          (tokenPlateNorm.length >= 4 && normalizePlate(v.registrationNumber) === tokenPlateNorm)
      );
      if (vehicle) {
        driver = db.drivers.find((d) => d.assignedVehicleId === vehicle!.id);
      } else {
        driver = db.drivers.find(
          (d) =>
            (d.badgeCode && d.badgeCode.toUpperCase() === tokenUpper) ||
            (d.badgeQrPayload && d.badgeQrPayload.toUpperCase() === tokenUpper) ||
            d.id.toUpperCase() === tokenUpper
        );
        if (driver?.assignedVehicleId) {
          vehicle = db.vehicles.find((v) => v.id === driver!.assignedVehicleId);
        }
      }
    }

    if (!vehicle) {
      const reason =
        resolvedScanMethod === 'Automatic QR'
          ? `UNREGISTERED OR INVALID QR TOKEN REJECTED: Credential ${maskQrSecret(rawVal)} does not match an active registered vehicle QR pass.`
          : `UNREGISTERED VEHICLE REJECTED: "${rawVal.slice(0, 24)}" is not registered in the Adama Smart Station vehicle registry.`;
      const securityAttempt = recordSecurityAttempt('Rejected - Unregistered', reason);
      return {
        status: 404,
        body: {
          error: reason,
          rejectedUnregistered: true,
          barrierCommand: 'KEEP_CLOSED',
          barrierStatus: triggerBarrierSignal(scannerDevice, 'KEEP_CLOSED', { reason }),
          securityAttempt,
        },
      };
    }

    if (ctx.kind === 'user' && ctx.actorRole === 'driver' && ctx.driverId && driver?.id !== ctx.driverId) {
      return {
        status: 403,
        body: {
          error: 'Drivers may only scan their own assigned vehicle QR code or driver badge.',
          barrierCommand: 'KEEP_CLOSED',
        },
      };
    }

    if (vehicle.verificationStatus !== 'Verified') {
      const reason = `Vehicle ${vehicle.registrationNumber} (${vehicle.vehicleCode}) is ${vehicle.verificationStatus} and cannot pass the station gate.`;
      const securityAttempt = recordSecurityAttempt('Rejected - Unverified', reason);
      return {
        status: 403,
        body: {
          error: reason,
          rejectedUnverified: true,
          barrierCommand: 'KEEP_CLOSED',
          barrierStatus: triggerBarrierSignal(scannerDevice, 'KEEP_CLOSED', { reason }),
          securityAttempt,
        },
      };
    }

    if (driver && driver.verificationStatus !== 'Verified') {
      const reason = `Assigned driver ${driver.fullName} is ${driver.verificationStatus}. Gate passage blocked.`;
      const securityAttempt = recordSecurityAttempt('Rejected - Unverified', reason);
      return {
        status: 403,
        body: {
          error: reason,
          rejectedUnverified: true,
          barrierCommand: 'KEEP_CLOSED',
          barrierStatus: triggerBarrierSignal(scannerDevice, 'KEEP_CLOSED', { reason }),
          securityAttempt,
        },
      };
    }

    const company = db.companies.find((c) => c.id === vehicle!.companyId);
    if (!company || company.verificationStatus !== 'Verified') {
      const reason = `Transport company verification for ${vehicle.registrationNumber} is inactive.`;
      const securityAttempt = recordSecurityAttempt('Rejected - Unverified', reason);
      return {
        status: 403,
        body: {
          error: reason,
          rejectedUnverified: true,
          barrierCommand: 'KEEP_CLOSED',
          barrierStatus: triggerBarrierSignal(scannerDevice, 'KEEP_CLOSED', { reason }),
          securityAttempt,
        },
      };
    }

    ensureVehicleIdentity(vehicle, db.routes);
    const assignedRoute = db.routes.find(
      (r) =>
        r.id === vehicle!.assignedRouteId ||
        (vehicle!.destination && r.destination.toLowerCase() === vehicle!.destination.toLowerCase())
    );
    if (!assignedRoute || assignedRoute.status !== 'Active') {
      const reason = `Vehicle ${vehicle.registrationNumber} does not have an active assigned station route.`;
      const securityAttempt = recordSecurityAttempt('Blocked - Route Mismatch', reason);
      return {
        status: 403,
        body: {
          error: reason,
          barrierCommand: 'KEEP_CLOSED',
          barrierStatus: triggerBarrierSignal(scannerDevice, 'KEEP_CLOSED', { reason }),
          securityAttempt,
        },
      };
    }

    const laneExpectedRouteId =
      typeof input.expectedRouteId === 'string' && input.expectedRouteId.trim()
        ? input.expectedRouteId.trim()
        : scannerDevice?.assignedRouteId || '';

    if (laneExpectedRouteId && assignedRoute.id !== laneExpectedRouteId) {
      const expectedRt = db.routes.find((r) => r.id === laneExpectedRouteId);
      const reason = `Route mismatch: ${vehicle.registrationNumber} is assigned to ${assignedRoute.name}, not ${expectedRt?.name || laneExpectedRouteId}.`;
      const securityAttempt = recordSecurityAttempt('Blocked - Route Mismatch', reason);
      return {
        status: 409,
        body: {
          error: reason,
          barrierCommand: 'KEEP_CLOSED',
          barrierStatus: triggerBarrierSignal(scannerDevice, 'KEEP_CLOSED', { reason }),
          securityAttempt,
        },
      };
    }

    if (driver) {
      ensureDriverBadge(driver, db.vehicles, db.companies);
    }

    // Optional Camera Number Plate Verification
    let plateVerificationStatus: PlateVerificationStatus = 'Not Used';
    const cleanedDetected =
      typeof input.detectedPlate === 'string' && input.detectedPlate.trim()
        ? input.detectedPlate.trim().toUpperCase()
        : undefined;
    if (cleanedDetected) {
      const expectedNorm = normalizePlate(vehicle.registrationNumber);
      const detectedNorm = normalizePlate(cleanedDetected);
      if (expectedNorm === detectedNorm) {
        plateVerificationStatus = 'Matched';
      } else {
        const isAdmin = ctx.kind === 'user' && (ctx.actorRole === 'station_admin' || ctx.actorRole === 'super_admin');
        const overrideClean =
          typeof input.mismatchOverrideReason === 'string' ? input.mismatchOverrideReason.trim() : '';
        if (!(isAdmin && overrideClean.length >= 5)) {
          const reason = `Vehicle plate mismatch: QR is linked to ${vehicle.registrationNumber}, but camera detected ${cleanedDetected}.`;
          const securityAttempt = recordSecurityAttempt('Blocked - Route Mismatch', reason);
          db.notifications.unshift({
            id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
            targetRole: 'city_police',
            title: `GATE SECURITY MISMATCH: ${vehicle.registrationNumber}`,
            message: `Vehicle QR ${vehicle.vehicleCode} scanned with camera plate ${cleanedDetected}. Gate passage blocked.`,
            category: 'Safety',
            read: false,
            createdAt: nowIso,
          });
          saveDb(db);
          return {
            status: 409,
            body: {
              error: `${reason} Gate passage blocked.`,
              mismatch: true,
              expectedPlate: vehicle.registrationNumber,
              detectedPlate: cleanedDetected,
              driverName: driver?.fullName || 'Unassigned Driver',
              barrierCommand: 'KEEP_CLOSED',
              barrierStatus: triggerBarrierSignal(scannerDevice, 'KEEP_CLOSED', { reason }),
              securityAttempt,
            },
          };
        }
        plateVerificationStatus = 'Mismatch';
      }
    }

    const previousVehicleStatus: VehiclePresenceStatus = vehicle.stationPresenceStatus || 'Waiting to Enter';
    const resolvedDirection: GateDirection =
      requestedDir === 'Entry' || requestedDir === 'Exit'
        ? requestedDir
        : previousVehicleStatus === 'Inside Station'
        ? 'Exit'
        : 'Entry';

    const latestVehicleLog = db.vehicleGateLogs.find((l) => l.vehicleId === vehicle!.id);
    if (latestVehicleLog && !syncedOffline) {
      const ageSec = Math.round((Date.now() - new Date(latestVehicleLog.timestamp).getTime()) / 1000);
      if (latestVehicleLog.direction === resolvedDirection && ageSec >= 0 && ageSec < 90) {
        const reason = `Duplicate ${resolvedDirection.toLowerCase()} blocked: ${vehicle.registrationNumber} already recorded ${resolvedDirection} ${ageSec}s ago (${latestVehicleLog.logCode}).`;
        const securityAttempt = recordSecurityAttempt('Blocked - Duplicate/Sequence', reason);
        return {
          status: 409,
          body: {
            error: reason,
            duplicateBlocked: true,
            lastLog: latestVehicleLog,
            barrierCommand: 'KEEP_CLOSED',
            barrierStatus: triggerBarrierSignal(scannerDevice, 'KEEP_CLOSED', { reason }),
            securityAttempt,
          },
        };
      }
    }

    if (!db.vehicleVisits) db.vehicleVisits = [];
    const existingOpenVisit = db.vehicleVisits.find(
      (v) => v.vehicleId === vehicle!.id && v.status === 'OPEN'
    );

    if (resolvedDirection === 'Entry' && (previousVehicleStatus === 'Inside Station' || existingOpenVisit)) {
      const reason = `Duplicate entry blocked: ${vehicle.registrationNumber} (${vehicle.vehicleCode}) already has an OPEN station visit${existingOpenVisit ? ` (${existingOpenVisit.visitCode})` : ''}. Scan at Exit Gate before re-entering.`;
      const securityAttempt = recordSecurityAttempt('Blocked - Duplicate/Sequence', reason);
      return {
        status: 409,
        body: {
          error: reason,
          duplicateBlocked: true,
          lastLog: latestVehicleLog,
          barrierCommand: 'KEEP_CLOSED',
          barrierStatus: triggerBarrierSignal(scannerDevice, 'KEEP_CLOSED', { reason }),
          securityAttempt,
        },
      };
    }

    if (resolvedDirection === 'Exit' && previousVehicleStatus !== 'Inside Station' && !existingOpenVisit) {
      const reason = `Invalid exit sequence blocked: ${vehicle.registrationNumber} (${vehicle.vehicleCode}) has no OPEN station visit (status "${previousVehicleStatus}"). Vehicle must complete Entry Gate scan first.`;
      const securityAttempt = recordSecurityAttempt('Blocked - Duplicate/Sequence', reason);
      return {
        status: 409,
        body: {
          error: reason,
          duplicateBlocked: true,
          lastLog: latestVehicleLog,
          barrierCommand: 'KEEP_CLOSED',
          barrierStatus: triggerBarrierSignal(scannerDevice, 'KEEP_CLOSED', { reason }),
          securityAttempt,
        },
      };
    }

    const checkpoint = defaultCheckpoint;
    const eventTimeIso = syncedOffline ? capturedAtIso : nowIso;
    const nowMs = new Date(eventTimeIso).getTime();
    const activeTrip = db.schedules.find((s) => {
      if (s.vehicleId !== vehicle!.id && (!driver || s.driverId !== driver.id)) return false;
      if (['In Transit', 'Departed', 'Boarding', 'Boarding Closed', 'Delayed'].includes(s.status)) return true;
      if (s.status === 'Scheduled') {
        const diffMin = (new Date(s.departureTime).getTime() - nowMs) / 60_000;
        return diffMin >= -30 && diffMin <= 120;
      }
      return false;
    });

    const logId = `vgate-${crypto.randomUUID().slice(0, 8)}`;
    const logCode = `GATE-2026-${String(db.vehicleGateLogs.length + 101).padStart(4, '0')}`;

    let newVehicleStatus: VehiclePresenceStatus;
    let tripUpdated: ScheduleTrip | undefined;
    let entryTimestamp: string | undefined;
    let dwellMinutes: number | undefined;
    let visitRecord: VehicleVisit | undefined;

    let exitFeeTicket: ExitTicket | undefined;
    let exitFeeMessage: string | undefined;
    let exitWalletBalanceAfter: number | undefined;

    const todayIsoDate = new Date().toISOString().slice(0, 10);
    if (resolvedDirection === 'Exit') {
      const effectiveDate = driver?.assignedRouteEffectiveDate || vehicle.assignedRouteEffectiveDate;
      if (effectiveDate && effectiveDate > todayIsoDate) {
        const reason = `Exit blocked: Route change to ${assignedRoute.name} is scheduled to take effect on ${effectiveDate}. Only the agency administrator can activate or adjust route assignments.`;
        const securityAttempt = recordSecurityAttempt('Blocked - Route Mismatch', reason);
        return {
          status: 409,
          body: {
            error: reason,
            routeChangeBlocked: true,
            barrierCommand: 'KEEP_CLOSED',
            barrierStatus: triggerBarrierSignal(scannerDevice, 'KEEP_CLOSED', { reason }),
            securityAttempt,
          },
        };
      }
      if (driver?.assignedRouteId && driver.assignedRouteId !== assignedRoute.id) {
        const driverRt = db.routes.find((r) => r.id === driver!.assignedRouteId);
        const reason = `Exit blocked: Driver ${driver.fullName} is assigned to ${driverRt?.name || driver.assignedRouteName || driver.assignedRouteId}, not ${assignedRoute.name}. An administrator must save the route change before exiting on a new route.`;
        const securityAttempt = recordSecurityAttempt('Blocked - Route Mismatch', reason);
        return {
          status: 409,
          body: {
            error: reason,
            routeChangeBlocked: true,
            barrierCommand: 'KEEP_CLOSED',
            barrierStatus: triggerBarrierSignal(scannerDevice, 'KEEP_CLOSED', { reason }),
            securityAttempt,
          },
        };
      }
    }

    let routeChangeNotice:
      | {
          oldRouteName: string;
          newRouteName: string;
          reason: string;
          effectiveDate: string;
          changedByName: string;
          changedAt: string;
        }
      | undefined;
    if (resolvedDirection === 'Entry' && driver?.routeNoticePending && driver.routeHistory && driver.routeHistory.length > 0) {
      const latestChange = driver.routeHistory[0];
      routeChangeNotice = {
        oldRouteName: latestChange.oldRouteName,
        newRouteName: latestChange.newRouteName,
        reason: latestChange.reason,
        effectiveDate: latestChange.effectiveDate,
        changedByName: latestChange.changedByName,
        changedAt: latestChange.changedAt,
      };
      driver.routeNoticePending = false;
    }

    if (resolvedDirection === 'Exit' && !syncedOffline) {
      const rawManualMethod =
        typeof input.manualPaymentMethod === 'string' &&
        MANUAL_PAYMENT_METHODS.includes(input.manualPaymentMethod as ExitTicketPaymentMethod)
          ? (input.manualPaymentMethod as ExitTicketPaymentMethod)
          : undefined;
      const overrideReason =
        typeof input.exitFeeOverrideReason === 'string' ? input.exitFeeOverrideReason.trim() : '';

      try {
        const feeOutcome = chargeExitFeeAtomic(db, TICKET_SIGNING_SECRET, {
          driverId: driver?.id || `veh-pool-${vehicle.id}`,
          driverName: driver?.fullName || 'Station Pool Driver',
          badgeCode: driver?.badgeCode || vehicle.vehicleCode,
          vehicleId: vehicle.id,
          plate: vehicle.registrationNumber,
          vehicleType: vehicle.vehicleType || 'Minibus',
          vehicleLevel: vehicle.vehicleLevel || (vehicle.vehicleType === 'Minibus' ? 2 : 1),
          companyId: company.id,
          companyName: company.name,
          routeId: assignedRoute.id,
          routeName: assignedRoute.name,
          destination: assignedRoute.destination,
          gateCheckpoint: checkpoint,
          gateLogId: logId,
          visitId: existingOpenVisit?.id,
          tripId: activeTrip?.id,
          idempotencyKey: idempotencyKey || `${vehicle.id}-${checkpoint}-${Math.floor(Date.now() / 15000)}`,
          manualPaymentMethod: rawManualMethod,
          overrideReason,
          actor: { id: ctx.actorId, name: ctx.actorName, role: ctx.actorRole },
        });

        if (!feeOutcome.ok) {
          saveDb(db);
          return {
            status: 402,
            body: {
              error: feeOutcome.message,
              insufficientBalance: true,
              barrierCommand: 'KEEP_CLOSED',
              barrierStatus: triggerBarrierSignal(scannerDevice, 'KEEP_CLOSED', {
                reason: feeOutcome.message,
              }),
              requiredFeeEtb: feeOutcome.requiredFeeEtb,
              feeRuleLabel: feeOutcome.feeRuleLabel,
              balanceEtb: feeOutcome.balanceEtb,
              shortfallEtb: feeOutcome.shortfallEtb,
              vehicle,
              driver,
              assignedRoute,
            },
          };
        }

        exitFeeTicket = feeOutcome.ticket;
        exitFeeMessage = feeOutcome.message;
        exitWalletBalanceAfter = feeOutcome.ticket.walletBalanceAfterEtb;
      } catch (err) {
        return {
          status: 400,
          body: {
            error: err instanceof Error ? err.message : 'Exit fee validation failed.',
            barrierCommand: 'KEEP_CLOSED',
          },
        };
      }
    }

    if (resolvedDirection === 'Entry') {
      newVehicleStatus = 'Inside Station';
      vehicle.lastEntryAt = eventTimeIso;
      // Close out any stale prior Departed/In Transit schedule when vehicle returns to station
      if (activeTrip && (activeTrip.status === 'Departed' || activeTrip.status === 'In Transit')) {
        activeTrip.status = 'Arrived';
        activeTrip.arrivedAt = eventTimeIso;
        activeTrip.lastStatusUpdatedAt = eventTimeIso;
      }
      visitRecord = {
        id: `vst-${crypto.randomUUID().slice(0, 8)}`,
        visitCode: `VST-2026-${String(db.vehicleVisits.length + 201).padStart(4, '0')}`,
        vehicleId: vehicle.id,
        registrationNumber: vehicle.registrationNumber,
        vehicleCode: vehicle.vehicleCode,
        driverId: driver?.id,
        driverName: driver?.fullName,
        companyId: company.id,
        routeId: assignedRoute.id,
        assignedRouteName: assignedRoute.name,
        status: 'OPEN',
        entryEventId: logId,
        entryGateCheckpoint: checkpoint,
        entryTime: eventTimeIso,
      };
      db.vehicleVisits.unshift(visitRecord);
      if (db.vehicleVisits.length > 500) db.vehicleVisits.length = 500;
    } else {
      newVehicleStatus = 'Departed';
      entryTimestamp = existingOpenVisit?.entryTime || vehicle.lastEntryAt;
      if (entryTimestamp) {
        const diffMs = new Date(eventTimeIso).getTime() - new Date(entryTimestamp).getTime();
        if (Number.isFinite(diffMs) && diffMs >= 0) {
          dwellMinutes = Math.round(diffMs / 60_000);
        }
      }
      if (existingOpenVisit) {
        existingOpenVisit.status = 'CLOSED';
        existingOpenVisit.exitEventId = logId;
        existingOpenVisit.exitGateCheckpoint = checkpoint;
        existingOpenVisit.exitTime = eventTimeIso;
        existingOpenVisit.dwellMinutes = dwellMinutes;
        visitRecord = existingOpenVisit;
      }
      if (activeTrip) {
        if (
          activeTrip.status === 'Scheduled' ||
          activeTrip.status === 'Boarding' ||
          activeTrip.status === 'Boarding Closed' ||
          activeTrip.status === 'Delayed'
        ) {
          activeTrip.status = 'Departed';
          activeTrip.startedAt = activeTrip.startedAt || eventTimeIso;
          activeTrip.lastStatusUpdatedAt = eventTimeIso;
          const gate = db.gates.find((g) => g.id === activeTrip.gateId);
          if (gate && gate.currentScheduleId === activeTrip.id) {
            gate.status = 'Available';
            gate.currentScheduleId = undefined;
          }
        } else {
          activeTrip.lastStatusUpdatedAt = eventTimeIso;
        }
        tripUpdated = activeTrip;
      }
      vehicle.lastExitAt = eventTimeIso;
    }

    vehicle.stationPresenceStatus = newVehicleStatus;
    vehicle.lastGateEventId = logId;

    if (scannerDevice) {
      scannerDevice.lastSeenAt = nowIso;
      scannerDevice.lastScanCount = (scannerDevice.lastScanCount || 0) + 1;
    }

    // Security policy: NEVER automatically open gate using stale offline-synced credentials
    const barrierResult: {
      barrierStatus: BarrierActionStatus;
      barrierCommandRecord?: BarrierCommand;
      blockedReason?: string;
    } = syncedOffline
      ? { barrierStatus: 'KEEP_CLOSED' }
      : issueBarrierCommand(db, scannerDevice, {
          direction: resolvedDirection,
          gateCheckpoint: checkpoint,
          command: 'OPEN_GATE',
          source: 'AUTO_SCAN',
          idempotencyKey: idempotencyKey || logCode,
          authorizedBy: ctx.actorName,
          vehicleId: vehicle.id,
          registrationNumber: vehicle.registrationNumber,
          reason: `${resolvedDirection} authorized for ${vehicle.registrationNumber} (${assignedRoute.name})`,
        });
    const barrierStatus = barrierResult.barrierStatus;
    const resolvedBarrierCmd: 'OPEN_GATE' | 'KEEP_CLOSED' =
      barrierStatus === 'OPEN_TRIGGERED' ? 'OPEN_GATE' : 'KEEP_CLOSED';

    const log: VehicleGateLog = {
      id: logId,
      logCode,
      direction: resolvedDirection,
      driverId: driver?.id || 'unassigned',
      driverName: driver?.fullName || 'Station Pool Driver',
      badgeCode: driver?.badgeCode || vehicle.vehicleCode || '',
      vehicleId: vehicle.id,
      vehicleCode: vehicle.vehicleCode,
      vehicleType: normalizeVehicleCategory(vehicle.vehicleType),
      vehicleLevel: vehicle.vehicleLevel || (vehicle.vehicleType === 'Minibus' ? 2 : 1),
      expectedPlate: vehicle.registrationNumber,
      companyId: company.id,
      companyName: company.name,
      assignedRouteName: assignedRoute.name,
      destination: assignedRoute.destination,
      gateCheckpoint: checkpoint,
      scannerDeviceId: scannerDevice?.id,
      scannerDeviceCode: scannerDevice?.deviceCode,
      scannerType: scannerDevice?.scannerType,
      barrierCommand: resolvedBarrierCmd,
      barrierStatus,
      previousVehicleStatus,
      newVehicleStatus,
      assignedTripId: activeTrip?.id,
      assignedTripStatus: activeTrip?.status,
      plateVerificationStatus,
      detectedPlate: cleanedDetected,
      plateConfidenceNote:
        typeof input.plateConfidenceNote === 'string' && input.plateConfidenceNote.trim()
          ? input.plateConfidenceNote.trim()
          : undefined,
      scanMethod: resolvedScanMethod,
      manualVerificationReason:
        resolvedScanMethod === 'Manual Verification' && typeof input.manualVerificationReason === 'string'
          ? input.manualVerificationReason.trim()
          : undefined,
      entryTimestamp,
      dwellMinutes,
      capturedAt: capturedAtIso,
      syncedOffline,
      scannedByUserId: ctx.actorId,
      scannedByName: ctx.actorName,
      scannedByRole: ctx.actorRole,
      timestamp: eventTimeIso,
      mismatchOverrideReason:
        typeof input.mismatchOverrideReason === 'string' && input.mismatchOverrideReason.trim()
          ? input.mismatchOverrideReason.trim()
          : undefined,
      exitFeeEtb: exitFeeTicket?.feeEtb,
      exitFeeStatus: exitFeeTicket
        ? exitFeeTicket.paymentMethod === 'wallet'
          ? 'paid_wallet'
          : 'paid_manual'
        : undefined,
      exitTicketId: exitFeeTicket?.id,
      exitTicketNumber: exitFeeTicket?.ticketNumber,
      walletBalanceAfterEtb: exitWalletBalanceAfter,
    };

    db.vehicleGateLogs.unshift(log);
    appendAudit(
      db,
      { id: ctx.actorId, name: ctx.actorName, role: ctx.actorRole },
      resolvedDirection === 'Entry' ? 'GATE_VEHICLE_ENTRY' : 'GATE_VEHICLE_EXIT',
      'Vehicle',
      vehicle.registrationNumber,
      `${logCode}: ${vehicle.vehicleCode} (${assignedRoute.name}) scanned ${resolvedDirection} at ${checkpoint}${scannerDevice ? ` via ${scannerDevice.deviceCode}` : ''} (${resolvedScanMethod}${syncedOffline ? ', Offline Sync' : ''}). Status -> ${newVehicleStatus}.`
    );
    saveDb(db);

    const responseBody = {
      log,
      vehicle,
      driver,
      visit: visitRecord,
      tripUpdated,
      barrierCommand: resolvedBarrierCmd,
      barrierStatus,
      barrierCommandRecord: barrierResult.barrierCommandRecord,
      exitTicket: exitFeeTicket,
      exitFeeMessage,
      routeChangeNotice,
    };
    if (idempotencyKey) {
      gateIdempotencyCache.set(idempotencyKey, {
        status: 201,
        body: responseBody,
        expiresAt: Date.now() + 5 * 60_000,
      });
    }
    return { status: 201, body: responseBody };
  }

  // Unified Hardware + Web Gate Scan API
  app.post('/api/gate/scans', rateLimit(120, 60_000), (req: AuthedRequest, res) => {
    const body = req.body || {};
    const auth = resolveGateActor(req, typeof body.scannerDeviceId === 'string' ? body.scannerDeviceId : undefined);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error, barrierCommand: 'KEEP_CLOSED' });
      return;
    }
    const db = getDb();
    const idempotencyKey =
      (typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()) ||
      (typeof req.headers['x-idempotency-key'] === 'string' && req.headers['x-idempotency-key'].trim()) ||
      '';
    const result = processGateScanEvent(db, auth.ctx, {
      qrTokenOrInput: body.qrToken ?? body.qrInput ?? body.token,
      direction: body.direction,
      gateCheckpoint: body.gateCheckpoint,
      detectedPlate: body.detectedPlate,
      plateConfidenceNote: body.plateConfidenceNote,
      mismatchOverrideReason: body.mismatchOverrideReason,
      scanMethod: body.scanMethod,
      manualVerificationReason: body.manualVerificationReason,
      expectedRouteId: body.expectedRouteId,
      idempotencyKey,
      capturedAt: body.capturedAt,
      syncedOffline: body.syncedOffline,
      manualPaymentMethod: body.manualPaymentMethod,
      exitFeeOverrideReason: body.exitFeeOverrideReason,
    });
    res.status(result.status).json(result.body);
  });

  // Batch Offline Queue Synchronization API
  app.post('/api/gate/scans/sync', rateLimit(40, 60_000), (req: AuthedRequest, res) => {
    const body = req.body || {};
    const auth = resolveGateActor(req, typeof body.scannerDeviceId === 'string' ? body.scannerDeviceId : undefined);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    const rawItems = Array.isArray(body.scans) ? body.scans : [];
    if (rawItems.length === 0 || rawItems.length > 100) {
      res.status(400).json({ error: 'Provide between 1 and 100 queued gate scans to synchronize.' });
      return;
    }
    const sorted = [...rawItems].sort((a, b) => {
      const ta = new Date(a?.capturedAt || 0).getTime();
      const tb = new Date(b?.capturedAt || 0).getTime();
      return ta - tb;
    });
    const db = getDb();
    const results: {
      id?: string;
      idempotencyKey?: string;
      status: number;
      synced: boolean;
      error?: string;
      log?: VehicleGateLog;
    }[] = [];
    let syncedCount = 0;
    let rejectedCount = 0;

    for (const item of sorted) {
      const itemScannerId = typeof item?.scannerDeviceId === 'string' ? item.scannerDeviceId : undefined;
      const itemAuth = itemScannerId ? resolveGateActor(req, itemScannerId) : auth;
      if (!itemAuth.ok) {
        rejectedCount += 1;
        results.push({
          id: item?.id,
          idempotencyKey: item?.idempotencyKey,
          status: itemAuth.status,
          synced: false,
          error: itemAuth.error,
        });
        continue;
      }
      const outcome = processGateScanEvent(db, itemAuth.ctx, {
        qrTokenOrInput: item?.qrToken ?? item?.qrInput,
        direction: item?.direction,
        gateCheckpoint: item?.gateCheckpoint,
        detectedPlate: item?.detectedPlate,
        plateConfidenceNote: item?.plateConfidenceNote,
        scanMethod: item?.scanMethod,
        manualVerificationReason: item?.manualVerificationReason,
        expectedRouteId: item?.expectedRouteId,
        idempotencyKey: item?.idempotencyKey,
        capturedAt: item?.capturedAt,
        syncedOffline: true,
      });
      const ok = outcome.status >= 200 && outcome.status < 300;
      if (ok) syncedCount += 1;
      else rejectedCount += 1;
      results.push({
        id: item?.id,
        idempotencyKey: item?.idempotencyKey,
        status: outcome.status,
        synced: ok,
        error: ok ? undefined : String(outcome.body.error || 'Sync rejected'),
        log: ok ? (outcome.body.log as VehicleGateLog) : undefined,
      });
    }

    res.json({ syncedCount, rejectedCount, results });
  });

  // Legacy web gate scan route (delegates to unified validator)
  app.post(
    '/api/gate-access/scan',
    requireRoles('station_admin', 'super_admin', 'driver'),
    rateLimit(90, 60_000),
    (req: AuthedRequest, res) => {
      const body = req.body || {};
      const auth = resolveGateActor(req, typeof body.scannerDeviceId === 'string' ? body.scannerDeviceId : undefined);
      if (!auth.ok) {
        res.status(auth.status).json({ error: auth.error });
        return;
      }
      const db = getDb();
      const idempotencyKey =
        (typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()) ||
        (typeof req.headers['x-idempotency-key'] === 'string' && req.headers['x-idempotency-key'].trim()) ||
        '';
      const result = processGateScanEvent(db, auth.ctx, {
        qrTokenOrInput: body.qrToken ?? body.qrInput,
        direction: body.direction,
        gateCheckpoint: body.gateCheckpoint,
        detectedPlate: body.detectedPlate,
        plateConfidenceNote: body.plateConfidenceNote,
        mismatchOverrideReason: body.mismatchOverrideReason,
        scanMethod: body.scanMethod,
        manualVerificationReason: body.manualVerificationReason,
        expectedRouteId: body.expectedRouteId,
        idempotencyKey,
        capturedAt: body.capturedAt,
        syncedOffline: body.syncedOffline,
      });
      res.status(result.status).json(result.body);
    }
  );

  // Registered Hardware Scanner Devices CRUD
  app.get(
    '/api/admin/scanners',
    requireRoles('station_admin', 'super_admin', 'city_police', 'traffic_police'),
    (_req, res) => {
      const db = getDb();
      res.json({ scanners: (db.scannerDevices || []).map(sanitizeScannerDevice) });
    }
  );

  app.post('/api/admin/scanners', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const { name, deviceCode, scannerType, direction, gateCheckpoint, assignedRouteId, barrierEnabled, barrierControllerUrl } =
      req.body || {};
    if (typeof name !== 'string' || !name.trim() || (direction !== 'Entry' && direction !== 'Exit')) {
      res.status(400).json({ error: 'Scanner name and gate direction (Entry or Exit) are required.' });
      return;
    }
    const resolvedType: ScannerType = scannerType === 'Handheld USB' ? 'Handheld USB' : 'Fixed Network';
    const seq = (db.scannerDevices?.length || 0) + 1;
    const cleanCode =
      typeof deviceCode === 'string' && deviceCode.trim()
        ? deviceCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '')
        : `SCN-${direction === 'Entry' ? 'ENT' : 'EXT'}-${String(seq).padStart(2, '0')}`;
    if ((db.scannerDevices || []).some((d) => d.deviceCode.toUpperCase() === cleanCode)) {
      res.status(409).json({ error: `Scanner device code ${cleanCode} already exists.` });
      return;
    }
    const cleanBarrierUrl =
      typeof barrierControllerUrl === 'string' && barrierControllerUrl.trim() ? barrierControllerUrl.trim() : undefined;
    if (cleanBarrierUrl && !isSafeBarrierWebhookUrl(cleanBarrierUrl)) {
      res.status(400).json({ error: 'Barrier controller URL must be a valid local/station HTTP or HTTPS endpoint.' });
      return;
    }

    const { rawKey, keyHash, keyPreview } = createScannerApiKey();
    const nowIso = new Date().toISOString();
    const device: StoredScannerDevice = {
      id: `scn-${crypto.randomUUID().slice(0, 8)}`,
      deviceCode: cleanCode,
      name: name.trim(),
      scannerType: resolvedType,
      direction,
      gateCheckpoint:
        typeof gateCheckpoint === 'string' && gateCheckpoint.trim()
          ? gateCheckpoint.trim()
          : direction === 'Entry'
          ? 'Entry Gate A'
          : 'Exit Gate B',
      assignedRouteId: typeof assignedRouteId === 'string' && assignedRouteId.trim() ? assignedRouteId.trim() : undefined,
      barrierEnabled: Boolean(barrierEnabled),
      barrierControllerUrl: cleanBarrierUrl,
      apiKeyHash: keyHash,
      apiKeyPreview: keyPreview,
      status: 'Active',
      lastScanCount: 0,
      createdAt: nowIso,
    };
    if (!db.scannerDevices) db.scannerDevices = [];
    db.scannerDevices.push(device);
    appendAudit(
      db,
      { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
      'SCANNER_DEVICE_REGISTERED',
      'ScannerDevice',
      device.deviceCode,
      `Registered ${device.scannerType} scanner "${device.name}" locked to ${device.direction} (${device.gateCheckpoint}).`
    );
    saveDb(db);
    res.status(201).json({ scanner: sanitizeScannerDevice(device), rawApiKey: rawKey });
  });

  app.patch('/api/admin/scanners/:id', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const device = (db.scannerDevices || []).find((d) => d.id === req.params.id);
    if (!device) {
      res.status(404).json({ error: 'Scanner device not found.' });
      return;
    }
    const { name, status, gateCheckpoint, assignedRouteId, barrierEnabled, barrierControllerUrl } = req.body || {};
    if (typeof name === 'string' && name.trim()) device.name = name.trim();
    if (status === 'Active' || status === 'Disabled') device.status = status;
    if (typeof gateCheckpoint === 'string' && gateCheckpoint.trim()) device.gateCheckpoint = gateCheckpoint.trim();
    if (assignedRouteId !== undefined) {
      device.assignedRouteId = typeof assignedRouteId === 'string' && assignedRouteId.trim() ? assignedRouteId.trim() : undefined;
    }
    if (barrierEnabled !== undefined) device.barrierEnabled = Boolean(barrierEnabled);
    if (barrierControllerUrl !== undefined) {
      const cleaned = typeof barrierControllerUrl === 'string' ? barrierControllerUrl.trim() : '';
      if (cleaned && !isSafeBarrierWebhookUrl(cleaned)) {
        res.status(400).json({ error: 'Invalid barrier controller URL.' });
        return;
      }
      device.barrierControllerUrl = cleaned || undefined;
    }
    appendAudit(
      db,
      { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
      'SCANNER_DEVICE_UPDATED',
      'ScannerDevice',
      device.deviceCode,
      `Updated scanner status=${device.status}, barrier=${device.barrierEnabled ? 'enabled' : 'disabled'}.`
    );
    saveDb(db);
    res.json({ scanner: sanitizeScannerDevice(device) });
  });

  app.post('/api/admin/scanners/:id/rotate-key', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const device = (db.scannerDevices || []).find((d) => d.id === req.params.id);
    if (!device) {
      res.status(404).json({ error: 'Scanner device not found.' });
      return;
    }
    const { rawKey, keyHash, keyPreview } = createScannerApiKey();
    device.apiKeyHash = keyHash;
    device.apiKeyPreview = keyPreview;
    appendAudit(
      db,
      { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
      'SCANNER_API_KEY_ROTATED',
      'ScannerDevice',
      device.deviceCode,
      `Rotated API key (${keyPreview}) for hardware scanner ${device.deviceCode}.`
    );
    saveDb(db);
    res.json({ scanner: sanitizeScannerDevice(device), rawApiKey: rawKey });
  });

  // Edge Gate Controller Heartbeat & Safety Sensor Telemetry
  app.post('/api/gate/devices/heartbeat', rateLimit(180, 60_000), (req: AuthedRequest, res) => {
    const body = req.body || {};
    const auth = resolveGateActor(req, typeof body.deviceId === 'string' ? body.deviceId : undefined);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    const db = getDb();
    const device = auth.ctx.scannerDevice;
    if (!device) {
      res.status(400).json({ error: 'Specify a valid scanner/gate deviceId or hardware device headers.' });
      return;
    }

    const nowIso = new Date().toISOString();
    device.lastSeenAt = nowIso;
    const validStates: BarrierState[] = ['CLOSED', 'OPENING', 'OPEN', 'CLOSING', 'FAULT'];
    if (typeof body.barrierState === 'string' && validStates.includes(body.barrierState as BarrierState)) {
      device.barrierState = body.barrierState as BarrierState;
    }
    if (body.safetySensors && typeof body.safetySensors === 'object') {
      device.safetySensors = {
        vehicleLoopOccupied: Boolean(body.safetySensors.vehicleLoopOccupied),
        photocellClear: body.safetySensors.photocellClear !== false,
        emergencyStopPressed: Boolean(body.safetySensors.emergencyStopPressed),
        manualReleaseEngaged: Boolean(body.safetySensors.manualReleaseEngaged),
      };
    }
    if (typeof body.controllerHost === 'string' && body.controllerHost.trim()) {
      device.controllerHost = body.controllerHost.trim().slice(0, 120);
    }
    if (typeof body.faultMessage === 'string' && body.faultMessage.trim()) {
      const faultMsg = body.faultMessage.trim().slice(0, 240);
      device.barrierState = 'FAULT';
      device.lastFaultMessage = faultMsg;
      device.lastFaultAt = nowIso;
      if (!db.deviceErrorLogs) db.deviceErrorLogs = [];
      db.deviceErrorLogs.unshift({
        id: `derr-${crypto.randomUUID().slice(0, 8)}`,
        deviceId: device.id,
        deviceCode: device.deviceCode,
        gateCheckpoint: device.gateCheckpoint,
        severity: 'CRITICAL',
        code: typeof body.faultCode === 'string' ? body.faultCode.trim() : 'BARRIER_FAULT',
        message: faultMsg,
        acknowledged: false,
        timestamp: nowIso,
      });
      if (db.deviceErrorLogs.length > 200) db.deviceErrorLogs.length = 200;
    }

    saveDb(db);
    res.json({
      ok: true,
      serverTime: nowIso,
      scanner: sanitizeScannerDevice(device),
    });
  });

  // Authorized Manual Barrier Operation (Open / Keep Closed) with mandatory audit reason
  app.post(
    '/api/gate/barriers/:deviceId/manual-override',
    requireRoles('station_admin', 'super_admin', 'station_employee'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const user = req.currentUser!;
      const device = (db.scannerDevices || []).find(
        (d) => d.id === req.params.deviceId || d.deviceCode === req.params.deviceId
      );
      if (!device) {
        res.status(404).json({ error: 'Gate controller / scanner device not found.' });
        return;
      }
      const { command, reason } = req.body || {};
      if (command !== 'OPEN_GATE' && command !== 'KEEP_CLOSED') {
        res.status(400).json({ error: 'Command must be OPEN_GATE or KEEP_CLOSED.' });
        return;
      }
      if (typeof reason !== 'string' || reason.trim().length < 5) {
        res.status(400).json({ error: 'Provide an authorization reason (at least 5 characters) for manual barrier operation.' });
        return;
      }

      if (command === 'KEEP_CLOSED') {
        device.barrierState = 'CLOSED';
      }

      const issued = issueBarrierCommand(db, device, {
        direction: device.direction,
        gateCheckpoint: device.gateCheckpoint,
        command,
        source: 'MANUAL_OVERRIDE',
        idempotencyKey: `MAN-${device.deviceCode}-${Date.now()}`,
        authorizedBy: `${user.fullName} (${user.role})`,
        reason: reason.trim(),
        bypassCooldown: false,
      });

      if (issued.blockedReason) {
        saveDb(db);
        res.status(409).json({
          error: issued.blockedReason,
          barrierStatus: issued.barrierStatus,
          barrierCommand: issued.barrierCommandRecord,
        });
        return;
      }

      appendAudit(
        db,
        { id: user.id, name: user.fullName, role: user.role },
        'BARRIER_MANUAL_OVERRIDE',
        'GateBarrier',
        device.deviceCode,
        `Manual ${command} at ${device.gateCheckpoint} (${device.deviceCode}). Reason: ${reason.trim()}`
      );
      saveDb(db);
      res.status(201).json({
        scanner: sanitizeScannerDevice(device),
        barrierStatus: issued.barrierStatus,
        barrierCommand: issued.barrierCommandRecord,
      });
    }
  );

  // Acknowledge & Clear Barrier Fault
  app.post(
    '/api/gate/barriers/:deviceId/ack-fault',
    requireRoles('station_admin', 'super_admin', 'station_employee'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const user = req.currentUser!;
      const device = (db.scannerDevices || []).find(
        (d) => d.id === req.params.deviceId || d.deviceCode === req.params.deviceId
      );
      if (!device) {
        res.status(404).json({ error: 'Gate controller / scanner device not found.' });
        return;
      }
      device.barrierState = 'CLOSED';
      device.lastFaultMessage = undefined;
      if (device.safetySensors) {
        device.safetySensors.emergencyStopPressed = false;
      }
      for (const err of db.deviceErrorLogs || []) {
        if (err.deviceId === device.id && !err.acknowledged) {
          err.acknowledged = true;
          err.acknowledgedBy = user.fullName;
        }
      }
      appendAudit(
        db,
        { id: user.id, name: user.fullName, role: user.role },
        'BARRIER_FAULT_ACKNOWLEDGED',
        'GateBarrier',
        device.deviceCode,
        `Cleared barrier fault and reset ${device.gateCheckpoint} (${device.deviceCode}) to CLOSED.`
      );
      saveDb(db);
      res.json({ scanner: sanitizeScannerDevice(device) });
    }
  );

  // Simulate / Report Barrier Safety Fault (for testing safety interlocks)
  app.post(
    '/api/gate/barriers/:deviceId/report-fault',
    requireRoles('station_admin', 'super_admin', 'station_employee'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const user = req.currentUser!;
      const device = (db.scannerDevices || []).find(
        (d) => d.id === req.params.deviceId || d.deviceCode === req.params.deviceId
      );
      if (!device) {
        res.status(404).json({ error: 'Gate controller / scanner device not found.' });
        return;
      }
      const nowIso = new Date().toISOString();
      const faultType = typeof req.body?.faultType === 'string' ? req.body.faultType : 'PHOTOCELL_OBSTRUCTION';
      const message =
        typeof req.body?.message === 'string' && req.body.message.trim()
          ? req.body.message.trim()
          : faultType === 'E_STOP'
          ? 'Emergency Stop button pressed on gate pedestal — barrier locked closed.'
          : 'Photocell safety beam obstruction / limit switch timeout detected.';

      if (faultType === 'E_STOP') {
        device.safetySensors = {
          vehicleLoopOccupied: device.safetySensors?.vehicleLoopOccupied ?? false,
          photocellClear: device.safetySensors?.photocellClear ?? true,
          emergencyStopPressed: true,
          manualReleaseEngaged: device.safetySensors?.manualReleaseEngaged ?? false,
        };
      }
      device.barrierState = 'FAULT';
      device.lastFaultMessage = message;
      device.lastFaultAt = nowIso;
      if (!db.deviceErrorLogs) db.deviceErrorLogs = [];
      db.deviceErrorLogs.unshift({
        id: `derr-${crypto.randomUUID().slice(0, 8)}`,
        deviceId: device.id,
        deviceCode: device.deviceCode,
        gateCheckpoint: device.gateCheckpoint,
        severity: 'CRITICAL',
        code: faultType,
        message,
        acknowledged: false,
        timestamp: nowIso,
      });
      if (db.deviceErrorLogs.length > 200) db.deviceErrorLogs.length = 200;

      appendAudit(
        db,
        { id: user.id, name: user.fullName, role: user.role },
        'BARRIER_FAULT_LOGGED',
        'GateBarrier',
        device.deviceCode,
        `${faultType}: ${message}`
      );
      saveDb(db);
      res.status(201).json({ scanner: sanitizeScannerDevice(device) });
    }
  );

  // Edge Controller Command Feedback Acknowledgement
  app.post('/api/gate/commands/:commandId/ack', rateLimit(180, 60_000), (req: AuthedRequest, res) => {
    const auth = resolveGateActor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    const db = getDb();
    const cmd = (db.barrierCommands || []).find((c) => c.id === req.params.commandId || c.commandCode === req.params.commandId);
    if (!cmd) {
      res.status(404).json({ error: 'Barrier command not found.' });
      return;
    }
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    if (new Date(cmd.expiresAt).getTime() <= nowMs) {
      cmd.executionState = 'EXPIRED';
      saveDb(db);
      res.status(409).json({ error: 'Barrier command expired before execution.', barrierCommand: cmd });
      return;
    }
    const statusInput = req.body?.executionState;
    if (statusInput === 'EXECUTED' || statusInput === 'FAULT' || statusInput === 'BLOCKED') {
      cmd.executionState = statusInput;
    } else {
      cmd.executionState = 'EXECUTED';
    }
    cmd.acknowledgedAt = nowIso;
    if (typeof req.body?.faultCode === 'string') {
      cmd.faultCode = req.body.faultCode.trim();
    }
    saveDb(db);
    res.json({ barrierCommand: cmd });
  });

  // -------------------- UNIFIED ADAMA SMART STATION CONTROL CENTER --------------------
  // Central multi-agency command view for Station Admin, City Police, Traffic Police, and Super Admin
  // with strictly enforced role permissions.
  app.get('/api/control-center/summary', requireRoles('station_admin', 'city_police', 'traffic_police', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    runEscalationCheck(db);
    const user = req.currentUser!;
    const isStationOrSuper = user.role === 'station_admin' || user.role === 'super_admin';
    const isCityPoliceOrSuper = user.role === 'city_police' || user.role === 'super_admin';
    const isTrafficPoliceOrSuper = user.role === 'traffic_police' || user.role === 'super_admin';

    const permissions = {
      role: user.role,
      canManageFleetAndDrivers: isStationOrSuper,
      canManageSchedulesAndGates: isStationOrSuper,
      canManageTariffsAndSettings: isStationOrSuper,
      canManageLostFoundAndFacilities: isStationOrSuper,
      canAcknowledgeAndResolveSos: isCityPoliceOrSuper,
      canEscalateSos: isStationOrSuper || isCityPoliceOrSuper,
      canViewPoliceSosNotes: isCityPoliceOrSuper,
      canInvestigateTariffViolations: isTrafficPoliceOrSuper,
      canInvestigateStolenVehicles: isCityPoliceOrSuper,
      canTriageStationIncidents: true,
      canVerifyPoliceReports: user.role === 'city_police' || user.role === 'traffic_police' || user.role === 'super_admin',
      canManageUsers: user.role === 'super_admin',
      canViewAuditLogs: isStationOrSuper || user.role === 'city_police',
    };

    const buses = db.vehicles.map((v) => {
      const company = db.companies.find((c) => c.id === v.companyId);
      const assignedDriver = db.drivers.find((d) => d.assignedVehicleId === v.id);
      const activeTrip = db.schedules.find(
        (s) => s.vehicleId === v.id && (s.status === 'Boarding' || s.status === 'Departed' || s.status === 'In Transit' || s.status === 'Delayed')
      );
      return {
        ...v,
        companyName: company?.name || 'Unassigned',
        companyCode: company?.code || '—',
        assignedDriverName: assignedDriver?.fullName,
        assignedDriverLicense: assignedDriver?.licenseNumber,
        activeTripStatus: activeTrip?.status,
        gps: activeTrip?.gps,
      };
    });

    const drivers = db.drivers.map((d) => {
      const company = db.companies.find((c) => c.id === d.companyId);
      const assignedVehicle = db.vehicles.find((v) => v.id === d.assignedVehicleId);
      return {
        ...d,
        companyName: company?.name || 'Unassigned',
        assignedVehiclePlate: assignedVehicle?.registrationNumber,
      };
    });

    const departures = db.schedules.map((s) => {
      const route = db.routes.find((r) => r.id === s.routeId);
      const company = db.companies.find((c) => c.id === s.companyId);
      const vehicle = db.vehicles.find((v) => v.id === s.vehicleId);
      const driver = db.drivers.find((d) => d.id === s.driverId);
      const gate = db.gates.find((g) => g.id === s.gateId);
      return {
        ...s,
        routeName: route?.name || 'Unknown Route',
        origin: route?.origin || 'Adama',
        destination: route?.destination || 'Unknown',
        companyName: company?.name || 'Unknown Company',
        vehicleRegNumber: vehicle?.registrationNumber || 'N/A',
        vehicleModel: vehicle?.model || '',
        vehicleVerification: vehicle?.verificationStatus || 'Pending',
        driverName: driver?.fullName || 'N/A',
        driverLicense: driver?.licenseNumber || 'N/A',
        driverVerification: driver?.verificationStatus || 'Pending',
        gateNumber: gate?.gateNumber || 'TBD',
        gateStatus: gate?.status || 'Available',
        capacityInfo: computeCapacityInfo(s, db.tickets, db.queues, vehicle),
      };
    });

    // Traffic police receives situational SOS awareness without confidential City Police criminal notes
    const sosAlerts = db.sosAlerts.map((a) =>
      permissions.canViewPoliceSosNotes
        ? a
        : {
            ...a,
            policeNotes: [],
            cancellationReason: undefined,
          }
    );

    const activeSosCount = db.sosAlerts.filter(
      (a) => a.status !== 'Resolved' && a.status !== 'False Alarm / Cancelled'
    ).length;

    const stats = {
      totalBuses: db.vehicles.length,
      verifiedBuses: db.vehicles.filter((v) => v.verificationStatus === 'Verified').length,
      flaggedBuses: db.vehicles.filter((v) => v.verificationStatus !== 'Verified').length,
      totalDrivers: db.drivers.length,
      verifiedDrivers: db.drivers.filter((d) => d.verificationStatus === 'Verified').length,
      totalDepartures: db.schedules.length,
      boardingCount: db.schedules.filter((s) => s.status === 'Boarding').length,
      inTransitCount: db.schedules.filter((s) => s.status === 'In Transit' || s.status === 'Departed').length,
      delayedCount: db.schedules.filter((s) => s.status === 'Delayed').length,
      gpsTrackedCount: db.schedules.filter((s) => Boolean(s.gps)).length,
      reservedPassengers: db.schedules.reduce((acc, s) => acc + s.reservedSeats.length, 0),
      verifiedBoardedPassengers: db.tickets.filter((tk) => tk.status === 'Used').length,
      activeQueueWaiting: db.queues.filter((q) => q.status === 'Waiting' || q.status === 'Called').length,
      activeSosCount,
      totalSosCount: db.sosAlerts.length,
      openComplaintsCount: db.reports.filter((r) => r.status !== 'Resolved' && r.status !== 'Rejected').length,
      trafficIncidentsCount: db.reports.filter((r) => r.type === 'tariff_violation').length,
      safetyIncidentsCount: db.reports.filter((r) => r.type === 'stolen_vehicle' || r.type === 'station_incident').length,
      lostFoundOpenCount: db.lostFound.filter((l) => l.status !== 'Returned' && l.status !== 'Closed').length,
      insideStationCount: db.vehicles.filter((v) => v.stationPresenceStatus === 'Inside Station').length,
      inServiceVehiclesCount: db.vehicles.filter((v) => v.stationPresenceStatus === 'In Service').length,
      outsideStationCount: db.vehicles.filter(
        (v) =>
          !v.stationPresenceStatus ||
          v.stationPresenceStatus === 'Outside Station' ||
          v.stationPresenceStatus === 'Departed' ||
          v.stationPresenceStatus === 'Exited' ||
          v.stationPresenceStatus === 'Waiting to Enter'
      ).length,
      gateScansCount: db.vehicleGateLogs.length,
    };

    res.json({
      permissions,
      stats,
      buses,
      drivers,
      departures,
      sosAlerts,
      reports: db.reports,
      routes: db.routes,
      gates: db.gates,
      queues: db.queues,
      companies: db.companies,
      escalationMinutes: db.settings.sosEscalationMinutes,
      auditLogs: permissions.canViewAuditLogs ? db.auditLogs : [],
      vehicleGateLogs: db.vehicleGateLogs,
    });
  });

  // -------------------- LOST & FOUND (WITH SMART MATCHING) --------------------
  app.post('/api/lost-found', rateLimit(20, 60_000), (req: AuthedRequest, res) => {
    const db = getDb();
    const { reportKind, category, description, identifyingDetails, locationSeen, contactDetails } = req.body || {};
    if (typeof description !== 'string' || description.trim().length < 4 || typeof locationSeen !== 'string') {
      res.status(400).json({ error: 'Description and last seen location are required.' });
      return;
    }
    const kind = reportKind === 'Found' && (req.currentUser?.role === 'station_admin' || req.currentUser?.role === 'super_admin') ? 'Found' : 'Lost';
    const nowIso = new Date().toISOString();
    const item = {
      id: `lf-${crypto.randomUUID().slice(0, 8)}`,
      referenceCode: `LF-2026-${String(db.lostFound.length + 83).padStart(3, '0')}`,
      reportKind: kind as 'Lost' | 'Found',
      category: typeof category === 'string' && category ? category : 'Luggage / Bag',
      description: description.trim(),
      identifyingDetails: typeof identifyingDetails === 'string' ? identifyingDetails.trim() : '',
      locationSeen: locationSeen.trim(),
      dateSeen: nowIso,
      contactDetails: typeof contactDetails === 'string' && contactDetails.trim() ? contactDetails.trim() : req.currentUser?.phone || 'Station Lost & Found Desk',
      status: (kind === 'Found' ? 'Found' : 'Reported') as LostFoundStatus,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    db.lostFound.unshift(item);
    appendAudit(db, { id: req.currentUser?.id || 'guest', name: req.currentUser?.fullName || 'Passenger', role: req.currentUser?.role || 'passenger' }, 'LOST_FOUND_LOGGED', 'LostFound', item.referenceCode, `${kind}: ${item.category}`);
    saveDb(db);
    res.status(201).json({ item });
  });

  app.patch('/api/lost-found/:id', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const item = db.lostFound.find((l) => l.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Lost & found record not found.' });
      return;
    }
    const valid: LostFoundStatus[] = ['Reported', 'Found', 'Matching', 'Owner Contacted', 'Returned', 'Closed'];
    if (valid.includes(req.body?.status)) {
      item.status = req.body.status;
    }
    if (typeof req.body?.matchedItemId === 'string') {
      item.matchedItemId = req.body.matchedItemId;
    }
    item.updatedAt = new Date().toISOString();
    appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'LOST_FOUND_UPDATED', 'LostFound', item.referenceCode, `Status: ${item.status}`);
    saveDb(db);
    res.json({ item });
  });

  app.post('/api/lost-found/:id/match', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const source = db.lostFound.find((l) => l.id === req.params.id);
    const target = db.lostFound.find((l) => l.id === req.body?.targetItemId);
    if (!source || !target) {
      res.status(404).json({ error: 'Both lost and found items must exist to link a match.' });
      return;
    }
    const nowIso = new Date().toISOString();
    source.matchedItemId = target.id;
    target.matchedItemId = source.id;
    source.status = 'Matching';
    target.status = 'Matching';
    source.updatedAt = nowIso;
    target.updatedAt = nowIso;
    appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'LOST_FOUND_MATCHED', 'LostFound', `${source.referenceCode}<->${target.referenceCode}`, 'Linked lost & found records.');
    saveDb(db);
    res.json({ source, target });
  });

  // -------------------- STATION ADMIN, COMPANY ADMIN & SUPER ADMIN --------------------
  app.get('/api/admin/overview', requireRoles('station_admin', 'company_admin', 'super_admin', 'traffic_police', 'city_police'), (req: AuthedRequest, res) => {
    const db = getDb();
    runEscalationCheck(db);
    const user = req.currentUser!;
    const isCompanyOnly = user.role === 'company_admin' && user.companyId;
    const vehicles = isCompanyOnly ? db.vehicles.filter((v) => v.companyId === user.companyId) : db.vehicles;
    const drivers = isCompanyOnly ? db.drivers.filter((d) => d.companyId === user.companyId) : db.drivers;
    const companies = isCompanyOnly ? db.companies.filter((c) => c.id === user.companyId) : db.companies;
    const schedules = isCompanyOnly ? db.schedules.filter((s) => s.companyId === user.companyId) : db.schedules;

    res.json({
      companies,
      vehicles,
      drivers,
      routes: db.routes,
      gates: db.gates,
      schedules,
      tickets: isCompanyOnly ? [] : db.tickets,
      queues: db.queues,
      tariffs: db.tariffs,
      facilities: db.facilities,
      announcements: db.announcements,
      lostFound: db.lostFound,
      settings: db.settings,
      users: user.role === 'super_admin' || user.role === 'station_admin' ? db.users.map(sanitizeUser) : [],
      auditLogs: user.role === 'super_admin' || user.role === 'station_admin' || user.role === 'city_police' ? db.auditLogs : [],
      vehicleGateLogs: isCompanyOnly ? db.vehicleGateLogs.filter((l) => l.companyId === user.companyId) : db.vehicleGateLogs,
    });
  });

  // Vehicles CRUD, Route Assignment, QR Generation & Verification (Strictly Station Admin & Super Admin)
  app.post('/api/admin/vehicles', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const {
      registrationNumber,
      vehicleType,
      vehicleLevel,
      companyId,
      capacity,
      model,
      year,
      insurancePolicy,
      insuranceExpiry,
      startingStation,
      destination,
      assignedRouteId,
      driverId,
      driverName,
      driverPhone,
      driverLicenseNumber,
      driverLicenseExpiry,
    } = req.body || {};

    if (!registrationNumber || !companyId || !capacity || !model) {
      res.status(400).json({ error: 'Registration number, company, model, and capacity are required.' });
      return;
    }
    const rawType = String(vehicleType ?? '').trim();
    if (rawType !== 'Minibus' && rawType !== 'Bus') {
      res.status(400).json({ error: 'Vehicle type is required and must be either Minibus or Bus.' });
      return;
    }
    const resolvedVehicleLevel = normalizeVehicleLevelValue(vehicleLevel);
    if (!resolvedVehicleLevel) {
      res.status(400).json({ error: 'Vehicle level is required and must be Level 1, Level 2, or Level 3.' });
      return;
    }
    const cleanReg = String(registrationNumber).trim().toUpperCase();
    if (db.vehicles.some((v) => normalizePlate(v.registrationNumber) === normalizePlate(cleanReg))) {
      res.status(409).json({ error: 'A vehicle with this registration number already exists.' });
      return;
    }

    const matchedRoute =
      (assignedRouteId && db.routes.find((r) => r.id === assignedRouteId)) ||
      (destination &&
        db.routes.find((r) => r.destination.toLowerCase() === String(destination).trim().toLowerCase())) ||
      db.routes[0];

    const resolvedStart =
      typeof startingStation === 'string' && startingStation.trim()
        ? startingStation.trim()
        : matchedRoute?.origin === 'Adama'
        ? 'Adama Main Station'
        : matchedRoute?.origin || 'Adama Main Station';
    const resolvedDest =
      typeof destination === 'string' && destination.trim()
        ? destination.trim()
        : matchedRoute?.destination || 'Mojo';

    const nowIso = new Date().toISOString();
    const vehicle: Vehicle = {
      id: `veh-${crypto.randomUUID().slice(0, 8)}`,
      registrationNumber: cleanReg,
      vehicleType: rawType,
      vehicleLevel: resolvedVehicleLevel,
      companyId,
      capacity: Math.max(1, Math.min(80, Number(capacity))),
      model: String(model).trim(),
      year: Number(year) || 2025,
      startingStation: resolvedStart,
      destination: resolvedDest,
      assignedRouteId: matchedRoute?.id,
      assignedRouteName: matchedRoute?.name || `Adama → ${resolvedDest}`,
      insurancePolicy: String(insurancePolicy || 'PENDING-POLICY').trim(),
      insuranceExpiry: String(insuranceExpiry || '2027-01-01'),
      documentRef: `reg_${cleanReg.toLowerCase()}.pdf`,
      verificationStatus: 'Verified',
      stationPresenceStatus: 'Waiting to Enter',
      createdAt: nowIso,
    };
    ensureVehicleIdentity(vehicle, db.routes, db.vehicles.length + 1);
    db.vehicles.unshift(vehicle);

    let linkedDriver: typeof db.drivers[number] | undefined;
    if (typeof driverId === 'string' && driverId.trim()) {
      const existingDriver = db.drivers.find((d) => d.id === driverId.trim());
      if (existingDriver) {
        existingDriver.assignedVehicleId = vehicle.id;
        existingDriver.assignedRouteId = vehicle.assignedRouteId;
        existingDriver.assignedRouteName = vehicle.assignedRouteName;
        ensureDriverBadge(existingDriver, db.vehicles, db.companies);
        linkedDriver = existingDriver;
      }
    } else if (typeof driverName === 'string' && driverName.trim() && typeof driverLicenseNumber === 'string' && driverLicenseNumber.trim()) {
      const newDriver = {
        id: `drv-${crypto.randomUUID().slice(0, 8)}`,
        fullName: driverName.trim(),
        phone: typeof driverPhone === 'string' && driverPhone.trim() ? driverPhone.trim() : '+251 911 000 000',
        licenseNumber: driverLicenseNumber.trim().toUpperCase(),
        licenseExpiry: typeof driverLicenseExpiry === 'string' && driverLicenseExpiry ? driverLicenseExpiry : '2028-06-01',
        companyId,
        assignedVehicleId: vehicle.id,
        assignedRouteId: vehicle.assignedRouteId,
        assignedRouteName: vehicle.assignedRouteName,
        routeHistory: [],
        verificationStatus: 'Verified' as VerificationStatus,
        createdAt: nowIso,
      };
      ensureDriverBadge(newDriver, db.vehicles, db.companies);
      db.drivers.unshift(newDriver);
      linkedDriver = newDriver;
    }

    appendAudit(
      db,
      { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
      'VEHICLE_REGISTERED',
      'Vehicle',
      vehicle.registrationNumber,
      `Registered ${vehicle.vehicleCode} (${vehicle.vehicleType} Level ${vehicle.vehicleLevel}, ${vehicle.model}, ${vehicle.capacity} seats) on route ${vehicle.assignedRouteName} with permanent QR v${vehicle.qrVersion || 1}.`
    );
    saveDb(db);
    res.status(201).json({ vehicle, driver: linkedDriver });
  });

  app.patch('/api/admin/vehicles/:id', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const vehicle = db.vehicles.find((v) => v.id === req.params.id);
    if (!vehicle) {
      res.status(404).json({ error: 'Vehicle not found.' });
      return;
    }
    const {
      assignedRouteId,
      destination,
      startingStation,
      capacity,
      driverId,
      vehicleType,
      vehicleLevel,
      model,
      reason,
      effectiveDate,
    } = req.body || {};

    if (vehicleType !== undefined) {
      const vt = String(vehicleType).trim();
      if (vt !== 'Minibus' && vt !== 'Bus') {
        res.status(400).json({ error: 'Vehicle type must be either Minibus or Bus.' });
        return;
      }
      vehicle.vehicleType = vt;
    }
    if (vehicleLevel !== undefined) {
      const nextLevel = normalizeVehicleLevelValue(vehicleLevel);
      if (!nextLevel) {
        res.status(400).json({ error: 'Vehicle level must be Level 1, Level 2, or Level 3.' });
        return;
      }
      vehicle.vehicleLevel = nextLevel;
    }
    if (typeof model === 'string' && model.trim()) {
      vehicle.model = model.trim();
    }

    const oldRouteId = vehicle.assignedRouteId;
    const oldRouteName = vehicle.assignedRouteName || (vehicle.destination ? `Adama → ${vehicle.destination}` : 'Unassigned');
    let nextRouteObj: typeof db.routes[number] | undefined;
    if (typeof assignedRouteId === 'string' && assignedRouteId && assignedRouteId !== oldRouteId) {
      nextRouteObj = db.routes.find((r) => r.id === assignedRouteId);
      if (!nextRouteObj) {
        res.status(404).json({ error: 'Selected route not found.' });
        return;
      }
    }
    const isRouteChanging = Boolean(
      nextRouteObj ||
        (typeof destination === 'string' && destination.trim() && destination.trim().toLowerCase() !== (vehicle.destination || '').toLowerCase())
    );
    if (isRouteChanging) {
      const cleanReason = typeof reason === 'string' ? reason.trim() : '';
      const cleanDate = typeof effectiveDate === 'string' ? effectiveDate.trim() : '';
      if (cleanReason.length < 3) {
        res.status(400).json({ error: 'A reason (at least 3 characters) is required when changing a route.' });
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
        res.status(400).json({ error: 'A valid effective date (YYYY-MM-DD) is required when changing a route.' });
        return;
      }
      if (nextRouteObj) {
        vehicle.assignedRouteId = nextRouteObj.id;
        vehicle.assignedRouteName = nextRouteObj.name;
        vehicle.destination = nextRouteObj.destination;
      } else if (typeof destination === 'string' && destination.trim()) {
        vehicle.destination = destination.trim();
        const matchByDest = db.routes.find((r) => r.destination.toLowerCase() === vehicle.destination!.toLowerCase());
        if (matchByDest) {
          vehicle.assignedRouteId = matchByDest.id;
          vehicle.assignedRouteName = matchByDest.name;
        }
      }
      vehicle.assignedRouteEffectiveDate = cleanDate;

      const nowIso = new Date().toISOString();
      const linkedDrivers = db.drivers.filter((d) => d.assignedVehicleId === vehicle.id);
      for (const drv of linkedDrivers) {
        if (!Array.isArray(drv.routeHistory)) drv.routeHistory = [];
        drv.routeHistory.unshift({
          id: `rth-${crypto.randomUUID().slice(0, 8)}`,
          oldRouteId,
          oldRouteName,
          newRouteId: vehicle.assignedRouteId || '',
          newRouteName: vehicle.assignedRouteName || `Adama → ${vehicle.destination}`,
          reason: cleanReason,
          effectiveDate: cleanDate,
          changedById: req.currentUser!.id,
          changedByName: req.currentUser!.fullName,
          changedByRole: req.currentUser!.role,
          changedAt: nowIso,
        });
        drv.assignedRouteId = vehicle.assignedRouteId;
        drv.assignedRouteName = vehicle.assignedRouteName;
        drv.assignedRouteEffectiveDate = cleanDate;
        drv.routeNoticePending = true;
      }
      appendAudit(
        db,
        { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
        'DRIVER_ROUTE_CHANGED',
        'Vehicle',
        vehicle.registrationNumber,
        `Route changed from "${oldRouteName}" to "${vehicle.assignedRouteName}" effective ${cleanDate}. Reason: ${cleanReason}.`
      );
    }

    if (typeof startingStation === 'string' && startingStation.trim()) {
      vehicle.startingStation = startingStation.trim();
    }
    if (capacity !== undefined) {
      vehicle.capacity = Math.max(1, Math.min(80, Number(capacity)));
    }
    // Preserve permanent cryptographic qrToken across route/capacity edits
    ensureVehicleIdentity(vehicle, db.routes);

    if (typeof driverId === 'string') {
      db.drivers.forEach((d) => {
        if (d.assignedVehicleId === vehicle.id && d.id !== driverId) {
          d.assignedVehicleId = undefined;
        }
      });
      if (driverId) {
        const targetDrv = db.drivers.find((d) => d.id === driverId);
        if (targetDrv) {
          targetDrv.assignedVehicleId = vehicle.id;
          targetDrv.assignedRouteId = vehicle.assignedRouteId;
          targetDrv.assignedRouteName = vehicle.assignedRouteName;
          ensureDriverBadge(targetDrv, db.vehicles, db.companies);
        }
      }
    }
    appendAudit(
      db,
      { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
      'VEHICLE_UPDATED',
      'Vehicle',
      vehicle.registrationNumber,
      `Updated vehicle (${vehicle.vehicleType} Level ${vehicle.vehicleLevel || 1}, ${vehicle.capacity} seats, route ${vehicle.assignedRouteName}).`
    );
    saveDb(db);
    res.json({ vehicle });
  });

  app.post('/api/admin/vehicles/:id/log-qr-action', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const vehicle = db.vehicles.find((v) => v.id === req.params.id);
    if (!vehicle) {
      res.status(404).json({ error: 'Vehicle not found.' });
      return;
    }
    const rawAction = String(req.body?.action || 'PRINT').toUpperCase();
    const allowed = new Set(['ISSUE', 'PRINT', 'DOWNLOAD_PNG', 'DOWNLOAD_PDF', 'COPY_TOKEN']);
    const action = allowed.has(rawAction) ? rawAction : 'PRINT';
    appendAudit(
      db,
      { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
      `VEHICLE_QR_${action}`,
      'Vehicle',
      vehicle.registrationNumber,
      `QR card action "${action}" on ${vehicle.vehicleCode || vehicle.id} (v${vehicle.qrVersion || 1}).`
    );
    saveDb(db);
    res.json({ ok: true });
  });

  app.post('/api/admin/vehicles/:id/revoke-qr', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const vehicle = db.vehicles.find((v) => v.id === req.params.id);
    if (!vehicle) {
      res.status(404).json({ error: 'Vehicle not found.' });
      return;
    }
    ensureVehicleIdentity(vehicle, db.routes);
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim().length >= 3
        ? req.body.reason.trim()
        : 'Lost or compromised QR card replaced by administrator';
    const nowIso = new Date().toISOString();
    const oldToken = vehicle.qrToken!;
    const oldVersion = vehicle.qrVersion || 1;
    if (!Array.isArray(vehicle.revokedQrTokens)) {
      vehicle.revokedQrTokens = [];
    }
    vehicle.revokedQrTokens.unshift({
      tokenHash: hashQrToken(oldToken),
      tokenPreview: `${oldToken.slice(0, 8)}...${oldToken.slice(-4)}`,
      version: oldVersion,
      revokedAt: nowIso,
      revokedBy: req.currentUser!.fullName,
      reason,
    });
    if (vehicle.revokedQrTokens.length > 25) {
      vehicle.revokedQrTokens.length = 25;
    }

    const newToken = createVehicleQrToken();
    vehicle.qrToken = newToken;
    vehicle.qrPayload = newToken;
    vehicle.qrVersion = oldVersion + 1;
    vehicle.qrIssuedAt = nowIso;

    appendAudit(
      db,
      { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
      'VEHICLE_QR_REVOKED_AND_REPLACED',
      'Vehicle',
      vehicle.registrationNumber,
      `Revoked QR v${oldVersion} (${reason}) and issued permanent QR v${vehicle.qrVersion} for ${vehicle.vehicleCode}.`
    );
    saveDb(db);
    res.json({
      vehicle,
      revokedVersion: oldVersion,
      newQrVersion: vehicle.qrVersion,
    });
  });

  app.patch('/api/admin/vehicles/:id/verify', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const vehicle = db.vehicles.find((v) => v.id === req.params.id);
    if (!vehicle) {
      res.status(404).json({ error: 'Vehicle not found.' });
      return;
    }
    const status = req.body?.verificationStatus as VerificationStatus;
    if (!['Pending', 'Verified', 'Rejected', 'Suspended'].includes(status)) {
      res.status(400).json({ error: 'Invalid verification status.' });
      return;
    }
    vehicle.verificationStatus = status;
    ensureVehicleIdentity(vehicle, db.routes);
    appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'VEHICLE_VERIFICATION_CHANGED', 'Vehicle', vehicle.registrationNumber, `Set to ${status}.`);
    saveDb(db);
    res.json({ vehicle });
  });

  // Drivers CRUD, Verification, Route Assignment & QR Actions (Strictly Station Admin & Super Admin)
  app.post('/api/admin/drivers', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const { fullName, phone, licenseNumber, licenseExpiry, companyId, assignedVehicleId, assignedRouteId } = req.body || {};
    if (!fullName || !phone || !licenseNumber || !companyId) {
      res.status(400).json({ error: 'Driver name, phone, license number, and company are required.' });
      return;
    }
    const veh = assignedVehicleId ? db.vehicles.find((v) => v.id === assignedVehicleId) : undefined;
    const rt = assignedRouteId
      ? db.routes.find((r) => r.id === assignedRouteId)
      : veh?.assignedRouteId
      ? db.routes.find((r) => r.id === veh.assignedRouteId)
      : undefined;

    const driver = {
      id: `drv-${crypto.randomUUID().slice(0, 8)}`,
      fullName: String(fullName).trim(),
      phone: String(phone).trim(),
      licenseNumber: String(licenseNumber).trim().toUpperCase(),
      licenseExpiry: String(licenseExpiry || '2028-01-01'),
      companyId,
      assignedVehicleId: veh?.id || undefined,
      assignedRouteId: rt?.id || veh?.assignedRouteId,
      assignedRouteName: rt?.name || veh?.assignedRouteName,
      routeHistory: [],
      verificationStatus: 'Verified' as VerificationStatus,
      createdAt: new Date().toISOString(),
    };
    ensureDriverBadge(driver, db.vehicles, db.companies);
    db.drivers.unshift(driver);
    appendAudit(
      db,
      { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
      'DRIVER_REGISTERED',
      'Driver',
      driver.licenseNumber,
      `Registered driver ${driver.fullName} (QR Badge ${(driver as { badgeCode?: string }).badgeCode || '—'}, route ${driver.assignedRouteName || 'Unassigned'}).`
    );
    saveDb(db);
    res.status(201).json({ driver });
  });

  app.patch('/api/admin/drivers/:id', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const driver = db.drivers.find((d) => d.id === req.params.id);
    if (!driver) {
      res.status(404).json({ error: 'Driver not found.' });
      return;
    }
    const { fullName, phone, licenseNumber, licenseExpiry, companyId, assignedRouteId, destination } = req.body || {};
    if (assignedRouteId !== undefined || destination !== undefined) {
      res.status(400).json({
        error: 'To change a driver route, use the Change Route action with a required reason and effective date.',
      });
      return;
    }
    if (typeof fullName === 'string' && fullName.trim()) driver.fullName = fullName.trim();
    if (typeof phone === 'string' && phone.trim()) driver.phone = phone.trim();
    if (typeof licenseNumber === 'string' && licenseNumber.trim()) {
      driver.licenseNumber = licenseNumber.trim().toUpperCase();
    }
    if (typeof licenseExpiry === 'string' && licenseExpiry.trim()) {
      driver.licenseExpiry = licenseExpiry.trim();
    }
    if (typeof companyId === 'string' && companyId.trim()) {
      driver.companyId = companyId.trim();
    }
    appendAudit(
      db,
      { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
      'DRIVER_UPDATED',
      'Driver',
      driver.licenseNumber,
      `Updated driver record for ${driver.fullName}.`
    );
    saveDb(db);
    res.json({ driver });
  });

  app.post('/api/admin/drivers/:id/change-route', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const driver = db.drivers.find((d) => d.id === req.params.id);
    if (!driver) {
      res.status(404).json({ error: 'Driver not found.' });
      return;
    }
    const { newRouteId, reason, effectiveDate } = req.body || {};
    if (typeof newRouteId !== 'string' || !newRouteId.trim()) {
      res.status(400).json({ error: 'Select the new destination route.' });
      return;
    }
    const newRoute = db.routes.find((r) => r.id === newRouteId.trim());
    if (!newRoute || newRoute.status !== 'Active') {
      res.status(404).json({ error: 'Selected route was not found or is inactive.' });
      return;
    }
    const cleanReason = typeof reason === 'string' ? reason.trim() : '';
    if (cleanReason.length < 3) {
      res.status(400).json({ error: 'A reason (at least 3 characters) is required to change a driver route.' });
      return;
    }
    const cleanDate = typeof effectiveDate === 'string' ? effectiveDate.trim() : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      res.status(400).json({ error: 'A valid effective date (YYYY-MM-DD) is required.' });
      return;
    }

    const assignedVeh = driver.assignedVehicleId
      ? db.vehicles.find((v) => v.id === driver.assignedVehicleId)
      : undefined;
    const oldRouteId = driver.assignedRouteId || assignedVeh?.assignedRouteId;
    const oldRouteName =
      driver.assignedRouteName ||
      assignedVeh?.assignedRouteName ||
      (assignedVeh?.destination ? `Adama → ${assignedVeh.destination}` : 'Unassigned');

    if (oldRouteId === newRoute.id && oldRouteName === newRoute.name) {
      res.status(400).json({ error: `Driver is already assigned to ${newRoute.name}.` });
      return;
    }

    const nowIso = new Date().toISOString();
    const record = {
      id: `rth-${crypto.randomUUID().slice(0, 8)}`,
      oldRouteId,
      oldRouteName,
      newRouteId: newRoute.id,
      newRouteName: newRoute.name,
      reason: cleanReason,
      effectiveDate: cleanDate,
      changedById: req.currentUser!.id,
      changedByName: req.currentUser!.fullName,
      changedByRole: req.currentUser!.role,
      changedAt: nowIso,
    };
    if (!Array.isArray(driver.routeHistory)) driver.routeHistory = [];
    driver.routeHistory.unshift(record);
    driver.assignedRouteId = newRoute.id;
    driver.assignedRouteName = newRoute.name;
    driver.assignedRouteEffectiveDate = cleanDate;
    driver.routeNoticePending = true;

    if (assignedVeh) {
      assignedVeh.assignedRouteId = newRoute.id;
      assignedVeh.assignedRouteName = newRoute.name;
      assignedVeh.destination = newRoute.destination;
      assignedVeh.assignedRouteEffectiveDate = cleanDate;
      ensureVehicleIdentity(assignedVeh, db.routes);
    }

    appendAudit(
      db,
      { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
      'DRIVER_ROUTE_CHANGED',
      'Driver',
      driver.fullName,
      `Changed route from "${oldRouteName}" to "${newRoute.name}" effective ${cleanDate}. Reason: ${cleanReason}.`
    );
    saveDb(db);
    res.json({ driver, vehicle: assignedVeh, routeChange: record });
  });

  app.post('/api/admin/drivers/:id/revoke-qr', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const driver = db.drivers.find((d) => d.id === req.params.id);
    if (!driver) {
      res.status(404).json({ error: 'Driver not found.' });
      return;
    }
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim().length >= 3
        ? req.body.reason.trim()
        : 'Replaced by agency administrator';
    driver.badgeCode = `DRV-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Date.now().toString().slice(-3)}`;
    driver.badgeQrPayload = undefined;
    ensureDriverBadge(driver, db.vehicles, db.companies);
    appendAudit(
      db,
      { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
      'DRIVER_QR_REPLACED',
      'Driver',
      driver.fullName,
      `Issued replacement driver QR badge ${driver.badgeCode}. Reason: ${reason}.`
    );
    saveDb(db);
    res.json({ driver });
  });

  app.post('/api/admin/drivers/:id/log-qr-action', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const driver = db.drivers.find((d) => d.id === req.params.id);
    if (!driver) {
      res.status(404).json({ error: 'Driver not found.' });
      return;
    }
    const rawAction = String(req.body?.action || 'PRINT').toUpperCase();
    const allowed = new Set(['ISSUE', 'PRINT', 'DOWNLOAD_PNG', 'COPY_TOKEN']);
    const action = allowed.has(rawAction) ? rawAction : 'PRINT';
    appendAudit(
      db,
      { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
      `DRIVER_QR_${action}`,
      'Driver',
      driver.fullName,
      `Driver QR badge action "${action}" (${driver.badgeCode || driver.id}).`
    );
    saveDb(db);
    res.json({ ok: true });
  });

  app.patch('/api/admin/drivers/:id/verify', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const driver = db.drivers.find((d) => d.id === req.params.id);
    if (!driver) {
      res.status(404).json({ error: 'Driver not found.' });
      return;
    }
    const status = req.body?.verificationStatus as VerificationStatus;
    if (!['Pending', 'Verified', 'Rejected', 'Suspended'].includes(status)) {
      res.status(400).json({ error: 'Invalid verification status.' });
      return;
    }
    driver.verificationStatus = status;
    if (status === 'Verified') {
      ensureDriverBadge(driver, db.vehicles, db.companies);
    } else {
      driver.badgeQrPayload = undefined;
    }
    appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'DRIVER_VERIFICATION_CHANGED', 'Driver', driver.fullName, `Set to ${status}.`);
    saveDb(db);
    res.json({ driver });
  });

  // Companies CRUD & Verification
  app.post('/api/admin/companies', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const { name, code, licenseNumber, contactPhone, contactEmail } = req.body || {};
    if (!name || !code || !licenseNumber) {
      res.status(400).json({ error: 'Company name, code, and license number are required.' });
      return;
    }
    const company = {
      id: `cmp-${crypto.randomUUID().slice(0, 8)}`,
      name: String(name).trim(),
      code: String(code).trim().toUpperCase(),
      licenseNumber: String(licenseNumber).trim(),
      contactPhone: String(contactPhone || '+251 22 000 0000').trim(),
      contactEmail: String(contactEmail || 'ops@company-demo.et').trim(),
      verificationStatus: 'Verified' as VerificationStatus,
      assignedRouteIds: [],
      createdAt: new Date().toISOString(),
    };
    db.companies.unshift(company);
    appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'COMPANY_REGISTERED', 'Company', company.name, `Registered code ${company.code}.`);
    saveDb(db);
    res.status(201).json({ company });
  });

  app.patch('/api/admin/companies/:id/verify', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const company = db.companies.find((c) => c.id === req.params.id);
    if (!company) {
      res.status(404).json({ error: 'Company not found.' });
      return;
    }
    const status = req.body?.verificationStatus as VerificationStatus;
    if (!['Pending', 'Verified', 'Rejected', 'Suspended'].includes(status)) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }
    company.verificationStatus = status;
    appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'COMPANY_VERIFICATION_CHANGED', 'Company', company.name, `Set to ${status}.`);
    saveDb(db);
    res.json({ company });
  });

  // Destination, Road Distance & Official Tariff Management Endpoints
  app.get('/api/destinations', (req, res) => {
    const db = getDb();
    const includeSuspended = req.query.includeSuspended === '1';
    const routes = includeSuspended ? db.routes : db.routes.filter((r) => r.status === 'Active');
    const items = routes.map((rt) => {
      const routeTariffs = db.tariffs.filter((t) => t.routeId === rt.id);
      const routeVehicles = db.vehicles.filter(
        (v) =>
          v.verificationStatus === 'Verified' &&
          (v.assignedRouteId === rt.id || v.destination?.toLowerCase() === rt.destination.toLowerCase())
      );
      const upcomingSchedules = db.schedules
        .filter((s) => s.published && s.routeId === rt.id && s.status !== 'Cancelled' && s.status !== 'Arrived')
        .map((s) => ({
          id: s.id,
          departureTime: s.departureTime,
          officialFareEtb: s.officialFareEtb,
          status: s.status,
          gateNumber: db.gates.find((g) => g.id === s.gateId)?.gateNumber || 'TBD',
          vehicleRegNumber: db.vehicles.find((v) => v.id === s.vehicleId)?.registrationNumber,
          vehicleType: db.vehicles.find((v) => v.id === s.vehicleId)?.vehicleType,
          companyName: db.companies.find((c) => c.id === s.companyId)?.name,
        }));
      return {
        ...rt,
        tariffs: routeTariffs,
        availableVehicleCount: routeVehicles.length,
        insideStationVehicleCount: routeVehicles.filter((v) => v.stationPresenceStatus === 'Inside Station').length,
        upcomingSchedules,
      };
    });
    res.json({
      destinations: items,
      tariffs: db.tariffs.filter((t) => routes.some((r) => r.id === t.routeId)),
      fareHistory: db.fareHistory.slice(0, 40),
    });
  });

  app.get(
    '/api/admin/destinations-tariffs/overview',
    requireRoles('station_admin', 'super_admin', 'company_admin', 'traffic_police', 'city_police'),
    (_req, res) => {
      const db = getDb();
      const payload: DestinationTariffOverviewBundle = {
        destinations: db.routes,
        tariffs: db.tariffs,
        fareHistory: db.fareHistory,
        vehicles: db.vehicles,
        schedules: db.schedules,
        companies: db.companies,
        fareComplaints: db.reports.filter((r) => r.type === 'tariff_violation'),
      };
      res.json(payload);
    }
  );

  app.post(
    '/api/admin/destinations/calculate-distance',
    requireRoles('station_admin', 'super_admin'),
    async (req: AuthedRequest, res) => {
      const db = getDb();
      const { destination, lat, lng } = req.body || {};
      if (typeof destination !== 'string' || !destination.trim()) {
        res.status(400).json({ error: 'Destination city name is required to calculate road distance.' });
        return;
      }
      try {
        const result = await calculateRoadRouteDistance(destination, lat, lng, db.routes);
        res.json(result);
      } catch (err) {
        res.status(422).json({ error: err instanceof Error ? err.message : 'Unable to calculate road distance.' });
      }
    }
  );

  // Routes & Destinations CRUD
  app.post('/api/admin/routes', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const {
      destinationId,
      origin,
      startingStation,
      destination,
      region,
      zone,
      routeDescription,
      intermediateStops,
      estimatedDurationMin,
      distanceKm,
      distanceSource,
      distanceVerified,
      distanceNotes,
      lat,
      lng,
      status,
      initialFareEtb,
      vehicleType,
      vehicleLevel,
      serviceType,
      authorityRef,
    } = req.body || {};

    if (!destination || !String(destination).trim()) {
      res.status(400).json({ error: 'Destination name is required.' });
      return;
    }

    const cleanOrigin = String(origin || 'Adama').trim() || 'Adama';
    const cleanDest = String(destination).trim();
    const cleanStart = String(startingStation || 'Adama Smart Station').trim() || 'Adama Smart Station';
    const cleanDistKm = Math.max(1, Number(distanceKm) || 80);
    const cleanDurationMin = Math.max(15, Number(estimatedDurationMin) || Math.round(cleanDistKm * 1.1));
    const nowIso = new Date().toISOString();
    const cleanSource = String(distanceSource || 'Station Admin Verified Highway Distance').trim();
    const actorLabel = `${req.currentUser!.fullName} (${req.currentUser!.role.replace('_', ' ')})`;

    const route: Route = {
      id: `rt-${crypto.randomUUID().slice(0, 8)}`,
      destinationId: typeof destinationId === 'string' && destinationId.trim() ? destinationId.trim().toUpperCase() : undefined,
      name: `${cleanOrigin} → ${cleanDest}`,
      origin: cleanOrigin,
      startingStation: cleanStart,
      destination: cleanDest,
      region: typeof region === 'string' && region.trim() ? region.trim() : 'Oromia',
      zone: typeof zone === 'string' && zone.trim() ? zone.trim() : cleanDest,
      routeDescription:
        typeof routeDescription === 'string' && routeDescription.trim()
          ? routeDescription.trim()
          : undefined,
      intermediateStops: Array.isArray(intermediateStops)
        ? intermediateStops.map((s) => String(s).trim()).filter(Boolean)
        : String(intermediateStops || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
      estimatedDurationMin: cleanDurationMin,
      distanceKm: cleanDistKm,
      distanceVerified: typeof distanceVerified === 'boolean' ? distanceVerified : true,
      distanceSource: cleanSource,
      distanceUpdatedAt: nowIso,
      distanceUpdatedBy: actorLabel,
      distanceHistory: [
        {
          distanceKm: cleanDistKm,
          source: cleanSource,
          updatedBy: actorLabel,
          updatedAt: nowIso,
          notes: typeof distanceNotes === 'string' && distanceNotes.trim() ? distanceNotes.trim() : 'Initial registered road distance.',
        },
      ],
      lat: Number.isFinite(Number(lat)) ? Number(lat) : undefined,
      lng: Number.isFinite(Number(lng)) ? Number(lng) : undefined,
      status: status === 'Suspended' ? 'Suspended' : 'Active',
    };
    ensureRouteIdentity(route, db.routes.length + 1);
    db.routes.push(route);

    let createdTariff: Tariff | undefined;
    if (initialFareEtb !== undefined && Number(initialFareEtb) > 0) {
      const resolvedFare = Number(initialFareEtb);
      const resolvedVehicleType = String(vehicleType || 'Minibus').trim() || 'Minibus';
      const resolvedVehicleLevel =
        resolvedVehicleType === 'Minibus'
          ? normalizeVehicleLevel(vehicleLevel, resolvedVehicleType) || 1
          : undefined;
      const resolvedServiceType: TariffServiceType =
        serviceType && ['Standard', 'Express', 'VIP', 'Short-Distance Shuttle'].includes(serviceType)
          ? serviceType
          : 'Standard';
      const resolvedAuthRef = String(authorityRef || `OTB-DIR-${new Date().getFullYear()}-${String(db.tariffs.length + 1).padStart(2, '0')}`).trim();
      const effectiveDate = nowIso.slice(0, 10);

      createdTariff = {
        id: `trf-${crypto.randomUUID().slice(0, 8)}`,
        routeId: route.id,
        vehicleType: resolvedVehicleType,
        vehicleLevel: resolvedVehicleLevel,
        serviceType: resolvedServiceType,
        officialFareEtb: resolvedFare,
        effectiveDate,
        authorityRef: resolvedAuthRef,
        updatedByName: req.currentUser!.fullName,
        notes: 'Initial official passenger tariff registered with destination.',
        previousTariffRecords: [],
        updatedAt: nowIso,
      };
      db.tariffs.push(createdTariff);
      db.fareHistory.unshift({
        id: `fhr-${crypto.randomUUID().slice(0, 8)}`,
        routeId: route.id,
        routeName: route.name,
        vehicleType: resolvedVehicleType,
        vehicleLevel: resolvedVehicleLevel,
        serviceType: resolvedServiceType,
        newFareEtb: resolvedFare,
        effectiveDate,
        authorityRef: resolvedAuthRef,
        approvedByName: req.currentUser!.fullName,
        approvedByRole: req.currentUser!.role,
        approvalNotes: createdTariff.notes,
        recordedAt: nowIso,
      });
    }

    appendAudit(
      db,
      { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
      'ROUTE_CREATED',
      'Route',
      `${route.destinationId} (${route.name})`,
      `${route.distanceKm} km · ${route.region}/${route.zone}`
    );
    saveDb(db);
    broadcastPublicStationUpdate(db);
    res.status(201).json({ route, tariff: createdTariff });
  });

  app.patch('/api/admin/routes/:id', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const route = db.routes.find((r) => r.id === req.params.id);
    if (!route) {
      res.status(404).json({ error: 'Destination route not found.' });
      return;
    }

    const {
      destination,
      origin,
      startingStation,
      region,
      zone,
      routeDescription,
      intermediateStops,
      estimatedDurationMin,
      distanceKm,
      distanceSource,
      distanceVerified,
      distanceNotes,
      lat,
      lng,
      status,
    } = req.body || {};

    const nowIso = new Date().toISOString();
    const actorLabel = `${req.currentUser!.fullName} (${req.currentUser!.role.replace('_', ' ')})`;

    if (typeof origin === 'string' && origin.trim()) route.origin = origin.trim();
    if (typeof destination === 'string' && destination.trim()) route.destination = destination.trim();
    if (typeof startingStation === 'string' && startingStation.trim()) route.startingStation = startingStation.trim();
    if (typeof region === 'string' && region.trim()) route.region = region.trim();
    if (typeof zone === 'string' && zone.trim()) route.zone = zone.trim();
    if (typeof routeDescription === 'string') route.routeDescription = routeDescription.trim();
    if (intermediateStops !== undefined) {
      route.intermediateStops = Array.isArray(intermediateStops)
        ? intermediateStops.map((s) => String(s).trim()).filter(Boolean)
        : String(intermediateStops)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
    }
    if (estimatedDurationMin !== undefined && Number(estimatedDurationMin) > 0) {
      route.estimatedDurationMin = Math.max(15, Number(estimatedDurationMin));
    }
    if (Number.isFinite(Number(lat))) route.lat = Number(lat);
    if (Number.isFinite(Number(lng))) route.lng = Number(lng);
    if (status === 'Active' || status === 'Suspended') {
      route.status = status;
    }
    route.name = `${route.origin} → ${route.destination}`;

    const distanceChanged =
      (distanceKm !== undefined && Number(distanceKm) > 0 && Number(distanceKm) !== route.distanceKm) ||
      (typeof distanceSource === 'string' && distanceSource.trim() && distanceSource.trim() !== route.distanceSource) ||
      (typeof distanceVerified === 'boolean' && distanceVerified !== route.distanceVerified);

    if (distanceKm !== undefined && Number(distanceKm) > 0) {
      route.distanceKm = Math.round(Number(distanceKm) * 10) / 10;
    }
    if (typeof distanceSource === 'string' && distanceSource.trim()) {
      route.distanceSource = distanceSource.trim();
    }
    if (typeof distanceVerified === 'boolean') {
      route.distanceVerified = distanceVerified;
    }

    if (distanceChanged) {
      route.distanceUpdatedAt = nowIso;
      route.distanceUpdatedBy = actorLabel;
      if (!Array.isArray(route.distanceHistory)) route.distanceHistory = [];
      route.distanceHistory.unshift({
        distanceKm: route.distanceKm,
        source: route.distanceSource || 'Station Admin Verification',
        updatedBy: actorLabel,
        updatedAt: nowIso,
        notes: typeof distanceNotes === 'string' && distanceNotes.trim() ? distanceNotes.trim() : 'Road distance verified/updated by station administrator.',
      });
    }

    ensureRouteIdentity(route);

    // Automatically cascade route naming/destination to assigned vehicles & refresh vehicle QR payloads
    db.vehicles.forEach((v) => {
      if (v.assignedRouteId === route.id) {
        v.assignedRouteName = route.name;
        v.destination = route.destination;
        v.qrPayload = undefined;
        ensureVehicleIdentity(v, db.routes);
      }
    });

    appendAudit(
      db,
      { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
      'ROUTE_UPDATED',
      'Route',
      `${route.destinationId} (${route.name})`,
      `Status: ${route.status} · ${route.distanceKm} km · Verified: ${route.distanceVerified}`
    );
    saveDb(db);
    broadcastPublicStationUpdate(db);
    res.json({ route });
  });

  // Schedules CRUD with REAL conflict prevention (vehicle overlap, driver overlap, gate overlap, capacity)
  app.post('/api/admin/schedules', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const { routeId, vehicleId, driverId, gateId, departureTime, officialFareEtb, totalSeats } = req.body || {};
    const route = db.routes.find((r) => r.id === routeId);
    const vehicle = db.vehicles.find((v) => v.id === vehicleId);
    const driver = db.drivers.find((d) => d.id === driverId);
    const gate = db.gates.find((g) => g.id === gateId);

    if (!route || !vehicle || !driver || !gate || !departureTime) {
      res.status(400).json({ error: 'Route, vehicle, driver, gate, and departure time are required.' });
      return;
    }
    if (route.status === 'Suspended') {
      res.status(400).json({ error: `Destination route ${route.name} is currently deactivated/suspended.` });
      return;
    }
    if (vehicle.verificationStatus !== 'Verified' || driver.verificationStatus !== 'Verified') {
      res.status(400).json({ error: 'Only Verified vehicles and Verified drivers may be scheduled.' });
      return;
    }
    if (gate.status === 'Maintenance') {
      res.status(400).json({ error: `${gate.gateNumber} is currently under Maintenance.` });
      return;
    }

    const depIso = new Date(departureTime).toISOString();
    const arrIso = new Date(new Date(departureTime).getTime() + route.estimatedDurationMin * 60_000).toISOString();
    const seats = Number(totalSeats) || vehicle.capacity;
    if (seats > vehicle.capacity) {
      res.status(400).json({ error: `Requested seats (${seats}) exceeds registered vehicle capacity (${vehicle.capacity}).` });
      return;
    }

    const activeSchedules = db.schedules.filter((s) => s.status !== 'Cancelled' && s.status !== 'Arrived');
    if (activeSchedules.some((s) => s.vehicleId === vehicle.id && intervalsOverlap(s.departureTime, s.expectedArrivalTime, depIso, arrIso))) {
      res.status(409).json({ error: `Schedule conflict: Vehicle ${vehicle.registrationNumber} is already assigned to an overlapping trip.` });
      return;
    }
    if (activeSchedules.some((s) => s.driverId === driver.id && intervalsOverlap(s.departureTime, s.expectedArrivalTime, depIso, arrIso))) {
      res.status(409).json({ error: `Schedule conflict: Driver ${driver.fullName} is already assigned to an overlapping trip.` });
      return;
    }
    // Prevent conflicting gate departures within a 45-minute boarding window
    const gateWindowStart = new Date(new Date(depIso).getTime() - 45 * 60_000).toISOString();
    const gateWindowEnd = new Date(new Date(depIso).getTime() + 20 * 60_000).toISOString();
    if (
      activeSchedules.some(
        (s) =>
          s.gateId === gate.id &&
          intervalsOverlap(
            new Date(new Date(s.departureTime).getTime() - 45 * 60_000).toISOString(),
            new Date(new Date(s.departureTime).getTime() + 20 * 60_000).toISOString(),
            gateWindowStart,
            gateWindowEnd
          )
      )
    ) {
      res.status(409).json({ error: `Gate conflict: ${gate.gateNumber} already has a departure within 45 minutes of this time.` });
      return;
    }

    const matchingTariff = findMatchingTariff(
      db.tariffs,
      route.id,
      vehicle.vehicleType,
      vehicle.vehicleLevel
    );
    const resolvedFare = Number(officialFareEtb) > 0 ? Number(officialFareEtb) : matchingTariff?.officialFareEtb || 180;

    const schedule = {
      id: `sch-${crypto.randomUUID().slice(0, 8)}`,
      routeId: route.id,
      companyId: vehicle.companyId,
      vehicleId: vehicle.id,
      driverId: driver.id,
      gateId: gate.id,
      departureTime: depIso,
      expectedArrivalTime: arrIso,
      officialFareEtb: resolvedFare,
      totalSeats: seats,
      reservedSeats: [],
      status: 'Scheduled' as const,
      published: true,
    };

    db.schedules.push(schedule);
    if (gate.status === 'Available') {
      gate.status = 'Assigned';
      gate.currentScheduleId = schedule.id;
    }
    appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'SCHEDULE_CREATED', 'Schedule', schedule.id, `${route.name} at ${gate.gateNumber}.`);
    saveDb(db);
    broadcastPublicStationUpdate(db);
    res.status(201).json({ schedule });
  });

  // Gate Management
  app.patch('/api/admin/gates/:id', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const gate = db.gates.find((g) => g.id === req.params.id);
    if (!gate) {
      res.status(404).json({ error: 'Gate not found.' });
      return;
    }
    const valid: GateStatus[] = ['Available', 'Assigned', 'Boarding', 'Boarding Closed', 'Maintenance'];
    if (valid.includes(req.body?.status)) {
      gate.status = req.body.status;
      if (gate.status === 'Available' || gate.status === 'Maintenance') {
        gate.currentScheduleId = undefined;
      }
    }
    appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'GATE_UPDATED', 'Gate', gate.gateNumber, `Status changed to ${gate.status}.`);
    saveDb(db);
    res.json({ gate });
  });

  // Official Tariff Management (Strictly Station Admin & Super Admin only — drivers & passengers blocked with 403)
  app.post('/api/admin/tariffs', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const { routeId, vehicleType, vehicleLevel, serviceType, officialFareEtb, effectiveDate, authorityRef, notes, syncSchedules } = req.body || {};
    if (!routeId || !officialFareEtb || !authorityRef) {
      res.status(400).json({ error: 'Destination route, official fare (ETB), and authority directive reference are required.' });
      return;
    }
    const route = db.routes.find((r) => r.id === routeId);
    if (!route) {
      res.status(404).json({ error: 'Destination route not found.' });
      return;
    }
    const resolvedFare = Number(officialFareEtb);
    if (!Number.isFinite(resolvedFare) || resolvedFare <= 0) {
      res.status(400).json({ error: 'Official passenger fare must be a positive ETB amount.' });
      return;
    }
    const resolvedVehicleType = String(vehicleType || 'Bus').trim() || 'Bus';
    const resolvedVehicleLevel: VehicleLevel | undefined = normalizeVehicleLevelValue(vehicleLevel);
    const validServiceTypes: TariffServiceType[] = ['Standard', 'Express', 'VIP', 'Short-Distance Shuttle'];
    const resolvedServiceType: TariffServiceType = validServiceTypes.includes(serviceType) ? serviceType : 'Standard';
    const resolvedEffectiveDate = String(effectiveDate || new Date().toISOString().slice(0, 10)).trim();
    const resolvedAuthorityRef = String(authorityRef).trim();
    const nowIso = new Date().toISOString();

    const targetCategory = normalizeVehicleCategory(resolvedVehicleType);
    const existing = db.tariffs.find(
      (t) =>
        t.routeId === routeId &&
        (t.vehicleType === resolvedVehicleType || normalizeVehicleCategory(t.vehicleType) === targetCategory) &&
        (!resolvedVehicleLevel || t.vehicleLevel === resolvedVehicleLevel) &&
        (t.serviceType || 'Standard') === resolvedServiceType
    );

    let syncedCount = 0;
    const shouldSyncSchedules = syncSchedules !== false && resolvedServiceType === 'Standard';
    if (shouldSyncSchedules) {
      db.schedules.forEach((sch) => {
        if (sch.routeId === routeId && (sch.status === 'Scheduled' || sch.status === 'Boarding')) {
          const veh = db.vehicles.find((v) => v.id === sch.vehicleId);
          if (
            !veh ||
            ((veh.vehicleType === resolvedVehicleType || normalizeVehicleCategory(veh.vehicleType) === targetCategory) &&
              (!resolvedVehicleLevel || (veh.vehicleLevel || (veh.vehicleType === 'Minibus' ? 2 : 1)) === resolvedVehicleLevel))
          ) {
            sch.officialFareEtb = resolvedFare;
            syncedCount += 1;
          }
        }
      });
    }

    const levelLabel = resolvedVehicleLevel ? ` · Level ${resolvedVehicleLevel}` : '';

    if (existing) {
      const prevFare = existing.officialFareEtb;
      if (!Array.isArray(existing.previousTariffRecords)) {
        existing.previousTariffRecords = [];
      }
      existing.previousTariffRecords.unshift({
        officialFareEtb: prevFare,
        effectiveDate: existing.effectiveDate,
        authorityRef: existing.authorityRef,
        updatedByName: existing.updatedByName,
        recordedAt: existing.updatedAt || nowIso,
        notes: existing.notes,
      });
      existing.previousFareEtb = prevFare;
      existing.officialFareEtb = resolvedFare;
      existing.vehicleLevel = resolvedVehicleLevel;
      existing.effectiveDate = resolvedEffectiveDate;
      existing.authorityRef = resolvedAuthorityRef;
      existing.serviceType = resolvedServiceType;
      existing.updatedByName = req.currentUser!.fullName;
      existing.notes = notes ? String(notes).trim() : existing.notes;
      existing.updatedAt = nowIso;

      db.fareHistory.unshift({
        id: `fhr-${crypto.randomUUID().slice(0, 8)}`,
        routeId,
        routeName: route.name,
        vehicleType: resolvedVehicleType,
        vehicleLevel: resolvedVehicleLevel,
        serviceType: resolvedServiceType,
        previousFareEtb: prevFare,
        newFareEtb: resolvedFare,
        effectiveDate: resolvedEffectiveDate,
        authorityRef: resolvedAuthorityRef,
        approvedByName: req.currentUser!.fullName,
        approvedByRole: req.currentUser!.role,
        approvalNotes: existing.notes,
        recordedAt: nowIso,
      });
      appendAudit(
        db,
        { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
        'TARIFF_UPDATED',
        'Tariff',
        existing.id,
        `Updated ${route.name} (${resolvedVehicleType}${levelLabel} · ${resolvedServiceType}) from ${prevFare} to ${existing.officialFareEtb} ETB (${existing.authorityRef}).`
      );
      saveDb(db);
      broadcastPublicStationUpdate(db);
      res.json({ tariff: existing, syncedSchedulesCount: syncedCount });
      return;
    }

    const tariff: Tariff = {
      id: `trf-${crypto.randomUUID().slice(0, 8)}`,
      routeId,
      vehicleType: resolvedVehicleType,
      vehicleLevel: resolvedVehicleLevel,
      serviceType: resolvedServiceType,
      officialFareEtb: resolvedFare,
      effectiveDate: resolvedEffectiveDate,
      authorityRef: resolvedAuthorityRef,
      updatedByName: req.currentUser!.fullName,
      notes: notes ? String(notes).trim() : undefined,
      previousTariffRecords: [],
      updatedAt: nowIso,
    };
    db.tariffs.push(tariff);
    db.fareHistory.unshift({
      id: `fhr-${crypto.randomUUID().slice(0, 8)}`,
      routeId,
      routeName: route.name,
      vehicleType: resolvedVehicleType,
      vehicleLevel: resolvedVehicleLevel,
      serviceType: resolvedServiceType,
      newFareEtb: resolvedFare,
      effectiveDate: resolvedEffectiveDate,
      authorityRef: resolvedAuthorityRef,
      approvedByName: req.currentUser!.fullName,
      approvedByRole: req.currentUser!.role,
      approvalNotes: tariff.notes,
      recordedAt: nowIso,
    });
    appendAudit(
      db,
      { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
      'TARIFF_CREATED',
      'Tariff',
      tariff.id,
      `Published ${route.name} (${resolvedVehicleType}${levelLabel} · ${resolvedServiceType}) ${tariff.officialFareEtb} ETB.`
    );
    saveDb(db);
    broadcastPublicStationUpdate(db);
    res.status(201).json({ tariff, syncedSchedulesCount: syncedCount });
  });

  // Facilities & Announcements
  app.post('/api/admin/facilities', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const { name, category, zone, mapX, mapY, openHours, description } = req.body || {};
    if (!name || !category || !zone) {
      res.status(400).json({ error: 'Facility name, category, and zone are required.' });
      return;
    }
    const facility = {
      id: `fac-${crypto.randomUUID().slice(0, 8)}`,
      name: String(name).trim(),
      category,
      zone: String(zone).trim(),
      mapX: Math.max(5, Math.min(95, Number(mapX) || 50)),
      mapY: Math.max(5, Math.min(95, Number(mapY) || 50)),
      openHours: String(openHours || '05:00 – 22:00').trim(),
      description: String(description || '').trim(),
      isOpen: true,
    };
    db.facilities.push(facility);
    appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'FACILITY_ADDED', 'Facility', facility.name, `Added to ${facility.zone}.`);
    saveDb(db);
    res.status(201).json({ facility });
  });

  app.patch('/api/admin/facilities/:id/toggle', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const facility = db.facilities.find((f) => f.id === req.params.id);
    if (!facility) {
      res.status(404).json({ error: 'Facility not found.' });
      return;
    }
    facility.isOpen = !facility.isOpen;
    saveDb(db);
    res.json({ facility });
  });

  app.post('/api/admin/announcements', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const { title, message, priority } = req.body || {};
    if (!title || !message) {
      res.status(400).json({ error: 'Title and message are required.' });
      return;
    }
    const announcement = {
      id: `ann-${crypto.randomUUID().slice(0, 8)}`,
      title: String(title).trim(),
      message: String(message).trim(),
      priority: (['Normal', 'Important', 'Urgent'].includes(priority) ? priority : 'Normal') as 'Normal' | 'Important' | 'Urgent',
      publishedBy: req.currentUser!.fullName,
      createdAt: new Date().toISOString(),
    };
    db.announcements.unshift(announcement);
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      targetRole: 'all',
      title: announcement.title,
      message: announcement.message,
      category: 'Announcement',
      read: false,
      createdAt: announcement.createdAt,
    });
    appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'ANNOUNCEMENT_PUBLISHED', 'Announcement', announcement.id, announcement.title);
    saveDb(db);
    res.status(201).json({ announcement });
  });

  // Station Settings, Logo Upload, and Super Admin User Management
  app.patch('/api/admin/settings', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const {
      managingAgencyName,
      managingAgencyNameOm,
      managingAgencyNameAm,
      vehicleLevelNames,
      openingHours,
      emergencyDeskPhone,
      cityPolicePhone,
      trafficPolicePhone,
      smsEmergencyGatewayNumber,
      sosEscalationMinutes,
      digitalTicketingEnabled,
      stationLogoDataUrl,
      oromiaTourismUrl,
      stationAddress,
      contactEmail,
      stationMapUrl,
      telegramUrl,
      facebookUrl,
      tiktokUrl,
      youtubeUrl,
    } = req.body || {};
    if (typeof managingAgencyName === 'string' && managingAgencyName.trim()) {
      db.settings.managingAgencyName = managingAgencyName.trim().slice(0, 120);
    }
    if (typeof managingAgencyNameOm === 'string') {
      db.settings.managingAgencyNameOm = managingAgencyNameOm.trim().slice(0, 120);
    }
    if (typeof managingAgencyNameAm === 'string') {
      db.settings.managingAgencyNameAm = managingAgencyNameAm.trim().slice(0, 120);
    }
    if (vehicleLevelNames && typeof vehicleLevelNames === 'object') {
      const current = db.settings.vehicleLevelNames || {
        1: { en: 'Level 1', om: 'Sadarkaa 1', am: 'ደረጃ 1' },
        2: { en: 'Level 2', om: 'Sadarkaa 2', am: 'ደረጃ 2' },
        3: { en: 'Level 3', om: 'Sadarkaa 3', am: 'ደረጃ 3' },
      };
      for (const lvl of [1, 2, 3] as const) {
        const entry = (vehicleLevelNames as Record<string, Record<string, unknown>>)[String(lvl)];
        if (entry && typeof entry === 'object') {
          current[lvl] = {
            en: typeof entry.en === 'string' && entry.en.trim() ? entry.en.trim().slice(0, 60) : current[lvl].en,
            om: typeof entry.om === 'string' && entry.om.trim() ? entry.om.trim().slice(0, 60) : current[lvl].om,
            am: typeof entry.am === 'string' && entry.am.trim() ? entry.am.trim().slice(0, 60) : current[lvl].am,
          };
        }
      }
      db.settings.vehicleLevelNames = current;
    }
    if (typeof openingHours === 'string') db.settings.openingHours = openingHours.trim().slice(0, 120);
    if (typeof emergencyDeskPhone === 'string') db.settings.emergencyDeskPhone = emergencyDeskPhone.trim().slice(0, 60);
    if (typeof stationAddress === 'string') db.settings.stationAddress = stationAddress.trim().slice(0, 200);
    if (contactEmail === null || (typeof contactEmail === 'string' && contactEmail.trim() === '')) {
      db.settings.contactEmail = '';
    } else if (typeof contactEmail === 'string') {
      const trimmedEmail = contactEmail.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail) || trimmedEmail.length > 120) {
        res.status(400).json({ error: 'Enter a valid email address for the station contact email.' });
        return;
      }
      db.settings.contactEmail = trimmedEmail;
    }
    if (typeof cityPolicePhone === 'string' && cityPolicePhone.trim()) db.settings.cityPolicePhone = cityPolicePhone.trim();
    if (typeof trafficPolicePhone === 'string' && trafficPolicePhone.trim()) db.settings.trafficPolicePhone = trafficPolicePhone.trim();
    if (typeof smsEmergencyGatewayNumber === 'string' && smsEmergencyGatewayNumber.trim()) db.settings.smsEmergencyGatewayNumber = smsEmergencyGatewayNumber.trim();
    if (typeof sosEscalationMinutes === 'number' && sosEscalationMinutes >= 1 && sosEscalationMinutes <= 60) {
      db.settings.sosEscalationMinutes = sosEscalationMinutes;
    }
    if (typeof digitalTicketingEnabled === 'boolean') {
      db.settings.digitalTicketingEnabled = digitalTicketingEnabled;
    }
    const httpsFields: ReadonlyArray<{
      key: 'oromiaTourismUrl' | 'stationMapUrl' | 'telegramUrl' | 'facebookUrl' | 'tiktokUrl' | 'youtubeUrl';
      value: unknown;
      label: string;
    }> = [
      { key: 'oromiaTourismUrl', value: oromiaTourismUrl, label: 'Visit Oromia' },
      { key: 'stationMapUrl', value: stationMapUrl, label: 'Station Map' },
      { key: 'telegramUrl', value: telegramUrl, label: 'Telegram' },
      { key: 'facebookUrl', value: facebookUrl, label: 'Facebook' },
      { key: 'tiktokUrl', value: tiktokUrl, label: 'TikTok' },
      { key: 'youtubeUrl', value: youtubeUrl, label: 'YouTube' },
    ];
    for (const field of httpsFields) {
      if (field.value === undefined) continue;
      if (field.value === null || (typeof field.value === 'string' && field.value.trim() === '')) {
        db.settings[field.key] = '';
      } else if (typeof field.value === 'string') {
        const trimmedUrl = field.value.trim();
        try {
          const parsed = new URL(trimmedUrl);
          if (parsed.protocol !== 'https:' || !parsed.hostname) {
            res.status(400).json({ error: `${field.label} link must start with https://.` });
            return;
          }
          db.settings[field.key] = parsed.toString();
        } catch {
          res.status(400).json({ error: `Enter a valid https:// address for ${field.label}.` });
          return;
        }
      }
    }
    if (stationLogoDataUrl === null) {
      db.settings.stationLogoDataUrl = undefined;
    } else if (typeof stationLogoDataUrl === 'string') {
      // Strictly validate raster image data URL (no SVG/HTML XSS payloads) and max ~500KB
      if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(stationLogoDataUrl) || stationLogoDataUrl.length > 700_000) {
        res.status(400).json({ error: 'Station logo must be a PNG, JPG, or WebP image under 500 KB.' });
        return;
      }
      db.settings.stationLogoDataUrl = stationLogoDataUrl;
    }
    appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'SETTINGS_UPDATED', 'StationSettings', 'global', 'Updated station configuration.');
    saveDb(db);
    res.json({ settings: db.settings });
  });

  app.post('/api/admin/users', requireRoles('super_admin', 'station_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const { email, username, fullName, phone, role, password, companyId, stationCity } = req.body || {};
    const allowedRoles: UserRole[] = [
      'station_admin',
      'station_employee',
      'company_admin',
      'driver',
      'passenger',
      'traffic_police',
      'city_police',
      'super_admin',
    ];
    if (!email || !fullName || !password || String(password).length < 8 || !allowedRoles.includes(role)) {
      res.status(400).json({ error: 'Email, full name, password (min 8 characters), and valid role are required.' });
      return;
    }
    if (role === 'super_admin' && req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Insufficient permissions to create this account.' });
      return;
    }
    const cleanEmail = String(email).trim().toLowerCase();
    const cleanUsername = typeof username === 'string' && username.trim() ? username.trim().toLowerCase() : undefined;
    if (db.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      res.status(409).json({ error: 'Email already exists.' });
      return;
    }
    if (cleanUsername && db.users.some((u) => typeof u.username === 'string' && u.username.toLowerCase() === cleanUsername)) {
      res.status(409).json({ error: 'Username already exists.' });
      return;
    }
    const newUser: StoredUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      email: cleanEmail,
      username: cleanUsername,
      fullName: String(fullName).trim(),
      phone: String(phone || '+251 911 000 000').trim(),
      role,
      companyId: companyId || undefined,
      stationCity: role === 'station_employee' ? String(stationCity || 'All Stations').trim() : undefined,
      status: 'Active',
      preferredLanguage: 'en',
      notificationPrefs: { departureReminders: true, gateChanges: true, boardingAlerts: true, announcements: true },
      createdAt: new Date().toISOString(),
      passwordHash: hashPassword(String(password)),
    };
    db.users.push(newUser);
    appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'USER_CREATED', 'User', newUser.email, `Created ${role} account.`);
    saveDb(db);
    res.status(201).json({ user: sanitizeUser(newUser) });
  });

  app.patch('/api/admin/users/:id/status', requireRoles('super_admin', 'station_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (target.id === req.currentUser!.id) {
      res.status(400).json({ error: 'Cannot suspend your own active account.' });
      return;
    }
    if (target.role === 'super_admin' && req.currentUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Insufficient permissions to modify this account.' });
      return;
    }
    target.status = target.status === 'Active' ? 'Suspended' : 'Active';
    appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'USER_STATUS_TOGGLED', 'User', target.email, `Account ${target.status}.`);
    saveDb(db);
    res.json({ user: sanitizeUser(target) });
  });

  app.post('/api/admin/users/:id/reset-2fa', requireRoles('super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    target.totpSecret = undefined;
    target.totpEnabled = false;
    appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'ADMIN_2FA_RESET', 'User', target.email, 'Reset two-step verification; user must re-enroll on next sign-in.');
    saveDb(db);
    res.json({ user: sanitizeUser(target) });
  });

  // -------------------- CHOOSE MY CITY & ADMIN CITY MANAGEMENT --------------------
  app.get('/api/public/cities', (_req, res) => {
    const db = getDb();
    const publishedCities = (db.cities || [])
      .filter((c) => c.status === 'Published')
      .sort((a, b) => a.nameEn.localeCompare(b.nameEn))
      .map((city) => {
        const activeRouteCount = (db.cityRoutes || []).filter(
          (r) => r.destinationCityId === city.id && r.status === 'Active'
        ).length;
        return {
          ...city,
          activeRouteCount,
        };
      });
    res.json({ cities: publishedCities });
  });

  app.get('/api/public/cities/:slug', (req, res) => {
    const db = getDb();
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const city = (db.cities || []).find(
      (c) => c.status === 'Published' && (c.slug.toLowerCase() === slug || c.id === slug)
    );
    if (!city) {
      res.status(404).json({ error: 'City not found or not published.' });
      return;
    }
    const routes = (db.cityRoutes || []).filter(
      (r) => r.destinationCityId === city.id && r.status === 'Active'
    );
    res.json({ city, routes });
  });

  app.get('/api/public/city-media/:filename', (req, res) => {
    const rawName = String(req.params.filename || '');
    if (!/^[a-z0-9-]+\.(jpg|png|webp)$/i.test(rawName)) {
      res.status(400).json({ error: 'Invalid media filename.' });
      return;
    }
    const baseDir = path.resolve(CITY_MEDIA_DIR);
    const safeName = path.basename(rawName);
    const fullPath = path.resolve(baseDir, safeName);
    if (!fullPath.startsWith(baseDir + path.sep) || !fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'Media file not found.' });
      return;
    }
    const ext = path.extname(safeName).toLowerCase();
    const contentType =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(fullPath);
  });

  app.post(
    '/api/admin/cities/upload-mayor-photo',
    requireRoles('station_admin', 'super_admin'),
    (req: AuthedRequest, res) => {
      const { dataUrl, altText, permissionConfirmed } = (req.body || {}) as {
        dataUrl?: unknown;
        altText?: unknown;
        permissionConfirmed?: unknown;
      };
      const cleanAlt = cleanText(altText, 180);
      if (!cleanAlt) {
        res.status(400).json({ error: 'Alt text is required for the mayor photo.' });
        return;
      }
      if (permissionConfirmed !== true) {
        res.status(400).json({
          error: 'Confirm that the station has permission to use this photo before uploading.',
        });
        return;
      }
      if (typeof dataUrl !== 'string') {
        res.status(400).json({ error: 'Valid JPG, PNG, or WebP image data is required.' });
        return;
      }
      const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(
        dataUrl.trim()
      );
      if (!match) {
        res.status(400).json({ error: 'Only JPG, PNG, or WebP photos are allowed.' });
        return;
      }
      const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
      const MAX_BYTES = 3 * 1024 * 1024;
      if (buffer.length === 0 || buffer.length > MAX_BYTES) {
        res.status(400).json({ error: 'Mayor photo must be 3 MB or smaller.' });
        return;
      }
      const detected = detectImageExtensionByMagicBytes(buffer);
      if (!detected) {
        res.status(400).json({
          error: 'Uploaded file is not a valid JPG, PNG, or WebP image.',
        });
        return;
      }
      fs.mkdirSync(CITY_MEDIA_DIR, { recursive: true });
      const filename = `mayor-${crypto.randomUUID()}.${detected.ext}`;
      const baseDir = path.resolve(CITY_MEDIA_DIR);
      const targetPath = path.resolve(baseDir, filename);
      if (!targetPath.startsWith(baseDir + path.sep)) {
        res.status(400).json({ error: 'Invalid target path.' });
        return;
      }
      fs.writeFileSync(targetPath, buffer);
      const actor = req.currentUser!;
      const db = getDb();
      appendAudit(
        db,
        { id: actor.id, name: actor.fullName, role: actor.role },
        'CITY_MAYOR_PHOTO_UPLOADED',
        'City',
        filename,
        `Uploaded mayor portrait (${detected.ext.toUpperCase()}, ${Math.round(buffer.length / 1024)} KB). Alt: "${cleanAlt}".`
      );
      saveDb(db);
      res.status(201).json({
        url: `/api/public/city-media/${filename}`,
        altText: cleanAlt,
        sizeBytes: buffer.length,
        mime: detected.mime,
      });
    }
  );

  app.get('/api/admin/cities', requireRoles('station_admin', 'super_admin'), (_req: AuthedRequest, res) => {
    const db = getDb();
    const cities = [...(db.cities || [])].sort((a, b) => a.nameEn.localeCompare(b.nameEn));
    const routes = [...(db.cityRoutes || [])];
    const auditLogs = (db.auditLogs || [])
      .filter((l) => l.targetType === 'City' || l.targetType === 'CityRoute')
      .slice(0, 150);
    res.json({ cities, routes, auditLogs });
  });

  app.post('/api/admin/cities', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const actor = req.currentUser!;
    const validated = validateCityPayload(req.body);
    if (validated.error || !validated.data) {
      res.status(400).json({ error: validated.error || 'Invalid city details.' });
      return;
    }
    const baseSlug = toCitySlug(validated.data.slug || validated.data.nameEn);
    if (!baseSlug) {
      res.status(400).json({ error: 'A valid English city name is required.' });
      return;
    }
    if ((db.cities || []).some((c) => c.slug.toLowerCase() === baseSlug)) {
      res.status(409).json({ error: `A city with slug "${baseSlug}" already exists.` });
      return;
    }
    const nowIso = new Date().toISOString();
    const city = {
      id: `city-${crypto.randomUUID().slice(0, 8)}`,
      ...validated.data,
      slug: baseSlug,
      updatedAt: nowIso,
      updatedByName: actor.fullName,
    };
    if (!Array.isArray(db.cities)) db.cities = [];
    db.cities.push(city);
    appendAudit(
      db,
      { id: actor.id, name: actor.fullName, role: actor.role },
      city.status === 'Published' ? 'CITY_PUBLISHED' : 'CITY_CREATED',
      'City',
      city.nameEn,
      `Created city "${city.nameEn}" (${city.zone}, ${city.region}) with status ${city.status}.`
    );
    saveDb(db);
    const message =
      city.status === 'Published'
        ? 'City published'
        : city.status === 'Hidden'
        ? 'City hidden'
        : 'Saved';
    res.status(201).json({ city, message });
  });

  app.put('/api/admin/cities/:id', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const actor = req.currentUser!;
    const idx = (db.cities || []).findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'City not found.' });
      return;
    }
    const existing = db.cities[idx];
    const validated = validateCityPayload(req.body);
    if (validated.error || !validated.data) {
      res.status(400).json({ error: validated.error || 'Invalid city details.' });
      return;
    }
    const nextSlug = toCitySlug(validated.data.slug || validated.data.nameEn);
    if (
      (db.cities || []).some(
        (c) => c.id !== existing.id && c.slug.toLowerCase() === nextSlug
      )
    ) {
      res.status(409).json({ error: `Another city already uses slug "${nextSlug}".` });
      return;
    }
    const nowIso = new Date().toISOString();
    const updated = {
      ...existing,
      ...validated.data,
      id: existing.id,
      slug: nextSlug || existing.slug,
      mayorHistory: existing.mayorHistory || [],
      updatedAt: nowIso,
      updatedByName: actor.fullName,
    };
    db.cities[idx] = updated;

    // Keep destinationCityName in sync if renamed
    if (existing.nameEn !== updated.nameEn && Array.isArray(db.cityRoutes)) {
      for (const r of db.cityRoutes) {
        if (r.destinationCityId === updated.id) {
          r.destinationCityName = updated.nameEn;
        }
      }
    }

    const statusChanged = existing.status !== updated.status;
    let action = 'CITY_UPDATED';
    let message = 'Saved';
    let detail = `Updated details for ${updated.nameEn}.`;
    if (statusChanged && updated.status === 'Published') {
      action = 'CITY_PUBLISHED';
      message = 'City published';
      detail = `Published ${updated.nameEn} to the public Oromia Cities menu.`;
    } else if (statusChanged && updated.status === 'Hidden') {
      action = 'CITY_HIDDEN';
      message = 'City hidden';
      detail = `Hidden ${updated.nameEn} from public view.`;
    } else if (statusChanged) {
      detail = `Changed ${updated.nameEn} status from ${existing.status} to ${updated.status}.`;
    }

    if (hasMayorChanged(existing.mayor, updated.mayor)) {
      appendAudit(
        db,
        { id: actor.id, name: actor.fullName, role: actor.role },
        'CITY_MAYOR_UPDATED',
        'City',
        updated.nameEn,
        `Mayor updated: [Previous: ${formatMayorSummary(existing.mayor)}] -> [New: ${formatMayorSummary(updated.mayor)}]`
      );
    }

    appendAudit(
      db,
      { id: actor.id, name: actor.fullName, role: actor.role },
      action,
      'City',
      updated.nameEn,
      detail
    );
    saveDb(db);
    res.json({ city: updated, message });
  });

  app.post(
    '/api/admin/cities/:id/change-mayor',
    requireRoles('station_admin', 'super_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const actor = req.currentUser!;
      const idx = (db.cities || []).findIndex((c) => c.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'City not found.' });
        return;
      }
      const checked = validateMayorPayload(req.body);
      if (checked.error) {
        res.status(400).json({ error: checked.error });
        return;
      }
      if (
        !checked.mayor ||
        (!checked.mayor.fullNameEn &&
          !checked.mayor.fullNameOm &&
          !checked.mayor.fullNameAm)
      ) {
        res.status(400).json({ error: "Enter the new mayor's full name before saving." });
        return;
      }
      const city = db.cities[idx];
      const nowIso = new Date().toISOString();
      const previousMayor = city.mayor;
      const history = Array.isArray(city.mayorHistory) ? [...city.mayorHistory] : [];
      if (
        previousMayor &&
        (previousMayor.fullNameEn || previousMayor.fullNameOm || previousMayor.fullNameAm)
      ) {
        history.unshift({
          ...previousMayor,
          replacedAt: nowIso,
          replacedByName: actor.fullName,
        });
      }
      const updated = {
        ...city,
        mayor: checked.mayor,
        mayorHistory: history.slice(0, 50),
        updatedAt: nowIso,
        updatedByName: actor.fullName,
      };
      db.cities[idx] = updated;
      appendAudit(
        db,
        { id: actor.id, name: actor.fullName, role: actor.role },
        'CITY_MAYOR_CHANGED',
        'City',
        updated.nameEn,
        `Changed mayor: [Moved to history: ${formatMayorSummary(previousMayor)}] -> [New: ${formatMayorSummary(updated.mayor)}]`
      );
      saveDb(db);
      res.json({ city: updated, message: 'Mayor changed' });
    }
  );

  app.delete('/api/admin/cities/:id', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const actor = req.currentUser!;
    const idx = (db.cities || []).findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'City not found.' });
      return;
    }
    const city = db.cities[idx];
    const activeRoutes = (db.cityRoutes || []).filter(
      (r) => r.destinationCityId === city.id && r.status === 'Active'
    );
    if (activeRoutes.length > 0) {
      res.status(409).json({
        error: `Cannot delete ${city.nameEn} because it has ${activeRoutes.length} active route(s). Hide the city instead or pause/remove its active routes first.`,
      });
      return;
    }
    db.cities.splice(idx, 1);
    db.cityRoutes = (db.cityRoutes || []).filter((r) => r.destinationCityId !== city.id);
    appendAudit(
      db,
      { id: actor.id, name: actor.fullName, role: actor.role },
      'CITY_DELETED',
      'City',
      city.nameEn,
      `Deleted city "${city.nameEn}" (no active routes remained).`
    );
    saveDb(db);
    res.json({ ok: true, message: 'City deleted' });
  });

  app.post('/api/admin/cities/:id/routes', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const actor = req.currentUser!;
    const city = (db.cities || []).find((c) => c.id === req.params.id);
    if (!city) {
      res.status(404).json({ error: 'Destination city not found.' });
      return;
    }
    const validated = validateCityRoutePayload(req.body);
    if (validated.error || !validated.data) {
      res.status(400).json({ error: validated.error || 'Invalid route details.' });
      return;
    }
    const route = {
      id: `cr-${crypto.randomUUID().slice(0, 8)}`,
      destinationCityId: city.id,
      destinationCityName: city.nameEn,
      ...validated.data,
      updatedAt: new Date().toISOString(),
      updatedByName: actor.fullName,
    };
    if (!Array.isArray(db.cityRoutes)) db.cityRoutes = [];
    db.cityRoutes.push(route);
    appendAudit(
      db,
      { id: actor.id, name: actor.fullName, role: actor.role },
      'CITY_ROUTE_CREATED',
      'CityRoute',
      `${route.originCity} -> ${city.nameEn}`,
      `Added ${route.vehicleType} route (${route.distanceKm} km, ${route.officialFareEtb} ETB, ${route.travelTimeMin} min, ${route.status}).`
    );
    saveDb(db);
    res.status(201).json({ route, message: 'Saved' });
  });

  app.put('/api/admin/city-routes/:routeId', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const actor = req.currentUser!;
    const idx = (db.cityRoutes || []).findIndex((r) => r.id === req.params.routeId);
    if (idx === -1) {
      res.status(404).json({ error: 'City route not found.' });
      return;
    }
    const existing = db.cityRoutes[idx];
    const validated = validateCityRoutePayload(req.body);
    if (validated.error || !validated.data) {
      res.status(400).json({ error: validated.error || 'Invalid route details.' });
      return;
    }
    const updated = {
      ...existing,
      ...validated.data,
      id: existing.id,
      destinationCityId: existing.destinationCityId,
      destinationCityName: existing.destinationCityName,
      updatedAt: new Date().toISOString(),
      updatedByName: actor.fullName,
    };
    db.cityRoutes[idx] = updated;
    const fareChanged = existing.officialFareEtb !== updated.officialFareEtb;
    const detail = fareChanged
      ? `Updated fare ${existing.officialFareEtb} ETB -> ${updated.officialFareEtb} ETB (${updated.distanceKm} km, ${updated.travelTimeMin} min, ${updated.status}).`
      : `Updated route (${updated.vehicleType}, ${updated.distanceKm} km, ${updated.officialFareEtb} ETB, ${updated.travelTimeMin} min, ${updated.status}).`;
    appendAudit(
      db,
      { id: actor.id, name: actor.fullName, role: actor.role },
      fareChanged ? 'CITY_FARE_UPDATED' : 'CITY_ROUTE_UPDATED',
      'CityRoute',
      `${updated.originCity} -> ${updated.destinationCityName}`,
      cleanText(detail, 300)
    );
    saveDb(db);
    res.json({ route: updated, message: 'Saved' });
  });

  app.delete('/api/admin/city-routes/:routeId', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const actor = req.currentUser!;
    const idx = (db.cityRoutes || []).findIndex((r) => r.id === req.params.routeId);
    if (idx === -1) {
      res.status(404).json({ error: 'City route not found.' });
      return;
    }
    const removed = db.cityRoutes[idx];
    db.cityRoutes.splice(idx, 1);
    appendAudit(
      db,
      { id: actor.id, name: actor.fullName, role: actor.role },
      'CITY_ROUTE_DELETED',
      'CityRoute',
      `${removed.originCity} -> ${removed.destinationCityName}`,
      `Removed ${removed.vehicleType} route (${removed.officialFareEtb} ETB).`
    );
    saveDb(db);
    res.json({ ok: true, message: 'Saved' });
  });

  // Notifications
  app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = req.currentUser!;
    const items = db.notifications.filter(
      (n) => n.userId === user.id || n.targetRole === user.role || n.targetRole === 'all'
    );
    res.json({ notifications: items.slice(0, 30) });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = req.currentUser!;
    db.notifications.forEach((n) => {
      if (n.userId === user.id || n.targetRole === user.role || n.targetRole === 'all') {
        n.read = true;
      }
    });
    saveDb(db);
    res.json({ ok: true });
  });

  // -------------------- INTERCITY PARCEL DELIVERY & LOGISTICS --------------------
  app.get('/api/parcels/pricing', (_req, res) => {
    const db = getDb();
    res.json({
      pricingRules: db.parcelPricingRules.filter((r) => r.active),
      companies: db.companies
        .filter((c) => c.verificationStatus === 'Verified')
        .map((c) => ({
          id: c.id,
          name: c.name,
          code: c.code,
          assignedRouteIds: c.assignedRouteIds,
        })),
    });
  });

  app.post('/api/parcels/estimate', (req, res) => {
    const { destinationCity, size, weightKg, serviceType } = req.body || {};
    if (
      typeof destinationCity !== 'string' ||
      !destinationCity.trim() ||
      !PARCEL_SIZES.includes(size) ||
      (serviceType !== 'Standard' && serviceType !== 'Express')
    ) {
      res.status(400).json({ error: 'Valid destination city, size, weight, and service type are required.' });
      return;
    }
    const db = getDb();
    res.json(computeParcelPrice(db, destinationCity, size, Number(weightKg) || 1, serviceType));
  });

  app.get('/api/parcels/track/:code', rateLimit(60, 60_000), (req, res) => {
    const db = getDb();
    const targetCode = extractParcelCode(req.params.code);
    const parcel = db.parcels.find((p) => p.trackingNumber.toUpperCase() === targetCode);
    if (!parcel) {
      res.status(404).json({ error: 'No parcel found matching this tracking number or QR code.' });
      return;
    }
    const publicView: PublicParcelTrackingView = {
      trackingNumber: parcel.trackingNumber,
      qrPayload: parcel.qrPayload,
      status: parcel.status,
      originCity: parcel.originCity,
      destinationCity: parcel.destinationCity,
      destinationStation: parcel.destinationStation,
      category: parcel.category,
      size: parcel.size,
      weightKg: parcel.weightKg,
      serviceType: parcel.serviceType,
      fragile: parcel.fragile,
      companyName: parcel.companyName,
      vehicleRegNumber: parcel.vehicleRegNumber,
      paymentStatus: parcel.paymentStatus,
      estimatedPriceEtb: parcel.estimatedPriceEtb,
      incidentFlag: parcel.incidentFlag,
      deliveryConfirmation: parcel.deliveryConfirmation
        ? {
            receivedByName: parcel.deliveryConfirmation.receivedByName,
            deliveredAt: parcel.deliveryConfirmation.deliveredAt,
            otpVerified: parcel.deliveryConfirmation.otpVerified,
          }
        : undefined,
      scanHistory: parcel.scanHistory,
      createdAt: parcel.createdAt,
      updatedAt: parcel.updatedAt,
    };
    res.json({ parcel: publicView });
  });

  app.get('/api/parcels/mine', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = req.currentUser!;
    const userPhone = normalizePhoneDigits(user.phone);
    const sent = db.parcels.filter((p) => p.senderUserId === user.id).map(sanitizeParcel);
    const incoming = db.parcels
      .filter(
        (p) =>
          p.senderUserId !== user.id &&
          (p.recipientUserId === user.id || (Boolean(userPhone) && normalizePhoneDigits(p.recipientPhone) === userPhone))
      )
      .map(sanitizeParcel);
    const myParcelIds = new Set([...sent, ...incoming].map((p) => p.id));
    const payments = db.parcelPayments.filter((pay) => myParcelIds.has(pay.parcelId));
    const complaints = db.parcelComplaints.filter(
      (c) => c.submittedByUserId === user.id || myParcelIds.has(c.parcelId)
    );
    res.json({ sent, incoming, payments, complaints });
  });

  app.post('/api/parcels', requireAuth, rateLimit(20, 60_000), (req: AuthedRequest, res) => {
    const db = getDb();
    const user = req.currentUser!;
    const {
      senderName,
      senderPhone,
      senderCompanyName,
      recipientName,
      recipientPhone,
      destinationCity,
      packageDescription,
      category,
      size,
      weightKg,
      serviceType,
      declaredValueEtb,
      fragile,
      companyId,
    } = req.body || {};

    if (
      typeof senderName !== 'string' ||
      senderName.trim().length < 2 ||
      typeof senderPhone !== 'string' ||
      senderPhone.trim().length < 6 ||
      typeof recipientName !== 'string' ||
      recipientName.trim().length < 2 ||
      typeof recipientPhone !== 'string' ||
      recipientPhone.trim().length < 6 ||
      typeof destinationCity !== 'string' ||
      !destinationCity.trim() ||
      typeof packageDescription !== 'string' ||
      packageDescription.trim().length < 3 ||
      !PARCEL_CATEGORIES.includes(category) ||
      !PARCEL_SIZES.includes(size) ||
      (serviceType !== 'Standard' && serviceType !== 'Express')
    ) {
      res.status(400).json({
        error: 'Complete sender, recipient, destination city, package description, category, size, weight, and service type.',
      });
      return;
    }

    const numericWeight = Number(weightKg);
    if (!Number.isFinite(numericWeight) || numericWeight <= 0 || numericWeight > 500) {
      res.status(400).json({ error: 'Package weight must be between 0.1 kg and 500 kg.' });
      return;
    }

    const quote = computeParcelPrice(db, destinationCity, size, numericWeight, serviceType);
    const chosenCompany = companyId
      ? db.companies.find((c) => c.id === companyId && c.verificationStatus === 'Verified')
      : undefined;

    const seq = db.parcelCounter || db.parcels.length + 1;
    db.parcelCounter = seq + 1;
    const year = new Date().getUTCFullYear();
    const trackingNumber = `ADM-PKG-${year}-${String(seq).padStart(6, '0')}`;
    const id = `pcl-${crypto.randomUUID().slice(0, 8)}`;
    const qrPayload = `ADAMA-PARCEL|${trackingNumber}|${quote.destinationCity}|${id}`;
    const nowIso = new Date().toISOString();

    const recPhoneNorm = normalizePhoneDigits(recipientPhone);
    const matchedRecipient = db.users.find(
      (u) => normalizePhoneDigits(u.phone) && normalizePhoneDigits(u.phone) === recPhoneNorm
    );

    const parcel: StoredParcelShipment = {
      id,
      trackingNumber,
      qrPayload,
      senderUserId: user.id,
      senderName: senderName.trim(),
      senderPhone: senderPhone.trim(),
      senderCompanyName: typeof senderCompanyName === 'string' && senderCompanyName.trim() ? senderCompanyName.trim() : undefined,
      recipientUserId: matchedRecipient?.id,
      recipientName: recipientName.trim(),
      recipientPhone: recipientPhone.trim(),
      originCity: 'Adama',
      destinationCity: quote.destinationCity,
      destinationStation: quote.stationName,
      packageDescription: packageDescription.trim(),
      category: category as ParcelCategory,
      size: size as ParcelSize,
      weightKg: Math.round(numericWeight * 10) / 10,
      serviceType,
      declaredValueEtb: Number.isFinite(Number(declaredValueEtb)) && Number(declaredValueEtb) > 0 ? Math.round(Number(declaredValueEtb)) : undefined,
      fragile: Boolean(fragile),
      estimatedPriceEtb: quote.totalEtb,
      finalPriceEtb: quote.totalEtb,
      paymentStatus: 'Unpaid',
      companyId: chosenCompany?.id,
      companyName: chosenCompany?.name,
      status: 'Request Submitted',
      scanHistory: [
        {
          id: `pscan-${crypto.randomUUID().slice(0, 8)}`,
          eventType: 'Request Submitted',
          statusAfter: 'Request Submitted',
          location: 'Adama Smart Station — Sender Portal',
          notes: `${serviceType} parcel (${Math.round(numericWeight * 10) / 10} kg, ${size}) submitted for ${quote.destinationCity}.`,
          scannedByUserId: user.id,
          scannedByName: user.fullName,
          scannedByRole: user.role,
          timestamp: nowIso,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.parcels.unshift(parcel);
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      targetRole: 'station_admin',
      title: `New Parcel Request: ${trackingNumber}`,
      message: `${parcel.senderName} requested ${serviceType} delivery (${parcel.weightKg} kg) to ${parcel.destinationCity}.`,
      category: 'Parcel',
      parcelId: parcel.id,
      trackingNumber,
      read: false,
      createdAt: nowIso,
    });
    if (chosenCompany) {
      db.notifications.unshift({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        targetRole: 'company_admin',
        title: `Parcel Request for ${chosenCompany.name}: ${trackingNumber}`,
        message: `Destination: ${parcel.destinationCity} · Weight: ${parcel.weightKg} kg · Est. ${parcel.estimatedPriceEtb} ETB.`,
        category: 'Parcel',
        parcelId: parcel.id,
        trackingNumber,
        read: false,
        createdAt: nowIso,
      });
    }
    appendAudit(
      db,
      { id: user.id, name: user.fullName, role: user.role },
      'PARCEL_REQUEST_CREATED',
      'ParcelShipment',
      trackingNumber,
      `Created ${serviceType} parcel to ${parcel.destinationCity} (${parcel.estimatedPriceEtb} ETB).`
    );
    saveDb(db);
    res.status(201).json({ parcel: sanitizeParcel(parcel) });
  });

  app.post('/api/parcels/:id/pay', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = req.currentUser!;
    const parcel = db.parcels.find((p) => p.id === req.params.id || p.trackingNumber === req.params.id);
    if (!parcel) {
      res.status(404).json({ error: 'Parcel not found.' });
      return;
    }
    const isStaff = ['station_employee', 'station_admin', 'super_admin'].includes(user.role);
    if (parcel.senderUserId !== user.id && !isStaff) {
      res.status(403).json({ error: 'Only the sender or authorized station staff can record payment.' });
      return;
    }
    if (parcel.status === 'Cancelled') {
      res.status(400).json({ error: 'Cannot pay for a cancelled parcel.' });
      return;
    }
    if (parcel.paymentStatus === 'Paid') {
      res.status(409).json({ error: 'This parcel is already marked Paid.' });
      return;
    }
    const { method, transactionRef } = req.body || {};
    if (!PARCEL_PAYMENT_METHODS.includes(method)) {
      res.status(400).json({ error: 'Select a valid payment method (Cash at Station, Telebirr, CBE Birr, Chapa Digital, or Bank Transfer).' });
      return;
    }
    if (method !== 'Cash at Station' && typeof transactionRef === 'string' && transactionRef.trim().length > 0 && transactionRef.trim().length < 4) {
      res.status(400).json({ error: 'Provide a valid digital transaction reference (min 4 characters).' });
      return;
    }

    const nowIso = new Date().toISOString();
    const year = new Date().getUTCFullYear();
    const rcpSeq = db.parcelPayments.length + 1;
    const receiptNumber = `ADM-RCP-${year}-${String(rcpSeq).padStart(6, '0')}`;
    const payment: ParcelPaymentRecord = {
      id: `ppay-${crypto.randomUUID().slice(0, 8)}`,
      receiptNumber,
      parcelId: parcel.id,
      trackingNumber: parcel.trackingNumber,
      amountEtb: parcel.finalPriceEtb,
      method: method as ParcelPaymentMethod,
      status: 'Paid',
      transactionRef:
        typeof transactionRef === 'string' && transactionRef.trim()
          ? transactionRef.trim()
          : method === 'Cash at Station'
          ? `CASH-${receiptNumber.slice(-6)}`
          : `DIG-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      paidByName: parcel.senderName,
      recordedByUserId: user.id,
      recordedByName: user.fullName,
      paidAt: nowIso,
    };

    db.parcelPayments.unshift(payment);
    parcel.paymentStatus = 'Paid';
    parcel.paymentMethod = payment.method;
    parcel.receiptNumber = receiptNumber;
    parcel.updatedAt = nowIso;

    notifyParcelStakeholders(
      db,
      parcel,
      `Payment Receipt ${receiptNumber}`,
      `Payment of ${payment.amountEtb} ETB via ${payment.method} confirmed for parcel ${parcel.trackingNumber}.`
    );
    appendAudit(
      db,
      { id: user.id, name: user.fullName, role: user.role },
      'PARCEL_PAYMENT_RECORDED',
      'ParcelPaymentRecord',
      receiptNumber,
      `Paid ${payment.amountEtb} ETB via ${payment.method} for ${parcel.trackingNumber}.`
    );
    saveDb(db);
    res.status(201).json({ parcel: sanitizeParcel(parcel), payment });
  });

  app.post('/api/parcels/:id/complaints', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = req.currentUser!;
    const parcel = db.parcels.find((p) => p.id === req.params.id || p.trackingNumber === req.params.id);
    if (!parcel) {
      res.status(404).json({ error: 'Parcel not found.' });
      return;
    }
    if (!isActorAuthorizedForParcel(user, parcel)) {
      res.status(403).json({ error: 'You are not authorized to submit a complaint for this parcel.' });
      return;
    }
    const { issueType, description } = req.body || {};
    const validIssues: ParcelComplaintIssueType[] = [
      'Delayed',
      'Damaged',
      'Missing / Lost',
      'Overcharged',
      'Wrong Delivery',
      'Other',
    ];
    if (!validIssues.includes(issueType) || typeof description !== 'string' || description.trim().length < 6) {
      res.status(400).json({ error: 'Select an issue type and provide a description (min 6 characters).' });
      return;
    }

    const nowIso = new Date().toISOString();
    const complaint: ParcelComplaint = {
      id: `pcmp-${crypto.randomUUID().slice(0, 8)}`,
      complaintCode: `ADM-CMP-${String(db.parcelComplaints.length + 101)}`,
      parcelId: parcel.id,
      trackingNumber: parcel.trackingNumber,
      submittedByUserId: user.id,
      submittedByName: user.fullName,
      submittedByRole: user.role,
      issueType,
      description: description.trim(),
      status: 'Open',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.parcelComplaints.unshift(complaint);
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      targetRole: 'station_admin',
      title: `Parcel Complaint ${complaint.complaintCode}`,
      message: `${issueType} reported on ${parcel.trackingNumber} by ${user.fullName}.`,
      category: 'Parcel',
      parcelId: parcel.id,
      trackingNumber: parcel.trackingNumber,
      read: false,
      createdAt: nowIso,
    });
    appendAudit(
      db,
      { id: user.id, name: user.fullName, role: user.role },
      'PARCEL_COMPLAINT_SUBMITTED',
      'ParcelComplaint',
      complaint.complaintCode,
      `Submitted ${issueType} complaint for ${parcel.trackingNumber}.`
    );
    saveDb(db);
    res.status(201).json({ complaint });
  });

  app.get(
    '/api/parcels/operations',
    requireRoles('company_admin', 'driver', 'station_employee', 'station_admin', 'super_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const user = req.currentUser!;

      let scopedParcels = db.parcels;
      if (user.role === 'company_admin') {
        scopedParcels = db.parcels.filter((p) => !p.companyId || p.companyId === user.companyId);
      } else if (user.role === 'driver') {
        scopedParcels = db.parcels.filter(
          (p) =>
            p.driverId === user.driverId ||
            (p.companyId === user.companyId &&
              ['Approved', 'Driver Assigned', 'Package Received', 'Ready for Transport', 'In Transit', 'Delayed'].includes(
                p.status
              ))
        );
      } else if (user.role === 'station_employee') {
        scopedParcels = db.parcels.filter((p) => isEmployeeAuthorizedForParcel(user, p));
      }

      const scopedIds = new Set(scopedParcels.map((p) => p.id));
      const sanitizedParcels = scopedParcels.map(sanitizeParcel);
      const scopedPayments = db.parcelPayments.filter((pay) => scopedIds.has(pay.parcelId));
      const scopedComplaints = db.parcelComplaints.filter((c) => scopedIds.has(c.parcelId));

      const verifiedVehicles = db.vehicles
        .filter((v) => v.verificationStatus === 'Verified' && (user.role !== 'company_admin' || v.companyId === user.companyId))
        .map((v) => ({
          id: v.id,
          registrationNumber: v.registrationNumber,
          vehicleType: v.vehicleType,
          companyId: v.companyId,
          verificationStatus: v.verificationStatus,
          stationPresenceStatus: v.stationPresenceStatus,
        }));

      const verifiedDrivers = db.drivers
        .filter((d) => d.verificationStatus === 'Verified' && (user.role !== 'company_admin' || d.companyId === user.companyId))
        .map((d) => ({
          id: d.id,
          fullName: d.fullName,
          phone: d.phone,
          companyId: d.companyId,
          assignedVehicleId: d.assignedVehicleId,
          verificationStatus: d.verificationStatus,
        }));

      const activeSchedules = db.schedules
        .filter(
          (s) =>
            s.published &&
            s.status !== 'Arrived' &&
            s.status !== 'Cancelled' &&
            (user.role !== 'company_admin' || s.companyId === user.companyId)
        )
        .map((s) => {
          const route = db.routes.find((r) => r.id === s.routeId);
          const vehicle = db.vehicles.find((v) => v.id === s.vehicleId);
          const driver = db.drivers.find((d) => d.id === s.driverId);
          return {
            ...s,
            route,
            vehicleRegNumber: vehicle?.registrationNumber,
            driverName: driver?.fullName,
          };
        });

      const stats = {
        totalRequests: sanitizedParcels.length,
        awaitingApproval: sanitizedParcels.filter((p) =>
          ['Request Submitted', 'Pending Approval'].includes(p.status)
        ).length,
        inTransit: sanitizedParcels.filter((p) =>
          ['Driver Assigned', 'Package Received', 'Ready for Transport', 'In Transit'].includes(p.status)
        ).length,
        awaitingCollection: sanitizedParcels.filter((p) =>
          ['Arrived at Destination', 'Ready for Collection'].includes(p.status)
        ).length,
        delivered: sanitizedParcels.filter((p) => p.status === 'Delivered').length,
        delayedOrMissing: sanitizedParcels.filter((p) =>
          ['Delayed', 'Reported Missing'].includes(p.status)
        ).length,
        paidRevenueEtb: sanitizedParcels
          .filter((p) => p.paymentStatus === 'Paid')
          .reduce((sum, p) => sum + p.finalPriceEtb, 0),
        unpaidAmountEtb: sanitizedParcels
          .filter((p) => p.paymentStatus !== 'Paid' && p.status !== 'Cancelled')
          .reduce((sum, p) => sum + p.finalPriceEtb, 0),
        openComplaints: scopedComplaints.filter((c) => c.status !== 'Resolved').length,
      };

      const payload: ParcelOperationsBundle = {
        parcels: sanitizedParcels,
        pricingRules: db.parcelPricingRules,
        payments: scopedPayments,
        complaints: scopedComplaints,
        companies: db.companies
          .filter((c) => c.verificationStatus === 'Verified')
          .map((c) => ({
            id: c.id,
            name: c.name,
            code: c.code,
            verificationStatus: c.verificationStatus,
          })),
        vehicles: verifiedVehicles,
        drivers: verifiedDrivers,
        schedules: activeSchedules,
        stats,
      };
      res.json(payload);
    }
  );

  app.post(
    '/api/parcels/:id/accept-reject',
    requireRoles('company_admin', 'driver', 'station_admin', 'super_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const user = req.currentUser!;
      const parcel = db.parcels.find((p) => p.id === req.params.id);
      if (!parcel) {
        res.status(404).json({ error: 'Parcel not found.' });
        return;
      }
      if (user.role === 'company_admin' && parcel.companyId && parcel.companyId !== user.companyId) {
        res.status(403).json({ error: 'This parcel belongs to another transport company.' });
        return;
      }
      if (
        user.role === 'driver' &&
        parcel.driverId !== user.driverId &&
        parcel.companyId !== user.companyId
      ) {
        res.status(403).json({ error: 'You can only respond to deliveries assigned to your company or driver profile.' });
        return;
      }

      const { action, reason, companyId, vehicleId, driverId } = req.body || {};
      const nowIso = new Date().toISOString();

      if (action === 'accept') {
        const resolvedCompanyId =
          user.role === 'company_admin' || user.role === 'driver'
            ? user.companyId
            : companyId || parcel.companyId;
        const company = resolvedCompanyId ? db.companies.find((c) => c.id === resolvedCompanyId) : undefined;
        if (company) {
          parcel.companyId = company.id;
          parcel.companyName = company.name;
        }

        const chosenDriver =
          user.role === 'driver' && user.driverId
            ? db.drivers.find((d) => d.id === user.driverId)
            : driverId
            ? db.drivers.find((d) => d.id === driverId)
            : undefined;
        const chosenVehicle =
          vehicleId
            ? db.vehicles.find((v) => v.id === vehicleId && v.verificationStatus === 'Verified')
            : chosenDriver?.assignedVehicleId
            ? db.vehicles.find((v) => v.id === chosenDriver.assignedVehicleId && v.verificationStatus === 'Verified')
            : undefined;

        if (chosenDriver) {
          parcel.driverId = chosenDriver.id;
          parcel.driverName = chosenDriver.fullName;
        }
        if (chosenVehicle) {
          parcel.vehicleId = chosenVehicle.id;
          parcel.vehicleRegNumber = chosenVehicle.registrationNumber;
        }

        parcel.status = parcel.driverId ? 'Driver Assigned' : 'Approved';
        parcel.rejectionReason = undefined;
        parcel.updatedAt = nowIso;
        parcel.scanHistory.unshift({
          id: `pscan-${crypto.randomUUID().slice(0, 8)}`,
          eventType: parcel.driverId ? 'Driver Assigned' : 'Request Approved',
          statusAfter: parcel.status,
          location: 'Adama Smart Station — Operations Desk',
          notes: parcel.driverId
            ? `Accepted and assigned to driver ${parcel.driverName} (${parcel.vehicleRegNumber || 'Vehicle TBD'}).`
            : `Approved by ${user.fullName}${parcel.companyName ? ` (${parcel.companyName})` : ''}.`,
          vehicleRegNumber: parcel.vehicleRegNumber,
          scannedByUserId: user.id,
          scannedByName: user.fullName,
          scannedByRole: user.role,
          timestamp: nowIso,
        });

        notifyParcelStakeholders(
          db,
          parcel,
          `Parcel ${parcel.status}: ${parcel.trackingNumber}`,
          `Your parcel to ${parcel.destinationCity} has been approved${parcel.companyName ? ` by ${parcel.companyName}` : ''}. Drop off at Adama Station parcel counter.`
        );
        appendAudit(
          db,
          { id: user.id, name: user.fullName, role: user.role },
          'PARCEL_ACCEPTED',
          'ParcelShipment',
          parcel.trackingNumber,
          `Updated status to ${parcel.status}.`
        );
        saveDb(db);
        res.json({ parcel: sanitizeParcel(parcel) });
        return;
      }

      if (action === 'reject') {
        const cleanReason = typeof reason === 'string' && reason.trim().length >= 3 ? reason.trim() : 'Capacity or schedule unavailable';
        if (user.role === 'driver' && parcel.driverId === user.driverId) {
          // Driver rejects assignment -> return to Approved so company can assign another driver
          parcel.driverId = undefined;
          parcel.driverName = undefined;
          parcel.vehicleId = undefined;
          parcel.vehicleRegNumber = undefined;
          parcel.status = 'Approved';
          parcel.updatedAt = nowIso;
          parcel.scanHistory.unshift({
            id: `pscan-${crypto.randomUUID().slice(0, 8)}`,
            eventType: 'Status Update',
            statusAfter: 'Approved',
            location: 'Adama Smart Station',
            notes: `Driver declined assignment: ${cleanReason}. Re-queued for driver assignment.`,
            scannedByUserId: user.id,
            scannedByName: user.fullName,
            scannedByRole: user.role,
            timestamp: nowIso,
          });
        } else {
          parcel.status = 'Cancelled';
          parcel.rejectionReason = cleanReason;
          parcel.updatedAt = nowIso;
          parcel.scanHistory.unshift({
            id: `pscan-${crypto.randomUUID().slice(0, 8)}`,
            eventType: 'Status Update',
            statusAfter: 'Cancelled',
            location: 'Adama Smart Station',
            notes: `Delivery request rejected: ${cleanReason}`,
            scannedByUserId: user.id,
            scannedByName: user.fullName,
            scannedByRole: user.role,
            timestamp: nowIso,
          });
          notifyParcelStakeholders(
            db,
            parcel,
            `Parcel Request Declined: ${parcel.trackingNumber}`,
            `Parcel request to ${parcel.destinationCity} was declined (${cleanReason}).`
          );
        }
        appendAudit(
          db,
          { id: user.id, name: user.fullName, role: user.role },
          'PARCEL_REJECTED',
          'ParcelShipment',
          parcel.trackingNumber,
          cleanReason
        );
        saveDb(db);
        res.json({ parcel: sanitizeParcel(parcel) });
        return;
      }

      res.status(400).json({ error: 'Action must be "accept" or "reject".' });
    }
  );

  app.post(
    '/api/parcels/:id/assign',
    requireRoles('company_admin', 'station_admin', 'super_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const user = req.currentUser!;
      const parcel = db.parcels.find((p) => p.id === req.params.id);
      if (!parcel) {
        res.status(404).json({ error: 'Parcel not found.' });
        return;
      }
      if (user.role === 'company_admin' && parcel.companyId && parcel.companyId !== user.companyId) {
        res.status(403).json({ error: 'Forbidden for parcels belonging to another company.' });
        return;
      }
      const { companyId, vehicleId, driverId, scheduleId } = req.body || {};
      const resolvedCompanyId = user.role === 'company_admin' ? user.companyId : companyId || parcel.companyId;
      const company = db.companies.find((c) => c.id === resolvedCompanyId && c.verificationStatus === 'Verified');
      const vehicle = db.vehicles.find((v) => v.id === vehicleId && v.verificationStatus === 'Verified');
      const driver = db.drivers.find((d) => d.id === driverId && d.verificationStatus === 'Verified');
      if (!company || !vehicle || !driver) {
        res.status(400).json({ error: 'Select a verified transport company, verified vehicle, and verified driver.' });
        return;
      }

      const nowIso = new Date().toISOString();
      parcel.companyId = company.id;
      parcel.companyName = company.name;
      parcel.vehicleId = vehicle.id;
      parcel.vehicleRegNumber = vehicle.registrationNumber;
      parcel.driverId = driver.id;
      parcel.driverName = driver.fullName;
      parcel.scheduleId = typeof scheduleId === 'string' && scheduleId ? scheduleId : undefined;
      if (['Request Submitted', 'Pending Approval', 'Approved'].includes(parcel.status)) {
        parcel.status = 'Driver Assigned';
      }
      parcel.updatedAt = nowIso;
      parcel.scanHistory.unshift({
        id: `pscan-${crypto.randomUUID().slice(0, 8)}`,
        eventType: 'Driver Assigned',
        statusAfter: parcel.status,
        location: 'Adama Smart Station — Dispatch Desk',
        notes: `Assigned to ${company.name} · Vehicle ${vehicle.registrationNumber} · Driver ${driver.fullName}.`,
        vehicleRegNumber: vehicle.registrationNumber,
        scannedByUserId: user.id,
        scannedByName: user.fullName,
        scannedByRole: user.role,
        timestamp: nowIso,
      });

      if (driver.userId) {
        db.notifications.unshift({
          id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
          userId: driver.userId,
          title: `New Parcel Assignment: ${parcel.trackingNumber}`,
          message: `Load ${parcel.weightKg} kg parcel (${parcel.category}) bound for ${parcel.destinationCity} on ${vehicle.registrationNumber}.`,
          category: 'Parcel',
          parcelId: parcel.id,
          trackingNumber: parcel.trackingNumber,
          read: false,
          createdAt: nowIso,
        });
      }
      notifyParcelStakeholders(
        db,
        parcel,
        `Carrier Assigned: ${parcel.trackingNumber}`,
        `Assigned to ${company.name} (${vehicle.registrationNumber}) for delivery to ${parcel.destinationCity}.`
      );
      appendAudit(
        db,
        { id: user.id, name: user.fullName, role: user.role },
        'PARCEL_ASSIGNED',
        'ParcelShipment',
        parcel.trackingNumber,
        `Assigned to ${company.name} / ${vehicle.registrationNumber} / ${driver.fullName}.`
      );
      saveDb(db);
      res.json({ parcel: sanitizeParcel(parcel) });
    }
  );

  app.post(
    '/api/parcels/scan',
    requireRoles('driver', 'company_admin', 'station_employee', 'station_admin', 'super_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const user = req.currentUser!;
      const { code, eventAction, location, notes, vehicleId } = req.body || {};
      const targetCode = extractParcelCode(code);
      if (!targetCode) {
        res.status(400).json({ error: 'Parcel tracking code or QR payload is required.' });
        return;
      }
      const parcel = db.parcels.find((p) => p.trackingNumber.toUpperCase() === targetCode);
      if (!parcel) {
        res.status(404).json({ error: `Parcel ${targetCode} not found.` });
        return;
      }
      if (!isActorAuthorizedForParcel(user, parcel)) {
        res.status(403).json({ error: 'You are not authorized to scan or update this parcel.' });
        return;
      }
      if (parcel.status === 'Cancelled' || parcel.status === 'Delivered') {
        res.status(400).json({ error: `Cannot scan parcel in status "${parcel.status}".` });
        return;
      }

      const map: Record<
        string,
        { eventType: ParcelScanEventType; statusAfter: ParcelDeliveryStatus; defaultLoc: string; notifTitle: string; notifMsg: string }
      > = {
        received_adama: {
          eventType: 'Package Received at Adama Station',
          statusAfter: 'Package Received',
          defaultLoc: 'Adama Smart Station — Parcel Intake Bay',
          notifTitle: `Package Received at Adama: ${parcel.trackingNumber}`,
          notifMsg: `Your package has been scanned and received at Adama Smart Station for ${parcel.destinationCity}.`,
        },
        ready_transport: {
          eventType: 'Status Update',
          statusAfter: 'Ready for Transport',
          defaultLoc: 'Adama Smart Station — Loading Bay',
          notifTitle: `Ready for Transport: ${parcel.trackingNumber}`,
          notifMsg: `Parcel is sorted and ready for vehicle loading to ${parcel.destinationCity}.`,
        },
        loaded_vehicle: {
          eventType: 'Loaded into Vehicle',
          statusAfter: 'In Transit',
          defaultLoc: 'Adama Smart Station — Departure Gate',
          notifTitle: `Package Dispatched: ${parcel.trackingNumber}`,
          notifMsg: `Parcel has been loaded into vehicle ${parcel.vehicleRegNumber || 'verified carrier'} and is now In Transit to ${parcel.destinationCity}.`,
        },
        transferred: {
          eventType: 'Transferred Between Stations',
          statusAfter: 'In Transit',
          defaultLoc: 'Intercity Transfer Hub',
          notifTitle: `Transit Transfer Update: ${parcel.trackingNumber}`,
          notifMsg: `Parcel scanned during station transfer toward ${parcel.destinationCity}.`,
        },
        arrived_destination: {
          eventType: 'Arrived at Destination Station',
          statusAfter: 'Arrived at Destination',
          defaultLoc: parcel.destinationStation,
          notifTitle: `Package Arrived at ${parcel.destinationCity}: ${parcel.trackingNumber}`,
          notifMsg: `Your package has arrived at ${parcel.destinationStation}. Processing for recipient collection.`,
        },
        ready_collection: {
          eventType: 'Ready for Collection',
          statusAfter: 'Ready for Collection',
          defaultLoc: `${parcel.destinationStation} — Collection Counter`,
          notifTitle: `Ready for Collection: ${parcel.trackingNumber}`,
          notifMsg: `Your package is ready for pickup at ${parcel.destinationStation}. Recipient must present ID and verification OTP.`,
        },
      };

      const spec = map[String(eventAction || '')];
      if (!spec) {
        res.status(400).json({ error: 'Invalid QR scan event action.' });
        return;
      }

      if (vehicleId && typeof vehicleId === 'string') {
        const veh = db.vehicles.find((v) => v.id === vehicleId && v.verificationStatus === 'Verified');
        if (veh) {
          parcel.vehicleId = veh.id;
          parcel.vehicleRegNumber = veh.registrationNumber;
        }
      }

      const nowIso = new Date().toISOString();
      parcel.status = spec.statusAfter;
      parcel.updatedAt = nowIso;
      const resolvedLocation =
        typeof location === 'string' && location.trim() ? location.trim() : spec.defaultLoc;
      parcel.scanHistory.unshift({
        id: `pscan-${crypto.randomUUID().slice(0, 8)}`,
        eventType: spec.eventType,
        statusAfter: spec.statusAfter,
        location: resolvedLocation,
        notes: typeof notes === 'string' && notes.trim() ? notes.trim() : undefined,
        vehicleRegNumber: parcel.vehicleRegNumber,
        scannedByUserId: user.id,
        scannedByName: user.fullName,
        scannedByRole: user.role,
        timestamp: nowIso,
      });

      notifyParcelStakeholders(db, parcel, spec.notifTitle, spec.notifMsg);
      appendAudit(
        db,
        { id: user.id, name: user.fullName, role: user.role },
        'PARCEL_QR_SCANNED',
        'ParcelShipment',
        parcel.trackingNumber,
        `${spec.eventType} at ${resolvedLocation} -> ${spec.statusAfter}.`
      );
      saveDb(db);
      res.json({ parcel: sanitizeParcel(parcel), message: `${spec.eventType} recorded (${parcel.trackingNumber}).` });
    }
  );

  app.post(
    '/api/parcels/:id/incident',
    requireRoles('driver', 'company_admin', 'station_employee', 'station_admin', 'super_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const user = req.currentUser!;
      const parcel = db.parcels.find((p) => p.id === req.params.id);
      if (!parcel) {
        res.status(404).json({ error: 'Parcel not found.' });
        return;
      }
      if (!isActorAuthorizedForParcel(user, parcel)) {
        res.status(403).json({ error: 'You are not authorized to report an incident on this parcel.' });
        return;
      }
      const { incidentType, note, location } = req.body || {};
      if (!['Lost', 'Damaged', 'Delayed'].includes(incidentType) || typeof note !== 'string' || note.trim().length < 4) {
        res.status(400).json({ error: 'Select Lost, Damaged, or Delayed and provide an explanation (min 4 characters).' });
        return;
      }

      const nowIso = new Date().toISOString();
      parcel.incidentFlag = {
        type: incidentType,
        note: note.trim(),
        reportedByName: user.fullName,
        reportedAt: nowIso,
      };
      parcel.status = incidentType === 'Lost' ? 'Reported Missing' : 'Delayed';
      parcel.updatedAt = nowIso;
      parcel.scanHistory.unshift({
        id: `pscan-${crypto.randomUUID().slice(0, 8)}`,
        eventType: 'Incident Reported',
        statusAfter: parcel.status,
        location: typeof location === 'string' && location.trim() ? location.trim() : 'Transit / Station Checkpoint',
        notes: `${incidentType}: ${note.trim()}`,
        vehicleRegNumber: parcel.vehicleRegNumber,
        scannedByUserId: user.id,
        scannedByName: user.fullName,
        scannedByRole: user.role,
        timestamp: nowIso,
      });

      notifyParcelStakeholders(
        db,
        parcel,
        `Parcel Alert (${parcel.status}): ${parcel.trackingNumber}`,
        `${incidentType} reported by ${user.fullName}: ${note.trim()}`
      );
      db.notifications.unshift({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        targetRole: 'station_admin',
        title: `Parcel ${parcel.status}: ${parcel.trackingNumber}`,
        message: `${incidentType} reported by ${user.fullName}: ${note.trim()}`,
        category: 'Parcel',
        parcelId: parcel.id,
        trackingNumber: parcel.trackingNumber,
        read: false,
        createdAt: nowIso,
      });
      appendAudit(
        db,
        { id: user.id, name: user.fullName, role: user.role },
        'PARCEL_INCIDENT_REPORTED',
        'ParcelShipment',
        parcel.trackingNumber,
        `${incidentType}: ${note.trim()}`
      );
      saveDb(db);
      res.json({ parcel: sanitizeParcel(parcel) });
    }
  );

  app.post(
    '/api/parcels/:id/recipient-otp',
    requireRoles('station_employee', 'station_admin', 'super_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const user = req.currentUser!;
      const parcel = db.parcels.find((p) => p.id === req.params.id);
      if (!parcel) {
        res.status(404).json({ error: 'Parcel not found.' });
        return;
      }
      if (!isEmployeeAuthorizedForParcel(user, parcel)) {
        res.status(403).json({ error: 'You are not assigned to this parcel destination station.' });
        return;
      }
      if (parcel.status === 'Delivered' || parcel.status === 'Cancelled') {
        res.status(400).json({ error: `Cannot issue collection OTP for parcel in status "${parcel.status}".` });
        return;
      }

      const otp = String(crypto.randomInt(100000, 1000000));
      const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();
      parcel.recipientOtpHash = hashPassword(otp);
      parcel.recipientOtpExpiresAt = expiresAt;
      parcel.updatedAt = new Date().toISOString();

      const recNorm = normalizePhoneDigits(parcel.recipientPhone);
      const recUser =
        (parcel.recipientUserId ? db.users.find((u) => u.id === parcel.recipientUserId) : undefined) ||
        db.users.find((u) => normalizePhoneDigits(u.phone) && normalizePhoneDigits(u.phone) === recNorm);
      if (recUser) {
        db.notifications.unshift({
          id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
          userId: recUser.id,
          title: `Collection Verification OTP: ${parcel.trackingNumber}`,
          message: `Present code ${otp} at ${parcel.destinationStation} to collect your parcel. Valid for 15 minutes.`,
          category: 'Parcel',
          parcelId: parcel.id,
          trackingNumber: parcel.trackingNumber,
          read: false,
          createdAt: parcel.updatedAt,
        });
      }

      appendAudit(
        db,
        { id: user.id, name: user.fullName, role: user.role },
        'PARCEL_OTP_ISSUED',
        'ParcelShipment',
        parcel.trackingNumber,
        `Generated recipient phone verification OTP for ${parcel.recipientName}.`
      );
      saveDb(db);
      const maskedPhone =
        parcel.recipientPhone.length > 4
          ? `${parcel.recipientPhone.slice(0, 5)}***${parcel.recipientPhone.slice(-3)}`
          : '***';
      res.json({
        ok: true,
        maskedPhone,
        expiresAt,
        demoOtpPreview: otp,
      });
    }
  );

  app.post(
    '/api/parcels/:id/release',
    requireRoles('station_employee', 'station_admin', 'super_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const user = req.currentUser!;
      const parcel = db.parcels.find((p) => p.id === req.params.id);
      if (!parcel) {
        res.status(404).json({ error: 'Parcel not found.' });
        return;
      }
      if (!isEmployeeAuthorizedForParcel(user, parcel)) {
        res.status(403).json({ error: 'You are not assigned to release parcels for this destination station.' });
        return;
      }
      if (parcel.status === 'Delivered' || parcel.status === 'Cancelled') {
        res.status(400).json({ error: `Parcel is already ${parcel.status}.` });
        return;
      }

      const {
        trackingCode,
        receivedByName,
        receiverIdRef,
        receiverPhone,
        otpCode,
        bypassOtpOffline,
        notes,
      } = req.body || {};

      const suppliedCode = extractParcelCode(trackingCode);
      if (!suppliedCode || suppliedCode !== parcel.trackingNumber.toUpperCase()) {
        res.status(400).json({ error: 'Verify the exact parcel tracking number or scan the package QR code first.' });
        return;
      }
      if (
        typeof receivedByName !== 'string' ||
        receivedByName.trim().length < 2 ||
        typeof receiverIdRef !== 'string' ||
        receiverIdRef.trim().length < 3 ||
        typeof receiverPhone !== 'string' ||
        receiverPhone.trim().length < 6
      ) {
        res.status(400).json({ error: 'Recipient full name, ID document reference, and phone number are required.' });
        return;
      }

      let otpVerified = false;
      if (parcel.recipientOtpHash) {
        if (!bypassOtpOffline) {
          if (typeof otpCode !== 'string' || !otpCode.trim()) {
            res.status(400).json({ error: 'Enter the 6-digit recipient verification OTP.' });
            return;
          }
          if (parcel.recipientOtpExpiresAt && Date.now() > new Date(parcel.recipientOtpExpiresAt).getTime()) {
            res.status(400).json({ error: 'Recipient OTP has expired. Issue a fresh verification code.' });
            return;
          }
          if (!verifyPassword(otpCode.trim(), parcel.recipientOtpHash)) {
            res.status(400).json({ error: 'Invalid recipient verification OTP code.' });
            return;
          }
          otpVerified = true;
        }
      } else if (!bypassOtpOffline) {
        res.status(400).json({ error: 'Send and verify the recipient phone OTP, or confirm offline ID verification if SMS is unavailable.' });
        return;
      }

      const nowIso = new Date().toISOString();
      parcel.recipientOtpVerifiedAt = otpVerified ? nowIso : undefined;
      parcel.recipientOtpHash = undefined;
      parcel.status = 'Delivered';
      parcel.deliveryConfirmation = {
        receivedByName: receivedByName.trim(),
        receiverIdRef: receiverIdRef.trim(),
        receiverPhone: receiverPhone.trim(),
        otpVerified,
        confirmedByUserId: user.id,
        confirmedByName: user.fullName,
        confirmedByRole: user.role,
        deliveredAt: nowIso,
        notes: typeof notes === 'string' && notes.trim() ? notes.trim() : undefined,
      };
      parcel.updatedAt = nowIso;
      parcel.scanHistory.unshift({
        id: `pscan-${crypto.randomUUID().slice(0, 8)}`,
        eventType: 'Released to Recipient',
        statusAfter: 'Delivered',
        location: `${parcel.destinationStation} — Release Counter`,
        notes: `Released to ${receivedByName.trim()} (ID: ${receiverIdRef.trim()})${otpVerified ? ' · OTP Verified' : ' · Physical ID Verified'}.`,
        vehicleRegNumber: parcel.vehicleRegNumber,
        scannedByUserId: user.id,
        scannedByName: user.fullName,
        scannedByRole: user.role,
        timestamp: nowIso,
      });

      notifyParcelStakeholders(
        db,
        parcel,
        `Package Delivered: ${parcel.trackingNumber}`,
        `Parcel ${parcel.trackingNumber} was successfully collected by ${receivedByName.trim()} at ${parcel.destinationStation}.`
      );
      appendAudit(
        db,
        { id: user.id, name: user.fullName, role: user.role },
        'PARCEL_RELEASED_TO_RECIPIENT',
        'ParcelShipment',
        parcel.trackingNumber,
        `Delivered to ${receivedByName.trim()} (ID ${receiverIdRef.trim()}, OTP=${otpVerified}).`
      );
      saveDb(db);
      res.json({ parcel: sanitizeParcel(parcel) });
    }
  );

  app.post('/api/parcels/pricing', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const user = req.currentUser!;
    const {
      destinationCity,
      stationName,
      baseFeeEtb,
      perKgEtb,
      sizeMultipliers,
      expressMultiplier,
      estimatedTransitHoursStandard,
      estimatedTransitHoursExpress,
    } = req.body || {};
    if (
      typeof destinationCity !== 'string' ||
      destinationCity.trim().length < 2 ||
      typeof stationName !== 'string' ||
      stationName.trim().length < 3 ||
      Number(baseFeeEtb) <= 0 ||
      Number(perKgEtb) <= 0
    ) {
      res.status(400).json({ error: 'Valid destination city, station name, base fee, and per-kg rate are required.' });
      return;
    }
    const existing = db.parcelPricingRules.find(
      (r) => r.destinationCity.toLowerCase() === destinationCity.trim().toLowerCase()
    );
    if (existing) {
      res.status(409).json({ error: 'A pricing rule for this destination city already exists. Edit it instead.' });
      return;
    }
    const rule: ParcelPricingRule = {
      id: `prule-${crypto.randomUUID().slice(0, 8)}`,
      destinationCity: destinationCity.trim(),
      stationName: stationName.trim(),
      baseFeeEtb: Math.round(Number(baseFeeEtb)),
      perKgEtb: Math.round(Number(perKgEtb)),
      sizeMultipliers: {
        Small: Number(sizeMultipliers?.Small) > 0 ? Number(sizeMultipliers.Small) : 1,
        Medium: Number(sizeMultipliers?.Medium) > 0 ? Number(sizeMultipliers.Medium) : 1.25,
        Large: Number(sizeMultipliers?.Large) > 0 ? Number(sizeMultipliers.Large) : 1.6,
        'Extra Large': Number(sizeMultipliers?.['Extra Large']) > 0 ? Number(sizeMultipliers['Extra Large']) : 2.1,
      },
      expressMultiplier: Number(expressMultiplier) >= 1 ? Number(expressMultiplier) : 1.45,
      estimatedTransitHoursStandard: Math.max(1, Math.round(Number(estimatedTransitHoursStandard) || 4)),
      estimatedTransitHoursExpress: Math.max(1, Math.round(Number(estimatedTransitHoursExpress) || 3)),
      active: true,
      updatedAt: new Date().toISOString(),
      updatedBy: user.fullName,
    };
    db.parcelPricingRules.push(rule);
    appendAudit(db, { id: user.id, name: user.fullName, role: user.role }, 'PARCEL_PRICING_CREATED', 'ParcelPricingRule', rule.destinationCity, `Base ${rule.baseFeeEtb} ETB, ${rule.perKgEtb} ETB/kg.`);
    saveDb(db);
    res.status(201).json({ pricingRule: rule });
  });

  app.patch('/api/parcels/pricing/:id', requireRoles('station_admin', 'super_admin'), (req: AuthedRequest, res) => {
    const db = getDb();
    const user = req.currentUser!;
    const rule = db.parcelPricingRules.find((r) => r.id === req.params.id);
    if (!rule) {
      res.status(404).json({ error: 'Pricing rule not found.' });
      return;
    }
    const {
      stationName,
      baseFeeEtb,
      perKgEtb,
      sizeMultipliers,
      expressMultiplier,
      estimatedTransitHoursStandard,
      estimatedTransitHoursExpress,
      active,
    } = req.body || {};

    if (typeof stationName === 'string' && stationName.trim()) rule.stationName = stationName.trim();
    if (Number.isFinite(Number(baseFeeEtb)) && Number(baseFeeEtb) > 0) rule.baseFeeEtb = Math.round(Number(baseFeeEtb));
    if (Number.isFinite(Number(perKgEtb)) && Number(perKgEtb) > 0) rule.perKgEtb = Math.round(Number(perKgEtb));
    if (sizeMultipliers && typeof sizeMultipliers === 'object') {
      rule.sizeMultipliers = {
        Small: Number(sizeMultipliers.Small) > 0 ? Number(sizeMultipliers.Small) : rule.sizeMultipliers.Small,
        Medium: Number(sizeMultipliers.Medium) > 0 ? Number(sizeMultipliers.Medium) : rule.sizeMultipliers.Medium,
        Large: Number(sizeMultipliers.Large) > 0 ? Number(sizeMultipliers.Large) : rule.sizeMultipliers.Large,
        'Extra Large':
          Number(sizeMultipliers['Extra Large']) > 0
            ? Number(sizeMultipliers['Extra Large'])
            : rule.sizeMultipliers['Extra Large'],
      };
    }
    if (Number.isFinite(Number(expressMultiplier)) && Number(expressMultiplier) >= 1) {
      rule.expressMultiplier = Number(expressMultiplier);
    }
    if (Number.isFinite(Number(estimatedTransitHoursStandard)) && Number(estimatedTransitHoursStandard) >= 1) {
      rule.estimatedTransitHoursStandard = Math.round(Number(estimatedTransitHoursStandard));
    }
    if (Number.isFinite(Number(estimatedTransitHoursExpress)) && Number(estimatedTransitHoursExpress) >= 1) {
      rule.estimatedTransitHoursExpress = Math.round(Number(estimatedTransitHoursExpress));
    }
    if (typeof active === 'boolean') rule.active = active;
    rule.updatedAt = new Date().toISOString();
    rule.updatedBy = user.fullName;

    appendAudit(
      db,
      { id: user.id, name: user.fullName, role: user.role },
      'PARCEL_PRICING_UPDATED',
      'ParcelPricingRule',
      rule.destinationCity,
      `Base ${rule.baseFeeEtb} ETB, ${rule.perKgEtb} ETB/kg, Express x${rule.expressMultiplier}.`
    );
    saveDb(db);
    res.json({ pricingRule: rule });
  });

  app.patch(
    '/api/parcels/complaints/:id',
    requireRoles('station_admin', 'super_admin', 'company_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const user = req.currentUser!;
      const complaint = db.parcelComplaints.find((c) => c.id === req.params.id);
      if (!complaint) {
        res.status(404).json({ error: 'Complaint not found.' });
        return;
      }
      const { status, resolutionNotes } = req.body || {};
      if (!['Open', 'Investigating', 'Resolved'].includes(status)) {
        res.status(400).json({ error: 'Invalid complaint status.' });
        return;
      }
      complaint.status = status;
      if (typeof resolutionNotes === 'string') {
        complaint.resolutionNotes = resolutionNotes.trim();
      }
      complaint.updatedAt = new Date().toISOString();
      appendAudit(
        db,
        { id: user.id, name: user.fullName, role: user.role },
        'PARCEL_COMPLAINT_UPDATED',
        'ParcelComplaint',
        complaint.complaintCode,
        `Status set to ${status}.`
      );
      saveDb(db);
      res.json({ complaint });
    }
  );

  // -------------------- AUTOMATIC EXIT-FEE & DRIVER PREPAID WALLET API --------------------
  app.get('/api/exit-fees/rules', (_req, res) => {
    const db = getDb();
    res.json({ rules: db.exitFeeRules || [] });
  });

  app.get(
    '/api/driver/wallet',
    requireRoles('driver', 'super_admin', 'station_admin', 'station_employee'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const user = req.currentUser!;
      const requestedDriverId =
        typeof req.query.driverId === 'string' && user.role !== 'driver'
          ? req.query.driverId
          : user.driverId || user.id;
      const drv = db.drivers.find((d) => d.id === requestedDriverId);
      const wallet = ensureDriverWallet(
        db,
        requestedDriverId,
        drv?.fullName || user.fullName,
        drv?.badgeCode
      );
      const transactions = (db.walletTransactions || [])
        .filter((tx) => tx.driverId === requestedDriverId)
        .slice(0, 100);
      const tickets = (db.exitTickets || [])
        .filter((tk) => tk.driverId === requestedDriverId)
        .slice(0, 60);
      const officialRules = (db.exitFeeRules || []).filter((r) => r.active);
      saveDb(db);
      res.json({ wallet, transactions, tickets, rules: officialRules });
    }
  );

  app.post(
    '/api/driver/wallet/top-up',
    requireRoles('driver', 'super_admin', 'station_admin'),
    rateLimit(40, 60_000),
    (req: AuthedRequest, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      try {
        assertNoSensitivePaymentFields(body);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid payment fields.' });
        return;
      }
      const user = req.currentUser!;
      const provider = String(body.provider || 'telebirr') as WalletPaymentProvider;
      if (!TOPUP_PROVIDERS.includes(provider)) {
        res.status(400).json({ error: 'Unsupported payment provider.' });
        return;
      }
      if (provider === 'station_office' && user.role === 'driver') {
        res.status(403).json({ error: 'Only station staff can record office top-ups.' });
        return;
      }
      const amountEtb = Number(body.amountEtb);
      if (!Number.isFinite(amountEtb) || amountEtb <= 0 || amountEtb > 100_000) {
        res.status(400).json({ error: 'Enter a valid amount between 1 and 100,000 ETB.' });
        return;
      }
      const db = getDb();
      const driverId =
        user.role !== 'driver' && typeof body.driverId === 'string' && body.driverId.trim()
          ? body.driverId.trim()
          : user.driverId || user.id;
      const drv = db.drivers.find((d) => d.id === driverId);
      const idempotencyKey =
        typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()
          ? body.idempotencyKey.trim()
          : `topup-${crypto.randomUUID()}`;
      const outcome = createWalletTopUp(db, {
        driverId,
        driverName: drv?.fullName || user.fullName,
        badgeCode: drv?.badgeCode,
        amountEtb,
        provider,
        idempotencyKey,
        reason: typeof body.reason === 'string' ? body.reason : `Prepaid wallet top-up (${provider})`,
        simulateFailure: Boolean(body.simulateFailure),
        actor: { id: user.id, name: user.fullName, role: user.role },
      });
      saveDb(db);
      res.status(outcome.failed ? 402 : 200).json(outcome);
    }
  );

  app.post(
    '/api/gate/exit-tickets/:ticketId/reprint',
    requireRoles('driver', 'super_admin', 'station_admin', 'station_employee'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const ticket = (db.exitTickets || []).find((t) => t.id === req.params.ticketId);
      if (!ticket) {
        res.status(404).json({ error: 'Exit ticket not found.' });
        return;
      }
      ticket.printCount = (ticket.printCount || 0) + 1;
      ticket.lastPrintedAt = new Date().toISOString();
      saveDb(db);
      res.json({ ticket });
    }
  );

  app.post(
    '/api/police/exit-tickets/verify',
    requireRoles('traffic_police', 'city_police', 'super_admin', 'station_admin'),
    (req: AuthedRequest, res) => {
      const user = req.currentUser!;
      const rawInput = typeof req.body?.ticketInput === 'string' ? req.body.ticketInput : '';
      const db = getDb();
      const result = verifyExitTicketOnRoad(db, TICKET_SIGNING_SECRET, rawInput, {
        id: user.id,
        name: user.fullName,
        role: user.role,
      });
      saveDb(db);
      res.json(result);
    }
  );

  app.get(
    '/api/admin/exit-fees/overview',
    requireRoles('super_admin', 'station_admin', 'station_employee'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      for (const drv of db.drivers) {
        ensureDriverWallet(db, drv.id, drv.fullName, drv.badgeCode);
      }
      const rules = db.exitFeeRules || [];
      const wallets = db.driverWallets || [];
      const tickets = (db.exitTickets || []).slice(0, 200);
      const txs = db.walletTransactions || [];
      const failedPayments = txs.filter((tx) => tx.status === 'failed').slice(0, 100);
      const refunds = txs.filter((tx) => tx.type === 'REFUND').slice(0, 100);

      const startOfDay = new Date();
      startOfDay.setUTCHours(0, 0, 0, 0);
      const dailyIncomeEtb = tickets
        .filter((t) => t.status === 'valid' && new Date(t.issuedAt) >= startOfDay)
        .reduce((sum, t) => sum + t.feeEtb, 0);
      const totalWalletBalanceEtb = wallets.reduce((sum, w) => sum + w.balanceEtb, 0);
      const totalRefundedEtb = refunds.reduce((sum, r) => sum + r.amountEtb, 0);

      res.json({
        kpis: {
          dailyIncomeEtb: Math.round(dailyIncomeEtb * 100) / 100,
          totalWalletBalanceEtb: Math.round(totalWalletBalanceEtb * 100) / 100,
          ticketsCount: tickets.length,
          failedPaymentsCount: failedPayments.length,
          refundsCount: refunds.length,
          totalRefundedEtb: Math.round(totalRefundedEtb * 100) / 100,
        },
        rules,
        wallets,
        tickets,
        failedPayments,
        refunds,
        routes: db.routes.map((r) => ({ id: r.id, name: r.name })),
        companies: db.companies.map((c) => ({ id: c.id, name: c.name })),
      });
    }
  );

  app.post(
    '/api/admin/exit-fees/rules',
    requireRoles('super_admin', 'station_admin'),
    (req: AuthedRequest, res) => {
      const user = req.currentUser!;
      const body = req.body || {};
      const feeEtb = Number(body.feeEtb);
      const scope = body.scope;
      if (!['vehicle_type', 'route', 'default'].includes(scope)) {
        res.status(400).json({ error: 'Invalid exit fee scope.' });
        return;
      }
      if (!Number.isFinite(feeEtb) || feeEtb < 0 || feeEtb > 10_000) {
        res.status(400).json({ error: 'Exit fee must be between 0 and 10,000 ETB.' });
        return;
      }
      if (typeof body.label !== 'string' || body.label.trim().length < 2) {
        res.status(400).json({ error: 'Enter a clear fee rule label.' });
        return;
      }
      const db = getDb();
      const route =
        scope === 'route' && typeof body.routeId === 'string'
          ? db.routes.find((r) => r.id === body.routeId)
          : undefined;
      const rule = upsertExitFeeRule(db, {
        id: typeof body.id === 'string' ? body.id : undefined,
        label: body.label,
        scope,
        vehicleType: typeof body.vehicleType === 'string' && body.vehicleType.trim() ? body.vehicleType.trim() : undefined,
        vehicleLevel: normalizeVehicleLevelValue(body.vehicleLevel),
        routeId: route?.id,
        routeName: route?.name,
        feeEtb,
        active: body.active !== false,
        actor: { id: user.id, name: user.fullName, role: user.role },
      });
      saveDb(db);
      res.json({ rule });
    }
  );

  app.post(
    '/api/admin/exit-fees/wallets/office-top-up',
    requireRoles('super_admin', 'station_admin', 'station_employee'),
    (req: AuthedRequest, res) => {
      const user = req.currentUser!;
      const body = req.body || {};
      const driverId = typeof body.driverId === 'string' ? body.driverId.trim() : '';
      const amountEtb = Number(body.amountEtb);
      const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
      if (!driverId || !Number.isFinite(amountEtb) || amountEtb <= 0 || amountEtb > 100_000) {
        res.status(400).json({ error: 'Provide a valid driver and top-up amount (ETB).' });
        return;
      }
      if (!reason) {
        res.status(400).json({ error: 'A staff reason is required for station office top-ups.' });
        return;
      }
      const db = getDb();
      const drv = db.drivers.find((d) => d.id === driverId);
      const outcome = createWalletTopUp(db, {
        driverId,
        driverName: drv?.fullName || 'Registered Driver',
        badgeCode: drv?.badgeCode,
        amountEtb,
        provider: 'station_office',
        idempotencyKey:
          typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()
            ? body.idempotencyKey.trim()
            : `office-${crypto.randomUUID()}`,
        reason,
        actor: { id: user.id, name: user.fullName, role: user.role },
      });
      saveDb(db);
      res.json(outcome);
    }
  );

  app.post(
    '/api/admin/exit-tickets/:ticketId/refund',
    requireRoles('super_admin', 'station_admin', 'station_employee'),
    (req: AuthedRequest, res) => {
      const user = req.currentUser!;
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
      const db = getDb();
      try {
        const result = refundExitTicket(db, req.params.ticketId, reason, {
          id: user.id,
          name: user.fullName,
          role: user.role,
        });
        saveDb(db);
        res.json(result);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Refund failed.' });
      }
    }
  );

  app.get(
    '/api/admin/exit-fees/report.csv',
    requireRoles('super_admin', 'station_admin', 'station_employee'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const csv = buildExitFeeCsv(db.exitTickets || [], {
        dateFrom: typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined,
        dateTo: typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined,
        plate: typeof req.query.plate === 'string' ? req.query.plate : undefined,
        company: typeof req.query.company === 'string' ? req.query.company : undefined,
        vehicleType: typeof req.query.vehicleType === 'string' ? req.query.vehicleType : undefined,
        vehicleLevel: typeof req.query.vehicleLevel === 'string' ? req.query.vehicleLevel : undefined,
      });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="adama-exit-fee-report.csv"');
      res.send(csv);
    }
  );

  // Allowlisted project folder downloads (backend.zip & frontend.zip)
  const EXPORT_ARCHIVES: Record<string, { file: string; downloadName: string }> = {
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
  app.get('/api/export/:target', (req, res) => {
    const entry = Object.prototype.hasOwnProperty.call(EXPORT_ARCHIVES, req.params.target)
      ? EXPORT_ARCHIVES[req.params.target]
      : null;
    if (!entry || !fs.existsSync(entry.file)) {
      res.status(404).json({ error: 'Export archive not found.' });
      return;
    }
    res.download(entry.file, entry.downloadName);
  });

  // Standalone API health & root info routes (for Render health checks)
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'Adama Smart Station API',
      port: PORT,
    });
  });
  app.get('/', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'Adama Smart Station API',
      port: PORT,
    });
  });

  const holdCleanupTimer = setInterval(() => {
    try {
      const db = getDb();
      if (releaseExpiredSeatHolds(db)) {
        saveDb(db);
      }
    } catch {
      // Ignore transient cleanup error
    }
  }, 30_000);
  holdCleanupTimer.unref?.();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Adama Smart Station server running on http://localhost:${PORT} (0.0.0.0:${PORT})`);
  });
}

bootstrapServer();
