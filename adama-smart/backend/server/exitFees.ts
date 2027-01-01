import crypto from 'crypto';
import type {
  ExitFeeRule,
  ExitTicket,
  ExitTicketPaymentMethod,
  ExitTicketVerificationResult,
  ExitTicketVerificationVerdict,
  UserRole,
  VehicleLevel,
  WalletPaymentProvider,
  WalletTransaction,
} from '../src/types';
import { normalizeVehicleCategory } from '../src/lib/vehicleLevels';
import { appendAudit, ensureDriverWallet, type StationDatabase } from './db';

const FORBIDDEN_PAYMENT_FIELDS = new Set([
  'pin',
  'cardnumber',
  'card_number',
  'cvv',
  'cvc',
  'bankaccount',
  'bank_account',
  'password',
]);

export const MANUAL_PAYMENT_METHODS: ExitTicketPaymentMethod[] = [
  'manual_cash',
  'manual_telebirr',
  'manual_cbe_birr',
  'manual_chapa',
];

export const TOPUP_PROVIDERS: WalletPaymentProvider[] = [
  'telebirr',
  'cbe_birr',
  'chapa',
  'station_office',
];

export function roundEtb(value: number): number {
  return Math.round(Number(value) * 100) / 100;
}

export function assertNoSensitivePaymentFields(obj: Record<string, unknown> | undefined): void {
  if (!obj) return;
  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_PAYMENT_FIELDS.has(key.toLowerCase())) {
      throw new Error(
        'Sensitive payment fields (PINs or bank/card details) are strictly forbidden and never stored.'
      );
    }
  }
}

export function signExitTicket(
  secret: string,
  ticketNumber: string,
  plate: string,
  driverId: string,
  feeEtb: number,
  issuedAt: string
): string {
  const canonical = `${ticketNumber}|${plate.toUpperCase()}|${driverId}|${feeEtb.toFixed(2)}|${issuedAt}`;
  return crypto.createHmac('sha256', secret).update(canonical).digest('hex');
}

export function buildExitTicketQrPayload(
  ticketNumber: string,
  plate: string,
  signature: string,
  issuedAt: string
): string {
  return JSON.stringify({
    v: 1,
    t: ticketNumber,
    p: plate.toUpperCase(),
    i: issuedAt,
    sig: signature.slice(0, 32),
  });
}

export function resolveOfficialExitFee(
  db: StationDatabase,
  routeId: string,
  vehicleType: string,
  vehicleLevel?: VehicleLevel
): { feeEtb: number; ruleLabel: string; ruleId: string } {
  const rules = (db.exitFeeRules || []).filter((r) => r.active);
  const category = normalizeVehicleCategory(vehicleType);
  const sameType = (rType?: string) => {
    if (!rType) return false;
    return (
      rType.toLowerCase() === (vehicleType || '').toLowerCase() ||
      normalizeVehicleCategory(rType) === category
    );
  };

  if (vehicleLevel) {
    const routeTypeLevelRule = rules.find(
      (r) => r.scope === 'route' && r.routeId === routeId && r.vehicleLevel === vehicleLevel && (!r.vehicleType || sameType(r.vehicleType))
    );
    if (routeTypeLevelRule) {
      return { feeEtb: roundEtb(routeTypeLevelRule.feeEtb), ruleLabel: routeTypeLevelRule.label, ruleId: routeTypeLevelRule.id };
    }
    const typeLevelRule = rules.find(
      (r) => r.scope === 'vehicle_type' && sameType(r.vehicleType) && r.vehicleLevel === vehicleLevel
    );
    if (typeLevelRule) {
      return { feeEtb: roundEtb(typeLevelRule.feeEtb), ruleLabel: typeLevelRule.label, ruleId: typeLevelRule.id };
    }
  }

  const routeRule = rules.find((r) => r.scope === 'route' && r.routeId === routeId && !r.vehicleLevel);
  if (routeRule) {
    return { feeEtb: roundEtb(routeRule.feeEtb), ruleLabel: routeRule.label, ruleId: routeRule.id };
  }
  const typeRule = rules.find(
    (r) => r.scope === 'vehicle_type' && sameType(r.vehicleType) && !r.vehicleLevel
  );
  if (typeRule) {
    return { feeEtb: roundEtb(typeRule.feeEtb), ruleLabel: typeRule.label, ruleId: typeRule.id };
  }
  const fallback = rules.find((r) => r.scope === 'default');
  if (fallback) {
    return { feeEtb: roundEtb(fallback.feeEtb), ruleLabel: fallback.label, ruleId: fallback.id };
  }
  return { feeEtb: 60, ruleLabel: 'Standard Station Exit Fee (Default)', ruleId: 'efr-default' };
}

