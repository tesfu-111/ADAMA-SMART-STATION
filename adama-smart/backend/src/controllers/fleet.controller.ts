import crypto from 'crypto';
import type { Response } from 'express';
import { getDb, saveDb } from '../database';
import type { AuthedRequest } from '../middleware/auth';
import { appendAudit } from '../services/audit.service';
import { ensureDriverBadge, ensureVehicleIdentity } from '../services/identity.service';
import { runEscalationCheck } from '../services/sos.service';
import type { Vehicle, VerificationStatus } from '../types/models';
import { createVehicleQrToken, hashQrToken, sanitizeUser } from '../utils/security';
import { normalizePlate, normalizeVehicleLevel } from '../utils/vehicle';

export function getAdminOverview(req: AuthedRequest, res: Response) {
  const db = getDb();
  runEscalationCheck(db);
  const user = req.currentUser!;
  const isCompanyOnly = user.role === 'company_admin' && user.companyId;
  const vehicles = isCompanyOnly ? db.vehicles.filter((v) => v.companyId === user.companyId) : db.vehicles;
  const drivers = isCompanyOnly ? db.drivers.filter((d) => d.companyId === user.companyId) : db.drivers;
  const companies = isCompanyOnly ? db.companies.filter((c) => c.id === user.companyId) : db.companies;
  const schedules = isCompanyOnly ? db.schedules.filter((s) => s.companyId === user.companyId) : db.schedules;

  res.json({
    companies,
    vehicles,
    drivers,
    routes: db.routes,
    gates: db.gates,
    schedules,
    tickets: isCompanyOnly ? [] : db.tickets,
    queues: db.queues,
    tariffs: db.tariffs,
    facilities: db.facilities,
    announcements: db.announcements,
    lostFound: db.lostFound,
    settings: db.settings,
    users: user.role === 'super_admin' || user.role === 'station_admin' ? db.users.map(sanitizeUser) : [],
    auditLogs: user.role === 'super_admin' || user.role === 'station_admin' || user.role === 'city_police' ? db.auditLogs : [],
    vehicleGateLogs: isCompanyOnly ? db.vehicleGateLogs.filter((l) => l.companyId === user.companyId) : db.vehicleGateLogs,
  });
}

