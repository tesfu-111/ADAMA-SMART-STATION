import crypto from 'crypto';
import type { Request, Response } from 'express';
import { getDb, saveDb } from '../database';
import type { AuthedRequest } from '../middleware/auth';
import { appendAudit } from '../services/audit.service';
import { computeCapacityInfo } from '../services/station.service';
import { findMatchingTariff } from '../services/tariffs.service';
import type { ReportStatus, UserRole } from '../types/models';

export function listReports(req: AuthedRequest, res: Response) {
  const db = getDb();
  const user = req.currentUser!;
  let reports = db.reports;
  if (user.role === 'passenger' || user.role === 'driver') {
    reports = db.reports.filter((r) => r.reporterUserId === user.id);
  } else if (user.role === 'company_admin') {
    // Transport companies see only complaints related to their company, NEVER police investigation notes
    reports = db.reports
      .filter((r) => r.companyId === user.companyId && r.type !== 'stolen_vehicle')
      .map((r) => ({ ...r, investigationNotes: [], outcome: undefined }));
  }
  res.json({ reports });
}

export function createReport(req: AuthedRequest, res: Response) {
  const db = getDb();
  const {
    type,
    reporterName,
    reporterContact,
    vehicleRegNumber,
    driverName,
    destination,
    routeName,
    expectedFareEtb,
    chargedFareEtb,
    lastKnownLocation,
    description,
    companyId,
  } = req.body || {};

  if (!['tariff_violation', 'stolen_vehicle', 'station_incident'].includes(type)) {
    res.status(400).json({ error: 'Invalid report type.' });
    return;
  }
  if (typeof description !== 'string' || description.trim().length < 8) {
    res.status(400).json({ error: 'Please provide a clear description (at least 8 characters).' });
    return;
  }
  const nowIso = new Date().toISOString();
  const prefix = type === 'tariff_violation' ? 'TRF' : type === 'stolen_vehicle' ? 'STN' : 'INC';
  const referenceCode = `RPT-${prefix}-2026-${String(db.reports.length + 15).padStart(3, '0')}`;

  const matchedVehicle = vehicleRegNumber
    ? db.vehicles.find((v) => v.registrationNumber.toLowerCase() === String(vehicleRegNumber).trim().toLowerCase())
    : undefined;
  const matchedDriver = matchedVehicle
    ? db.drivers.find((d) => d.assignedVehicleId === matchedVehicle.id)
    : undefined;
  const cleanDest = typeof destination === 'string' && destination.trim() ? destination.trim() : undefined;
  const matchedRoute =
    (cleanDest && db.routes.find((r) => r.destination.toLowerCase() === cleanDest.toLowerCase())) ||
    (routeName && db.routes.find((r) => r.name.toLowerCase() === String(routeName).trim().toLowerCase())) ||
    (matchedVehicle?.assignedRouteId && db.routes.find((r) => r.id === matchedVehicle.assignedRouteId)) ||
    undefined;

  let resolvedExpectedFare = expectedFareEtb ? Number(expectedFareEtb) : undefined;
  if (type === 'tariff_violation' && (!resolvedExpectedFare || Number.isNaN(resolvedExpectedFare)) && matchedRoute) {
    const matchedTariff = matchedVehicle
      ? findMatchingTariff(
          db.tariffs,
          matchedRoute.id,
          matchedVehicle.vehicleType,
          matchedVehicle.vehicleLevel
        )
      : db.tariffs.find((t) => t.routeId === matchedRoute.id);
    if (matchedTariff) {
      resolvedExpectedFare = matchedTariff.officialFareEtb;
    }
  }

  const resolvedDriverName =
    (typeof driverName === 'string' && driverName.trim()) || matchedDriver?.fullName || undefined;
  const resolvedDestination = cleanDest || matchedRoute?.destination || undefined;
  const resolvedRouteName =
    (typeof routeName === 'string' && routeName.trim()) ||
    matchedRoute?.name ||
    (resolvedDestination ? `Adama → ${resolvedDestination}` : undefined);

  const report = {
    id: `rep-${crypto.randomUUID().slice(0, 8)}`,
    referenceCode,
    type,
    reporterUserId: req.currentUser?.id,
    reporterName: (typeof reporterName === 'string' && reporterName.trim()) || req.currentUser?.fullName || 'Anonymous Passenger',
    reporterContact: (typeof reporterContact === 'string' && reporterContact.trim()) || req.currentUser?.phone || 'Not provided',
    companyId: companyId || matchedVehicle?.companyId,
    vehicleRegNumber: typeof vehicleRegNumber === 'string' && vehicleRegNumber.trim() ? vehicleRegNumber.trim().toUpperCase() : undefined,
    driverName: resolvedDriverName,
    destination: resolvedDestination,
    routeName: resolvedRouteName,
    expectedFareEtb: resolvedExpectedFare,
    chargedFareEtb: chargedFareEtb ? Number(chargedFareEtb) : undefined,
    lastKnownLocation: typeof lastKnownLocation === 'string' && lastKnownLocation.trim() ? lastKnownLocation.trim() : undefined,
    incidentDate: nowIso,
    description: description.trim(),
    verifiedByPolice: false,
    status: 'Submitted' as const,
    investigationNotes: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  db.reports.unshift(report);
  const targetRole: UserRole = type === 'stolen_vehicle' ? 'city_police' : type === 'tariff_violation' ? 'traffic_police' : 'station_admin';
  db.notifications.unshift({
    id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
    targetRole,
    title: type === 'tariff_violation' ? `Fare Overcharge Complaint: ${referenceCode}` : `New Report: ${referenceCode}`,
    message:
      type === 'tariff_violation'
        ? `Overcharging reported (${report.vehicleRegNumber || 'Plate N/A'}${report.driverName ? ` · Driver: ${report.driverName}` : ''} · ${report.destination || report.routeName || 'Route N/A'}: charged ${report.chargedFareEtb ?? '?'} vs official ${report.expectedFareEtb ?? '?'} ETB).`
        : `${type.replace('_', ' ')} submitted (${vehicleRegNumber || routeName || 'Station'}).`,
    category: type === 'tariff_violation' ? 'Fare' : 'Safety',
    read: false,
    createdAt: nowIso,
  });
  appendAudit(
    db,
    { id: req.currentUser?.id || 'guest', name: report.reporterName, role: req.currentUser?.role || 'passenger' },
    'REPORT_SUBMITTED',
    'PassengerReport',
    referenceCode,
    `Submitted ${type} report.`
  );
  saveDb(db);
  res.status(201).json({ report });
}

export function updateReport(req: AuthedRequest, res: Response) {
  const db = getDb();
  const report = db.reports.find((r) => r.id === req.params.id);
  if (!report) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  const actorRole = req.currentUser!.role;
  if (report.type === 'stolen_vehicle' && (actorRole === 'traffic_police' || actorRole === 'station_admin')) {
    res.status(403).json({ error: 'Only City Police or Super Admin officers may update stolen vehicle cases.' });
    return;
  }
  if (report.type === 'tariff_violation' && actorRole === 'city_police') {
    res.status(403).json({ error: 'Only Traffic Police or Super Admin officers may update tariff violation enforcement cases.' });
    return;
  }
  const { status, verifiedByPolice, note, outcome, assignedTo } = req.body || {};
  const validStatuses: ReportStatus[] = ['Submitted', 'Under Review', 'Verified', 'Assigned', 'Investigating', 'Resolved', 'Rejected'];
  if (status && validStatuses.includes(status)) {
    report.status = status;
  }
  if (typeof verifiedByPolice === 'boolean' && (actorRole === 'city_police' || actorRole === 'traffic_police' || actorRole === 'super_admin')) {
    report.verifiedByPolice = verifiedByPolice;
  }
  if (typeof assignedTo === 'string' && assignedTo.trim()) {
    report.assignedTo = assignedTo.trim();
  }
  if (typeof note === 'string' && note.trim()) {
    report.investigationNotes.unshift({
      author: req.currentUser!.fullName,
      role: actorRole,
      note: note.trim(),
      createdAt: new Date().toISOString(),
    });
  }
  if (typeof outcome === 'string' && outcome.trim()) {
    report.outcome = outcome.trim();
  }
  report.updatedAt = new Date().toISOString();
  appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: actorRole }, 'REPORT_UPDATED', 'PassengerReport', report.referenceCode, `Status: ${report.status}`);
  saveDb(db);
  res.json({ report });
}

