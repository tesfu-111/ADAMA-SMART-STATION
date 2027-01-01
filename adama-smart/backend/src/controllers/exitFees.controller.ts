import crypto from 'crypto';
import type { Request, Response } from 'express';
import { TICKET_SIGNING_SECRET } from '../config/env';
import { getDb, saveDb } from '../database';
import type { AuthedRequest } from '../middleware/auth';
import {
  assertNoSensitivePaymentFields,
  buildExitFeeCsv,
  createWalletTopUp,
  refundExitTicket,
  TOPUP_PROVIDERS,
  upsertExitFeeRule,
  verifyExitTicketOnRoad,
} from '../services/exitFees.service';
import { ensureDriverWallet } from '../services/wallet.service';
import type { WalletPaymentProvider } from '../types/models';

export function listExitFeeRules(_req: Request, res: Response) {
  const db = getDb();
  res.json({ rules: db.exitFeeRules || [] });
}

export function getDriverWallet(req: AuthedRequest, res: Response) {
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

export function topUpDriverWallet(req: AuthedRequest, res: Response) {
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

export function reprintExitTicket(req: AuthedRequest, res: Response) {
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

export function verifyExitTicket(req: AuthedRequest, res: Response) {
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

export function getExitFeeOverview(req: AuthedRequest, res: Response) {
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

export function saveExitFeeRule(req: AuthedRequest, res: Response) {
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
    vehicleType: typeof body.vehicleType === 'string' ? body.vehicleType : undefined,
    routeId: route?.id,
    routeName: route?.name,
    feeEtb,
    active: body.active !== false,
    actor: { id: user.id, name: user.fullName, role: user.role },
  });
  saveDb(db);
  res.json({ rule });
}

export function officeTopUpWallet(req: AuthedRequest, res: Response) {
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

export function refundExitFeeTicket(req: AuthedRequest, res: Response) {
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

export function downloadExitFeeReport(req: AuthedRequest, res: Response) {
  const db = getDb();
  const csv = buildExitFeeCsv(db.exitTickets || [], {
    dateFrom: typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined,
    dateTo: typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined,
    plate: typeof req.query.plate === 'string' ? req.query.plate : undefined,
    company: typeof req.query.company === 'string' ? req.query.company : undefined,
  });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="adama-exit-fee-report.csv"');
  res.send(csv);
}