// Vehicles CRUD, Route Assignment, QR Generation & Verification
export function createVehicle(req: AuthedRequest, res: Response) {
  const db = getDb();
  const {
    registrationNumber,
    vehicleType,
    vehicleLevel,
    companyId,
    capacity,
    model,
    year,
    insurancePolicy,
    insuranceExpiry,
    startingStation,
    destination,
    assignedRouteId,
    driverId,
    driverName,
    driverPhone,
    driverLicenseNumber,
    driverLicenseExpiry,
  } = req.body || {};

  const targetCompanyId = req.currentUser!.role === 'company_admin' ? req.currentUser!.companyId : companyId;
  if (!registrationNumber || !targetCompanyId || !capacity || !model) {
    res.status(400).json({ error: 'Registration number, company, model, and capacity are required.' });
    return;
  }
  const cleanReg = String(registrationNumber).trim().toUpperCase();
  if (db.vehicles.some((v) => normalizePlate(v.registrationNumber) === normalizePlate(cleanReg))) {
    res.status(409).json({ error: 'A vehicle with this registration number already exists.' });
    return;
  }

  const matchedRoute =
    (assignedRouteId && db.routes.find((r) => r.id === assignedRouteId)) ||
    (destination &&
      db.routes.find((r) => r.destination.toLowerCase() === String(destination).trim().toLowerCase())) ||
    db.routes[0];

  const resolvedStart =
    typeof startingStation === 'string' && startingStation.trim()
      ? startingStation.trim()
      : matchedRoute?.origin === 'Adama'
      ? 'Adama Main Station'
      : matchedRoute?.origin || 'Adama Main Station';
  const resolvedDest =
    typeof destination === 'string' && destination.trim()
      ? destination.trim()
      : matchedRoute?.destination || 'Addis Ababa';
  const resolvedVehicleType = vehicleType || 'Minibus';
  const resolvedVehicleLevel =
    resolvedVehicleType === 'Minibus'
      ? normalizeVehicleLevel(vehicleLevel, resolvedVehicleType) || 2
      : undefined;

  const vehicle: Vehicle = {
    id: `veh-${crypto.randomUUID().slice(0, 8)}`,
    registrationNumber: cleanReg,
    vehicleType: resolvedVehicleType,
    vehicleLevel: resolvedVehicleLevel,
    companyId: targetCompanyId,
    capacity: Math.max(1, Math.min(80, Number(capacity))),
    model: String(model).trim(),
    year: Number(year) || 2025,
    startingStation: resolvedStart,
    destination: resolvedDest,
    assignedRouteId: matchedRoute?.id,
    assignedRouteName: matchedRoute?.name || `Adama → ${resolvedDest}`,
    insurancePolicy: String(insurancePolicy || 'PENDING-POLICY').trim(),
    insuranceExpiry: String(insuranceExpiry || '2027-01-01'),
    documentRef: `reg_${cleanReg.toLowerCase()}.pdf`,
    verificationStatus: (req.currentUser!.role === 'company_admin' ? 'Pending' : 'Verified') as VerificationStatus,
    stationPresenceStatus: 'Waiting to Enter',
    createdAt: new Date().toISOString(),
  };
  ensureVehicleIdentity(vehicle, db.routes, db.vehicles.length + 1);
  db.vehicles.unshift(vehicle);

  let linkedDriver: typeof db.drivers[number] | undefined;
  if (typeof driverId === 'string' && driverId.trim()) {
    const existingDriver = db.drivers.find((d) => d.id === driverId.trim());
    if (existingDriver) {
      existingDriver.assignedVehicleId = vehicle.id;
      ensureDriverBadge(existingDriver, db.vehicles, db.companies);
      linkedDriver = existingDriver;
    }
  } else if (typeof driverName === 'string' && driverName.trim() && typeof driverLicenseNumber === 'string' && driverLicenseNumber.trim()) {
    const newDriver = {
      id: `drv-${crypto.randomUUID().slice(0, 8)}`,
      fullName: driverName.trim(),
      phone: typeof driverPhone === 'string' && driverPhone.trim() ? driverPhone.trim() : '+251 911 000 000',
      licenseNumber: driverLicenseNumber.trim().toUpperCase(),
      licenseExpiry: typeof driverLicenseExpiry === 'string' && driverLicenseExpiry ? driverLicenseExpiry : '2028-06-01',
      companyId: targetCompanyId,
      assignedVehicleId: vehicle.id,
      verificationStatus: (req.currentUser!.role === 'company_admin' ? 'Pending' : 'Verified') as VerificationStatus,
      createdAt: new Date().toISOString(),
    };
    ensureDriverBadge(newDriver, db.vehicles, db.companies);
    db.drivers.unshift(newDriver);
    linkedDriver = newDriver;
  }

  appendAudit(
    db,
    { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
    'VEHICLE_REGISTERED',
    'Vehicle',
    vehicle.registrationNumber,
    `Registered ${vehicle.vehicleCode} (${vehicle.model}, ${vehicle.capacity} seats) on route ${vehicle.assignedRouteName}.`
  );
  saveDb(db);
  res.status(201).json({ vehicle, driver: linkedDriver });
}

export function updateVehicle(req: AuthedRequest, res: Response) {
  const db = getDb();
  const vehicle = db.vehicles.find((v) => v.id === req.params.id);
  if (!vehicle) {
    res.status(404).json({ error: 'Vehicle not found.' });
    return;
  }
  if (req.currentUser!.role === 'company_admin' && vehicle.companyId !== req.currentUser!.companyId) {
    res.status(403).json({ error: 'Cannot edit vehicles outside your transport company.' });
    return;
  }
  const { assignedRouteId, destination, startingStation, capacity, driverId, vehicleLevel } = req.body || {};
  if (typeof assignedRouteId === 'string' && assignedRouteId) {
    const rt = db.routes.find((r) => r.id === assignedRouteId);
    if (rt) {
      vehicle.assignedRouteId = rt.id;
      vehicle.assignedRouteName = rt.name;
      vehicle.destination = rt.destination;
    }
  }
  if (typeof destination === 'string' && destination.trim()) {
    vehicle.destination = destination.trim();
  }
  if (typeof startingStation === 'string' && startingStation.trim()) {
    vehicle.startingStation = startingStation.trim();
  }
  if (capacity !== undefined) {
    vehicle.capacity = Math.max(1, Math.min(80, Number(capacity)));
  }
  if (vehicle.vehicleType === 'Minibus' && vehicleLevel !== undefined) {
    const nextLevel = normalizeVehicleLevel(vehicleLevel, vehicle.vehicleType);
    if (nextLevel) vehicle.vehicleLevel = nextLevel;
  }
  // Preserve permanent cryptographic qrToken across route/capacity edits
  ensureVehicleIdentity(vehicle, db.routes);

  if (typeof driverId === 'string') {
    db.drivers.forEach((d) => {
      if (d.assignedVehicleId === vehicle.id && d.id !== driverId) {
        d.assignedVehicleId = undefined;
      }
    });
    if (driverId) {
      const targetDrv = db.drivers.find((d) => d.id === driverId);
      if (targetDrv) {
        targetDrv.assignedVehicleId = vehicle.id;
        ensureDriverBadge(targetDrv, db.vehicles, db.companies);
      }
    }
  }
  appendAudit(
    db,
    { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
    'VEHICLE_UPDATED',
    'Vehicle',
    vehicle.registrationNumber,
    `Updated route assignment to ${vehicle.assignedRouteName}.`
  );
  saveDb(db);
  res.json({ vehicle });
}

export function revokeVehicleQr(req: AuthedRequest, res: Response) {
  const db = getDb();
  const vehicle = db.vehicles.find((v) => v.id === req.params.id);
  if (!vehicle) {
    res.status(404).json({ error: 'Vehicle not found.' });
    return;
  }
  ensureVehicleIdentity(vehicle, db.routes);
  const reason =
    typeof req.body?.reason === 'string' && req.body.reason.trim().length >= 3
      ? req.body.reason.trim()
      : 'Lost or compromised QR card replaced by administrator';
  const nowIso = new Date().toISOString();
  const oldToken = vehicle.qrToken!;
  const oldVersion = vehicle.qrVersion || 1;
  if (!Array.isArray(vehicle.revokedQrTokens)) {
    vehicle.revokedQrTokens = [];
  }
  vehicle.revokedQrTokens.unshift({
    tokenHash: hashQrToken(oldToken),
    tokenPreview: `${oldToken.slice(0, 8)}...${oldToken.slice(-4)}`,
    version: oldVersion,
    revokedAt: nowIso,
    revokedBy: req.currentUser!.fullName,
    reason,
  });
  if (vehicle.revokedQrTokens.length > 25) {
    vehicle.revokedQrTokens.length = 25;
  }

  const newToken = createVehicleQrToken();
  vehicle.qrToken = newToken;
  vehicle.qrPayload = newToken;
  vehicle.qrVersion = oldVersion + 1;
  vehicle.qrIssuedAt = nowIso;

  appendAudit(
    db,
    { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
    'VEHICLE_QR_REVOKED_AND_REPLACED',
    'Vehicle',
    vehicle.registrationNumber,
    `Revoked QR v${oldVersion} (${reason}) and issued permanent QR v${vehicle.qrVersion} for ${vehicle.vehicleCode}.`
  );
  saveDb(db);
  res.json({
    vehicle,
    revokedVersion: oldVersion,
    newQrVersion: vehicle.qrVersion,
  });
}

export function verifyVehicle(req: AuthedRequest, res: Response) {
  const db = getDb();
  const vehicle = db.vehicles.find((v) => v.id === req.params.id);
  if (!vehicle) {
    res.status(404).json({ error: 'Vehicle not found.' });
    return;
  }
  const status = req.body?.verificationStatus as VerificationStatus;
  if (!['Pending', 'Verified', 'Rejected', 'Suspended'].includes(status)) {
    res.status(400).json({ error: 'Invalid verification status.' });
    return;
  }
  vehicle.verificationStatus = status;
  ensureVehicleIdentity(vehicle, db.routes);
  appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'VEHICLE_VERIFICATION_CHANGED', 'Vehicle', vehicle.registrationNumber, `Set to ${status}.`);
  saveDb(db);
  res.json({ vehicle });
}

// Drivers CRUD & Verification
export function createDriver(req: AuthedRequest, res: Response) {
  const db = getDb();
  const { fullName, phone, licenseNumber, licenseExpiry, companyId, assignedVehicleId } = req.body || {};
  const targetCompanyId = req.currentUser!.role === 'company_admin' ? req.currentUser!.companyId : companyId;
  if (!fullName || !phone || !licenseNumber || !targetCompanyId) {
    res.status(400).json({ error: 'Driver name, phone, license number, and company are required.' });
    return;
  }
  const driver = {
    id: `drv-${crypto.randomUUID().slice(0, 8)}`,
    fullName: String(fullName).trim(),
    phone: String(phone).trim(),
    licenseNumber: String(licenseNumber).trim().toUpperCase(),
    licenseExpiry: String(licenseExpiry || '2028-01-01'),
    companyId: targetCompanyId,
    assignedVehicleId: assignedVehicleId || undefined,
    verificationStatus: (req.currentUser!.role === 'company_admin' ? 'Pending' : 'Verified') as VerificationStatus,
    createdAt: new Date().toISOString(),
  };
  ensureDriverBadge(driver, db.vehicles, db.companies);
  db.drivers.unshift(driver);
  appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'DRIVER_REGISTERED', 'Driver', driver.licenseNumber, `Registered driver ${driver.fullName}.`);
  saveDb(db);
  res.status(201).json({ driver });
}

export function verifyDriver(req: AuthedRequest, res: Response) {
  const db = getDb();
  const driver = db.drivers.find((d) => d.id === req.params.id);
  if (!driver) {
    res.status(404).json({ error: 'Driver not found.' });
    return;
  }
  const status = req.body?.verificationStatus as VerificationStatus;
  if (!['Pending', 'Verified', 'Rejected', 'Suspended'].includes(status)) {
    res.status(400).json({ error: 'Invalid verification status.' });
    return;
  }
  driver.verificationStatus = status;
  if (status === 'Verified') {
    ensureDriverBadge(driver, db.vehicles, db.companies);
  } else {
    driver.badgeQrPayload = undefined;
  }
  appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'DRIVER_VERIFICATION_CHANGED', 'Driver', driver.fullName, `Set to ${status}.`);
  saveDb(db);
  res.json({ driver });
}