// Police authorized vehicle & driver registry search
export function lookupVehicleOrDriver(req: Request, res: Response) {
  const q = String(req.query.q || '').trim().toLowerCase();
  const db = getDb();
  const vehicles = db.vehicles
    .filter((v) => !q || v.registrationNumber.toLowerCase().includes(q) || v.model.toLowerCase().includes(q))
    .map((v) => ({
      ...v,
      company: db.companies.find((c) => c.id === v.companyId)?.name,
      driver: db.drivers.find((d) => d.assignedVehicleId === v.id),
    }));
  const drivers = db.drivers.filter(
    (d) => !q || d.fullName.toLowerCase().includes(q) || d.licenseNumber.toLowerCase().includes(q)
  );
  res.json({ vehicles, drivers });
}

// Police live fleet & active trip compliance monitor
export function getFleetMonitor(_req: Request, res: Response) {
  const db = getDb();
  const fleetTrips = db.schedules.map((s) => {
    const vehicle = db.vehicles.find((v) => v.id === s.vehicleId);
    const driver = db.drivers.find((d) => d.id === s.driverId);
    const route = db.routes.find((r) => r.id === s.routeId);
    const company = db.companies.find((c) => c.id === s.companyId);
    const gate = db.gates.find((g) => g.id === s.gateId);
    return {
      scheduleId: s.id,
      routeName: route?.name || 'Route',
      vehicleRegNumber: vehicle?.registrationNumber || 'N/A',
      vehicleVerification: vehicle?.verificationStatus || 'Pending',
      insuranceExpiry: vehicle?.insuranceExpiry || 'N/A',
      driverName: driver?.fullName || 'N/A',
      driverLicense: driver?.licenseNumber || 'N/A',
      driverVerification: driver?.verificationStatus || 'Pending',
      companyName: company?.name || 'N/A',
      gateNumber: gate?.gateNumber || 'TBD',
      status: s.status,
      departureTime: s.departureTime,
      gps: s.gps,
      capacityInfo: computeCapacityInfo(s, db.tickets, db.queues, vehicle),
    };
  });
  res.json({ fleetTrips });
}
