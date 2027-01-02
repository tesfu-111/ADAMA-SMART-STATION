export type UserRole =
  | 'super_admin'
  | 'station_admin'
  | 'station_employee'
  | 'company_admin'
  | 'driver'
  | 'passenger'
  | 'traffic_police'
  | 'city_police';

export type LanguageCode = 'en' | 'om' | 'am' | 'ti' | 'wal';

export type TripStatus =
  | 'Scheduled'
  | 'Boarding'
  | 'Boarding Closed'
  | 'Departed'
  | 'In Transit'
  | 'Arrived'
  | 'Cancelled'
  | 'Delayed';

export type GateStatus =
  | 'Available'
  | 'Assigned'
  | 'Boarding'
  | 'Boarding Closed'
  | 'Maintenance';

export type TicketStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Cancelled'
  | 'Used'
  | 'Expired';

export type CapacityState = 'Available' | 'Nearly Full' | 'Full';

export type PublicVehicleStatus =
  | 'Available'
  | 'Boarding'
  | 'Almost Full'
  | 'Full'
  | 'Delayed'
  | 'In Service'
  | 'Not in Service';

export type OccupancySourceType = 'live_verified' | 'manual_update' | 'reservations_only';

export interface OccupancyRecord {
  passengersInside: number;
  source: 'live_verified' | 'manual_update';
  updatedAt: string;
  updatedBy: string;
  note?: string;
}

export type QueueEntryStatus = 'Waiting' | 'Called' | 'Boarded' | 'Skipped';

export type VerificationStatus = 'Pending' | 'Verified' | 'Rejected' | 'Suspended';

export type SOSIncidentType =
  | 'Robbery or theft on the road'
  | 'Vehicle hijacking or attempted hijacking'
  | 'Assault or physical attack'
  | 'Threats or intimidation'
  | 'Passenger or cargo theft'
  | 'Roadside emergency'
  | 'Other urgent safety incident';

export type SOSStatus =
  | 'SOS Submitted'
  | 'Alert Sent'
  | 'Acknowledged by Police'
  | 'Response in Progress'
  | 'Resolved'
  | 'False Alarm / Cancelled';

export type ReportType = 'tariff_violation' | 'stolen_vehicle' | 'station_incident';

export type ReportStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Verified'
  | 'Assigned'
  | 'Investigating'
  | 'Resolved'
  | 'Rejected';

export type LostFoundStatus =
  | 'Reported'
  | 'Found'
  | 'Matching'
  | 'Owner Contacted'
  | 'Returned'
  | 'Closed';

export type AuthProvider = 'password' | 'google' | 'apple';

export interface UserAccount {
  id: string;
  email: string;
  username?: string;
  fullName: string;
  phone: string;
  role: UserRole;
  authProvider?: AuthProvider;
  companyId?: string;
  driverId?: string;
  stationCity?: string;
  status: 'Active' | 'Suspended';
  preferredLanguage: LanguageCode;
  notificationPrefs: {
    departureReminders: boolean;
    gateChanges: boolean;
    boardingAlerts: boolean;
    announcements: boolean;
  };
  totpEnabled?: boolean;
  createdAt: string;
}

export interface TransportCompany {
  id: string;
  name: string;
  code: string;
  licenseNumber: string;
  contactPhone: string;
  contactEmail: string;
  verificationStatus: VerificationStatus;
  assignedRouteIds: string[];
  createdAt: string;
}

export type VehiclePresenceStatus =
  | 'Waiting to Enter'
  | 'Inside Station'
  | 'Departed'
  | 'Exited'
  | 'Outside Station'
  | 'In Service';
export type GateDirection = 'Entry' | 'Exit';
export type PlateVerificationStatus = 'Matched' | 'Mismatch' | 'Not Used' | 'Unreadable';
export type GateScanMethod = 'Automatic QR' | 'Manual Verification';
export type ScannerType = 'Fixed Network' | 'Handheld USB';
export type BarrierActionStatus = 'OPEN_TRIGGERED' | 'KEEP_CLOSED' | 'NOT_CONFIGURED';
export type BarrierState = 'CLOSED' | 'OPENING' | 'OPEN' | 'CLOSING' | 'FAULT';

export interface SafetySensorState {
  vehicleLoopOccupied: boolean;
  photocellClear: boolean;
  emergencyStopPressed: boolean;
  manualReleaseEngaged: boolean;
}

export interface ScannerDevice {
  id: string;
  deviceCode: string;
  name: string;
  scannerType: ScannerType;
  direction: GateDirection;
  gateCheckpoint: string;
  assignedRouteId?: string;
  barrierEnabled: boolean;
  barrierControllerUrl?: string;
  apiKeyPreview: string;
  status: 'Active' | 'Disabled';
  lastSeenAt?: string;
  lastScanCount: number;
  barrierState?: BarrierState;
  safetySensors?: SafetySensorState;
  lastBarrierActionAt?: string;
  lastFaultMessage?: string;
  lastFaultAt?: string;
  heartbeatIntervalSec?: number;
  controllerHost?: string;
  createdAt: string;
}

