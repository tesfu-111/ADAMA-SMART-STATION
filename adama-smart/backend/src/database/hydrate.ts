import { ensureDriverBadge, ensureRouteIdentity, ensureVehicleIdentity } from '../services/identity.service';
import type { Vehicle } from '../types/models';
import type { StationDatabase } from '../types/database';
import { createDefaultExitFeeRules, createInitialSeedData } from './seed';
import { createSeedCities, createSeedCityRoutes } from './seedCities';

/**
 * Fills in fields and demo records that older saved data may be missing.
 * Returns true when the upgraded data should be saved again.
 */
export function upgradeStoredData(parsed: StationDatabase): boolean {
  // Backward-compatible hydration for newly added schema fields
  const seed = createInitialSeedData();
  const hasTicketQueues = (parsed.tickets || []).some((tk) => Boolean(tk.queueNumber));
  if (!Array.isArray(parsed.queues) || (parsed.queues.length === 0 && !hasTicketQueues)) {
    parsed.queues = seed.queues;
    parsed.tickets = (parsed.tickets || []).map((tk) =>
      tk.ticketCode === 'ADM-TKT-90412' && !tk.queueNumber
        ? { ...tk, queueNumber: 'Q-G1-002' }
        : tk
    );
  }
  if (!parsed.settings.smsEmergencyGatewayNumber) {
    parsed.settings.smsEmergencyGatewayNumber = '+251 911 009 911';
  }
  if (!parsed.settings.managingAgencyName) {
    parsed.settings.managingAgencyName = 'Adama City Transport Agency';
  }
  if (!parsed.settings.managingAgencyNameOm) {
    parsed.settings.managingAgencyNameOm = 'Ejensii Geejjiba Magaalaa Adaamaa';
  }
  if (!parsed.settings.managingAgencyNameAm) {
    parsed.settings.managingAgencyNameAm = 'የአዳማ ከተማ ትራንስፖርት ኤጀንሲ';
  }
  parsed.sosAlerts = (parsed.sosAlerts || []).map((a) => ({
    ...a,
    sourceType: a.sourceType || 'driver_sos',
  }));
  parsed.schedules = (parsed.schedules || []).map((s) => {
    const seedMatch = seed.schedules.find((ss) => ss.id === s.id);
    return {
      ...s,
      lastStatusUpdatedAt: s.lastStatusUpdatedAt || s.gps?.updatedAt || s.startedAt || seedMatch?.lastStatusUpdatedAt,
      occupancy: s.occupancy || seedMatch?.occupancy,
    };
  });
  let needsMigrationSave = false;
  parsed.vehicles = (parsed.vehicles || []).map((v, idx) => {
    const seedMatch = seed.vehicles.find((sv) => sv.id === v.id);
    const merged: Vehicle = {
      ...v,
      vehicleCode: v.vehicleCode || seedMatch?.vehicleCode,
      qrToken: v.qrToken || (v.qrPayload && v.qrPayload.startsWith('VQR-') ? v.qrPayload : undefined),
      qrVersion: v.qrVersion || 1,
      qrIssuedAt: v.qrIssuedAt || v.createdAt || seedMatch?.createdAt,
      revokedQrTokens: Array.isArray(v.revokedQrTokens) ? v.revokedQrTokens : [],
      startingStation: v.startingStation || seedMatch?.startingStation || 'Adama Main Station',
      destination: v.destination || seedMatch?.destination,
      assignedRouteId: v.assignedRouteId || seedMatch?.assignedRouteId,
      assignedRouteName: v.assignedRouteName || seedMatch?.assignedRouteName,
      stationPresenceStatus: v.stationPresenceStatus || seedMatch?.stationPresenceStatus || 'Waiting to Enter',
      lastEntryAt: v.lastEntryAt || seedMatch?.lastEntryAt,
      lastExitAt: v.lastExitAt || seedMatch?.lastExitAt,
      lastGateEventId: v.lastGateEventId || seedMatch?.lastGateEventId,
    };
    if (ensureVehicleIdentity(merged, parsed.routes || seed.routes, idx + 1)) {
      needsMigrationSave = true;
    }
    return merged;
  });
  parsed.drivers = (parsed.drivers || []).map((d) => {
    const seedMatch = seed.drivers.find((sd) => sd.id === d.id);
    const merged = {
      ...d,
      badgeCode: d.badgeCode || seedMatch?.badgeCode,
      badgeQrPayload: d.badgeQrPayload || seedMatch?.badgeQrPayload,
    };
    ensureDriverBadge(merged, parsed.vehicles, parsed.companies);
    return merged;
  });
  if (!Array.isArray(parsed.vehicleGateLogs) || parsed.vehicleGateLogs.length === 0) {
    parsed.vehicleGateLogs = seed.vehicleGateLogs;
  }
  if (!Array.isArray(parsed.gateSecurityAttempts)) {
    parsed.gateSecurityAttempts = [];
  }
  if (!Array.isArray(parsed.scannerDevices) || parsed.scannerDevices.length === 0) {
    parsed.scannerDevices = seed.scannerDevices;
    needsMigrationSave = true;
  } else {
    for (const sd of seed.scannerDevices) {
      if (!parsed.scannerDevices.some((d) => d.id === sd.id)) {
        parsed.scannerDevices.push(sd);
        needsMigrationSave = true;
      }
    }
    parsed.scannerDevices = parsed.scannerDevices.map((d) => ({
      ...d,
      barrierState: d.barrierState || 'CLOSED',
      safetySensors: d.safetySensors || {
        vehicleLoopOccupied: false,
        photocellClear: true,
        emergencyStopPressed: false,
        manualReleaseEngaged: false,
      },
      heartbeatIntervalSec: d.heartbeatIntervalSec || 15,
    }));
  }
  if (!Array.isArray(parsed.vehicleVisits)) {
    // Hydrate open visits for vehicles currently marked Inside Station
    parsed.vehicleVisits = parsed.vehicles
      .filter((v) => v.stationPresenceStatus === 'Inside Station')
      .map((v, idx) => {
        const drv = parsed.drivers.find((d) => d.assignedVehicleId === v.id);
        const entryTime = v.lastEntryAt || new Date().toISOString();
        return {
          id: `vst-init-${idx + 1}`,
          visitCode: `VST-2026-${String(idx + 101).padStart(4, '0')}`,
          vehicleId: v.id,
          registrationNumber: v.registrationNumber,
          vehicleCode: v.vehicleCode,
          driverId: drv?.id,
          driverName: drv?.fullName,
          companyId: v.companyId,
          routeId: v.assignedRouteId,
          assignedRouteName: v.assignedRouteName,
          status: 'OPEN' as const,
          entryEventId: v.lastGateEventId || `vgate-init-${idx + 1}`,
          entryGateCheckpoint: 'Entry Gate A',
          entryTime,
        };
      });
    needsMigrationSave = true;
  }
  if (!Array.isArray(parsed.barrierCommands)) {
    parsed.barrierCommands = [];
  }
  if (!Array.isArray(parsed.deviceErrorLogs)) {
    parsed.deviceErrorLogs = [];
  }
  // Migrate routes, gates, facilities & schedules strictly to Oromia, Hawassa, and Addis Ababa cities
  for (const sr of seed.routes) {
    const existingRoute = parsed.routes.find((r) => r.id === sr.id);
    if (!existingRoute) {
      parsed.routes.push(sr);
    } else if (
      existingRoute.destination === 'Dire Dawa' ||
      existingRoute.destination === 'Harar'
    ) {
      Object.assign(existingRoute, sr);
    } else {
      existingRoute.destinationId = existingRoute.destinationId || sr.destinationId;
      existingRoute.startingStation = existingRoute.startingStation || sr.startingStation;
      existingRoute.region = existingRoute.region || sr.region;
      existingRoute.zone = existingRoute.zone || sr.zone;
      existingRoute.routeDescription = existingRoute.routeDescription || sr.routeDescription;
      existingRoute.lat = existingRoute.lat ?? sr.lat;
      existingRoute.lng = existingRoute.lng ?? sr.lng;
      existingRoute.distanceSource = existingRoute.distanceSource || sr.distanceSource;
      existingRoute.distanceUpdatedAt = existingRoute.distanceUpdatedAt || sr.distanceUpdatedAt;
      existingRoute.distanceUpdatedBy = existingRoute.distanceUpdatedBy || sr.distanceUpdatedBy;
    }
  }
  parsed.routes = parsed.routes.filter(
    (r) => r.destination !== 'Dire Dawa' && r.destination !== 'Harar'
  );
  parsed.routes.forEach((r, idx) => ensureRouteIdentity(r, idx + 1));
  for (const sgGate of seed.gates) {
    const existingGate = parsed.gates.find((g) => g.id === sgGate.id);
    if (existingGate && existingGate.name !== sgGate.name) {
      existingGate.name = sgGate.name;
    }
  }
  for (const sf of seed.facilities) {
    const existingFac = parsed.facilities.find((f) => f.id === sf.id);
    if (
      existingFac &&
      (existingFac.description.includes('Dire Dawa') || existingFac.description.includes('Harar'))
    ) {
      existingFac.description = sf.description;
    }
  }

  // Hydrate newly seeded verified Minibus/Oromia vehicles, drivers, schedules, tariffs, and gate logs
  for (const sv of seed.vehicles) {
    const existingVeh = parsed.vehicles.find((v) => v.id === sv.id);
    if (!existingVeh) {
      parsed.vehicles.push(sv);
    } else if (sv.vehicleLevel && !existingVeh.vehicleLevel) {
      existingVeh.vehicleLevel = sv.vehicleLevel;
    }
  }
  for (const v of parsed.vehicles) {
    if (v.vehicleType === 'Minibus' && !v.vehicleLevel) {
      v.vehicleLevel = 2;
    }
  }
  for (const sd of seed.drivers) {
    if (!parsed.drivers.some((d) => d.id === sd.id)) parsed.drivers.push(sd);
  }
  for (const ss of seed.schedules) {
    const existingSch = parsed.schedules.find((s) => s.id === ss.id);
    if (!existingSch) {
      parsed.schedules.push(ss);
    } else if (existingSch.id === 'sch-3' && existingSch.officialFareEtb === 640) {
      existingSch.officialFareEtb = ss.officialFareEtb;
      existingSch.expectedArrivalTime = ss.expectedArrivalTime;
    }
  }
  for (const st of seed.tariffs) {
    const existingTrf = parsed.tariffs.find((t) => t.id === st.id);
    if (!existingTrf) {
      parsed.tariffs.push(st);
    } else {
      if (st.vehicleLevel && !existingTrf.vehicleLevel) {
        existingTrf.vehicleLevel = st.vehicleLevel;
      }
      if (
        (existingTrf.id === 'trf-4' && existingTrf.officialFareEtb === 640) ||
        (existingTrf.id === 'trf-8' && existingTrf.officialFareEtb === 750)
      ) {
        existingTrf.officialFareEtb = st.officialFareEtb;
      }
    }
  }
  for (const sg of seed.vehicleGateLogs) {
    if (!parsed.vehicleGateLogs.some((g) => g.id === sg.id)) parsed.vehicleGateLogs.push(sg);
  }
  parsed.vehicleGateLogs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  if (!Array.isArray(parsed.newsPosts)) {
    parsed.newsPosts = [];
  }
  if (!Array.isArray(parsed.fareHistory)) {
    parsed.fareHistory = [];
  }
  if (!parsed.newsMedia || typeof parsed.newsMedia !== 'object') {
    parsed.newsMedia = {};
  }
  for (const su of seed.users) {
    if (!parsed.users.some((u) => u.id === su.id || u.email === su.email)) {
      parsed.users.push(su);
    }
  }
  if (!Array.isArray(parsed.parcels)) {
    parsed.parcels = [];
  }
  if (!Array.isArray(parsed.parcelPricingRules) || parsed.parcelPricingRules.length === 0) {
    parsed.parcelPricingRules = seed.parcelPricingRules;
  }
  if (!Array.isArray(parsed.parcelPayments)) {
    parsed.parcelPayments = [];
  }
  if (!Array.isArray(parsed.parcelComplaints)) {
    parsed.parcelComplaints = [];
  }
  if (typeof parsed.parcelCounter !== 'number' || parsed.parcelCounter < 1) {
    parsed.parcelCounter = parsed.parcels.length + 1;
  }
  if (!Array.isArray(parsed.seatHolds)) {
    parsed.seatHolds = [];
  }
  if (!Array.isArray(parsed.ticketPayments)) {
    parsed.ticketPayments = [];
  }
  if (!Array.isArray(parsed.refundRequests)) {
    parsed.refundRequests = [];
  }
  if (!Array.isArray(parsed.exitFeeRules) || parsed.exitFeeRules.length === 0) {
    parsed.exitFeeRules = createDefaultExitFeeRules(new Date().toISOString());
    needsMigrationSave = true;
  }
  if (!Array.isArray(parsed.driverWallets)) {
    parsed.driverWallets = [];
    needsMigrationSave = true;
  }
  if (!Array.isArray(parsed.walletTransactions)) {
    parsed.walletTransactions = [];
    needsMigrationSave = true;
  }
  if (!Array.isArray(parsed.exitTickets)) {
    parsed.exitTickets = [];
    needsMigrationSave = true;
  }
  if (typeof parsed.exitTicketCounter !== 'number' || parsed.exitTicketCounter < 1) {
    parsed.exitTicketCounter = parsed.exitTickets.length + 1;
  }
  if (!Array.isArray(parsed.cities) || parsed.cities.length === 0) {
    parsed.cities = createSeedCities(new Date().toISOString());
    needsMigrationSave = true;
  } else {
    const seedCities = createSeedCities(new Date().toISOString());
    const baleRobe = seedCities.find((c) => c.id === 'city-bale-robe');
    if (baleRobe && !parsed.cities.some((c) => c.id === 'city-bale-robe' || c.slug === 'bale-robe')) {
      parsed.cities.push(baleRobe);
      needsMigrationSave = true;
    }
    for (const seed of seedCities) {
      const existingCity = parsed.cities.find((c) => c.id === seed.id);
      if (!existingCity) continue;
      if (!existingCity.officialWebsiteUrl && seed.officialWebsiteUrl) {
        existingCity.officialWebsiteUrl = seed.officialWebsiteUrl;
        needsMigrationSave = true;
      }
      if (!existingCity.mayor && seed.mayor) {
        existingCity.mayor = seed.mayor;
        needsMigrationSave = true;
      } else if (
        existingCity.id === 'city-adama' &&
        existingCity.updatedByName === 'System Seed' &&
        existingCity.mayor &&
        seed.mayor &&
        (!Array.isArray(existingCity.mayor.education) ||
          existingCity.mayor.education.length === 0) &&
        !existingCity.mayor.termStartYear &&
        existingCity.mayor.fullNameEn === 'Hailu Jelde'
      ) {
        existingCity.mayor = seed.mayor;
        needsMigrationSave = true;
      }
    }
  }
  if (!parsed.settings.paymentAccounts) {
    parsed.settings.paymentAccounts = {
      telebirrAccountName: 'Adama Smart Station (Demo)',
      telebirrNumber: '+251900112233',
      cbeAccountName: 'Adama Smart Station Enterprise (Demo)',
      cbeAccountNumber: '1000123456789',
      isDemoPaymentAccounts: true,
      updatedAt: new Date().toISOString(),
      updatedByName: 'System Seed',
    };
    needsMigrationSave = true;
  }
  if (parsed.settings.oromiaTourismUrl === undefined) {
    parsed.settings.oromiaTourismUrl = 'https://www.visitoromia.org';
    needsMigrationSave = true;
  }
  if (!Array.isArray(parsed.cityRoutes)) {
    parsed.cityRoutes = createSeedCityRoutes(new Date().toISOString());
    needsMigrationSave = true;
  } else {
    const seedRoutes = createSeedCityRoutes(new Date().toISOString());
    const baleRoute = seedRoutes.find((r) => r.id === 'cr-adama-bale-robe');
    if (baleRoute && !parsed.cityRoutes.some((r) => r.id === 'cr-adama-bale-robe')) {
      parsed.cityRoutes.push(baleRoute);
      needsMigrationSave = true;
    }
  }
  // Ensure every registered driver has a prepaid ETB wallet (demo starter balances on first migration only)
  const hasExistingTx = parsed.walletTransactions.length > 0;
  parsed.drivers.forEach((drv, idx) => {
    if (!parsed.driverWallets.some((w) => w.driverId === drv.id)) {
      const starter = hasExistingTx ? 0 : idx === 0 ? 450 : idx === 1 ? 250 : idx === 2 ? 25 : 200;
      const ts = new Date().toISOString();
      parsed.driverWallets.push({
        driverId: drv.id,
        driverName: drv.fullName,
        badgeCode: drv.badgeCode,
        balanceEtb: starter,
        currency: 'ETB',
        totalToppedUpEtb: starter,
        totalDeductedEtb: 0,
        totalRefundedEtb: 0,
        updatedAt: ts,
      });
      if (starter > 0) {
        parsed.walletTransactions.push({
          id: `wtx-seed-${drv.id}`,
          txCode: `WTX-SEED-${String(idx + 1).padStart(3, '0')}`,
          driverId: drv.id,
          driverName: drv.fullName,
          type: 'TOP_UP',
          amountEtb: starter,
          balanceBeforeEtb: 0,
          balanceAfterEtb: starter,
          provider: 'station_office',
          status: 'completed',
          paymentRef: `OFFICE-INIT-${drv.id}`,
          recordedByUserId: 'system',
          recordedByName: 'Station Office Opening Balance',
          recordedByRole: 'station_admin',
          reason: 'Initial prepaid wallet balance (test mode)',
          testMode: true,
          createdAt: ts,
        });
      }
      needsMigrationSave = true;
    }
  });
  return needsMigrationSave;
}
