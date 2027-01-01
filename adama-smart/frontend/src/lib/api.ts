import type {
  Announcement,
  AuditLog,
  BarrierCommand,
  BarrierState,
  CapacityState,
  DeviceErrorLog,
  Driver,
  DriverEmergencyAlert,
  DistanceHistoryRecord,
  FareHistoryRecord,
  Gate,
  GateDirection,
  GateScanMethod,
  GateSecurityAttempt,
  InAppNotification,
  LanguageCode,
  LostFoundItem,
  NewsCategory,
  NewsPost,
  OccupancySourceType,
  ParcelCategory,
  ParcelComplaint,
  ParcelComplaintIssueType,
  ParcelDeliveryStatus,
  ParcelPaymentMethod,
  ParcelPaymentRecord,
  ParcelPricingRule,
  ParcelScanEventType,
  ParcelServiceType,
  ParcelShipment,
  ParcelSize,
  PassengerReport,
  PreviousTariffRecord,
  PublicParcelTrackingView,
  PublicVehicleStatus,
  PaymentProvider,
  QueueEntry,
  RefundRequest,
  RefundRequestStatus,
  Route,
  ScannerDevice,
  ScheduleTrip,
  SeatHold,
  StationFacility,
  StationSettings,
  Tariff,
  TariffServiceType,
  Ticket,
  TicketPayment,
  TransportCompany,
  UserAccount,
  Vehicle,
  VehicleGateLog,
  VehicleLevel,
  VehiclePresenceStatus,
  VehicleVisit,
  SafetySensorState,
} from '@/types';

export interface CapacityInfo {
  reservedCount: number;
  boardedCount: number;
  passengersInside: number | null;
  seatsRemaining: number;
  verifiedAvailableSeats?: number | null;
  capacityState: CapacityState;
  publicStatus?: PublicVehicleStatus;
  isOperating: boolean;
  occupancySource: OccupancySourceType;
  occupancySourceLabel: string;
  lastUpdatedAt: string;
  updatedBy?: string;
  vehiclePresenceStatus?: VehiclePresenceStatus;
  lastGateEventAt?: string;
}

export interface GateQueueSummary {
  gateId: string;
  gateNumber: string;
  waitingCount: number;
  calledNumbers: string[];
  boardedCount: number;
}

export interface PublicGateActivityItem {
  id: string;
  logCode: string;
  direction: GateDirection;
  gateCheckpoint: string;
  timestamp: string;
  vehicleType: Vehicle['vehicleType'];
  vehicleLevel?: VehicleLevel;
  registrationNumber: string;
  publicVehicleRef: string;
  companyName: string;
  newVehicleStatus: VehiclePresenceStatus;
  plateVerificationStatus: VehicleGateLog['plateVerificationStatus'];
}

export interface DestinationAvailabilitySummary {
  destination: string;
  destinationId?: string;
  distanceKm?: number;
  estimatedDurationMin?: number;
  region?: string;
  zone?: string;
  totalVehicles: number;
  minibusCount: number;
  busCount: number;
  insideStationVehicles: number;
  availableMinibusesInsideCount: number;
  availableBusesInsideCount: number;
  availableVehiclesInsideCount: number;
  operatingVehicles: number;
  boardingVehicles: number;
  verifiedOpenSeats: number | null;
  vehiclesWithVerifiedSeats: number;
  startingFareEtb: number;
}

export interface PublicAvailableVehicle {
  id: string;
  vehicleId: string;
  vehicleCode?: string;
  registrationNumber: string;
  publicVehicleRef: string;
  vehicleType: Vehicle['vehicleType'];
  vehicleLevel?: VehicleLevel;
  model: string;
  capacity: number;
  availableSeats: number;
  verifiedAvailableSeats: number | null;
  seatsSourceLabel: string;
  companyId: string;
  companyName: string;
  companyCode?: string;
  routeId: string;
  routeName: string;
  destination: string;
  destinationId?: string;
  region?: string;
  zone?: string;
  distanceKm?: number;
  estimatedDurationMin?: number;
  officialFareEtb: number;
  stationStatus: 'INSIDE STATION';
  vehiclePresenceStatus: VehiclePresenceStatus;
  enteredAt: string;
  entryGateCheckpoint: string;
  departureTime?: string;
  departureInfoLabel: string;
  gateNumber?: string;
  scheduleId?: string;
  tripStatus?: ScheduleTrip['status'];
  autoPublishedFromGate: boolean;
}

