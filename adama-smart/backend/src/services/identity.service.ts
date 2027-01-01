import type { Driver, Route, TransportCompany, Vehicle } from '../types/models';
import { createVehicleQrToken } from '../utils/security';

export function ensureVehicleIdentity(
  vehicle: Vehicle,
  routes: Route[],
  indexHint = 1
): boolean {
  let changed = false;
  if (!vehicle.startingStation) {
    vehicle.startingStation = 'Adama Main Station';
    changed = true;
  }
  const route =
    (vehicle.assignedRouteId && routes.find((r) => r.id === vehicle.assignedRouteId)) ||
    (vehicle.destination &&
      routes.find((r) => r.destination.toLowerCase() === vehicle.destination!.toLowerCase())) ||
    undefined;
  if (route) {
    if (vehicle.assignedRouteId !== route.id) {
      vehicle.assignedRouteId = route.id;
      changed = true;
    }
    if (vehicle.assignedRouteName !== route.name) {
      vehicle.assignedRouteName = route.name;
      changed = true;
    }
    if (vehicle.destination !== route.destination) {
      vehicle.destination = route.destination;
      changed = true;
    }
  } else if (vehicle.destination && !vehicle.assignedRouteName) {
    vehicle.assignedRouteName = `Adama → ${vehicle.destination}`;
    changed = true;
  }
  if (!vehicle.vehicleCode) {
    const prefix = vehicle.vehicleType === 'Minibus' ? 'ADM-MIN' : 'ADM-BUS';
    const plateTail =
      vehicle.registrationNumber.replace(/[^A-Z0-9]/gi, '').slice(-4).toUpperCase() ||
      String(indexHint).padStart(4, '0');
    vehicle.vehicleCode = `${prefix}-${plateTail}`;
    changed = true;
  }
  if (!vehicle.qrToken || !vehicle.qrToken.startsWith('VQR-')) {
    vehicle.qrToken = createVehicleQrToken();
    vehicle.qrVersion = vehicle.qrVersion || 1;
    vehicle.qrIssuedAt = vehicle.qrIssuedAt || vehicle.createdAt || new Date().toISOString();
    changed = true;
  }
  if (!vehicle.qrVersion || vehicle.qrVersion < 1) {
    vehicle.qrVersion = 1;
    changed = true;
  }
  if (!vehicle.qrIssuedAt) {
    vehicle.qrIssuedAt = vehicle.createdAt || new Date().toISOString();
    changed = true;
  }
  if (!Array.isArray(vehicle.revokedQrTokens)) {
    vehicle.revokedQrTokens = [];
    changed = true;
  }
  // Permanent QR code stores ONLY the opaque random cryptographic token (no plate or driver PII)
  if (vehicle.qrPayload !== vehicle.qrToken) {
    vehicle.qrPayload = vehicle.qrToken;
    changed = true;
  }
  return changed;
}

export function ensureRouteIdentity(route: Route, indexHint = 1): void {
  if (!route.destinationId) {
    const numMatch = /^rt-(\d+)$/.exec(route.id);
    const seq = numMatch ? Number(numMatch[1]) : indexHint;
    route.destinationId = `ADM-DST-${String(seq).padStart(3, '0')}`;
  }
  if (!route.startingStation) {
    route.startingStation = 'Adama Smart Station';
  }
  if (!route.region) {
    route.region =
      route.destination === 'Addis Ababa'
        ? 'Addis Ababa'
        : route.destination === 'Hawassa'
        ? 'Sidama'
        : 'Oromia';
  }
  if (!route.zone) {
    route.zone = route.destination;
  }
  if (!route.routeDescription) {
    route.routeDescription =
      route.intermediateStops.length > 0
        ? `Main highway corridor from Adama Smart Station via ${route.intermediateStops.join(', ')} to ${route.destination}.`
        : `Direct highway corridor from Adama Smart Station to ${route.destination}.`;
  }
  if (route.distanceVerified === undefined) {
    route.distanceVerified = true;
  }
  if (!route.distanceSource) {
    route.distanceSource = 'Ethiopian Roads Authority (ERA) Corridor Survey';
  }
  if (!route.distanceUpdatedAt) {
    route.distanceUpdatedAt = '2026-10-01T08:00:00.000Z';
  }
  if (!route.distanceUpdatedBy) {
    route.distanceUpdatedBy = 'Chaltu Feyisa (Station Admin)';
  }
  if (!Array.isArray(route.distanceHistory) || route.distanceHistory.length === 0) {
    route.distanceHistory = [
      {
        distanceKm: route.distanceKm,
        source: route.distanceSource,
        updatedBy: route.distanceUpdatedBy,
        updatedAt: route.distanceUpdatedAt,
        notes: 'Verified official highway route distance.',
      },
    ];
  }
}

export function ensureDriverBadge(
  driver: Driver,
  vehicles: Vehicle[],
  companies: TransportCompany[]
): void {
  if (driver.verificationStatus !== 'Verified') return;
  const assignedVehicle = vehicles.find((v) => v.id === driver.assignedVehicleId);
  const company = companies.find((c) => c.id === driver.companyId);
  if (!driver.badgeCode) {
    const cleanNumeric = driver.licenseNumber.replace(/[^0-9]/g, '').slice(-4) || driver.id.replace(/[^a-z0-9]/gi, '').slice(-4).toUpperCase();
    driver.badgeCode = `ADM-DRV-${cleanNumeric}`;
  }
  driver.badgeQrPayload = [
    'ADAMA-DRIVER-BADGE',
    driver.badgeCode,
    driver.id,
    assignedVehicle?.id || 'UNASSIGNED',
    assignedVehicle?.registrationNumber || 'UNASSIGNED',
    company?.code || 'ADM',
  ].join('|');
}
