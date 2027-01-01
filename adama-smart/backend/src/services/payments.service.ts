import crypto from 'crypto';
import { appendAudit } from './audit.service';
import { signTicketData } from './booking.service';
import type { StationDatabase } from '../types/database';
import type {
  PaymentProvider,
  QueueEntry,
  RefundRequest,
  ScheduleTrip,
  SeatHold,
  Ticket,
  TicketPayment,
  UserRole,
} from '../types/models';

export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024; // 5 MB

export const VALID_PAYMENT_PROVIDERS: PaymentProvider[] = ['telebirr', 'cbe_birr', 'chapa'];

export function detectReceiptTypeByMagicBytes(buf: Buffer): { ext: '.jpg' | '.png' | '.pdf'; mime: string } | null {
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

export function getOfficialReceiverAccount(db: StationDatabase, provider: PaymentProvider): { name: string; number: string } | null {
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

export function isProviderLiveConfigured(provider: PaymentProvider): boolean {
  if (provider === 'telebirr') return Boolean(process.env.TELEBIRR_API_KEY && process.env.TELEBIRR_SECRET_KEY);
  if (provider === 'cbe_birr') return Boolean(process.env.CBE_BIRR_API_KEY && process.env.CBE_BIRR_SECRET_KEY);
  if (provider === 'chapa') return Boolean(process.env.CHAPA_SECRET_KEY);
  return false;
}

export function paidStatusLabel(provider: PaymentProvider): Ticket['paymentStatus'] {
  if (provider === 'telebirr') return 'Paid (Telebirr)';
  if (provider === 'cbe_birr') return 'Paid (CBE Birr)';
  return 'Paid (Chapa)';
}

export function createRefundRequestForTicket(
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

export function createRefundRequestsForCancelledSchedule(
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

export function issueTicketFromConfirmedPayment(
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

export async function verifyPaymentWithProviderServer(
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
