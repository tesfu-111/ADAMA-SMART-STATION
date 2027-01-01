import crypto from 'crypto';
import type { Request, Response } from 'express';
import { getDb, saveDb } from '../database';
import type { AuthedRequest } from '../middleware/auth';
import { appendAudit } from '../services/audit.service';
import { calculateRoadRouteDistance } from '../services/distance.service';
import { ensureRouteIdentity, ensureVehicleIdentity } from '../services/identity.service';
import { broadcastPublicStationUpdate } from '../services/realtime.service';
import { findMatchingTariff } from '../services/tariffs.service';
import type { DestinationTariffOverviewBundle } from '../types/api';
import type { GateStatus, Route, Tariff, TariffServiceType, VehicleLevel } from '../types/models';
import { intervalsOverlap, normalizeVehicleLevel } from '../utils/vehicle';

// Destination, Road Distance & Official Tariff Management Endpoints
export function listDestinations(req: Request, res: Response) {
  const db = getDb();
  const includeSuspended = req.query.includeSuspended === '1';
  const routes = includeSuspended ? db.routes : db.routes.filter((r) => r.status === 'Active');
  const items = routes.map((rt) => {
    const routeTariffs = db.tariffs.filter((t) => t.routeId === rt.id);
    const routeVehicles = db.vehicles.filter(
      (v) =>
        v.verificationStatus === 'Verified' &&
        (v.assignedRouteId === rt.id || v.destination?.toLowerCase() === rt.destination.toLowerCase())
    );
    const upcomingSchedules = db.schedules
      .filter((s) => s.published && s.routeId === rt.id && s.status !== 'Cancelled' && s.status !== 'Arrived')
      .map((s) => ({
        id: s.id,
        departureTime: s.departureTime,
        officialFareEtb: s.officialFareEtb,
        status: s.status,
        gateNumber: db.gates.find((g) => g.id === s.gateId)?.gateNumber || 'TBD',
        vehicleRegNumber: db.vehicles.find((v) => v.id === s.vehicleId)?.registrationNumber,
        vehicleType: db.vehicles.find((v) => v.id === s.vehicleId)?.vehicleType,
        companyName: db.companies.find((c) => c.id === s.companyId)?.name,
      }));
    return {
      ...rt,
      tariffs: routeTariffs,
      availableVehicleCount: routeVehicles.length,
      insideStationVehicleCount: routeVehicles.filter((v) => v.stationPresenceStatus === 'Inside Station').length,
      upcomingSchedules,
    };
  });
  res.json({
    destinations: items,
    tariffs: db.tariffs.filter((t) => routes.some((r) => r.id === t.routeId)),
    fareHistory: db.fareHistory.slice(0, 40),
  });
}

export function getTariffOverview(_req: Request, res: Response) {
  const db = getDb();
  const payload: DestinationTariffOverviewBundle = {
    destinations: db.routes,
    tariffs: db.tariffs,
    fareHistory: db.fareHistory,
    vehicles: db.vehicles,
    schedules: db.schedules,
    companies: db.companies,
    fareComplaints: db.reports.filter((r) => r.type === 'tariff_violation'),
  };
  res.json(payload);
}

export async function calculateDistance(req: AuthedRequest, res: Response) {
  const db = getDb();
  const { destination, lat, lng } = req.body || {};
  if (typeof destination !== 'string' || !destination.trim()) {
    res.status(400).json({ error: 'Destination city name is required to calculate road distance.' });
    return;
  }
  try {
    const result = await calculateRoadRouteDistance(destination, lat, lng, db.routes);
    res.json(result);
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Unable to calculate road distance.' });
  }
}

