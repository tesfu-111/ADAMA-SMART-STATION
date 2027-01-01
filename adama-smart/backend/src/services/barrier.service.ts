import crypto from 'crypto';
import { SESSION_SECRET } from '../config/env';
import { getDb } from '../database';
import type { StationDatabase, StoredScannerDevice } from '../types/database';
import type { BarrierActionStatus, BarrierCommand, GateDirection } from '../types/models';

export function isSafeBarrierWebhookUrl(rawUrl: string): boolean {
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

export function signBarrierCommand(payload: {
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

export function issueBarrierCommand(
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

export function triggerBarrierSignal(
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
