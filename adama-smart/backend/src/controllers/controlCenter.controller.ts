import type { Response } from 'express';
import { getDb } from '../database';
import type { AuthedRequest } from '../middleware/auth';
import { runEscalationCheck } from '../services/sos.service';
import { computeCapacityInfo } from '../services/station.service';

// Central multi-agency command view for Station Admin, City Police, Traffic Police, and Super Admin
// with strictly enforced role permissions.
export function getControlCenterSummary(req: AuthedRequest, res: Response) {
  const db = getDb();
  runEscalationCheck(db);
  const user = req.currentUser!;
  const isStationOrSuper = user.role === 'station_admin' || user.role === 'super_admin';
  const isCityPoliceOrSuper = user.role === 'city_police' || user.role === 'super_admin';
  const isTrafficPoliceOrSuper = user.role === 'traffic_police' || user.role === 'super_admin';

  const permissions = {
    role: user.role,
    canManageFleetAndDrivers: isStationOrSuper,
    canManageSchedulesAndGates: isStationOrSuper,
    canManageTariffsAndSettings: isStationOrSuper,
    canManageLostFoundAndFacilities: isStationOrSuper,
    canAcknowledgeAndResolveSos: isCityPoliceOrSuper,
    canEscalateSos: isStationOrSuper || isCityPoliceOrSuper,
    canViewPoliceSosNotes: isCityPoliceOrSuper,
    canInvestigateTariffViolations: isTrafficPoliceOrSuper,
    canInvestigateStolenVehicles: isCityPoliceOrSuper,
    canTriageStationIncidents: true,
    canVerifyPoliceReports: user.role === 'city_police' || user.role === 'traffic_police' || user.role === 'super_admin',
    canManageUsers: user.role === 'super_admin',
    canViewAuditLogs: isStationOrSuper || user.role === 'city_police',
  };

  const buses = db.vehicles.map((v) => {
    const company = db.companies.find((c) => c.id === v.companyId);
    const assignedDriver = db.drivers.find((d) => d.assignedVehicleId === v.id);
    const activeTrip = db.schedules.find(
      (s) => s.vehicleId === v.id && (s.status === 'Boarding' || s.status === 'Departed' || s.status === 'In Transit' || s.status === 'Delayed')
    );
    return {
      ...v,
      companyName: company?.name || 'Unassigned',
      companyCode: company?.code || '—',
      assignedDriverName: assignedDriver?.fullName,
      assignedDriverLicense: assignedDriver?.licenseNumber,
      activeTripStatus: activeTrip?.status,
      gps: activeTrip?.gps,
    };
  });

  const drivers = db.drivers.map((d) => {
    const company = db.companies.find((c) => c.id === d.companyId);
    const assignedVehicle = db.vehicles.find((v) => v.id === d.assignedVehicleId);
    return {
      ...d,
      companyName: company?.name || 'Unassigned',
      assignedVehiclePlate: assignedVehicle?.registrationNumber,
    };
  });

  const departures = db.schedules.map((s) => {
    const route = db.routes.find((r) => r.id === s.routeId);
    const company = db.companies.find((c) => c.id === s.companyId);
    const vehicle = db.vehicles.find((v) => v.id === s.vehicleId);
    const driver = db.drivers.find((d) => d.id === s.driverId);
    const gate = db.gates.find((g) => g.id === s.gateId);
    return {
      ...s,
      routeName: route?.name || 'Unknown Route',
      origin: route?.origin || 'Adama',
      destination: route?.destination || 'Unknown',
      companyName: company?.name || 'Unknown Company',
      vehicleRegNumber: vehicle?.registrationNumber || 'N/A',
      vehicleModel: vehicle?.model || '',
      vehicleVerification: vehicle?.verificationStatus || 'Pending',
      driverName: driver?.fullName || 'N/A',
      driverLicense: driver?.licenseNumber || 'N/A',
      driverVerification: driver?.verificationStatus || 'Pending',
      gateNumber: gate?.gateNumber || 'TBD',
      gateStatus: gate?.status || 'Available',
      capacityInfo: computeCapacityInfo(s, db.tickets, db.queues, vehicle),
    };
  });

  // Traffic police receives situational SOS awareness without confidential City Police criminal notes
  const sosAlerts = db.sosAlerts.map((a) =>
    permissions.canViewPoliceSosNotes
      ? a
      : {
          ...a,
          policeNotes: [],
          cancellationReason: undefined,
        }
  );

  const activeSosCount = db.sosAlerts.filter(
    (a) => a.status !== 'Resolved' && a.status !== 'False Alarm / Cancelled'
  ).length;

  const stats = {
    totalBuses: db.vehicles.length,
    verifiedBuses: db.vehicles.filter((v) => v.verificationStatus === 'Verified').length,
    flaggedBuses: db.vehicles.filter((v) => v.verificationStatus !== 'Verified').length,
    totalDrivers: db.drivers.length,
    verifiedDrivers: db.drivers.filter((d) => d.verificationStatus === 'Verified').length,
    totalDepartures: db.schedules.length,
    boardingCount: db.schedules.filter((s) => s.status === 'Boarding').length,
    inTransitCount: db.schedules.filter((s) => s.status === 'In Transit' || s.status === 'Departed').length,
    delayedCount: db.schedules.filter((s) => s.status === 'Delayed').length,
    gpsTrackedCount: db.schedules.filter((s) => Boolean(s.gps)).length,
    reservedPassengers: db.schedules.reduce((acc, s) => acc + s.reservedSeats.length, 0),
    verifiedBoardedPassengers: db.tickets.filter((tk) => tk.status === 'Used').length,
    activeQueueWaiting: db.queues.filter((q) => q.status === 'Waiting' || q.status === 'Called').length,
    activeSosCount,
    totalSosCount: db.sosAlerts.length,
    openComplaintsCount: db.reports.filter((r) => r.status !== 'Resolved' && r.status !== 'Rejected').length,
    trafficIncidentsCount: db.reports.filter((r) => r.type === 'tariff_violation').length,
    safetyIncidentsCount: db.reports.filter((r) => r.type === 'stolen_vehicle' || r.type === 'station_incident').length,
    lostFoundOpenCount: db.lostFound.filter((l) => l.status !== 'Returned' && l.status !== 'Closed').length,
    insideStationCount: db.vehicles.filter((v) => v.stationPresenceStatus === 'Inside Station').length,
    inServiceVehiclesCount: db.vehicles.filter((v) => v.stationPresenceStatus === 'In Service').length,
    outsideStationCount: db.vehicles.filter(
      (v) =>
        !v.stationPresenceStatus ||
        v.stationPresenceStatus === 'Outside Station' ||
        v.stationPresenceStatus === 'Departed' ||
        v.stationPresenceStatus === 'Exited' ||
        v.stationPresenceStatus === 'Waiting to Enter'
    ).length,
    gateScansCount: db.vehicleGateLogs.length,
  };

  res.json({
    permissions,
    stats,
    buses,
    drivers,
    departures,
    sosAlerts,
    reports: db.reports,
    routes: db.routes,
    gates: db.gates,
    queues: db.queues,
    companies: db.companies,
    escalationMinutes: db.settings.sosEscalationMinutes,
    auditLogs: permissions.canViewAuditLogs ? db.auditLogs : [],
    vehicleGateLogs: db.vehicleGateLogs,
  });
}