export function verifyExitTicketOnRoad(
  db: StationDatabase,
  secret: string,
  rawInput: string,
  officer: { id: string; name: string; role: UserRole }
): ExitTicketVerificationResult {
  const checkedAt = new Date().toISOString();
  const cleaned = rawInput.trim();
  if (!cleaned) {
    return {
      valid: false,
      verdict: 'INVALID',
      message: 'Please scan or enter a ticket QR code or ticket number.',
      checkedAt,
      checkedByOfficer: officer.name,
    };
  }

  let ticketNumber = cleaned;
  let providedSig: string | null = null;
  if (cleaned.startsWith('{')) {
    try {
      const parsed = JSON.parse(cleaned) as { t?: unknown; sig?: unknown };
      ticketNumber = String(parsed.t || '').trim();
      providedSig = typeof parsed.sig === 'string' ? parsed.sig.trim() : '';
    } catch {
      return {
        valid: false,
        verdict: 'FAKE',
        message: 'Malformed QR payload — possible fake ticket.',
        checkedAt,
        checkedByOfficer: officer.name,
      };
    }
  }

  const tickets = db.exitTickets || [];
  const ticket = tickets.find(
    (t) => t.ticketNumber.toUpperCase() === ticketNumber.toUpperCase()
  );
  if (!ticket) {
    return {
      valid: false,
      verdict: 'INVALID',
      message: 'Exit ticket not found in Adama Smart Station records.',
      checkedAt,
      checkedByOfficer: officer.name,
    };
  }

  const expectedSig = signExitTicket(
    secret,
    ticket.ticketNumber,
    ticket.plate,
    ticket.driverId,
    ticket.feeEtb,
    ticket.issuedAt
  );
  let sigOk =
    ticket.signature.length === expectedSig.length &&
    crypto.timingSafeEqual(Buffer.from(ticket.signature, 'utf8'), Buffer.from(expectedSig, 'utf8'));

  if (providedSig !== null) {
    const expectedPrefix = expectedSig.slice(0, providedSig.length);
    sigOk =
      sigOk &&
      providedSig.length >= 16 &&
      expectedPrefix.length === providedSig.length &&
      crypto.timingSafeEqual(Buffer.from(providedSig, 'utf8'), Buffer.from(expectedPrefix, 'utf8'));
  }

  let verdict: ExitTicketVerificationVerdict;
  let valid = false;
  let message = '';
  if (!sigOk) {
    verdict = 'FAKE';
    message = 'Signature verification failed — possible forged exit ticket.';
  } else if (ticket.status === 'refunded') {
    verdict = 'REFUNDED';
    message = 'This exit ticket was refunded and is no longer valid.';
  } else if (ticket.status === 'void') {
    verdict = 'INVALID';
    message = 'This exit ticket has been voided.';
  } else if (new Date(ticket.expiresAt).getTime() < Date.now()) {
    verdict = 'EXPIRED';
    message = 'This exit ticket has expired.';
  } else if ((ticket.roadCheckCount || 0) >= 1) {
    verdict = 'REUSED';
    message = 'Warning: this exit ticket was already checked previously on the road.';
  } else {
    verdict = 'VALID';
    valid = true;
    message = 'Valid exit ticket — exit fee paid and verified.';
  }

  ticket.roadCheckCount = (ticket.roadCheckCount || 0) + 1;
  ticket.firstRoadCheckedAt = ticket.firstRoadCheckedAt || checkedAt;
  ticket.lastRoadCheckedAt = checkedAt;
  ticket.lastCheckedByOfficer = officer.name;

  appendAudit(
    db,
    officer,
    `ROAD_CHECK_${verdict}`,
    'ExitTicket',
    ticket.ticketNumber,
    `Road check verdict=${verdict} for ${ticket.plate} (${ticket.driverName}). Check #${ticket.roadCheckCount}.`
  );

  return {
    valid,
    verdict,
    message,
    ticket: {
      ticketNumber: ticket.ticketNumber,
      plate: ticket.plate,
      vehicleType: ticket.vehicleType,
      vehicleLevel: ticket.vehicleLevel,
      driverName: ticket.driverName,
      companyName: ticket.companyName,
      stationName: ticket.stationName,
      destination: ticket.destination,
      feeEtb: ticket.feeEtb,
      paymentMethod: ticket.paymentMethod,
      paid: ticket.status === 'valid',
      issuedAt: ticket.issuedAt,
      expiresAt: ticket.expiresAt,
      status: ticket.status,
      roadCheckCount: ticket.roadCheckCount,
      firstRoadCheckedAt: ticket.firstRoadCheckedAt,
      lastCheckedByOfficer: ticket.lastCheckedByOfficer,
    },
    checkedAt,
    checkedByOfficer: officer.name,
  };
}

