import crypto from 'crypto';
import type { Response } from 'express';
import { getDb, saveDb } from '../database';
import type { AuthedRequest } from '../middleware/auth';
import { appendAudit } from '../services/audit.service';
import { runEscalationCheck } from '../services/sos.service';
import type { DriverEmergencyAlert, SOSIncidentType, SOSStatus } from '../types/models';

export function createDriverSos(req: AuthedRequest, res: Response) {
  const db = getDb();
  const { tripId, incidentType, description, lat, lng, submittedVia } = req.body || {};
  const validTypes: SOSIncidentType[] = [
    'Robbery or theft on the road',
    'Vehicle hijacking or attempted hijacking',
    'Assault or physical attack',
    'Threats or intimidation',
    'Passenger or cargo theft',
    'Roadside emergency',
    'Other urgent safety incident',
  ];
  if (!validTypes.includes(incidentType)) {
    res.status(400).json({ error: 'Select a valid emergency incident type.' });
    return;
  }

  const driver =
    db.drivers.find((d) => d.id === req.currentUser!.driverId || d.userId === req.currentUser!.id) ||
    db.drivers[0];
  const schedule = db.schedules.find((s) => s.id === tripId) || db.schedules.find((s) => s.driverId === driver.id && s.status === 'In Transit') || db.schedules.find((s) => s.driverId === driver.id);
  if (!driver || !schedule) {
    res.status(400).json({ error: 'Active trip and driver profile required to trigger trip SOS.' });
    return;
  }

  const vehicle = db.vehicles.find((v) => v.id === schedule.vehicleId)!;
  const company = db.companies.find((c) => c.id === schedule.companyId)!;
  const route = db.routes.find((r) => r.id === schedule.routeId)!;
  const nowIso = new Date().toISOString();

  let gpsSnapshot: DriverEmergencyAlert['gpsSnapshot'];
  if (typeof lat === 'number' && typeof lng === 'number') {
    gpsSnapshot = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)), capturedAt: nowIso, isStale: false, ageMinutes: 0 };
  } else if (schedule.gps) {
    const ageMin = Math.round((Date.now() - new Date(schedule.gps.updatedAt).getTime()) / 60_000);
    gpsSnapshot = {
      lat: schedule.gps.lat,
      lng: schedule.gps.lng,
      capturedAt: schedule.gps.updatedAt,
      isStale: ageMin > 5,
      ageMinutes: Math.max(0, ageMin),
    };
  }

  const caseNumber = `SOS-2026-${String(db.sosAlerts.length + 42).padStart(4, '0')}`;
  const alert: DriverEmergencyAlert = {
    id: `sos-${crypto.randomUUID().slice(0, 8)}`,
    caseNumber,
    sourceType: 'driver_sos',
    driverId: driver.id,
    driverName: driver.fullName,
    driverPhone: driver.phone,
    vehicleId: vehicle.id,
    vehicleRegNumber: vehicle.registrationNumber,
    companyId: company.id,
    companyName: company.name,
    tripId: schedule.id,
    routeName: route.name,
    origin: route.origin,
    destination: route.destination,
    incidentType,
    description: typeof description === 'string' && description.trim() ? description.trim() : undefined,
    submittedVia: submittedVia === 'offline_retry' ? 'offline_retry' : 'online',
    gpsSnapshot,
    tripStatusAtIncident: schedule.status,
    status: 'Alert Sent',
    escalationLevel: 0,
    deliveryLogs: [
      { channel: 'Police Dashboard', recipient: 'Adama City Police Emergency Unit', status: 'Delivered', timestamp: nowIso },
      { channel: 'Station Emergency Desk', recipient: 'Adama Smart Station Control', status: 'Delivered', timestamp: nowIso },
      { channel: 'Push / Webhook', recipient: 'Authorized City Police Duty Officers', status: 'Delivered', timestamp: nowIso },
      { channel: 'SMS Gateway (Configured)', recipient: db.settings.smsEmergencyGatewayNumber || db.settings.cityPolicePhone, status: 'Pending Config', timestamp: nowIso },
    ],
    policeNotes: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  db.sosAlerts.unshift(alert);
  db.notifications.unshift({
    id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
    targetRole: 'city_police',
    title: `URGENT DRIVER SOS: ${caseNumber}`,
    message: `${driver.fullName} (${vehicle.registrationNumber}) on ${route.name}: ${incidentType}.`,
    category: 'SOS',
    read: false,
    createdAt: nowIso,
  });
  db.notifications.unshift({
    id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
    targetRole: 'station_admin',
    title: `Emergency Desk Alert: ${caseNumber}`,
    message: `Driver SOS submitted on ${route.name}. Routed to City Police.`,
    category: 'SOS',
    read: false,
    createdAt: nowIso,
  });
  appendAudit(
    db,
    { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
    'SOS_SUBMITTED',
    'DriverEmergencyAlert',
    caseNumber,
    `Driver SOS (${incidentType}) dispatched via ${alert.submittedVia} to City Police.`
  );
  saveDb(db);
  res.status(201).json({ alert });
}

// Passenger Emergency SOS (for passengers inside station or on transit)
export function createPassengerSos(req: AuthedRequest, res: Response) {
  const db = getDb();
  const {
    incidentType,
    description,
    reporterName,
    reporterPhone,
    vehicleRegNumber,
    gateNumber,
    lat,
    lng,
    submittedVia,
  } = req.body || {};
  const validTypes: SOSIncidentType[] = [
    'Robbery or theft on the road',
    'Vehicle hijacking or attempted hijacking',
    'Assault or physical attack',
    'Threats or intimidation',
    'Passenger or cargo theft',
    'Roadside emergency',
    'Other urgent safety incident',
  ];
  if (!validTypes.includes(incidentType)) {
    res.status(400).json({ error: 'Select a valid emergency incident type.' });
    return;
  }
  const cleanPhone = (typeof reporterPhone === 'string' && reporterPhone.trim()) || req.currentUser?.phone;
  if (!cleanPhone) {
    res.status(400).json({ error: 'A callback phone number is required for passenger emergency dispatch.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const cleanPlate = typeof vehicleRegNumber === 'string' && vehicleRegNumber.trim() ? vehicleRegNumber.trim().toUpperCase() : 'STATION-PREMISES';
  const matchedVeh = db.vehicles.find((v) => v.registrationNumber.toUpperCase() === cleanPlate);
  const matchedComp = matchedVeh ? db.companies.find((c) => c.id === matchedVeh.companyId) : undefined;
  const caseNumber = `SOS-PAX-${String(db.sosAlerts.length + 42).padStart(4, '0')}`;

  const gpsSnapshot: DriverEmergencyAlert['gpsSnapshot'] =
    typeof lat === 'number' && typeof lng === 'number'
      ? { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)), capturedAt: nowIso, isStale: false, ageMinutes: 0 }
      : undefined;

  const alert: DriverEmergencyAlert = {
    id: `sos-${crypto.randomUUID().slice(0, 8)}`,
    caseNumber,
    sourceType: 'passenger_sos',
    driverId: 'passenger-report',
    driverName: (typeof reporterName === 'string' && reporterName.trim()) || req.currentUser?.fullName || 'Passenger Emergency Caller',
    driverPhone: cleanPhone,
    vehicleId: matchedVeh?.id || 'none',
    vehicleRegNumber: cleanPlate,
    companyId: matchedComp?.id || 'station',
    companyName: matchedComp?.name || 'Adama Smart Station Premises',
    tripId: 'passenger-sos',
    routeName: gateNumber ? `Station Gate ${gateNumber}` : 'Adama Smart Station / Corridor',
    origin: 'Adama',
    destination: 'Emergency Response',
    gateNumber: typeof gateNumber === 'string' && gateNumber.trim() ? gateNumber.trim() : undefined,
    incidentType,
    description: typeof description === 'string' && description.trim() ? description.trim() : undefined,
    submittedVia: submittedVia === 'offline_retry' ? 'offline_retry' : 'online',
    gpsSnapshot,
    tripStatusAtIncident: 'Boarding',
    status: 'Alert Sent',
    escalationLevel: 0,
    deliveryLogs: [
      { channel: 'Police Dashboard', recipient: 'Adama City Police Emergency Unit', status: 'Delivered', timestamp: nowIso },
      { channel: 'Station Emergency Desk', recipient: 'Adama Smart Station Control', status: 'Delivered', timestamp: nowIso },
      { channel: 'SMS Gateway (Configured)', recipient: db.settings.smsEmergencyGatewayNumber || db.settings.cityPolicePhone, status: 'Pending Config', timestamp: nowIso },
    ],
    policeNotes: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  db.sosAlerts.unshift(alert);
  db.notifications.unshift({
    id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
    targetRole: 'city_police',
    title: `PASSENGER EMERGENCY: ${caseNumber}`,
    message: `${alert.driverName} (${cleanPlate}) reported: ${incidentType}.`,
    category: 'SOS',
    read: false,
    createdAt: nowIso,
  });
  appendAudit(
    db,
    { id: req.currentUser?.id || 'guest', name: alert.driverName, role: req.currentUser?.role || 'passenger' },
    'PASSENGER_SOS_SUBMITTED',
    'DriverEmergencyAlert',
    caseNumber,
    `Passenger SOS (${incidentType}) dispatched via ${alert.submittedVia}.`
  );
  saveDb(db);
  res.status(201).json({ alert });
}

// Strictly restricted: only City Police, Super Admin, and Station Emergency Desk (Transport Companies & Passengers blocked)
export function listSosAlerts(req: AuthedRequest, res: Response) {
  const db = getDb();
  runEscalationCheck(db);
  appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'SOS_INBOX_VIEWED', 'DriverEmergencyAlert', 'ALL', 'Accessed emergency SOS dashboard.');
  saveDb(db);
  res.json({ alerts: db.sosAlerts, escalationMinutes: db.settings.sosEscalationMinutes });
}

export function handleSosAction(req: AuthedRequest, res: Response) {
  const db = getDb();
  const alert = db.sosAlerts.find((a) => a.id === req.params.id);
  if (!alert) {
    res.status(404).json({ error: 'Emergency alert not found.' });
    return;
  }
  const { action, status, note, assignedOfficer, cancellationReason, outcome } = req.body || {};
  const user = req.currentUser!;
  const nowIso = new Date().toISOString();

  if (user.role === 'driver') {
    // Driver can only mark safe false alarm with mandatory reason on their own SOS
    if (action !== 'cancel_false_alarm' || (user.driverId && alert.driverId !== user.driverId)) {
      res.status(403).json({ error: 'Drivers may only submit a cancellation reason for their own SOS.' });
      return;
    }
    if (typeof cancellationReason !== 'string' || cancellationReason.trim().length < 4) {
      res.status(400).json({ error: 'A clear cancellation reason is required for the audit trail.' });
      return;
    }
    alert.status = 'False Alarm / Cancelled';
    alert.cancellationReason = cancellationReason.trim();
    alert.updatedAt = nowIso;
    appendAudit(db, { id: user.id, name: user.fullName, role: user.role }, 'SOS_CANCELLED_FALSE_ALARM', 'DriverEmergencyAlert', alert.caseNumber, `Reason: ${alert.cancellationReason}`);
    saveDb(db);
    res.json({ alert });
    return;
  }

  if (action === 'escalate') {
    alert.escalationLevel += 1;
    alert.escalatedAt = nowIso;
    alert.updatedAt = nowIso;
    alert.deliveryLogs.push({
      channel: 'Police Dashboard',
      recipient: `Escalation Level ${alert.escalationLevel} — Regional Command & Station Emergency Desk`,
      status: 'Escalated',
      timestamp: nowIso,
    });
    appendAudit(db, { id: user.id, name: user.fullName, role: user.role }, 'SOS_MANUAL_ESCALATED', 'DriverEmergencyAlert', alert.caseNumber, `Escalated to level ${alert.escalationLevel}.`);
    saveDb(db);
    res.json({ alert });
    return;
  }

  // Police status updates & notes
  if (user.role === 'station_admin') {
    res.status(403).json({ error: 'Only authorized City Police or Super Admin officers may modify police response status or investigation notes.' });
    return;
  }

  if (action === 'acknowledge') {
    alert.status = 'Acknowledged by Police';
    alert.acknowledgedBy = user.fullName;
    alert.acknowledgedAt = nowIso;
    alert.assignedOfficer = alert.assignedOfficer || user.fullName;
  }
  if (status) {
    const allowed: SOSStatus[] = ['SOS Submitted', 'Alert Sent', 'Acknowledged by Police', 'Response in Progress', 'Resolved', 'False Alarm / Cancelled'];
    if (!allowed.includes(status)) {
      res.status(400).json({ error: 'Invalid SOS status.' });
      return;
    }
    if (status === 'False Alarm / Cancelled' && (typeof cancellationReason !== 'string' || cancellationReason.trim().length < 4)) {
      res.status(400).json({ error: 'Cancellation requires an audit reason.' });
      return;
    }
    alert.status = status;
    if (cancellationReason) alert.cancellationReason = String(cancellationReason).trim();
  }
  if (typeof assignedOfficer === 'string' && assignedOfficer.trim()) {
    alert.assignedOfficer = assignedOfficer.trim();
  }
  if (typeof note === 'string' && note.trim()) {
    alert.policeNotes.unshift({ author: user.fullName, note: note.trim(), createdAt: nowIso });
  }
  if (typeof outcome === 'string' && outcome.trim()) {
    alert.outcome = outcome.trim();
  }
  alert.updatedAt = nowIso;

  db.notifications.unshift({
    id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
    targetRole: 'driver',
    title: `SOS Update: ${alert.caseNumber}`,
    message: `City Police updated status to: ${alert.status}.`,
    category: 'SOS',
    read: false,
    createdAt: nowIso,
  });
  appendAudit(db, { id: user.id, name: user.fullName, role: user.role }, 'SOS_UPDATED', 'DriverEmergencyAlert', alert.caseNumber, `Status: ${alert.status}${note ? ' · Note recorded' : ''}`);
  saveDb(db);
  res.json({ alert });
}
