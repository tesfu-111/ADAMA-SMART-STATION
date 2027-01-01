import type {
  Announcement,
  AuditLog,
  BarrierCommand,
  CityRecord,
  CityRouteRecord,
  DeviceErrorLog,
  Driver,
  DriverEmergencyAlert,
  DriverWallet,
  ExitFeeRule,
  ExitTicket,
  FareHistoryRecord,
  Gate,
  GateSecurityAttempt,
  InAppNotification,
  LostFoundItem,
  NewsMediaItem,
  NewsPost,
  ParcelComplaint,
  ParcelPaymentRecord,
  ParcelPricingRule,
  ParcelShipment,
  PassengerReport,
  QueueEntry,
  RefundRequest,
  Route,
  ScannerDevice,
  ScheduleTrip,
  SeatHold,
  StationFacility,
  StationSettings,
  Tariff,
  Ticket,
  TicketPayment,
  TransportCompany,
  UserAccount,
  Vehicle,
  VehicleGateLog,
  VehicleVisit,
  WalletTransaction,
} from './models';

export interface StoredUser extends UserAccount {
  passwordHash?: string;
  providerSubject?: string;
  totpSecret?: string;
}

export interface StoredParcelShipment extends ParcelShipment {
  recipientOtpHash?: string;
}

export interface StoredScannerDevice extends ScannerDevice {
  apiKeyHash: string;
}

export interface StationDatabase {
  users: StoredUser[];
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
  reports: PassengerReport[];
  sosAlerts: DriverEmergencyAlert[];
  lostFound: LostFoundItem[];
  notifications: InAppNotification[];
  auditLogs: AuditLog[];
  vehicleGateLogs: VehicleGateLog[];
  gateSecurityAttempts: GateSecurityAttempt[];
  scannerDevices: StoredScannerDevice[];
  vehicleVisits: VehicleVisit[];
  barrierCommands: BarrierCommand[];
  deviceErrorLogs: DeviceErrorLog[];
  newsPosts: NewsPost[];
  fareHistory: FareHistoryRecord[];
  newsMedia: Record<string, NewsMediaItem & { storageName: string }>;
  parcels: StoredParcelShipment[];
  parcelPricingRules: ParcelPricingRule[];
  parcelPayments: ParcelPaymentRecord[];
  parcelComplaints: ParcelComplaint[];
  parcelCounter: number;
  seatHolds: SeatHold[];
  ticketPayments: TicketPayment[];
  refundRequests: RefundRequest[];
  exitFeeRules: ExitFeeRule[];
  driverWallets: DriverWallet[];
  walletTransactions: WalletTransaction[];
  exitTickets: ExitTicket[];
  exitTicketCounter: number;
  cities: CityRecord[];
  cityRoutes: CityRouteRecord[];
  settings: StationSettings;
}