export interface RoadDistanceCalculationResult {
  origin: string;
  destination: string;
  distanceKm: number;
  estimatedDurationMin: number;
  source: string;
  calculationMethod: 'osrm_driving_route' | 'ethiopian_highway_corridor_verified';
  lat?: number;
  lng?: number;
  notes?: string;
}

export interface DestinationTariffOverviewBundle {
  destinations: Route[];
  tariffs: Tariff[];
  fareHistory: FareHistoryRecord[];
  vehicles: Vehicle[];
  schedules: ScheduleTrip[];
  companies: TransportCompany[];
  fareComplaints: PassengerReport[];
}

export interface CityDailyTrafficItem {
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

export interface StationTrafficSummary {
  confirmedInsideCount: number;
  confirmedOutsideCount: number;
  confirmedInServiceCount: number;
  confirmedOutsideTotalCount: number;
  confirmedEnteredLastHour: number;
  confirmedExitedLastHour: number;
  todayEnteredTotal?: number;
  todayExitedTotal?: number;
  topCityFlows?: CityDailyTrafficItem[];
  estimatedNextHourEntries: number;
  predictionBasisLabel: string;
  scheduledReturningNextHour: number;
  historicalHourlyBaseline: number;
  totalRegisteredVehicles: number;
  totalVerifiedVehicles: number;
  lastVerifiedEventAt: string | null;
  destinationBreakdown: DestinationAvailabilitySummary[];
}

export interface PublicScheduleView extends ScheduleTrip {
  route?: Route;
  company?: Pick<TransportCompany, 'id' | 'name' | 'code' | 'verificationStatus'>;
  vehicle?: Pick<
    Vehicle,
    'id' | 'registrationNumber' | 'vehicleType' | 'vehicleLevel' | 'model' | 'capacity' | 'verificationStatus' | 'stationPresenceStatus' | 'lastEntryAt' | 'lastExitAt'
  > & {
    publicVehicleRef?: string;
  };
  driverPublic?: { id: string; fullName: string; verificationStatus: string };
  gate?: Gate;
  capacityInfo?: CapacityInfo;
  autoPublishedFromGate?: boolean;
  entryGateCheckpoint?: string;
}

export interface PublicStationBundle {
  serverGeneratedAt: string;
  settings: StationSettings;
  routes: Route[];
  companies: Pick<TransportCompany, 'id' | 'name' | 'code' | 'verificationStatus' | 'assignedRouteIds' | 'contactPhone'>[];
  gates: Gate[];
  schedules: PublicScheduleView[];
  availableVehicles: PublicAvailableVehicle[];
  gateQueueSummaries?: GateQueueSummary[];
  tariffs: Tariff[];
  facilities: StationFacility[];
  announcements: Announcement[];
  latestNews?: NewsPost[];
  fareHistory?: FareHistoryRecord[];
  lostFound: LostFoundItem[];
  trafficSummary: StationTrafficSummary;
  recentGateActivity: PublicGateActivityItem[];
}

export interface AdminOverviewBundle {
  companies: TransportCompany[];
  vehicles: Vehicle[];
  drivers: Driver[];
  routes: Route[];
  gates: Gate[];
  schedules: ScheduleTrip[];
  tickets: Ticket[];
  queues: QueueEntry[];
  tariffs: Tariff[];
  facilities: StationFacility[];
  announcements: Announcement[];
  lostFound: LostFoundItem[];
  settings: StationSettings;
  users: UserAccount[];
  auditLogs: AuditLog[];
  vehicleGateLogs?: VehicleGateLog[];
}

export interface DriverWorkspaceBundle {
  driver: Driver;
  vehicle?: Vehicle;
  company?: TransportCompany;
  schedules: (ScheduleTrip & { route?: Route; gate?: Gate; vehicle?: Vehicle; capacityInfo?: CapacityInfo })[];
  sosAlerts: DriverEmergencyAlert[];
  recentGateLogs?: VehicleGateLog[];
}

export interface ControlCenterPermissions {
  role: UserAccount['role'];
  canManageFleetAndDrivers: boolean;
  canManageSchedulesAndGates: boolean;
  canManageTariffsAndSettings: boolean;
  canManageLostFoundAndFacilities: boolean;
  canAcknowledgeAndResolveSos: boolean;
  canEscalateSos: boolean;
  canViewPoliceSosNotes: boolean;
  canInvestigateTariffViolations: boolean;
  canInvestigateStolenVehicles: boolean;
  canTriageStationIncidents: boolean;
  canVerifyPoliceReports: boolean;
  canManageUsers: boolean;
  canViewAuditLogs: boolean;
}

export interface ControlCenterBus extends Vehicle {
  companyName: string;
  companyCode: string;
  assignedDriverName?: string;
  assignedDriverLicense?: string;
  activeTripStatus?: ScheduleTrip['status'];
  gps?: ScheduleTrip['gps'];
}

export interface ControlCenterDriver extends Driver {
  companyName: string;
  assignedVehiclePlate?: string;
}

export interface ControlCenterDeparture extends ScheduleTrip {
  routeName: string;
  origin: string;
  destination: string;
  companyName: string;
  vehicleRegNumber: string;
  vehicleModel: string;
  vehicleVerification: string;
  driverName: string;
  driverLicense: string;
  driverVerification: string;
  gateNumber: string;
  gateStatus: string;
  capacityInfo: CapacityInfo;
}

export interface ControlCenterStats {
  totalBuses: number;
  verifiedBuses: number;
  flaggedBuses: number;
  totalDrivers: number;
  verifiedDrivers: number;
  totalDepartures: number;
  boardingCount: number;
  inTransitCount: number;
  delayedCount: number;
  gpsTrackedCount: number;
  reservedPassengers: number;
  verifiedBoardedPassengers: number;
  activeQueueWaiting: number;
  activeSosCount: number;
  totalSosCount: number;
  openComplaintsCount: number;
  trafficIncidentsCount: number;
  safetyIncidentsCount: number;
  lostFoundOpenCount: number;
  insideStationCount: number;
  inServiceVehiclesCount: number;
  outsideStationCount: number;
  gateScansCount: number;
}

export interface ControlCenterBundle {
  permissions: ControlCenterPermissions;
  stats: ControlCenterStats;
  buses: ControlCenterBus[];
  drivers: ControlCenterDriver[];
  departures: ControlCenterDeparture[];
  sosAlerts: DriverEmergencyAlert[];
  reports: PassengerReport[];
  routes: Route[];
  gates: Gate[];
  queues: QueueEntry[];
  companies: TransportCompany[];
  escalationMinutes: number;
  auditLogs: AuditLog[];
  vehicleGateLogs: VehicleGateLog[];
}

const API_BASE_URL = ((import.meta as unknown as { env?: { VITE_API_BASE_URL?: string } }).env?.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

export async function apiRequest<T>(
  path: string,
  options: { method?: string; body?: unknown; token?: string | null } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  const res = await fetch(apiUrl(path), {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function formatTimeEAT(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      timeZone: 'Africa/Addis_Ababa',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '--:--';
  }
}

export function formatDateTimeEAT(iso: string): string {
  try {
    return new Date(iso).toLocaleString([], {
      timeZone: 'Africa/Addis_Ababa',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export interface PublicNewsListResponse {
  posts: NewsPost[];
  featured: NewsPost[];
  pinned: NewsPost[];
  fareHistory: FareHistoryRecord[];
  categoryCounts: Record<string, number>;
  totalPublished: number;
}

export interface PublicNewsDetailResponse {
  post: NewsPost;
  related: NewsPost[];
  routeFareHistory: FareHistoryRecord[];
}

export interface AdminNewsBundle {
  posts: NewsPost[];
  fareHistory: FareHistoryRecord[];
  routes: Route[];
  tariffs: Tariff[];
  stats: {
    total: number;
    published: number;
    scheduled: number;
    drafts: number;
    archived: number;
    expired: number;
    pinned: number;
    fareUpdates: number;
  };
}

export function getLocalizedNewsText(
  post: Pick<NewsPost, 'title' | 'summary' | 'content' | 'translations'>,
  lang: LanguageCode
): { title: string; summary: string; content: string; isTranslated: boolean; activeLang: LanguageCode } {
  if (lang === 'om' && post.translations?.om?.title?.trim()) {
    return {
      title: post.translations.om.title.trim(),
      summary: post.translations.om.summary?.trim() || post.summary,
      content: post.translations.om.content?.trim() || post.content,
      isTranslated: true,
      activeLang: 'om',
    };
  }
  if (lang === 'am' && post.translations?.am?.title?.trim()) {
    return {
      title: post.translations.am.title.trim(),
      summary: post.translations.am.summary?.trim() || post.summary,
      content: post.translations.am.content?.trim() || post.content,
      isTranslated: true,
      activeLang: 'am',
    };
  }
  return {
    title: post.title,
    summary: post.summary,
    content: post.content,
    isTranslated: lang === 'en',
    activeLang: 'en',
  };
}

export function getNewsMediaUrl(mediaId: string, download = false): string {
  return apiUrl(download ? `/api/news/media/${encodeURIComponent(mediaId)}?download=1` : `/api/news/media/${encodeURIComponent(mediaId)}`);
}

export function minutesAgo(iso: string): number {
  return Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
}

export interface ParcelPriceEstimateResponse {
  destinationCity: string;
  stationName: string;
  baseFeeEtb: number;
  weightChargeEtb: number;
  sizeMultiplier: number;
  expressMultiplier: number;
  totalEtb: number;
  estimatedTransitHours: number;
}

export interface MyParcelsBundle {
  sent: ParcelShipment[];
  incoming: ParcelShipment[];
  payments: ParcelPaymentRecord[];
  complaints: ParcelComplaint[];
}

export interface ParcelOperationsBundle {
  parcels: ParcelShipment[];
  pricingRules: ParcelPricingRule[];
  payments: ParcelPaymentRecord[];
  complaints: ParcelComplaint[];
  companies: Pick<TransportCompany, 'id' | 'name' | 'code' | 'verificationStatus'>[];
  vehicles: Pick<Vehicle, 'id' | 'registrationNumber' | 'vehicleType' | 'vehicleLevel' | 'companyId' | 'verificationStatus' | 'stationPresenceStatus'>[];
  drivers: Pick<Driver, 'id' | 'fullName' | 'phone' | 'companyId' | 'assignedVehicleId' | 'verificationStatus'>[];
  schedules: (ScheduleTrip & { route?: Route; vehicleRegNumber?: string; driverName?: string })[];
  stats: {
    totalRequests: number;
    awaitingApproval: number;
    inTransit: number;
    awaitingCollection: number;
    delivered: number;
    delayedOrMissing: number;
    paidRevenueEtb: number;
    unpaidAmountEtb: number;
    openComplaints: number;
  };
}

export interface GateVehicleSummary extends Vehicle {
  companyName: string;
  companyCode: string;
  driverId?: string;
  driverName?: string;
  driverPhone?: string;
  driverLicense?: string;
  driverBadgeCode?: string;
  driverBadgeQrPayload?: string;
  driverVerificationStatus?: string;
}

export interface GateDestinationGroup {
  destination: string;
  routeName: string;
  totalVehicles: number;
  minibusCount: number;
  insideCount: number;
  exitedCount: number;
  waitingCount: number;
  vehicles: GateVehicleSummary[];
}

export interface GatePeriodChartPoint {
  label: string;
  Entries: number;
  Exits: number;
  TotalScans: number;
}

export interface GatePeriodBreakdownRow {
  destination: string;
  entries: number;
  exits: number;
  avgDwellMinutes: number | null;
}

export interface GatePeriodTypeLevelRow {
  vehicleType: string;
  vehicleLevel?: number;
  entries: number;
  exits: number;
  total: number;
}

export interface GatePeriodReport {
  period: 'daily' | 'weekly' | 'monthly';
  label: string;
  entriesCount: number;
  exitsCount: number;
  totalScans: number;
  uniqueVehicles: number;
  avgDwellMinutes: number | null;
  manualVerificationsCount: number;
  rejectedCount: number;
  chartSeries: GatePeriodChartPoint[];
  byDestination: GatePeriodBreakdownRow[];
  byTypeAndLevel?: GatePeriodTypeLevelRow[];
}

export interface GateDashboardBundle {
  vehicles: GateVehicleSummary[];
  routes: Route[];
  companies: TransportCompany[];
  drivers: Driver[];
  logs: VehicleGateLog[];
  securityAttempts: GateSecurityAttempt[];
  scannerDevices: ScannerDevice[];
  vehicleVisits: VehicleVisit[];
  barrierCommands: BarrierCommand[];
  deviceErrorLogs: DeviceErrorLog[];
  stats: {
    totalRegisteredMinibuses: number;
    totalRegisteredVehicles: number;
    verifiedMinibuses: number;
    insideStationCount: number;
    exitedCount: number;
    waitingToEnterCount: number;
    inServiceCount: number;
    totalScans: number;
    todayEntriesCount: number;
    todayExitsCount: number;
    rejectedAttemptsCount: number;
    openVisitsCount: number;
    barrierFaultsCount: number;
    onlineControllersCount: number;
  };
  groupedByDestination: GateDestinationGroup[];
  reports: {
    daily: GatePeriodReport;
    weekly: GatePeriodReport;
    monthly: GatePeriodReport;
  };
}

export type {
  BarrierActionStatus,
  BarrierCommand,
  BarrierState,
  DeviceErrorLog,
  DistanceHistoryRecord,
  FareHistoryRecord,
  GateScanMethod,
  GateSecurityAttempt,
  InAppNotification,
  NewsCategory,
  NewsPost,
  OfflineGateScanItem,
  ParcelCategory,
  ParcelComplaint,
  ParcelComplaintIssueType,
  ParcelDeliveryStatus,
  ParcelPaymentMethod,
  ParcelPaymentRecord,
  ParcelPricingRule,
  ParcelScanEventType,
  ParcelServiceType,
  ParcelShipment,
  ParcelSize,
  PassengerReport,
  PreviousTariffRecord,
  PublicParcelTrackingView,
  QueueEntry,
  RefundRequest,
  RefundRequestStatus,
  RevokedQrTokenRecord,
  SafetySensorState,
  ScannerDevice,
  ScannerType,
  SeatHold,
  TariffServiceType,
  Ticket,
  TicketPayment,
  VehicleLevel,
  VehicleVisit,
} from '@/types';

export interface BookingDestinationOption {
  destination: string;
  distanceKm: number;
  minFareEtb: number;
  availableCount: number;
  freeSeatsTotal: number;
}

export interface BookingMinibusOption {
  scheduleId: string;
  destination: string;
  routeName: string;
  distanceKm: number;
  estimatedDurationMin: number;
  vehiclePlate: string;
  vehicleType: 'Coach Bus' | 'Minibus' | 'Mid-Bus' | 'Express Coach';
  vehicleLevel?: '1' | '2' | '3';
  companyName: string;
  gateNumber: string;
  departureTime: string;
  departureStatus: string;
  officialFareEtb: number;
  totalSeats: number;
  freeSeatsCount: number;
  heldSeatsCount: number;
  freeSeatNumbers: number[];
  reservedSeats: number[];
}

export interface BookingAvailabilityResponse {
  destinations: BookingDestinationOption[];
  minibuses: BookingMinibusOption[];
  holdDurationMinutes: number;
  providers: { id: 'telebirr' | 'cbe_birr' | 'chapa'; name: string; mode: 'test' | 'live' }[];
  digitalTicketingEnabled: boolean;
  paymentAccounts?: import('@/types').PaymentAccountSettings;
}

export interface DailyFinanceTotal {
  date: string;
  bookingsCount?: number;
  confirmedRevenueEtb: number;
  confirmedPaymentsCount: number;
  waitingReviewCount?: number;
  rejectedPaymentsCount?: number;
  failedPaymentsCount: number;
  ticketsSoldCount: number;
  seatsSoldCount: number;
  refundRequestedEtb: number;
  telebirrEtb: number;
  cbeBirrEtb: number;
  chapaEtb: number;
}

export interface AdminBookingFinanceResponse {
  payments: import('@/types').TicketPayment[];
  tickets: import('@/types').Ticket[];
  refundRequests: import('@/types').RefundRequest[];
  activeHolds: import('@/types').SeatHold[];
  dailyTotals: DailyFinanceTotal[];
  todayTotals: DailyFinanceTotal;
  summary: {
    totalConfirmedRevenueEtb: number;
    totalTicketsCount: number;
    confirmedPaymentsCount: number;
    waitingReviewCount?: number;
    rejectedPaymentsCount?: number;
    failedPaymentsCount: number;
    pendingRefundsCount: number;
    totalRefundAmountEtb: number;
  };
}


