import crypto from 'crypto';
import type { Response } from 'express';
import { getDb, saveDb } from '../database';
import type { AuthedRequest } from '../middleware/auth';
import { appendAudit } from '../services/audit.service';
import type { LostFoundStatus } from '../types/models';

export function createLostFoundItem(req: AuthedRequest, res: Response) {
  const db = getDb();
  const { reportKind, category, description, identifyingDetails, locationSeen, contactDetails } = req.body || {};
  if (typeof description !== 'string' || description.trim().length < 4 || typeof locationSeen !== 'string') {
    res.status(400).json({ error: 'Description and last seen location are required.' });
    return;
  }
  const kind = reportKind === 'Found' && (req.currentUser?.role === 'station_admin' || req.currentUser?.role === 'super_admin') ? 'Found' : 'Lost';
  const nowIso = new Date().toISOString();
  const item = {
    id: `lf-${crypto.randomUUID().slice(0, 8)}`,
    referenceCode: `LF-2026-${String(db.lostFound.length + 83).padStart(3, '0')}`,
    reportKind: kind as 'Lost' | 'Found',
    category: typeof category === 'string' && category ? category : 'Luggage / Bag',
    description: description.trim(),
    identifyingDetails: typeof identifyingDetails === 'string' ? identifyingDetails.trim() : '',
    locationSeen: locationSeen.trim(),
    dateSeen: nowIso,
    contactDetails: typeof contactDetails === 'string' && contactDetails.trim() ? contactDetails.trim() : req.currentUser?.phone || 'Station Lost & Found Desk',
    status: (kind === 'Found' ? 'Found' : 'Reported') as LostFoundStatus,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  db.lostFound.unshift(item);
  appendAudit(db, { id: req.currentUser?.id || 'guest', name: req.currentUser?.fullName || 'Passenger', role: req.currentUser?.role || 'passenger' }, 'LOST_FOUND_LOGGED', 'LostFound', item.referenceCode, `${kind}: ${item.category}`);
  saveDb(db);
  res.status(201).json({ item });
}

export function updateLostFoundItem(req: AuthedRequest, res: Response) {
  const db = getDb();
  const item = db.lostFound.find((l) => l.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Lost & found record not found.' });
    return;
  }
  const valid: LostFoundStatus[] = ['Reported', 'Found', 'Matching', 'Owner Contacted', 'Returned', 'Closed'];
  if (valid.includes(req.body?.status)) {
    item.status = req.body.status;
  }
  if (typeof req.body?.matchedItemId === 'string') {
    item.matchedItemId = req.body.matchedItemId;
  }
  item.updatedAt = new Date().toISOString();
  appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'LOST_FOUND_UPDATED', 'LostFound', item.referenceCode, `Status: ${item.status}`);
  saveDb(db);
  res.json({ item });
}

export function matchLostFoundItem(req: AuthedRequest, res: Response) {
  const db = getDb();
  const source = db.lostFound.find((l) => l.id === req.params.id);
  const target = db.lostFound.find((l) => l.id === req.body?.targetItemId);
  if (!source || !target) {
    res.status(404).json({ error: 'Both lost and found items must exist to link a match.' });
    return;
  }
  const nowIso = new Date().toISOString();
  source.matchedItemId = target.id;
  target.matchedItemId = source.id;
  source.status = 'Matching';
  target.status = 'Matching';
  source.updatedAt = nowIso;
  target.updatedAt = nowIso;
  appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'LOST_FOUND_MATCHED', 'LostFound', `${source.referenceCode}<->${target.referenceCode}`, 'Linked lost & found records.');
  saveDb(db);
  res.json({ source, target });
}
