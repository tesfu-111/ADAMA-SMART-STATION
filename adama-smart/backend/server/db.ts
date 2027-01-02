import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createSeedCities, createSeedCityRoutes } from './cities';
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
  Ticket,
  TicketPayment,
  Tariff,
  TransportCompany,
  UserAccount,
  Vehicle,
  VehicleGateLog,
  VehicleVisit,
  GateSecurityAttempt,
  WalletTransaction,
} from '../src/types';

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

export function createVehicleQrToken(): string {
  return `VQR-${crypto.randomBytes(18).toString('base64url')}`;
}

export function hashQrToken(token: string): string {
  return crypto.createHash('sha256').update(token.trim()).digest('hex');
}

export function createScannerApiKey(): { rawKey: string; keyHash: string; keyPreview: string } {
  const rawKey = `adm_scn_${crypto.randomBytes(20).toString('base64url')}`;
  return {
    rawKey,
    keyHash: hashPassword(rawKey),
    keyPreview: `adm_scn_••••${rawKey.slice(-4)}`,
  };
}

export function sanitizeScannerDevice(device: StoredScannerDevice): ScannerDevice {
  const { apiKeyHash: _ignored, ...safe } = device;
  return safe;
}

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

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'station_store.json');
export const NEWS_MEDIA_DIR = path.join(DATA_DIR, 'news_media');
export const CITY_MEDIA_DIR = path.join(DATA_DIR, 'city_media');
export const RECEIPTS_DIR = path.join(DATA_DIR, 'receipts');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function sanitizeUser(user: StoredUser): UserAccount {
  const { passwordHash: _ignoredHash, providerSubject: _ignoredSub, totpSecret, ...safe } = user;
  return {
    ...safe,
    totpEnabled: Boolean(totpSecret && user.totpEnabled),
  };
}

function isoOffsetMinutes(offsetMin: number): string {
  return new Date(Date.now() + offsetMin * 60_000).toISOString();
}