// Routes & Destinations CRUD
export function createRoute(req: AuthedRequest, res: Response) {
  const db = getDb();
  const {
    destinationId,
    origin,
    startingStation,
    destination,
    region,
    zone,
    routeDescription,
    intermediateStops,
    estimatedDurationMin,
    distanceKm,
    distanceSource,
    distanceVerified,
    distanceNotes,
    lat,
    lng,
    status,
    initialFareEtb,
    vehicleType,
    vehicleLevel,
    serviceType,
    authorityRef,
  } = req.body || {};

  if (!destination || !String(destination).trim()) {
    res.status(400).json({ error: 'Destination name is required.' });
    return;
  }

  const cleanOrigin = String(origin || 'Adama').trim() || 'Adama';
  const cleanDest = String(destination).trim();
  const cleanStart = String(startingStation || 'Adama Smart Station').trim() || 'Adama Smart Station';
  const cleanDistKm = Math.max(1, Number(distanceKm) || 80);
  const cleanDurationMin = Math.max(15, Number(estimatedDurationMin) || Math.round(cleanDistKm * 1.1));
  const nowIso = new Date().toISOString();
  const cleanSource = String(distanceSource || 'Station Admin Verified Highway Distance').trim();
  const actorLabel = `${req.currentUser!.fullName} (${req.currentUser!.role.replace('_', ' ')})`;

  const route: Route = {
    id: `rt-${crypto.randomUUID().slice(0, 8)}`,
    destinationId: typeof destinationId === 'string' && destinationId.trim() ? destinationId.trim().toUpperCase() : undefined,
    name: `${cleanOrigin} → ${cleanDest}`,
    origin: cleanOrigin,
    startingStation: cleanStart,
    destination: cleanDest,
    region: typeof region === 'string' && region.trim() ? region.trim() : 'Oromia',
    zone: typeof zone === 'string' && zone.trim() ? zone.trim() : cleanDest,
    routeDescription:
      typeof routeDescription === 'string' && routeDescription.trim()
        ? routeDescription.trim()
        : undefined,
    intermediateStops: Array.isArray(intermediateStops)
      ? intermediateStops.map((s) => String(s).trim()).filter(Boolean)
      : String(intermediateStops || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
    estimatedDurationMin: cleanDurationMin,
    distanceKm: cleanDistKm,
    distanceVerified: typeof distanceVerified === 'boolean' ? distanceVerified : true,
    distanceSource: cleanSource,
    distanceUpdatedAt: nowIso,
    distanceUpdatedBy: actorLabel,
    distanceHistory: [
      {
        distanceKm: cleanDistKm,
        source: cleanSource,
        updatedBy: actorLabel,
        updatedAt: nowIso,
        notes: typeof distanceNotes === 'string' && distanceNotes.trim() ? distanceNotes.trim() : 'Initial registered road distance.',
      },
    ],
    lat: Number.isFinite(Number(lat)) ? Number(lat) : undefined,
    lng: Number.isFinite(Number(lng)) ? Number(lng) : undefined,
    status: status === 'Suspended' ? 'Suspended' : 'Active',
  };
  ensureRouteIdentity(route, db.routes.length + 1);
  db.routes.push(route);

  let createdTariff: Tariff | undefined;
  if (initialFareEtb !== undefined && Number(initialFareEtb) > 0) {
    const resolvedFare = Number(initialFareEtb);
    const resolvedVehicleType = String(vehicleType || 'Minibus').trim() || 'Minibus';
    const resolvedVehicleLevel =
      resolvedVehicleType === 'Minibus'
        ? normalizeVehicleLevel(vehicleLevel, resolvedVehicleType) || 1
        : undefined;
    const resolvedServiceType: TariffServiceType =
      serviceType && ['Standard', 'Express', 'VIP', 'Short-Distance Shuttle'].includes(serviceType)
        ? serviceType
        : 'Standard';
    const resolvedAuthRef = String(authorityRef || `OTB-DIR-${new Date().getFullYear()}-${String(db.tariffs.length + 1).padStart(2, '0')}`).trim();
    const effectiveDate = nowIso.slice(0, 10);

    createdTariff = {
      id: `trf-${crypto.randomUUID().slice(0, 8)}`,
      routeId: route.id,
      vehicleType: resolvedVehicleType,
      vehicleLevel: resolvedVehicleLevel,
      serviceType: resolvedServiceType,
      officialFareEtb: resolvedFare,
      effectiveDate,
      authorityRef: resolvedAuthRef,
      updatedByName: req.currentUser!.fullName,
      notes: 'Initial official passenger tariff registered with destination.',
      previousTariffRecords: [],
      updatedAt: nowIso,
    };
    db.tariffs.push(createdTariff);
    db.fareHistory.unshift({
      id: `fhr-${crypto.randomUUID().slice(0, 8)}`,
      routeId: route.id,
      routeName: route.name,
      vehicleType: resolvedVehicleType,
      vehicleLevel: resolvedVehicleLevel,
      serviceType: resolvedServiceType,
      newFareEtb: resolvedFare,
      effectiveDate,
      authorityRef: resolvedAuthRef,
      approvedByName: req.currentUser!.fullName,
      approvedByRole: req.currentUser!.role,
      approvalNotes: createdTariff.notes,
      recordedAt: nowIso,
    });
  }

  appendAudit(
    db,
    { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
    'ROUTE_CREATED',
    'Route',
    `${route.destinationId} (${route.name})`,
    `${route.distanceKm} km · ${route.region}/${route.zone}`
  );
  saveDb(db);
  broadcastPublicStationUpdate(db);
  res.status(201).json({ route, tariff: createdTariff });
}

export function updateRoute(req: AuthedRequest, res: Response) {
  const db = getDb();
  const route = db.routes.find((r) => r.id === req.params.id);
  if (!route) {
    res.status(404).json({ error: 'Destination route not found.' });
    return;
  }

  const {
    destination,
    origin,
    startingStation,
    region,
    zone,
    routeDescription,
    intermediateStops,
    estimatedDurationMin,
    distanceKm,
    distanceSource,
    distanceVerified,
    distanceNotes,
    lat,
    lng,
    status,
  } = req.body || {};

  const nowIso = new Date().toISOString();
  const actorLabel = `${req.currentUser!.fullName} (${req.currentUser!.role.replace('_', ' ')})`;

  if (typeof origin === 'string' && origin.trim()) route.origin = origin.trim();
  if (typeof destination === 'string' && destination.trim()) route.destination = destination.trim();
  if (typeof startingStation === 'string' && startingStation.trim()) route.startingStation = startingStation.trim();
  if (typeof region === 'string' && region.trim()) route.region = region.trim();
  if (typeof zone === 'string' && zone.trim()) route.zone = zone.trim();
  if (typeof routeDescription === 'string') route.routeDescription = routeDescription.trim();
  if (intermediateStops !== undefined) {
    route.intermediateStops = Array.isArray(intermediateStops)
      ? intermediateStops.map((s) => String(s).trim()).filter(Boolean)
      : String(intermediateStops)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
  }
  if (estimatedDurationMin !== undefined && Number(estimatedDurationMin) > 0) {
    route.estimatedDurationMin = Math.max(15, Number(estimatedDurationMin));
  }
  if (Number.isFinite(Number(lat))) route.lat = Number(lat);
  if (Number.isFinite(Number(lng))) route.lng = Number(lng);
  if (status === 'Active' || status === 'Suspended') {
    route.status = status;
  }
  route.name = `${route.origin} → ${route.destination}`;

  const distanceChanged =
    (distanceKm !== undefined && Number(distanceKm) > 0 && Number(distanceKm) !== route.distanceKm) ||
    (typeof distanceSource === 'string' && distanceSource.trim() && distanceSource.trim() !== route.distanceSource) ||
    (typeof distanceVerified === 'boolean' && distanceVerified !== route.distanceVerified);

  if (distanceKm !== undefined && Number(distanceKm) > 0) {
    route.distanceKm = Math.round(Number(distanceKm) * 10) / 10;
  }
  if (typeof distanceSource === 'string' && distanceSource.trim()) {
    route.distanceSource = distanceSource.trim();
  }
  if (typeof distanceVerified === 'boolean') {
    route.distanceVerified = distanceVerified;
  }

  if (distanceChanged) {
    route.distanceUpdatedAt = nowIso;
    route.distanceUpdatedBy = actorLabel;
    if (!Array.isArray(route.distanceHistory)) route.distanceHistory = [];
    route.distanceHistory.unshift({
      distanceKm: route.distanceKm,
      source: route.distanceSource || 'Station Admin Verification',
      updatedBy: actorLabel,
      updatedAt: nowIso,
      notes: typeof distanceNotes === 'string' && distanceNotes.trim() ? distanceNotes.trim() : 'Road distance verified/updated by station administrator.',
    });
  }

  ensureRouteIdentity(route);

  // Automatically cascade route naming/destination to assigned vehicles & refresh vehicle QR payloads
  db.vehicles.forEach((v) => {
    if (v.assignedRouteId === route.id) {
      v.assignedRouteName = route.name;
      v.destination = route.destination;
      v.qrPayload = undefined;
      ensureVehicleIdentity(v, db.routes);
    }
  });

  appendAudit(
    db,
    { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
    'ROUTE_UPDATED',
    'Route',
    `${route.destinationId} (${route.name})`,
    `Status: ${route.status} · ${route.distanceKm} km · Verified: ${route.distanceVerified}`
  );
  saveDb(db);
  broadcastPublicStationUpdate(db);
  res.json({ route });
}

// Schedules CRUD with REAL conflict prevention (vehicle overlap, driver overlap, gate overlap, capacity)
export function createSchedule(req: AuthedRequest, res: Response) {
  const db = getDb();
  const { routeId, vehicleId, driverId, gateId, departureTime, officialFareEtb, totalSeats } = req.body || {};
  const route = db.routes.find((r) => r.id === routeId);
  const vehicle = db.vehicles.find((v) => v.id === vehicleId);
  const driver = db.drivers.find((d) => d.id === driverId);
  const gate = db.gates.find((g) => g.id === gateId);

  if (!route || !vehicle || !driver || !gate || !departureTime) {
    res.status(400).json({ error: 'Route, vehicle, driver, gate, and departure time are required.' });
    return;
  }
  if (route.status === 'Suspended') {
    res.status(400).json({ error: `Destination route ${route.name} is currently deactivated/suspended.` });
    return;
  }
  if (vehicle.verificationStatus !== 'Verified' || driver.verificationStatus !== 'Verified') {
    res.status(400).json({ error: 'Only Verified vehicles and Verified drivers may be scheduled.' });
    return;
  }
  if (gate.status === 'Maintenance') {
    res.status(400).json({ error: `${gate.gateNumber} is currently under Maintenance.` });
    return;
  }

  const depIso = new Date(departureTime).toISOString();
  const arrIso = new Date(new Date(departureTime).getTime() + route.estimatedDurationMin * 60_000).toISOString();
  const seats = Number(totalSeats) || vehicle.capacity;
  if (seats > vehicle.capacity) {
    res.status(400).json({ error: `Requested seats (${seats}) exceeds registered vehicle capacity (${vehicle.capacity}).` });
    return;
  }

  const activeSchedules = db.schedules.filter((s) => s.status !== 'Cancelled' && s.status !== 'Arrived');
  if (activeSchedules.some((s) => s.vehicleId === vehicle.id && intervalsOverlap(s.departureTime, s.expectedArrivalTime, depIso, arrIso))) {
    res.status(409).json({ error: `Schedule conflict: Vehicle ${vehicle.registrationNumber} is already assigned to an overlapping trip.` });
    return;
  }
  if (activeSchedules.some((s) => s.driverId === driver.id && intervalsOverlap(s.departureTime, s.expectedArrivalTime, depIso, arrIso))) {
    res.status(409).json({ error: `Schedule conflict: Driver ${driver.fullName} is already assigned to an overlapping trip.` });
    return;
  }
  // Prevent conflicting gate departures within a 45-minute boarding window
  const gateWindowStart = new Date(new Date(depIso).getTime() - 45 * 60_000).toISOString();
  const gateWindowEnd = new Date(new Date(depIso).getTime() + 20 * 60_000).toISOString();
  if (
    activeSchedules.some(
      (s) =>
        s.gateId === gate.id &&
        intervalsOverlap(
          new Date(new Date(s.departureTime).getTime() - 45 * 60_000).toISOString(),
          new Date(new Date(s.departureTime).getTime() + 20 * 60_000).toISOString(),
          gateWindowStart,
          gateWindowEnd
        )
    )
  ) {
    res.status(409).json({ error: `Gate conflict: ${gate.gateNumber} already has a departure within 45 minutes of this time.` });
    return;
  }

  const matchingTariff = findMatchingTariff(
    db.tariffs,
    route.id,
    vehicle.vehicleType,
    vehicle.vehicleLevel
  );
  const resolvedFare = Number(officialFareEtb) > 0 ? Number(officialFareEtb) : matchingTariff?.officialFareEtb || 180;

  const schedule = {
    id: `sch-${crypto.randomUUID().slice(0, 8)}`,
    routeId: route.id,
    companyId: vehicle.companyId,
    vehicleId: vehicle.id,
    driverId: driver.id,
    gateId: gate.id,
    departureTime: depIso,
    expectedArrivalTime: arrIso,
    officialFareEtb: resolvedFare,
    totalSeats: seats,
    reservedSeats: [],
    status: 'Scheduled' as const,
    published: true,
  };

  db.schedules.push(schedule);
  if (gate.status === 'Available') {
    gate.status = 'Assigned';
    gate.currentScheduleId = schedule.id;
  }
  appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'SCHEDULE_CREATED', 'Schedule', schedule.id, `${route.name} at ${gate.gateNumber}.`);
  saveDb(db);
  broadcastPublicStationUpdate(db);
  res.status(201).json({ schedule });
}

// Gate Management
export function updateGate(req: AuthedRequest, res: Response) {
  const db = getDb();
  const gate = db.gates.find((g) => g.id === req.params.id);
  if (!gate) {
    res.status(404).json({ error: 'Gate not found.' });
    return;
  }
  const valid: GateStatus[] = ['Available', 'Assigned', 'Boarding', 'Boarding Closed', 'Maintenance'];
  if (valid.includes(req.body?.status)) {
    gate.status = req.body.status;
    if (gate.status === 'Available' || gate.status === 'Maintenance') {
      gate.currentScheduleId = undefined;
    }
  }
  appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'GATE_UPDATED', 'Gate', gate.gateNumber, `Status changed to ${gate.status}.`);
  saveDb(db);
  res.json({ gate });
}

// Official Tariff Management (Strictly Station Admin & Super Admin only — drivers & passengers blocked with 403)
export function createTariff(req: AuthedRequest, res: Response) {
  const db = getDb();
  const { routeId, vehicleType, vehicleLevel, serviceType, officialFareEtb, effectiveDate, authorityRef, notes, syncSchedules } = req.body || {};
  if (!routeId || !officialFareEtb || !authorityRef) {
    res.status(400).json({ error: 'Destination route, official fare (ETB), and authority directive reference are required.' });
    return;
  }
  const route = db.routes.find((r) => r.id === routeId);
  if (!route) {
    res.status(404).json({ error: 'Destination route not found.' });
    return;
  }
  const resolvedFare = Number(officialFareEtb);
  if (!Number.isFinite(resolvedFare) || resolvedFare <= 0) {
    res.status(400).json({ error: 'Official passenger fare must be a positive ETB amount.' });
    return;
  }
  const resolvedVehicleType = String(vehicleType || 'Coach Bus').trim() || 'Coach Bus';
  const resolvedVehicleLevel: VehicleLevel | undefined =
    resolvedVehicleType === 'Minibus'
      ? normalizeVehicleLevel(vehicleLevel, resolvedVehicleType) || 1
      : undefined;
  const validServiceTypes: TariffServiceType[] = ['Standard', 'Express', 'VIP', 'Short-Distance Shuttle'];
  const resolvedServiceType: TariffServiceType = validServiceTypes.includes(serviceType) ? serviceType : 'Standard';
  const resolvedEffectiveDate = String(effectiveDate || new Date().toISOString().slice(0, 10)).trim();
  const resolvedAuthorityRef = String(authorityRef).trim();
  const nowIso = new Date().toISOString();

  const existing = db.tariffs.find(
    (t) =>
      t.routeId === routeId &&
      t.vehicleType === resolvedVehicleType &&
      (resolvedVehicleType !== 'Minibus' || t.vehicleLevel === resolvedVehicleLevel) &&
      (t.serviceType || 'Standard') === resolvedServiceType
  );

  let syncedCount = 0;
  const shouldSyncSchedules = syncSchedules !== false && resolvedServiceType === 'Standard';
  if (shouldSyncSchedules) {
    db.schedules.forEach((sch) => {
      if (sch.routeId === routeId && (sch.status === 'Scheduled' || sch.status === 'Boarding')) {
        const veh = db.vehicles.find((v) => v.id === sch.vehicleId);
        if (
          !veh ||
          (veh.vehicleType === resolvedVehicleType &&
            (resolvedVehicleType !== 'Minibus' || (veh.vehicleLevel || 2) === resolvedVehicleLevel))
        ) {
          sch.officialFareEtb = resolvedFare;
          syncedCount += 1;
        }
      }
    });
  }

  const levelLabel = resolvedVehicleLevel ? ` · Level ${resolvedVehicleLevel}` : '';

  if (existing) {
    const prevFare = existing.officialFareEtb;
    if (!Array.isArray(existing.previousTariffRecords)) {
      existing.previousTariffRecords = [];
    }
    existing.previousTariffRecords.unshift({
      officialFareEtb: prevFare,
      effectiveDate: existing.effectiveDate,
      authorityRef: existing.authorityRef,
      updatedByName: existing.updatedByName,
      recordedAt: existing.updatedAt || nowIso,
      notes: existing.notes,
    });
    existing.previousFareEtb = prevFare;
    existing.officialFareEtb = resolvedFare;
    existing.vehicleLevel = resolvedVehicleLevel;
    existing.effectiveDate = resolvedEffectiveDate;
    existing.authorityRef = resolvedAuthorityRef;
    existing.serviceType = resolvedServiceType;
    existing.updatedByName = req.currentUser!.fullName;
    existing.notes = notes ? String(notes).trim() : existing.notes;
    existing.updatedAt = nowIso;

    db.fareHistory.unshift({
      id: `fhr-${crypto.randomUUID().slice(0, 8)}`,
      routeId,
      routeName: route.name,
      vehicleType: resolvedVehicleType,
      vehicleLevel: resolvedVehicleLevel,
      serviceType: resolvedServiceType,
      previousFareEtb: prevFare,
      newFareEtb: resolvedFare,
      effectiveDate: resolvedEffectiveDate,
      authorityRef: resolvedAuthorityRef,
      approvedByName: req.currentUser!.fullName,
      approvedByRole: req.currentUser!.role,
      approvalNotes: existing.notes,
      recordedAt: nowIso,
    });
    appendAudit(
      db,
      { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
      'TARIFF_UPDATED',
      'Tariff',
      existing.id,
      `Updated ${route.name} (${resolvedVehicleType}${levelLabel} · ${resolvedServiceType}) from ${prevFare} to ${existing.officialFareEtb} ETB (${existing.authorityRef}).`
    );
    saveDb(db);
    broadcastPublicStationUpdate(db);
    res.json({ tariff: existing, syncedSchedulesCount: syncedCount });
    return;
  }

  const tariff: Tariff = {
    id: `trf-${crypto.randomUUID().slice(0, 8)}`,
    routeId,
    vehicleType: resolvedVehicleType,
    vehicleLevel: resolvedVehicleLevel,
    serviceType: resolvedServiceType,
    officialFareEtb: resolvedFare,
    effectiveDate: resolvedEffectiveDate,
    authorityRef: resolvedAuthorityRef,
    updatedByName: req.currentUser!.fullName,
    notes: notes ? String(notes).trim() : undefined,
    previousTariffRecords: [],
    updatedAt: nowIso,
  };
  db.tariffs.push(tariff);
  db.fareHistory.unshift({
    id: `fhr-${crypto.randomUUID().slice(0, 8)}`,
    routeId,
    routeName: route.name,
    vehicleType: resolvedVehicleType,
    vehicleLevel: resolvedVehicleLevel,
    serviceType: resolvedServiceType,
    newFareEtb: resolvedFare,
    effectiveDate: resolvedEffectiveDate,
    authorityRef: resolvedAuthorityRef,
    approvedByName: req.currentUser!.fullName,
    approvedByRole: req.currentUser!.role,
    approvalNotes: tariff.notes,
    recordedAt: nowIso,
  });
  appendAudit(
    db,
    { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role },
    'TARIFF_CREATED',
    'Tariff',
    tariff.id,
    `Published ${route.name} (${resolvedVehicleType}${levelLabel} · ${resolvedServiceType}) ${tariff.officialFareEtb} ETB.`
  );
  saveDb(db);
  broadcastPublicStationUpdate(db);
  res.status(201).json({ tariff, syncedSchedulesCount: syncedCount });
}