export interface VehicleVisit {
  id: string;
  visitCode: string;
  vehicleId: string;
  registrationNumber: string;
  vehicleCode?: string;
  driverId?: string;
  driverName?: string;
  companyId: string;
  routeId?: string;
  assignedRouteName?: string;
  status: 'OPEN' | 'CLOSED';
  entryEventId: string;
  entryGateCheckpoint: string;
  entryTime: string;
  exitEventId?: string;
  exitGateCheckpoint?: string;
  exitTime?: string;
  dwellMinutes?: number;
}

export interface BarrierCommand {
  id: string;
  commandCode: string;
  gateDeviceId: string;
  gateDeviceCode: string;
  gateCheckpoint: string;
  direction: GateDirection;
  command: 'OPEN_GATE' | 'KEEP_CLOSED';
  source: 'AUTO_SCAN' | 'MANUAL_OVERRIDE' | 'SAFETY_INTERLOCK';
  executionState: 'PENDING' | 'EXECUTED' | 'EXPIRED' | 'BLOCKED' | 'FAULT';
  idempotencyKey: string;
  issuedAt: string;
  expiresAt: string;
  acknowledgedAt?: string;
  hmacSignature: string;
  vehicleId?: string;
  registrationNumber?: string;
  authorizedBy: string;
  reason?: string;
  faultCode?: string;
}

export interface DeviceErrorLog {
  id: string;
  deviceId: string;
  deviceCode: string;
  gateCheckpoint: string;
  severity: 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL';
  code: string;
  message: string;
  acknowledged: boolean;
  acknowledgedBy?: string;
  timestamp: string;
}

export interface RevokedQrTokenRecord {
  tokenHash: string;
  tokenPreview: string;
  version: number;
  revokedAt: string;
  revokedBy: string;
  reason: string;
}

export interface OfflineGateScanItem {
  id: string;
  idempotencyKey: string;
  qrInput: string;
  direction: GateDirection;
  gateCheckpoint: string;
  scannerDeviceId?: string;
  expectedRouteId?: string;
  detectedPlate?: string;
  plateConfidenceNote?: string;
  scanMethod: GateScanMethod;
  manualVerificationReason?: string;
  capturedAt: string;
  syncStatus: 'Pending Sync' | 'Syncing' | 'Failed';
  lastError?: string;
}

export interface VehicleGateLog {
  id: string;
  logCode: string;
  direction: GateDirection;
  driverId: string;
  driverName: string;
  badgeCode: string;
  vehicleId: string;
  vehicleCode?: string;
  vehicleType?: string;
  vehicleLevel?: VehicleLevel;
  expectedPlate: string;
  companyId: string;
  companyName: string;
  assignedRouteName?: string;
  destination?: string;
  gateCheckpoint: string;
  scannerDeviceId?: string;
  scannerDeviceCode?: string;
  scannerType?: ScannerType;
  barrierCommand?: 'OPEN_GATE' | 'KEEP_CLOSED';
  barrierStatus?: BarrierActionStatus;
  previousVehicleStatus: VehiclePresenceStatus;
  newVehicleStatus: VehiclePresenceStatus;
  assignedTripId?: string;
  assignedTripStatus?: TripStatus;
  plateVerificationStatus: PlateVerificationStatus;
  detectedPlate?: string;
  plateConfidenceNote?: string;
  scanMethod?: GateScanMethod;
  manualVerificationReason?: string;
  entryTimestamp?: string;
  dwellMinutes?: number;
  capturedAt?: string;
  syncedOffline?: boolean;
  scannedByUserId: string;
  scannedByName: string;
  scannedByRole: UserRole;
  timestamp: string;
  mismatchOverrideReason?: string;
  exitFeeEtb?: number;
  exitFeeStatus?: 'paid_wallet' | 'paid_manual' | 'waived' | 'insufficient_balance' | 'not_applicable';
  exitTicketId?: string;
  exitTicketNumber?: string;
  walletBalanceAfterEtb?: number;
}

export interface GateSecurityAttempt {
  id: string;
  scannedCode: string;
  directionAttempted: GateDirection | 'Auto';
  gateCheckpoint: string;
  scannerDeviceId?: string;
  scannerDeviceCode?: string;
  status:
    | 'Rejected - Unregistered'
    | 'Rejected - Unverified'
    | 'Rejected - Revoked QR'
    | 'Blocked - Duplicate/Sequence'
    | 'Blocked - Route Mismatch'
    | 'Blocked - Scanner Auth/Direction';
  reason: string;
  actorName: string;
  timestamp: string;
}

export type VehicleLevel = 1 | 2 | 3;
export type VehicleCategory = 'Minibus' | 'Bus';