function createInitialSeedData(): StationDatabase {
  const demoPassHash = hashPassword('Adama2026!');
  const nowIso = new Date().toISOString();

  return {
    settings: {
      stationName: 'Adama Smart Station',
      managingAgencyName: 'Adama City Transport Agency',
      managingAgencyNameOm: 'Ejensii Geejjiba Magaalaa Adaamaa',
      managingAgencyNameAm: 'የአዳማ ከተማ ትራንስፖርት ኤጀንሲ',
      vehicleLevelNames: {
        1: { en: 'Level 1', om: 'Sadarkaa 1', am: 'ደረጃ 1' },
        2: { en: 'Level 2', om: 'Sadarkaa 2', am: 'ደረጃ 2' },
        3: { en: 'Level 3', om: 'Sadarkaa 3', am: 'ደረጃ 3' },
      },
      tagline: 'Adama Smart Station — Your Station. Your Journey. Your Safety.',
      openingHours: '04:30 – 22:30 EAT (Daily)',
      emergencyDeskPhone: '+251 22 111 0911',
      cityPolicePhone: '+251 22 111 9911',
      trafficPolicePhone: '+251 22 111 4455',
      smsEmergencyGatewayNumber: '+251 911 009 911',
      sosEscalationMinutes: 3,
      digitalTicketingEnabled: true,
      isDemoDataBannerVisible: true,
      oromiaTourismUrl: 'https://www.visitoromia.org',
      paymentAccounts: {
        telebirrAccountName: 'Adama Smart Station (Demo)',
        telebirrNumber: '+251900112233',
        cbeAccountName: 'Adama Smart Station Enterprise (Demo)',
        cbeAccountNumber: '1000123456789',
        isDemoPaymentAccounts: true,
        updatedAt: new Date().toISOString(),
        updatedByName: 'System Seed',
      },
    },
    users: [
      {
        id: 'usr-passenger',
        email: 'passenger@adama-demo.et',
        fullName: 'Bekele Tadesse',
        phone: '+251 911 234 567',
        role: 'passenger',
        status: 'Active',
        preferredLanguage: 'en',
        notificationPrefs: {
          departureReminders: true,
          gateChanges: true,
          boardingAlerts: true,
          announcements: true,
        },
        createdAt: nowIso,
        passwordHash: demoPassHash,
      },
      {
        id: 'usr-driver',
        email: 'driver@adama-demo.et',
        fullName: 'Dawit Gemechu',
        phone: '+251 912 345 678',
        role: 'driver',
        companyId: 'cmp-1',
        driverId: 'drv-1',
        status: 'Active',
        preferredLanguage: 'en',
        notificationPrefs: {
          departureReminders: true,
          gateChanges: true,
          boardingAlerts: true,
          announcements: true,
        },
        createdAt: nowIso,
        passwordHash: demoPassHash,
      },
      {
        id: 'usr-company',
        email: 'company@adama-demo.et',
        fullName: 'Selamawit Abebe',
        phone: '+251 913 456 789',
        role: 'company_admin',
        companyId: 'cmp-1',
        status: 'Active',
        preferredLanguage: 'en',
        notificationPrefs: {
          departureReminders: true,
          gateChanges: true,
          boardingAlerts: true,
          announcements: true,
        },
        createdAt: nowIso,
        passwordHash: demoPassHash,
      },
      {
        id: 'usr-station',
        email: 'station@adama-demo.et',
        fullName: 'Chaltu Feyisa',
        phone: '+251 914 567 890',
        role: 'station_admin',
        status: 'Active',
        preferredLanguage: 'en',
        notificationPrefs: {
          departureReminders: true,
          gateChanges: true,
          boardingAlerts: true,
          announcements: true,
        },
        createdAt: nowIso,
        passwordHash: demoPassHash,
      },
      {
        id: 'usr-traffic',
        email: 'traffic@adama-demo.et',
        fullName: 'Insp. Solomon Hailu',
        phone: '+251 915 678 901',
        role: 'traffic_police',
        status: 'Active',
        preferredLanguage: 'en',
        notificationPrefs: {
          departureReminders: false,
          gateChanges: false,
          boardingAlerts: false,
          announcements: true,
        },
        createdAt: nowIso,
        passwordHash: demoPassHash,
      },
      {
        id: 'usr-police',
        email: 'police@adama-demo.et',
        fullName: 'Cmdr. Kebede Hunde',
        phone: '+251 916 789 012',
        role: 'city_police',
        status: 'Active',
        preferredLanguage: 'en',
        notificationPrefs: {
          departureReminders: false,
          gateChanges: false,
          boardingAlerts: false,
          announcements: true,
        },
        createdAt: nowIso,
        passwordHash: demoPassHash,
      },
      {
        id: 'usr-super',
        email: 'superadmin@adama-demo.et',
        fullName: 'Tsegaye Birhanu',
        phone: '+251 917 890 123',
        role: 'super_admin',
        status: 'Active',
        preferredLanguage: 'en',
        notificationPrefs: {
          departureReminders: true,
          gateChanges: true,
          boardingAlerts: true,
          announcements: true,
        },
        createdAt: nowIso,
        passwordHash: demoPassHash,
      },
      {
        id: 'usr-employee',
        email: 'employee@adama-demo.et',
        fullName: 'Hanna Bekele',
        phone: '+251 918 334 556',
        role: 'station_employee',
        stationCity: 'All Stations',
        status: 'Active',
        preferredLanguage: 'en',
        notificationPrefs: {
          departureReminders: true,
          gateChanges: true,
          boardingAlerts: true,
          announcements: true,
        },
        createdAt: nowIso,
        passwordHash: demoPassHash,
      },
    ],
    companies: [
      {
        id: 'cmp-1',
        name: 'Oda Intercity Transport S.C.',
        code: 'ODA',
        licenseNumber: 'OR-TR-2024-0108',
        contactPhone: '+251 22 111 2200',
        contactEmail: 'dispatch@odabus-demo.et',
        verificationStatus: 'Verified',
        assignedRouteIds: ['rt-1', 'rt-2', 'rt-5', 'rt-10'],
        createdAt: nowIso,
      },
      {
        id: 'cmp-2',
        name: 'Selam Express Bus Line',
        code: 'SLM',
        licenseNumber: 'ET-TR-2023-0042',
        contactPhone: '+251 11 662 4400',
        contactEmail: 'ops@selam-demo.et',
        verificationStatus: 'Verified',
        assignedRouteIds: ['rt-1', 'rt-3', 'rt-4', 'rt-8'],
        createdAt: nowIso,
      },
      {
        id: 'cmp-3',
        name: 'Awash Valley Coach',
        code: 'AWA',
        licenseNumber: 'OR-TR-2025-0311',
        contactPhone: '+251 22 112 8899',
        contactEmail: 'info@awashcoach-demo.et',
        verificationStatus: 'Verified',
        assignedRouteIds: ['rt-3', 'rt-6', 'rt-7', 'rt-9'],
        createdAt: nowIso,
      },
      {
        id: 'cmp-4',
        name: 'Rift Valley Mini-Shuttle',
        code: 'RVS',
        licenseNumber: 'OR-TR-2026-0419',
        contactPhone: '+251 22 110 7733',
        contactEmail: 'fleet@riftshuttle-demo.et',
        verificationStatus: 'Pending',
        assignedRouteIds: ['rt-5'],
        createdAt: nowIso,
      },
    ],
    vehicles: [
      {
        id: 'veh-1',
        vehicleCode: 'ADM-BUS-8291',
        qrToken: createVehicleQrToken(),
        qrVersion: 1,
        qrIssuedAt: nowIso,
        revokedQrTokens: [],
        registrationNumber: 'OR-3-A48291',
        vehicleType: 'Express Coach',
        companyId: 'cmp-1',
        capacity: 45,
        model: 'Yutong ZK6122H9',
        year: 2024,
        startingStation: 'Adama Main Station',
        destination: 'Addis Ababa',
        assignedRouteId: 'rt-1',
        assignedRouteName: 'Adama → Addis Ababa (Expressway)',
        insurancePolicy: 'EIC-2026-99412',
        insuranceExpiry: '2027-04-30',
        documentRef: 'reg_doc_veh1.pdf',
        verificationStatus: 'Verified',
        stationPresenceStatus: 'In Service',
        lastEntryAt: isoOffsetMinutes(-82),
        lastExitAt: isoOffsetMinutes(-33),
        lastGateEventId: 'vgate-3',
        createdAt: nowIso,
      },
      {
        id: 'veh-2',
        vehicleCode: 'ADM-BUS-9204',
        qrToken: createVehicleQrToken(),
        qrVersion: 1,
        qrIssuedAt: nowIso,
        revokedQrTokens: [],
        registrationNumber: 'OR-3-B19204',
        vehicleType: 'Coach Bus',
        companyId: 'cmp-1',
        capacity: 45,
        model: 'Higer KLQ6125B',
        year: 2023,
        startingStation: 'Adama Main Station',
        destination: 'Hawassa',
        assignedRouteId: 'rt-2',
        assignedRouteName: 'Adama → Hawassa',
        insurancePolicy: 'EIC-2026-88301',
        insuranceExpiry: '2027-02-15',
        documentRef: 'reg_doc_veh2.pdf',
        verificationStatus: 'Verified',
        stationPresenceStatus: 'In Service',
        lastEntryAt: isoOffsetMinutes(-140),
        lastExitAt: isoOffsetMinutes(-89),
        lastGateEventId: 'vgate-4',
        createdAt: nowIso,
      },
      {
        id: 'veh-3',
        vehicleCode: 'ADM-BUS-7410',
        qrToken: createVehicleQrToken(),
        qrVersion: 1,
        qrIssuedAt: nowIso,
        revokedQrTokens: [],
        registrationNumber: 'AA-3-C77410',
        vehicleType: 'Express Coach',
        companyId: 'cmp-2',
        capacity: 49,
        model: 'King Long XMQ6129',
        year: 2025,
        startingStation: 'Adama Main Station',
        destination: 'Addis Ababa',
        assignedRouteId: 'rt-1',
        assignedRouteName: 'Adama → Addis Ababa (Expressway)',
        insurancePolicy: 'NYALA-2026-4410',
        insuranceExpiry: '2027-08-12',
        documentRef: 'reg_doc_veh3.pdf',
        verificationStatus: 'Verified',
        stationPresenceStatus: 'Inside Station',
        lastEntryAt: isoOffsetMinutes(-28),
        lastGateEventId: 'vgate-1',
        createdAt: nowIso,
      },
      {
        id: 'veh-4',
        vehicleCode: 'ADM-BUS-5019',
        qrToken: createVehicleQrToken(),
        qrVersion: 1,
        qrIssuedAt: nowIso,
        revokedQrTokens: [],
        registrationNumber: 'OR-3-D55019',
        vehicleType: 'Coach Bus',
        companyId: 'cmp-3',
        capacity: 45,
        model: 'Yutong ZK6119H',
        year: 2022,
        startingStation: 'Adama Main Station',
        destination: 'Asella',
        assignedRouteId: 'rt-3',
        assignedRouteName: 'Adama → Asella (Arsi)',
        insurancePolicy: 'AWASH-INS-5501',
        insuranceExpiry: '2027-01-20',
        documentRef: 'reg_doc_veh4.pdf',
        verificationStatus: 'Verified',
        stationPresenceStatus: 'Inside Station',
        lastEntryAt: isoOffsetMinutes(-19),
        lastGateEventId: 'vgate-2',
        createdAt: nowIso,
      },
      {
        id: 'veh-5',
        vehicleCode: 'ADM-BUS-1842',
        qrToken: createVehicleQrToken(),
        qrVersion: 1,
        qrIssuedAt: nowIso,
        revokedQrTokens: [],
        registrationNumber: 'OR-3-E11842',
        vehicleType: 'Mid-Bus',
        companyId: 'cmp-1',
        capacity: 28,
        model: 'Toyota Coaster',
        year: 2024,
        startingStation: 'Adama Main Station',
        destination: 'Ziway (Batu)',
        assignedRouteId: 'rt-10',
        assignedRouteName: 'Adama → Ziway (Batu)',
        insurancePolicy: 'EIC-2026-77120',
        insuranceExpiry: '2027-06-01',
        documentRef: 'reg_doc_veh5.pdf',
        verificationStatus: 'Verified',
        stationPresenceStatus: 'Inside Station',
        lastEntryAt: isoOffsetMinutes(-48),
        createdAt: nowIso,
      },
      {
        id: 'veh-6',
        vehicleCode: 'ADM-MIN-0312',
        qrToken: createVehicleQrToken(),
        qrVersion: 1,
        qrIssuedAt: nowIso,
        revokedQrTokens: [],
        registrationNumber: 'OR-3-F90312',
        vehicleType: 'Minibus',
        vehicleLevel: 2,
        companyId: 'cmp-4',
        capacity: 15,
        model: 'Toyota HiAce',
        year: 2023,
        startingStation: 'Adama Main Station',
        destination: 'Bishoftu',
        assignedRouteId: 'rt-5',
        assignedRouteName: 'Adama → Bishoftu',
        insurancePolicy: 'OROMIA-INS-331',
        insuranceExpiry: '2026-12-30',
        documentRef: 'reg_doc_veh6.pdf',
        verificationStatus: 'Pending',
        stationPresenceStatus: 'Waiting to Enter',
        createdAt: nowIso,
      },
      {
        id: 'veh-7',
        vehicleCode: 'ADM-MIN-0418',
        qrToken: createVehicleQrToken(),
        qrVersion: 1,
        qrIssuedAt: nowIso,
        revokedQrTokens: [],
        registrationNumber: 'OR-3-M20418',
        vehicleType: 'Minibus',
        vehicleLevel: 1,
        companyId: 'cmp-1',
        capacity: 15,
        model: 'Toyota HiAce Executive',
        year: 2025,
        startingStation: 'Adama Main Station',
        destination: 'Bishoftu',
        assignedRouteId: 'rt-5',
        assignedRouteName: 'Adama → Bishoftu',
        insurancePolicy: 'EIC-2026-99812',
        insuranceExpiry: '2027-07-30',
        documentRef: 'reg_doc_veh7.pdf',
        verificationStatus: 'Verified',
        stationPresenceStatus: 'Inside Station',
        lastEntryAt: isoOffsetMinutes(-12),
        lastGateEventId: 'vgate-5',
        createdAt: nowIso,
      },
      {
        id: 'veh-8',
        vehicleCode: 'ADM-MIN-8421',
        qrToken: createVehicleQrToken(),
        qrVersion: 1,
        qrIssuedAt: nowIso,
        revokedQrTokens: [],
        registrationNumber: 'AA-3-M88421',
        vehicleType: 'Minibus',
        vehicleLevel: 1,
        companyId: 'cmp-2',
        capacity: 14,
        model: 'Toyota HiAce Commuter',
        year: 2024,
        startingStation: 'Adama Main Station',
        destination: 'Addis Ababa',
        assignedRouteId: 'rt-1',
        assignedRouteName: 'Adama → Addis Ababa (Expressway)',
        insurancePolicy: 'NYALA-2026-8842',
        insuranceExpiry: '2027-06-15',
        documentRef: 'reg_doc_veh8.pdf',
        verificationStatus: 'Verified',
        stationPresenceStatus: 'Inside Station',
        lastEntryAt: isoOffsetMinutes(-22),
        lastGateEventId: 'vgate-6',
        createdAt: nowIso,
      },
      {
        id: 'veh-9',
        vehicleCode: 'ADM-MIN-1905',
        qrToken: createVehicleQrToken(),
        qrVersion: 1,
        qrIssuedAt: nowIso,
        revokedQrTokens: [],
        registrationNumber: 'OR-3-M31905',
        vehicleType: 'Minibus',
        vehicleLevel: 2,
        companyId: 'cmp-3',
        capacity: 15,
        model: 'Hyundai H350 Shuttle',
        year: 2024,
        startingStation: 'Adama Main Station',
        destination: 'Mojo',
        assignedRouteId: 'rt-11',
        assignedRouteName: 'Adama → Mojo',
        insurancePolicy: 'AWASH-INS-3190',
        insuranceExpiry: '2027-05-20',
        documentRef: 'reg_doc_veh9.pdf',
        verificationStatus: 'Verified',
        stationPresenceStatus: 'Exited',
        lastEntryAt: isoOffsetMinutes(-125),
        lastExitAt: isoOffsetMinutes(-41),
        lastGateEventId: 'vgate-7',
        createdAt: nowIso,
      },
      {
        id: 'veh-10',
        vehicleCode: 'ADM-MIN-4102',
        qrToken: createVehicleQrToken(),
        qrVersion: 1,
        qrIssuedAt: nowIso,
        revokedQrTokens: [],
        registrationNumber: 'OR-3-M41023',
        vehicleType: 'Minibus',
        vehicleLevel: 3,
        companyId: 'cmp-1',
        capacity: 14,
        model: 'Toyota HiAce Standard',
        year: 2022,
        startingStation: 'Adama Main Station',
        destination: 'Addis Ababa',
        assignedRouteId: 'rt-1',
        assignedRouteName: 'Adama → Addis Ababa (Expressway)',
        insurancePolicy: 'EIC-2026-41023',
        insuranceExpiry: '2027-08-15',
        documentRef: 'reg_doc_veh10.pdf',
        verificationStatus: 'Verified',
        stationPresenceStatus: 'Inside Station',
        lastEntryAt: isoOffsetMinutes(-18),
        createdAt: nowIso,
      },
      {
        id: 'veh-11',
        vehicleCode: 'ADM-MIN-5528',
        qrToken: createVehicleQrToken(),
        qrVersion: 1,
        qrIssuedAt: nowIso,
        revokedQrTokens: [],
        registrationNumber: 'OR-3-M55280',
        vehicleType: 'Minibus',
        vehicleLevel: 2,
        companyId: 'cmp-3',
        capacity: 15,
        model: 'Toyota HiAce Mid-Roof',
        year: 2023,
        startingStation: 'Adama Main Station',
        destination: 'Hawassa',
        assignedRouteId: 'rt-2',
        assignedRouteName: 'Adama → Hawassa',
        insurancePolicy: 'AWASH-INS-5528',
        insuranceExpiry: '2027-09-10',
        documentRef: 'reg_doc_veh11.pdf',
        verificationStatus: 'Verified',
        stationPresenceStatus: 'Inside Station',
        lastEntryAt: isoOffsetMinutes(-25),
        createdAt: nowIso,
      },
    ],
    drivers: [
      {
        id: 'drv-1',
        userId: 'usr-driver',
        fullName: 'Dawit Gemechu',
        phone: '+251 912 345 678',
        licenseNumber: 'ET-OR-DL-884120',
        licenseExpiry: '2028-09-15',
        companyId: 'cmp-1',
        assignedVehicleId: 'veh-1',
        verificationStatus: 'Verified',
        badgeCode: 'ADM-DRV-4120',
        badgeQrPayload: 'ADAMA-DRIVER-BADGE|ADM-DRV-4120|drv-1|veh-1|OR-3-A48291|ODA',
        createdAt: nowIso,
      },
      {
        id: 'drv-2',
        fullName: 'Abdi Wakjira',
        phone: '+251 911 887 654',
        licenseNumber: 'ET-OR-DL-552019',
        licenseExpiry: '2027-11-30',
        companyId: 'cmp-1',
        assignedVehicleId: 'veh-2',
        verificationStatus: 'Verified',
        badgeCode: 'ADM-DRV-2019',
        badgeQrPayload: 'ADAMA-DRIVER-BADGE|ADM-DRV-2019|drv-2|veh-2|OR-3-B19204|ODA',
        createdAt: nowIso,
      },
      {
        id: 'drv-3',
        fullName: 'Mekonnen Tesfaye',
        phone: '+251 913 221 908',
        licenseNumber: 'ET-AA-DL-330912',
        licenseExpiry: '2028-03-22',
        companyId: 'cmp-2',
        assignedVehicleId: 'veh-3',
        verificationStatus: 'Verified',
        badgeCode: 'ADM-DRV-0912',
        badgeQrPayload: 'ADAMA-DRIVER-BADGE|ADM-DRV-0912|drv-3|veh-3|AA-3-C77410|SLM',
        createdAt: nowIso,
      },
      {
        id: 'drv-4',
        fullName: 'Ibrahim Mohammed',
        phone: '+251 918 441 720',
        licenseNumber: 'ET-OR-DL-991044',
        licenseExpiry: '2027-07-10',
        companyId: 'cmp-3',
        assignedVehicleId: 'veh-4',
        verificationStatus: 'Verified',
        badgeCode: 'ADM-DRV-1044',
        badgeQrPayload: 'ADAMA-DRIVER-BADGE|ADM-DRV-1044|drv-4|veh-4|OR-3-D55019|AWA',
        createdAt: nowIso,
      },
      {
        id: 'drv-5',
        fullName: 'Fikadu Olana',
        phone: '+251 922 330 411',
        licenseNumber: 'ET-OR-DL-712033',
        licenseExpiry: '2027-05-18',
        companyId: 'cmp-4',
        assignedVehicleId: 'veh-6',
        verificationStatus: 'Pending',
        createdAt: nowIso,
      },
      {
        id: 'drv-6',
        fullName: 'Bikila Tadesse',
        phone: '+251 911 604 188',
        licenseNumber: 'ET-OR-DL-604188',
        licenseExpiry: '2028-10-12',
        companyId: 'cmp-1',
        assignedVehicleId: 'veh-7',
        verificationStatus: 'Verified',
        badgeCode: 'ADM-DRV-6041',
        badgeQrPayload: 'ADAMA-DRIVER-BADGE|ADM-DRV-6041|drv-6|veh-7|OR-3-M20418|ODA',
        createdAt: nowIso,
      },
      {
        id: 'drv-7',
        fullName: 'Samuel Teshome',
        phone: '+251 912 708 821',
        licenseNumber: 'ET-AA-DL-708821',
        licenseExpiry: '2028-04-25',
        companyId: 'cmp-2',
        assignedVehicleId: 'veh-8',
        verificationStatus: 'Verified',
        badgeCode: 'ADM-DRV-7088',
        badgeQrPayload: 'ADAMA-DRIVER-BADGE|ADM-DRV-7088|drv-7|veh-8|AA-3-M88421|SLM',
        createdAt: nowIso,
      },
      {
        id: 'drv-8',
        fullName: 'Girma Bekele',
        phone: '+251 915 803 190',
        licenseNumber: 'ET-OR-DL-803190',
        licenseExpiry: '2027-12-01',
        companyId: 'cmp-3',
        assignedVehicleId: 'veh-9',
        verificationStatus: 'Verified',
        badgeCode: 'ADM-DRV-8031',
        badgeQrPayload: 'ADAMA-DRIVER-BADGE|ADM-DRV-8031|drv-8|veh-9|OR-3-M31905|AWA',
        createdAt: nowIso,
      },
      {
        id: 'drv-9',
        fullName: 'Tolesa Hundessa',
        phone: '+251 911 410 230',
        licenseNumber: 'ET-OR-DL-410230',
        licenseExpiry: '2028-02-14',
        companyId: 'cmp-1',
        assignedVehicleId: 'veh-10',
        verificationStatus: 'Verified',
        badgeCode: 'ADM-DRV-4102',
        badgeQrPayload: 'ADAMA-DRIVER-BADGE|ADM-DRV-4102|drv-9|veh-10|OR-3-M41023|ODA',
        createdAt: nowIso,
      },
      {
        id: 'drv-10',
        fullName: 'Kebede Lemma',
        phone: '+251 914 552 800',
        licenseNumber: 'ET-OR-DL-552800',
        licenseExpiry: '2028-06-30',
        companyId: 'cmp-3',
        assignedVehicleId: 'veh-11',
        verificationStatus: 'Verified',
        badgeCode: 'ADM-DRV-5528',
        badgeQrPayload: 'ADAMA-DRIVER-BADGE|ADM-DRV-5528|drv-10|veh-11|OR-3-M55280|AWA',
        createdAt: nowIso,
      },
    ],
    routes: [
      {
        id: 'rt-1',
        destinationId: 'ADM-DST-001',
        name: 'Adama → Addis Ababa (Expressway)',
        origin: 'Adama',
        startingStation: 'Adama Smart Station',
        destination: 'Addis Ababa',
        region: 'Addis Ababa',
        zone: 'Addis Ababa Chartered City',
        routeDescription: 'Adama–Addis Ababa Expressway (A10 Toll Highway) via Modjo, Bishoftu, Dukem & Kality.',
        intermediateStops: ['Modjo', 'Bishoftu', 'Dukem', 'Kality'],
        estimatedDurationMin: 95,
        distanceKm: 98,
        lat: 9.0054,
        lng: 38.7636,
        distanceVerified: true,
        distanceSource: 'Ethiopian Roads Authority (ERA) Expressway A10 Survey',
        distanceUpdatedAt: '2026-10-01T08:00:00.000Z',
        distanceUpdatedBy: 'Chaltu Feyisa (Station Admin)',
        status: 'Active',
      },
      {
        id: 'rt-2',
        destinationId: 'ADM-DST-002',
        name: 'Adama → Hawassa',
        origin: 'Adama',
        startingStation: 'Adama Smart Station',
        destination: 'Hawassa',
        region: 'Sidama',
        zone: 'Hawassa City Administration',
        routeDescription: 'Rift Valley Highway (Modjo–Hawassa Corridor) via Meki, Ziway (Batu) & Shashemene.',
        intermediateStops: ['Modjo', 'Meki', 'Ziway (Batu)', 'Shashemene'],
        estimatedDurationMin: 210,
        distanceKm: 215,
        lat: 7.0621,
        lng: 38.4763,
        distanceVerified: true,
        distanceSource: 'Ethiopian Roads Authority (ERA) Trunk Road A7',
        distanceUpdatedAt: '2026-10-01T08:00:00.000Z',
        distanceUpdatedBy: 'Chaltu Feyisa (Station Admin)',
        status: 'Active',
      },
      {
        id: 'rt-3',
        destinationId: 'ADM-DST-003',
        name: 'Adama → Asella (Arsi)',
        origin: 'Adama',
        startingStation: 'Adama Smart Station',
        destination: 'Asella',
        region: 'Oromia',
        zone: 'Arsi Zone',
        routeDescription: 'Adama–Dera–Iteya–Asella Highland Highway (Route B32).',
        intermediateStops: ['Dera', 'Iteya'],
        estimatedDurationMin: 95,
        distanceKm: 78,
        lat: 7.9569,
        lng: 39.1319,
        distanceVerified: true,
        distanceSource: 'Oromia Roads Authority Survey',
        distanceUpdatedAt: '2026-10-01T08:00:00.000Z',
        distanceUpdatedBy: 'Chaltu Feyisa (Station Admin)',
        status: 'Active',
      },
      {
        id: 'rt-4',
        destinationId: 'ADM-DST-004',
        name: 'Adama → Jimma',
        origin: 'Adama',
        startingStation: 'Adama Smart Station',
        destination: 'Jimma',
        region: 'Oromia',
        zone: 'Jimma Zone',
        routeDescription: 'Southwest Highway Corridor via Modjo, Addis Outer Ring, Weliso & Wolkite.',
        intermediateStops: ['Modjo', 'Weliso', 'Wolkite'],
        estimatedDurationMin: 380,
        distanceKm: 390,
        lat: 7.6734,
        lng: 36.8344,
        distanceVerified: true,
        distanceSource: 'Ethiopian Roads Authority (ERA) Trunk Road A5',
        distanceUpdatedAt: '2026-10-01T08:00:00.000Z',
        distanceUpdatedBy: 'Chaltu Feyisa (Station Admin)',
        status: 'Active',
      },
      {
        id: 'rt-5',
        destinationId: 'ADM-DST-005',
        name: 'Adama → Bishoftu',
        origin: 'Adama',
        startingStation: 'Adama Smart Station',
        destination: 'Bishoftu',
        region: 'Oromia',
        zone: 'East Shewa Zone',
        routeDescription: 'Adama–Modjo–Bishoftu Main Corridor (A1 / Expressway Exit).',
        intermediateStops: ['Modjo'],
        estimatedDurationMin: 55,
        distanceKm: 52,
        lat: 8.7523,
        lng: 38.9785,
        distanceVerified: true,
        distanceSource: 'Oromia Transport Bureau Corridor Table',
        distanceUpdatedAt: '2026-10-01T08:00:00.000Z',
        distanceUpdatedBy: 'Chaltu Feyisa (Station Admin)',
        status: 'Active',
      },
      {
        id: 'rt-6',
        destinationId: 'ADM-DST-006',
        name: 'Adama → Shashemene',
        origin: 'Adama',
        startingStation: 'Adama Smart Station',
        destination: 'Shashemene',
        region: 'Oromia',
        zone: 'West Arsi Zone',
        routeDescription: 'Modjo–Meki–Ziway–Shashemene Rift Valley Highway.',
        intermediateStops: ['Modjo', 'Meki', 'Ziway (Batu)'],
        estimatedDurationMin: 180,
        distanceKm: 190,
        lat: 7.2000,
        lng: 38.6000,
        distanceVerified: true,
        distanceSource: 'Ethiopian Roads Authority (ERA) Trunk Road A7',
        distanceUpdatedAt: '2026-10-01T08:00:00.000Z',
        distanceUpdatedBy: 'Chaltu Feyisa (Station Admin)',
        status: 'Active',
      },
      {
        id: 'rt-7',
        destinationId: 'ADM-DST-007',
        name: 'Adama → Bale Robe',
        origin: 'Adama',
        startingStation: 'Adama Smart Station',
        destination: 'Bale Robe',
        region: 'Oromia',
        zone: 'Bale Zone',
        routeDescription: 'Arsi–Bale Mountain Highway via Asella, Bekoji, Dodola & Goba.',
        intermediateStops: ['Asella', 'Bekoji', 'Dodola', 'Goba'],
        estimatedDurationMin: 360,
        distanceKm: 330,
        lat: 7.1167,
        lng: 40.0000,
        distanceVerified: true,
        distanceSource: 'Oromia Roads Authority Highland Survey',
        distanceUpdatedAt: '2026-10-01T08:00:00.000Z',
        distanceUpdatedBy: 'Chaltu Feyisa (Station Admin)',
        status: 'Active',
      },
      {
        id: 'rt-8',
        destinationId: 'ADM-DST-008',
        name: 'Adama → Nekemte',
        origin: 'Adama',
        startingStation: 'Adama Smart Station',
        destination: 'Nekemte',
        region: 'Oromia',
        zone: 'East Wollega Zone',
        routeDescription: 'Western Highway Corridor via Modjo, Ambo, Gedo & Bako.',
        intermediateStops: ['Modjo', 'Ambo', 'Gedo', 'Bako'],
        estimatedDurationMin: 375,
        distanceKm: 385,
        lat: 9.0893,
        lng: 36.5554,
        distanceVerified: true,
        distanceSource: 'Ethiopian Roads Authority (ERA) Trunk Road A4',
        distanceUpdatedAt: '2026-10-01T08:00:00.000Z',
        distanceUpdatedBy: 'Chaltu Feyisa (Station Admin)',
        status: 'Active',
      },
      {
        id: 'rt-9',
        destinationId: 'ADM-DST-009',
        name: 'Adama → Chiro',
        origin: 'Adama',
        startingStation: 'Adama Smart Station',
        destination: 'Chiro',
        region: 'Oromia',
        zone: 'West Hararghe Zone',
        routeDescription: 'Eastern Trunk Highway (A10/A1) via Metehara, Awash & Mieso.',
        intermediateStops: ['Metehara', 'Awash', 'Mieso'],
        estimatedDurationMin: 240,
        distanceKm: 235,
        lat: 9.0706,
        lng: 40.8653,
        distanceVerified: true,
        distanceSource: 'Ethiopian Roads Authority (ERA) Eastern Corridor',
        distanceUpdatedAt: '2026-10-01T08:00:00.000Z',
        distanceUpdatedBy: 'Chaltu Feyisa (Station Admin)',
        status: 'Active',
      },
      {
        id: 'rt-10',
        destinationId: 'ADM-DST-010',
        name: 'Adama → Ziway (Batu)',
        origin: 'Adama',
        startingStation: 'Adama Smart Station',
        destination: 'Ziway (Batu)',
        region: 'Oromia',
        zone: 'East Shewa Zone',
        routeDescription: 'Rift Valley Highway via Modjo & Meki.',
        intermediateStops: ['Modjo', 'Meki'],
        estimatedDurationMin: 115,
        distanceKm: 112,
        lat: 7.9333,
        lng: 38.7167,
        distanceVerified: true,
        distanceSource: 'Oromia Transport Bureau Corridor Table',
        distanceUpdatedAt: '2026-10-01T08:00:00.000Z',
        distanceUpdatedBy: 'Chaltu Feyisa (Station Admin)',
        status: 'Active',
      },
      {
        id: 'rt-11',
        destinationId: 'ADM-DST-011',
        name: 'Adama → Mojo',
        origin: 'Adama',
        startingStation: 'Adama Smart Station',
        destination: 'Mojo',
        region: 'Oromia',
        zone: 'East Shewa Zone',
        routeDescription: 'Direct Adama–Mojo Short-Distance Highway (A1).',
        intermediateStops: [],
        estimatedDurationMin: 25,
        distanceKm: 22,
        lat: 8.5868,
        lng: 39.1211,
        distanceVerified: true,
        distanceSource: 'Oromia Transport Bureau Short-Corridor Survey',
        distanceUpdatedAt: '2026-10-01T08:00:00.000Z',
        distanceUpdatedBy: 'Chaltu Feyisa (Station Admin)',
        status: 'Active',
      },
    ],
    gates: [
      { id: 'gt-1', gateNumber: 'G1', name: 'Gate 1 — Addis Corridor', zone: 'West Concourse', status: 'Boarding', currentScheduleId: 'sch-1' },
      { id: 'gt-2', gateNumber: 'G2', name: 'Gate 2 — Addis Express', zone: 'West Concourse', status: 'Assigned', currentScheduleId: 'sch-5' },
      { id: 'gt-3', gateNumber: 'G3', name: 'Gate 3 — Southern Rift & Hawassa', zone: 'West Concourse', status: 'Available' },
      { id: 'gt-4', gateNumber: 'G4', name: 'Gate 4 — Arsi & Bale Line', zone: 'East Concourse', status: 'Boarding', currentScheduleId: 'sch-3' },
      { id: 'gt-5', gateNumber: 'G5', name: 'Gate 5 — Regional Oromia Short', zone: 'East Concourse', status: 'Assigned', currentScheduleId: 'sch-6' },
      { id: 'gt-6', gateNumber: 'G6', name: 'Gate 6 — Intercity South Oromia', zone: 'East Concourse', status: 'Available' },
      { id: 'gt-7', gateNumber: 'G7', name: 'Gate 7 — Western Oromia Corridor', zone: 'South Bay', status: 'Available' },
      { id: 'gt-8', gateNumber: 'G8', name: 'Gate 8 — Inspection Bay', zone: 'South Bay', status: 'Maintenance' },
    ],
    schedules: [
      {
        id: 'sch-1',
        routeId: 'rt-1',
        companyId: 'cmp-2',
        vehicleId: 'veh-3',
        driverId: 'drv-3',
        gateId: 'gt-1',
        departureTime: isoOffsetMinutes(20),
        expectedArrivalTime: isoOffsetMinutes(115),
        officialFareEtb: 185,
        totalSeats: 49,
        reservedSeats: [1, 2, 3, 4, 7, 8, 12, 13, 14, 19, 20],
        status: 'Boarding',
        published: true,
        lastStatusUpdatedAt: isoOffsetMinutes(-4),
        occupancy: {
          passengersInside: 38,
          source: 'manual_update',
          updatedAt: isoOffsetMinutes(-4),
          updatedBy: 'Chaltu Feyisa (Station Admin · Gate G1)',
          note: 'Physical headcount including walk-up counter passengers.',
        },
      },
      {
        id: 'sch-2',
        routeId: 'rt-1',
        companyId: 'cmp-1',
        vehicleId: 'veh-1',
        driverId: 'drv-1',
        gateId: 'gt-2',
        departureTime: isoOffsetMinutes(-35),
        expectedArrivalTime: isoOffsetMinutes(60),
        officialFareEtb: 180,
        totalSeats: 45,
        reservedSeats: [1, 2, 5, 6, 9, 10, 11, 15, 16, 21, 22, 23, 24],
        status: 'In Transit',
        published: true,
        startedAt: isoOffsetMinutes(-32),
        lastStatusUpdatedAt: isoOffsetMinutes(-1),
        gps: {
          lat: 8.7412,
          lng: 38.9815,
          speedKmh: 76,
          updatedAt: isoOffsetMinutes(-1),
        },
      },
      {
        id: 'sch-3',
        routeId: 'rt-3',
        companyId: 'cmp-3',
        vehicleId: 'veh-4',
        driverId: 'drv-4',
        gateId: 'gt-4',
        departureTime: isoOffsetMinutes(35),
        expectedArrivalTime: isoOffsetMinutes(130),
        officialFareEtb: 165,
        totalSeats: 45,
        reservedSeats: [2, 3, 6, 10, 14, 18],
        status: 'Boarding',
        published: true,
        lastStatusUpdatedAt: isoOffsetMinutes(-9),
      },
      {
        id: 'sch-4',
        routeId: 'rt-2',
        companyId: 'cmp-1',
        vehicleId: 'veh-2',
        driverId: 'drv-2',
        gateId: 'gt-3',
        departureTime: isoOffsetMinutes(-90),
        expectedArrivalTime: isoOffsetMinutes(120),
        officialFareEtb: 410,
        totalSeats: 45,
        reservedSeats: [1, 2, 4, 8, 9, 15, 16, 17],
        status: 'In Transit',
        published: true,
        startedAt: isoOffsetMinutes(-88),
        lastStatusUpdatedAt: isoOffsetMinutes(-15),
        occupancy: {
          passengersInside: 45,
          source: 'manual_update',
          updatedAt: isoOffsetMinutes(-15),
          updatedBy: 'Abdi Wakjira (Driver)',
          note: 'Departed full after final Gate G3 boarding.',
        },
        gps: {
          lat: 8.1489,
          lng: 38.8211,
          speedKmh: 62,
          updatedAt: isoOffsetMinutes(-18), // Intentionally > 5 min old to demonstrate honest stale GPS handling
        },
      },
      {
        id: 'sch-5',
        routeId: 'rt-5',
        companyId: 'cmp-1',
        vehicleId: 'veh-5',
        driverId: 'drv-1',
        gateId: 'gt-2',
        departureTime: isoOffsetMinutes(110),
        expectedArrivalTime: isoOffsetMinutes(165),
        officialFareEtb: 95,
        totalSeats: 28,
        reservedSeats: [1, 3, 4],
        status: 'Scheduled',
        published: true,
        lastStatusUpdatedAt: isoOffsetMinutes(-25),
      },
      {
        id: 'sch-6',
        routeId: 'rt-6',
        companyId: 'cmp-3',
        vehicleId: 'veh-4',
        driverId: 'drv-4',
        gateId: 'gt-5',
        departureTime: isoOffsetMinutes(420),
        expectedArrivalTime: isoOffsetMinutes(600),
        officialFareEtb: 360,
        totalSeats: 45,
        reservedSeats: [5, 6],
        status: 'Delayed',
        published: true,
        lastStatusUpdatedAt: isoOffsetMinutes(-12),
      },
      {
        id: 'sch-7',
        routeId: 'rt-1',
        companyId: 'cmp-1',
        vehicleId: 'veh-7',
        driverId: 'drv-6',
        gateId: 'gt-2',
        departureTime: isoOffsetMinutes(18),
        expectedArrivalTime: isoOffsetMinutes(110),
        officialFareEtb: 210,
        totalSeats: 15,
        reservedSeats: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        status: 'Boarding',
        published: true,
        lastStatusUpdatedAt: isoOffsetMinutes(-3),
        occupancy: {
          passengersInside: 12,
          source: 'live_verified',
          updatedAt: isoOffsetMinutes(-3),
          updatedBy: 'QR & Gate Boarding System',
          note: '12 passengers verified boarding Minibus OR-3-M20418 at Gate G2.',
        },
      },
      {
        id: 'sch-8',
        routeId: 'rt-5',
        companyId: 'cmp-2',
        vehicleId: 'veh-8',
        driverId: 'drv-7',
        gateId: 'gt-5',
        departureTime: isoOffsetMinutes(28),
        expectedArrivalTime: isoOffsetMinutes(83),
        officialFareEtb: 105,
        totalSeats: 14,
        reservedSeats: [1, 2, 3, 4],
        status: 'Boarding',
        published: true,
        lastStatusUpdatedAt: isoOffsetMinutes(-6),
        occupancy: {
          passengersInside: 6,
          source: 'manual_update',
          updatedAt: isoOffsetMinutes(-6),
          updatedBy: 'Chaltu Feyisa (Station Admin · Gate G5)',
          note: 'Verified walk-up minibus occupancy count.',
        },
      },
      {
        id: 'sch-9',
        routeId: 'rt-2',
        companyId: 'cmp-3',
        vehicleId: 'veh-9',
        driverId: 'drv-8',
        gateId: 'gt-6',
        departureTime: isoOffsetMinutes(52),
        expectedArrivalTime: isoOffsetMinutes(262),
        officialFareEtb: 450,
        totalSeats: 15,
        reservedSeats: [1, 2],
        status: 'Scheduled',
        published: true,
        lastStatusUpdatedAt: isoOffsetMinutes(-14),
      },
      {
        id: 'sch-10',
        routeId: 'rt-4',
        companyId: 'cmp-2',
        vehicleId: 'veh-3',
        driverId: 'drv-3',
        gateId: 'gt-7',
        departureTime: isoOffsetMinutes(150),
        expectedArrivalTime: isoOffsetMinutes(530),
        officialFareEtb: 720,
        totalSeats: 49,
        reservedSeats: [1, 2, 3, 4],
        status: 'Scheduled',
        published: true,
        lastStatusUpdatedAt: isoOffsetMinutes(-18),
      },
      {
        id: 'sch-11',
        routeId: 'rt-7',
        companyId: 'cmp-3',
        vehicleId: 'veh-4',
        driverId: 'drv-4',
        gateId: 'gt-4',
        departureTime: isoOffsetMinutes(210),
        expectedArrivalTime: isoOffsetMinutes(570),
        officialFareEtb: 610,
        totalSeats: 45,
        reservedSeats: [1, 5, 6],
        status: 'Scheduled',
        published: true,
        lastStatusUpdatedAt: isoOffsetMinutes(-20),
      },
      {
        id: 'sch-12',
        routeId: 'rt-8',
        companyId: 'cmp-2',
        vehicleId: 'veh-8',
        driverId: 'drv-7',
        gateId: 'gt-7',
        departureTime: isoOffsetMinutes(185),
        expectedArrivalTime: isoOffsetMinutes(560),
        officialFareEtb: 690,
        totalSeats: 14,
        reservedSeats: [1, 2],
        status: 'Scheduled',
        published: true,
        lastStatusUpdatedAt: isoOffsetMinutes(-16),
      },
      {
        id: 'sch-13',
        routeId: 'rt-9',
        companyId: 'cmp-3',
        vehicleId: 'veh-9',
        driverId: 'drv-8',
        gateId: 'gt-4',
        departureTime: isoOffsetMinutes(240),
        expectedArrivalTime: isoOffsetMinutes(480),
        officialFareEtb: 460,
        totalSeats: 15,
        reservedSeats: [1],
        status: 'Scheduled',
        published: true,
        lastStatusUpdatedAt: isoOffsetMinutes(-19),
      },
      {
        id: 'sch-14',
        routeId: 'rt-10',
        companyId: 'cmp-1',
        vehicleId: 'veh-7',
        driverId: 'drv-6',
        gateId: 'gt-3',
        departureTime: isoOffsetMinutes(95),
        expectedArrivalTime: isoOffsetMinutes(210),
        officialFareEtb: 225,
        totalSeats: 15,
        reservedSeats: [1, 2, 3],
        status: 'Scheduled',
        published: true,
        lastStatusUpdatedAt: isoOffsetMinutes(-11),
      },
    ],
    tickets: [
      {
        id: 'tkt-1',
        ticketCode: 'ADM-TKT-90412',
        scheduleId: 'sch-1',
        passengerUserId: 'usr-passenger',
        passengerName: 'Bekele Tadesse',
        passengerPhone: '+251 911 234 567',
        seatNumber: 12,
        fareEtb: 185,
        paymentStatus: 'Pay at station',
        status: 'Confirmed',
        qrPayload: 'ADAMA-SMART-STATION|ADM-TKT-90412|sch-1|SEAT-12',
        queueNumber: 'Q-G1-002',
        createdAt: isoOffsetMinutes(-50),
      },
      {
        id: 'tkt-2',
        ticketCode: 'ADM-TKT-90388',
        scheduleId: 'sch-2',
        passengerUserId: 'usr-passenger',
        passengerName: 'Bekele Tadesse',
        passengerPhone: '+251 911 234 567',
        seatNumber: 9,
        fareEtb: 180,
        paymentStatus: 'Paid (Station Desk)',
        status: 'Used',
        qrPayload: 'ADAMA-SMART-STATION|ADM-TKT-90388|sch-2|SEAT-9',
        queueNumber: 'Q-G2-001',
        boardedAt: isoOffsetMinutes(-38),
        verifiedBy: 'Dawit Gemechu',
        createdAt: isoOffsetMinutes(-120),
      },
    ],
    queues: [
      {
        id: 'q-1',
        queueNumber: 'Q-G1-001',
        sequence: 1,
        scheduleId: 'sch-1',
        gateId: 'gt-1',
        passengerName: 'Hiwot Mekonnen',
        passengerPhone: '+251 911 552 100',
        status: 'Called',
        createdAt: isoOffsetMinutes(-55),
        updatedAt: isoOffsetMinutes(-5),
      },
      {
        id: 'q-2',
        queueNumber: 'Q-G1-002',
        sequence: 2,
        scheduleId: 'sch-1',
        gateId: 'gt-1',
        passengerUserId: 'usr-passenger',
        passengerName: 'Bekele Tadesse',
        passengerPhone: '+251 911 234 567',
        ticketCode: 'ADM-TKT-90412',
        status: 'Waiting',
        createdAt: isoOffsetMinutes(-50),
        updatedAt: isoOffsetMinutes(-50),
      },
      {
        id: 'q-3',
        queueNumber: 'Q-G4-001',
        sequence: 1,
        scheduleId: 'sch-3',
        gateId: 'gt-4',
        passengerName: 'Yonas Abera',
        passengerPhone: '+251 914 881 002',
        status: 'Waiting',
        createdAt: isoOffsetMinutes(-25),
        updatedAt: isoOffsetMinutes(-25),
      },
    ],
    tariffs: [
      {
        id: 'trf-1',
        routeId: 'rt-1',
        vehicleType: 'Express Coach',
        officialFareEtb: 185,
        previousFareEtb: 170,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        notes: 'Adama–Addis Expressway toll included.',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-2',
        routeId: 'rt-1',
        vehicleType: 'Coach Bus',
        officialFareEtb: 180,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-3',
        routeId: 'rt-2',
        vehicleType: 'Coach Bus',
        officialFareEtb: 410,
        previousFareEtb: 390,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-4',
        routeId: 'rt-3',
        vehicleType: 'Coach Bus',
        officialFareEtb: 165,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-5',
        routeId: 'rt-4',
        vehicleType: 'Express Coach',
        officialFareEtb: 720,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-6',
        routeId: 'rt-5',
        vehicleType: 'Mid-Bus',
        officialFareEtb: 95,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-7',
        routeId: 'rt-6',
        vehicleType: 'Coach Bus',
        officialFareEtb: 360,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-8',
        routeId: 'rt-7',
        vehicleType: 'Coach Bus',
        officialFareEtb: 610,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-9',
        routeId: 'rt-1',
        vehicleType: 'Minibus',
        vehicleLevel: 1,
        officialFareEtb: 210,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        notes: 'Level 1 Minibus Expressway Shuttle (Adama–Addis).',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-16',
        routeId: 'rt-1',
        vehicleType: 'Minibus',
        vehicleLevel: 2,
        officialFareEtb: 195,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        notes: 'Level 2 Minibus Standard (Adama–Addis).',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-17',
        routeId: 'rt-1',
        vehicleType: 'Minibus',
        vehicleLevel: 3,
        officialFareEtb: 180,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        notes: 'Level 3 Minibus Economy (Adama–Addis).',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-18',
        routeId: 'rt-5',
        vehicleType: 'Minibus',
        vehicleLevel: 1,
        officialFareEtb: 115,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        notes: 'Level 1 Minibus (Adama–Bishoftu).',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-10',
        routeId: 'rt-5',
        vehicleType: 'Minibus',
        vehicleLevel: 2,
        officialFareEtb: 105,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        notes: 'Level 2 Minibus (Adama–Bishoftu).',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-19',
        routeId: 'rt-5',
        vehicleType: 'Minibus',
        vehicleLevel: 3,
        officialFareEtb: 95,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        notes: 'Level 3 Minibus (Adama–Bishoftu).',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-20',
        routeId: 'rt-2',
        vehicleType: 'Minibus',
        vehicleLevel: 1,
        officialFareEtb: 470,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        notes: 'Level 1 Minibus (Adama–Hawassa).',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-11',
        routeId: 'rt-2',
        vehicleType: 'Minibus',
        vehicleLevel: 2,
        officialFareEtb: 450,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        notes: 'Level 2 Minibus (Adama–Hawassa).',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-21',
        routeId: 'rt-2',
        vehicleType: 'Minibus',
        vehicleLevel: 3,
        officialFareEtb: 425,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        notes: 'Level 3 Minibus (Adama–Hawassa).',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-22',
        routeId: 'rt-8',
        vehicleType: 'Minibus',
        vehicleLevel: 1,
        officialFareEtb: 720,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        notes: 'Level 1 Minibus (Adama–Jimma).',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-12',
        routeId: 'rt-8',
        vehicleType: 'Minibus',
        vehicleLevel: 2,
        officialFareEtb: 690,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        notes: 'Level 2 Minibus (Adama–Jimma).',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-23',
        routeId: 'rt-8',
        vehicleType: 'Minibus',
        vehicleLevel: 3,
        officialFareEtb: 650,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        notes: 'Level 3 Minibus (Adama–Jimma).',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-24',
        routeId: 'rt-9',
        vehicleType: 'Minibus',
        vehicleLevel: 1,
        officialFareEtb: 480,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        notes: 'Level 1 Minibus (Adama–Bale Robe).',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-13',
        routeId: 'rt-9',
        vehicleType: 'Minibus',
        vehicleLevel: 2,
        officialFareEtb: 460,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        notes: 'Level 2 Minibus (Adama–Bale Robe).',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-25',
        routeId: 'rt-9',
        vehicleType: 'Minibus',
        vehicleLevel: 3,
        officialFareEtb: 435,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        notes: 'Level 3 Minibus (Adama–Bale Robe).',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-26',
        routeId: 'rt-10',
        vehicleType: 'Minibus',
        vehicleLevel: 1,
        officialFareEtb: 240,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        notes: 'Level 1 Minibus (Adama–Asella).',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-14',
        routeId: 'rt-10',
        vehicleType: 'Minibus',
        vehicleLevel: 2,
        officialFareEtb: 225,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        notes: 'Level 2 Minibus (Adama–Asella).',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-27',
        routeId: 'rt-10',
        vehicleType: 'Minibus',
        vehicleLevel: 3,
        officialFareEtb: 210,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        notes: 'Level 3 Minibus (Adama–Asella).',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-28',
        routeId: 'rt-11',
        vehicleType: 'Minibus',
        vehicleLevel: 1,
        officialFareEtb: 50,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        notes: 'Level 1 Minibus (Adama–Mojo).',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-15',
        routeId: 'rt-11',
        vehicleType: 'Minibus',
        vehicleLevel: 2,
        officialFareEtb: 45,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        notes: 'Level 2 Minibus (Adama–Mojo).',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'trf-29',
        routeId: 'rt-11',
        vehicleType: 'Minibus',
        vehicleLevel: 3,
        officialFareEtb: 40,
        effectiveDate: '2026-10-01',
        authorityRef: 'OTB-DIR-2026-14',
        notes: 'Level 3 Minibus (Adama–Mojo).',
        updatedAt: '2026-10-01T08:00:00.000Z',
      },
    ],
    facilities: [
      { id: 'fac-1', name: 'Main Ticket Counters (1–6)', category: 'Ticket Counter', zone: 'Central Hall', mapX: 28, mapY: 62, openHours: '04:30 – 21:30', description: 'Official station counter for seat reservations and pay-at-station validation.', isOpen: true },
      { id: 'fac-2', name: 'West Boarding Gates (G1–G3)', category: 'Gate', zone: 'West Concourse', mapX: 20, mapY: 22, openHours: '04:30 – 22:30', description: 'Addis Ababa Expressway & Hawassa departures.', isOpen: true },
      { id: 'fac-3', name: 'East Boarding Gates (G4–G6)', category: 'Gate', zone: 'East Concourse', mapX: 72, mapY: 22, openHours: '04:30 – 22:30', description: 'Asella, Bale Robe, Chiro, and Oromia regional routes.', isOpen: true },
      { id: 'fac-4', name: 'Main Passenger Waiting Hall', category: 'Waiting Room', zone: 'Central Hall', mapX: 48, mapY: 46, openHours: '04:30 – 22:30', description: 'Seating for 420 passengers with digital gate displays and charging points.', isOpen: true },
      { id: 'fac-5', name: 'Public Restrooms (North)', category: 'Toilet', zone: 'North Corridor', mapX: 48, mapY: 20, openHours: '04:30 – 22:30', description: 'Accessible restrooms and baby changing station.', isOpen: true },
      { id: 'fac-6', name: 'Rift Valley Café & Dining', category: 'Restaurant', zone: 'East Mezzanine', mapX: 78, mapY: 52, openHours: '05:00 – 21:00', description: 'Traditional Ethiopian coffee, snacks, and hot meals.', isOpen: true },
      { id: 'fac-7', name: 'Adama Travel Mart', category: 'Shop', zone: 'West Wing', mapX: 16, mapY: 54, openHours: '05:30 – 20:30', description: 'Water, travel supplies, and SIM top-ups.', isOpen: true },
      { id: 'fac-8', name: 'Station Police & Safety Post', category: 'Police Office', zone: 'South Plaza', mapX: 76, mapY: 82, openHours: '24 Hours', description: 'On-site Traffic & City Police liaison and safety reporting desk.', isOpen: true },
      { id: 'fac-9', name: 'Information & Assistance Desk', category: 'Information Desk', zone: 'Central Hall', mapX: 50, mapY: 70, openHours: '04:30 – 22:30', description: 'Multilingual passenger guidance (Afaan Oromo, Amharic, English).', isOpen: true },
      { id: 'fac-10', name: 'Lost & Found Office', category: 'Lost & Found', zone: 'South Wing', mapX: 32, mapY: 82, openHours: '06:00 – 20:00', description: 'Luggage storage verification and recovered items claim desk.', isOpen: true },
      { id: 'fac-11', name: 'Passenger Drop-off & Parking', category: 'Parking', zone: 'South Forecourt', mapX: 52, mapY: 91, openHours: '24 Hours', description: 'Short-term taxi drop-off and public parking bays.', isOpen: true },
      { id: 'fac-12', name: 'East Emergency Exit', category: 'Emergency Exit', zone: 'East Concourse', mapX: 92, mapY: 36, openHours: '24 Hours', description: 'Unobstructed emergency evacuation corridor.', isOpen: true },
    ],
    announcements: [
      {
        id: 'ann-1',
        title: 'Demo Environment Notice — Sample Station Data Active',
        message: 'Sample routes, schedules, and demo accounts are loaded for testing. Verified operators and administrators update live departures directly.',
        priority: 'Important',
        publishedBy: 'Station Operations Desk',
        createdAt: isoOffsetMinutes(-180),
      },
      {
        id: 'ann-2',
        title: 'Gate 8 Scheduled Safety Inspection',
        message: 'Gate 8 (South Bay) is temporarily under routine maintenance today until 17:00 EAT. All Western Corridor departures use Gate 7.',
        priority: 'Normal',
        publishedBy: 'Chaltu Feyisa (Station Admin)',
        createdAt: isoOffsetMinutes(-95),
      },
    ],
    reports: [
      {
        id: 'rep-1',
        referenceCode: 'RPT-TRF-2026-014',
        type: 'tariff_violation',
        reporterUserId: 'usr-passenger',
        reporterName: 'Bekele Tadesse',
        reporterContact: '+251 911 234 567',
        companyId: 'cmp-3',
        vehicleRegNumber: 'OR-3-D55019',
        routeName: 'Adama → Shashemene',
        expectedFareEtb: 360,
        chargedFareEtb: 430,
        incidentDate: isoOffsetMinutes(-300),
        description: 'Conductor requested 430 ETB instead of the official 360 ETB tariff posted at Gate 5.',
        verifiedByPolice: false,
        status: 'Under Review',
        assignedTo: 'Insp. Solomon Hailu',
        investigationNotes: [
          { author: 'Insp. Solomon Hailu', role: 'traffic_police', note: 'Requested company fare manifest for Gate 5 morning departure.', createdAt: isoOffsetMinutes(-120) },
        ],
        createdAt: isoOffsetMinutes(-290),
        updatedAt: isoOffsetMinutes(-120),
      },
      {
        id: 'rep-2',
        referenceCode: 'RPT-STN-2026-009',
        type: 'stolen_vehicle',
        reporterName: 'Girma Bekele',
        reporterContact: '+251 911 776 554',
        vehicleRegNumber: 'OR-3-X11902',
        lastKnownLocation: 'Adama Bole Area / Ring Road',
        incidentDate: isoOffsetMinutes(-600),
        description: 'White Toyota HiAce commuter minibus reported missing near Adama eastern ring road.',
        verifiedByPolice: false,
        status: 'Submitted',
        investigationNotes: [],
        createdAt: isoOffsetMinutes(-580),
        updatedAt: isoOffsetMinutes(-580),
      },
    ],
    sosAlerts: [
      {
        id: 'sos-1',
        caseNumber: 'SOS-2026-0041',
        sourceType: 'driver_sos',
        driverId: 'drv-2',
        driverName: 'Abdi Wakjira',
        driverPhone: '+251 911 887 654',
        vehicleId: 'veh-2',
        vehicleRegNumber: 'OR-3-B19204',
        companyId: 'cmp-1',
        companyName: 'Oda Intercity Transport S.C.',
        tripId: 'sch-4',
        routeName: 'Adama → Hawassa',
        origin: 'Adama',
        destination: 'Hawassa',
        incidentType: 'Roadside emergency',
        description: 'Suspicious roadblock reported 8 km north of Ziway; vehicle pulled over safely near patrol checkpoint.',
        gpsSnapshot: {
          lat: 8.1489,
          lng: 38.8211,
          capturedAt: isoOffsetMinutes(-22),
          isStale: false,
          ageMinutes: 0,
        },
        tripStatusAtIncident: 'In Transit',
        status: 'Acknowledged by Police',
        escalationLevel: 0,
        acknowledgedBy: 'Cmdr. Kebede Hunde',
        acknowledgedAt: isoOffsetMinutes(-19),
        assignedOfficer: 'Cmdr. Kebede Hunde',
        deliveryLogs: [
          { channel: 'Police Dashboard', recipient: 'Adama City Police Emergency Unit', status: 'Delivered', timestamp: isoOffsetMinutes(-22) },
          { channel: 'Station Emergency Desk', recipient: 'Adama Smart Station Control', status: 'Delivered', timestamp: isoOffsetMinutes(-22) },
          { channel: 'SMS Gateway (Configured)', recipient: '+251 22 111 9911', status: 'Pending Config', timestamp: isoOffsetMinutes(-22) },
        ],
        policeNotes: [
          { author: 'Cmdr. Kebede Hunde', note: 'Ziway highway patrol unit dispatched to coordinates 8.1489, 38.8211. Driver contacted by phone.', createdAt: isoOffsetMinutes(-18) },
        ],
        createdAt: isoOffsetMinutes(-22),
        updatedAt: isoOffsetMinutes(-18),
      },
    ],
    lostFound: [
      {
        id: 'lf-1',
        referenceCode: 'LF-2026-081',
        reportKind: 'Found',
        category: 'Backpack / Bag',
        description: 'Navy blue canvas backpack with laptop sleeve',
        identifyingDetails: 'Red luggage tag on top handle',
        locationSeen: 'Main Passenger Waiting Hall — Row C',
        dateSeen: isoOffsetMinutes(-240),
        contactDetails: 'Lost & Found Desk (+251 22 111 0911)',
        status: 'Found',
        createdAt: isoOffsetMinutes(-240),
        updatedAt: isoOffsetMinutes(-240),
      },
      {
        id: 'lf-2',
        referenceCode: 'LF-2026-082',
        reportKind: 'Lost',
        category: 'Documents / ID',
        description: 'Brown leather wallet with Kebele ID and bank card',
        identifyingDetails: 'Initials M.K. embossed inside',
        locationSeen: 'Main Ticket Counters (1–6)',
        dateSeen: isoOffsetMinutes(-150),
        contactDetails: '+251 920 114 433',
        status: 'Reported',
        createdAt: isoOffsetMinutes(-150),
        updatedAt: isoOffsetMinutes(-150),
      },
    ],
    notifications: [
      {
        id: 'ntf-1',
        userId: 'usr-passenger',
        title: 'Gate 1 Boarding Now',
        message: 'Selam Express Bus Line (AA-3-C77410) to Addis Ababa is boarding at Gate 1.',
        category: 'Gate',
        read: false,
        createdAt: isoOffsetMinutes(-10),
      },
      {
        id: 'ntf-2',
        targetRole: 'city_police',
        title: 'Police Alert Active: SOS-2026-0041',
        message: 'Driver Abdi Wakjira (OR-3-B19204) on Adama → Hawassa reported Roadside emergency.',
        category: 'SOS',
        read: true,
        createdAt: isoOffsetMinutes(-22),
      },
    ],
    auditLogs: [
      {
        id: 'aud-1',
        actorId: 'usr-station',
        actorName: 'Chaltu Feyisa',
        actorRole: 'station_admin',
        action: 'SCHEDULE_PUBLISHED',
        targetType: 'Schedule',
        targetId: 'sch-1',
        details: 'Published Gate 1 departure for Adama → Addis Ababa (Expressway).',
        createdAt: isoOffsetMinutes(-60),
      },
      {
        id: 'aud-2',
        actorId: 'usr-police',
        actorName: 'Cmdr. Kebede Hunde',
        actorRole: 'city_police',
        action: 'SOS_ACKNOWLEDGED',
        targetType: 'DriverEmergencyAlert',
        targetId: 'SOS-2026-0041',
        details: 'Acknowledged urgent driver SOS and dispatched patrol unit.',
        createdAt: isoOffsetMinutes(-19),
      },
    ],
    vehicleGateLogs: [
      {
        id: 'vgate-5',
        logCode: 'GATE-2026-0046',
        direction: 'Entry',
        driverId: 'drv-6',
        driverName: 'Bikila Tadesse',
        badgeCode: 'ADM-DRV-6041',
        vehicleId: 'veh-7',
        expectedPlate: 'OR-3-M20418',
        companyId: 'cmp-1',
        companyName: 'Oda Intercity Transport S.C.',
        gateCheckpoint: 'Main Entrance Gate A',
        previousVehicleStatus: 'Outside Station',
        newVehicleStatus: 'Inside Station',
        assignedTripId: 'sch-7',
        assignedTripStatus: 'Boarding',
        plateVerificationStatus: 'Matched',
        detectedPlate: 'OR-3-M20418',
        plateConfidenceNote: 'Camera OCR matched registered minibus plate.',
        scannedByUserId: 'usr-station',
        scannedByName: 'Chaltu Feyisa',
        scannedByRole: 'station_admin',
        timestamp: isoOffsetMinutes(-12),
      },
      {
        id: 'vgate-2',
        logCode: 'GATE-2026-0044',
        direction: 'Entry',
        driverId: 'drv-4',
        driverName: 'Ibrahim Mohammed',
        badgeCode: 'ADM-DRV-1044',
        vehicleId: 'veh-4',
        expectedPlate: 'OR-3-D55019',
        companyId: 'cmp-3',
        companyName: 'Awash Valley Coach',
        gateCheckpoint: 'Main Entry Gate',
        previousVehicleStatus: 'Outside Station',
        newVehicleStatus: 'Inside Station',
        assignedTripId: 'sch-3',
        assignedTripStatus: 'Boarding',
        plateVerificationStatus: 'Matched',
        detectedPlate: 'OR-3-D55019',
        plateConfidenceNote: 'Camera plate verified at Main Entry Gate.',
        scannedByUserId: 'usr-station',
        scannedByName: 'Chaltu Feyisa',
        scannedByRole: 'station_admin',
        timestamp: isoOffsetMinutes(-19),
      },
      {
        id: 'vgate-6',
        logCode: 'GATE-2026-0045',
        direction: 'Entry',
        driverId: 'drv-7',
        driverName: 'Samuel Teshome',
        badgeCode: 'ADM-DRV-7088',
        vehicleId: 'veh-8',
        expectedPlate: 'AA-3-M88421',
        companyId: 'cmp-2',
        companyName: 'Selam Express Bus Line',
        gateCheckpoint: 'North Entrance Gate B',
        previousVehicleStatus: 'Outside Station',
        newVehicleStatus: 'Inside Station',
        assignedTripId: 'sch-8',
        assignedTripStatus: 'Boarding',
        plateVerificationStatus: 'Matched',
        detectedPlate: 'AA-3-M88421',
        plateConfidenceNote: 'Camera OCR matched registered minibus plate.',
        scannedByUserId: 'usr-station',
        scannedByName: 'Chaltu Feyisa',
        scannedByRole: 'station_admin',
        timestamp: isoOffsetMinutes(-22),
      },
      {
        id: 'vgate-1',
        logCode: 'GATE-2026-0043',
        direction: 'Entry',
        driverId: 'drv-3',
        driverName: 'Mekonnen Tesfaye',
        badgeCode: 'ADM-DRV-0912',
        vehicleId: 'veh-3',
        expectedPlate: 'AA-3-C77410',
        companyId: 'cmp-2',
        companyName: 'Selam Express Bus Line',
        gateCheckpoint: 'Main Entry Gate',
        previousVehicleStatus: 'Outside Station',
        newVehicleStatus: 'Inside Station',
        assignedTripId: 'sch-1',
        assignedTripStatus: 'Boarding',
        plateVerificationStatus: 'Matched',
        detectedPlate: 'AA-3-C77410',
        plateConfidenceNote: 'Camera plate verified at Main Entry Gate.',
        scannedByUserId: 'usr-station',
        scannedByName: 'Chaltu Feyisa',
        scannedByRole: 'station_admin',
        timestamp: isoOffsetMinutes(-28),
      },
      {
        id: 'vgate-3',
        logCode: 'GATE-2026-0042',
        direction: 'Exit',
        driverId: 'drv-1',
        driverName: 'Dawit Gemechu',
        badgeCode: 'ADM-DRV-4120',
        vehicleId: 'veh-1',
        expectedPlate: 'OR-3-A48291',
        companyId: 'cmp-1',
        companyName: 'Oda Intercity Transport S.C.',
        gateCheckpoint: 'Main Exit Gate',
        previousVehicleStatus: 'Inside Station',
        newVehicleStatus: 'In Service',
        assignedTripId: 'sch-2',
        assignedTripStatus: 'In Transit',
        plateVerificationStatus: 'Matched',
        detectedPlate: 'OR-3-A48291',
        plateConfidenceNote: 'Departed on active trip Adama → Addis Ababa.',
        scannedByUserId: 'usr-station',
        scannedByName: 'Chaltu Feyisa',
        scannedByRole: 'station_admin',
        timestamp: isoOffsetMinutes(-33),
      },
      {
        id: 'vgate-7',
        logCode: 'GATE-2026-0040',
        direction: 'Exit',
        driverId: 'drv-8',
        driverName: 'Girma Bekele',
        badgeCode: 'ADM-DRV-8031',
        vehicleId: 'veh-9',
        expectedPlate: 'OR-3-M31905',
        companyId: 'cmp-3',
        companyName: 'Awash Valley Coach',
        gateCheckpoint: 'Main Exit Gate B',
        previousVehicleStatus: 'Inside Station',
        newVehicleStatus: 'Outside Station',
        assignedTripId: 'sch-9',
        assignedTripStatus: 'Scheduled',
        plateVerificationStatus: 'Matched',
        detectedPlate: 'OR-3-M31905',
        plateConfidenceNote: 'Scheduled turnaround check before return arrival.',
        scannedByUserId: 'usr-station',
        scannedByName: 'Chaltu Feyisa',
        scannedByRole: 'station_admin',
        timestamp: isoOffsetMinutes(-41),
      },
      {
        id: 'vgate-4',
        logCode: 'GATE-2026-0041',
        direction: 'Exit',
        driverId: 'drv-2',
        driverName: 'Abdi Wakjira',
        badgeCode: 'ADM-DRV-2019',
        vehicleId: 'veh-2',
        expectedPlate: 'OR-3-B19204',
        companyId: 'cmp-1',
        companyName: 'Oda Intercity Transport S.C.',
        gateCheckpoint: 'Main Exit Gate',
        previousVehicleStatus: 'Inside Station',
        newVehicleStatus: 'In Service',
        assignedTripId: 'sch-4',
        assignedTripStatus: 'In Transit',
        plateVerificationStatus: 'Not Used',
        scannedByUserId: 'usr-station',
        scannedByName: 'Chaltu Feyisa',
        scannedByRole: 'station_admin',
        timestamp: isoOffsetMinutes(-89),
        vehicleCode: 'ADM-BUS-9204',
        assignedRouteName: 'Adama → Hawassa',
        destination: 'Hawassa',
        scanMethod: 'Automatic QR',
        entryTimestamp: isoOffsetMinutes(-140),
        dwellMinutes: 51,
      },
    ],
    gateSecurityAttempts: [],
    vehicleVisits: [],
    barrierCommands: [],
    deviceErrorLogs: [],
    scannerDevices: [
      {
        id: 'scn-entry-1',
        deviceCode: 'SCN-ENTRY-01',
        name: 'Entry Gate A Fixed Network Scanner',
        scannerType: 'Fixed Network',
        direction: 'Entry',
        gateCheckpoint: 'Entry Gate A',
        barrierEnabled: true,
        apiKeyHash: hashPassword(crypto.randomBytes(24).toString('hex')),
        apiKeyPreview: 'adm_scn_••••ENT1',
        status: 'Active',
        lastSeenAt: isoOffsetMinutes(-1),
        lastScanCount: 14,
        barrierState: 'CLOSED',
        safetySensors: {
          vehicleLoopOccupied: false,
          photocellClear: true,
          emergencyStopPressed: false,
          manualReleaseEngaged: false,
        },
        heartbeatIntervalSec: 15,
        controllerHost: 'edge-entry-gate-a.local',
        createdAt: nowIso,
      },
      {
        id: 'scn-exit-1',
        deviceCode: 'SCN-EXIT-01',
        name: 'Exit Gate B Fixed Network Scanner',
        scannerType: 'Fixed Network',
        direction: 'Exit',
        gateCheckpoint: 'Exit Gate B',
        barrierEnabled: true,
        apiKeyHash: hashPassword(crypto.randomBytes(24).toString('hex')),
        apiKeyPreview: 'adm_scn_••••EXT1',
        status: 'Active',
        lastSeenAt: isoOffsetMinutes(-2),
        lastScanCount: 11,
        barrierState: 'CLOSED',
        safetySensors: {
          vehicleLoopOccupied: false,
          photocellClear: true,
          emergencyStopPressed: false,
          manualReleaseEngaged: false,
        },
        heartbeatIntervalSec: 15,
        controllerHost: 'edge-exit-gate-b.local',
        createdAt: nowIso,
      },
      {
        id: 'scn-usb-1',
        deviceCode: 'SCN-USB-01',
        name: 'Entry Gate Handheld Backup USB Scanner',
        scannerType: 'Handheld USB',
        direction: 'Entry',
        gateCheckpoint: 'Entry Gate A',
        barrierEnabled: true,
        apiKeyHash: hashPassword(crypto.randomBytes(24).toString('hex')),
        apiKeyPreview: 'adm_scn_••••USB1',
        status: 'Active',
        lastSeenAt: isoOffsetMinutes(-3),
        lastScanCount: 5,
        barrierState: 'CLOSED',
        safetySensors: {
          vehicleLoopOccupied: false,
          photocellClear: true,
          emergencyStopPressed: false,
          manualReleaseEngaged: false,
        },
        heartbeatIntervalSec: 15,
        controllerHost: 'edge-entry-gate-a.local',
        createdAt: nowIso,
      },
      {
        id: 'scn-usb-2',
        deviceCode: 'SCN-USB-02',
        name: 'Exit Gate Handheld Backup USB Scanner',
        scannerType: 'Handheld USB',
        direction: 'Exit',
        gateCheckpoint: 'Exit Gate B',
        barrierEnabled: true,
        apiKeyHash: hashPassword(crypto.randomBytes(24).toString('hex')),
        apiKeyPreview: 'adm_scn_••••USB2',
        status: 'Active',
        lastSeenAt: isoOffsetMinutes(-4),
        lastScanCount: 3,
        barrierState: 'CLOSED',
        safetySensors: {
          vehicleLoopOccupied: false,
          photocellClear: true,
          emergencyStopPressed: false,
          manualReleaseEngaged: false,
        },
        heartbeatIntervalSec: 15,
        controllerHost: 'edge-exit-gate-b.local',
        createdAt: nowIso,
      },
    ],
    newsPosts: [],
    fareHistory: [],
    newsMedia: {},
    parcels: [],
    parcelPayments: [],
    parcelComplaints: [],
    parcelCounter: 1,
    seatHolds: [],
    ticketPayments: [],
    refundRequests: [],
    exitFeeRules: createDefaultExitFeeRules(nowIso),
    driverWallets: [],
    walletTransactions: [],
    exitTickets: [],
    exitTicketCounter: 1,
    cities: createSeedCities(nowIso),
    cityRoutes: createSeedCityRoutes(nowIso),
    parcelPricingRules: [
      {
        id: 'prule-addis',
        destinationCity: 'Addis Ababa',
        stationName: 'Addis Ababa — Kality / Autobis Tera Hub',
        baseFeeEtb: 140,
        perKgEtb: 28,
        sizeMultipliers: { Small: 1, Medium: 1.25, Large: 1.6, 'Extra Large': 2.1 },
        expressMultiplier: 1.45,
        estimatedTransitHoursStandard: 3,
        estimatedTransitHoursExpress: 2,
        active: true,
        updatedAt: nowIso,
        updatedBy: 'Adama City Transport Agency',
      },
      {
        id: 'prule-bishoftu',
        destinationCity: 'Bishoftu',
        stationName: 'Bishoftu Central Terminal',
        baseFeeEtb: 95,
        perKgEtb: 20,
        sizeMultipliers: { Small: 1, Medium: 1.2, Large: 1.5, 'Extra Large': 1.9 },
        expressMultiplier: 1.35,
        estimatedTransitHoursStandard: 2,
        estimatedTransitHoursExpress: 1,
        active: true,
        updatedAt: nowIso,
        updatedBy: 'Adama City Transport Agency',
      },
      {
        id: 'prule-asella',
        destinationCity: 'Asella',
        stationName: 'Asella Bus Station (Arsi)',
        baseFeeEtb: 120,
        perKgEtb: 24,
        sizeMultipliers: { Small: 1, Medium: 1.25, Large: 1.55, 'Extra Large': 2.0 },
        expressMultiplier: 1.4,
        estimatedTransitHoursStandard: 3,
        estimatedTransitHoursExpress: 2,
        active: true,
        updatedAt: nowIso,
        updatedBy: 'Adama City Transport Agency',
      },
      {
        id: 'prule-ziway',
        destinationCity: 'Ziway (Batu)',
        stationName: 'Batu (Ziway) Intercity Station',
        baseFeeEtb: 135,
        perKgEtb: 26,
        sizeMultipliers: { Small: 1, Medium: 1.25, Large: 1.6, 'Extra Large': 2.0 },
        expressMultiplier: 1.4,
        estimatedTransitHoursStandard: 3,
        estimatedTransitHoursExpress: 2,
        active: true,
        updatedAt: nowIso,
        updatedBy: 'Adama City Transport Agency',
      },
      {
        id: 'prule-shashemene',
        destinationCity: 'Shashemene',
        stationName: 'Shashemene Main Terminal',
        baseFeeEtb: 185,
        perKgEtb: 34,
        sizeMultipliers: { Small: 1, Medium: 1.25, Large: 1.6, 'Extra Large': 2.1 },
        expressMultiplier: 1.45,
        estimatedTransitHoursStandard: 5,
        estimatedTransitHoursExpress: 3,
        active: true,
        updatedAt: nowIso,
        updatedBy: 'Adama City Transport Agency',
      },
      {
        id: 'prule-hawassa',
        destinationCity: 'Hawassa',
        stationName: 'Hawassa Regional Bus Terminal',
        baseFeeEtb: 210,
        perKgEtb: 38,
        sizeMultipliers: { Small: 1, Medium: 1.25, Large: 1.6, 'Extra Large': 2.1 },
        expressMultiplier: 1.45,
        estimatedTransitHoursStandard: 6,
        estimatedTransitHoursExpress: 4,
        active: true,
        updatedAt: nowIso,
        updatedBy: 'Adama City Transport Agency',
      },
      {
        id: 'prule-chiro',
        destinationCity: 'Chiro',
        stationName: 'Chiro Central Terminal (West Hararghe)',
        baseFeeEtb: 220,
        perKgEtb: 40,
        sizeMultipliers: { Small: 1, Medium: 1.25, Large: 1.6, 'Extra Large': 2.1 },
        expressMultiplier: 1.45,
        estimatedTransitHoursStandard: 6,
        estimatedTransitHoursExpress: 4,
        active: true,
        updatedAt: nowIso,
        updatedBy: 'Adama City Transport Agency',
      },
      {
        id: 'prule-balerobe',
        destinationCity: 'Bale Robe',
        stationName: 'Bale Robe Terminal',
        baseFeeEtb: 270,
        perKgEtb: 46,
        sizeMultipliers: { Small: 1, Medium: 1.3, Large: 1.65, 'Extra Large': 2.15 },
        expressMultiplier: 1.5,
        estimatedTransitHoursStandard: 8,
        estimatedTransitHoursExpress: 6,
        active: true,
        updatedAt: nowIso,
        updatedBy: 'Adama City Transport Agency',
      },
      {
        id: 'prule-nekemte',
        destinationCity: 'Nekemte',
        stationName: 'Nekemte Bus Station',
        baseFeeEtb: 285,
        perKgEtb: 48,
        sizeMultipliers: { Small: 1, Medium: 1.3, Large: 1.65, 'Extra Large': 2.15 },
        expressMultiplier: 1.5,
        estimatedTransitHoursStandard: 9,
        estimatedTransitHoursExpress: 6,
        active: true,
        updatedAt: nowIso,
        updatedBy: 'Adama City Transport Agency',
      },
      {
        id: 'prule-jimma',
        destinationCity: 'Jimma',
        stationName: 'Jimma Intercity Terminal',
        baseFeeEtb: 295,
        perKgEtb: 50,
        sizeMultipliers: { Small: 1, Medium: 1.3, Large: 1.65, 'Extra Large': 2.2 },
        expressMultiplier: 1.5,
        estimatedTransitHoursStandard: 9,
        estimatedTransitHoursExpress: 6,
        active: true,
        updatedAt: nowIso,
        updatedBy: 'Adama City Transport Agency',
      },
      {
        id: 'prule-diredawa',
        destinationCity: 'Dire Dawa',
        stationName: 'Dire Dawa Regional Terminal',
        baseFeeEtb: 310,
        perKgEtb: 52,
        sizeMultipliers: { Small: 1, Medium: 1.3, Large: 1.65, 'Extra Large': 2.2 },
        expressMultiplier: 1.5,
        estimatedTransitHoursStandard: 10,
        estimatedTransitHoursExpress: 7,
        active: true,
        updatedAt: nowIso,
        updatedBy: 'Adama City Transport Agency',
      },
      {
        id: 'prule-bahirdar',
        destinationCity: 'Bahir Dar',
        stationName: 'Bahir Dar Central Station',
        baseFeeEtb: 390,
        perKgEtb: 65,
        sizeMultipliers: { Small: 1, Medium: 1.35, Large: 1.7, 'Extra Large': 2.25 },
        expressMultiplier: 1.5,
        estimatedTransitHoursStandard: 14,
        estimatedTransitHoursExpress: 10,
        active: true,
        updatedAt: nowIso,
        updatedBy: 'Adama City Transport Agency',
      },
    ],
  };
}

