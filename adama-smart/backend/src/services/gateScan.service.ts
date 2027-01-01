import crypto from 'crypto';
import { TICKET_SIGNING_SECRET } from '../config/env';
import { getDb, saveDb } from '../database';
import type { AuthedRequest } from '../middleware/auth';
import { appendAudit } from './audit.service';
import { issueBarrierCommand, triggerBarrierSignal } from './barrier.service';
import { chargeExitFeeAtomic, MANUAL_PAYMENT_METHODS } from './exitFees.service';
import { ensureDriverBadge, ensureVehicleIdentity } from './identity.service';
import type { StationDatabase, StoredScannerDevice } from '../types/database';
import type {
  BarrierActionStatus,
  BarrierCommand,
  ExitTicket,
  ExitTicketPaymentMethod,
  GateDirection,
  GateScanMethod,
  GateSecurityAttempt,
  PlateVerificationStatus,
  ScheduleTrip,
  UserRole,
  Vehicle,
  VehicleGateLog,
  VehiclePresenceStatus,
  VehicleVisit,
} from '../types/models';
import { hashQrToken, verifyPassword } from '../utils/security';
import { normalizePlate } from '../utils/vehicle';

export const gateIdempotencyCache = new Map<string, { status: number; body: unknown; expiresAt: number }>();

export function maskQrSecret(rawInput: string): string {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return 'EMPTY';
  const hashShort = hashQrToken(trimmed).slice(0, 8);
  if (trimmed.startsWith('VQR-') || trimmed.length > 16) {
    return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)} (sha256:${hashShort})`;
  }
  return trimmed.slice(0, 32);
}

export interface GateActorContext {
  kind: 'scanner_device' | 'user';
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  driverId?: string;
  scannerDevice?: StoredScannerDevice;
}

export function resolveGateActor(req: AuthedRequest, requestedScannerId?: string): { ok: true; ctx: GateActorContext } | { ok: false; status: number; error: string } {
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

export function processGateScanEvent(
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
