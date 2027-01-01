import {
  Activity,
  Bell,
  Building2,
  Bus,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Copy,
  CreditCard,
  DoorOpen,
  Download,
  FileWarning,
  Link2,
  ListOrdered,
  Luggage,
  MapPin,
  Megaphone,
  Newspaper,
  PackageCheck,
  Printer,
  QrCode,
  Receipt,
  Route as RouteIcon,
  Settings,
  Users,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  Button,
  Card,
  Input,
  Label,
  Modal,
  Select,
  StatusText,
  TabButton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from '@/components/ui';
import type { TranslationBundle } from '@/i18n/translations';
import {
  type AdminOverviewBundle,
  apiRequest,
  formatDateTimeEAT,
  formatTimeEAT,
  type GateQueueSummary,
  type InAppNotification,
  minutesAgo,
  type PassengerReport,
  type PublicScheduleView,
<<<<<<< Updated upstream:adama-smart/frontend/src/features/admin/AdminDashboard.tsx
} from '@/lib/api';
=======
} from '../lib/api';
import {
  DEFAULT_VEHICLE_LEVEL_NAMES,
  formatVehicleTypeAndLevel,
  getVehicleLevelLabel,
  normalizeVehicleCategory,
  resolveVehicleLevelNames,
  VEHICLE_LEVEL_OPTIONS,
} from '../lib/vehicleLevels';
>>>>>>> Stashed changes:adama-smart/frontend/src/components/AdminDashboard.tsx
import type {
  Driver,
  GateStatus,
  LanguageCode,
  LostFoundStatus,
  QueueEntryStatus,
  UserAccount,
  UserRole,
  Vehicle,
  VehicleLevelNameMap,
  VerificationStatus,
} from '@/types';
import { DestinationTariffManager } from './DestinationTariffManager';
import { GateDisplayBoard } from '@/features/gate/GateDisplayBoard';
import { LogisticsWorkspace } from '@/features/parcels/LogisticsWorkspace';
import { AdminExitFeeManager } from '@/features/finance/AdminExitFeeManager';
import { AdminFinancePanel } from '@/features/finance/AdminFinancePanel';
import { QrScannerModal } from '@/features/gate/QrScannerModal';
import { StationGateScanner } from '@/features/gate/StationGateScanner';

export type AdminSection =
  | 'overview'
  | 'payments'
  | 'parcels'
  | 'gate_access'
  | 'vehicles'
  | 'drivers'
  | 'companies'
  | 'routes'
  | 'schedules'
  | 'gates'
  | 'trips'
  | 'tariffs'
  | 'reports'
  | 'lostfound'
  | 'facilities'
  | 'announcements'
  | 'settings'
  | 'audit';

