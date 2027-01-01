import { ensureDriverBadge, ensureVehicleIdentity } from './identity.service';
import type { GateDashboardBundle, GateDestinationGroup, GatePeriodReport, GateVehicleSummary } from '../types/api';
import type { StationDatabase } from '../types/database';
import type { GateSecurityAttempt, Vehicle, VehicleGateLog } from '../types/models';
import { sanitizeScannerDevice } from '../utils/security';

export function buildGatePeriodReport(
  period: 'daily' | 'weekly' | 'monthly',
  logs: VehicleGateLog[],
  attempts: GateSecurityAttempt[],
  vehicles: Vehicle[]
): GatePeriodReport {
  const now = Date.now();
  const days = period === 'daily' ? 1 : period === 'weekly' ? 7 : 30;
  const cutoffMs = now - days * 24 * 60 * 60_000;
  const periodLogs = logs.filter((l) => {
    const ts = new Date(l.timestamp).getTime();
    return !Number.isNaN(ts) && ts >= cutoffMs;
  });
  const periodAttempts = attempts.filter((a) => {
    const ts = new Date(a.timestamp).getTime();
    return !Number.isNaN(ts) && ts >= cutoffMs;
  });

  const entriesCount = periodLogs.filter((l) => l.direction === 'Entry').length;
  const exitsCount = periodLogs.filter((l) => l.direction === 'Exit').length;
  const uniqueVehicles = new Set(periodLogs.map((l) => l.vehicleId)).size;
  const dwellVals = periodLogs
    .map((l) => l.dwellMinutes)
    .filter((m): m is number => typeof m === 'number' && Number.isFinite(m) && m >= 0);
  const avgDwellMinutes =
    dwellVals.length > 0 ? Math.round(dwellVals.reduce((a, b) => a + b, 0) / dwellVals.length) : null;
  const manualVerificationsCount = periodLogs.filter((l) => l.scanMethod === 'Manual Verification').length;

  const destAcc = new Map<string, { entries: number; exits: number; dwell: number[] }>();
  for (const l of periodLogs) {
    const veh = vehicles.find((v) => v.id === l.vehicleId);
    const dest = l.destination || veh?.destination || 'Unassigned';
    const cur = destAcc.get(dest) || { entries: 0, exits: 0, dwell: [] };
    if (l.direction === 'Entry') cur.entries += 1;
    else cur.exits += 1;
    if (typeof l.dwellMinutes === 'number' && l.dwellMinutes >= 0) {
      cur.dwell.push(l.dwellMinutes);
    }
    destAcc.set(dest, cur);
  }

  const byDestination = Array.from(destAcc.entries())
    .map(([destination, val]) => ({
      destination,
      entries: val.entries,
      exits: val.exits,
      avgDwellMinutes:
        val.dwell.length > 0 ? Math.round(val.dwell.reduce((a, b) => a + b, 0) / val.dwell.length) : null,
    }))
    .sort((a, b) => b.entries + b.exits - (a.entries + a.exits));

  const chartSeries = byDestination.map((row) => ({
    label: row.destination,
    Entries: row.entries,
    Exits: row.exits,
    TotalScans: row.entries + row.exits,
  }));

  return {
    period,
    label: period === 'daily' ? 'Last 24 Hours (Daily)' : period === 'weekly' ? 'Last 7 Days (Weekly)' : 'Last 30 Days (Monthly)',
    entriesCount,
    exitsCount,
    totalScans: periodLogs.length,
    uniqueVehicles,
    avgDwellMinutes,
    manualVerificationsCount,
    rejectedCount: periodAttempts.length,
    chartSeries,
    byDestination,
  };
}