let cachedDb: StationDatabase | null = null;

export function getDb(): StationDatabase {
  if (cachedDb) return cachedDb;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as StationDatabase;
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
      let needsMigrationSave = false;
      if (!parsed.settings.vehicleLevelNames) {
        parsed.settings.vehicleLevelNames = {
          1: { en: 'Level 1', om: 'Sadarkaa 1', am: 'ደረጃ 1' },
          2: { en: 'Level 2', om: 'Sadarkaa 2', am: 'ደረጃ 2' },
          3: { en: 'Level 3', om: 'Sadarkaa 3', am: 'ደረጃ 3' },
        };
        needsMigrationSave = true;
      } else {
        for (const lvl of [1, 2, 3] as const) {
          const cur = parsed.settings.vehicleLevelNames[lvl];
          parsed.settings.vehicleLevelNames[lvl] = {
            en: cur?.en?.trim() || `Level ${lvl}`,
            om: cur?.om?.trim() || `Sadarkaa ${lvl}`,
            am: cur?.am?.trim() || `ደረጃ ${lvl}`,
          };
        }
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
        if (!v.vehicleLevel) {
          v.vehicleLevel = v.vehicleType === 'Minibus' ? 2 : 1;
          needsMigrationSave = true;
        }
      }
      for (const sd of seed.drivers) {
        if (!parsed.drivers.some((d) => d.id === sd.id)) parsed.drivers.push(sd);
      }
      for (const d of parsed.drivers) {
        if (!Array.isArray(d.routeHistory)) {
          d.routeHistory = [];
          needsMigrationSave = true;
        }
        if (!d.assignedRouteId && d.assignedVehicleId) {
          const veh = parsed.vehicles.find((v) => v.id === d.assignedVehicleId);
          if (veh?.assignedRouteId) {
            d.assignedRouteId = veh.assignedRouteId;
            d.assignedRouteName = veh.assignedRouteName || (veh.destination ? `Adama → ${veh.destination}` : undefined);
            needsMigrationSave = true;
          }
        }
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
          if (
            Array.isArray(seed.bestHotels) &&
            seed.bestHotels.length > 0 &&
            (!Array.isArray(existingCity.bestHotels) ||
              (existingCity.bestHotels.length === 0 && existingCity.updatedByName === 'System Seed'))
          ) {
            existingCity.bestHotels = seed.bestHotels.map((h) => ({ ...h }));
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
      cachedDb = parsed;
      if (needsMigrationSave) {
        saveDb(cachedDb);
      }
      return cachedDb;
    } catch {
      // Fall back to fresh seed if corrupted
    }
  }
  cachedDb = createInitialSeedData();
  saveDb(cachedDb);
  return cachedDb;
}

