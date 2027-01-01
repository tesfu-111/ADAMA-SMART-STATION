import {
  ArrowDownLeft,
  ArrowUpRight,
  Bus,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  MapPin,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  TrendingUp,
  WifiOff,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useMemo, useState } from 'react';
import {
  Button,
  Card,
  Input,
  Label,
  Select,
  StatusText,
  TabButton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';
import type { TranslationBundle } from '@/i18n/translations';
import {
  formatDateTimeEAT,
  formatTimeEAT,
  minutesAgo,
  type PublicAvailableVehicle,
  type PublicScheduleView,
  type PublicStationBundle,
<<<<<<< Updated upstream:adama-smart/frontend/src/features/departures/CheckFromHomeDashboard.tsx
} from '@/lib/api';
import type { LanguageCode } from '@/types';
import { CityStationMap } from '@/features/station-map/CityStationMap';
=======
} from '../lib/api';
import { formatVehicleTypeAndLevel } from '../lib/vehicleLevels';
import type { LanguageCode } from '../types';
import { CityStationMap } from './CityStationMap';
import { StatusText } from './StatusText';
>>>>>>> Stashed changes:adama-smart/frontend/src/components/CheckFromHomeDashboard.tsx

export type LiveConnectionState = 'live' | 'connecting' | 'delayed';

interface CheckFromHomeDashboardProps {
  station: PublicStationBundle;
  t: TranslationBundle;
  language?: LanguageCode;
  liveState: LiveConnectionState;
  lastSyncedAt: string;
  initialDestination?: string;
  onManualRefresh: () => void;
  onSelectSchedule: (schedule: PublicScheduleView) => void;
}

type VehicleClassFilter = 'all' | 'minibus' | 'bus';
type MinibusLevelFilter = 'all' | '1' | '2' | '3';
type CityScopeFilter = 'all' | 'oromia' | 'addis' | 'hawassa';

function classifyCityScope(destination?: string): 'oromia' | 'addis' | 'hawassa' | 'other' {
  const norm = (destination || '').trim().toLowerCase();
  if (!norm) return 'other';
  if (norm === 'addis ababa' || norm === 'finfinnee' || norm.includes('addis')) {
    return 'addis';
  }
  if (norm === 'hawassa' || norm.includes('hawassa')) {
    return 'hawassa';
  }
  const oromiaCities = [
    'bishoftu',
    'modjo',
    'mojo',
    'asella',
    'assela',
    'ziway',
    'batu',
    'meki',
    'shashemene',
    'jimma',
    'bale robe',
    'robe',
    'goba',
    'nekemte',
    'ambo',
    'chiro',
    'metehara',
    'weliso',
    'wolkite',
    'dodola',
    'bekoji',
    'dera',
  ];
  if (oromiaCities.some((c) => norm.includes(c))) {
    return 'oromia';
  }
  return 'other';
}

function getScopeLabel(scope: 'oromia' | 'addis' | 'hawassa' | 'other'): string {
  if (scope === 'addis') return 'Addis Ababa';
  if (scope === 'hawassa') return 'Hawassa';
  if (scope === 'oromia') return 'Oromia';
  return 'Regional';
}