// Companies CRUD & Verification
export function createCompany(req: AuthedRequest, res: Response) {
  const db = getDb();
  const { name, code, licenseNumber, contactPhone, contactEmail } = req.body || {};
  if (!name || !code || !licenseNumber) {
    res.status(400).json({ error: 'Company name, code, and license number are required.' });
    return;
  }
  const company = {
    id: `cmp-${crypto.randomUUID().slice(0, 8)}`,
    name: String(name).trim(),
    code: String(code).trim().toUpperCase(),
    licenseNumber: String(licenseNumber).trim(),
    contactPhone: String(contactPhone || '+251 22 000 0000').trim(),
    contactEmail: String(contactEmail || 'ops@company-demo.et').trim(),
    verificationStatus: 'Verified' as VerificationStatus,
    assignedRouteIds: [],
    createdAt: new Date().toISOString(),
  };
  db.companies.unshift(company);
  appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'COMPANY_REGISTERED', 'Company', company.name, `Registered code ${company.code}.`);
  saveDb(db);
  res.status(201).json({ company });
}

export function verifyCompany(req: AuthedRequest, res: Response) {
  const db = getDb();
  const company = db.companies.find((c) => c.id === req.params.id);
  if (!company) {
    res.status(404).json({ error: 'Company not found.' });
    return;
  }
  const status = req.body?.verificationStatus as VerificationStatus;
  if (!['Pending', 'Verified', 'Rejected', 'Suspended'].includes(status)) {
    res.status(400).json({ error: 'Invalid status.' });
    return;
  }
  company.verificationStatus = status;
  appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'COMPANY_VERIFICATION_CHANGED', 'Company', company.name, `Set to ${status}.`);
  saveDb(db);
  res.json({ company });
}
