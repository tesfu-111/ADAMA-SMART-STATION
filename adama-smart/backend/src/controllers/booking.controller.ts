import crypto from 'crypto';
import type { Request, Response } from 'express';
import { getDb, saveDb } from '../database';
import type { AuthedRequest } from '../middleware/auth';
import {
  getActiveHeldSeats,
  getFreeSeatNumbers,
  isValidPassengerPhone,
  normalizePhone,
  releaseExpiredSeatHolds,
  SEAT_HOLD_TTL_MS,
} from '../services/booking.service';
import {
  isProviderLiveConfigured,
  issueTicketFromConfirmedPayment,
  VALID_PAYMENT_PROVIDERS,
  verifyPaymentWithProviderServer,
} from '../services/payments.service';
import type { SeatHold, TicketPayment } from '../types/models';

export function getSeatAvailability(req: Request, res: Response) {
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
}

export function createSeatHold(req: AuthedRequest, res: Response) {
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
}

export function getSeatHold(req: Request, res: Response) {
  const db = getDb();
  const changed = releaseExpiredSeatHolds(db);
  if (changed) saveDb(db);
  const hold = db.seatHolds.find((h) => h.id === req.params.id);
  if (!hold) {
    res.status(404).json({ error: 'Seat hold not found.' });
    return;
  }
  res.json({ hold });
}

export function releaseSeatHold(req: Request, res: Response) {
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
}

export function initiatePayment(req: Request, res: Response) {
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
}

export async function confirmPayment(req: Request, res: Response) {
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
}

export function getBookingStatus(req: Request, res: Response) {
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
}
