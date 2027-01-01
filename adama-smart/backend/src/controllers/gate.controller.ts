import { Type } from '@google/genai';
import type { Response } from 'express';
import { getDb, saveDb } from '../database';
import type { AuthedRequest } from '../middleware/auth';
import { appendAudit } from '../services/audit.service';
import { buildGateDashboardPayload } from '../services/gateReports.service';
import { processGateScanEvent, resolveGateActor } from '../services/gateScan.service';
import { getGeminiClient } from '../services/gemini.service';
import type { VehicleGateLog } from '../types/models';

export function getGateDashboard(req: AuthedRequest, res: Response) {
  const db = getDb();
  const user = req.currentUser!;
  const companyFilterId = user.role === 'company_admin' && user.companyId ? user.companyId : undefined;
  res.json(buildGateDashboardPayload(db, companyFilterId));
}

export function listGateLogs(req: AuthedRequest, res: Response) {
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

export async function recognizePlate(req: AuthedRequest, res: Response) {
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

// Unified Hardware + Web Gate Scan API
export function submitGateScan(req: AuthedRequest, res: Response) {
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
}

// Batch Offline Queue Synchronization API
export function syncOfflineGateScans(req: AuthedRequest, res: Response) {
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
}

// Legacy web gate scan route (delegates to unified validator)
export function submitLegacyGateScan(req: AuthedRequest, res: Response) {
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