let onDbChangeListener: ((db: StationDatabase) => void) | null = null;

export function setOnDbChangeListener(listener: (db: StationDatabase) => void): void {
  onDbChangeListener = listener;
}

export function saveDb(db: StationDatabase): void {
  cachedDb = db;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
  if (onDbChangeListener) {
    try {
      onDbChangeListener(db);
    } catch {
      // ignore broadcast errors during persistence
    }
  }
}

export function appendAudit(
  db: StationDatabase,
  actor: { id: string; name: string; role: AuditLog['actorRole'] },
  action: string,
  targetType: string,
  targetId: string,
  details: string
): void {
  db.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action,
    targetType,
    targetId,
    details,
    createdAt: new Date().toISOString(),
  });
  if (db.auditLogs.length > 500) {
    db.auditLogs.length = 500;
  }
}

export function runEscalationCheck(db: StationDatabase): boolean {
  const thresholdMs = Math.max(1, db.settings.sosEscalationMinutes) * 60_000;
  const now = Date.now();
  let changed = false;

  for (const alert of db.sosAlerts) {
    if (alert.status === 'SOS Submitted' || alert.status === 'Alert Sent') {
      const elapsed = now - new Date(alert.createdAt).getTime();
      if (elapsed >= thresholdMs && alert.escalationLevel === 0) {
        alert.escalationLevel = 1;
        alert.escalatedAt = new Date().toISOString();
        alert.updatedAt = alert.escalatedAt;
        alert.deliveryLogs.push({
          channel: 'Police Dashboard',
          recipient: 'Senior City Police Duty Commander & Station Emergency Desk (Auto-Escalated)',
          status: 'Escalated',
          timestamp: alert.escalatedAt,
        });
        db.notifications.unshift({
          id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
          targetRole: 'city_police',
          title: `ESCALATED SOS: ${alert.caseNumber}`,
          message: `Unacknowledged SOS from ${alert.driverName} (${alert.vehicleRegNumber}) escalated after ${db.settings.sosEscalationMinutes} min.`,
          category: 'SOS',
          read: false,
          createdAt: alert.escalatedAt,
        });
        appendAudit(
          db,
          { id: 'system', name: 'Escalation Monitor', role: 'system' },
          'SOS_AUTO_ESCALATED',
          'DriverEmergencyAlert',
          alert.caseNumber,
          `Escalated to Level 1 after ${db.settings.sosEscalationMinutes} minutes without police acknowledgment.`
        );
        changed = true;
      }
    }
  }
  if (changed) saveDb(db);
  return changed;
}