export interface LocalizedLabel {
  en: string;
  om: string;
  am: string;
}

export type VehicleLevelNameMap = Record<VehicleLevel, LocalizedLabel>;

export interface RouteAssignmentHistoryRecord {
  id: string;
  oldRouteId?: string;
  oldRouteName: string;
  newRouteId: string;
  newRouteName: string;
  reason: string;
  effectiveDate: string;
  changedById: string;
  changedByName: string;
  changedByRole: UserRole;
  changedAt: string;
}

export interface Vehicle {
  id: string;
  vehicleCode?: string;
  qrToken?: string;
  qrVersion?: number;
  qrIssuedAt?: string;
  qrPayload?: string;
  revokedQrTokens?: RevokedQrTokenRecord[];
  registrationNumber: string;
  vehicleType: 'Minibus' | 'Bus' | 'Coach Bus' | 'Mid-Bus' | 'Express Coach';
  vehicleLevel?: VehicleLevel;
  companyId: string;
  capacity: number;
  model: string;
  year: number;
  startingStation?: string;
  destination?: string;
  assignedRouteId?: string;
  assignedRouteName?: string;
  assignedRouteEffectiveDate?: string;
  insurancePolicy: string;
  insuranceExpiry: string;
  documentRef: string;
  verificationStatus: VerificationStatus;
  stationPresenceStatus?: VehiclePresenceStatus;
  lastEntryAt?: string;
  lastExitAt?: string;
  lastGateEventId?: string;
  createdAt: string;
}

export interface Driver {
  id: string;
  userId?: string;
  fullName: string;
  phone: string;
  licenseNumber: string;
  licenseExpiry: string;
  companyId: string;
  assignedVehicleId?: string;
  assignedRouteId?: string;
  assignedRouteName?: string;
  assignedRouteEffectiveDate?: string;
  routeNoticePending?: boolean;
  routeHistory?: RouteAssignmentHistoryRecord[];
  verificationStatus: VerificationStatus;
  badgeCode?: string;
  badgeQrPayload?: string;
  createdAt: string;
}

export interface DistanceHistoryRecord {
  distanceKm: number;
  source: string;
  updatedBy: string;
  updatedAt: string;
  notes?: string;
}

export interface Route {
  id: string;
  destinationId?: string;
  name: string;
  origin: string;
  startingStation?: string;
  destination: string;
  region?: string;
  zone?: string;
  routeDescription?: string;
  intermediateStops: string[];
  estimatedDurationMin: number;
  distanceKm: number;
  distanceVerified?: boolean;
  distanceSource?: string;
  distanceUpdatedAt?: string;
  distanceUpdatedBy?: string;
  distanceHistory?: DistanceHistoryRecord[];
  lat?: number;
  lng?: number;
  status: 'Active' | 'Suspended';
}

export interface Gate {
  id: string;
  gateNumber: string;
  name: string;
  zone: string;
  status: GateStatus;
  currentScheduleId?: string;
}

export interface ScheduleTrip {
  id: string;
  routeId: string;
  companyId: string;
  vehicleId: string;
  driverId: string;
  gateId: string;
  departureTime: string;
  expectedArrivalTime: string;
  officialFareEtb: number;
  totalSeats: number;
  reservedSeats: number[];
  status: TripStatus;
  published: boolean;
  startedAt?: string;
  arrivedAt?: string;
  lastStatusUpdatedAt?: string;
  occupancy?: OccupancyRecord;
  gps?: {
    lat: number;
    lng: number;
    speedKmh: number;
    updatedAt: string;
  };
}

export type PaymentProvider = 'telebirr' | 'cbe_birr' | 'chapa';
export type SeatHoldStatus = 'ACTIVE' | 'CONVERTED' | 'EXPIRED' | 'RELEASED';
export type TicketPaymentStatus =
  | 'INITIATED'
  | 'PENDING'
  | 'AWAITING_REVIEW'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'FAILED';
export type RefundRequestStatus = 'REQUESTED' | 'APPROVED' | 'REFUNDED' | 'REJECTED';

export interface PaymentAccountSettings {
  telebirrAccountName: string;
  telebirrNumber: string;
  cbeAccountName: string;
  cbeAccountNumber: string;
  isDemoPaymentAccounts?: boolean;
  updatedAt?: string;
  updatedByName?: string;
}

export interface PaymentDeliveryLogEntry {
  channel: 'notification' | 'email' | 'sms';
  target: string;
  sentAt: string;
  mode: 'demo' | 'live';
}