export function buildGateDashboardPayload(db: StationDatabase, companyFilterId?: string): GateDashboardBundle {
  const rawVehicles = companyFilterId ? db.vehicles.filter((v) => v.companyId === companyFilterId) : db.vehicles;
  const rawDrivers = companyFilterId ? db.drivers.filter((d) => d.companyId === companyFilterId) : db.drivers;
  const rawCompanies = companyFilterId ? db.companies.filter((c) => c.id === companyFilterId) : db.companies;
  const rawLogs = companyFilterId ? db.vehicleGateLogs.filter((l) => l.companyId === companyFilterId) : db.vehicleGateLogs;
  const attempts = db.gateSecurityAttempts || [];

  const enrichedVehicles: GateVehicleSummary[] = rawVehicles.map((v, idx) => {
    ensureVehicleIdentity(v, db.routes, idx + 1);
    const cmp = db.companies.find((c) => c.id === v.companyId);
    const drv = db.drivers.find((d) => d.assignedVehicleId === v.id);
    if (drv) {
      ensureDriverBadge(drv, db.vehicles, db.companies);
    }
    return {
      ...v,
      companyName: cmp?.name || 'Unassigned',
      companyCode: cmp?.code || '—',
      driverId: drv?.id,
      driverName: drv?.fullName,
      driverPhone: drv?.phone,
      driverLicense: drv?.licenseNumber,
      driverBadgeCode: drv?.badgeCode,
      driverBadgeQrPayload: drv?.badgeQrPayload,
      driverVerificationStatus: drv?.verificationStatus,
    };
  });

  const minibuses = enrichedVehicles.filter((v) => v.vehicleType === 'Minibus');
  const insideStationCount = enrichedVehicles.filter((v) => v.stationPresenceStatus === 'Inside Station').length;
  const exitedCount = enrichedVehicles.filter(
    (v) =>
      v.stationPresenceStatus === 'Departed' ||
      v.stationPresenceStatus === 'Exited' ||
      v.stationPresenceStatus === 'Outside Station' ||
      v.stationPresenceStatus === 'In Service'
  ).length;
  const waitingToEnterCount = enrichedVehicles.filter(
    (v) => !v.stationPresenceStatus || v.stationPresenceStatus === 'Waiting to Enter'
  ).length;
  const inServiceCount = enrichedVehicles.filter((v) => v.stationPresenceStatus === 'In Service').length;

  const todayCutoff = Date.now() - 24 * 60 * 60_000;
  const todayLogs = rawLogs.filter((l) => new Date(l.timestamp).getTime() >= todayCutoff);

  const destGroupsMap = new Map<string, GateDestinationGroup>();
  for (const v of enrichedVehicles) {
    const dest = v.destination || 'Unassigned';
    const routeLabel = v.assignedRouteName || `${v.startingStation || 'Adama Main Station'} → ${dest}`;
    const existing = destGroupsMap.get(dest) || {
      destination: dest,
      routeName: routeLabel,
      totalVehicles: 0,
      minibusCount: 0,
      insideCount: 0,
      exitedCount: 0,
      waitingCount: 0,
      vehicles: [],
    };
    existing.totalVehicles += 1;
    if (v.vehicleType === 'Minibus') existing.minibusCount += 1;
    if (v.stationPresenceStatus === 'Inside Station') existing.insideCount += 1;
    else if (v.stationPresenceStatus === 'Waiting to Enter' || !v.stationPresenceStatus) existing.waitingCount += 1;
    else existing.exitedCount += 1;
    existing.vehicles.push(v);
    destGroupsMap.set(dest, existing);
  }

  const groupedByDestination = Array.from(destGroupsMap.values()).sort(
    (a, b) => b.totalVehicles - a.totalVehicles || a.destination.localeCompare(b.destination)
  );

  const openVisits = (db.vehicleVisits || []).filter((v) => v.status === 'OPEN');
  const scanners = (db.scannerDevices || []).map(sanitizeScannerDevice);
  const nowMs = Date.now();
  const onlineControllersCount = scanners.filter(
    (s) => s.status === 'Active' && s.lastSeenAt && nowMs - new Date(s.lastSeenAt).getTime() <= 90_000
  ).length;
  const barrierFaultsCount = scanners.filter(
    (s) => s.barrierState === 'FAULT' || s.safetySensors?.emergencyStopPressed
  ).length;

  return {
    vehicles: enrichedVehicles,
    routes: db.routes,
    companies: rawCompanies,
    drivers: rawDrivers,
    logs: rawLogs,
    securityAttempts: attempts,
    scannerDevices: scanners,
    vehicleVisits: db.vehicleVisits || [],
    barrierCommands: (db.barrierCommands || []).slice(0, 60),
    deviceErrorLogs: (db.deviceErrorLogs || []).slice(0, 60),
    stats: {
      totalRegisteredMinibuses: minibuses.length,
      totalRegisteredVehicles: enrichedVehicles.length,
      verifiedMinibuses: minibuses.filter((v) => v.verificationStatus === 'Verified').length,
      insideStationCount,
      exitedCount,
      waitingToEnterCount,
      inServiceCount,
      totalScans: rawLogs.length,
      todayEntriesCount: todayLogs.filter((l) => l.direction === 'Entry').length,
      todayExitsCount: todayLogs.filter((l) => l.direction === 'Exit').length,
      rejectedAttemptsCount: attempts.length,
      openVisitsCount: openVisits.length,
      barrierFaultsCount,
      onlineControllersCount,
    },
    groupedByDestination,
    reports: {
      daily: buildGatePeriodReport('daily', rawLogs, attempts, rawVehicles),
      weekly: buildGatePeriodReport('weekly', rawLogs, attempts, rawVehicles),
      monthly: buildGatePeriodReport('monthly', rawLogs, attempts, rawVehicles),
    },
  };
}
