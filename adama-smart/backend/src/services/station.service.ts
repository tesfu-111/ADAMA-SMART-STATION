import { isNewsPostActivePublic, sortPublicNews } from './news.service';
import { findMatchingTariff } from './tariffs.service';
import type {
  DestinationAvailabilitySummary,
  PublicAvailableVehicle,
  PublicGateActivityItem,
  PublicScheduleView,
  PublicStationBundle,
  StationTrafficSummary,
} from '../types/api';
import type { StationDatabase } from '../types/database';
import type {
  CapacityState,
  OccupancySourceType,
  PublicVehicleStatus,
  QueueEntry,
  ScheduleTrip,
  Ticket,
  Vehicle,
  VehiclePresenceStatus,
  VehicleVisit,
} from '../types/models';
import { formatPublicVehicleRef } from '../utils/vehicle';

export function computeCapacityInfo(
  schedule: ScheduleTrip,
  tickets: Ticket[],
  queues: QueueEntry[] = [],
  vehicle?: Vehicle
): {
  reservedCount: number;
  boardedCount: number;
  passengersInside: number | null;
  seatsRemaining: number;
  verifiedAvailableSeats: number | null;
  capacityState: CapacityState;
  publicStatus: PublicVehicleStatus;
  isOperating: boolean;
  occupancySource: OccupancySourceType;
  occupancySourceLabel: string;
  lastUpdatedAt: string;
  updatedBy?: string;
  vehiclePresenceStatus?: VehiclePresenceStatus;
  lastGateEventAt?: string;
} {
  const usedTickets = tickets.filter((t) => t.scheduleId === schedule.id && t.status === 'Used');
  const usedCodes = new Set(usedTickets.map((t) => t.ticketCode));
  const extraQueueBoarded = queues.filter(
    (q) => q.scheduleId === schedule.id && q.status === 'Boarded' && (!q.ticketCode || !usedCodes.has(q.ticketCode))
  );
  const boardedCount = usedTickets.length + extraQueueBoarded.length;
  const reservedCount = schedule.reservedSeats.length;

  const boardingTimestamps = [
    ...usedTickets.map((t) => t.boardedAt || t.createdAt),
    ...extraQueueBoarded.map((q) => q.updatedAt),
  ]
    .filter(Boolean)
    .map((iso) => new Date(iso).getTime())
    .filter((ms) => !Number.isNaN(ms));
  const latestBoardingMs = boardingTimestamps.length > 0 ? Math.max(...boardingTimestamps) : 0;

  let passengersInside: number | null = null;
  let occupancySource: OccupancySourceType = 'reservations_only';
  let occupancySourceLabel = 'Reservations Only · No live onboard count';
  let updatedBy: string | undefined;

  const manualUpdate = schedule.occupancy;
  const manualMs = manualUpdate ? new Date(manualUpdate.updatedAt).getTime() : 0;

  if (manualUpdate && manualMs >= latestBoardingMs) {
    passengersInside = Math.min(schedule.totalSeats, Math.max(manualUpdate.passengersInside, boardedCount));
    occupancySource = manualUpdate.source === 'live_verified' ? 'live_verified' : 'manual_update';
    occupancySourceLabel =
      occupancySource === 'live_verified' ? 'Live · QR & Gate Verified' : 'Manually Updated';
    updatedBy = manualUpdate.updatedBy;
  } else if (boardedCount > 0) {
    passengersInside = Math.min(schedule.totalSeats, boardedCount);
    occupancySource = 'live_verified';
    occupancySourceLabel = 'Live · QR & Gate Verified';
    updatedBy = 'QR & Gate Boarding System';
  }

  const occupiedBaseline = Math.max(reservedCount, passengersInside ?? 0);
  const seatsRemaining = Math.max(0, schedule.totalSeats - occupiedBaseline);
  // Only expose verifiedAvailableSeats when backed by live QR or staff-verified occupancy count
  const verifiedAvailableSeats = passengersInside !== null ? seatsRemaining : null;
  const ratio = schedule.totalSeats > 0 ? seatsRemaining / schedule.totalSeats : 0;
  const capacityState: CapacityState =
    seatsRemaining === 0 ? 'Full' : seatsRemaining <= 6 || ratio <= 0.25 ? 'Nearly Full' : 'Available';
  const isOperating = schedule.status !== 'Cancelled' && schedule.status !== 'Arrived';

  let publicStatus: PublicVehicleStatus;
  if (!isOperating || vehicle?.verificationStatus === 'Suspended' || vehicle?.verificationStatus === 'Rejected') {
    publicStatus = 'Not in Service';
  } else if (schedule.status === 'Delayed') {
    publicStatus = 'Delayed';
  } else if (
    schedule.status === 'In Transit' ||
    schedule.status === 'Departed' ||
    vehicle?.stationPresenceStatus === 'In Service'
  ) {
    publicStatus = 'In Service';
  } else if (seatsRemaining === 0) {
    publicStatus = 'Full';
  } else if (capacityState === 'Nearly Full') {
    publicStatus = 'Almost Full';
  } else if (schedule.status === 'Boarding') {
    publicStatus = 'Boarding';
  } else {
    publicStatus = 'Available';
  }

  const lastGateEventAt = vehicle?.lastExitAt || vehicle?.lastEntryAt;
  const candidateTimes = [
    schedule.occupancy?.updatedAt,
    schedule.gps?.updatedAt,
    schedule.lastStatusUpdatedAt,
    schedule.arrivedAt,
    schedule.startedAt,
    vehicle?.lastEntryAt,
    vehicle?.lastExitAt,
    ...usedTickets.map((t) => t.boardedAt || t.createdAt),
    ...extraQueueBoarded.map((q) => q.updatedAt),
  ]
    .filter((v): v is string => Boolean(v))
    .map((v) => ({ iso: v, ms: new Date(v).getTime() }))
    .filter((x) => !Number.isNaN(x.ms));

  candidateTimes.sort((a, b) => b.ms - a.ms);
  const lastUpdatedAt = candidateTimes[0]?.iso || new Date().toISOString();

  return {
    reservedCount,
    boardedCount,
    passengersInside,
    seatsRemaining,
    verifiedAvailableSeats,
    capacityState,
    publicStatus,
    isOperating,
    occupancySource,
    occupancySourceLabel,
    lastUpdatedAt,
    updatedBy,
    vehiclePresenceStatus: vehicle?.stationPresenceStatus,
    lastGateEventAt,
  };
}

