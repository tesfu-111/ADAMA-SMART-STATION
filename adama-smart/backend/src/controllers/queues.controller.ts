import crypto from 'crypto';
import type { Response } from 'express';
import { getDb, saveDb } from '../database';
import type { AuthedRequest } from '../middleware/auth';
import { appendAudit } from '../services/audit.service';
import type { QueueEntry, QueueEntryStatus } from '../types/models';

export function listQueues(req: AuthedRequest, res: Response) {
  const db = getDb();
  const user = req.currentUser!;
  const gateId = typeof req.query.gateId === 'string' ? req.query.gateId : undefined;
  const isStaff = user.role === 'station_admin' || user.role === 'super_admin' || user.role === 'driver';
  let entries = isStaff
    ? db.queues
    : db.queues.filter((q) => q.passengerUserId === user.id);
  if (gateId) {
    entries = entries.filter((q) => q.gateId === gateId);
  }
  res.json({ queues: entries });
}

export function joinQueue(req: AuthedRequest, res: Response) {
  const db = getDb();
  const { scheduleId, passengerName, passengerPhone, ticketCode } = req.body || {};
  const schedule = db.schedules.find((s) => s.id === scheduleId && s.published);
  if (!schedule) {
    res.status(404).json({ error: 'Schedule not found.' });
    return;
  }
  const gate = db.gates.find((g) => g.id === schedule.gateId);
  const gateCode = gate?.gateNumber || 'G1';
  const existingSeq = db.queues.filter((q) => q.gateId === schedule.gateId).reduce((m, q) => Math.max(m, q.sequence), 0);
  const nextSeq = existingSeq + 1;
  const queueNumber = `Q-${gateCode}-${String(nextSeq).padStart(3, '0')}`;
  const nowIso = new Date().toISOString();

  const entry: QueueEntry = {
    id: `q-${crypto.randomUUID().slice(0, 8)}`,
    queueNumber,
    sequence: nextSeq,
    scheduleId: schedule.id,
    gateId: schedule.gateId,
    passengerUserId: req.currentUser?.id,
    passengerName: (typeof passengerName === 'string' && passengerName.trim()) || req.currentUser?.fullName || 'Walk-in Passenger',
    passengerPhone: (typeof passengerPhone === 'string' && passengerPhone.trim()) || req.currentUser?.phone || 'Not provided',
    ticketCode: typeof ticketCode === 'string' && ticketCode.trim() ? ticketCode.trim().toUpperCase() : undefined,
    status: 'Waiting',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  db.queues.push(entry);
  appendAudit(db, { id: req.currentUser?.id || 'guest', name: entry.passengerName, role: req.currentUser?.role || 'passenger' }, 'QUEUE_JOINED', 'QueueEntry', queueNumber, `Joined boarding queue at ${gateCode}.`);
  saveDb(db);
  res.status(201).json({ queueEntry: entry });
}

export function callNextInQueue(req: AuthedRequest, res: Response) {
  const db = getDb();
  const { gateId } = req.body || {};
  const nextWaiting = db.queues.find((q) => (!gateId || q.gateId === gateId) && q.status === 'Waiting');
  if (!nextWaiting) {
    res.status(404).json({ error: 'No waiting passengers in this gate queue.' });
    return;
  }
  const nowIso = new Date().toISOString();
  nextWaiting.status = 'Called';
  nextWaiting.updatedAt = nowIso;
  if (nextWaiting.passengerUserId) {
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: nextWaiting.passengerUserId,
      title: `Now Calling Queue ${nextWaiting.queueNumber}`,
      message: 'Proceed to your boarding gate with your QR ticket.',
      category: 'Gate',
      read: false,
      createdAt: nowIso,
    });
  }
  appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'QUEUE_CALLED_NEXT', 'QueueEntry', nextWaiting.queueNumber, 'Called passenger to boarding gate.');
  saveDb(db);
  res.json({ queueEntry: nextWaiting });
}

export function updateQueueStatus(req: AuthedRequest, res: Response) {
  const db = getDb();
  const entry = db.queues.find((q) => q.id === req.params.id);
  if (!entry) {
    res.status(404).json({ error: 'Queue entry not found.' });
    return;
  }
  const valid: QueueEntryStatus[] = ['Waiting', 'Called', 'Boarded', 'Skipped'];
  if (!valid.includes(req.body?.status)) {
    res.status(400).json({ error: 'Invalid queue status.' });
    return;
  }
  entry.status = req.body.status;
  const nowIso = new Date().toISOString();
  entry.updatedAt = nowIso;
  const sch = db.schedules.find((s) => s.id === entry.scheduleId);
  if (sch) {
    sch.lastStatusUpdatedAt = nowIso;
  }
  appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'QUEUE_STATUS_UPDATED', 'QueueEntry', entry.queueNumber, `Status set to ${entry.status}.`);
  saveDb(db);
  res.json({ queueEntry: entry });
}
