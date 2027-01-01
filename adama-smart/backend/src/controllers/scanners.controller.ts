import crypto from 'crypto';
import type { Request, Response } from 'express';
import { getDb, saveDb } from '../database';
import type { AuthedRequest } from '../middleware/auth';
import { appendAudit } from '../services/audit.service';
import { isSafeBarrierWebhookUrl, issueBarrierCommand } from '../services/barrier.service';
import { resolveGateActor } from '../services/gateScan.service';
import type { StoredScannerDevice } from '../types/database';
import type { BarrierState, ScannerType } from '../types/models';
import { createScannerApiKey, sanitizeScannerDevice } from '../utils/security';

// Registered Hardware Scanner Devices CRUD
export function listScanners(_req: Request, res: Response) {
  const db = getDb();
  res.json({ scanners: (db.scannerDevices || []).map(sanitizeScannerDevice) });
}

export function createScanner(req: AuthedRequest, res: Response) {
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
}

export function updateScanner(req: AuthedRequest, res: Response) {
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
}

export function rotateScannerKey(req: AuthedRequest, res: Response) {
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
}

// Edge Gate Controller Heartbeat & Safety Sensor Telemetry
export function receiveDeviceHeartbeat(req: AuthedRequest, res: Response) {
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
}

// Authorized Manual Barrier Operation (Open / Keep Closed) with mandatory audit reason
export function overrideBarrier(req: AuthedRequest, res: Response) {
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

// Acknowledge & Clear Barrier Fault
export function acknowledgeBarrierFault(req: AuthedRequest, res: Response) {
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

// Simulate / Report Barrier Safety Fault (for testing safety interlocks)
export function reportBarrierFault(req: AuthedRequest, res: Response) {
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

// Edge Controller Command Feedback Acknowledgement
export function acknowledgeBarrierCommand(req: AuthedRequest, res: Response) {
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
}