export function buildPublicStationPayload(db: StationDatabase): PublicStationBundle {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const oneHourAgoMs = nowMs - 60 * 60_000;
  const twoHoursAheadMs = nowMs + 120 * 60_000;
  const activeRoutes = db.routes.filter((r) => r.status === 'Active');
  const activeRouteIds = new Set(activeRoutes.map((r) => r.id));

  const formatScheduleView = (s: ScheduleTrip, overrides?: Partial<PublicScheduleView>): PublicScheduleView => {
    const route = activeRoutes.find((r) => r.id === s.routeId);
    const company = db.companies.find((c) => c.id === s.companyId);
    const vehicle = db.vehicles.find((v) => v.id === s.vehicleId);
    const driver = db.drivers.find((d) => d.id === s.driverId);
    const gate = db.gates.find((g) => g.id === s.gateId);
    return {
      ...s,
      route,
      company: company
        ? { id: company.id, name: company.name, code: company.code, verificationStatus: company.verificationStatus }
        : undefined,
      vehicle: vehicle
        ? {
            id: vehicle.id,
            registrationNumber: vehicle.registrationNumber,
            publicVehicleRef: formatPublicVehicleRef(vehicle, company),
            vehicleType: vehicle.vehicleType,
            vehicleLevel: vehicle.vehicleType === 'Minibus' ? vehicle.vehicleLevel : undefined,
            model: vehicle.model,
            capacity: vehicle.capacity,
            verificationStatus: vehicle.verificationStatus,
            stationPresenceStatus: vehicle.stationPresenceStatus,
            lastEntryAt: vehicle.lastEntryAt,
            lastExitAt: vehicle.lastExitAt,
          }
        : undefined,
      // Public driver summary only — never expose private driver phone or license number publicly
      driverPublic: driver
        ? { id: driver.id, fullName: driver.fullName, verificationStatus: driver.verificationStatus }
        : undefined,
      gate,
      capacityInfo: computeCapacityInfo(s, db.tickets, db.queues, vehicle),
      ...overrides,
    };
  };

  const baseSchedules: PublicScheduleView[] = db.schedules
    .filter((s) => s.published && activeRouteIds.has(s.routeId))
    .map((s) => formatScheduleView(s));

  const openVisitByVehicleId = new Map<string, VehicleVisit>();
  for (const visit of db.vehicleVisits || []) {
    if (visit.status === 'OPEN' && !openVisitByVehicleId.has(visit.vehicleId)) {
      openVisitByVehicleId.set(visit.vehicleId, visit);
    }
  }

  // Strictly verified, active vehicles currently INSIDE STATION (auto-published on Entry QR scan without manual entry)
  const verifiedInsideVehicles = db.vehicles.filter((v) => {
    if (v.verificationStatus !== 'Verified') return false;
    if (v.stationPresenceStatus !== 'Inside Station') return false;
    const company = db.companies.find((c) => c.id === v.companyId);
    if (!company || company.verificationStatus !== 'Verified') return false;
    const assignedRoute = activeRoutes.find(
      (r) =>
        r.id === v.assignedRouteId ||
        (v.destination && r.destination.toLowerCase() === v.destination.toLowerCase())
    );
    return Boolean(assignedRoute);
  });

  const availableVehicles: PublicAvailableVehicle[] = [];
  const synthesizedSchedules: PublicScheduleView[] = [];

  for (const v of verifiedInsideVehicles) {
    const company = db.companies.find((c) => c.id === v.companyId)!;
    const assignedRoute = activeRoutes.find(
      (r) =>
        r.id === v.assignedRouteId ||
        (v.destination && r.destination.toLowerCase() === v.destination.toLowerCase())
    )!;
    const openVisit = openVisitByVehicleId.get(v.id);
    const matchingSchedule = baseSchedules.find(
      (s) =>
        s.vehicleId === v.id &&
        ['Scheduled', 'Boarding', 'Boarding Closed', 'Delayed'].includes(s.status) &&
        s.routeId === assignedRoute.id
    );
    const fallbackSchedule =
      matchingSchedule ||
      baseSchedules.find(
        (s) =>
          s.vehicleId === v.id &&
          ['Scheduled', 'Boarding', 'Boarding Closed', 'Delayed'].includes(s.status)
      );

    const resolvedVehicleLevel = v.vehicleType === 'Minibus' ? (v.vehicleLevel || 2) : undefined;
    const matchedTariff = findMatchingTariff(
      db.tariffs,
      assignedRoute.id,
      v.vehicleType,
      resolvedVehicleLevel
    );
    const officialFareEtb = matchingSchedule?.officialFareEtb ?? matchedTariff?.officialFareEtb ?? 150;
    const enteredAt = openVisit?.entryTime || v.lastEntryAt || nowIso;
    const entryGateCheckpoint = openVisit?.entryGateCheckpoint || 'Entry Gate A';

    const cap = matchingSchedule?.capacityInfo;
    const availableSeats = cap ? cap.seatsRemaining : v.capacity;
    const verifiedAvailableSeats = cap?.verifiedAvailableSeats ?? v.capacity;
    const seatsSourceLabel = matchingSchedule
      ? cap?.occupancySourceLabel || 'Schedule Info'
      : 'Gate Entry QR · Registered Vehicle Capacity';

    const gateNum = matchingSchedule?.gate?.gateNumber;
    const departureTime =
      matchingSchedule?.departureTime ||
      new Date(new Date(enteredAt).getTime() + 20 * 60_000).toISOString();
    const departureInfoLabel = matchingSchedule
      ? `Gate ${gateNum || 'TBD'} · ${matchingSchedule.status}`
      : `Ready for Boarding · Entered ${entryGateCheckpoint}`;

    availableVehicles.push({
      id: `avail-${v.id}`,
      vehicleId: v.id,
      vehicleCode: v.vehicleCode,
      registrationNumber: v.registrationNumber,
      publicVehicleRef: formatPublicVehicleRef(v, company),
      vehicleType: v.vehicleType,
      vehicleLevel: resolvedVehicleLevel,
      model: v.model,
      capacity: v.capacity,
      availableSeats,
      verifiedAvailableSeats,
      seatsSourceLabel,
      companyId: company.id,
      companyName: company.name,
      companyCode: company.code,
      routeId: assignedRoute.id,
      routeName: assignedRoute.name,
      destination: assignedRoute.destination,
      destinationId: assignedRoute.destinationId,
      region: assignedRoute.region,
      zone: assignedRoute.zone,
      distanceKm: assignedRoute.distanceKm,
      estimatedDurationMin: assignedRoute.estimatedDurationMin,
      officialFareEtb,
      stationStatus: 'INSIDE STATION',
      vehiclePresenceStatus: 'Inside Station',
      enteredAt,
      entryGateCheckpoint,
      departureTime,
      departureInfoLabel,
      gateNumber: gateNum,
      scheduleId: matchingSchedule?.id,
      tripStatus: matchingSchedule?.status || 'Boarding',
      autoPublishedFromGate: !matchingSchedule && !fallbackSchedule,
    });

    if (!matchingSchedule) {
      const drv = db.drivers.find((d) => d.assignedVehicleId === v.id);
      const pseudoTrip: ScheduleTrip = {
        id: `auto-veh-${v.id}`,
        routeId: assignedRoute.id,
        companyId: company.id,
        vehicleId: v.id,
        driverId: drv?.id || 'unassigned',
        gateId: db.gates[0]?.id || 'gt-1',
        departureTime,
        expectedArrivalTime: new Date(
          new Date(departureTime).getTime() + (assignedRoute.estimatedDurationMin || 90) * 60_000
        ).toISOString(),
        officialFareEtb,
        totalSeats: v.capacity,
        reservedSeats: [],
        status: 'Boarding',
        published: true,
        lastStatusUpdatedAt: enteredAt,
        occupancy: {
          passengersInside: 0,
          source: 'live_verified',
          updatedAt: enteredAt,
          updatedBy: `Gate Entry Scanner (${entryGateCheckpoint})`,
        },
      };
      synthesizedSchedules.push({
        ...pseudoTrip,
        route: assignedRoute,
        company: {
          id: company.id,
          name: company.name,
          code: company.code,
          verificationStatus: company.verificationStatus,
        },
        vehicle: {
          id: v.id,
          registrationNumber: v.registrationNumber,
          publicVehicleRef: formatPublicVehicleRef(v, company),
          vehicleType: v.vehicleType,
          vehicleLevel: resolvedVehicleLevel,
          model: v.model,
          capacity: v.capacity,
          verificationStatus: v.verificationStatus,
          stationPresenceStatus: v.stationPresenceStatus,
          lastEntryAt: v.lastEntryAt,
          lastExitAt: v.lastExitAt,
        },
        driverPublic: drv
          ? { id: drv.id, fullName: drv.fullName, verificationStatus: drv.verificationStatus }
          : undefined,
        gate: {
          id: 'gate-entry',
          gateNumber: 'ENTRY',
          name: entryGateCheckpoint,
          zone: 'Station Bay',
          status: 'Boarding',
        },
        capacityInfo: {
          reservedCount: 0,
          boardedCount: 0,
          passengersInside: 0,
          seatsRemaining: v.capacity,
          verifiedAvailableSeats: v.capacity,
          capacityState: 'Available',
          publicStatus: 'Available',
          isOperating: true,
          occupancySource: 'live_verified',
          occupancySourceLabel: `Auto-Published · ${entryGateCheckpoint}`,
          lastUpdatedAt: enteredAt,
          updatedBy: 'Automatic Entry Gate Scanner',
          vehiclePresenceStatus: 'Inside Station',
          lastGateEventAt: enteredAt,
        },
        autoPublishedFromGate: true,
        entryGateCheckpoint,
      });
    }
  }

  availableVehicles.sort((a, b) => new Date(b.enteredAt).getTime() - new Date(a.enteredAt).getTime());

  // Combine published schedules with auto-published gate entry vehicles, excluding unverified vehicles from active availability
  const schedules = [
    ...synthesizedSchedules,
    ...baseSchedules.filter(
      (s) => s.vehicle?.verificationStatus === 'Verified' && s.company?.verificationStatus === 'Verified'
    ),
  ];

  const gateQueueSummaries = db.gates.map((g) => {
    const gateEntries = db.queues.filter((q) => q.gateId === g.id);
    return {
      gateId: g.id,
      gateNumber: g.gateNumber,
      waitingCount: gateEntries.filter((q) => q.status === 'Waiting').length,
      calledNumbers: gateEntries.filter((q) => q.status === 'Called').map((q) => q.queueNumber),
      boardedCount: gateEntries.filter((q) => q.status === 'Boarded').length,
    };
  });

  // Confirmed vehicle counts (verified registered fleet only — never unverified/pending placeholders)
  const verifiedVehicles = db.vehicles.filter((v) => v.verificationStatus === 'Verified');
  const confirmedInsideCount = verifiedVehicles.filter((v) => v.stationPresenceStatus === 'Inside Station').length;
  const confirmedInServiceCount = verifiedVehicles.filter((v) => v.stationPresenceStatus === 'In Service').length;
  const confirmedOutsideCount = verifiedVehicles.filter(
    (v) =>
      !v.stationPresenceStatus ||
      v.stationPresenceStatus === 'Outside Station' ||
      v.stationPresenceStatus === 'Departed' ||
      v.stationPresenceStatus === 'Exited' ||
      v.stationPresenceStatus === 'Waiting to Enter'
  ).length;
  const confirmedOutsideTotalCount = confirmedOutsideCount + confirmedInServiceCount;

  // Deduplicated confirmed gate logs within last 60 minutes
  const seenLogIds = new Set<string>();
  const lastHourLogs = db.vehicleGateLogs.filter((l) => {
    if (seenLogIds.has(l.id)) return false;
    seenLogIds.add(l.id);
    const ts = new Date(l.timestamp).getTime();
    return !Number.isNaN(ts) && ts >= oneHourAgoMs && ts <= nowMs + 60_000;
  });
  const confirmedEnteredLastHour = lastHourLogs.filter((l) => l.direction === 'Entry').length;
  const confirmedExitedLastHour = lastHourLogs.filter((l) => l.direction === 'Exit').length;

  // Transparent next-hour prediction: scheduled turnarounds/departures needing station entry + historical hourly average
  const scheduledReturningNextHour = schedules.filter((s) => {
    if (s.status === 'Cancelled' || s.status === 'Arrived' || s.status === 'Departed' || s.status === 'In Transit') {
      return false;
    }
    const depMs = new Date(s.departureTime).getTime();
    const isCurrentlyOutside = s.vehicle?.stationPresenceStatus !== 'Inside Station';
    return isCurrentlyOutside && depMs >= nowMs - 15 * 60_000 && depMs <= twoHoursAheadMs;
  }).length;
  const historicalHourlyBaseline =
    confirmedEnteredLastHour > 0 ? Math.max(2, Math.round(confirmedEnteredLastHour * 0.75)) : 2;
  const estimatedNextHourEntries = historicalHourlyBaseline + scheduledReturningNextHour;

  // Destination breakdown: initialized for all active routes, populated from currently available vehicles (Inside Station + non-departed upcoming schedules)
  const destMap = new Map<string, DestinationAvailabilitySummary>();
  for (const rt of activeRoutes) {
    const routeTariffs = db.tariffs.filter((t) => t.routeId === rt.id);
    const lowestTariff = routeTariffs.length
      ? Math.min(...routeTariffs.map((t) => t.officialFareEtb))
      : 100;
    if (!destMap.has(rt.destination)) {
      destMap.set(rt.destination, {
        destination: rt.destination,
        destinationId: rt.destinationId,
        distanceKm: rt.distanceKm,
        estimatedDurationMin: rt.estimatedDurationMin,
        region: rt.region,
        zone: rt.zone,
        totalVehicles: 0,
        minibusCount: 0,
        busCount: 0,
        insideStationVehicles: 0,
        availableMinibusesInsideCount: 0,
        availableBusesInsideCount: 0,
        availableVehiclesInsideCount: 0,
        operatingVehicles: 0,
        boardingVehicles: 0,
        verifiedOpenSeats: null,
        vehiclesWithVerifiedSeats: 0,
        startingFareEtb: lowestTariff,
      });
    }
  }

  // Track counted vehicles per destination so each available vehicle is counted accurately without double-counting
  const countedDestVehicles = new Map<string, Set<string>>();
  const markCounted = (dest: string, vehicleId: string) => {
    let set = countedDestVehicles.get(dest);
    if (!set) {
      set = new Set();
      countedDestVehicles.set(dest, set);
    }
    if (set.has(vehicleId)) return false;
    set.add(vehicleId);
    return true;
  };

  for (const av of availableVehicles) {
    const entry = destMap.get(av.destination);
    if (!entry) continue;
    markCounted(av.destination, av.vehicleId);
    entry.totalVehicles += 1;
    entry.insideStationVehicles += 1;
    entry.availableVehiclesInsideCount += 1;
    entry.operatingVehicles += 1;
    if (av.tripStatus === 'Boarding') {
      entry.boardingVehicles += 1;
    }
    if (av.vehicleType === 'Minibus') {
      entry.minibusCount += 1;
      entry.availableMinibusesInsideCount += 1;
    } else {
      entry.busCount += 1;
      entry.availableBusesInsideCount += 1;
    }
    if (av.officialFareEtb < entry.startingFareEtb) {
      entry.startingFareEtb = av.officialFareEtb;
    }
    if (av.verifiedAvailableSeats !== null) {
      entry.verifiedOpenSeats = (entry.verifiedOpenSeats ?? 0) + av.verifiedAvailableSeats;
      entry.vehiclesWithVerifiedSeats += 1;
    }
  }

  // Also include upcoming non-departed verified scheduled trips (e.g. Scheduled / Delayed turnarounds not yet inside)
  for (const s of schedules) {
    if (
      s.status === 'Cancelled' ||
      s.status === 'Arrived' ||
      s.status === 'Departed' ||
      s.status === 'In Transit'
    ) {
      continue;
    }
    if (
      s.vehicle?.stationPresenceStatus === 'Departed' ||
      s.vehicle?.stationPresenceStatus === 'Exited' ||
      s.vehicle?.stationPresenceStatus === 'In Service'
    ) {
      continue;
    }
    const dest = s.route?.destination;
    if (!dest || !s.vehicleId) continue;
    const entry = destMap.get(dest);
    if (!entry) continue;
    if (!markCounted(dest, s.vehicleId)) continue;

    entry.totalVehicles += 1;
    if (s.vehicle?.vehicleType === 'Minibus') {
      entry.minibusCount += 1;
    } else {
      entry.busCount += 1;
    }
    if (s.capacityInfo?.isOperating) {
      entry.operatingVehicles += 1;
    }
    if (s.status === 'Boarding') {
      entry.boardingVehicles += 1;
    }
    if (s.officialFareEtb < entry.startingFareEtb) {
      entry.startingFareEtb = s.officialFareEtb;
    }
    if (s.capacityInfo && typeof s.capacityInfo.verifiedAvailableSeats === 'number' && s.capacityInfo.isOperating) {
      entry.verifiedOpenSeats = (entry.verifiedOpenSeats ?? 0) + s.capacityInfo.verifiedAvailableSeats;
      entry.vehiclesWithVerifiedSeats += 1;
    }
  }

  // Recent verified gate activity (privacy-safe: zero driver PII or badge codes exposed)
  const recentGateActivity: PublicGateActivityItem[] = db.vehicleGateLogs.slice(0, 12).map((l) => {
    const vehicle = db.vehicles.find((v) => v.id === l.vehicleId);
    const company = db.companies.find((c) => c.id === l.companyId);
    return {
      id: l.id,
      logCode: l.logCode,
      direction: l.direction,
      gateCheckpoint: l.gateCheckpoint,
      timestamp: l.timestamp,
      vehicleType: vehicle?.vehicleType || 'Coach Bus',
      vehicleLevel: vehicle?.vehicleType === 'Minibus' ? (vehicle.vehicleLevel || 2) : undefined,
      registrationNumber: l.expectedPlate,
      publicVehicleRef: formatPublicVehicleRef(
        vehicle || { id: l.vehicleId, registrationNumber: l.expectedPlate, vehicleType: 'Coach Bus' },
        company
      ),
      companyName: l.companyName,
      newVehicleStatus: l.newVehicleStatus,
      plateVerificationStatus: l.plateVerificationStatus,
    };
  });

  // All-day (last 24h / current EAT day) per-city vehicle entry & exit counts from deduplicated gate logs
  const twentyFourHoursAgoMs = nowMs - 24 * 60 * 60_000;
  const seenDailyLogIds = new Set<string>();
  const dailyGateLogs = db.vehicleGateLogs.filter((l) => {
    if (seenDailyLogIds.has(l.id)) return false;
    seenDailyLogIds.add(l.id);
    const ts = new Date(l.timestamp).getTime();
    return !Number.isNaN(ts) && ts >= twentyFourHoursAgoMs && ts <= nowMs + 60_000;
  });
  const todayEnteredTotal = dailyGateLogs.filter((l) => l.direction === 'Entry').length;
  const todayExitedTotal = dailyGateLogs.filter((l) => l.direction === 'Exit').length;

  const cityFlowMap = new Map<
    string,
    {
      destination: string;
      region?: string;
      zone?: string;
      distanceKm?: number;
      entriesToday: number;
      exitsToday: number;
      totalToday: number;
      netFlow: number;
      insideNow: number;
      scheduledToday: number;
      minibusCount: number;
      busCount: number;
      startingFareEtb: number;
      lastEventAt: string | null;
    }
  >();

  for (const d of destMap.values()) {
    cityFlowMap.set(d.destination, {
      destination: d.destination,
      region: d.region,
      zone: d.zone,
      distanceKm: d.distanceKm,
      entriesToday: 0,
      exitsToday: 0,
      totalToday: 0,
      netFlow: 0,
      insideNow: d.availableVehiclesInsideCount,
      scheduledToday: d.totalVehicles,
      minibusCount: d.minibusCount,
      busCount: d.busCount,
      startingFareEtb: d.startingFareEtb,
      lastEventAt: null,
    });
  }

  for (const log of dailyGateLogs) {
    let destCity = log.destination?.trim();
    if (!destCity && log.assignedTripId) {
      const trip = db.schedules.find((s) => s.id === log.assignedTripId);
      const tripRoute = trip ? db.routes.find((r) => r.id === trip.routeId) : undefined;
      destCity = tripRoute?.destination;
    }
    if (!destCity && log.vehicleId) {
      const vehSchedule = db.schedules.find((s) => s.vehicleId === log.vehicleId);
      const vehRoute = vehSchedule ? db.routes.find((r) => r.id === vehSchedule.routeId) : undefined;
      destCity = vehRoute?.destination;
    }
    if (!destCity && log.assignedRouteName && log.assignedRouteName.includes('→')) {
      destCity = log.assignedRouteName.split('→').pop()?.trim();
    }
    if (!destCity) continue;

    let cityRow = cityFlowMap.get(destCity);
    if (!cityRow) {
      cityRow = {
        destination: destCity,
        entriesToday: 0,
        exitsToday: 0,
        totalToday: 0,
        netFlow: 0,
        insideNow: 0,
        scheduledToday: 0,
        minibusCount: 0,
        busCount: 0,
        startingFareEtb: 0,
        lastEventAt: null,
      };
      cityFlowMap.set(destCity, cityRow);
    }

    if (log.direction === 'Entry') {
      cityRow.entriesToday += 1;
    } else if (log.direction === 'Exit') {
      cityRow.exitsToday += 1;
    }
    cityRow.totalToday = cityRow.entriesToday + cityRow.exitsToday;
    cityRow.netFlow = cityRow.entriesToday - cityRow.exitsToday;
    if (!cityRow.lastEventAt || new Date(log.timestamp).getTime() > new Date(cityRow.lastEventAt).getTime()) {
      cityRow.lastEventAt = log.timestamp;
    }
  }

  const topCityFlows = Array.from(cityFlowMap.values())
    .sort(
      (a, b) =>
        b.totalToday - a.totalToday ||
        b.insideNow - a.insideNow ||
        b.scheduledToday - a.scheduledToday ||
        a.destination.localeCompare(b.destination)
    )
    .slice(0, 10);

  const lastVerifiedEventAt = db.vehicleGateLogs[0]?.timestamp || null;
  const trafficSummary: StationTrafficSummary = {
    confirmedInsideCount,
    confirmedOutsideCount,
    confirmedInServiceCount,
    confirmedOutsideTotalCount,
    confirmedEnteredLastHour,
    confirmedExitedLastHour,
    todayEnteredTotal,
    todayExitedTotal,
    topCityFlows,
    estimatedNextHourEntries,
    predictionBasisLabel: `Estimated from ${historicalHourlyBaseline} historical hourly avg + ${scheduledReturningNextHour} scheduled turnaround arrival(s)`,
    scheduledReturningNextHour,
    historicalHourlyBaseline,
    totalRegisteredVehicles: db.vehicles.length,
    totalVerifiedVehicles: verifiedVehicles.length,
    lastVerifiedEventAt,
    destinationBreakdown: Array.from(destMap.values()).sort(
      (a, b) =>
        b.availableVehiclesInsideCount - a.availableVehiclesInsideCount ||
        b.totalVehicles - a.totalVehicles ||
        a.destination.localeCompare(b.destination)
    ),
  };

  return {
    serverGeneratedAt: nowIso,
    settings: db.settings,
    routes: activeRoutes,
    companies: db.companies.map((c) => ({
      id: c.id,
      name: c.name,
      code: c.code,
      verificationStatus: c.verificationStatus,
      assignedRouteIds: c.assignedRouteIds,
      contactPhone: c.contactPhone,
    })),
    gates: db.gates,
    schedules,
    availableVehicles,
    gateQueueSummaries,
    tariffs: db.tariffs.filter((t) => activeRouteIds.has(t.routeId)),
    facilities: db.facilities,
    announcements: db.announcements,
    latestNews: sortPublicNews(db.newsPosts.filter((p) => isNewsPostActivePublic(p, nowMs))).slice(0, 6),
    fareHistory: db.fareHistory.slice(0, 20),
    lostFound: db.lostFound.map((item) => ({
      ...item,
      contactDetails: item.reportKind === 'Found' ? item.contactDetails : 'Contact via Station Lost & Found Desk',
    })),
    trafficSummary,
    recentGateActivity,
  };
}
