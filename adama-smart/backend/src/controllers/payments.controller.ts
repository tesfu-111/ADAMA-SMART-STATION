import crypto from 'crypto';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { RECEIPTS_DIR } from '../config/paths';
import { getDb, saveDb } from '../database';
import type { AuthedRequest } from '../middleware/auth';
import { appendAudit } from '../services/audit.service';
import { releaseExpiredSeatHolds, verifyTicketSignatureHex } from '../services/booking.service';
import { cleanText } from '../services/cities.service';
import { assertNoSensitivePaymentFields } from '../services/exitFees.service';
import {
  detectReceiptTypeByMagicBytes,
  getOfficialReceiverAccount,
  issueTicketFromConfirmedPayment,
  MAX_RECEIPT_BYTES,
  VALID_PAYMENT_PROVIDERS,
} from '../services/payments.service';
import type { PaymentProvider, RefundRequestStatus, TicketPayment } from '../types/models';

// Idempotent payment provider webhook (verifies signature when configured)
export function handlePaymentWebhook(req: Request, res: Response) {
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
}

export function submitManualReceipt(req: AuthedRequest, res: Response) {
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
      error: 'Official payment account details are not configured yet. Please contact Station Administration.',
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
}

// Private receipt viewer — authorized station staff and admins ONLY
export function viewReceipt(req: AuthedRequest, res: Response) {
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

// Staff/Admin: Payments to Review list
export function listPaymentsToReview(_req: AuthedRequest, res: Response) {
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

// Staff/Admin: Approve receipt & issue single-use QR ticket
export function approvePayment(req: AuthedRequest, res: Response) {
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

// Staff/Admin: Reject receipt with reason & let passenger re-upload
export function rejectPayment(req: AuthedRequest, res: Response) {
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

// Admin: Telebirr & CBE Payment Account Settings (never stored in code)
export function getPaymentSettings(_req: AuthedRequest, res: Response) {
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

export function updatePaymentSettings(req: AuthedRequest, res: Response) {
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

// Admin Finance & Refunds Overview
export function getBookingFinance(_req: AuthedRequest, res: Response) {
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
}

export function updateRefund(req: AuthedRequest, res: Response) {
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
}