export interface Ticket {
  id: string;
  ticketCode: string;
  bookingCode?: string;
  qrToken?: string;
  scheduleId: string;
  passengerUserId?: string;
  passengerName: string;
  passengerPhone: string;
  seatNumber: number;
  seatNumbers?: number[];
  seatCount?: number;
  fareEtb: number;
  totalAmountEtb?: number;
  paymentStatus:
    | 'Pay at station'
    | 'Paid (Station Desk)'
    | 'Paid (Telebirr)'
    | 'Paid (CBE Birr)'
    | 'Paid (Chapa)';
  paymentProvider?: PaymentProvider;
  paymentRef?: string;
  paidAt?: string;
  vehiclePlate?: string;
  destination?: string;
  departureTime?: string;
  signature?: string;
  status: TicketStatus;
  qrPayload: string;
  queueNumber?: string;
  boardedAt?: string;
  verifiedBy?: string;
  createdAt: string;
}

export interface SeatHold {
  id: string;
  bookingCode?: string;
  scheduleId: string;
  seatNumbers: number[];
  seatCount: number;
  passengerUserId?: string;
  passengerName: string;
  passengerPhone: string;
  unitFareEtb: number;
  totalAmountEtb: number;
  status: SeatHoldStatus;
  expiresAt: string;
  convertedTicketId?: string;
  createdAt: string;
  updatedAt: string;
}

// -------------------- AUTOMATIC EXIT-FEE & DRIVER WALLET --------------------

export type WalletPaymentProvider = 'telebirr' | 'cbe_birr' | 'chapa' | 'station_office' | 'system';

export type ExitTicketPaymentMethod =
  | 'wallet'
  | 'manual_cash'
  | 'manual_telebirr'
  | 'manual_cbe_birr'
  | 'manual_chapa';

export type WalletTransactionType = 'TOP_UP' | 'EXIT_FEE_DEBIT' | 'REFUND' | 'MANUAL_ADJUSTMENT';

export type WalletTransactionStatus = 'completed' | 'failed' | 'pending' | 'refunded';

export type ExitTicketStatus = 'valid' | 'refunded' | 'void';

export type ExitTicketVerificationVerdict =
  | 'VALID'
  | 'INVALID'
  | 'FAKE'
  | 'EXPIRED'
  | 'REUSED'
  | 'REFUNDED';

export interface ExitFeeRule {
  id: string;
  label: string;
  scope: 'vehicle_type' | 'route' | 'default';
  vehicleType?: string;
  vehicleLevel?: VehicleLevel;
  routeId?: string;
  routeName?: string;
  feeEtb: number;
  active: boolean;
  updatedByName: string;
  updatedByRole: UserRole;
  updatedAt: string;
}

export interface DriverWallet {
  driverId: string;
  driverName: string;
  badgeCode?: string;
  balanceEtb: number;
  currency: 'ETB';
  totalToppedUpEtb: number;
  totalDeductedEtb: number;
  totalRefundedEtb: number;
  updatedAt: string;
}

export interface WalletTransaction {
  id: string;
  txCode: string;
  driverId: string;
  driverName: string;
  type: WalletTransactionType;
  amountEtb: number;
  balanceBeforeEtb: number;
  balanceAfterEtb: number;
  provider: WalletPaymentProvider;
  status: WalletTransactionStatus;
  paymentRef: string;
  idempotencyKey?: string;
  exitTicketId?: string;
  exitTicketNumber?: string;
  vehiclePlate?: string;
  companyId?: string;
  companyName?: string;
  failureReason?: string;
  recordedByUserId: string;
  recordedByName: string;
  recordedByRole: UserRole;
  reason: string;
  testMode: boolean;
  createdAt: string;
}

export interface ExitTicket {
  id: string;
  ticketNumber: string;
  qrPayload: string;
  signature: string;
  status: ExitTicketStatus;
  stationName: string;
  vehicleId: string;
  plate: string;
  vehicleType: string;
  vehicleLevel?: VehicleLevel;
  driverId: string;
  driverName: string;
  companyId: string;
  companyName: string;
  routeId: string;
  routeName: string;
  destination: string;
  feeEtb: number;
  feeRuleLabel: string;
  paymentMethod: ExitTicketPaymentMethod;
  paymentTxId?: string;
  paymentRef?: string;
  walletBalanceAfterEtb?: number;
  gateCheckpoint: string;
  gateLogId?: string;
  visitId?: string;
  tripId?: string;
  idempotencyKey?: string;
  issuedAt: string;
  expiresAt: string;
  processedByUserId: string;
  processedByName: string;
  processedByRole: UserRole;
  overrideReason?: string;
  printCount: number;
  lastPrintedAt?: string;
  roadCheckCount: number;
  firstRoadCheckedAt?: string;
  lastRoadCheckedAt?: string;
  lastCheckedByOfficer?: string;
  refundedAt?: string;
  refundedByName?: string;
  refundReason?: string;
}

