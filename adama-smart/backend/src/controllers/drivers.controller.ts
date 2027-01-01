import type { Response } from 'express';
import { getDb, saveDb } from '../database';
import type { AuthedRequest } from '../middleware/auth';
import { appendAudit } from '../services/audit.service';
import { ensureDriverBadge, ensureVehicleIdentity } from '../services/identity.service';
import { createRefundRequestsForCancelledSchedule } from '../services/payments.service';
import { runEscalationCheck } from '../services/sos.service';
import { computeCapacityInfo } from '../services/station.service';
import type { TripStatus } from '../types/models';

export function getDriverWorkspace(req: AuthedRequest, res: Response) {
  const db = getDb();
  runEscalationCheck(db);
  const user = req.currentUser!;
  const driver = db.drivers.find((d) => d.id === user.driverId || d.userId === user.id) || db.drivers[0];
  if (!driver) {
    res.status(404).json({ error: 'Driver profile not found.' });
    return;
  }
  ensureDriverBadge(driver, db.vehicles, db.companies);
  const vehicle = db.vehicles.find((v) => v.id === driver.assignedVehicleId);
  if (vehicle) {
    ensureVehicleIdentity(vehicle, db.routes);
  }
  const company = db.companies.find((c) => c.id === driver.companyId);
  const assignedSchedules = db.schedules
    .filter((s) => s.driverId === driver.id)
    .map((s) => {
      const schVehicle = db.vehicles.find((v) => v.id === s.vehicleId);
      return {
        ...s,
        route: db.routes.find((r) => r.id === s.routeId),
        gate: db.gates.find((g) => g.id === s.gateId),
        vehicle: schVehicle,
        capacityInfo: computeCapacityInfo(s, db.tickets, db.queues, schVehicle),
      };
    });
  const mySosAlerts = db.sosAlerts.filter((a) => a.driverId === driver.id);
  const recentGateLogs = db.vehicleGateLogs.filter((l) => l.driverId === driver.id).slice(0, 15);
  res.json({ driver, vehicle, company, schedules: assignedSchedules, sosAlerts: mySosAlerts, recentGateLogs });
}

export function updateTripStatus(req: AuthedRequest, res: Response) {
  const db = getDb();
  const schedule = db.schedules.find((s) => s.id === req.params.id);
  if (!schedule) {
    res.status(404).json({ error: 'Trip schedule not found.' });
    return;
  }
  if (req.currentUser!.role === 'driver' && req.currentUser!.driverId && schedule.driverId !== req.currentUser!.driverId) {
    res.status(403).json({ error: 'You can only update trips assigned to you.' });
    return;
  }
  const { status, lat, lng, speedKmh } = req.body || {};
  const validStatuses: TripStatus[] = ['Scheduled', 'Boarding', 'Boarding Closed', 'Departed', 'In Transit', 'Arrived', 'Cancelled', 'Delayed'];
  if (!validStatuses.includes(status)) {
    res.status(400).json({ error: 'Invalid trip status.' });
    return;
  }
  schedule.status = status;
  const nowIso = new Date().toISOString();
  schedule.lastStatusUpdatedAt = nowIso;
  const vehicle = db.vehicles.find((v) => v.id === schedule.vehicleId);
  if (status === 'In Transit' || status === 'Departed') {
    if (!schedule.startedAt) schedule.startedAt = nowIso;
    if (vehicle) {
      vehicle.stationPresenceStatus = 'In Service';
      vehicle.lastExitAt = vehicle.lastExitAt || nowIso;
    }
  }
  if (status === 'Arrived') {
    schedule.arrivedAt = nowIso;
    const gate = db.gates.find((g) => g.id === schedule.gateId);
    if (gate && gate.currentScheduleId === schedule.id) {
      gate.status = 'Available';
      gate.currentScheduleId = undefined;
    }
  }
  let refundsCreated = 0;
  if (status === 'Cancelled') {
    const createdRefunds = createRefundRequestsForCancelledSchedule(
      db,
      schedule,
      'Trip cancelled by station/driver.',
      req.currentUser!.fullName
    );
    refundsCreated = createdRefunds.length;
  }
  if (typeof lat === 'number' && typeof lng === 'number') {
    schedule.gps = { lat, lng, speedKmh: Number(speedKmh) || 0, updatedAt: nowIso };
  }
  appendAudit(
    db,
    { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
    'TRIP_STATUS_UPDATED',
    'Schedule',
    schedule.id,
    `Trip status set to ${status}.${refundsCreated > 0 ? ` Recorded ${refundsCreated} refund request(s).` : ''}`
  );
  saveDb(db);
  res.json({ schedule, refundsCreated });
}

export function updateTripGps(req: AuthedRequest, res: Response) {
  const db = getDb();
  const schedule = db.schedules.find((s) => s.id === req.params.id);
  if (!schedule) {
    res.status(404).json({ error: 'Trip schedule not found.' });
    return;
  }
  if (req.currentUser!.role === 'driver' && req.currentUser!.driverId && schedule.driverId !== req.currentUser!.driverId) {
    res.status(403).json({ error: 'Not authorized for this trip.' });
    return;
  }
  if (schedule.status !== 'In Transit' && schedule.status !== 'Departed') {
    res.status(400).json({ error: 'GPS tracking is only permitted during an active trip.' });
    return;
  }
  const { lat, lng, speedKmh } = req.body || {};
  if (typeof lat !== 'number' || typeof lng !== 'number' || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
    return;
  }
  const nowIso = new Date().toISOString();
  schedule.lastStatusUpdatedAt = nowIso;
  schedule.gps = {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    speedKmh: Math.max(0, Math.min(140, Number(speedKmh) || 0)),
    updatedAt: nowIso,
  };
  saveDb(db);
  res.json({ gps: schedule.gps });
}

// Authorized Manual Occupancy Update (Driver or Station Staff logs actual passengers inside)
export function updateTripOccupancy(req: AuthedRequest, res: Response) {
  const db = getDb();
  const schedule = db.schedules.find((s) => s.id === req.params.id);
  if (!schedule) {
    res.status(404).json({ error: 'Trip schedule not found.' });
    return;
  }
  if (req.currentUser!.role === 'driver' && req.currentUser!.driverId && schedule.driverId !== req.currentUser!.driverId) {
    res.status(403).json({ error: 'Drivers may only update occupancy for their assigned trips.' });
    return;
  }
  const rawCount = Number(req.body?.passengersInside);
  if (!Number.isInteger(rawCount) || rawCount < 0 || rawCount > schedule.totalSeats) {
    res.status(400).json({ error: `Passengers inside must be an integer between 0 and ${schedule.totalSeats}.` });
    return;
  }
  const nowIso = new Date().toISOString();
  const roleLabel = req.currentUser!.role === 'driver' ? 'Driver' : 'Station Staff';
  schedule.occupancy = {
    passengersInside: rawCount,
    source: 'manual_update',
    updatedAt: nowIso,
    updatedBy: `${req.currentUser!.fullName} (${roleLabel})`,
    note: typeof req.body?.note === 'string' && req.body.note.trim() ? req.body.note.trim() : undefined,
  };
  schedule.lastStatusUpdatedAt = nowIso;
  appendAudit(
    db,
    { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
    'OCCUPANCY_UPDATED',
    'Schedule',
    schedule.id,
    `Manually updated passengers inside to ${rawCount}/${schedule.totalSeats}.`
  );
  saveDb(db);
  const vehicle = db.vehicles.find((v) => v.id === schedule.vehicleId);
  res.json({ schedule, capacityInfo: computeCapacityInfo(schedule, db.tickets, db.queues, vehicle) });
}
