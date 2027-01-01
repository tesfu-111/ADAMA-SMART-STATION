import crypto from 'crypto';
import type { Response } from 'express';
import { getDb, saveDb } from '../database';
import type { AuthedRequest } from '../middleware/auth';
import { appendAudit } from '../services/audit.service';
import {
  getActiveHeldSeats,
  releaseExpiredSeatHolds,
  signTicketData,
  verifyTicketSignatureHex,
} from '../services/booking.service';
import { createRefundRequestForTicket } from '../services/payments.service';
import type { QueueEntry, Ticket } from '../types/models';

export function listMyTickets(req: AuthedRequest, res: Response) {
  const db = getDb();
  const user = req.currentUser!;
  const tickets =
    user.role === 'station_admin' || user.role === 'super_admin'
      ? db.tickets
      : db.tickets.filter((t) => t.passengerUserId === user.id);
  res.json({ tickets });
}

export function createTicket(req: AuthedRequest, res: Response) {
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
}

export function cancelTicket(req: AuthedRequest, res: Response) {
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
}

export function verifyTicket(req: AuthedRequest, res: Response) {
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
}