interface AdminDashboardProps {
  user: UserAccount;
  token: string;
  t: TranslationBundle;
  language?: LanguageCode;
  onRefreshPublic: () => void;
  embeddedSection?: AdminSection;
  onOpenNews?: (postIdOrSlug?: string) => void;
  onOpenParcelTracker?: (trackingNumber: string) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ user, token, t, language = 'en', onRefreshPublic, embeddedSection, onOpenNews, onOpenParcelTracker }) => {
  const isCompanyOnly = user.role === 'company_admin';
  const isSuperAdmin = user.role === 'super_admin';
  const canManageRecords = user.role === 'station_admin' || user.role === 'super_admin';

  const [localSection, setSection] = useState<AdminSection>(embeddedSection || 'overview');
  const section = embeddedSection || localSection;
  const [data, setData] = useState<AdminOverviewBundle | null>(null);
  const [reports, setReports] = useState<PassengerReport[]>([]);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Forms state
  const [vehForm, setVehForm] = useState({ registrationNumber: '', vehicleType: 'Minibus', vehicleLevel: 2 as 1 | 2 | 3, companyId: user.companyId || 'cmp-1', capacity: 14, model: '', year: 2025, insurancePolicy: '', startingStation: 'Adama Main Station', assignedRouteId: 'rt-11', driverId: '' });
  const [drvForm, setDrvForm] = useState({ fullName: '', phone: '+251 9', licenseNumber: '', licenseExpiry: '2028-06-01', companyId: user.companyId || 'cmp-1', assignedVehicleId: '' });
  const [cmpForm, setCmpForm] = useState({ name: '', code: '', licenseNumber: '', contactPhone: '+251 22 ', contactEmail: '' });
  const [schForm, setSchForm] = useState({ routeId: 'rt-1', vehicleId: 'veh-1', driverId: 'drv-1', gateId: 'gt-3', departureTime: new Date(Date.now() + 90 * 60_000).toISOString().slice(0, 16), officialFareEtb: 0 });
  const [annForm, setAnnForm] = useState({ title: '', message: '', priority: 'Normal' });
  const [facForm, setFacForm] = useState({ name: '', category: 'Ticket Counter', zone: 'Central Hall', mapX: 50, mapY: 50, openHours: '05:00 – 22:00', description: '' });
  const [foundForm, setFoundForm] = useState({ category: 'Backpack / Bag', description: '', identifyingDetails: '', locationSeen: '', contactDetails: 'Station Lost & Found Desk' });
  const [userForm, setUserForm] = useState({ email: '', username: '', fullName: '', phone: '+251 9', role: 'station_employee' as UserRole, password: '', stationCity: '' });
  const [queueGateFilter, setQueueGateFilter] = useState('All');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [qrDriver, setQrDriver] = useState<Driver | null>(null);
  const [qrDriverDataUrl, setQrDriverDataUrl] = useState('');
  const [copiedDriverQr, setCopiedDriverQr] = useState(false);
  const [agencyForm, setAgencyForm] = useState({
    managingAgencyName: 'Adama City Transport Agency',
    managingAgencyNameOm: 'Ejensii Geejjiba Magaalaa Adaamaa',
    managingAgencyNameAm: 'የአዳማ ከተማ ትራንስፖርት ኤጀንሲ',
  });
  const [levelNamesForm, setLevelNamesForm] = useState<VehicleLevelNameMap>({
    '1': { ...DEFAULT_VEHICLE_LEVEL_NAMES['1'] },
    '2': { ...DEFAULT_VEHICLE_LEVEL_NAMES['2'] },
    '3': { ...DEFAULT_VEHICLE_LEVEL_NAMES['3'] },
  });
  const [vehicleTypeFilter, setVehicleTypeFilter] = useState<'all' | 'Minibus' | 'Bus'>('all');
  const [vehicleLevelFilter, setVehicleLevelFilter] = useState<'all' | '1' | '2' | '3'>('all');
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [editVehForm, setEditVehForm] = useState({
    vehicleType: 'Minibus' as 'Minibus' | 'Bus',
    vehicleLevel: 2 as 1 | 2 | 3,
    model: '',
    capacity: 14,
    insurancePolicy: '',
    assignedRouteId: '',
    driverId: '',
    routeChangeReason: '',
    routeChangeEffectiveDate: new Date().toISOString().slice(0, 10),
  });
  const [routeChangeDriver, setRouteChangeDriver] = useState<Driver | null>(null);
  const [routeChangeForm, setRouteChangeForm] = useState({
    newRouteId: '',
    reason: '',
    effectiveDate: new Date().toISOString().slice(0, 10),
  });
  const [routeHistoryDriver, setRouteHistoryDriver] = useState<Driver | null>(null);
  const [tourismUrlInput, setTourismUrlInput] = useState('');
  const [tourismUrlError, setTourismUrlError] = useState<string | null>(null);
  const [footerForm, setFooterForm] = useState({
    stationAddress: '',
    emergencyDeskPhone: '',
    contactEmail: '',
    openingHours: '',
    stationMapUrl: '',
    telegramUrl: '',
    facebookUrl: '',
    tiktokUrl: '',
    youtubeUrl: '',
  });
  const [footerFormError, setFooterFormError] = useState<string | null>(null);

  useEffect(() => {
    setTourismUrlInput(data?.settings.oromiaTourismUrl || '');
  }, [data?.settings.oromiaTourismUrl]);

  useEffect(() => {
    if (!data?.settings) return;
    setFooterForm({
      stationAddress: data.settings.stationAddress || '',
      emergencyDeskPhone: data.settings.emergencyDeskPhone || '',
      contactEmail: data.settings.contactEmail || '',
      openingHours: data.settings.openingHours || '',
      stationMapUrl: data.settings.stationMapUrl || '',
      telegramUrl: data.settings.telegramUrl || '',
      facebookUrl: data.settings.facebookUrl || '',
      tiktokUrl: data.settings.tiktokUrl || '',
      youtubeUrl: data.settings.youtubeUrl || '',
    });
  }, [
    data?.settings.stationAddress,
    data?.settings.emergencyDeskPhone,
    data?.settings.contactEmail,
    data?.settings.openingHours,
    data?.settings.stationMapUrl,
    data?.settings.telegramUrl,
    data?.settings.facebookUrl,
    data?.settings.tiktokUrl,
    data?.settings.youtubeUrl,
  ]);

  useEffect(() => {
    if (!data?.settings) return;
    setAgencyForm({
      managingAgencyName: data.settings.managingAgencyName || 'Adama City Transport Agency',
      managingAgencyNameOm: data.settings.managingAgencyNameOm || 'Ejensii Geejjiba Magaalaa Adaamaa',
      managingAgencyNameAm: data.settings.managingAgencyNameAm || 'የአዳማ ከተማ ትራንስፖርት ኤጀንሲ',
    });
  }, [
    data?.settings.managingAgencyName,
    data?.settings.managingAgencyNameOm,
    data?.settings.managingAgencyNameAm,
  ]);

  function handleSaveAgencySettings(e: React.FormEvent) {
    e.preventDefault();
    const en = agencyForm.managingAgencyName.trim();
    if (!en) {
      setError('Managing agency name (English) is required.');
      return;
    }
    void mutate(
      '/api/admin/settings',
      'PATCH',
      {
        managingAgencyName: en,
        managingAgencyNameOm: agencyForm.managingAgencyNameOm.trim(),
        managingAgencyNameAm: agencyForm.managingAgencyNameAm.trim(),
      },
      'Managing agency name updated across the station portal.'
    );
  }

  useEffect(() => {
    if (!data?.settings) return;
    setLevelNamesForm(resolveVehicleLevelNames(data.settings));
  }, [data?.settings.vehicleLevelNames]);

  function handleSaveVehicleLevelNames(e: React.FormEvent) {
    e.preventDefault();
    void mutate(
      '/api/admin/settings',
      'PATCH',
      { vehicleLevelNames: levelNamesForm },
      'Vehicle level names updated in English, Afaan Oromo, and Amharic.'
    );
  }

  function handleSaveFooterSettings(e: React.FormEvent) {
    e.preventDefault();
    const trimmedEmail = footerForm.contactEmail.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFooterFormError('Enter a valid email address or leave Contact Email blank.');
      return;
    }
    const urlChecks: Array<[string, string]> = [
      ['Station Map', footerForm.stationMapUrl],
      ['Telegram', footerForm.telegramUrl],
      ['Facebook', footerForm.facebookUrl],
      ['TikTok', footerForm.tiktokUrl],
      ['YouTube', footerForm.youtubeUrl],
    ];
    for (const [label, raw] of urlChecks) {
      const val = raw.trim();
      if (!val) continue;
      try {
        const parsed = new URL(val);
        if (parsed.protocol !== 'https:' || !parsed.hostname) {
          setFooterFormError(`${label} link must start with https://.`);
          return;
        }
      } catch {
        setFooterFormError(`Enter a valid https:// address for ${label}.`);
        return;
      }
    }
    setFooterFormError(null);
    void mutate(
      '/api/admin/settings',
      'PATCH',
      {
        stationAddress: footerForm.stationAddress.trim(),
        emergencyDeskPhone: footerForm.emergencyDeskPhone.trim(),
        contactEmail: trimmedEmail,
        openingHours: footerForm.openingHours.trim(),
        stationMapUrl: footerForm.stationMapUrl.trim(),
        telegramUrl: footerForm.telegramUrl.trim(),
        facebookUrl: footerForm.facebookUrl.trim(),
        tiktokUrl: footerForm.tiktokUrl.trim(),
        youtubeUrl: footerForm.youtubeUrl.trim(),
      },
      'Footer contact and social settings saved.'
    );
  }

  function handleSaveTourismUrl(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = tourismUrlInput.trim();
    if (!trimmed) {
      setTourismUrlError(null);
      void mutate(
        '/api/admin/settings',
        'PATCH',
        { oromiaTourismUrl: '' },
        'Visit Oromia link cleared. The button is now hidden.'
      );
      return;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' || !parsed.hostname) {
        setTourismUrlError('Only https:// website addresses are accepted.');
        return;
      }
      setTourismUrlError(null);
      void mutate(
        '/api/admin/settings',
        'PATCH',
        { oromiaTourismUrl: parsed.toString() },
        'Oromia tourism website address saved.'
      );
    } catch {
      setTourismUrlError('Enter a valid https:// website address.');
    }
  }

  useEffect(() => {
    const payload = qrDriver?.badgeQrPayload || qrDriver?.badgeCode;
    if (!payload) {
      setQrDriverDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(payload, {
      width: 260,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: { dark: '#064E3B', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDriverDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDriverDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [qrDriver]);

  function handleDownloadDriverQrPng() {
    if (!qrDriver || !qrDriverDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDriverDataUrl;
    link.download = `${qrDriver.badgeCode || qrDriver.licenseNumber || 'driver'}-qr-badge.png`;
    link.click();
  }

  async function handleCopyDriverQrPayload() {
    const payload = qrDriver?.badgeQrPayload || qrDriver?.badgeCode;
    if (!payload) return;
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedDriverQr(true);
      setTimeout(() => setCopiedDriverQr(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  }

  const loadOverview = useCallback(async () => {
    try {
      const [ov, rep, ntfRes] = await Promise.all([
        apiRequest<AdminOverviewBundle>('/api/admin/overview', { token }),
        apiRequest<{ reports: PassengerReport[] }>('/api/reports', { token }),
        embeddedSection
          ? Promise.resolve({ notifications: [] as InAppNotification[] })
          : apiRequest<{ notifications: InAppNotification[] }>('/api/notifications', { token }).catch(() => ({
              notifications: [] as InAppNotification[],
            })),
      ]);
      setData(ov);
      setReports(rep.reports);
      setNotifications(ntfRes.notifications);
      setSchForm((prev) => {
        if (prev.officialFareEtb > 0) return prev;
        const matchedVeh = ov.vehicles.find((v) => v.id === prev.vehicleId);
        const matchedTariff =
          (matchedVeh &&
            (ov.tariffs.find(
              (t) =>
                t.routeId === prev.routeId &&
                t.vehicleType === matchedVeh.vehicleType &&
                (matchedVeh.vehicleType !== 'Minibus' || t.vehicleLevel === matchedVeh.vehicleLevel)
            ) ||
              ov.tariffs.find((t) => t.routeId === prev.routeId && t.vehicleType === matchedVeh.vehicleType))) ||
          ov.tariffs.find((t) => t.routeId === prev.routeId);
        return matchedTariff ? { ...prev, officialFareEtb: matchedTariff.officialFareEtb } : prev;
      });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard data.');
    }
  }, [token, embeddedSection]);

  async function handleMarkNotificationsRead() {
    try {
      await apiRequest('/api/notifications/mark-read', { method: 'POST', token });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  async function mutate(path: string, method: string, body: unknown, successMsg: string) {
    setError(null);
    setFeedback(null);
    try {
      await apiRequest(path, { method, token, body });
      setFeedback(successMsg);
      await loadOverview();
      onRefreshPublic();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed.');
    }
  }

  function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 450_000) {
      setError('Upload a PNG, JPG, or WebP logo under 450 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        mutate('/api/admin/settings', 'PATCH', { stationLogoDataUrl: reader.result }, 'Official station logo updated.');
      }
    };
    reader.readAsDataURL(file);
  }

  const navItems: { id: AdminSection; label: string; icon: React.ReactNode; hidden?: boolean }[] = [
    { id: 'overview', label: 'Dashboard', icon: <Activity className="w-4 h-4" /> },
    { id: 'payments', label: 'Payments & Refunds', icon: <CreditCard className="w-4 h-4" />, hidden: isCompanyOnly },
    { id: 'parcels', label: 'Parcels & Logistics', icon: <PackageCheck className="w-4 h-4" /> },
    { id: 'gate_access', label: 'Gate Entry & Exit', icon: <QrCode className="w-4 h-4" />, hidden: isCompanyOnly },
    { id: 'vehicles', label: 'Vehicles', icon: <Bus className="w-4 h-4" /> },
    { id: 'drivers', label: 'Drivers', icon: <Users className="w-4 h-4" /> },
    { id: 'companies', label: 'Companies', icon: <Building2 className="w-4 h-4" />, hidden: isCompanyOnly },
    { id: 'routes', label: 'Destinations & Routes', icon: <RouteIcon className="w-4 h-4" /> },
    { id: 'schedules', label: 'Schedules', icon: <CalendarClock className="w-4 h-4" /> },
    { id: 'gates', label: 'Gates', icon: <DoorOpen className="w-4 h-4" />, hidden: isCompanyOnly },
    { id: 'trips', label: 'Trips & GPS', icon: <MapPin className="w-4 h-4" /> },
    { id: 'tariffs', label: 'Official Tariffs', icon: <Receipt className="w-4 h-4" />, hidden: isCompanyOnly },
    { id: 'reports', label: 'Passenger Reports', icon: <FileWarning className="w-4 h-4" /> },
    { id: 'lostfound', label: 'Lost & Found', icon: <Luggage className="w-4 h-4" />, hidden: isCompanyOnly },
    { id: 'facilities', label: 'Facilities', icon: <MapPin className="w-4 h-4" />, hidden: isCompanyOnly },
    { id: 'announcements', label: 'Announcements', icon: <Megaphone className="w-4 h-4" />, hidden: isCompanyOnly },
    { id: 'settings', label: 'Users & Settings', icon: <Settings className="w-4 h-4" />, hidden: isCompanyOnly },
    { id: 'audit', label: 'Audit Logs', icon: <ClipboardList className="w-4 h-4" />, hidden: isCompanyOnly },
  ];

  const chartData = useMemo(() => {
    if (!data) return [];
    return data.routes.slice(0, 6).map((rt) => {
      const matching = data.schedules.filter((s) => s.routeId === rt.id);
      const booked = matching.reduce((acc, s) => acc + s.reservedSeats.length, 0);
      return {
        name: rt.destination,
        Departures: matching.length,
        Passengers: booked,
      };
    });
  }, [data]);

  const lostFoundSuggestions = useMemo(() => {
    if (!data) return [];
    const lostItems = data.lostFound.filter((l) => l.reportKind === 'Lost' && !l.matchedItemId && l.status !== 'Returned' && l.status !== 'Closed');
    const foundItems = data.lostFound.filter((f) => f.reportKind === 'Found' && !f.matchedItemId && f.status !== 'Returned' && f.status !== 'Closed');
    const suggestions: { lost: typeof lostItems[0]; found: typeof foundItems[0]; score: number; reason: string }[] = [];

    for (const lost of lostItems) {
      const lostTokens = new Set(
        `${lost.description} ${lost.identifyingDetails} ${lost.locationSeen}`
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((w) => w.length >= 3)
      );
      for (const found of foundItems) {
        let score = lost.category === found.category ? 3 : 0;
        const foundWords = `${found.description} ${found.identifyingDetails} ${found.locationSeen}`
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((w) => w.length >= 3);
        const shared = foundWords.filter((w) => lostTokens.has(w));
        score += shared.length * 2;
        if (score >= 3) {
          suggestions.push({
            lost,
            found,
            score,
            reason: shared.length > 0 ? `Matching terms: ${Array.from(new Set(shared)).slice(0, 4).join(', ')}` : `Same category: ${lost.category}`,
          });
        }
      }
    }
    return suggestions.sort((a, b) => b.score - a.score).slice(0, 5);
  }, [data]);

  function handleExportAnalyticsCsv() {
    if (!data) return;
    const rows = [
      ['Metric', 'Value'],
      ['Total Departures', String(data.schedules.length)],
      ['Reserved Seats', String(data.schedules.reduce((a, s) => a + s.reservedSeats.length, 0))],
      ['Verified QR Boardings', String(data.tickets.filter((tk) => tk.status === 'Used').length)],
      ['Delayed Departures', String(data.schedules.filter((s) => s.status === 'Delayed').length)],
      ['Complaints & Safety Reports', String(reports.length)],
      [],
      ['Corridor', 'Departures', 'Passengers'],
      ...chartData.map((c) => [c.name, String(c.Departures), String(c.Passengers)]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `adama-smart-station-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (!data) {
    return <div className="p-8 text-center text-sm text-slate-500">{t.loadingLabel}</div>;
  }

  const gateQueueSummaries: GateQueueSummary[] = data.gates.map((g) => {
    const entries = data.queues.filter((q) => q.gateId === g.id);
    return {
      gateId: g.id,
      gateNumber: g.gateNumber,
      waitingCount: entries.filter((q) => q.status === 'Waiting').length,
      calledNumbers: entries.filter((q) => q.status === 'Called').map((q) => q.queueNumber),
      boardedCount: entries.filter((q) => q.status === 'Boarded').length,
    };
  });

  const publicSchedules: PublicScheduleView[] = data.schedules.map((s) => {
    const boardedTickets = data.tickets.filter((tk) => tk.scheduleId === s.id && tk.status === 'Used');
    const boardedCount = boardedTickets.length;
    const reservedCount = s.reservedSeats.length;
    const manual = s.occupancy;
    const manualTime = manual ? Date.parse(manual.updatedAt) : 0;
    const lastBoardTime = boardedTickets.reduce((max, tk) => Math.max(max, Date.parse(tk.boardedAt ?? tk.createdAt)), 0);
    const hasFreshManual = Boolean(manual && manualTime >= lastBoardTime);
    const passengersInside = hasFreshManual && manual ? manual.passengersInside : boardedCount > 0 ? boardedCount : null;
    const occupancySource: 'live_verified' | 'manual_update' | 'reservations_only' =
      hasFreshManual && manual ? 'manual_update' : boardedCount > 0 ? 'live_verified' : 'reservations_only';
    const occupancySourceLabel =
      occupancySource === 'manual_update'
        ? 'Manually Updated'
        : occupancySource === 'live_verified'
          ? 'Live · QR & Gate Verified'
          : 'Reservations Only (No live onboard count)';
    const effectiveOccupied = passengersInside !== null ? Math.max(passengersInside, reservedCount) : reservedCount;
    const seatsRemaining = Math.max(0, s.totalSeats - effectiveOccupied);
    const vehicle = data.vehicles.find((v) => v.id === s.vehicleId);
    const isOperating = s.published && s.status !== 'Cancelled' && s.status !== 'Arrived' && (!vehicle || vehicle.verificationStatus === 'Verified');
    const lastUpdatedAt = manual?.updatedAt ?? s.lastStatusUpdatedAt ?? s.departureTime;
    return {
      ...s,
      route: data.routes.find((r) => r.id === s.routeId),
      company: data.companies.find((c) => c.id === s.companyId),
      vehicle,
      gate: data.gates.find((g) => g.id === s.gateId),
      capacityInfo: {
        reservedCount,
        boardedCount,
        passengersInside,
        seatsRemaining,
        capacityState: seatsRemaining === 0 ? 'Full' : seatsRemaining <= Math.max(5, Math.ceil(s.totalSeats * 0.15)) ? 'Nearly Full' : 'Available',
        isOperating,
        occupancySource,
        occupancySourceLabel,
        lastUpdatedAt,
        updatedBy: manual?.updatedBy,
        vehiclePresenceStatus: vehicle?.stationPresenceStatus,
        lastGateEventAt: vehicle?.lastExitAt || vehicle?.lastEntryAt,
      },
    };
  });

  const totalReservedPassengers = data.schedules.reduce((acc, s) => acc + s.reservedSeats.length, 0);
  const totalVerifiedBoarded = data.tickets.filter((tk) => tk.status === 'Used').length;
  const delayedSchedules = publicSchedules.filter((s) => s.status === 'Delayed');
  const popularCorridors = [...chartData].sort((a, b) => b.Passengers - a.Passengers);

  return (
    <div className={embeddedSection ? 'space-y-5' : 'grid lg:grid-cols-12 gap-6 items-start'}>
      {/* Sidebar Navigation */}
      {!embeddedSection && (
        <Card as="aside" className="lg:col-span-3 p-3 space-y-1 lg:sticky lg:top-20">
          <div className="px-3 py-2 border-b border-slate-100 mb-2">
            <span className="text-[11px] font-semibold text-[#065F46] uppercase tracking-wider">
              {user.role.replace('_', ' ')}
            </span>
            <p className="text-sm font-bold text-slate-900 truncate">{user.fullName}</p>
          </div>
          <div className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0">
            {navItems
              .filter((n) => !n.hidden)
              .map((item) => (
                <TabButton
                  active={section === item.id}
                  key={item.id}
                  className="justify-start"
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    setError(null);
                    setFeedback(null);
                  }}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </TabButton>
              ))}
          </div>
        </Card>
      )}

      {/* Main Workspace */}
      <div className={embeddedSection ? 'space-y-5 min-w-0' : 'lg:col-span-9 space-y-5 min-w-0'}>
        {!embeddedSection && notifications.length > 0 && (
          <Card className="p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                <Bell className="w-4 h-4 text-[#065F46]" />
                <span>Station Advisories &amp; Official Fare Updates</span>
                {notifications.some((n) => !n.read) && (
                  <span className="font-mono text-[11px] font-semibold text-[#065F46] tabular-nums">
                    ({notifications.filter((n) => !n.read).length} unread)
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                {notifications.some((n) => !n.read) && (
                  <Button
                    variant="link"
                    type="button"
                    onClick={handleMarkNotificationsRead}
                    className="text-slate-600 hover:text-slate-900"
                  >
                    Mark all read
                  </Button>
                )}
                {onOpenNews && (
                  <Button
                    variant="link"
                    type="button"
                    onClick={() => onOpenNews()}
                  >
                    <Newspaper className="w-3.5 h-3.5" />
                    <span>{t.navNews}</span>
                  </Button>
                )}
              </div>
            </div>
            <div className="divide-y divide-slate-100">
              {notifications.slice(0, 3).map((n) => (
                <div key={n.id} className="py-2 flex items-start justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">{n.title}</span>
                      {!n.read && <span className="text-[11px] font-semibold text-[#065F46]">New</span>}
                    </div>
                    <p className="text-xs text-slate-600">{n.message}</p>
                    {(n.newsSlug || n.newsPostId) && onOpenNews && (
                      <Button
                        variant="link"
                        type="button"
                        onClick={() => onOpenNews(n.newsSlug || n.newsPostId)}
                      >
                        {t.newsReadMoreBtn} →
                      </Button>
                    )}
                    {n.trackingNumber && onOpenParcelTracker && (
                      <Button
                        variant="link"
                        type="button"
                        onClick={() => onOpenParcelTracker(n.trackingNumber!)}
                      >
                        Track {n.trackingNumber} →
                      </Button>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                    {formatTimeEAT(n.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </Card>
        )}

        {feedback && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-[#065F46] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}
        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-800">
            {error}
          </div>
        )}

        {/* OVERVIEW — SMART ANALYTICS & REPORTS */}
        {section === 'overview' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Smart Analytics &amp; Operational Reports</h2>
                <p className="text-xs text-slate-500">Live station departures, verified QR passenger counts, corridor demand, delays &amp; passenger reports</p>
              </div>
              <Button
                variant="dark"
                type="button"
                onClick={handleExportAnalyticsCsv}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV Report</span>
              </Button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 tabular-nums">
              {[
                { label: 'Daily Departures', val: data.schedules.length },
                { label: 'Reserved Passengers', val: totalReservedPassengers },
                { label: 'Verified QR Boarded', val: isCompanyOnly ? '—' : totalVerifiedBoarded },
                { label: 'Delayed Buses', val: delayedSchedules.length },
                { label: 'Complaints Open', val: reports.filter((r) => r.status !== 'Resolved').length },
                { label: 'Active Queue Waiting', val: data.queues.filter((q) => q.status === 'Waiting' || q.status === 'Called').length },
                { label: 'Verified Drivers', val: data.drivers.filter((d) => d.verificationStatus === 'Verified').length },
                { label: 'Vehicles Registered', val: data.vehicles.length },
                { label: 'Lost & Found', val: data.lostFound.length },
              ].map((kpi) => (
                <Card key={kpi.label} className="p-4">
                  <span className="text-xs text-slate-500 block">{kpi.label}</span>
                  <span className="text-2xl font-bold font-mono text-slate-900 mt-1 block">{kpi.val}</span>
                </Card>
              ))}
            </div>

            <Card className="p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Corridor Demand &amp; Scheduled Departures</h3>
                <p className="text-xs text-slate-500">Reserved passengers and published departures by destination corridor</p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip />
                    <Bar dataKey="Passengers" fill="#065F46" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Departures" fill="#C2840A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <div className="grid md:grid-cols-3 gap-4">
              <Card className="p-4 space-y-2.5 text-xs">
                <h4 className="font-bold text-slate-900">Popular Destinations</h4>
                <div className="divide-y divide-slate-100 tabular-nums">
                  {popularCorridors.slice(0, 5).map((c, idx) => (
                    <div key={c.name} className="py-2 flex items-center justify-between">
                      <span className="font-medium text-slate-800">{idx + 1}. {c.name}</span>
                      <span className="font-mono font-bold text-[#065F46]">{c.Passengers} pax</span>
                    </div>
                  ))}
                </div>
              </Card>

              <Card className="p-4 space-y-2.5 text-xs">
                <h4 className="font-bold text-slate-900">Delayed Buses ({delayedSchedules.length})</h4>
                {delayedSchedules.length === 0 ? (
                  <p className="text-slate-500">No buses currently marked delayed.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {delayedSchedules.map((d) => (
                      <div key={d.id} className="py-2">
                        <p className="font-semibold text-slate-900">{d.route?.name}</p>
                        <p className="text-slate-500 font-mono">{d.vehicle?.registrationNumber} · Gate {d.gate?.gateNumber}</p>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card className="p-4 space-y-2.5 text-xs tabular-nums">
                <h4 className="font-bold text-slate-900">Complaints &amp; Reports Summary</h4>
                <div className="space-y-1.5 text-slate-700">
                  <div className="flex justify-between"><span>Tariff Overcharging</span><span className="font-mono font-bold">{reports.filter((r) => r.type === 'tariff_violation').length}</span></div>
                  <div className="flex justify-between"><span>Stolen Vehicle Reports</span><span className="font-mono font-bold">{reports.filter((r) => r.type === 'stolen_vehicle').length}</span></div>
                  <div className="flex justify-between"><span>Station Incidents</span><span className="font-mono font-bold">{reports.filter((r) => r.type === 'station_incident').length}</span></div>
                </div>
              </Card>
            </div>
          </div>
        )}

        {/* GATE ACCESS SCANNER & PRESENCE LOGS */}
        {section === 'gate_access' && !isCompanyOnly && (
          <StationGateScanner
            token={token}
            canScan={canManageRecords}
            canManageRecords={canManageRecords}
            settings={data.settings}
            language={language}
            drivers={data.drivers}
            vehicles={data.vehicles}
            companies={data.companies}
            initialLogs={data.vehicleGateLogs}
            agencyName={data.settings.managingAgencyName || 'Adama City Transport Agency'}
            onRefresh={() => {
              loadOverview();
              onRefreshPublic();
            }}
          />
        )}

        {/* VEHICLES */}
        {section === 'vehicles' && (
          <div className="space-y-5">
<<<<<<< Updated upstream:adama-smart/frontend/src/features/admin/AdminDashboard.tsx
            <Card
              as="form"
              onSubmit={(e) => {
                e.preventDefault();
                const matchedRoute = data.routes.find((r) => r.id === vehForm.assignedRouteId);
                mutate(
                  '/api/admin/vehicles',
                  'POST',
                  {
                    ...vehForm,
                    destination: matchedRoute?.destination || 'Mojo',
                  },
                  'Vehicle registered and QR code generated.'
                );
                setVehForm({ ...vehForm, registrationNumber: '', model: '', insurancePolicy: '', driverId: '' });
              }}
              className="p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900">Register Vehicle &amp; Assign Route</h3>
                {!isCompanyOnly && (
                  <Button
                    variant="link"
=======
            {canManageRecords && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const matchedRoute = data.routes.find((r) => r.id === vehForm.assignedRouteId);
                  mutate(
                    '/api/admin/vehicles',
                    'POST',
                    {
                      ...vehForm,
                      vehicleType: normalizeVehicleCategory(vehForm.vehicleType),
                      vehicleLevel: vehForm.vehicleLevel,
                      destination: matchedRoute?.destination || 'Mojo',
                    },
                    'Vehicle registered and QR code generated.'
                  );
                  setVehForm({ ...vehForm, registrationNumber: '', model: '', insurancePolicy: '', driverId: '' });
                }}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-900">Register Vehicle &amp; Assign Route</h3>
                  <button
>>>>>>> Stashed changes:adama-smart/frontend/src/components/AdminDashboard.tsx
                    type="button"
                    onClick={() => setSection('gate_access')}
                  >
                    Open Gate Scanner &amp; QR Passes →
<<<<<<< Updated upstream:adama-smart/frontend/src/features/admin/AdminDashboard.tsx
                  </Button>
                )}
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <Input required placeholder="Plate (OR-3-...)" value={vehForm.registrationNumber} onChange={(e) => setVehForm({ ...vehForm, registrationNumber: e.target.value })} className="font-mono" />
                <Input required placeholder="Model (Toyota HiAce Quantum)" value={vehForm.model} onChange={(e) => setVehForm({ ...vehForm, model: e.target.value })} />
                <Select
                  value={vehForm.vehicleType}
                  onChange={(e) => {
                    const vt = e.target.value;
                    setVehForm({ ...vehForm, vehicleType: vt, capacity: vt === 'Minibus' ? 14 : vt === 'Mid-Bus' ? 28 : 45 });
                  }}
                >
                  <option>Minibus</option>
                  <option>Mid-Bus</option>
                  <option>Coach Bus</option>
                  <option>Express Coach</option>
                </Select>
                {vehForm.vehicleType === 'Minibus' && (
                  <Select
=======
                  </button>
                </div>
                <div className="grid sm:grid-cols-3 gap-3">
                  <input required placeholder="Plate (OR-3-...)" value={vehForm.registrationNumber} onChange={(e) => setVehForm({ ...vehForm, registrationNumber: e.target.value })} className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg" />
                  <input required placeholder="Model (Toyota HiAce Quantum)" value={vehForm.model} onChange={(e) => setVehForm({ ...vehForm, model: e.target.value })} className="px-3 py-2 text-xs border border-slate-300 rounded-lg" />
                  <select
                    required
                    value={normalizeVehicleCategory(vehForm.vehicleType)}
                    onChange={(e) => {
                      const vt = e.target.value as 'Minibus' | 'Bus';
                      setVehForm({ ...vehForm, vehicleType: vt, capacity: vt === 'Minibus' ? 14 : 45 });
                    }}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Minibus">Minibus</option>
                    <option value="Bus">Bus</option>
                  </select>
                  <select
                    required
>>>>>>> Stashed changes:adama-smart/frontend/src/components/AdminDashboard.tsx
                    value={vehForm.vehicleLevel}
                    onChange={(e) => setVehForm({ ...vehForm, vehicleLevel: Number(e.target.value) as 1 | 2 | 3 })}
                  >
<<<<<<< Updated upstream:adama-smart/frontend/src/features/admin/AdminDashboard.tsx
                    <option value={1}>Minibus Level 1</option>
                    <option value={2}>Minibus Level 2</option>
                    <option value={3}>Minibus Level 3</option>
                  </Select>
                )}
                {!isCompanyOnly && (
                  <Select value={vehForm.companyId} onChange={(e) => setVehForm({ ...vehForm, companyId: e.target.value })}>
                    {data.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                )}
                <Input type="number" min={4} max={70} required value={vehForm.capacity} onChange={(e) => setVehForm({ ...vehForm, capacity: Number(e.target.value) })} placeholder="Capacity" />
                <Input placeholder="Starting Station" value={vehForm.startingStation} onChange={(e) => setVehForm({ ...vehForm, startingStation: e.target.value })} />
                <Select value={vehForm.assignedRouteId} onChange={(e) => setVehForm({ ...vehForm, assignedRouteId: e.target.value })}>
                  {data.routes.map((rt) => <option key={rt.id} value={rt.id}>{rt.name} ({rt.destination})</option>)}
                </Select>
                <Select value={vehForm.driverId} onChange={(e) => setVehForm({ ...vehForm, driverId: e.target.value })}>
                  <option value="">Assign Driver (Optional)</option>
                  {data.drivers.map((d) => <option key={d.id} value={d.id}>{d.fullName} ({d.licenseNumber})</option>)}
                </Select>
                <Input placeholder="Insurance Policy #" value={vehForm.insurancePolicy} onChange={(e) => setVehForm({ ...vehForm, insurancePolicy: e.target.value })} />
              </div>
              <Button type="submit">
                Register Vehicle &amp; Generate QR
              </Button>
            </Card>

            <Card className="overflow-x-auto">
              <Table>
                <TableHead>
                  <TableRow>
                    <TableHeader>Vehicle ID &amp; Plate</TableHeader>
                    <TableHeader>Model &amp; Type</TableHeader>
                    <TableHeader>Assigned Route</TableHeader>
                    <TableHeader>Seats</TableHeader>
                    <TableHeader>Gate Presence</TableHeader>
                    <TableHeader>Verification</TableHeader>
                    {!isCompanyOnly && <TableHeader className="text-right">Verify</TableHeader>}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.vehicles.map((v) => (
                    <TableRow key={v.id}>
                      <TableCell>
                        <span className="font-mono font-bold text-slate-900 block">{v.registrationNumber}</span>
                        {v.vehicleCode && <span className="font-mono text-[11px] text-[#065F46]">{v.vehicleCode}</span>}
                      </TableCell>
                      <TableCell>
                        {v.model} · {v.vehicleType}
                        {v.vehicleType === 'Minibus' && v.vehicleLevel ? ` · Level ${v.vehicleLevel}` : ''}
                      </TableCell>
                      <TableCell className="font-medium text-slate-800">{v.assignedRouteName || (v.destination ? `Adama → ${v.destination}` : '—')}</TableCell>
                      <TableCell className="font-mono tabular-nums">{v.capacity}</TableCell>
                      <TableCell><StatusText status={v.stationPresenceStatus || 'Waiting to Enter'} /></TableCell>
                      <TableCell><StatusText status={v.verificationStatus} /></TableCell>
                      {!isCompanyOnly && (
                        <TableCell className="text-right space-x-2">
                          {(['Verified', 'Suspended'] as VerificationStatus[]).map((st) => (
                            <Button
                              variant="link"
                              key={st}
                              type="button"
                              onClick={() => mutate(`/api/admin/vehicles/${v.id}/verify`, 'PATCH', { verificationStatus: st }, `Vehicle ${v.registrationNumber} set to ${st}.`)}
                            >
                              {st}
                            </Button>
                          ))}
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
=======
                    {VEHICLE_LEVEL_OPTIONS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {getVehicleLevelLabel(lvl, data.settings, language)}
                      </option>
                    ))}
                  </select>
                  <select value={vehForm.companyId} onChange={(e) => setVehForm({ ...vehForm, companyId: e.target.value })} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white">
                    {data.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <input type="number" min={4} max={70} required value={vehForm.capacity} onChange={(e) => setVehForm({ ...vehForm, capacity: Number(e.target.value) })} className="px-3 py-2 text-xs border border-slate-300 rounded-lg" placeholder="Capacity" />
                  <input placeholder="Starting Station" value={vehForm.startingStation} onChange={(e) => setVehForm({ ...vehForm, startingStation: e.target.value })} className="px-3 py-2 text-xs border border-slate-300 rounded-lg" />
                  <select value={vehForm.assignedRouteId} onChange={(e) => setVehForm({ ...vehForm, assignedRouteId: e.target.value })} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white">
                    {data.routes.map((rt) => <option key={rt.id} value={rt.id}>{rt.name} ({rt.destination})</option>)}
                  </select>
                  <select value={vehForm.driverId} onChange={(e) => setVehForm({ ...vehForm, driverId: e.target.value })} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white">
                    <option value="">Assign Driver (Optional)</option>
                    {data.drivers.map((d) => <option key={d.id} value={d.id}>{d.fullName} ({d.licenseNumber})</option>)}
                  </select>
                  <input placeholder="Insurance Policy #" value={vehForm.insurancePolicy} onChange={(e) => setVehForm({ ...vehForm, insurancePolicy: e.target.value })} className="px-3 py-2 text-xs border border-slate-300 rounded-lg" />
                </div>
                <button type="submit" className="px-4 py-2 bg-[#4FB3DA] text-[#0F2342] text-xs font-semibold rounded-lg cursor-pointer">
                  Register Vehicle &amp; Generate QR
                </button>
              </form>
            )}

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-slate-900">Registered Vehicles</h4>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={vehicleTypeFilter}
                    onChange={(e) => setVehicleTypeFilter(e.target.value as 'all' | 'Minibus' | 'Bus')}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="all">All Types</option>
                    <option value="Minibus">Minibus</option>
                    <option value="Bus">Bus</option>
                  </select>
                  <select
                    value={vehicleLevelFilter}
                    onChange={(e) => setVehicleLevelFilter(e.target.value as 'all' | '1' | '2' | '3')}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="all">All Levels</option>
                    {VEHICLE_LEVEL_OPTIONS.map((lvl) => (
                      <option key={lvl} value={String(lvl)}>
                        {getVehicleLevelLabel(lvl, data.settings, language)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-3 px-4">Vehicle ID &amp; Plate</th>
                      <th className="py-3 px-4">Model, Type &amp; Level</th>
                      <th className="py-3 px-4">Assigned Route</th>
                      <th className="py-3 px-4">Seats</th>
                      <th className="py-3 px-4">Gate Presence</th>
                      <th className="py-3 px-4">Verification</th>
                      {canManageRecords && <th className="py-3 px-4 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.vehicles
                      .filter((v) => {
                        if (vehicleTypeFilter !== 'all' && normalizeVehicleCategory(v.vehicleType) !== vehicleTypeFilter) return false;
                        if (vehicleLevelFilter !== 'all' && String(v.vehicleLevel || '') !== vehicleLevelFilter) return false;
                        return true;
                      })
                      .map((v) => (
                        <tr key={v.id}>
                          <td className="py-3 px-4">
                            <span className="font-mono font-bold text-slate-900 block">{v.registrationNumber}</span>
                            {v.vehicleCode && <span className="font-mono text-[11px] text-[#065F46]">{v.vehicleCode}</span>}
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-semibold text-[#065F46] block">
                              {formatVehicleTypeAndLevel(v.vehicleType, v.vehicleLevel, data.settings, language)}
                            </span>
                            <span className="text-slate-500">{v.model}</span>
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-800">{v.assignedRouteName || (v.destination ? `Adama → ${v.destination}` : '—')}</td>
                          <td className="py-3 px-4 font-mono tabular-nums">{v.capacity}</td>
                          <td className="py-3 px-4"><StatusText status={v.stationPresenceStatus || 'Waiting to Enter'} /></td>
                          <td className="py-3 px-4"><StatusText status={v.verificationStatus} /></td>
                          {canManageRecords && (
                            <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  const linkedDriver = data.drivers.find((d) => d.assignedVehicleId === v.id);
                                  setEditingVehicle(v);
                                  setEditVehForm({
                                    vehicleType: normalizeVehicleCategory(v.vehicleType),
                                    vehicleLevel: (v.vehicleLevel || 2) as 1 | 2 | 3,
                                    model: v.model,
                                    capacity: v.capacity,
                                    insurancePolicy: v.insurancePolicy || '',
                                    assignedRouteId: v.assignedRouteId || '',
                                    driverId: linkedDriver?.id || '',
                                    routeChangeReason: '',
                                    routeChangeEffectiveDate: new Date().toISOString().slice(0, 10),
                                  });
                                }}
                                className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
                              >
                                Edit
                              </button>
                              {(['Verified', 'Suspended'] as VerificationStatus[]).map((st) => (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={() => mutate(`/api/admin/vehicles/${v.id}/verify`, 'PATCH', { verificationStatus: st }, `Vehicle ${v.registrationNumber} set to ${st}.`)}
                                  className="text-xs font-semibold text-[#065F46] hover:underline cursor-pointer"
                                >
                                  {st}
                                </button>
                              ))}
                            </td>
                          )}
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
>>>>>>> Stashed changes:adama-smart/frontend/src/components/AdminDashboard.tsx
          </div>
        )}

        {/* DRIVERS */}
        {section === 'drivers' && (
          <div className="space-y-5">
<<<<<<< Updated upstream:adama-smart/frontend/src/features/admin/AdminDashboard.tsx
            <Card
              as="form"
              onSubmit={async (e) => {
                e.preventDefault();
                setError(null);
                setFeedback(null);
                try {
                  const res = await apiRequest<{ driver: Driver }>('/api/admin/drivers', {
                    method: 'POST',
                    token,
                    body: drvForm,
                  });
                  setDrvForm({ ...drvForm, fullName: '', licenseNumber: '' });
                  setFeedback(
                    `Driver ${res.driver.fullName} registered! QR Badge ${res.driver.badgeCode || ''} generated.`
                  );
                  setQrDriver(res.driver);
                  setCopiedDriverQr(false);
                  await loadOverview();
                  onRefreshPublic();
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Driver registration failed.');
                }
              }}
              className="p-5 space-y-3"
            >
              <h3 className="text-base font-bold text-slate-900">Register Driver</h3>
              <p className="text-xs text-slate-500">
                A unique scannable Driver QR Badge is automatically generated immediately after registration.
              </p>
              <div className="grid sm:grid-cols-3 gap-3">
                <Input required placeholder="Full Name" value={drvForm.fullName} onChange={(e) => setDrvForm({ ...drvForm, fullName: e.target.value })} />
                <Input required placeholder="Phone" value={drvForm.phone} onChange={(e) => setDrvForm({ ...drvForm, phone: e.target.value })} />
                <Input required placeholder="License # (ET-OR-DL-...)" value={drvForm.licenseNumber} onChange={(e) => setDrvForm({ ...drvForm, licenseNumber: e.target.value })} className="font-mono" />
                <Input type="date" value={drvForm.licenseExpiry} onChange={(e) => setDrvForm({ ...drvForm, licenseExpiry: e.target.value })} />
                {!isCompanyOnly && (
                  <Select value={drvForm.companyId} onChange={(e) => setDrvForm({ ...drvForm, companyId: e.target.value })}>
                    {data.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                )}
                <Select value={drvForm.assignedVehicleId} onChange={(e) => setDrvForm({ ...drvForm, assignedVehicleId: e.target.value })}>
                  <option value="">Assign Vehicle (Optional)</option>
                  {data.vehicles.map((v) => <option key={v.id} value={v.id}>{v.registrationNumber}</option>)}
                </Select>
              </div>
              <Button type="submit">
                <QrCode className="w-3.5 h-3.5" />
                <span>Register Driver &amp; Generate QR</span>
              </Button>
            </Card>

            <Card className="overflow-x-auto">
              <Table>
                <TableHead>
                  <TableRow>
                    <TableHeader>Driver</TableHeader>
                    <TableHeader>License &amp; QR Badge</TableHeader>
                    <TableHeader>Status</TableHeader>
                    <TableHeader className="text-right">QR / Actions</TableHeader>
                  </TableRow>
                </TableHead>
                <TableBody>
=======
            {canManageRecords && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setError(null);
                  setFeedback(null);
                  try {
                    const res = await apiRequest<{ driver: Driver }>('/api/admin/drivers', {
                      method: 'POST',
                      token,
                      body: drvForm,
                    });
                    setDrvForm({ ...drvForm, fullName: '', licenseNumber: '' });
                    setFeedback(
                      `Driver ${res.driver.fullName} registered! QR Badge ${res.driver.badgeCode || ''} generated.`
                    );
                    setQrDriver(res.driver);
                    setCopiedDriverQr(false);
                    await loadOverview();
                    onRefreshPublic();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Driver registration failed.');
                  }
                }}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
              >
                <h3 className="text-base font-bold text-slate-900">Register Driver</h3>
                <p className="text-xs text-slate-500">
                  A unique scannable Driver QR Badge is automatically generated immediately after registration.
                </p>
                <div className="grid sm:grid-cols-3 gap-3">
                  <input required placeholder="Full Name" value={drvForm.fullName} onChange={(e) => setDrvForm({ ...drvForm, fullName: e.target.value })} className="px-3 py-2 text-xs border border-slate-300 rounded-lg" />
                  <input required placeholder="Phone" value={drvForm.phone} onChange={(e) => setDrvForm({ ...drvForm, phone: e.target.value })} className="px-3 py-2 text-xs border border-slate-300 rounded-lg" />
                  <input required placeholder="License # (ET-OR-DL-...)" value={drvForm.licenseNumber} onChange={(e) => setDrvForm({ ...drvForm, licenseNumber: e.target.value })} className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg" />
                  <input type="date" value={drvForm.licenseExpiry} onChange={(e) => setDrvForm({ ...drvForm, licenseExpiry: e.target.value })} className="px-3 py-2 text-xs border border-slate-300 rounded-lg" />
                  <select value={drvForm.companyId} onChange={(e) => setDrvForm({ ...drvForm, companyId: e.target.value })} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white">
                    {data.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <select value={drvForm.assignedVehicleId} onChange={(e) => setDrvForm({ ...drvForm, assignedVehicleId: e.target.value })} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white">
                    <option value="">Assign Vehicle (Optional)</option>
                    {data.vehicles.map((v) => <option key={v.id} value={v.id}>{v.registrationNumber}</option>)}
                  </select>
                </div>
                <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold rounded-lg cursor-pointer">
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Register Driver &amp; Generate QR</span>
                </button>
              </form>
            )}

            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-3 px-4">Driver</th>
                    <th className="py-3 px-4">License &amp; QR Badge</th>
                    <th className="py-3 px-4">Assigned Route</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">QR / Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
>>>>>>> Stashed changes:adama-smart/frontend/src/components/AdminDashboard.tsx
                  {data.drivers.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell className="font-semibold text-slate-900">{d.fullName} · {d.phone}</TableCell>
                      <TableCell className="font-mono">
                        <span className="block">{d.licenseNumber} (Exp {d.licenseExpiry})</span>
                        {d.badgeCode && <span className="text-[11px] text-[#065F46]">QR Badge: {d.badgeCode}</span>}
<<<<<<< Updated upstream:adama-smart/frontend/src/features/admin/AdminDashboard.tsx
                      </TableCell>
                      <TableCell><StatusText status={d.verificationStatus} /></TableCell>
                      <TableCell className="text-right">
=======
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-medium text-slate-800 block">
                          {d.assignedRouteName || data.vehicles.find((v) => v.id === d.assignedVehicleId)?.assignedRouteName || 'Unassigned'}
                        </span>
                        {d.assignedRouteEffectiveDate && (
                          <span className="text-[11px] text-slate-500">Effective {d.assignedRouteEffectiveDate}</span>
                        )}
                      </td>
                      <td className="py-3 px-4"><StatusText status={d.verificationStatus} /></td>
                      <td className="py-3 px-4 text-right">
>>>>>>> Stashed changes:adama-smart/frontend/src/components/AdminDashboard.tsx
                        <div className="inline-flex flex-wrap items-center justify-end gap-2">
                          <Button
                            variant="success"
                            size="sm"
                            type="button"
<<<<<<< Updated upstream:adama-smart/frontend/src/features/admin/AdminDashboard.tsx
                            onClick={() => {
                              setCopiedDriverQr(false);
                              setQrDriver(d);
                            }}
                          >
                            <QrCode className="w-3 h-3" />
                            <span>View QR</span>
                          </Button>
                          {!isCompanyOnly &&
                            (['Verified', 'Suspended'] as VerificationStatus[]).map((st) => (
                              <Button
                                variant="link"
                                key={st}
=======
                            onClick={() => setRouteHistoryDriver(d)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-[11px] font-semibold cursor-pointer"
                          >
                            History ({d.routeHistory?.length || 0})
                          </button>
                          {canManageRecords && (
                            <>
                              <button
>>>>>>> Stashed changes:adama-smart/frontend/src/components/AdminDashboard.tsx
                                type="button"
                                onClick={() => {
                                  setRouteChangeDriver(d);
                                  setRouteChangeForm({
                                    newRouteId: d.assignedRouteId || data.routes[0]?.id || '',
                                    reason: '',
                                    effectiveDate: new Date().toISOString().slice(0, 10),
                                  });
                                }}
<<<<<<< Updated upstream:adama-smart/frontend/src/features/admin/AdminDashboard.tsx
                              >
                                {st}
                              </Button>
                            ))}
=======
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100 text-[11px] font-semibold cursor-pointer"
                              >
                                <RouteIcon className="w-3 h-3" />
                                <span>Change Route</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCopiedDriverQr(false);
                                  setQrDriver(d);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#065F46]/40 bg-emerald-50 text-[#065F46] hover:bg-emerald-100 text-[11px] font-semibold cursor-pointer"
                              >
                                <QrCode className="w-3 h-3" />
                                <span>View QR</span>
                              </button>
                              {(['Verified', 'Suspended'] as VerificationStatus[]).map((st) => (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={async () => {
                                    setError(null);
                                    setFeedback(null);
                                    try {
                                      const res = await apiRequest<{ driver: Driver }>(`/api/admin/drivers/${d.id}/verify`, {
                                        method: 'PATCH',
                                        token,
                                        body: { verificationStatus: st },
                                      });
                                      setFeedback(`Driver ${d.fullName} set to ${st}.`);
                                      if (qrDriver?.id === d.id) setQrDriver(res.driver);
                                      await loadOverview();
                                      onRefreshPublic();
                                    } catch (err) {
                                      setError(err instanceof Error ? err.message : 'Status update failed.');
                                    }
                                  }}
                                  className="text-xs font-semibold text-[#065F46] hover:underline cursor-pointer"
                                >
                                  {st}
                                </button>
                              ))}
                            </>
                          )}
>>>>>>> Stashed changes:adama-smart/frontend/src/components/AdminDashboard.tsx
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          </div>
        )}

        {/* COMPANIES */}
        {section === 'companies' && !isCompanyOnly && (
          <div className="space-y-5">
            <Card
              as="form"
              onSubmit={(e) => {
                e.preventDefault();
                mutate('/api/admin/companies', 'POST', cmpForm, 'Transport company registered.');
                setCmpForm({ name: '', code: '', licenseNumber: '', contactPhone: '+251 22 ', contactEmail: '' });
              }}
              className="p-5 space-y-3"
            >
              <h3 className="text-base font-bold text-slate-900">Register Transport Company</h3>
              <div className="grid sm:grid-cols-3 gap-3">
                <Input required placeholder="Company Name" value={cmpForm.name} onChange={(e) => setCmpForm({ ...cmpForm, name: e.target.value })} />
                <Input required placeholder="Code (e.g. ODA)" value={cmpForm.code} onChange={(e) => setCmpForm({ ...cmpForm, code: e.target.value })} className="font-mono" />
                <Input required placeholder="License Number" value={cmpForm.licenseNumber} onChange={(e) => setCmpForm({ ...cmpForm, licenseNumber: e.target.value })} className="font-mono" />
                <Input placeholder="Phone" value={cmpForm.contactPhone} onChange={(e) => setCmpForm({ ...cmpForm, contactPhone: e.target.value })} />
                <Input placeholder="Email" value={cmpForm.contactEmail} onChange={(e) => setCmpForm({ ...cmpForm, contactEmail: e.target.value })} />
              </div>
              <Button type="submit">
                Add Company
              </Button>
            </Card>

            <Card className="divide-y divide-slate-100">
              {data.companies.map((c) => (
                <div key={c.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-bold text-sm text-slate-900">{c.name} ({c.code})</p>
                    <p className="text-slate-500 font-mono">{c.licenseNumber} · {c.contactPhone}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusText status={c.verificationStatus} />
                    <Button
                      variant="link"
                      type="button"
                      onClick={() => mutate(`/api/admin/companies/${c.id}/verify`, 'PATCH', { verificationStatus: c.verificationStatus === 'Verified' ? 'Suspended' : 'Verified' }, `Updated ${c.name}.`)}
                    >
                      Toggle Verify/Suspend
                    </Button>
                  </div>
                </div>
              ))}
            </Card>
          </div>
        )}

        {/* DESTINATIONS, ROAD DISTANCES & ROUTES */}
        {section === 'routes' && (
          <DestinationTariffManager
            token={token}
            canManage={!isCompanyOnly}
            initialTab="destinations"
            onRefreshPublic={() => {
              loadOverview();
              onRefreshPublic();
            }}
          />
        )}

        {/* SCHEDULES WITH CONFLICT PREVENTION */}
        {section === 'schedules' && (
          <div className="space-y-5">
            {!isCompanyOnly && (
              <Card
                as="form"
                onSubmit={(e) => {
                  e.preventDefault();
                  mutate('/api/admin/schedules', 'POST', schForm, 'Departure schedule published.');
                }}
                className="p-5 space-y-3"
              >
                <div>
                  <h3 className="text-base font-bold text-slate-900">Publish Departure Schedule</h3>
                  <p className="text-xs text-slate-500">
                    System automatically blocks overlapping vehicle, driver, or gate assignments, deactivated routes, and pulls official ETB tariffs.
                  </p>
                </div>
                <div className="grid sm:grid-cols-3 gap-3">
                  <Select
                    value={schForm.routeId}
                    onChange={(e) => {
                      const nextRouteId = e.target.value;
                      const matchedVeh = data.vehicles.find((v) => v.id === schForm.vehicleId);
                      const matchedTariff =
                        (matchedVeh &&
                          (data.tariffs.find(
                            (t) =>
                              t.routeId === nextRouteId &&
                              t.vehicleType === matchedVeh.vehicleType &&
                              (matchedVeh.vehicleType !== 'Minibus' || t.vehicleLevel === matchedVeh.vehicleLevel)
                          ) ||
                            data.tariffs.find((t) => t.routeId === nextRouteId && t.vehicleType === matchedVeh.vehicleType))) ||
                        data.tariffs.find((t) => t.routeId === nextRouteId);
                      setSchForm({
                        ...schForm,
                        routeId: nextRouteId,
                        officialFareEtb: matchedTariff?.officialFareEtb || schForm.officialFareEtb,
                      });
                    }}
                  >
                    {data.routes.filter((r) => r.status === 'Active').map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.distanceKm} km)
                      </option>
                    ))}
                  </Select>
                  <Select
                    value={schForm.vehicleId}
                    onChange={(e) => {
                      const nextVehId = e.target.value;
                      const matchedVeh = data.vehicles.find((v) => v.id === nextVehId);
                      const matchedTariff =
                        (matchedVeh &&
                          (data.tariffs.find(
                            (t) =>
                              t.routeId === schForm.routeId &&
                              t.vehicleType === matchedVeh.vehicleType &&
                              (matchedVeh.vehicleType !== 'Minibus' || t.vehicleLevel === matchedVeh.vehicleLevel)
                          ) ||
                            data.tariffs.find((t) => t.routeId === schForm.routeId && t.vehicleType === matchedVeh.vehicleType))) ||
                        data.tariffs.find((t) => t.routeId === schForm.routeId);
                      setSchForm({
                        ...schForm,
                        vehicleId: nextVehId,
                        officialFareEtb: matchedTariff?.officialFareEtb || schForm.officialFareEtb,
                      });
                    }}
                  >
                    {data.vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.registrationNumber} ({v.vehicleType}{v.vehicleType === 'Minibus' && v.vehicleLevel ? ` L${v.vehicleLevel}` : ''} · {v.capacity} seats · {v.verificationStatus})
                      </option>
                    ))}
                  </Select>
                  <Select value={schForm.driverId} onChange={(e) => setSchForm({ ...schForm, driverId: e.target.value })}>
                    {data.drivers.map((d) => <option key={d.id} value={d.id}>{d.fullName} ({d.verificationStatus})</option>)}
                  </Select>
                  <Select value={schForm.gateId} onChange={(e) => setSchForm({ ...schForm, gateId: e.target.value })}>
                    {data.gates.map((g) => <option key={g.id} value={g.id}>{g.gateNumber} ({g.status})</option>)}
                  </Select>
                  <Input type="datetime-local" value={schForm.departureTime} onChange={(e) => setSchForm({ ...schForm, departureTime: e.target.value })} />
                  <Input type="number" value={schForm.officialFareEtb} onChange={(e) => setSchForm({ ...schForm, officialFareEtb: Number(e.target.value) })} placeholder="Official Fare ETB (auto from Tariff)" />
                </div>
                <Button type="submit">
                  Publish Schedule
                </Button>
              </Card>
            )}

            <Card className="divide-y divide-slate-100">
              {publicSchedules.map((s) => (
                <div key={s.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{s.route?.name}</span>
                      <StatusText status={s.status} />
                    </div>
                    <p className="text-slate-500 tabular-nums">
                      Gate {s.gate?.gateNumber} · {s.vehicle?.registrationNumber} · {formatTimeEAT(s.departureTime)} · {s.reservedSeats.length}/{s.totalSeats} seats
                    </p>
                  </div>
                  <span className="font-mono font-bold text-[#065F46] tabular-nums">{s.officialFareEtb} ETB</span>
                </div>
              ))}
            </Card>
          </div>
        )}

        {/* GATES, SMART QUEUES & QR SCANNER */}
        {section === 'gates' && !isCompanyOnly && (
          <div className="space-y-5">
            <Card className="p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-bold text-slate-900">Station Gate &amp; QR Boarding Controls</h3>
                <Button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                >
                  <QrCode className="w-4 h-4" />
                  <span>Open QR Boarding Scanner</span>
                </Button>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {data.gates.map((g) => (
                  <div key={g.id} className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{g.gateNumber} — {g.zone}</p>
                      <StatusText status={g.status} />
                    </div>
                    <Select
                      value={g.status}
                      onChange={(e) => mutate(`/api/admin/gates/${g.id}`, 'PATCH', { status: e.target.value as GateStatus }, `${g.gateNumber} status updated.`)}
                    >
                      <option value="Available">Available</option>
                      <option value="Assigned">Assigned</option>
                      <option value="Boarding">Boarding</option>
                      <option value="Boarding Closed">Boarding Closed</option>
                      <option value="Maintenance">Maintenance</option>
                    </Select>
                  </div>
                ))}
              </div>
            </Card>

            {/* Smart Queue Management Console */}
            <Card className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <ListOrdered className="w-4 h-4 text-[#065F46]" />
                    <span>Digital Passenger Boarding Queues</span>
                  </h3>
                  <p className="text-xs text-slate-500">Call next passenger numbers by gate and mark boarded or skipped to prevent crowding.</p>
                </div>
                <div className="flex items-center gap-2">
                  <Select
                    value={queueGateFilter}
                    onChange={(e) => setQueueGateFilter(e.target.value)}
                  >
                    <option value="All">All Gates</option>
                    {data.gates.map((g) => (
                      <option key={g.id} value={g.id}>{g.gateNumber}</option>
                    ))}
                  </Select>
                  <Button
                    type="button"
                    onClick={() =>
                      mutate(
                        '/api/queues/call-next',
                        'POST',
                        { gateId: queueGateFilter === 'All' ? undefined : queueGateFilter },
                        'Called next waiting passenger to gate.'
                      )
                    }
                  >
                    Call Next
                  </Button>
                </div>
              </div>

              <div className="divide-y divide-slate-100 text-xs">
                {data.queues
                  .filter((q) => queueGateFilter === 'All' || q.gateId === queueGateFilter)
                  .map((q) => {
                    const g = data.gates.find((gt) => gt.id === q.gateId);
                    return (
                      <div key={q.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="tabular-nums">
                          <span className="font-mono font-bold text-slate-900">{q.queueNumber}</span>
                          <span className="mx-2 text-slate-300">·</span>
                          <span className="font-semibold text-slate-800">{q.passengerName}</span>
                          <span className="mx-2 text-slate-300">·</span>
                          <span className="text-slate-500">Gate {g?.gateNumber || q.gateId}</span>
                          {q.ticketCode && <span className="ml-2 font-mono text-[#065F46]">({q.ticketCode})</span>}
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusText status={q.status} />
                          {(q.status === 'Waiting' || q.status === 'Called') && (
                            <>
                              <Button
                                variant="dark"
                                size="sm"
                                type="button"
                                onClick={() => mutate(`/api/queues/${q.id}/status`, 'POST', { status: 'Boarded' as QueueEntryStatus }, `Queue ${q.queueNumber} marked Boarded.`)}
                              >
                                Boarded
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                type="button"
                                onClick={() => mutate(`/api/queues/${q.id}/status`, 'POST', { status: 'Skipped' as QueueEntryStatus }, `Queue ${q.queueNumber} marked Skipped.`)}
                              >
                                Skip
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </Card>

            <GateDisplayBoard
              gates={data.gates}
              schedules={publicSchedules}
              gateQueueSummaries={gateQueueSummaries}
              t={t}
            />
          </div>
        )}

        {/* TRIPS & GPS */}
        {section === 'trips' && (
          <Card className="p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-900">Active &amp; Scheduled Trip Telemetry</h3>
            <div className="divide-y divide-slate-100">
              {publicSchedules.map((s) => (
                <div key={s.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold text-slate-900">{s.route?.name} ({s.vehicle?.registrationNumber})</p>
                    <p className="text-slate-500 tabular-nums">
                      {s.gps
                        ? `GPS: ${s.gps.lat.toFixed(4)}, ${s.gps.lng.toFixed(4)} · ${s.gps.speedKmh} km/h · Updated ${minutesAgo(s.gps.updatedAt)}m ago`
                        : 'GPS activates when driver starts trip'}
                    </p>
                  </div>
                  <StatusText status={s.status} />
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* TARIFFS & ROAD DISTANCES */}
        {section === 'tariffs' && !isCompanyOnly && (
          <DestinationTariffManager
            token={token}
            canManage={!isCompanyOnly}
            initialTab="tariffs"
            onRefreshPublic={() => {
              loadOverview();
              onRefreshPublic();
            }}
          />
        )}

        {/* REPORTS */}
        {section === 'reports' && (
          <Card className="p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-900">
              {isCompanyOnly ? 'Passenger Complaints Related to Your Company' : 'Passenger & Safety Reports'}
            </h3>
            <div className="divide-y divide-slate-100">
              {reports.map((rep) => (
                <div key={rep.id} className="py-3.5 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-slate-900">{rep.referenceCode} · {rep.type.replace('_', ' ')}</span>
                    <StatusText status={rep.status} />
                  </div>
                  <p className="text-slate-700">{rep.description}</p>
                  <p className="text-slate-500 tabular-nums">
                    Plate: <span className="font-mono font-semibold">{rep.vehicleRegNumber || 'N/A'}</span>
                    {rep.driverName ? ` · Driver: ${rep.driverName}` : ''}
                    {rep.destination || rep.routeName ? ` · Destination: ${rep.destination || rep.routeName}` : ''}
                    {rep.chargedFareEtb ? ` · Charged ${rep.chargedFareEtb} vs Official ${rep.expectedFareEtb ?? '?'} ETB` : ''}
                  </p>
                  {!isCompanyOnly && (
                    <div className="flex gap-2 pt-1">
                      <Button variant="link" type="button" onClick={() => mutate(`/api/reports/${rep.id}`, 'PATCH', { status: 'Under Review' }, 'Marked Under Review.')}>Mark Under Review</Button>
                      <Button variant="link" type="button" onClick={() => mutate(`/api/reports/${rep.id}`, 'PATCH', { status: 'Resolved' }, 'Marked Resolved.')} className="text-slate-800">Resolve</Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* SMART LOST & FOUND WITH AUTOMATED MATCHING */}
        {section === 'lostfound' && !isCompanyOnly && (
          <div className="space-y-5">
            {lostFoundSuggestions.length > 0 && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#065F46] flex items-center gap-2">
                  <Link2 className="w-4 h-4" />
                  <span>Smart Match Suggestions (Auto-Detected Lost &amp; Found Pairs)</span>
                </h3>
                <div className="space-y-2.5">
                  {lostFoundSuggestions.map((s) => (
                    <div key={`${s.lost.id}-${s.found.id}`} className="p-3 rounded-lg bg-white border border-emerald-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-bold text-slate-900">
                          {s.lost.referenceCode} (Lost): {s.lost.description} ↔ {s.found.referenceCode} (Found): {s.found.description}
                        </p>
                        <p className="text-slate-500">{s.reason}</p>
                      </div>
                      <Button
                        size="sm"
                        type="button"
                        onClick={() =>
                          mutate(
                            `/api/lost-found/${s.lost.id}/match`,
                            'POST',
                            { targetItemId: s.found.id },
                            `Linked ${s.lost.referenceCode} with ${s.found.referenceCode}.`
                          )
                        }
                      >
                        Match &amp; Link
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <Card
              as="form"
              onSubmit={(e) => {
                e.preventDefault();
                mutate('/api/lost-found', 'POST', { reportKind: 'Found', ...foundForm }, 'Found item registered at station desk.');
                setFoundForm({ ...foundForm, description: '', identifyingDetails: '', locationSeen: '' });
              }}
              className="p-5 space-y-3"
            >
              <h3 className="text-base font-bold text-slate-900">Register Found Item (Station Desk)</h3>
              <div className="grid sm:grid-cols-3 gap-3">
                <Select value={foundForm.category} onChange={(e) => setFoundForm({ ...foundForm, category: e.target.value })}>
                  <option>Backpack / Bag</option>
                  <option>Suitcase / Luggage</option>
                  <option>Documents / ID</option>
                  <option>Mobile Phone / Electronics</option>
                  <option>Other Personal Item</option>
                </Select>
                <Input required placeholder="Item description (color, brand...)" value={foundForm.description} onChange={(e) => setFoundForm({ ...foundForm, description: e.target.value })} />
                <Input placeholder="Identifying marks / contents" value={foundForm.identifyingDetails} onChange={(e) => setFoundForm({ ...foundForm, identifyingDetails: e.target.value })} />
                <Input required placeholder="Location found (Gate / Hall / Bus)" value={foundForm.locationSeen} onChange={(e) => setFoundForm({ ...foundForm, locationSeen: e.target.value })} className="sm:col-span-2" />
                <Button type="submit">
                  Register Found Item
                </Button>
              </div>
            </Card>

            <Card className="p-5 space-y-4">
              <h3 className="text-base font-bold text-slate-900">Lost &amp; Found Desk Registry</h3>
              <div className="divide-y divide-slate-100">
                {data.lostFound.map((lf) => (
                  <div key={lf.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-bold text-slate-900">
                        {lf.referenceCode} · {lf.reportKind} · {lf.description}
                        {lf.matchedItemId && <span className="ml-2 font-mono text-[#065F46]">[Matched]</span>}
                      </p>
                      <p className="text-slate-500">{lf.locationSeen} · {lf.contactDetails}</p>
                    </div>
                    <Select
                      value={lf.status}
                      onChange={(e) => mutate(`/api/lost-found/${lf.id}`, 'PATCH', { status: e.target.value as LostFoundStatus }, `Updated ${lf.referenceCode}.`)}
                    >
                      <option value="Reported">Reported</option>
                      <option value="Found">Found</option>
                      <option value="Matching">Matching</option>
                      <option value="Owner Contacted">Owner Contacted</option>
                      <option value="Returned">Returned</option>
                      <option value="Closed">Closed</option>
                    </Select>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}

        {/* FACILITIES */}
        {section === 'facilities' && !isCompanyOnly && (
          <div className="space-y-5">
            <Card
              as="form"
              onSubmit={(e) => {
                e.preventDefault();
                mutate('/api/admin/facilities', 'POST', facForm, 'Station facility added to indoor map.');
                setFacForm({ ...facForm, name: '', description: '' });
              }}
              className="p-5 space-y-3"
            >
              <h3 className="text-base font-bold text-slate-900">Add Station Facility to Indoor Map</h3>
              <div className="grid sm:grid-cols-3 gap-3">
                <Input required placeholder="Facility Name" value={facForm.name} onChange={(e) => setFacForm({ ...facForm, name: e.target.value })} />
                <Select value={facForm.category} onChange={(e) => setFacForm({ ...facForm, category: e.target.value })}>
                  <option>Ticket Counter</option>
                  <option>Gate</option>
                  <option>Waiting Room</option>
                  <option>Toilet</option>
                  <option>Restaurant</option>
                  <option>Shop</option>
                  <option>Parking</option>
                  <option>Police Office</option>
                  <option>Information Desk</option>
                  <option>Lost &amp; Found</option>
                  <option>Emergency Exit</option>
                </Select>
                <Input required placeholder="Zone" value={facForm.zone} onChange={(e) => setFacForm({ ...facForm, zone: e.target.value })} />
                <Input type="number" min={5} max={95} value={facForm.mapX} onChange={(e) => setFacForm({ ...facForm, mapX: Number(e.target.value) })} placeholder="Map X %" />
                <Input type="number" min={5} max={95} value={facForm.mapY} onChange={(e) => setFacForm({ ...facForm, mapY: Number(e.target.value) })} placeholder="Map Y %" />
                <Input placeholder="Open Hours" value={facForm.openHours} onChange={(e) => setFacForm({ ...facForm, openHours: e.target.value })} />
              </div>
              <Button type="submit">Add Facility</Button>
            </Card>

            <Card className="divide-y divide-slate-100">
              {data.facilities.map((f) => (
                <div key={f.id} className="p-4 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-slate-900">{f.name} ({f.category})</p>
                    <p className="text-slate-500">{f.zone} · Coordinates ({f.mapX}%, {f.mapY}%)</p>
                  </div>
                  <Button
                    variant="link"
                    type="button"
                    onClick={() => mutate(`/api/admin/facilities/${f.id}/toggle`, 'PATCH', {}, `${f.name} availability toggled.`)}
                  >
                    {f.isOpen ? 'Open (Click to Close)' : 'Closed (Click to Open)'}
                  </Button>
                </div>
              ))}
            </Card>
          </div>
        )}

        {/* ANNOUNCEMENTS */}
        {section === 'announcements' && !isCompanyOnly && (
          <div className="space-y-5">
            <Card
              as="form"
              onSubmit={(e) => {
                e.preventDefault();
                mutate('/api/admin/announcements', 'POST', annForm, 'Station announcement published.');
                setAnnForm({ title: '', message: '', priority: 'Normal' });
              }}
              className="p-5 space-y-3"
            >
              <h3 className="text-base font-bold text-slate-900">Publish Station Announcement</h3>
              <div className="grid sm:grid-cols-3 gap-3">
                <Input required placeholder="Headline" value={annForm.title} onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })} className="sm:col-span-2" />
                <Select value={annForm.priority} onChange={(e) => setAnnForm({ ...annForm, priority: e.target.value })}>
                  <option value="Normal">Normal</option>
                  <option value="Important">Important</option>
                  <option value="Urgent">Urgent</option>
                </Select>
              </div>
              <Textarea required rows={2} placeholder="Announcement details..." value={annForm.message} onChange={(e) => setAnnForm({ ...annForm, message: e.target.value })} className="w-full" />
              <Button type="submit">Publish</Button>
            </Card>
          </div>
        )}

        {/* SETTINGS & USERS */}
        {section === 'settings' && !isCompanyOnly && (
          <div className="space-y-5">
            <Card className="p-5 space-y-4">
              <h3 className="text-base font-bold text-slate-900">Station Configuration &amp; Official Logo</h3>
              <div className="text-xs max-w-md">
                <div>
                  <Label className="block mb-1">Upload Official Station Logo (PNG/JPG/WebP)</Label>
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogoUpload} className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-100 file:font-semibold" />
                  {data.settings.stationLogoDataUrl && (
                    <Button
                      variant="link"
                      type="button"
                      onClick={() => mutate('/api/admin/settings', 'PATCH', { stationLogoDataUrl: null }, 'Custom station logo removed.')}
                      className="mt-2 text-red-700 underline"
                    >
                      Remove uploaded logo
                    </Button>
                  )}
                </div>
              </div>
            </Card>

            <Card
              as="form"
              onSubmit={handleSaveAgencySettings}
              className="p-5 space-y-4"
            >
              <div>
                <h3 className="text-base font-bold text-slate-900">Managing Transport Agency Name</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Shown across the website, dashboard headers, tickets, vehicle QR cards, reports, and footer. This agency registers drivers and vehicles and issues their QR cards.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <Label className="space-y-1 font-normal">
                  <span className="font-semibold text-slate-700">English Name</span>
                  <Input
                    type="text"
                    required
                    maxLength={120}
                    value={agencyForm.managingAgencyName}
                    onChange={(e) => setAgencyForm({ ...agencyForm, managingAgencyName: e.target.value })}
                    className="w-full"
                  />
                </Label>
                <Label className="space-y-1 font-normal">
                  <span className="font-semibold text-slate-700">Afaan Oromo Name</span>
                  <Input
                    type="text"
                    maxLength={120}
                    value={agencyForm.managingAgencyNameOm}
                    onChange={(e) => setAgencyForm({ ...agencyForm, managingAgencyNameOm: e.target.value })}
                    className="w-full"
                  />
                </Label>
                <Label className="space-y-1 font-normal">
                  <span className="font-semibold text-slate-700">Amharic Name</span>
                  <Input
                    type="text"
                    maxLength={120}
                    value={agencyForm.managingAgencyNameAm}
                    onChange={(e) => setAgencyForm({ ...agencyForm, managingAgencyNameAm: e.target.value })}
                    className="w-full"
                  />
                </Label>
              </div>
              <Button
                variant="dark"
                type="submit"
              >
                Save Agency Name
              </Button>
            </Card>

<<<<<<< Updated upstream:adama-smart/frontend/src/features/admin/AdminDashboard.tsx
            <Card
              as="form"
=======
            <form
              onSubmit={handleSaveVehicleLevelNames}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
            >
              <div>
                <h3 className="text-base font-bold text-slate-900">Vehicle Level Names (English, Afaan Oromo &amp; Amharic)</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Customize the display names for Level 1, Level 2, and Level 3 used on vehicle forms, lists, QR cards, gate scan results, and the public availability board.
                </p>
              </div>
              <div className="space-y-3 text-xs">
                {VEHICLE_LEVEL_OPTIONS.map((lvl) => {
                  const key = String(lvl) as '1' | '2' | '3';
                  return (
                    <div key={key} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
                      <span className="font-mono font-bold text-[#065F46]">Level {lvl}</span>
                      <input
                        type="text"
                        required
                        maxLength={40}
                        placeholder="English"
                        value={levelNamesForm[key].en}
                        onChange={(e) =>
                          setLevelNamesForm((prev) => ({
                            ...prev,
                            [key]: { ...prev[key], en: e.target.value },
                          }))
                        }
                        className="px-3 py-2 border border-slate-300 rounded-lg"
                      />
                      <input
                        type="text"
                        maxLength={40}
                        placeholder="Afaan Oromo"
                        value={levelNamesForm[key].om}
                        onChange={(e) =>
                          setLevelNamesForm((prev) => ({
                            ...prev,
                            [key]: { ...prev[key], om: e.target.value },
                          }))
                        }
                        className="px-3 py-2 border border-slate-300 rounded-lg"
                      />
                      <input
                        type="text"
                        maxLength={40}
                        placeholder="Amharic"
                        value={levelNamesForm[key].am}
                        onChange={(e) =>
                          setLevelNamesForm((prev) => ({
                            ...prev,
                            [key]: { ...prev[key], am: e.target.value },
                          }))
                        }
                        className="px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                  );
                })}
              </div>
              <button
                type="submit"
                className="min-h-[42px] px-5 py-2 bg-[#0F2342] hover:bg-[#17335E] text-[#22D3EE] text-xs font-semibold rounded-lg cursor-pointer"
              >
                Save Vehicle Level Names
              </button>
            </form>

            <form
>>>>>>> Stashed changes:adama-smart/frontend/src/components/AdminDashboard.tsx
              onSubmit={handleSaveTourismUrl}
              className="p-5 space-y-3"
            >
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Oromia Tourism Website (&ldquo;Visit Oromia&rdquo;)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Shown as a separate &ldquo;Visit Oromia&rdquo; button inside the Oromia Cities menu panel. Leave blank to hide the button. Only <span className="font-mono">https://</span> addresses are accepted.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2 max-w-xl">
                <Input
                  type="url"
                  value={tourismUrlInput}
                  onChange={(e) => {
                    setTourismUrlInput(e.target.value);
                    if (tourismUrlError) setTourismUrlError(null);
                  }}
                  placeholder="https://..."
                  aria-label="Oromia tourism website address"
                  className="flex-1 font-mono"
                />
                <Button
                  variant="dark"
                  type="submit"
                >
                  Save Website
                </Button>
                {data.settings.oromiaTourismUrl && (
                  <Button
                    variant="secondary"
                    type="button"
                    onClick={() => {
                      setTourismUrlInput('');
                      setTourismUrlError(null);
                      void mutate(
                        '/api/admin/settings',
                        'PATCH',
                        { oromiaTourismUrl: '' },
                        'Visit Oromia link cleared. The button is now hidden.'
                      );
                    }}
                  >
                    Hide Button
                  </Button>
                )}
              </div>
              {tourismUrlError && (
                <p className="text-xs font-semibold text-red-700" role="alert">
                  {tourismUrlError}
                </p>
              )}
              {data.settings.oromiaTourismUrl && !tourismUrlError && (
                <p className="text-[11px] text-slate-500">
                  Active link:{' '}
                  <a
                    href={data.settings.oromiaTourismUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-[#1D6BFF] hover:underline"
                  >
                    {data.settings.oromiaTourismUrl}
                  </a>
                </p>
              )}
            </Card>

            <Card
              as="form"
              onSubmit={handleSaveFooterSettings}
              className="p-5 space-y-4"
            >
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Footer Contact, Hours &amp; Social Media Links
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Displayed in the website footer. Any blank field or social link is hidden automatically. Social and map links must start with <span className="font-mono">https://</span>.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <Label className="space-y-1 font-normal">
                  <span className="font-semibold text-slate-700">Station Address</span>
                  <Input
                    type="text"
                    value={footerForm.stationAddress}
                    onChange={(e) => setFooterForm({ ...footerForm, stationAddress: e.target.value })}
                    placeholder="Leave blank to hide"
                    className="w-full"
                  />
                </Label>
                <Label className="space-y-1 font-normal">
                  <span className="font-semibold text-slate-700">Opening Hours</span>
                  <Input
                    type="text"
                    value={footerForm.openingHours}
                    onChange={(e) => setFooterForm({ ...footerForm, openingHours: e.target.value })}
                    placeholder="Leave blank to hide"
                    className="w-full"
                  />
                </Label>
                <Label className="space-y-1 font-normal">
                  <span className="font-semibold text-slate-700">Phone Number</span>
                  <Input
                    type="tel"
                    value={footerForm.emergencyDeskPhone}
                    onChange={(e) => setFooterForm({ ...footerForm, emergencyDeskPhone: e.target.value })}
                    placeholder="Leave blank to hide"
                    className="w-full"
                  />
                </Label>
                <Label className="space-y-1 font-normal">
                  <span className="font-semibold text-slate-700">Contact Email</span>
                  <Input
                    type="email"
                    value={footerForm.contactEmail}
                    onChange={(e) => setFooterForm({ ...footerForm, contactEmail: e.target.value })}
                    placeholder="Leave blank to hide"
                    className="w-full"
                  />
                </Label>
                <Label className="space-y-1 sm:col-span-2 font-normal">
                  <span className="font-semibold text-slate-700">Station Map Link (https://)</span>
                  <Input
                    type="url"
                    value={footerForm.stationMapUrl}
                    onChange={(e) => setFooterForm({ ...footerForm, stationMapUrl: e.target.value })}
                    placeholder="https://maps.google.com/..."
                    className="w-full font-mono"
                  />
                </Label>
                <Label className="space-y-1 font-normal">
                  <span className="font-semibold text-slate-700">Telegram URL (https://)</span>
                  <Input
                    type="url"
                    value={footerForm.telegramUrl}
                    onChange={(e) => setFooterForm({ ...footerForm, telegramUrl: e.target.value })}
                    placeholder="https://t.me/..."
                    className="w-full font-mono"
                  />
                </Label>
                <Label className="space-y-1 font-normal">
                  <span className="font-semibold text-slate-700">Facebook URL (https://)</span>
                  <Input
                    type="url"
                    value={footerForm.facebookUrl}
                    onChange={(e) => setFooterForm({ ...footerForm, facebookUrl: e.target.value })}
                    placeholder="https://facebook.com/..."
                    className="w-full font-mono"
                  />
                </Label>
                <Label className="space-y-1 font-normal">
                  <span className="font-semibold text-slate-700">TikTok URL (https://)</span>
                  <Input
                    type="url"
                    value={footerForm.tiktokUrl}
                    onChange={(e) => setFooterForm({ ...footerForm, tiktokUrl: e.target.value })}
                    placeholder="https://www.tiktok.com/..."
                    className="w-full font-mono"
                  />
                </Label>
                <Label className="space-y-1 font-normal">
                  <span className="font-semibold text-slate-700">YouTube URL (https://)</span>
                  <Input
                    type="url"
                    value={footerForm.youtubeUrl}
                    onChange={(e) => setFooterForm({ ...footerForm, youtubeUrl: e.target.value })}
                    placeholder="https://www.youtube.com/..."
                    className="w-full font-mono"
                  />
                </Label>
              </div>
              {footerFormError && (
                <p className="text-xs font-semibold text-red-700" role="alert">
                  {footerFormError}
                </p>
              )}
              <Button
                variant="dark"
                type="submit"
              >
                Save Contact &amp; Social Links
              </Button>
            </Card>

            {(isSuperAdmin || user.role === 'station_admin') && (
              <Card className="p-5 space-y-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Agency Staff Accounts &amp; Role Management
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Only agency administrators can create or manage staff accounts. Administrators must complete two-step verification when signing in.
                  </p>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    mutate('/api/admin/users', 'POST', userForm, 'Staff account created.');
                    setUserForm({ ...userForm, email: '', username: '', fullName: '', password: '', stationCity: '' });
                  }}
                  className="grid sm:grid-cols-3 lg:grid-cols-7 gap-2"
                >
                  <Input required placeholder="Full Name" value={userForm.fullName} onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })} />
                  <Input placeholder="Username (optional)" value={userForm.username} onChange={(e) => setUserForm({ ...userForm, username: e.target.value })} />
                  <Input required type="email" placeholder="Email" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} />
                  <Input required type="password" minLength={8} placeholder="Password (min 8)" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} />
                  <Select value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value as UserRole })}>
                    <option value="station_employee">Station Employee</option>
                    <option value="station_admin">Station Admin</option>
                    <option value="company_admin">Company Admin</option>
                    <option value="city_police">City Police</option>
                    <option value="traffic_police">Traffic Police</option>
                    <option value="driver">Driver</option>
                    {isSuperAdmin && <option value="super_admin">Super Admin</option>}
                  </Select>
                  <Input
                    placeholder="Station City (optional)"
                    value={userForm.stationCity}
                    onChange={(e) => setUserForm({ ...userForm, stationCity: e.target.value })}
                  />
                  <Button type="submit">Create</Button>
                </form>

                <div className="divide-y divide-slate-100 text-xs">
                  {data.users.map((u) => {
                    const isAdminRole = u.role === 'station_admin' || u.role === 'super_admin';
                    const canToggleStatus = isSuperAdmin || u.role !== 'super_admin';
                    return (
                      <div key={u.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-bold text-slate-900">{u.fullName}</span>
                          <span className="text-slate-500 ml-2 font-mono break-all">
                            {u.username ? `${u.username} · ` : ''}{u.email} · {u.role}
                          </span>
                          {isAdminRole && (
                            <span className="ml-2 text-[11px] font-semibold text-slate-600">
                              {u.totpEnabled ? '2FA Active' : '2FA Setup Pending'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          {isSuperAdmin && isAdminRole && u.totpEnabled && (
                            <Button
                              variant="link"
                              type="button"
                              onClick={() => mutate(`/api/admin/users/${u.id}/reset-2fa`, 'POST', {}, `Two-step verification reset for ${u.email}.`)}
                              className="text-amber-700"
                            >
                              Reset 2FA
                            </Button>
                          )}
                          {canToggleStatus && (
                            <Button
                              variant="link"
                              type="button"
                              onClick={() => mutate(`/api/admin/users/${u.id}/status`, 'PATCH', {}, `Toggled status for ${u.email}.`)}
                            >
                              {u.status}
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}
          </div>
        )}

        {/* AUDIT LOGS */}
        {section === 'audit' && !isCompanyOnly && (
          <Card className="p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-900">Immutable System Audit Trail</h3>
            <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto text-xs">
              {data.auditLogs.map((log) => (
                <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-[#065F46]">{log.action}</span>
                    <span className="mx-1.5 text-slate-300">·</span>
                    <span className="font-semibold text-slate-800">{log.actorName} ({log.actorRole})</span>
                    <p className="text-slate-600">{log.targetType} [{log.targetId}] — {log.details}</p>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">{formatDateTimeEAT(log.createdAt)}</span>
                </div>
              ))}
            </div>
          </Card>
        )}
        {/* ONLINE PAYMENTS, EXIT FEES, TICKETS & REFUNDS */}
        {section === 'payments' && !isCompanyOnly && (
          <div className="space-y-6">
            <AdminExitFeeManager
              token={token}
              language={language}
              settings={data.settings}
              canEditFees={canManageRecords}
            />
            <AdminFinancePanel token={token} />
          </div>
        )}

        {/* PARCEL LOGISTICS & COMPANY DISPATCH */}
        {section === 'parcels' && (
          <LogisticsWorkspace
            mode={isCompanyOnly ? 'company' : 'admin'}
            user={user}
            token={token}
            t={t}
            onOpenParcelTracker={onOpenParcelTracker}
            onRefreshParent={() => {
              loadOverview();
              onRefreshPublic();
            }}
          />
        )}

      </div>

      {/* Driver QR Badge Modal */}
      {qrDriver && (
        <Modal
          role="dialog"
          aria-modal="true"
          aria-label="Driver QR Badge"
        >
          <Card className="w-full max-w-sm shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-[#065F46] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <QrCode className="w-5 h-5 shrink-0" />
                <div>
                  <h3 className="text-sm font-bold leading-tight">Driver QR Gate Badge</h3>
                  <p className="text-[11px] text-emerald-100">Adama Smart Station</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQrDriver(null)}
                aria-label="Close driver QR badge"
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-center">
              <div className="inline-flex flex-col items-center justify-center p-3 border-2 border-emerald-200 rounded-2xl bg-white">
                {qrDriverDataUrl ? (
                  <img
                    src={qrDriverDataUrl}
                    alt={`QR Badge for ${qrDriver.fullName}`}
                    className="w-48 h-48 object-contain"
                  />
                ) : (
                  <div className="w-48 h-48 flex items-center justify-center text-xs text-slate-500">
                    Generating QR code...
                  </div>
                )}
                {qrDriver.badgeCode && (
                  <span className="mt-2 font-mono text-xs font-bold text-[#065F46]">
                    {qrDriver.badgeCode}
                  </span>
                )}
              </div>

              <div className="text-left bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 text-sm">{qrDriver.fullName}</span>
                  <StatusText status={qrDriver.verificationStatus} />
                </div>
                <p className="text-slate-600 font-mono">License: {qrDriver.licenseNumber}</p>
                <p className="text-slate-600">Phone: {qrDriver.phone}</p>
                <p className="text-slate-600">
                  Company: {data.companies.find((c) => c.id === qrDriver.companyId)?.name || '—'}
                </p>
                <p className="text-slate-600 font-mono">
                  Vehicle:{' '}
                  {data.vehicles.find((v) => v.id === qrDriver.assignedVehicleId)?.registrationNumber ||
                    'Not assigned yet'}
                </p>
              </div>

              {qrDriver.verificationStatus !== 'Verified' && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-left">
                  Pending verification: Station Admin must mark this driver <strong>Verified</strong> before the QR badge opens the station gate barrier.
                </p>
              )}

<<<<<<< Updated upstream:adama-smart/frontend/src/features/admin/AdminDashboard.tsx
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <Button
                  variant="secondary"
                  size="lg"
                  type="button"
                  onClick={handleCopyDriverQrPayload}
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedDriverQr ? 'Copied' : 'Copy'}</span>
                </Button>
                <Button
                  type="button"
                  onClick={handleDownloadDriverQrPng}
                  disabled={!qrDriverDataUrl}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PNG</span>
                </Button>
                <Button
                  variant="dark"
                  type="button"
                  onClick={() => window.print()}
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </Button>
              </div>
=======
              {canManageRecords && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleCopyDriverQrPayload();
                      void apiRequest(`/api/admin/drivers/${qrDriver.id}/log-qr-action`, {
                        method: 'POST',
                        token,
                        body: { action: 'COPY_TOKEN' },
                      }).catch(() => {});
                    }}
                    className="min-h-[44px] px-2 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedDriverQr ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleDownloadDriverQrPng();
                      void apiRequest(`/api/admin/drivers/${qrDriver.id}/log-qr-action`, {
                        method: 'POST',
                        token,
                        body: { action: 'DOWNLOAD_PNG' },
                      }).catch(() => {});
                    }}
                    disabled={!qrDriverDataUrl}
                    className="min-h-[40px] px-2 py-2 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void apiRequest(`/api/admin/drivers/${qrDriver.id}/log-qr-action`, {
                        method: 'POST',
                        token,
                        body: { action: 'PRINT' },
                      }).catch(() => {});
                      window.print();
                    }}
                    className="min-h-[40px] px-2 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print</span>
                  </button>
                </div>
              )}
              {canManageRecords && (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiRequest<{ driver: Driver }>(`/api/admin/drivers/${qrDriver.id}/revoke-qr`, {
                      method: 'POST',
                      token,
                      body: { reason: 'Replaced by administrator' },
                    });
                    setQrDriver(res.driver);
                    setFeedback(`Replaced QR badge for ${res.driver.fullName}.`);
                    await loadOverview();
                  }}
                  className="w-full py-2 rounded-lg border border-red-300 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-semibold cursor-pointer"
                >
                  Revoke &amp; Replace Driver QR Badge
                </button>
              )}
>>>>>>> Stashed changes:adama-smart/frontend/src/components/AdminDashboard.tsx
            </div>
          </Card>
        </Modal>
      )}

      {/* Edit Vehicle Modal */}
      {editingVehicle && canManageRecords && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const routeChanged =
                editVehForm.assignedRouteId && editVehForm.assignedRouteId !== (editingVehicle.assignedRouteId || '');
              const body: Record<string, unknown> = {
                vehicleType: editVehForm.vehicleType,
                vehicleLevel: editVehForm.vehicleLevel,
                model: editVehForm.model,
                capacity: Number(editVehForm.capacity),
                insurancePolicy: editVehForm.insurancePolicy,
                assignedRouteId: editVehForm.assignedRouteId,
                driverId: editVehForm.driverId || undefined,
              };
              if (routeChanged) {
                body.reason = editVehForm.routeChangeReason.trim();
                body.effectiveDate = editVehForm.routeChangeEffectiveDate;
              }
              await mutate(
                `/api/admin/vehicles/${editingVehicle.id}`,
                'PATCH',
                body,
                `Updated vehicle ${editingVehicle.registrationNumber}.`
              );
              setEditingVehicle(null);
            }}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Edit Vehicle · <span className="font-mono">{editingVehicle.registrationNumber}</span>
              </h3>
              <button type="button" onClick={() => setEditingVehicle(null)} className="p-1 rounded hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Vehicle Type *</span>
                <select
                  required
                  value={editVehForm.vehicleType}
                  onChange={(e) => setEditVehForm({ ...editVehForm, vehicleType: e.target.value as 'Minibus' | 'Bus' })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Minibus">Minibus</option>
                  <option value="Bus">Bus</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Vehicle Level *</span>
                <select
                  required
                  value={editVehForm.vehicleLevel}
                  onChange={(e) => setEditVehForm({ ...editVehForm, vehicleLevel: Number(e.target.value) as 1 | 2 | 3 })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {VEHICLE_LEVEL_OPTIONS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {getVehicleLevelLabel(lvl, data.settings, language)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Model *</span>
                <input required value={editVehForm.model} onChange={(e) => setEditVehForm({ ...editVehForm, model: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700">Capacity *</span>
                <input required type="number" min={4} max={75} value={editVehForm.capacity} onChange={(e) => setEditVehForm({ ...editVehForm, capacity: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-slate-700">Assigned Route *</span>
                <select
                  required
                  value={editVehForm.assignedRouteId}
                  onChange={(e) => setEditVehForm({ ...editVehForm, assignedRouteId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {data.routes.map((rt) => (
                    <option key={rt.id} value={rt.id}>{rt.name} ({rt.destination})</option>
                  ))}
                </select>
              </label>
            </div>
            {editVehForm.assignedRouteId !== (editingVehicle.assignedRouteId || '') && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
                <p className="font-semibold text-amber-950">Route change detected — reason and effective date are required.</p>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <input
                    required
                    minLength={3}
                    placeholder="Reason for route change"
                    value={editVehForm.routeChangeReason}
                    onChange={(e) => setEditVehForm({ ...editVehForm, routeChangeReason: e.target.value })}
                    className="px-3 py-2 border border-amber-300 rounded-lg bg-white"
                  />
                  <input
                    required
                    type="date"
                    value={editVehForm.routeChangeEffectiveDate}
                    onChange={(e) => setEditVehForm({ ...editVehForm, routeChangeEffectiveDate: e.target.value })}
                    className="px-3 py-2 border border-amber-300 rounded-lg bg-white"
                  />
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingVehicle(null)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 bg-[#4FB3DA] text-[#0F2342] rounded-lg font-semibold cursor-pointer">Save Changes</button>
            </div>
          </form>
        </div>
      )}

      {/* Change Driver Route Modal */}
      {routeChangeDriver && canManageRecords && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await mutate(
                `/api/admin/drivers/${routeChangeDriver.id}/change-route`,
                'POST',
                {
                  newRouteId: routeChangeForm.newRouteId,
                  reason: routeChangeForm.reason.trim(),
                  effectiveDate: routeChangeForm.effectiveDate,
                },
                `Route updated for ${routeChangeDriver.fullName}.`
              );
              setRouteChangeDriver(null);
            }}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Change Route · {routeChangeDriver.fullName}</h3>
              <button type="button" onClick={() => setRouteChangeDriver(null)} className="p-1 rounded hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600">
              Current Route: <strong>{routeChangeDriver.assignedRouteName || 'Unassigned'}</strong>. Only Station/Super Administrators may change a driver&rsquo;s route.
            </p>
            <label className="block space-y-1">
              <span className="font-semibold text-slate-700">New Route *</span>
              <select
                required
                value={routeChangeForm.newRouteId}
                onChange={(e) => setRouteChangeForm({ ...routeChangeForm, newRouteId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {data.routes.map((rt) => (
                  <option key={rt.id} value={rt.id}>{rt.name} ({rt.destination})</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-slate-700">Reason *</span>
              <textarea
                required
                minLength={3}
                rows={2}
                placeholder="Official reason approved by Adama City Transport Agency..."
                value={routeChangeForm.reason}
                onChange={(e) => setRouteChangeForm({ ...routeChangeForm, reason: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-slate-700">Effective Date *</span>
              <input
                required
                type="date"
                value={routeChangeForm.effectiveDate}
                onChange={(e) => setRouteChangeForm({ ...routeChangeForm, effectiveDate: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRouteChangeDriver(null)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 bg-[#4FB3DA] text-[#0F2342] rounded-lg font-semibold cursor-pointer">Save Route Change</button>
            </div>
          </form>
        </div>
      )}

      {/* Driver Route History Modal */}
      {routeHistoryDriver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-2xl text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Route Assignment History · {routeHistoryDriver.fullName}</h3>
              <button type="button" onClick={() => setRouteHistoryDriver(null)} className="p-1 rounded hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {(routeHistoryDriver.routeHistory || []).length === 0 ? (
              <p className="text-slate-500 py-4 text-center">No route changes recorded for this driver yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {(routeHistoryDriver.routeHistory || []).map((rh) => (
                  <div key={rh.id} className="py-3 space-y-1">
                    <p className="font-bold text-slate-900">
                      {rh.oldRouteName} → <span className="text-[#065F46]">{rh.newRouteName}</span>
                    </p>
                    <p className="text-slate-600">Reason: {rh.reason}</p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      Effective: {rh.effectiveDate} · Changed by {rh.changedByName} · {formatDateTimeEAT(rh.changedAt)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Authorized Staff QR Ticket Boarding Scanner */}
      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        token={token}
        onVerified={(_tkt, msg) => {
          setFeedback(msg);
          loadOverview();
          onRefreshPublic();
        }}
      />
    </div>
  );
};