export function createWalletTopUp(
  db: StationDatabase,
  input: {
    driverId: string;
    driverName: string;
    badgeCode?: string;
    amountEtb: number;
    provider: WalletPaymentProvider;
    idempotencyKey: string;
    reason?: string;
    simulateFailure?: boolean;
    actor: { id: string; name: string; role: UserRole };
  }
): { idempotentReplay: boolean; failed: boolean; wallet: ReturnType<typeof ensureDriverWallet>; transaction: WalletTransaction } {
  const wallet = ensureDriverWallet(db, input.driverId, input.driverName, input.badgeCode);
  const cleanIdem = input.idempotencyKey.trim();
  if (!db.walletTransactions) db.walletTransactions = [];

  if (cleanIdem) {
    const existing = db.walletTransactions.find((tx) => tx.idempotencyKey === cleanIdem);
    if (existing) {
      return {
        idempotentReplay: true,
        failed: existing.status === 'failed',
        wallet,
        transaction: existing,
      };
    }
  }

  const nowIso = new Date().toISOString();
  const amount = roundEtb(input.amountEtb);
  const before = roundEtb(wallet.balanceEtb);
  const tx: WalletTransaction = {
    id: `wtx-${crypto.randomUUID().slice(0, 10)}`,
    txCode: `WTX-${new Date().getUTCFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    driverId: input.driverId,
    driverName: wallet.driverName,
    type: 'TOP_UP',
    amountEtb: amount,
    balanceBeforeEtb: before,
    balanceAfterEtb: input.simulateFailure ? before : roundEtb(before + amount),
    provider: input.provider,
    status: input.simulateFailure ? 'failed' : 'completed',
    paymentRef: `${input.provider.toUpperCase()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    idempotencyKey: cleanIdem || undefined,
    failureReason: input.simulateFailure ? 'Simulated payment provider decline (test mode)' : undefined,
    recordedByUserId: input.actor.id,
    recordedByName: input.actor.name,
    recordedByRole: input.actor.role,
    reason: (input.reason || `Wallet top-up via ${input.provider}`).trim(),
    testMode: true,
    createdAt: nowIso,
  };

  if (!input.simulateFailure) {
    wallet.balanceEtb = tx.balanceAfterEtb;
    wallet.totalToppedUpEtb = roundEtb((wallet.totalToppedUpEtb || 0) + amount);
    wallet.updatedAt = nowIso;
  }

  db.walletTransactions.unshift(tx);
  appendAudit(
    db,
    input.actor,
    input.simulateFailure ? 'WALLET_TOPUP_FAILED' : 'WALLET_TOPUP',
    'DriverWallet',
    wallet.driverId,
    input.simulateFailure
      ? `Failed top-up of ${amount.toFixed(2)} ETB via ${input.provider} (${tx.paymentRef}). Balance unchanged: ${before.toFixed(2)} ETB.`
      : `Topped up +${amount.toFixed(2)} ETB via ${input.provider} (${tx.paymentRef}). Balance: ${before.toFixed(2)} -> ${wallet.balanceEtb.toFixed(2)} ETB.`
  );

  return {
    idempotentReplay: false,
    failed: Boolean(input.simulateFailure),
    wallet,
    transaction: tx,
  };
}

export function chargeExitFeeAtomic(
  db: StationDatabase,
  secret: string,
  input: {
    driverId: string;
    driverName: string;
    badgeCode?: string;
    vehicleId: string;
    plate: string;
    vehicleType: string;
    vehicleLevel?: VehicleLevel;
    companyId: string;
    companyName: string;
    routeId: string;
    routeName: string;
    destination: string;
    gateCheckpoint: string;
    gateLogId?: string;
    visitId?: string;
    tripId?: string;
    idempotencyKey: string;
    manualPaymentMethod?: ExitTicketPaymentMethod;
    overrideReason?: string;
    actor: { id: string; name: string; role: UserRole };
  }
):
  | {
      ok: true;
      idempotentReplay: boolean;
      message: 'Payment successful' | 'Exit verified';
      ticket: ExitTicket;
      wallet: ReturnType<typeof ensureDriverWallet>;
    }
  | {
      ok: false;
      message: 'Insufficient balance';
      requiredFeeEtb: number;
      feeRuleLabel: string;
      balanceEtb: number;
      shortfallEtb: number;
      wallet: ReturnType<typeof ensureDriverWallet>;
    } {
  if (!db.exitTickets) db.exitTickets = [];
  if (!db.walletTransactions) db.walletTransactions = [];

  const cleanIdem = input.idempotencyKey.trim();
  if (cleanIdem) {
    const existing = db.exitTickets.find((t) => t.idempotencyKey === cleanIdem);
    if (existing) {
      const wallet = ensureDriverWallet(db, input.driverId, input.driverName, input.badgeCode);
      return {
        ok: true,
        idempotentReplay: true,
        message: 'Exit verified',
        ticket: existing,
        wallet,
      };
    }
  }

  const { feeEtb, ruleLabel } = resolveOfficialExitFee(
    db,
    input.routeId,
    input.vehicleType,
    input.vehicleLevel
  );
  const wallet = ensureDriverWallet(db, input.driverId, input.driverName, input.badgeCode);
  const balanceBefore = roundEtb(wallet.balanceEtb);
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const year = new Date().getUTCFullYear();
  const nextSeq = db.exitTickets.length + 1;
  const ticketNumber = `ADM-EXT-${year}-${String(nextSeq).padStart(4, '0')}`;
  const signature = signExitTicket(
    secret,
    ticketNumber,
    input.plate,
    input.driverId,
    feeEtb,
    nowIso
  );
  const qrPayload = buildExitTicketQrPayload(ticketNumber, input.plate, signature, nowIso);

  // Manual override payment by authorized gate staff
  if (input.manualPaymentMethod && input.manualPaymentMethod !== 'wallet') {
    const reason = (input.overrideReason || '').trim();
    if (!reason) {
      throw new Error('A written reason is required for manual payment overrides.');
    }
    const ticket: ExitTicket = {
      id: `ext-${crypto.randomUUID().slice(0, 10)}`,
      ticketNumber,
      qrPayload,
      signature,
      status: 'valid',
      stationName: db.settings.stationName || 'Adama Smart Station',
      vehicleId: input.vehicleId,
      plate: input.plate.toUpperCase(),
      vehicleType: input.vehicleType,
      vehicleLevel: input.vehicleLevel,
      driverId: input.driverId,
      driverName: input.driverName,
      companyId: input.companyId,
      companyName: input.companyName,
      routeId: input.routeId,
      routeName: input.routeName,
      destination: input.destination,
      feeEtb,
      feeRuleLabel: ruleLabel,
      paymentMethod: input.manualPaymentMethod,
      paymentRef: `MAN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      walletBalanceAfterEtb: balanceBefore,
      gateCheckpoint: input.gateCheckpoint,
      gateLogId: input.gateLogId,
      visitId: input.visitId,
      tripId: input.tripId,
      idempotencyKey: cleanIdem || undefined,
      issuedAt: nowIso,
      expiresAt,
      processedByUserId: input.actor.id,
      processedByName: input.actor.name,
      processedByRole: input.actor.role,
      overrideReason: reason,
      printCount: 1,
      lastPrintedAt: nowIso,
      roadCheckCount: 0,
    };
    db.exitTickets.unshift(ticket);
    appendAudit(
      db,
      input.actor,
      'EXIT_MANUAL_PAYMENT_OVERRIDE',
      'ExitTicket',
      ticketNumber,
      `Manual ${input.manualPaymentMethod} (${feeEtb.toFixed(2)} ETB) for ${ticket.plate} (${ticket.driverName}). Reason: ${reason}`
    );
    return {
      ok: true,
      idempotentReplay: false,
      message: 'Exit verified',
      ticket,
      wallet,
    };
  }

  // Automatic wallet balance check
  if (balanceBefore < feeEtb) {
    const shortfallEtb = roundEtb(feeEtb - balanceBefore);
    appendAudit(
      db,
      input.actor,
      'EXIT_INSUFFICIENT_BALANCE',
      'Vehicle',
      input.plate.toUpperCase(),
      `Blocked exit at ${input.gateCheckpoint}: fee ${feeEtb.toFixed(2)} ETB, wallet ${balanceBefore.toFixed(2)} ETB (shortfall ${shortfallEtb.toFixed(2)} ETB).`
    );
    return {
      ok: false,
      message: 'Insufficient balance',
      requiredFeeEtb: feeEtb,
      feeRuleLabel: ruleLabel,
      balanceEtb: balanceBefore,
      shortfallEtb,
      wallet,
    };
  }

  // Atomic in-memory mutation committed by caller's single saveDb(db)
  const balanceAfter = roundEtb(balanceBefore - feeEtb);
  const ticketId = `ext-${crypto.randomUUID().slice(0, 10)}`;
  const txId = `wtx-${crypto.randomUUID().slice(0, 10)}`;
  const paymentRef = `WLT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  const tx: WalletTransaction = {
    id: txId,
    txCode: `WTX-${year}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    driverId: input.driverId,
    driverName: wallet.driverName,
    type: 'EXIT_FEE_DEBIT',
    amountEtb: feeEtb,
    balanceBeforeEtb: balanceBefore,
    balanceAfterEtb: balanceAfter,
    provider: 'system',
    status: 'completed',
    paymentRef,
    idempotencyKey: cleanIdem || undefined,
    exitTicketId: ticketId,
    exitTicketNumber: ticketNumber,
    vehiclePlate: input.plate.toUpperCase(),
    companyId: input.companyId,
    companyName: input.companyName,
    recordedByUserId: input.actor.id,
    recordedByName: input.actor.name,
    recordedByRole: input.actor.role,
    reason: `Automatic exit fee (${ruleLabel}) at ${input.gateCheckpoint}`,
    testMode: true,
    createdAt: nowIso,
  };

  const ticket: ExitTicket = {
    id: ticketId,
    ticketNumber,
    qrPayload,
    signature,
    status: 'valid',
    stationName: db.settings.stationName || 'Adama Smart Station',
    vehicleId: input.vehicleId,
    plate: input.plate.toUpperCase(),
    vehicleType: input.vehicleType,
    vehicleLevel: input.vehicleLevel,
    driverId: input.driverId,
    driverName: input.driverName,
    companyId: input.companyId,
    companyName: input.companyName,
    routeId: input.routeId,
    routeName: input.routeName,
    destination: input.destination,
    feeEtb,
    feeRuleLabel: ruleLabel,
    paymentMethod: 'wallet',
    paymentTxId: txId,
    paymentRef,
    walletBalanceAfterEtb: balanceAfter,
    gateCheckpoint: input.gateCheckpoint,
    gateLogId: input.gateLogId,
    visitId: input.visitId,
    tripId: input.tripId,
    idempotencyKey: cleanIdem || undefined,
    issuedAt: nowIso,
    expiresAt,
    processedByUserId: input.actor.id,
    processedByName: input.actor.name,
    processedByRole: input.actor.role,
    printCount: 1,
    lastPrintedAt: nowIso,
    roadCheckCount: 0,
  };

  wallet.balanceEtb = balanceAfter;
  wallet.totalDeductedEtb = roundEtb((wallet.totalDeductedEtb || 0) + feeEtb);
  wallet.updatedAt = nowIso;
  db.walletTransactions.unshift(tx);
  db.exitTickets.unshift(ticket);
  appendAudit(
    db,
    input.actor,
    'EXIT_FEE_AUTO_PAID',
    'ExitTicket',
    ticketNumber,
    `Auto-deducted ${feeEtb.toFixed(2)} ETB for ${ticket.plate} (${ticket.driverName}). Balance: ${balanceBefore.toFixed(2)} -> ${balanceAfter.toFixed(2)} ETB.`
  );

  return {
    ok: true,
    idempotentReplay: false,
    message: 'Payment successful',
    ticket,
    wallet,
  };
}

export function refundExitTicket(
  db: StationDatabase,
  ticketId: string,
  reason: string,
  actor: { id: string; name: string; role: UserRole }
): { ticket: ExitTicket; wallet: ReturnType<typeof ensureDriverWallet> } {
  const ticket = (db.exitTickets || []).find((t) => t.id === ticketId);
  if (!ticket) {
    throw new Error('Exit ticket not found.');
  }
  if (ticket.status === 'refunded') {
    throw new Error('This exit ticket has already been refunded.');
  }
  const cleanReason = reason.trim();
  if (!cleanReason) {
    throw new Error('A refund reason is required.');
  }
  const nowIso = new Date().toISOString();
  const wallet = ensureDriverWallet(db, ticket.driverId, ticket.driverName);
  const before = roundEtb(wallet.balanceEtb);
  const after = roundEtb(before + ticket.feeEtb);

  wallet.balanceEtb = after;
  wallet.totalRefundedEtb = roundEtb((wallet.totalRefundedEtb || 0) + ticket.feeEtb);
  wallet.updatedAt = nowIso;

  ticket.status = 'refunded';
  ticket.refundedAt = nowIso;
  ticket.refundedByName = actor.name;
  ticket.refundReason = cleanReason;

  const tx: WalletTransaction = {
    id: `wtx-${crypto.randomUUID().slice(0, 10)}`,
    txCode: `REF-${new Date().getUTCFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    driverId: ticket.driverId,
    driverName: ticket.driverName,
    type: 'REFUND',
    amountEtb: ticket.feeEtb,
    balanceBeforeEtb: before,
    balanceAfterEtb: after,
    provider: 'system',
    status: 'completed',
    paymentRef: `RFD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    exitTicketId: ticket.id,
    exitTicketNumber: ticket.ticketNumber,
    vehiclePlate: ticket.plate,
    companyId: ticket.companyId,
    companyName: ticket.companyName,
    recordedByUserId: actor.id,
    recordedByName: actor.name,
    recordedByRole: actor.role,
    reason: cleanReason,
    testMode: true,
    createdAt: nowIso,
  };
  if (!db.walletTransactions) db.walletTransactions = [];
  db.walletTransactions.unshift(tx);

  appendAudit(
    db,
    actor,
    'EXIT_TICKET_REFUNDED',
    'ExitTicket',
    ticket.ticketNumber,
    `Refunded ${ticket.feeEtb.toFixed(2)} ETB to ${ticket.driverName} wallet. Reason: ${cleanReason}`
  );
  return { ticket, wallet };
}

export function buildExitFeeCsv(
  tickets: ExitTicket[],
  filters: {
    dateFrom?: string;
    dateTo?: string;
    plate?: string;
    company?: string;
    vehicleType?: string;
    vehicleLevel?: string;
  }
): string {
  const filtered = tickets.filter((t) => {
    if (filters.dateFrom && t.issuedAt < filters.dateFrom) return false;
    if (filters.dateTo) {
      const endBound = filters.dateTo.length === 10 ? `${filters.dateTo}T23:59:59Z` : filters.dateTo;
      if (t.issuedAt > endBound) return false;
    }
    if (filters.plate && !t.plate.toUpperCase().includes(filters.plate.trim().toUpperCase())) return false;
    if (filters.company && !t.companyName.toLowerCase().includes(filters.company.trim().toLowerCase())) return false;
    if (filters.vehicleType && filters.vehicleType !== 'all') {
      if (normalizeVehicleCategory(t.vehicleType) !== normalizeVehicleCategory(filters.vehicleType)) return false;
    }
    if (filters.vehicleLevel && filters.vehicleLevel !== 'all') {
      if (String(t.vehicleLevel || '') !== String(filters.vehicleLevel)) return false;
    }
    return true;
  });

  const escape = (val: string | number | undefined) => {
    const str = String(val ?? '');
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const header = [
    'Ticket Number',
    'Status',
    'Plate',
    'Vehicle Type',
    'Vehicle Level',
    'Driver',
    'Company',
    'Destination',
    'Fee (ETB)',
    'Payment Method',
    'Gate',
    'Issued At',
    'Processed By',
  ].join(',');
  const rows = filtered.map((t) =>
    [
      t.ticketNumber,
      t.status,
      t.plate,
      normalizeVehicleCategory(t.vehicleType),
      t.vehicleLevel ? `Level ${t.vehicleLevel}` : '—',
      t.driverName,
      t.companyName,
      t.destination,
      t.feeEtb.toFixed(2),
      t.paymentMethod,
      t.gateCheckpoint,
      t.issuedAt,
      t.processedByName,
    ]
      .map(escape)
      .join(',')
  );
  return [header, ...rows].join('\n');
}

export function upsertExitFeeRule(
  db: StationDatabase,
  input: {
    id?: string;
    label: string;
    scope: 'vehicle_type' | 'route' | 'default';
    vehicleType?: string;
    vehicleLevel?: VehicleLevel;
    routeId?: string;
    routeName?: string;
    feeEtb: number;
    active: boolean;
    actor: { id: string; name: string; role: UserRole };
  }
): ExitFeeRule {
  if (!db.exitFeeRules) db.exitFeeRules = [];
  const nowIso = new Date().toISOString();
  const id = input.id?.trim() || `efr-${crypto.randomUUID().slice(0, 8)}`;
  const feeEtb = roundEtb(input.feeEtb);
  const existingIdx = db.exitFeeRules.findIndex((r) => r.id === id);
  const rule: ExitFeeRule = {
    id,
    label: input.label.trim(),
    scope: input.scope,
    vehicleType: input.scope === 'default' ? undefined : input.vehicleType,
    vehicleLevel: input.scope === 'default' ? undefined : input.vehicleLevel,
    routeId: input.scope === 'route' ? input.routeId : undefined,
    routeName: input.scope === 'route' ? input.routeName : undefined,
    feeEtb,
    active: Boolean(input.active),
    updatedByName: input.actor.name,
    updatedByRole: input.actor.role,
    updatedAt: nowIso,
  };
  if (existingIdx >= 0) db.exitFeeRules[existingIdx] = rule;
  else db.exitFeeRules.push(rule);
  appendAudit(
    db,
    input.actor,
    'EXIT_FEE_RULE_SAVED',
    'ExitFeeRule',
    rule.id,
    `Set exit fee "${rule.label}" (${rule.scope}${rule.vehicleType ? ` · ${rule.vehicleType}` : ''}${rule.vehicleLevel ? ` · Level ${rule.vehicleLevel}` : ''}) to ${rule.feeEtb.toFixed(2)} ETB (active=${rule.active}).`
  );
  return rule;
}