export const CheckFromHomeDashboard: React.FC<CheckFromHomeDashboardProps> = ({
  station,
  t,
  language = 'en',
  liveState,
  lastSyncedAt,
  initialDestination = '',
  onManualRefresh,
  onSelectSchedule,
}) => {
  const [departureStation, setDepartureStation] = useState('Adama Smart Station');
  const cityScope: CityScopeFilter = 'all';
  const [destinationInput, setDestinationInput] = useState(initialDestination);
  const [vehicleClass, setVehicleClass] = useState<VehicleClassFilter>('all');
  const [minibusLevelFilter, setMinibusLevelFilter] = useState<MinibusLevelFilter>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [privacySafeIds, setPrivacySafeIds] = useState(false);

  const summary = station.trafficSummary;

  const destinationSuggestions = useMemo(() => {
    const allowed: Array<{ destination: string; scope: 'oromia' | 'addis' | 'hawassa' | 'other' }> = [];
    const seen = new Set<string>();
    const addCity = (cityName?: string) => {
      const cleaned = cityName?.trim();
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) return;
      const scope = classifyCityScope(cleaned);
      if (cityScope !== 'all' && scope !== cityScope) return;
      seen.add(key);
      allowed.push({ destination: cleaned, scope });
    };
    station.routes.forEach((r) => {
      addCity(r.destination);
      r.intermediateStops?.forEach((st) => addCity(st));
    });
    summary.destinationBreakdown.forEach((d) => addCity(d.destination));
    return allowed.sort((a, b) => a.destination.localeCompare(b.destination));
  }, [station.routes, summary.destinationBreakdown, cityScope]);

  const scopedDestinationBreakdown = useMemo(() => {
    return summary.destinationBreakdown.filter((dest) => {
      const scope = classifyCityScope(dest.destination);
      if (cityScope !== 'all' && scope !== cityScope) return false;
      return true;
    });
  }, [summary.destinationBreakdown, cityScope]);

  const filteredAvailableVehicles = useMemo(() => {
    const q = destinationInput.trim().toLowerCase();
    return (station.availableVehicles || []).filter((av) => {
      const scope = classifyCityScope(av.destination);
      if (cityScope !== 'all' && scope !== cityScope) return false;
      if (vehicleClass === 'minibus' && av.vehicleType !== 'Minibus') return false;
      if (vehicleClass === 'bus' && av.vehicleType === 'Minibus') return false;
      if (minibusLevelFilter !== 'all') {
        if (String(av.vehicleLevel || 2) !== minibusLevelFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        av.destination.toLowerCase().includes(q) ||
        av.routeName.toLowerCase().includes(q) ||
        av.companyName.toLowerCase().includes(q) ||
        av.registrationNumber.toLowerCase().includes(q) ||
        av.publicVehicleRef.toLowerCase().includes(q)
      );
    });
  }, [station.availableVehicles, destinationInput, vehicleClass, minibusLevelFilter, cityScope]);

  const groupedAvailableByDestination = useMemo(() => {
    const groups = new Map<
      string,
      {
        destination: string;
        region?: string;
        distanceKm?: number;
        estimatedDurationMin?: number;
        startingFareEtb: number;
        minibusCount: number;
        busCount: number;
        vehicles: PublicAvailableVehicle[];
      }
    >();

    for (const av of filteredAvailableVehicles) {
      let grp = groups.get(av.destination);
      if (!grp) {
        const destMeta = summary.destinationBreakdown.find(
          (d) => d.destination.toLowerCase() === av.destination.toLowerCase()
        );
        grp = {
          destination: av.destination,
          region: av.region || destMeta?.region,
          distanceKm: av.distanceKm ?? destMeta?.distanceKm,
          estimatedDurationMin: av.estimatedDurationMin ?? destMeta?.estimatedDurationMin,
          startingFareEtb: destMeta?.startingFareEtb ?? av.officialFareEtb,
          minibusCount: 0,
          busCount: 0,
          vehicles: [],
        };
        groups.set(av.destination, grp);
      }
      if (av.officialFareEtb < grp.startingFareEtb) {
        grp.startingFareEtb = av.officialFareEtb;
      }
      if (av.vehicleType === 'Minibus') grp.minibusCount += 1;
      else grp.busCount += 1;
      grp.vehicles.push(av);
    }

    return Array.from(groups.values()).sort(
      (a, b) =>
        b.minibusCount - a.minibusCount ||
        b.vehicles.length - a.vehicles.length ||
        a.destination.localeCompare(b.destination)
    );
  }, [filteredAvailableVehicles, summary.destinationBreakdown]);

  function openAvailableVehicleModal(av: PublicAvailableVehicle) {
    const matched =
      station.schedules.find((s) => s.id === av.scheduleId) ||
      station.schedules.find((s) => s.id === `auto-veh-${av.vehicleId}`) ||
      station.schedules.find((s) => s.vehicleId === av.vehicleId);
    if (matched) {
      onSelectSchedule(matched);
    }
  }

  const filteredVehicles = useMemo(() => {
    const q = destinationInput.trim().toLowerCase();
    return station.schedules.filter((sch) => {
      const scope = classifyCityScope(sch.route?.destination);
      if (cityScope !== 'all' && scope !== cityScope) return false;

      const type = sch.vehicle?.vehicleType;
      if (vehicleClass === 'minibus' && type !== 'Minibus') return false;
      if (vehicleClass === 'bus' && type === 'Minibus') return false;
      if (minibusLevelFilter !== 'all') {
        if (String(sch.vehicle?.vehicleLevel || 2) !== minibusLevelFilter) {
          return false;
        }
      }

      const pubStatus = sch.capacityInfo?.publicStatus || sch.status;
      if (statusFilter !== 'all' && pubStatus !== statusFilter) return false;

      if (!q) return true;
      return (
        sch.route?.destination.toLowerCase().includes(q) ||
        sch.route?.name.toLowerCase().includes(q) ||
        sch.route?.intermediateStops?.some((st) => st.toLowerCase().includes(q)) ||
        sch.company?.name.toLowerCase().includes(q) ||
        sch.vehicle?.registrationNumber.toLowerCase().includes(q) ||
        sch.vehicle?.publicVehicleRef?.toLowerCase().includes(q)
      );
    });
  }, [station.schedules, destinationInput, vehicleClass, minibusLevelFilter, statusFilter, cityScope]);

  const minibusCountMatched = filteredVehicles.filter(
    (s) => s.vehicle?.vehicleType === 'Minibus'
  ).length;
  const busCountMatched = filteredVehicles.length - minibusCountMatched;

  const selectedCityMatch = useMemo(() => {
    const q = destinationInput.trim().toLowerCase();
    if (!q) return null;
    const summaryRow = scopedDestinationBreakdown.find(
      (d) => d.destination.toLowerCase() === q
    );
    if (!summaryRow) return null;
    const citySchedules = station.schedules.filter(
      (s) => s.route?.destination.toLowerCase() === q
    );
    const cityMinibuses = citySchedules.filter(
      (s) => s.vehicle?.vehicleType === 'Minibus'
    );
    const cityMinibusesInsideNow = cityMinibuses.filter(
      (s) => s.vehicle?.stationPresenceStatus === 'Inside Station'
    ).length;
    const preferredSchedule =
      cityMinibuses.find(
        (s) =>
          s.vehicle?.stationPresenceStatus === 'Inside Station' &&
          s.capacityInfo?.isOperating
      ) ||
      cityMinibuses[0] ||
      citySchedules.find(
        (s) => s.vehicle?.stationPresenceStatus === 'Inside Station'
      ) ||
      citySchedules[0] ||
      null;

    const matchedRoute = station.routes.find((r) => r.destination.toLowerCase() === q);
    const minibusLevelTariffs = matchedRoute
      ? station.tariffs
          .filter((trf) => trf.routeId === matchedRoute.id && trf.vehicleType === 'Minibus' && trf.vehicleLevel)
          .sort((a, b) => (a.vehicleLevel || 0) - (b.vehicleLevel || 0))
      : [];

    return {
      summaryRow,
      matchedRoute,
      minibusLevelTariffs,
      citySchedules,
      cityMinibusesInsideNow,
      preferredSchedule,
    };
  }, [destinationInput, scopedDestinationBreakdown, station.schedules, station.routes, station.tariffs]);

  return (
    <div className="space-y-6">
      {/* Live Real-Time Sync Status & Degraded Warning Banner */}
      <div
        className={`rounded-2xl border px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          liveState === 'delayed'
            ? 'bg-amber-50 border-amber-300 text-amber-950'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          {liveState === 'live' ? (
            <span className="inline-flex items-center gap-2 text-xs font-bold text-[#065F46] shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
              <span>LIVE AUTO-UPDATES ACTIVE</span>
            </span>
          ) : liveState === 'connecting' ? (
            <span className="inline-flex items-center gap-2 text-xs font-bold text-sky-700 shrink-0">
              <Radio className="w-4 h-4 animate-pulse" />
              <span>CONNECTING TO STATION STREAM...</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 text-xs font-bold text-[#B45309] shrink-0">
              <WifiOff className="w-4 h-4" />
              <span>LIVE UPDATES UNAVAILABLE — INFORMATION MAY BE DELAYED</span>
            </span>
          )}
          <span className="text-xs text-slate-600 tabular-nums">
            Last verified update:{' '}
            <strong className="font-mono text-slate-900">{formatTimeEAT(lastSyncedAt)} EAT</strong> (
            {minutesAgo(lastSyncedAt)}m ago)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="lg"
            type="button"
            onClick={() => setPrivacySafeIds((prev) => !prev)}
          >
            {privacySafeIds ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{privacySafeIds ? 'Show Plate Numbers' : 'Use Privacy Unit IDs'}</span>
          </Button>
          <Button
            variant="dark"
            size="lg"
            type="button"
            onClick={onManualRefresh}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Now</span>
          </Button>
        </div>
      </div>

      {/* Page Title & Destination Search Panel with Full-Background 3D Station Animation */}
      <section className="relative overflow-hidden bg-[#0B1F3A] text-white border border-slate-200 rounded-2xl min-h-[260px] sm:min-h-[320px] lg:min-h-[360px] flex flex-col justify-center p-6 sm:p-9 lg:p-10">
        {/* Full-Background Looping 3D Animation Video */}
        <video
          src="/assets/aistudio/Station_Hero_Green_Minibus_5aee96e1.mp4"
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          aria-label="Adama Smart Station 3D green minibus entry QR scan and automatic exit ticket animation"
          className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B1F3A]/85 via-[#0B1F3A]/60 to-[#0B1F3A]/35 pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1F3A]/70 via-transparent to-[#0B1F3A]/30 pointer-events-none" />

        <div className="relative z-10 space-y-5">
          <div className="space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300 block">
              {t.brandName} · Oromia
            </span>
          </div>

          {/* Departure + Destination Search Controls */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-3">
              <Label className="block text-[11px] font-semibold text-white/90 mb-1">
                Departure Station
              </Label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-[#065F46] absolute left-3 top-1/2 -translate-y-1/2" />
                <Select
                  value={departureStation}
                  onChange={(e) => setDepartureStation(e.target.value)}
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm font-semibold bg-white/95 border border-slate-300 text-slate-900 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#065F46]"
                >
                  <option value="Adama Smart Station" className="text-slate-900">
                    Adama Smart Station (Oromia)
                  </option>
                </Select>
              </div>
            </div>

            <div className="lg:col-span-5">
              <Label className="block text-[11px] font-semibold text-white/90 mb-1">
                Destination City (Search All Cities)
              </Label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  type="text"
                  list="all-cities-datalist"
                  value={destinationInput}
                  onChange={(e) => setDestinationInput(e.target.value)}
                  placeholder="Search any city (e.g. Addis Ababa, Bishoftu, Asella, Hawassa, Jimma...)"
                  className="w-full pl-9 pr-16"
                />
                <datalist id="all-cities-datalist">
                  {destinationSuggestions.map(({ destination }) => (
                    <option key={destination} value={destination} />
                  ))}
                </datalist>
                {destinationInput && (
                  <button
                    type="button"
                    onClick={() => setDestinationInput('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="lg:col-span-4">
              <Label className="block text-[11px] font-semibold text-white/90 mb-1">
                Vehicle Type Filter
              </Label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-white/90 border border-slate-300 rounded-xl min-h-[44px]">
                {(
                  [
                    ['all', 'All Vehicles'],
                    ['minibus', 'Minibuses'],
                    ['bus', 'Buses'],
                  ] as const
                ).map(([key, lbl]) => (
                  <TabButton
                    active={vehicleClass === key}
                    key={key}
                    type="button"
                    onClick={() => {
                      setVehicleClass(key);
                    }}
                  >
                    {lbl}
                  </TabButton>
                ))}
              </div>
            </div>
          </div>

          <AnimatePresence>
            {selectedCityMatch && (
              <motion.div
                key={selectedCityMatch.summaryRow.destination}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="bg-white/95 backdrop-blur-sm border border-emerald-200 rounded-xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 tabular-nums"
              >
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 flex-1 text-xs">
                  <div>
                    <span className="text-[11px] text-slate-500 block">Starting Station → Destination</span>
                    <span className="font-bold text-slate-900 block">
                      {selectedCityMatch.matchedRoute?.startingStation || 'Adama Smart Station'} → {selectedCityMatch.summaryRow.destination}
                    </span>
                    <span className="block text-[11px] text-slate-600">
                      {selectedCityMatch.matchedRoute?.region || 'Oromia'} · {selectedCityMatch.matchedRoute?.destinationId || ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">Total Road Distance</span>
                    <span className="font-mono text-base font-bold text-slate-900">
                      {selectedCityMatch.summaryRow.distanceKm || selectedCityMatch.matchedRoute?.distanceKm || '—'} km
                    </span>
                    <span className="block text-[11px] text-slate-600">
                      ~{selectedCityMatch.matchedRoute?.estimatedDurationMin || 90} min highway
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">Official Passenger Fare</span>
                    <span className="font-mono text-base font-bold text-[#065F46]">
                      from {selectedCityMatch.summaryRow.startingFareEtb} ETB
                    </span>
                    <span className="block text-[11px] text-slate-600">
                      {selectedCityMatch.minibusLevelTariffs.length > 0
                        ? selectedCityMatch.minibusLevelTariffs
                            .map((tf) => `L${tf.vehicleLevel}: ${tf.officialFareEtb}`)
                            .join(' · ') + ' ETB'
                        : 'Approved station tariff'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">Available Vehicles</span>
                    <span className="font-mono text-base font-bold text-[#065F46]">
                      {selectedCityMatch.summaryRow.totalVehicles} vehicles
                    </span>
                    <span className="block text-[11px] text-slate-600">
                      {selectedCityMatch.summaryRow.minibusCount} minibus · {selectedCityMatch.summaryRow.busCount} bus ({selectedCityMatch.summaryRow.insideStationVehicles} inside)
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">Next Departure &amp; Gate</span>
                    <span className="font-mono text-base font-bold text-slate-900">
                      {selectedCityMatch.preferredSchedule
                        ? `${formatTimeEAT(selectedCityMatch.preferredSchedule.departureTime)} · ${selectedCityMatch.preferredSchedule.gate?.gateNumber || 'TBD'}`
                        : 'Check schedule'}
                    </span>
                    <span className="block text-[11px] text-slate-600">
                      {summary.confirmedEnteredLastHour} entered / {summary.confirmedExitedLastHour} exited (1h)
                    </span>
                  </div>
                </div>
                {selectedCityMatch.preferredSchedule && (
                  <Button
                    size="lg"
                    type="button"
                    onClick={() => onSelectSchedule(selectedCityMatch.preferredSchedule!)}
                    className="shrink-0"
                  >
                    Open {selectedCityMatch.summaryRow.destination} Departures →
                  </Button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* Interactive City Station Map (All Destinations, synced with search input) */}
      <CityStationMap
        station={station}
        language={language}
        selectedCityName={destinationInput}
        compact
        onSelectCity={(city) => {
          setDestinationInput(city);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Current Station Vehicle Count KPI Strip (Strictly Verified Fleet) */}
      <section
        aria-label="Current Station Vehicle Count"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 tabular-nums"
      >
        <Card className="p-4 sm:p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Inside Station Now</span>
            <ShieldCheck className="w-4 h-4 text-[#065F46]" />
          </div>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-[#065F46]">
            {summary.confirmedInsideCount}
          </p>
          <p className="text-[11px] text-slate-600">
            Verified vehicles parked / boarding (of {summary.totalVerifiedVehicles} verified fleet)
          </p>
        </Card>

        <Card className="p-4 sm:p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Entered (Last 1 Hour)</span>
            <ArrowDownLeft className="w-4 h-4 text-[#065F46]" />
          </div>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-slate-900">
            {summary.confirmedEnteredLastHour}
          </p>
          <p className="text-[11px] font-medium text-[#065F46]">
            Confirmed · Gate QR &amp; camera records
          </p>
        </Card>

        <Card className="p-4 sm:p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Exited (Last 1 Hour)</span>
            <ArrowUpRight className="w-4 h-4 text-sky-700" />
          </div>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-slate-900">
            {summary.confirmedExitedLastHour}
          </p>
          <p className="text-[11px] font-medium text-sky-700">
            Confirmed · Gate exit records
          </p>
        </Card>

        <Card className="p-4 sm:p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Currently Outside Station</span>
            <Bus className="w-4 h-4 text-slate-600" />
          </div>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-slate-900">
            {summary.confirmedOutsideTotalCount}
          </p>
          <p className="text-[11px] text-slate-600">
            {summary.confirmedInServiceCount} In Service · {summary.confirmedOutsideCount} Outside / Turnaround
          </p>
        </Card>
      </section>

      {/* Live Available Minibuses & Vehicles Inside Station — Grouped by Destination */}
      <Card
        as="section"
        aria-label="Live Available Minibuses Grouped by Destination"
        className="p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
              <span className="text-xs font-bold uppercase tracking-wider text-[#065F46]">
                Auto-Published via Gate QR Scanners · Real-Time
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              {destinationInput.trim()
                ? `Available Minibuses Inside Station: Adama → ${destinationInput.trim()}`
                : 'Available Minibuses & Vehicles Inside Station (By Destination)'}
            </h2>
            <p className="text-xs text-slate-600">
              Only verified, active vehicles scanned at the Entry Gate (<strong className="text-[#065F46]">INSIDE STATION</strong>) appear below. Vehicles are removed automatically upon Exit Gate scan.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs tabular-nums shrink-0">
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2">
              <span className="text-[11px] text-[#065F46] font-semibold block">Minibuses Available</span>
              <span className="font-mono text-lg font-bold text-[#065F46]">
                {filteredAvailableVehicles.filter((v) => v.vehicleType === 'Minibus').length}
              </span>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2">
              <span className="text-[11px] text-slate-600 font-semibold block">Total Inside Now</span>
              <span className="font-mono text-lg font-bold text-slate-900">
                {filteredAvailableVehicles.length}
              </span>
            </div>
          </div>
        </div>

        {groupedAvailableByDestination.length === 0 ? (
          <div className="py-10 text-center space-y-2.5 border border-dashed border-slate-200 rounded-xl">
            <Bus className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">
              No verified vehicles are currently inside the station for this filter.
            </p>
            <p className="text-xs text-slate-500">
              Vehicles appear here automatically as soon as their QR code is scanned at the Entry Gate.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <AnimatePresence initial={false}>
              {groupedAvailableByDestination.map((grp) => (
                <motion.div
                  key={grp.destination}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="border border-slate-200 rounded-xl overflow-hidden"
                >
                  <div className="bg-[#F3F6F4] px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 tabular-nums">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900">
                          Adama → {grp.destination}
                        </h3>
                        <span className="text-xs font-mono font-bold text-[#065F46]">
                          · {grp.minibusCount} {grp.minibusCount === 1 ? 'Minibus' : 'Minibuses'} Available
                          {grp.busCount > 0 ? ` · ${grp.busCount} Bus${grp.busCount === 1 ? '' : 'es'}` : ''}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        {grp.region || getScopeLabel(classifyCityScope(grp.destination))} · Road Distance:{' '}
                        <strong className="font-mono text-slate-900">{grp.distanceKm ?? '—'} km</strong>
                        {grp.estimatedDurationMin ? ` (~${grp.estimatedDurationMin} min)` : ''} · Official Tariff:{' '}
                        <strong className="font-mono text-[#065F46]">from {grp.startingFareEtb} ETB</strong>
                        {(() => {
                          const rt = station.routes.find(
                            (r) => r.destination.toLowerCase() === grp.destination.toLowerCase()
                          );
                          const lvls = rt
                            ? station.tariffs
                                .filter((tf) => tf.routeId === rt.id && tf.vehicleType === 'Minibus' && tf.vehicleLevel)
                                .sort((a, b) => (a.vehicleLevel || 0) - (b.vehicleLevel || 0))
                            : [];
                          return lvls.length > 0
                            ? ` (Minibus ${lvls.map((tf) => `L${tf.vehicleLevel} ${tf.officialFareEtb}`).join(' / ')} ETB)`
                            : '';
                        })()}
                      </p>
                    </div>
                    <Button
                      variant="link"
                      type="button"
                      onClick={() =>
                        setDestinationInput(
                          destinationInput.trim().toLowerCase() === grp.destination.toLowerCase()
                            ? ''
                            : grp.destination
                        )
                      }
                    >
                      {destinationInput.trim().toLowerCase() === grp.destination.toLowerCase()
                        ? 'Show All Destinations'
                        : `Focus ${grp.destination} →`}
                    </Button>
                  </div>

                  <div className="grid md:grid-cols-2 gap-3 p-3.5 bg-white">
                    <AnimatePresence initial={false}>
                      {grp.vehicles.map((av) => {
                        const displayPlate = privacySafeIds ? av.publicVehicleRef : av.registrationNumber;
                        return (
                          <motion.div
                            key={av.id}
                            layout
                            initial={{ opacity: 0, scale: 0.98 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.97 }}
                            transition={{ duration: 0.16 }}
                            onClick={() => openAvailableVehicleModal(av)}
                            className="border border-slate-200 rounded-xl p-3.5 space-y-3 hover:border-[#065F46]/60 hover:bg-emerald-50/15 transition-colors cursor-pointer"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                  <span className="font-bold text-[#065F46]">
                                    {formatVehicleTypeAndLevel(av.vehicleType, av.vehicleLevel, station.settings, language)}
                                  </span>
                                  <span className="text-slate-300">·</span>
                                  <span className="font-mono font-bold text-slate-900 text-sm">
                                    {displayPlate}
                                  </span>
                                </div>
                                <p className="text-xs font-semibold text-slate-800 truncate">
                                  {av.companyName}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">{av.model}</p>
                              </div>

                              <div className="text-right shrink-0 space-y-0.5">
                                <StatusText status={av.stationStatus} label="INSIDE STATION" />
                                <span className="block text-[11px] text-slate-500 tabular-nums">
                                  Entered {formatTimeEAT(av.enteredAt)}
                                </span>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2.5 border-t border-slate-100 text-xs tabular-nums">
                              <div>
                                <span className="text-[11px] text-slate-500 block">Available Seats</span>
                                <span className="font-mono font-bold text-[#065F46]">
                                  {av.availableSeats} / {av.capacity}
                                </span>
                              </div>
                              <div>
                                <span className="text-[11px] text-slate-500 block">Road Distance</span>
                                <span className="font-mono font-bold text-slate-900">
                                  {av.distanceKm ?? '—'} km
                                </span>
                              </div>
                              <div>
                                <span className="text-[11px] text-slate-500 block">Official Tariff</span>
                                <span className="font-mono font-bold text-[#065F46]">
                                  {av.officialFareEtb} ETB
                                </span>
                              </div>
                              <div>
                                <span className="text-[11px] text-slate-500 block">Departure Info</span>
                                <span className="font-mono font-semibold text-slate-900 block truncate">
                                  {av.departureTime ? `${formatTimeEAT(av.departureTime)} EAT` : av.entryGateCheckpoint}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 pt-1">
                              <span className="truncate">{av.departureInfoLabel}</span>
                              <span className="font-bold text-[#1D6FEB] shrink-0">Select &amp; Pay →</span>
                            </div>
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </Card>

      {/* One-Hour Traffic Flow: Confirmed Records vs Next-Hour Prediction */}
      <section className="grid lg:grid-cols-12 gap-5 items-start">
        <Card className="lg:col-span-5 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-base font-bold text-slate-900">One-Hour Station Traffic</h2>
              <p className="text-xs text-slate-500">
                Confirmed gate logs are separated from next-hour arrival estimates.
              </p>
            </div>
            <Clock className="w-4 h-4 text-slate-400 shrink-0" />
          </div>

          {/* Confirmed Previous Hour */}
          <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2 tabular-nums">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wide text-[#065F46]">
                Confirmed · Gate Verified (Previous 60m)
              </span>
              <CheckCircle2 className="w-4 h-4 text-[#065F46]" />
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <span className="text-xs text-slate-600 block">Vehicles Entered</span>
                <span className="font-mono text-2xl font-bold text-slate-900">
                  {summary.confirmedEnteredLastHour}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-600 block">Vehicles Exited</span>
                <span className="font-mono text-2xl font-bold text-slate-900">
                  {summary.confirmedExitedLastHour}
                </span>
              </div>
            </div>
          </div>

          {/* Estimated Next Hour Prediction */}
          <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2 tabular-nums">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wide text-[#B45309]">
                Prediction · Not a Confirmed Count (Next 60m)
              </span>
              <TrendingUp className="w-4 h-4 text-[#B45309]" />
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <span className="text-xs text-slate-700 block">
                  Estimated Vehicles Expected to Enter
                </span>
                <span className="font-mono text-2xl font-bold text-slate-900">
                  ~{summary.estimatedNextHourEntries} vehicles
                </span>
              </div>
            </div>
            <p className="text-[11px] text-amber-900 leading-relaxed">
              {summary.predictionBasisLabel}. Historical projections do not guarantee gate arrival.
            </p>
          </div>
        </Card>

        {/* Vehicle Availability by Destination Breakdown */}
        <Card className="lg:col-span-7 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Vehicle Availability by City (Oromia, Hawassa &amp; Addis Ababa)
              </h2>
              <p className="text-xs text-slate-500">
                Select any city row to filter minibuses and buses below.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeader>City Route</TableHeader>
                  <TableHeader>Road KM</TableHeader>
                  <TableHeader>Available Minibuses</TableHeader>
                  <TableHeader>Inside Station Now</TableHeader>
                  <TableHeader>Verified Open Seats</TableHeader>
                  <TableHeader className="text-right">Official Fare</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {scopedDestinationBreakdown.map((dest) => {
                  const isSelected =
                    destinationInput.trim().toLowerCase() === dest.destination.toLowerCase();
                  const scopeLabel = dest.region || getScopeLabel(classifyCityScope(dest.destination));
                  const matchingRt = station.routes.find(
                    (r) => r.destination.toLowerCase() === dest.destination.toLowerCase()
                  );
                  const roadKm = dest.distanceKm ?? matchingRt?.distanceKm;
                  return (
                    <TableRow
                      key={dest.destination}
                      onClick={() =>
                        setDestinationInput(isSelected ? '' : dest.destination)
                      }
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <TableCell>
                        <span className="font-bold text-slate-900 block">
                          Adama → {dest.destination}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {scopeLabel}{dest.destinationId ? ` · ${dest.destinationId}` : ''}
                        </span>
                      </TableCell>
                      <TableCell className="font-mono font-semibold text-slate-800">
                        {roadKm ? `${roadKm} km` : '—'}
                      </TableCell>
                      <TableCell className="text-slate-700">
                        <span className="font-mono font-bold text-[#065F46]">
                          {dest.availableMinibusesInsideCount ?? dest.minibusCount}
                        </span>{' '}
                        minibus ·{' '}
                        <span className="font-mono font-semibold">{dest.availableBusesInsideCount ?? dest.busCount}</span> bus
                      </TableCell>
                      <TableCell>
                        <span className="font-mono font-semibold text-[#065F46]">
                          {dest.availableVehiclesInsideCount ?? dest.insideStationVehicles}
                        </span>{' '}
                        <span className="text-slate-500">
                          inside / {dest.totalVehicles} total
                        </span>
                      </TableCell>
                      <TableCell>
                        {dest.verifiedOpenSeats !== null ? (
                          <span className="font-mono font-semibold text-[#065F46]">
                            {dest.verifiedOpenSeats} verified seats
                          </span>
                        ) : (
                          <span className="text-slate-500">Unverified count</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-slate-900">
                        from {dest.startingFareEtb} ETB
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </Card>
      </section>

      {/* Minibus & Bus Availability List */}
      <Card as="section" className="p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {destinationInput.trim()
                ? `Minibuses & Buses: Adama → ${destinationInput.trim()}`
                : 'Available Minibuses & Buses (Oromia, Hawassa & Addis Ababa)'}
            </h2>
            <p className="text-xs text-slate-600 tabular-nums">
              Showing <strong className="text-slate-900">{filteredVehicles.length}</strong> departures (
              {minibusCountMatched} minibus · {busCountMatched} coach/mid-bus). Available seats are shown only when QR or staff-verified.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              'all',
              'Available',
              'Boarding',
              'Almost Full',
              'Full',
              'Delayed',
              'In Service',
              'Not in Service',
            ].map((st) => (
              <TabButton
                active={statusFilter === st}
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
              >
                {st === 'all' ? 'All Statuses' : st}
              </TabButton>
            ))}
          </div>
        </div>

        {filteredVehicles.length === 0 ? (
          <div className="py-10 text-center space-y-3 border border-dashed border-slate-200 rounded-xl">
            <Bus className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm text-slate-600">
              No minibuses or buses match that Oromia, Hawassa, or Addis Ababa city filter right now.
            </p>
            <Button
              variant="dark"
              size="lg"
              type="button"
              onClick={() => {
                setDestinationInput('');
                setVehicleClass('all');
                setMinibusLevelFilter('all');
                setStatusFilter('all');
              }}
            >
              Show All Cities
            </Button>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {filteredVehicles.map((sch) => {
              const cap = sch.capacityInfo;
              const publicStatus = cap?.publicStatus || sch.status;
              const verifiedSeats = cap?.verifiedAvailableSeats ?? null;
              const displayVehicleId = privacySafeIds
                ? sch.vehicle?.publicVehicleRef || 'UNIT-VERIFIED'
                : sch.vehicle?.registrationNumber || sch.vehicle?.publicVehicleRef;
              const lastUpd = cap?.lastUpdatedAt || sch.lastStatusUpdatedAt || sch.departureTime;
              const areaLabel = getScopeLabel(classifyCityScope(sch.route?.destination));

              return (
                <div
                  key={sch.id}
                  onClick={() => onSelectSchedule(sch)}
                  className="border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-[#065F46]/60 hover:bg-emerald-50/15 transition-colors cursor-pointer"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                          <span className="font-bold text-[#065F46]">
                            {formatVehicleTypeAndLevel(sch.vehicle?.vehicleType || 'Bus', sch.vehicle?.vehicleLevel, station.settings, language)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-bold text-slate-900">
                            {displayVehicleId}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{areaLabel}</span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900 truncate">
                          {sch.route?.name}
                        </h3>
                        <p className="text-xs text-slate-600 truncate">
                          {sch.company?.name} · {sch.vehicle?.model}
                        </p>
                      </div>

                      <div className="text-right shrink-0 space-y-1">
                        <StatusText status={publicStatus} />
                        <span className="block text-[11px] text-slate-500">
                          Gate presence: {sch.vehicle?.stationPresenceStatus || 'Outside Station'}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-y border-slate-100 tabular-nums text-xs">
                      <div>
                        <span className="text-[11px] text-slate-500 block">Departure</span>
                        <span className="font-mono text-sm font-bold text-slate-900">
                          {formatTimeEAT(sch.departureTime)}
                        </span>
                      </div>

                      <div>
                        <span className="text-[11px] text-slate-500 block">Official Fare</span>
                        <span className="font-mono text-sm font-bold text-[#065F46]">
                          {sch.officialFareEtb} ETB
                        </span>
                      </div>

                      <div>
                        <span className="text-[11px] text-slate-500 block">Boarding Gate</span>
                        <span className="font-mono text-sm font-bold text-slate-900">
                          {sch.gate?.gateNumber || 'TBD'}
                        </span>
                      </div>

                      <div>
                        <span className="text-[11px] text-slate-500 block">Available Seats</span>
                        {verifiedSeats !== null ? (
                          <span
                            className={`font-mono text-sm font-bold ${
                              verifiedSeats === 0
                                ? 'text-red-700'
                                : verifiedSeats <= 5
                                ? 'text-[#B45309]'
                                : 'text-[#065F46]'
                            }`}
                          >
                            {verifiedSeats} / {sch.totalSeats} verified
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold text-slate-600 block">
                            Unverified ({sch.reservedSeats.length}/{sch.totalSeats} res)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 tabular-nums">
                    <div className="min-w-0 space-y-0.5">
                      <span className="block font-medium text-slate-700 truncate">
                        {cap?.occupancySourceLabel || 'Schedule Info'}
                      </span>
                      <span>
                        Updated {formatTimeEAT(lastUpd)} ({minutesAgo(lastUpd)}m ago)
                      </span>
                    </div>

                    <Button
                      size="lg"
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectSchedule(sch);
                      }}
                      className="shrink-0"
                    >
                      Seats &amp; Details
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Recent Verified Entry & Exit Activity */}
      <Card as="section" className="p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Recent Verified Gate Entry &amp; Exit Activity
            </h2>
            <p className="text-xs text-slate-500">
              Automatically logged by fixed QR scanners and number-plate verification cameras (duplicate scans blocked).
            </p>
          </div>
          {summary.lastVerifiedEventAt && (
            <span className="text-xs text-slate-500 tabular-nums">
              Latest event: {formatDateTimeEAT(summary.lastVerifiedEventAt)}
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHead>
              <TableRow>
                <TableHeader>Date &amp; Time</TableHeader>
                <TableHeader>Vehicle ID &amp; Type</TableHeader>
                <TableHeader>Direction &amp; Gate</TableHeader>
                <TableHeader>Plate Camera</TableHeader>
                <TableHeader className="text-right">Status</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {station.recentGateActivity.map((act) => (
                <TableRow key={act.id}>
                  <TableCell>
                    <span className="font-mono font-semibold text-slate-900 block">
                      {formatDateTimeEAT(act.timestamp)}
                    </span>
                    <span className="text-slate-500">{act.logCode}</span>
                  </TableCell>
                  <TableCell>
                    <span className="font-mono font-bold text-slate-900 block">
                      {privacySafeIds ? act.publicVehicleRef : act.registrationNumber}
                    </span>
                    <span className="text-slate-500">
                      {formatVehicleTypeAndLevel(act.vehicleType, act.vehicleLevel, station.settings, language)} · {act.companyName}
                    </span>
                  </TableCell>
                  <TableCell>
                    <StatusText status={act.direction} />
                    <span className="block text-slate-500 mt-0.5">{act.gateCheckpoint}</span>
                  </TableCell>
                  <TableCell>
                    <StatusText status={act.plateVerificationStatus} />
                  </TableCell>
                  <TableCell className="text-right">
                    <StatusText status={act.newVehicleStatus} />
                  </TableCell>
                </TableRow>
              ))}
              {station.recentGateActivity.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-6 text-center text-slate-500">
                    No verified gate entry or exit events recorded yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
};
