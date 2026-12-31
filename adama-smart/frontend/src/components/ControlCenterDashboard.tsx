import {
  Activity,
  BarChart3,
  Building2,
  Bus,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Compass,
  Copy,
  CreditCard,
  DoorOpen,
  Download,
  ExternalLink,
  FileWarning,
  Globe,
  Lock,
  MapPin,
  Megaphone,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  QrCode,
  Receipt,
  Route as RouteIcon,
  Search,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { TranslationBundle } from '../i18n/translations';
import {
  apiRequest,
  type ControlCenterBundle,
  type ControlCenterDeparture,
  formatDateTimeEAT,
  formatTimeEAT,
  minutesAgo,
} from '../lib/api';
import { getManagingAgencyName } from '../lib/agency';
import type { Driver, LanguageCode, ReportStatus, StationSettings, UserAccount, VerificationStatus } from '../types';
import { AdminDashboard, type AdminSection } from './AdminDashboard';
import { AdminExitFeeManager } from './AdminExitFeeManager';
import { AdminFinancePanel } from './AdminFinancePanel';
import { AdminNewsManager } from './AdminNewsManager';
import { AdminPaymentReviewPanel } from './AdminPaymentReviewPanel';
import { CityManagementDashboard } from './CityManagementDashboard';
import { LogisticsWorkspace } from './LogisticsWorkspace';
import { StationGateScanner } from './StationGateScanner';
import { StatusText } from './StatusText';

interface ControlCenterDashboardProps {
  user: UserAccount;
  token: string;
  t: TranslationBundle;
  language?: LanguageCode;
  settings?: StationSettings;
  onRefreshPublic: () => void;
  onOpenParcelTracker?: (trackingNumber: string) => void;
}

type ControlSection =
  | 'overview'
  | 'departures'
  | 'gate_access'
  | 'fleet'
  | 'gps'
  | 'incidents'
  | 'stats'
  | 'audit'
  | 'manage_payments'
  | 'manage_parcels'
  | 'manage_news'
  | 'manage_cities'
  | 'manage_companies'
  | 'manage_routes'
  | 'manage_schedules'
  | 'manage_gates'
  | 'manage_tariffs'
  | 'manage_lostfound'
  | 'manage_facilities'
  | 'manage_announcements'
  | 'manage_settings';

const ROLE_TITLES: Record<UserAccount['role'], { title: string; agency: string; summary: string }> = {
  station_admin: {
    title: 'Station Administrator',
    agency: 'Adama City Transport Agency',
    summary: 'Full station operations, fleet/driver registration, gates, schedules & incident triage.',
  },
  station_employee: {
    title: 'Station Employee',
    agency: 'Adama City Transport Agency',
    summary: 'Gate entry/exit checks, payment verification, ticket refunds & station operations.',
  },
  city_police: {
    title: 'City Police Command',
    agency: 'Adama City Police Department',
    summary: 'Criminal & stolen vehicle investigations, GPS & fleet inspection.',
  },
  traffic_police: {
    title: 'Traffic Police Enforcement',
    agency: 'Oromia Traffic Police Unit',
    summary: 'Tariff violation enforcement, road safety incidents, GPS & fleet compliance lookup.',
  },
  super_admin: {
    title: 'Super Administrator',
    agency: 'Central System Governance',
    summary: 'Unrestricted multi-agency oversight, user governance, police & station operations.',
  },
  company_admin: {
    title: 'Company Admin',
    agency: 'Transport Operator',
    summary: 'Company-scoped operations.',
  },
  driver: {
    title: 'Driver',
    agency: 'Transit Operations',
    summary: 'Driver portal.',
  },
  passenger: {
    title: 'Passenger',
    agency: 'Public Portal',
    summary: 'Passenger portal.',
  },
};

export const ControlCenterDashboard: React.FC<ControlCenterDashboardProps> = ({
  user,
  token,
  t,
  language = 'en',
  settings,
  onRefreshPublic,
  onOpenParcelTracker,
}) => {
  const managingAgencyName = getManagingAgencyName(settings, language);
  const [section, setSection] = useState<ControlSection>('overview');
  const [bundle, setBundle] = useState<ControlCenterBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [sidebarExpanded, setSidebarExpanded] = useState(true);

  // Filters & interactive state
  const [fleetTab, setFleetTab] = useState<'buses' | 'drivers'>('buses');
  const [fleetSearch, setFleetSearch] = useState('');
  const [fleetStatusFilter, setFleetStatusFilter] = useState<'all' | 'Verified' | 'flagged'>('all');
  const [departureStatusFilter, setDepartureStatusFilter] = useState<string>('all');
  const [selectedGpsId, setSelectedGpsId] = useState<string | null>(null);
  const [incidentFilter, setIncidentFilter] = useState<'all' | 'complaints' | 'traffic' | 'safety'>('all');
  const [reportNotes, setReportNotes] = useState<Record<string, string>>({});
  const [occupancyDrafts, setOccupancyDrafts] = useState<Record<string, string>>({});

  // Quick registration forms (only active if permissions.canManageFleetAndDrivers)
  const [showFleetForm, setShowFleetForm] = useState(false);
  const [busForm, setBusForm] = useState({
    registrationNumber: '',
    model: '',
    vehicleType: 'Coach Bus',
    vehicleLevel: 2 as 1 | 2 | 3,
    companyId: 'cmp-1',
    capacity: 45,
    insurancePolicy: '',
  });
  const [driverForm, setDriverForm] = useState({
    fullName: '',
    phone: '+251 9',
    licenseNumber: '',
    licenseExpiry: '2028-06-01',
    companyId: 'cmp-1',
    assignedVehicleId: '',
  });
  const [qrDriver, setQrDriver] = useState<Driver | null>(null);
  const [qrDriverDataUrl, setQrDriverDataUrl] = useState('');
  const [copiedDriverQr, setCopiedDriverQr] = useState(false);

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
      // ignore clipboard errors
    }
  }

  const loadControlCenter = useCallback(
    async (_manual = false) => {
      try {
        const res = await apiRequest<ControlCenterBundle>('/api/control-center/summary', { token });
        setBundle(res);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load Adama Smart Station Control Center.');
      } finally {
        setLoading(false);
      }
    },
    [token]
  );

  useEffect(() => {
    loadControlCenter();
    const timer = setInterval(() => loadControlCenter(false), 15_000);
    return () => clearInterval(timer);
  }, [loadControlCenter]);

  async function handleReportUpdate(reportId: string, status: ReportStatus, verifiedByPolice?: boolean) {
    setError(null);
    setFeedback(null);
    try {
      await apiRequest(`/api/reports/${reportId}`, {
        method: 'PATCH',
        token,
        body: {
          status,
          verifiedByPolice,
          note: reportNotes[reportId] || undefined,
          assignedTo: user.fullName,
        },
      });
      setReportNotes((prev) => ({ ...prev, [reportId]: '' }));
      setFeedback('Incident investigation updated and logged.');
      await loadControlCenter(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update report.');
    }
  }

  async function handleFleetMutation(path: string, method: string, body: unknown, msg: string) {
    setError(null);
    setFeedback(null);
    try {
      await apiRequest(path, { method, token, body });
      setFeedback(msg);
      await loadControlCenter(true);
      onRefreshPublic();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fleet operation failed.');
    }
  }

  async function handleUpdateOccupancy(scheduleId: string, totalSeats: number) {
    const raw = occupancyDrafts[scheduleId];
    const count = Number(raw);
    if (raw === undefined || raw === '' || !Number.isInteger(count) || count < 0 || count > totalSeats) {
      setError(`Enter an integer between 0 and ${totalSeats}.`);
      return;
    }
    await handleFleetMutation(
      `/api/trips/${scheduleId}/occupancy`,
      'POST',
      { passengersInside: count },
      `Updated onboard occupancy to ${count}/${totalSeats} (Manually Updated).`
    );
  }

  const chartData = useMemo(() => {
    if (!bundle) return [];
    return bundle.routes.slice(0, 6).map((rt) => {
      const matching = bundle.departures.filter((d) => d.routeId === rt.id);
      const reserved = matching.reduce((acc, s) => acc + s.reservedSeats.length, 0);
      return {
        name: rt.destination,
        Departures: matching.length,
        Passengers: reserved,
      };
    });
  }, [bundle]);

  if (loading && !bundle) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
        Loading Adama Smart Station Control Center...
      </div>
    );
  }

  if (!bundle) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center space-y-3">
        <p className="text-sm font-semibold text-red-800">{error || 'Unable to access Control Center.'}</p>
        <button
          type="button"
          onClick={() => loadControlCenter(true)}
          className="px-4 py-2 bg-red-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const { permissions, stats, buses, drivers, departures, reports, auditLogs } = bundle;
  const roleInfo = ROLE_TITLES[user.role];
  const activeAgencyLabel =
    user.role === 'station_admin' || user.role === 'station_employee' || user.role === 'super_admin'
      ? managingAgencyName
      : roleInfo.agency;

  const primaryNav: { id: ControlSection; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'Command Overview', icon: <Activity className="w-4 h-4" /> },
    { id: 'departures', label: 'Current Departures', icon: <CalendarClock className="w-4 h-4" />, badge: stats.totalDepartures },
    { id: 'fleet', label: 'Buses & Drivers', icon: <Bus className="w-4 h-4" />, badge: stats.totalBuses },
    { id: 'gps', label: 'Live GPS Locations', icon: <Compass className="w-4 h-4" />, badge: stats.gpsTrackedCount },
    { id: 'incidents', label: 'Complaints & Incidents', icon: <FileWarning className="w-4 h-4" />, badge: stats.openComplaintsCount },
    { id: 'stats', label: 'Operational Stats', icon: <BarChart3 className="w-4 h-4" /> },
    ...(permissions.canViewAuditLogs
      ? [{ id: 'audit' as ControlSection, label: 'Audit Trail', icon: <ClipboardList className="w-4 h-4" /> }]
      : []),
  ];

  const stationMgmtNav: { id: ControlSection; label: string; icon: React.ReactNode; adminSection?: AdminSection }[] =
    permissions.canManageSchedulesAndGates
      ? [
          { id: 'manage_news', label: 'News & Fare Notices', icon: <Newspaper className="w-4 h-4" /> },
          ...(user.role === 'station_admin' || user.role === 'super_admin'
            ? [{ id: 'manage_cities' as ControlSection, label: 'City Management', icon: <Globe className="w-4 h-4" /> }]
            : []),
          { id: 'manage_schedules', label: 'Schedules', icon: <CalendarClock className="w-4 h-4" />, adminSection: 'schedules' },
          { id: 'manage_gates', label: 'Gates & QR Boarding', icon: <DoorOpen className="w-4 h-4" />, adminSection: 'gates' },
          { id: 'manage_routes', label: 'Routes', icon: <RouteIcon className="w-4 h-4" />, adminSection: 'routes' },
          { id: 'manage_companies', label: 'Companies', icon: <Building2 className="w-4 h-4" />, adminSection: 'companies' },
          { id: 'manage_tariffs', label: 'Official Tariffs', icon: <Receipt className="w-4 h-4" />, adminSection: 'tariffs' },
          { id: 'manage_facilities', label: 'Facilities', icon: <MapPin className="w-4 h-4" />, adminSection: 'facilities' },
          { id: 'manage_announcements', label: 'Announcements', icon: <Megaphone className="w-4 h-4" />, adminSection: 'announcements' },
          { id: 'manage_settings', label: 'Users & Settings', icon: <Settings className="w-4 h-4" />, adminSection: 'settings' },
        ]
      : user.role === 'station_employee'
      ? [{ id: 'manage_payments', label: 'Payments to review', icon: <CreditCard className="w-4 h-4" /> }]
      : [];

  const activeEmbeddedAdminSection = stationMgmtNav.find((n) => n.id === section)?.adminSection;

  const filteredBuses = buses.filter((b) => {
    const q = fleetSearch.trim().toLowerCase();
    const matchesQ =
      !q ||
      b.registrationNumber.toLowerCase().includes(q) ||
      b.model.toLowerCase().includes(q) ||
      b.companyName.toLowerCase().includes(q) ||
      (b.assignedDriverName || '').toLowerCase().includes(q);
    const matchesStatus =
      fleetStatusFilter === 'all'
        ? true
        : fleetStatusFilter === 'Verified'
        ? b.verificationStatus === 'Verified'
        : b.verificationStatus !== 'Verified';
    return matchesQ && matchesStatus;
  });

  const filteredDrivers = drivers.filter((d) => {
    const q = fleetSearch.trim().toLowerCase();
    const matchesQ =
      !q ||
      d.fullName.toLowerCase().includes(q) ||
      d.licenseNumber.toLowerCase().includes(q) ||
      d.companyName.toLowerCase().includes(q) ||
      (d.assignedVehiclePlate || '').toLowerCase().includes(q);
    const matchesStatus =
      fleetStatusFilter === 'all'
        ? true
        : fleetStatusFilter === 'Verified'
        ? d.verificationStatus === 'Verified'
        : d.verificationStatus !== 'Verified';
    return matchesQ && matchesStatus;
  });

  const filteredDepartures = departures.filter((d) =>
    departureStatusFilter === 'all' ? true : d.status === departureStatusFilter
  );

  const gpsActiveDepartures = departures.filter((d) => Boolean(d.gps));
  const gpsOfflineDepartures = departures.filter((d) => !d.gps);
  const selectedGpsTrip: ControlCenterDeparture | undefined =
    gpsActiveDepartures.find((d) => d.id === selectedGpsId) || gpsActiveDepartures[0];

  const filteredReports = reports.filter((r) => {
    if (incidentFilter === 'complaints') return r.type === 'station_incident' || r.type === 'tariff_violation';
    if (incidentFilter === 'traffic') return r.type === 'tariff_violation';
    if (incidentFilter === 'safety') return r.type === 'stolen_vehicle' || r.type === 'station_incident';
    return true;
  });

  const canActOnReport = (reportType: string) => {
    if (reportType === 'stolen_vehicle') return permissions.canInvestigateStolenVehicles;
    if (reportType === 'tariff_violation') return permissions.canInvestigateTariffViolations;
    return permissions.canTriageStationIncidents;
  };

  // Plot buses relative to Adama Central Station (8.54, 39.27) inside 420x240 radar canvas
  function projectToRadar(lat: number, lng: number) {
    const baseLat = 8.54;
    const baseLng = 39.27;
    const dx = Math.max(-165, Math.min(165, (lng - baseLng) * 140));
    const dy = Math.max(-92, Math.min(92, (baseLat - lat) * 140));
    return { x: 210 + dx, y: 120 + dy };
  }

  return (
    <div className="flex flex-col lg:flex-row gap-6 items-start lg:-ml-8">
      {/* Left Unified Control Center Sidebar (Collapsible / Expandable) */}
      <aside
        className={`w-full shrink-0 bg-white border border-slate-200 lg:border-l-0 rounded-xl lg:rounded-l-none p-2.5 sm:p-3 space-y-3 lg:sticky lg:top-16 transition-[width] duration-200 ease-out ${
          sidebarExpanded ? 'lg:w-72 xl:w-80' : 'lg:w-16'
        }`}
      >
        <div
          className={`border-b border-slate-100 pb-2.5 flex items-start gap-2 ${
            sidebarExpanded ? 'px-2 justify-between' : 'justify-center px-0'
          }`}
        >
          <div className={`space-y-1 min-w-0 ${sidebarExpanded ? 'block' : 'lg:hidden'}`}>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#065F46]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{roleInfo.title}</span>
            </div>
            <p className="text-sm font-bold text-slate-900 truncate">{user.fullName}</p>
            <p className="text-[11px] text-slate-500 truncate">{activeAgencyLabel}</p>
          </div>
          <button
            type="button"
            onClick={() => setSidebarExpanded((prev) => !prev)}
            title={sidebarExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
            aria-label={sidebarExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
            aria-expanded={sidebarExpanded}
            className="hidden lg:inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 hover:text-slate-900 transition-colors shrink-0 cursor-pointer"
          >
            {sidebarExpanded ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav aria-label="Control Center Sections" className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0">
          {primaryNav.map((item) => (
            <button
              key={item.id}
              type="button"
              title={item.label}
              onClick={() => {
                setSection(item.id);
                setError(null);
                setFeedback(null);
              }}
              className={`flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sidebarExpanded ? 'justify-between' : 'lg:justify-center lg:px-0 lg:py-2.5'
              } ${
                section === item.id
                  ? 'bg-[#4FB3DA] text-[#0F2342]'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className="shrink-0">{item.icon}</span>
                <span className={sidebarExpanded ? 'truncate' : 'lg:hidden'}>{item.label}</span>
              </span>
              {typeof item.badge === 'number' && (
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    sidebarExpanded ? 'inline' : 'lg:hidden'
                  } ${
                    section === item.id ? 'text-[#0F2342]/75' : 'text-slate-400'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </nav>

        {stationMgmtNav.length > 0 && (
          <div className="pt-2 border-t border-slate-100 space-y-1">
            <span
              className={`px-3 text-[11px] font-semibold text-slate-400 ${
                sidebarExpanded ? 'block' : 'lg:hidden'
              }`}
            >
              Station Operations
            </span>
            <div className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0">
              {stationMgmtNav.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  onClick={() => {
                    setSection(item.id);
                    setError(null);
                    setFeedback(null);
                  }}
                  className={`flex items-center gap-2.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    sidebarExpanded ? '' : 'lg:justify-center lg:px-0 lg:py-2'
                  } ${
                    section === item.id
                      ? 'bg-slate-900 text-white font-semibold'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="shrink-0">{item.icon}</span>
                  <span className={sidebarExpanded ? 'truncate' : 'lg:hidden'}>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>

      {/* Main Control Center Workspace */}
      <div className="flex-1 w-full space-y-5 min-w-0">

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

        {/* ONLINE BOOKING PAYMENTS, RECEIPT REVIEW, EXIT FEES, TICKETS, DAILY TOTALS & REFUNDS */}
        {section === 'manage_payments' &&
          (permissions.canManageSchedulesAndGates || user.role === 'station_employee') && (
            <div className="space-y-6">
              <AdminPaymentReviewPanel
                token={token}
                userRole={user.role}
                onChanged={() => {
                  onRefreshPublic();
                  loadControlCenter(false);
                }}
              />
              {permissions.canManageSchedulesAndGates && (
                <>
                  <AdminExitFeeManager
                    token={token}
                    language={language}
                    canEditFees={user.role === 'super_admin' || user.role === 'station_admin'}
                  />
                  <AdminFinancePanel token={token} />
                </>
              )}
            </div>
          )}

        {/* PARCEL LOGISTICS & REVENUE OPERATIONS */}
        {section === 'manage_parcels' && permissions.canManageSchedulesAndGates && (
          <LogisticsWorkspace
            mode="admin"
            user={user}
            token={token}
            t={t}
            onOpenParcelTracker={onOpenParcelTracker}
            onRefreshParent={() => {
              onRefreshPublic();
              loadControlCenter(false);
            }}
          />
        )}

        {/* NEWS, ANNOUNCEMENTS & FARE GOVERNANCE STUDIO */}
        {section === 'manage_news' && permissions.canManageSchedulesAndGates && (
          <AdminNewsManager
            user={user}
            token={token}
            t={t}
            language={language}
            onRefreshPublic={() => {
              onRefreshPublic();
              loadControlCenter(false);
            }}
          />
        )}

        {/* CITY MANAGEMENT DASHBOARD (Station Admin & Super Admin Only) */}
        {section === 'manage_cities' &&
          (user.role === 'station_admin' || user.role === 'super_admin') && (
            <CityManagementDashboard
              token={token}
              language={language || 'en'}
              onRefreshPublic={() => {
                onRefreshPublic();
                loadControlCenter(false);
              }}
            />
          )}

        {/* EMBEDDED STATION ADMIN MANAGEMENT SECTIONS */}
        {activeEmbeddedAdminSection && (
          <AdminDashboard
            user={user}
            token={token}
            t={t}
            onRefreshPublic={() => {
              onRefreshPublic();
              loadControlCenter(false);
            }}
            embeddedSection={activeEmbeddedAdminSection}
            onOpenParcelTracker={onOpenParcelTracker}
          />
        )}

        {/* 1. COMMAND OVERVIEW */}
        {section === 'overview' && (
          <div className="space-y-5">
            {/* Operational KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
              {[
                { label: 'Vehicles Inside Station', val: `${stats.insideStationCount}/${stats.totalBuses}`, sub: `${stats.inServiceVehiclesCount} in service · ${stats.gateScansCount} gate scans`, onClick: () => setSection('gate_access') },
                { label: 'Registered Buses', val: `${stats.verifiedBuses}/${stats.totalBuses}`, sub: 'Verified / Total fleet', onClick: () => setSection('fleet') },
                { label: 'Registered Drivers', val: `${stats.verifiedDrivers}/${stats.totalDrivers}`, sub: 'Licensed & QR badged', onClick: () => { setFleetTab('drivers'); setSection('fleet'); } },
                { label: 'Current Departures', val: stats.totalDepartures, sub: `${stats.boardingCount} boarding · ${stats.delayedCount} delayed`, onClick: () => setSection('departures') },
                { label: 'Live GPS Vehicles', val: stats.gpsTrackedCount, sub: `${stats.inTransitCount} trips in transit`, onClick: () => setSection('gps') },
                { label: 'Open Complaints', val: stats.openComplaintsCount, sub: `${stats.trafficIncidentsCount} traffic · ${stats.safetyIncidentsCount} safety`, onClick: () => setSection('incidents') },
                { label: 'QR Boarded / Reserved', val: `${stats.verifiedBoardedPassengers}/${stats.reservedPassengers}`, sub: `${stats.activeQueueWaiting} waiting in queue`, onClick: () => setSection('stats') },
              ].map((kpi) => (
                <button
                  key={kpi.label}
                  type="button"
                  onClick={kpi.onClick}
                  className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-4 transition-colors cursor-pointer"
                >
                  <span className="text-xs text-slate-500 block">{kpi.label}</span>
                  <span className="text-2xl font-bold font-mono text-slate-900 mt-1 block">
                    {kpi.val}
                  </span>
                  <span className="text-[11px] text-slate-500 mt-0.5 block truncate">{kpi.sub}</span>
                </button>
              ))}
            </div>

            {/* Active Role Permission Scope Bar */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">Active Role Permission Scope — {roleInfo.title}</h3>
                <span className="text-xs text-slate-500">{roleInfo.summary}</span>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <span className="text-slate-500 block">Buses, Drivers &amp; Gates</span>
                  <span className={`font-semibold ${permissions.canManageFleetAndDrivers ? 'text-[#065F46]' : 'text-slate-700'}`}>
                    {permissions.canManageFleetAndDrivers ? 'Full Register & Verify' : 'Read-Only Compliance Lookup'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Traffic Violations</span>
                  <span className={`font-semibold ${permissions.canInvestigateTariffViolations ? 'text-[#065F46]' : 'text-slate-600'}`}>
                    {permissions.canInvestigateTariffViolations ? 'Verify & Enforce Tariffs' : 'Read-Only Visibility'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Stolen Vehicles &amp; Safety</span>
                  <span className={`font-semibold ${permissions.canInvestigateStolenVehicles ? 'text-[#065F46]' : 'text-slate-600'}`}>
                    {permissions.canInvestigateStolenVehicles ? 'Police Verify & Investigate' : 'Station Triage / Read-Only'}
                  </span>
                </div>
              </div>
            </div>

            {/* Corridor Demand & Departures */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Corridor Demand &amp; Departures</h3>
                  <p className="text-xs text-slate-500">Reserved passengers vs scheduled departures across Oromia corridors</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSection('stats')}
                  className="text-xs font-semibold text-[#065F46] hover:underline cursor-pointer"
                >
                  Full Analytics
                </button>
              </div>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip />
                    <Bar dataKey="Passengers" fill="#065F46" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Departures" fill="#C2840A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Live GPS + Recent Complaints Snapshot */}
            <div className="grid lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">Vehicles Reporting Live GPS</h3>
                  <button type="button" onClick={() => setSection('gps')} className="text-xs font-semibold text-[#065F46] hover:underline cursor-pointer">
                    View GPS Map
                  </button>
                </div>
                <div className="divide-y divide-slate-100 text-xs tabular-nums">
                  {gpsActiveDepartures.slice(0, 4).map((dep) => (
                    <div key={dep.id} className="px-4 py-3 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-slate-900">{dep.vehicleRegNumber}</span>
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span className="text-slate-700">{dep.routeName}</span>
                        <p className="text-[11px] text-slate-500">Driver: {dep.driverName}</p>
                      </div>
                      <div className="text-right font-mono">
                        <span className="text-[#065F46] font-semibold block">
                          {dep.gps!.lat.toFixed(4)}, {dep.gps!.lng.toFixed(4)}
                        </span>
                        <span className="text-[11px] text-slate-500">{dep.gps!.speedKmh} km/h · {minutesAgo(dep.gps!.updatedAt)}m ago</span>
                      </div>
                    </div>
                  ))}
                  {gpsActiveDepartures.length === 0 && (
                    <p className="p-5 text-slate-500 text-center">No vehicles currently transmitting active road GPS.</p>
                  )}
                </div>
              </div>

              <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">Recent Complaints &amp; Safety Incidents</h3>
                  <button type="button" onClick={() => setSection('incidents')} className="text-xs font-semibold text-[#065F46] hover:underline cursor-pointer">
                    Review All
                  </button>
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {reports.slice(0, 4).map((rep) => (
                    <div key={rep.id} className="px-4 py-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-slate-900">
                          {rep.referenceCode} · {rep.type.replace('_', ' ')}
                        </span>
                        <StatusText status={rep.status} />
                      </div>
                      <p className="text-slate-700 line-clamp-1">{rep.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. CURRENT STATION DEPARTURES */}
        {section === 'departures' && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Current Station Departures &amp; Gate Board</h3>
                <p className="text-xs text-slate-500">
                  Real-time schedule status, assigned driver &amp; bus, verified seat load, and live GPS availability
                </p>
              </div>
              <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
                {(['all', 'Boarding', 'Scheduled', 'In Transit', 'Delayed'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setDepartureStatusFilter(st)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      departureStatusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st === 'all' ? 'All' : st}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-4">Route &amp; Operator</th>
                    <th className="py-2.5 px-3">Bus &amp; Driver</th>
                    <th className="py-2.5 px-3">Gate &amp; Time</th>
                    <th className="py-2.5 px-3">Fare</th>
                    <th className="py-2.5 px-3">Occupancy &amp; Provenance</th>
                    <th className="py-2.5 px-3">GPS</th>
                    <th className="py-2.5 pl-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {filteredDepartures.map((dep) => (
                    <tr key={dep.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4">
                        <span className="font-semibold text-slate-900 block">{dep.routeName}</span>
                        <span className="text-slate-500">{dep.companyName}</span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-mono font-bold text-slate-900 block">{dep.vehicleRegNumber}</span>
                        <span className="text-slate-500">{dep.driverName}</span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-mono font-semibold text-slate-900 block">Gate {dep.gateNumber}</span>
                        <span className="text-slate-500">{formatTimeEAT(dep.departureTime)}</span>
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold text-slate-900">
                        {dep.officialFareEtb} ETB
                      </td>
                      <td className="py-3 px-3 space-y-1">
                        <span className="font-semibold text-slate-800 block">
                          {dep.capacityInfo.passengersInside !== null
                            ? `${dep.capacityInfo.passengersInside}/${dep.totalSeats} inside`
                            : `Not counted (${dep.capacityInfo.reservedCount} res)`}
                          {' · '}
                          {dep.capacityInfo.seatsRemaining} left
                        </span>
                        <span className="text-[11px] text-slate-500 block">
                          {dep.capacityInfo.occupancySourceLabel} · {formatTimeEAT(dep.capacityInfo.lastUpdatedAt)}
                        </span>
                        {permissions.canManageSchedulesAndGates && (
                          <div className="flex items-center gap-1 pt-0.5">
                            <input
                              type="number"
                              min={0}
                              max={dep.totalSeats}
                              value={
                                occupancyDrafts[dep.id] ??
                                (dep.capacityInfo.passengersInside !== null
                                  ? String(dep.capacityInfo.passengersInside)
                                  : '')
                              }
                              onChange={(e) => setOccupancyDrafts((prev) => ({ ...prev, [dep.id]: e.target.value }))}
                              placeholder={`0-${dep.totalSeats}`}
                              className="w-14 px-1.5 py-0.5 text-[11px] font-mono border border-slate-300 rounded"
                            />
                            <button
                              type="button"
                              onClick={() => handleUpdateOccupancy(dep.id, dep.totalSeats)}
                              className="px-2 py-0.5 text-[11px] font-semibold bg-slate-900 text-white rounded cursor-pointer"
                            >
                              Set
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono">
                        {dep.gps ? (
                          <span className="text-[#065F46]">
                            {dep.gps.lat.toFixed(3)}, {dep.gps.lng.toFixed(3)}
                          </span>
                        ) : (
                          <span className="text-slate-400">At terminal</span>
                        )}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <StatusText status={dep.status} />
                      </td>
                    </tr>
                  ))}
                  {filteredDepartures.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        No departures match the selected status filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 2B. AUTOMATIC VEHICLE ENTRY & EXIT GATE ACCESS */}
        {section === 'gate_access' && (
          <StationGateScanner
            token={token}
            canScan={permissions.canManageSchedulesAndGates}
            drivers={drivers}
            vehicles={buses}
            companies={bundle.companies}
            initialLogs={bundle.vehicleGateLogs}
            agencyName={managingAgencyName}
            onRefresh={() => {
              loadControlCenter(true);
              onRefreshPublic();
            }}
          />
        )}

        {/* 3. ALL REGISTERED BUSES & DRIVERS */}
        {section === 'fleet' && (
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Registered Buses &amp; Licensed Drivers</h3>
                  <p className="text-xs text-slate-500">
                    {permissions.canManageFleetAndDrivers
                      ? 'Station Admin permissions: Register, verify, or suspend buses and drivers.'
                      : 'Police Compliance View: Inspect registered plates, insurance, driver licenses, and verification status (read-only).'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setFleetTab('buses')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                        fleetTab === 'buses' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      Buses ({buses.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setFleetTab('drivers')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                        fleetTab === 'drivers' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      Drivers ({drivers.length})
                    </button>
                  </div>

                  {permissions.canManageFleetAndDrivers ? (
                    <button
                      type="button"
                      onClick={() => setShowFleetForm((v) => !v)}
                      className="px-3.5 py-2 bg-[#4FB3DA] text-[#0F2342] text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      {showFleetForm ? 'Hide Form' : fleetTab === 'buses' ? '+ Register Bus' : '+ Register Driver'}
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                      <Lock className="w-3.5 h-3.5" /> Read-only access
                    </span>
                  )}
                </div>
              </div>

              {showFleetForm && permissions.canManageFleetAndDrivers && fleetTab === 'buses' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleFleetMutation('/api/admin/vehicles', 'POST', busForm, 'Bus registered in station fleet.');
                    setBusForm({ ...busForm, registrationNumber: '', model: '', insurancePolicy: '' });
                    setShowFleetForm(false);
                  }}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid sm:grid-cols-3 gap-3"
                >
                  <input required placeholder="Plate (OR-3-...)" value={busForm.registrationNumber} onChange={(e) => setBusForm({ ...busForm, registrationNumber: e.target.value })} className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white" />
                  <input required placeholder="Model (Yutong ZK6122)" value={busForm.model} onChange={(e) => setBusForm({ ...busForm, model: e.target.value })} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white" />
                  <select
                    value={busForm.vehicleType}
                    onChange={(e) => {
                      const vt = e.target.value;
                      setBusForm({
                        ...busForm,
                        vehicleType: vt,
                        capacity: vt === 'Minibus' ? 14 : vt === 'Mid-Bus' ? 28 : 45,
                      });
                    }}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option>Express Coach</option>
                    <option>Coach Bus</option>
                    <option>Mid-Bus</option>
                    <option>Minibus</option>
                  </select>
                  {busForm.vehicleType === 'Minibus' && (
                    <select
                      value={busForm.vehicleLevel}
                      onChange={(e) => setBusForm({ ...busForm, vehicleLevel: Number(e.target.value) as 1 | 2 | 3 })}
                      className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                    >
                      <option value={1}>Minibus Level 1</option>
                      <option value={2}>Minibus Level 2</option>
                      <option value={3}>Minibus Level 3</option>
                    </select>
                  )}
                  <select value={busForm.companyId} onChange={(e) => setBusForm({ ...busForm, companyId: e.target.value })} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white">
                    {bundle.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <input type="number" min={8} max={75} required value={busForm.capacity} onChange={(e) => setBusForm({ ...busForm, capacity: Number(e.target.value) })} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white" placeholder="Seats" />
                  <div className="flex gap-2">
                    <input placeholder="Insurance Policy" value={busForm.insurancePolicy} onChange={(e) => setBusForm({ ...busForm, insurancePolicy: e.target.value })} className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white" />
                    <button type="submit" className="px-4 py-2 bg-[#4FB3DA] text-[#0F2342] text-xs font-semibold rounded-lg cursor-pointer">Save</button>
                  </div>
                </form>
              )}

              {showFleetForm && permissions.canManageFleetAndDrivers && fleetTab === 'drivers' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setError(null);
                    setFeedback(null);
                    try {
                      const res = await apiRequest<{ driver: Driver }>('/api/admin/drivers', {
                        method: 'POST',
                        token,
                        body: driverForm,
                      });
                      setDriverForm({ ...driverForm, fullName: '', licenseNumber: '' });
                      setShowFleetForm(false);
                      setFleetStatusFilter('all');
                      setFeedback(
                        `Driver ${res.driver.fullName} registered! QR Badge ${res.driver.badgeCode || ''} generated.`
                      );
                      setCopiedDriverQr(false);
                      setQrDriver(res.driver);
                      await loadControlCenter();
                      onRefreshPublic();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Driver registration failed.');
                    }
                  }}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid sm:grid-cols-3 gap-3"
                >
                  <input required placeholder="Driver Full Name" value={driverForm.fullName} onChange={(e) => setDriverForm({ ...driverForm, fullName: e.target.value })} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white" />
                  <input required placeholder="Phone" value={driverForm.phone} onChange={(e) => setDriverForm({ ...driverForm, phone: e.target.value })} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white" />
                  <input required placeholder="License # (ET-OR-DL-...)" value={driverForm.licenseNumber} onChange={(e) => setDriverForm({ ...driverForm, licenseNumber: e.target.value })} className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white" />
                  <input type="date" value={driverForm.licenseExpiry} onChange={(e) => setDriverForm({ ...driverForm, licenseExpiry: e.target.value })} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white" />
                  <select value={driverForm.companyId} onChange={(e) => setDriverForm({ ...driverForm, companyId: e.target.value })} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white">
                    {bundle.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <div className="flex gap-2">
                    <select value={driverForm.assignedVehicleId} onChange={(e) => setDriverForm({ ...driverForm, assignedVehicleId: e.target.value })} className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white">
                      <option value="">Assign Bus (Optional)</option>
                      {buses.map((v) => <option key={v.id} value={v.id}>{v.registrationNumber}</option>)}
                    </select>
                    <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0">
                      <QrCode className="w-3.5 h-3.5" />
                      <span>Save &amp; Get QR</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Search & Compliance Filter */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={fleetSearch}
                    onChange={(e) => setFleetSearch(e.target.value)}
                    placeholder={fleetTab === 'buses' ? 'Search plate, model, company, or driver...' : 'Search driver name, license, company, or plate...'}
                    className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {(
                    [
                      ['all', 'All'],
                      ['Verified', 'Verified'],
                      ['flagged', 'Pending / Flagged'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setFleetStatusFilter(k)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                        fleetStatusFilter === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {fleetTab === 'buses' ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2.5 pr-4">Plate &amp; Model</th>
                        <th className="py-2.5 px-3">Transport Company</th>
                        <th className="py-2.5 px-3">Assigned Driver</th>
                        <th className="py-2.5 px-3">Seats &amp; Insurance</th>
                        <th className="py-2.5 px-3">Live GPS</th>
                        <th className="py-2.5 px-3">Status</th>
                        {permissions.canManageFleetAndDrivers && <th className="py-2.5 pl-3 text-right">Action</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {filteredBuses.map((bus) => (
                        <tr key={bus.id} className="hover:bg-slate-50/70">
                          <td className="py-3 pr-4">
                            <span className="font-mono font-bold text-slate-900 block">{bus.registrationNumber}</span>
                            <span className="text-slate-500">
                              {bus.model} · {bus.vehicleType}
                              {bus.vehicleType === 'Minibus' && bus.vehicleLevel ? ` · Level ${bus.vehicleLevel}` : ''} ({bus.year})
                            </span>
                          </td>
                          <td className="py-3 px-3 text-slate-800">{bus.companyName}</td>
                          <td className="py-3 px-3">
                            <span className="font-medium text-slate-900 block">{bus.assignedDriverName || 'Unassigned'}</span>
                            {bus.assignedDriverLicense && (
                              <span className="font-mono text-slate-500">{bus.assignedDriverLicense}</span>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <span className="font-mono text-slate-900 block">{bus.capacity} seats</span>
                            <span className="text-slate-500">{bus.insurancePolicy} · Exp {bus.insuranceExpiry}</span>
                          </td>
                          <td className="py-3 px-3 font-mono">
                            {bus.gps ? (
                              <span className="text-[#065F46]">
                                {bus.gps.lat.toFixed(4)}, {bus.gps.lng.toFixed(4)}
                              </span>
                            ) : (
                              <span className="text-slate-400">Unavailable</span>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <StatusText status={bus.verificationStatus} />
                            <span className="block text-[11px] text-slate-500 mt-0.5">
                              {bus.stationPresenceStatus || 'Outside Station'}
                            </span>
                          </td>
                          {permissions.canManageFleetAndDrivers && (
                            <td className="py-3 pl-3 text-right space-x-2 whitespace-nowrap">
                              {(['Verified', 'Suspended'] as VerificationStatus[]).map((st) => (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={() =>
                                    handleFleetMutation(
                                      `/api/admin/vehicles/${bus.id}/verify`,
                                      'PATCH',
                                      { verificationStatus: st },
                                      `Bus ${bus.registrationNumber} updated to ${st}.`
                                    )
                                  }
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
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2.5 pr-4">Driver Name &amp; Contact</th>
                        <th className="py-2.5 px-3">License &amp; QR Badge</th>
                        <th className="py-2.5 px-3">Company</th>
                        <th className="py-2.5 px-3">Assigned Bus</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 pl-3 text-right">QR / Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {filteredDrivers.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                            <p className="font-semibold text-slate-700">
                              No drivers match this filter{fleetSearch.trim() ? ` for "${fleetSearch.trim()}"` : ''}.
                            </p>
                            {fleetStatusFilter !== 'all' && (
                              <button
                                type="button"
                                onClick={() => setFleetStatusFilter('all')}
                                className="mt-2 inline-flex items-center px-3 py-1.5 rounded-lg bg-[#4FB3DA] text-[#0F2342] text-xs font-semibold cursor-pointer"
                              >
                                Show All Drivers ({drivers.length})
                              </button>
                            )}
                          </td>
                        </tr>
                      ) : (
                        filteredDrivers.map((drv) => (
                          <tr key={drv.id} className="hover:bg-slate-50/70">
                            <td className="py-3 pr-4">
                              <span className="font-bold text-slate-900 block">{drv.fullName}</span>
                              <span className="font-mono text-slate-500">{drv.phone}</span>
                            </td>
                            <td className="py-3 px-3">
                              <span className="font-mono font-semibold text-slate-900 block">{drv.licenseNumber}</span>
                              <span className="font-mono text-[11px] text-[#065F46]">
                                {drv.badgeCode ? `Badge ${drv.badgeCode}` : `Expires ${drv.licenseExpiry}`}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-slate-800">{drv.companyName}</td>
                            <td className="py-3 px-3 font-mono font-semibold text-slate-900">
                              {drv.assignedVehiclePlate || 'Unassigned'}
                            </td>
                            <td className="py-3 px-3">
                              <StatusText status={drv.verificationStatus} />
                            </td>
                            <td className="py-3 pl-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCopiedDriverQr(false);
                                    setQrDriver(drv);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#065F46]/40 bg-emerald-50 text-[#065F46] hover:bg-emerald-100 text-[11px] font-semibold cursor-pointer"
                                >
                                  <QrCode className="w-3 h-3" />
                                  <span>View QR</span>
                                </button>
                                {permissions.canManageFleetAndDrivers &&
                                  (['Verified', 'Suspended'] as VerificationStatus[]).map((st) => (
                                    <button
                                      key={st}
                                      type="button"
                                      onClick={async () => {
                                        setError(null);
                                        setFeedback(null);
                                        try {
                                          const res = await apiRequest<{ driver: Driver }>(
                                            `/api/admin/drivers/${drv.id}/verify`,
                                            {
                                              method: 'PATCH',
                                              token,
                                              body: { verificationStatus: st },
                                            }
                                          );
                                          setFeedback(`Driver ${drv.fullName} updated to ${st}.`);
                                          if (qrDriver?.id === drv.id) setQrDriver(res.driver);
                                          await loadControlCenter();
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
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 4. LIVE VEHICLE GPS LOCATIONS */}
        {section === 'gps' && (
          <div className="space-y-5">
            <div className="grid lg:grid-cols-12 gap-5 items-start">
              {/* Corridor GPS Radar Plot */}
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Oromia Transit GPS Telemetry Map</h3>
                    <p className="text-xs text-slate-500">
                      Plots vehicles actively transmitting GPS relative to Adama Central Station (8.540°N, 39.270°E)
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#065F46] tabular-nums">
                    {gpsActiveDepartures.length} active GPS
                  </span>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-950 p-3 overflow-hidden">
                  <svg viewBox="0 0 420 240" className="w-full h-auto block" role="img" aria-label="Adama Corridor Vehicle GPS Schematic">
                    <defs>
                      <pattern id="gpsGrid" width="30" height="30" patternUnits="userSpaceOnUse">
                        <path d="M 30 0 L 0 0 0 30" fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="1" />
                      </pattern>
                    </defs>
                    <rect width="420" height="240" fill="url(#gpsGrid)" />
                    {/* Highway Axes */}
                    <line x1="210" y1="120" x2="115" y2="55" stroke="rgba(16,185,129,0.3)" strokeWidth="1.5" strokeDasharray="4 4" />
                    <line x1="210" y1="120" x2="100" y2="195" stroke="rgba(16,185,129,0.3)" strokeWidth="1.5" strokeDasharray="4 4" />
                    <line x1="210" y1="120" x2="365" y2="48" stroke="rgba(16,185,129,0.3)" strokeWidth="1.5" strokeDasharray="4 4" />
                    <line x1="210" y1="120" x2="345" y2="185" stroke="rgba(16,185,129,0.3)" strokeWidth="1.5" strokeDasharray="4 4" />
                    <circle cx="210" cy="120" r="55" fill="none" stroke="rgba(148,163,184,0.18)" strokeWidth="1" />
                    <circle cx="210" cy="120" r="105" fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="1" />

                    {/* Corridor labels */}
                    <text x="58" y="46" fill="#94A3B8" fontSize="9" fontFamily="monospace">Addis Ababa (NW)</text>
                    <text x="34" y="214" fill="#94A3B8" fontSize="9" fontFamily="monospace">Ziway / Hawassa (S)</text>
                    <text x="305" y="38" fill="#94A3B8" fontSize="9" fontFamily="monospace">Metehara / Chiro (NE)</text>
                    <text x="295" y="205" fill="#94A3B8" fontSize="9" fontFamily="monospace">Bale / Arsi (SE)</text>

                    {/* Adama Hub */}
                    <rect x="203" y="113" width="14" height="14" rx="3" fill="#065F46" stroke="#34D399" strokeWidth="1.5" />
                    <text x="210" y="140" textAnchor="middle" fill="#E2E8F0" fontSize="9.5" fontWeight="bold">ADAMA HUB</text>

                    {/* Live GPS Buses */}
                    {gpsActiveDepartures.map((dep) => {
                      const pt = projectToRadar(dep.gps!.lat, dep.gps!.lng);
                      const isSel = selectedGpsTrip?.id === dep.id;
                      return (
                        <g
                          key={dep.id}
                          onClick={() => setSelectedGpsId(dep.id)}
                          className="cursor-pointer"
                        >
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={isSel ? 9 : 6.5}
                            fill={dep.status === 'Delayed' ? '#D97706' : '#10B981'}
                            stroke="#FFFFFF"
                            strokeWidth={isSel ? 2.5 : 1.5}
                          />
                          <text
                            x={pt.x}
                            y={pt.y - 11}
                            textAnchor="middle"
                            fill="#F8FAFC"
                            fontSize="9"
                            fontFamily="monospace"
                          >
                            {dep.vehicleRegNumber}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>

              {/* Selected Vehicle GPS Inspector */}
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <h3 className="text-base font-bold text-slate-900">Selected Telemetry</h3>
                {selectedGpsTrip && selectedGpsTrip.gps ? (
                  <div className="space-y-3 text-xs tabular-nums">
                    <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
                      <div>
                        <span className="font-mono text-base font-bold text-slate-900 block">
                          {selectedGpsTrip.vehicleRegNumber}
                        </span>
                        <span className="text-slate-600">{selectedGpsTrip.routeName}</span>
                      </div>
                      <StatusText status={selectedGpsTrip.status} />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <span className="text-slate-500 block">Coordinates</span>
                        <span className="font-mono font-bold text-[#065F46]">
                          {selectedGpsTrip.gps.lat.toFixed(5)}, {selectedGpsTrip.gps.lng.toFixed(5)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Speed &amp; Freshness</span>
                        <span className="font-mono font-bold text-slate-900">
                          {selectedGpsTrip.gps.speedKmh} km/h · {minutesAgo(selectedGpsTrip.gps.updatedAt)}m ago
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Driver</span>
                        <span className="font-semibold text-slate-900">{selectedGpsTrip.driverName}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Operator</span>
                        <span className="font-semibold text-slate-900">{selectedGpsTrip.companyName}</span>
                      </div>
                    </div>
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${selectedGpsTrip.gps.lat}&mlon=${selectedGpsTrip.gps.lng}#map=13/${selectedGpsTrip.gps.lat}/${selectedGpsTrip.gps.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#4FB3DA] text-[#0F2342] font-semibold rounded-lg"
                    >
                      <span>Open Live Coordinates on Map</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    No active road GPS feeds at this moment. Buses begin transmitting coordinates once marked In Transit.
                  </p>
                )}

                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <span className="text-xs font-semibold text-slate-700 block">
                    Vehicles At Terminal / GPS Unavailable ({gpsOfflineDepartures.length})
                  </span>
                  <div className="space-y-1.5 text-xs max-h-40 overflow-y-auto">
                    {gpsOfflineDepartures.map((d) => (
                      <div key={d.id} className="flex items-center justify-between text-slate-600">
                        <span className="font-mono font-semibold text-slate-800">{d.vehicleRegNumber}</span>
                        <span>{d.routeName} · {d.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 6. PASSENGER COMPLAINTS, TRAFFIC & SAFETY INCIDENTS */}
        {section === 'incidents' && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Passenger Complaints, Traffic &amp; Safety Incidents</h3>
                <p className="text-xs text-slate-500">
                  Role enforcement: Traffic Police handles fare/tariff violations; City Police handles stolen vehicles &amp; security; Station Admin triages station complaints.
                </p>
              </div>
              <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    ['all', `All (${reports.length})`],
                    ['complaints', 'Passenger Complaints'],
                    ['traffic', 'Traffic / Tariff'],
                    ['safety', 'Safety / Stolen Vehicles'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setIncidentFilter(k)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                      incidentFilter === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-slate-200">
              {filteredReports.map((rep) => {
                const editable = canActOnReport(rep.type);
                const categoryLabel =
                  rep.type === 'tariff_violation'
                    ? 'Traffic · Tariff Overcharging'
                    : rep.type === 'stolen_vehicle'
                    ? 'Safety · Stolen Vehicle'
                    : 'Passenger Complaint · Station Incident';
                return (
                  <div key={rep.id} className="py-4 first:pt-1 last:pb-1 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-slate-900">{rep.referenceCode}</span>
                        <span className="text-slate-500">· {categoryLabel}</span>
                        {rep.verifiedByPolice && (
                          <span className="font-semibold text-[#065F46]">· Police Verified</span>
                        )}
                      </div>
                      <StatusText status={rep.status} />
                    </div>

                    <p className="text-sm text-slate-800">{rep.description}</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      Plate: <span className="font-mono font-semibold text-slate-800">{rep.vehicleRegNumber || 'N/A'}</span>
                      {rep.driverName ? ` · Driver: ${rep.driverName}` : ''}
                      {rep.destination || rep.routeName ? ` · Destination: ${rep.destination || rep.routeName}` : ''}
                      {` · Reporter: ${rep.reporterName} (${rep.reporterContact})`}
                      {rep.chargedFareEtb ? ` · Charged ${rep.chargedFareEtb} vs Official ${rep.expectedFareEtb ?? '?'} ETB` : ''}
                    </p>

                    {rep.investigationNotes.length > 0 && (
                      <div className="text-xs text-slate-600 space-y-1 pt-1">
                        {rep.investigationNotes.map((n, i) => (
                          <p key={i}>
                            <span className="font-semibold text-slate-800">{n.author} ({n.role.replace('_', ' ')}):</span> {n.note}
                          </p>
                        ))}
                      </div>
                    )}

                    {editable ? (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <input
                          type="text"
                          value={reportNotes[rep.id] || ''}
                          onChange={(e) => setReportNotes((prev) => ({ ...prev, [rep.id]: e.target.value }))}
                          placeholder="Add officer or station investigation note..."
                          className="flex-1 min-w-[200px] px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                        />
                        {permissions.canVerifyPoliceReports && (
                          <button
                            type="button"
                            onClick={() => handleReportUpdate(rep.id, 'Verified', true)}
                            className="px-3 py-1.5 text-xs font-semibold bg-[#4FB3DA] text-[#0F2342] rounded-lg cursor-pointer"
                          >
                            Verify
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            handleReportUpdate(
                              rep.id,
                              'Investigating',
                              permissions.canVerifyPoliceReports ? true : undefined
                            )
                          }
                          className="px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-lg cursor-pointer"
                        >
                          Investigate
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReportUpdate(rep.id, 'Resolved', rep.verifiedByPolice)}
                          className="px-3 py-1.5 text-xs font-semibold border border-slate-300 text-slate-800 rounded-lg cursor-pointer"
                        >
                          Resolve
                        </button>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                        <Lock className="w-3 h-3" />
                        <span>
                          Read-only for {roleInfo.title} — handled by{' '}
                          {rep.type === 'stolen_vehicle' ? 'City Police' : 'Traffic Police'}.
                        </span>
                      </p>
                    )}
                  </div>
                );
              })}
              {filteredReports.length === 0 && (
                <p className="py-8 text-center text-xs text-slate-500">No complaints or incidents match this filter.</p>
              )}
            </div>
          </div>
        )}

        {/* 7. STATION OPERATIONAL STATISTICS */}
        {section === 'stats' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
              {[
                { label: 'Total Departures', val: stats.totalDepartures },
                { label: 'Reserved Passengers', val: stats.reservedPassengers },
                { label: 'Verified QR Boarded', val: stats.verifiedBoardedPassengers },
                { label: 'Delayed Buses', val: stats.delayedCount },
                { label: 'Verified Buses', val: `${stats.verifiedBuses}/${stats.totalBuses}` },
                { label: 'Verified Drivers', val: `${stats.verifiedDrivers}/${stats.totalDrivers}` },
                { label: 'Complaints & Incidents', val: reports.length },
              ].map((m) => (
                <div key={m.label} className="bg-white border border-slate-200 rounded-xl p-4">
                  <span className="text-xs text-slate-500 block">{m.label}</span>
                  <span className="text-2xl font-bold font-mono text-slate-900 mt-1 block">{m.val}</span>
                </div>
              ))}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-base font-bold text-slate-900">Passenger Volume &amp; Departures by Destination</h3>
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
            </div>

            <div className="grid md:grid-cols-3 gap-4 text-xs tabular-nums">
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                <h4 className="font-bold text-slate-900">Popular Corridors</h4>
                <div className="divide-y divide-slate-100">
                  {[...chartData]
                    .sort((a, b) => b.Passengers - a.Passengers)
                    .map((c, idx) => (
                      <div key={c.name} className="py-2 flex justify-between">
                        <span>{idx + 1}. {c.name}</span>
                        <span className="font-mono font-bold text-[#065F46]">{c.Passengers} pax</span>
                      </div>
                    ))}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                <h4 className="font-bold text-slate-900">Delayed Departures ({stats.delayedCount})</h4>
                {departures.filter((d) => d.status === 'Delayed').length === 0 ? (
                  <p className="text-slate-500">All scheduled buses are currently on schedule.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {departures
                      .filter((d) => d.status === 'Delayed')
                      .map((d) => (
                        <div key={d.id} className="py-2">
                          <span className="font-semibold text-slate-900 block">{d.routeName}</span>
                          <span className="font-mono text-slate-500">{d.vehicleRegNumber} · Gate {d.gateNumber}</span>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                <h4 className="font-bold text-slate-900">Incident &amp; Safety Breakdown</h4>
                <div className="space-y-1.5 text-slate-700">
                  <div className="flex justify-between"><span>Tariff Violations</span><span className="font-mono font-bold">{stats.trafficIncidentsCount}</span></div>
                  <div className="flex justify-between"><span>Stolen Vehicle Cases</span><span className="font-mono font-bold">{reports.filter((r) => r.type === 'stolen_vehicle').length}</span></div>
                  <div className="flex justify-between"><span>Station Incidents</span><span className="font-mono font-bold">{reports.filter((r) => r.type === 'station_incident').length}</span></div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 8. AUDIT TRAIL */}
        {section === 'audit' && permissions.canViewAuditLogs && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-900">Multi-Agency Audit Trail</h3>
            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto text-xs">
              {auditLogs.map((log) => (
                <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-[#065F46]">{log.action}</span>
                    <span className="mx-1.5 text-slate-300">·</span>
                    <span className="font-semibold text-slate-800">{log.actorName} ({log.actorRole.replace('_', ' ')})</span>
                    <p className="text-slate-600">{log.targetType} [{log.targetId}] — {log.details}</p>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">{formatDateTimeEAT(log.createdAt)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Driver QR Gate Badge Modal */}
      {qrDriver && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Driver QR Gate Badge"
        >
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden">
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
                  Company: {bundle.companies.find((c) => c.id === qrDriver.companyId)?.name || '—'}
                </p>
                <p className="text-slate-600 font-mono">
                  Vehicle:{' '}
                  {buses.find((v) => v.id === qrDriver.assignedVehicleId)?.registrationNumber ||
                    'Not assigned yet'}
                </p>
              </div>

              {qrDriver.verificationStatus !== 'Verified' && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-left">
                  Pending verification: Click <strong>Verified</strong> on this driver before scanning at the station gate.
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={handleCopyDriverQrPayload}
                  className="min-h-[44px] px-2 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedDriverQr ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadDriverQrPng}
                  disabled={!qrDriverDataUrl}
                  className="min-h-[40px] px-2 py-2 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="min-h-[40px] px-2 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