export interface ExitTicketVerificationResult {
  valid: boolean;
  verdict: ExitTicketVerificationVerdict;
  message: string;
  ticket?: {
    ticketNumber: string;
    plate: string;
    vehicleType: string;
    vehicleLevel?: VehicleLevel;
    driverName: string;
    companyName: string;
    stationName: string;
    destination: string;
    feeEtb: number;
    paymentMethod: ExitTicketPaymentMethod;
    paid: boolean;
    issuedAt: string;
    expiresAt: string;
    status: ExitTicketStatus;
    roadCheckCount: number;
    firstRoadCheckedAt?: string;
    lastCheckedByOfficer?: string;
  };
  checkedAt: string;
  checkedByOfficer: string;
}


export interface TicketPayment {
  id: string;
  paymentRef: string;
  bookingCode?: string;
  idempotencyKey: string;
  holdId: string;
  scheduleId: string;
  ticketId?: string;
  ticketCode?: string;
  passengerUserId?: string;
  seatNumbers?: number[];
  seatCount?: number;
  destination?: string;
  vehiclePlate?: string;
  departureTime?: string;
  provider: PaymentProvider;
  mode: 'test' | 'live' | 'manual';
  payerName: string;
  payerPhone: string;
  amountEtb: number;
  currency: 'ETB';
  status: TicketPaymentStatus;
  providerTxRef?: string;
  receiptReferenceNumber?: string;
  receiptFileName?: string;
  receiptMimeType?: string;
  receiptSizeBytes?: number;
  receiptUploadedAt?: string;
  receiverAccountName?: string;
  receiverAccountNumber?: string;
  reviewStatus?: 'WAITING' | 'APPROVED' | 'REJECTED';
  reviewedById?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  deliveryLog?: PaymentDeliveryLogEntry[];
  failureReason?: string;
  confirmedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RefundRequest {
  id: string;
  refundCode: string;
  ticketId: string;
  ticketCode: string;
  paymentId?: string;
  paymentRef?: string;
  scheduleId: string;
  destination?: string;
  vehiclePlate?: string;
  passengerName: string;
  passengerPhone: string;
  provider: PaymentProvider | 'station_desk';
  amountEtb: number;
  reason: string;
  status: RefundRequestStatus;
  processedBy?: string;
  processedAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface QueueEntry {
  id: string;
  queueNumber: string;
  sequence: number;
  scheduleId: string;
  gateId: string;
  passengerUserId?: string;
  passengerName: string;
  passengerPhone: string;
  ticketCode?: string;
  status: QueueEntryStatus;
  createdAt: string;
  updatedAt: string;
}

export type TariffServiceType = 'Standard' | 'Express' | 'VIP' | 'Short-Distance Shuttle';

export interface PreviousTariffRecord {
  officialFareEtb: number;
  effectiveDate: string;
  authorityRef: string;
  updatedByName?: string;
  recordedAt: string;
  notes?: string;
}

export interface Tariff {
  id: string;
  routeId: string;
  vehicleType: string;
  vehicleLevel?: VehicleLevel;
  serviceType?: TariffServiceType;
  officialFareEtb: number;
  effectiveDate: string;
  authorityRef: string;
  notes?: string;
  previousFareEtb?: number;
  updatedByName?: string;
  previousTariffRecords?: PreviousTariffRecord[];
  updatedAt: string;
}

export interface StationFacility {
  id: string;
  name: string;
  category:
    | 'Ticket Counter'
    | 'Gate'
    | 'Waiting Room'
    | 'Toilet'
    | 'Restaurant'
    | 'Shop'
    | 'Parking'
    | 'Police Office'
    | 'Information Desk'
    | 'Lost & Found'
    | 'Emergency Exit';
  zone: string;
  mapX: number; // 0-100 percentage on station schematic
  mapY: number; // 0-100 percentage on station schematic
  openHours: string;
  description: string;
  isOpen: boolean;
}

export interface Announcement {
  id: string;
  title: string;
  message: string;
  priority: 'Normal' | 'Important' | 'Urgent';
  publishedBy: string;
  createdAt: string;
}

export interface PassengerReport {
  id: string;
  referenceCode: string;
  type: ReportType;
  reporterUserId?: string;
  reporterName: string;
  reporterContact: string;
  companyId?: string;
  vehicleRegNumber?: string;
  driverName?: string;
  destination?: string;
  routeName?: string;
  expectedFareEtb?: number;
  chargedFareEtb?: number;
  lastKnownLocation?: string;
  incidentDate: string;
  description: string;
  evidenceRef?: string;
  verifiedByPolice: boolean;
  status: ReportStatus;
  assignedTo?: string;
  investigationNotes: { author: string; role: string; note: string; createdAt: string }[];
  outcome?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DriverEmergencyAlert {
  id: string;
  caseNumber: string;
  sourceType: 'driver_sos' | 'passenger_sos';
  driverId: string;
  driverName: string;
  driverPhone: string;
  vehicleId: string;
  vehicleRegNumber: string;
  companyId: string;
  companyName: string;
  tripId: string;
  routeName: string;
  origin: string;
  destination: string;
  gateNumber?: string;
  incidentType: SOSIncidentType;
  description?: string;
  submittedVia?: 'online' | 'offline_retry' | 'sms_fallback';
  gpsSnapshot?: {
    lat: number;
    lng: number;
    capturedAt: string;
    isStale: boolean;
    ageMinutes: number;
  };
  tripStatusAtIncident: TripStatus;
  status: SOSStatus;
  escalationLevel: number;
  escalatedAt?: string;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  assignedOfficer?: string;
  cancellationReason?: string;
  deliveryLogs: {
    channel: 'Police Dashboard' | 'Station Emergency Desk' | 'Push / Webhook' | 'SMS Gateway (Configured)';
    recipient: string;
    status: 'Delivered' | 'Pending Config' | 'Escalated';
    timestamp: string;
  }[];
  policeNotes: { author: string; note: string; createdAt: string }[];
  outcome?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LostFoundItem {
  id: string;
  referenceCode: string;
  reportKind: 'Lost' | 'Found';
  category: string;
  description: string;
  identifyingDetails: string;
  locationSeen: string;
  dateSeen: string;
  contactDetails: string;
  status: LostFoundStatus;
  matchedItemId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InAppNotification {
  id: string;
  userId?: string;
  targetRole?: UserRole | 'all';
  title: string;
  message: string;
  category: 'Departure' | 'Gate' | 'Announcement' | 'Ticket' | 'Safety' | 'SOS' | 'News' | 'Fare' | 'Parcel';
  newsPostId?: string;
  newsSlug?: string;
  parcelId?: string;
  trackingNumber?: string;
  read: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole | 'system';
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: string;
}

export interface StationSettings {
  stationName: string;
  managingAgencyName?: string;
  managingAgencyNameOm?: string;
  managingAgencyNameAm?: string;
  vehicleLevelNames?: VehicleLevelNameMap;
  tagline: string;
  openingHours: string;
  emergencyDeskPhone: string;
  cityPolicePhone: string;
  trafficPolicePhone: string;
  smsEmergencyGatewayNumber: string;
  sosEscalationMinutes: number;
  digitalTicketingEnabled: boolean;
  stationLogoDataUrl?: string;
  isDemoDataBannerVisible: boolean;
  paymentAccounts?: PaymentAccountSettings;
  oromiaTourismUrl?: string;
  stationAddress?: string;
  contactEmail?: string;
  stationMapUrl?: string;
  telegramUrl?: string;
  facebookUrl?: string;
  tiktokUrl?: string;
  youtubeUrl?: string;
}

export const NEWS_CATEGORIES = [
  'Transport Fare Updates',
  'Station News',
  'Route Updates',
  'Bus Schedule Changes',
  'Service Announcements',
  'Station Rules and Regulations',
  'Safety and Security Updates',
  'Public Notices',
  'Events and Special Announcements',
] as const;

export type NewsCategory = (typeof NEWS_CATEGORIES)[number];

export type NewsStatus = 'Draft' | 'Scheduled' | 'Published' | 'Archived';
export type NewsPriority = 'Normal' | 'Important' | 'Urgent';
export type NewsAudienceTarget = 'all' | 'passenger' | 'driver' | 'company_admin';

export interface NewsMediaItem {
  id: string;
  kind: 'image' | 'pdf';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  caption?: string;
  uploadedAt: string;
}

export interface NewsTranslation {
  title: string;
  summary: string;
  content: string;
}

export interface NewsFareDetails {
  routeId: string;
  routeName: string;
  vehicleType: string;
  vehicleLevel?: VehicleLevel;
  officialFareEtb: number;
  previousFareEtb?: number;
  effectiveDate: string;
  authorityRef: string;
  approvedByName: string;
  approvedByRole: UserRole;
  approvalNotes?: string;
}

export interface NewsPost {
  id: string;
  slug: string;
  title: string;
  summary: string;
  content: string;
  category: NewsCategory;
  status: NewsStatus;
  priority: NewsPriority;
  isFeatured: boolean;
  isPinned: boolean;
  featuredImage?: NewsMediaItem | null;
  galleryImages: NewsMediaItem[];
  documents: NewsMediaItem[];
  publishedAt: string;
  scheduledFor?: string;
  expiresAt?: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  authorDepartment: string;
  translations: {
    om?: NewsTranslation;
    am?: NewsTranslation;
  };
  fareDetails?: NewsFareDetails;
  notifyUsersOnPublish: boolean;
  targetAudience: NewsAudienceTarget[];
  notificationSentAt?: string;
  notificationChannels?: string[];
  createdAt: string;
  updatedAt: string;
  archivedAt?: string;
}

export interface FareHistoryRecord {
  id: string;
  routeId: string;
  routeName: string;
  vehicleType: string;
  vehicleLevel?: VehicleLevel;
  serviceType?: TariffServiceType;
  previousFareEtb?: number;
  newFareEtb: number;
  effectiveDate: string;
  authorityRef: string;
  approvedByName: string;
  approvedByRole: UserRole;
  approvalNotes?: string;
  newsPostId?: string;
  newsPostSlug?: string;
  recordedAt: string;
}

export const PARCEL_STATUSES = [
  'Request Submitted',
  'Pending Approval',
  'Approved',
  'Driver Assigned',
  'Package Received',
  'Ready for Transport',
  'In Transit',
  'Arrived at Destination',
  'Ready for Collection',
  'Delivered',
  'Cancelled',
  'Delayed',
  'Reported Missing',
] as const;

export type ParcelDeliveryStatus = (typeof PARCEL_STATUSES)[number];

export const PARCEL_CATEGORIES = [
  'Documents & Letters',
  'Electronics',
  'Clothing & Textiles',
  'Food & Perishables',
  'Medical & Supplies',
  'Commercial Goods',
  'Household Items',
  'Other',
] as const;

export type ParcelCategory = (typeof PARCEL_CATEGORIES)[number];

export const PARCEL_SIZES = ['Small', 'Medium', 'Large', 'Extra Large'] as const;
export type ParcelSize = (typeof PARCEL_SIZES)[number];

export type ParcelServiceType = 'Standard' | 'Express';

export const PARCEL_PAYMENT_METHODS = [
  'Cash at Station',
  'Telebirr',
  'CBE Birr',
  'Chapa Digital',
  'Bank Transfer',
] as const;

export type ParcelPaymentMethod = (typeof PARCEL_PAYMENT_METHODS)[number];
export type ParcelPaymentStatus = 'Unpaid' | 'Pending Verification' | 'Paid' | 'Refunded';

export type ParcelScanEventType =
  | 'Request Submitted'
  | 'Request Approved'
  | 'Driver Assigned'
  | 'Package Received at Adama Station'
  | 'Loaded into Vehicle'
  | 'Transferred Between Stations'
  | 'Arrived at Destination Station'
  | 'Ready for Collection'
  | 'Released to Recipient'
  | 'Status Update'
  | 'Incident Reported';

export interface ParcelScanEvent {
  id: string;
  eventType: ParcelScanEventType;
  statusAfter: ParcelDeliveryStatus;
  location: string;
  notes?: string;
  vehicleRegNumber?: string;
  scannedByUserId: string;
  scannedByName: string;
  scannedByRole: UserRole;
  timestamp: string;
}

export interface ParcelPricingRule {
  id: string;
  destinationCity: string;
  stationName: string;
  baseFeeEtb: number;
  perKgEtb: number;
  sizeMultipliers: Record<ParcelSize, number>;
  expressMultiplier: number;
  estimatedTransitHoursStandard: number;
  estimatedTransitHoursExpress: number;
  active: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface ParcelPaymentRecord {
  id: string;
  receiptNumber: string;
  parcelId: string;
  trackingNumber: string;
  amountEtb: number;
  method: ParcelPaymentMethod;
  status: ParcelPaymentStatus;
  transactionRef?: string;
  paidByName: string;
  recordedByUserId: string;
  recordedByName: string;
  paidAt: string;
}

export type ParcelComplaintIssueType =
  | 'Delayed'
  | 'Damaged'
  | 'Missing / Lost'
  | 'Overcharged'
  | 'Wrong Delivery'
  | 'Other';

export interface ParcelComplaint {
  id: string;
  complaintCode: string;
  parcelId: string;
  trackingNumber: string;
  submittedByUserId: string;
  submittedByName: string;
  submittedByRole: UserRole;
  issueType: ParcelComplaintIssueType;
  description: string;
  status: 'Open' | 'Investigating' | 'Resolved';
  resolutionNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ParcelDeliveryConfirmation {
  receivedByName: string;
  receiverIdRef: string;
  receiverPhone: string;
  otpVerified: boolean;
  confirmedByUserId: string;
  confirmedByName: string;
  confirmedByRole: UserRole;
  deliveredAt: string;
  notes?: string;
}

export interface ParcelIncidentFlag {
  type: 'Lost' | 'Damaged' | 'Delayed';
  note: string;
  reportedByName: string;
  reportedAt: string;
}

export interface ParcelShipment {
  id: string;
  trackingNumber: string;
  qrPayload: string;
  senderUserId: string;
  senderName: string;
  senderPhone: string;
  senderCompanyName?: string;
  recipientUserId?: string;
  recipientName: string;
  recipientPhone: string;
  originCity: 'Adama';
  destinationCity: string;
  destinationStation: string;
  packageDescription: string;
  category: ParcelCategory;
  size: ParcelSize;
  weightKg: number;
  serviceType: ParcelServiceType;
  declaredValueEtb?: number;
  fragile: boolean;
  estimatedPriceEtb: number;
  finalPriceEtb: number;
  paymentStatus: ParcelPaymentStatus;
  paymentMethod?: ParcelPaymentMethod;
  receiptNumber?: string;
  companyId?: string;
  companyName?: string;
  vehicleId?: string;
  vehicleRegNumber?: string;
  driverId?: string;
  driverName?: string;
  scheduleId?: string;
  status: ParcelDeliveryStatus;
  rejectionReason?: string;
  incidentFlag?: ParcelIncidentFlag;
  recipientOtpExpiresAt?: string;
  recipientOtpVerifiedAt?: string;
  deliveryConfirmation?: ParcelDeliveryConfirmation;
  scanHistory: ParcelScanEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface PublicParcelTrackingView {
  trackingNumber: string;
  qrPayload: string;
  status: ParcelDeliveryStatus;
  originCity: 'Adama';
  destinationCity: string;
  destinationStation: string;
  category: ParcelCategory;
  size: ParcelSize;
  weightKg: number;
  serviceType: ParcelServiceType;
  fragile: boolean;
  companyName?: string;
  vehicleRegNumber?: string;
  paymentStatus: ParcelPaymentStatus;
  estimatedPriceEtb: number;
  incidentFlag?: ParcelIncidentFlag;
  deliveryConfirmation?: {
    receivedByName: string;
    deliveredAt: string;
    otpVerified: boolean;
  };
  scanHistory: {
    id: string;
    eventType: ParcelScanEventType;
    statusAfter: ParcelDeliveryStatus;
    location: string;
    notes?: string;
    vehicleRegNumber?: string;
    scannedByName: string;
    scannedByRole: UserRole;
    timestamp: string;
  }[];
  createdAt: string;
  updatedAt: string;
}

export type CityStatus = 'Draft' | 'Published' | 'Hidden';

export interface CityPhoto {
  id: string;
  url: string;
  captionEn: string;
  captionOm?: string;
  captionAm?: string;
}

export interface CityStationDetails {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  openingHours: string;
  phone: string;
}

export type MayorDegreeLevel = "Bachelor's" | "Master's" | 'PhD';

export interface MayorEducationEntry {
  id: string;
  degreeLevel: MayorDegreeLevel;
  fieldOfStudy: string;
  institution: string;
}

export interface CityMayorRecord {
  fullNameEn: string;
  fullNameOm: string;
  fullNameAm: string;
  title: string;
  photoUrl?: string;
  photoAlt?: string;
  education?: MayorEducationEntry[];
  placeOfBirth?: string;
  age?: number;
  termStartYear?: number;
  note?: string;
  source: string;
  lastCheckedDate: string;
  visible: boolean;
  permissionConfirmed?: boolean;
}

export interface ArchivedMayorRecord extends CityMayorRecord {
  replacedAt: string;
  replacedByName: string;
}

export type CityPlaceCategory = 'hotels' | 'places' | 'historic';

export interface CityPlaceItem {
  id: string;
  nameEn: string;
  nameOm?: string;
  nameAm?: string;
  descriptionEn: string;
  descriptionOm?: string;
  descriptionAm?: string;
  address: string;
  latitude: number;
  longitude: number;
  photoUrl?: string;
  photoAlt?: string;
  websiteUrl?: string;
  source: string;
  lastUpdated: string;
  visible: boolean;
}

export interface CityRecord {
  id: string;
  slug: string;
  nameEn: string;
  nameOm: string;
  nameAm: string;
  region: string;
  zone: string;
  shortDescriptionEn: string;
  shortDescriptionOm: string;
  shortDescriptionAm: string;
  historyEn: string;
  historyOm: string;
  historyAm: string;
  yearFounded: number;
  population: number;
  populationYear: number;
  elevationM: number;
  areaKm2?: number;
  mainEconomyEn: string;
  mainEconomyOm: string;
  mainEconomyAm: string;
  notablePlaces: string[];
  latitude: number;
  longitude: number;
  photos: CityPhoto[];
  station: CityStationDetails;
  officialWebsiteUrl?: string;
  mayor?: CityMayorRecord;
  mayorHistory?: ArchivedMayorRecord[];
  bestHotels?: CityPlaceItem[];
  placesToVisit?: CityPlaceItem[];
  historicPlaces?: CityPlaceItem[];
  status: CityStatus;
  source: string;
  lastCheckedDate: string;
  updatedAt: string;
  updatedByName: string;
}

export type CityRouteVehicleType = 'Minibus' | 'Midi-Bus' | 'Bus' | 'Coach Bus';

export interface CityRouteRecord {
  id: string;
  originCity: string;
  destinationCityId: string;
  destinationCityName: string;
  distanceKm: number;
  officialFareEtb: number;
  travelTimeMin: number;
  vehicleType: CityRouteVehicleType;
  status: 'Active' | 'Paused';
  updatedAt: string;
  updatedByName: string;
}