export function createDefaultExitFeeRules(nowIso: string): ExitFeeRule[] {
  return [
    {
      id: 'efr-default',
      label: 'Standard Station Exit Fee (Default)',
      scope: 'default',
      feeEtb: 60,
      active: true,
      updatedByName: 'Adama City Transport Agency',
      updatedByRole: 'super_admin',
      updatedAt: nowIso,
    },
    {
      id: 'efr-minibus',
      label: 'Minibus Exit Fee',
      scope: 'vehicle_type',
      vehicleType: 'Minibus',
      feeEtb: 50,
      active: true,
      updatedByName: 'Adama City Transport Agency',
      updatedByRole: 'super_admin',
      updatedAt: nowIso,
    },
    {
      id: 'efr-midibus',
      label: 'Midi-Bus Exit Fee',
      scope: 'vehicle_type',
      vehicleType: 'Midi-Bus',
      feeEtb: 75,
      active: true,
      updatedByName: 'Adama City Transport Agency',
      updatedByRole: 'super_admin',
      updatedAt: nowIso,
    },
    {
      id: 'efr-bus',
      label: 'Standard Intercity Bus Exit Fee',
      scope: 'vehicle_type',
      vehicleType: 'Bus',
      feeEtb: 100,
      active: true,
      updatedByName: 'Adama City Transport Agency',
      updatedByRole: 'super_admin',
      updatedAt: nowIso,
    },
    {
      id: 'efr-addis-route',
      label: 'Adama → Addis Ababa Corridor Exit Fee',
      scope: 'route',
      routeId: 'rt-1',
      routeName: 'Adama → Addis Ababa',
      feeEtb: 65,
      active: true,
      updatedByName: 'Adama City Transport Agency',
      updatedByRole: 'super_admin',
      updatedAt: nowIso,
    },
    {
      id: 'efr-hawassa-route',
      label: 'Adama → Hawassa Express Exit Fee',
      scope: 'route',
      routeId: 'rt-2',
      routeName: 'Adama → Hawassa',
      feeEtb: 120,
      active: true,
      updatedByName: 'Adama City Transport Agency',
      updatedByRole: 'super_admin',
      updatedAt: nowIso,
    },
  ];
}

export function ensureDriverWallet(
  db: StationDatabase,
  driverId: string,
  driverName?: string,
  badgeCode?: string
): DriverWallet {
  let wallet = db.driverWallets.find((w) => w.driverId === driverId);
  if (!wallet) {
    const drv = db.drivers.find((d) => d.id === driverId);
    wallet = {
      driverId,
      driverName: driverName || drv?.fullName || 'Registered Driver',
      badgeCode: badgeCode || drv?.badgeCode,
      balanceEtb: 0,
      currency: 'ETB',
      totalToppedUpEtb: 0,
      totalDeductedEtb: 0,
      totalRefundedEtb: 0,
      updatedAt: new Date().toISOString(),
    };
    db.driverWallets.push(wallet);
  }
  return wallet;
}

