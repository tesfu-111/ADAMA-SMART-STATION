import { ArrowRight, Bus, Radar, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useMemo, useState } from 'react';
import type { TranslationBundle } from '../i18n/translations';
import { formatTimeEAT, type PublicScheduleView, type PublicStationBundle } from '../lib/api';
import type { LanguageCode } from '../types';

interface HeroBannerProps {
  station: PublicStationBundle;
  t: TranslationBundle;
  language?: LanguageCode;
  onLanguageChange?: (lang: LanguageCode) => void;
  lastSyncedAt?: string;
  onManualRefresh?: () => void;
  searchQuery: string;
  onSearchQueryChange: (val: string) => void;
  onSubmitSearch: () => void;
  popularDestinations: string[];
  onQuickDestination: (dest: string) => void;
  onOpenCheckFromHome: () => void;
  onOpenSchedules?: () => void;
  onOpenTariffs?: () => void;
  onSelectSchedule?: (sch: PublicScheduleView) => void;
  onOpenStationMap: () => void;
  onOpenReports: () => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  station,
  searchQuery,
  onSearchQueryChange,
  onSubmitSearch,
  onQuickDestination,
  onOpenCheckFromHome,
  onOpenTariffs,
  onSelectSchedule,
  onOpenStationMap,
}) => {
  const [focused, setFocused] = useState(false);

  // Build quick-select city pills with live count of verified cars currently inside station
  const cityCounts = useMemo(() => {
    const map = new Map<
      string,
      {
        destination: string;
        insideTotal: number;
        minibusCount: number;
        busCount: number;
        openSeats: number;
        startingFareEtb: number | null;
        distanceKm: number | null;
        estimatedDurationMin: number | null;
        nextDepartureTime: string | null;
        nextGate: string | null;
      }
    >();

    for (const rt of station.routes) {
      if (!rt.destination) continue;
      if (!map.has(rt.destination)) {
        const fareList = station.tariffs.filter((tf) => tf.routeId === rt.id);
        const minFare = fareList.length ? Math.min(...fareList.map((f) => f.officialFareEtb)) : null;
        map.set(rt.destination, {
          destination: rt.destination,
          insideTotal: 0,
          minibusCount: 0,
          busCount: 0,
          openSeats: 0,
          startingFareEtb: minFare,
          distanceKm: rt.distanceKm ?? null,
          estimatedDurationMin: rt.estimatedDurationMin ?? null,
          nextDepartureTime: null,
          nextGate: null,
        });
      }
    }

    for (const av of station.availableVehicles || []) {
      if (!av.destination) continue;
      let entry = map.get(av.destination);
      if (!entry) {
        entry = {
          destination: av.destination,
          insideTotal: 0,
          minibusCount: 0,
          busCount: 0,
          openSeats: 0,
          startingFareEtb: av.officialFareEtb,
          distanceKm: av.distanceKm ?? null,
          estimatedDurationMin: av.estimatedDurationMin ?? null,
          nextDepartureTime: av.departureTime ?? null,
          nextGate: av.entryGateCheckpoint || null,
        };
        map.set(av.destination, entry);
      }
      entry.insideTotal += 1;
      if (av.vehicleType === 'Minibus') entry.minibusCount += 1;
      else entry.busCount += 1;
      entry.openSeats += av.availableSeats || 0;
      if (entry.startingFareEtb === null || av.officialFareEtb < entry.startingFareEtb) {
        entry.startingFareEtb = av.officialFareEtb;
      }
    }

    for (const sch of station.schedules || []) {
      const dest = sch.route?.destination;
      if (!dest) continue;
      const entry = map.get(dest);
      if (!entry) continue;
      if (!entry.nextDepartureTime && sch.status !== 'Cancelled' && sch.status !== 'Arrived') {
        entry.nextDepartureTime = sch.departureTime;
        entry.nextGate = sch.gate?.gateNumber || null;
      }
      if (entry.startingFareEtb === null && sch.officialFareEtb) {
        entry.startingFareEtb = sch.officialFareEtb;
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => b.insideTotal - a.insideTotal || a.destination.localeCompare(b.destination)
    );
  }, [station.routes, station.tariffs, station.availableVehicles, station.schedules]);

  const query = searchQuery.trim().toLowerCase();

  const liveMatch = useMemo(() => {
    if (!query) return null;

    const matchingCars = (station.availableVehicles || []).filter(
      (av) =>
        av.destination.toLowerCase().includes(query) ||
        av.publicVehicleRef.toLowerCase() === query
    );
    const matchingCityRows = cityCounts.filter((c) =>
      c.destination.toLowerCase().includes(query)
    );
    const matchingRoutes = station.routes.filter(
      (r) =>
        r.destination.toLowerCase().includes(query) ||
        r.intermediateStops?.some((st) => st.toLowerCase().includes(query))
    );

    const primaryCity = matchingCityRows[0] || null;
    const primaryRoute = matchingRoutes[0] || null;
    const routeIds = new Set(matchingRoutes.map((r) => r.id));

    const minibusCount = matchingCars.filter((v) => v.vehicleType === 'Minibus').length;
    const busCount = matchingCars.length - minibusCount;
    const openSeats = matchingCars.reduce((acc, v) => acc + (v.availableSeats || 0), 0);

    const scheduledForMatch = (station.schedules || []).filter(
      (s) =>
        (s.route?.destination.toLowerCase().includes(query) ||
          s.route?.intermediateStops?.some((st) => st.toLowerCase().includes(query))) &&
        s.status !== 'Cancelled' &&
        s.status !== 'Arrived'
    );

    const tariffs = station.tariffs.filter((tf) => routeIds.has(tf.routeId));
    const minFare =
      tariffs.length > 0
        ? Math.min(...tariffs.map((f) => f.officialFareEtb))
        : matchingCars.length > 0
        ? Math.min(...matchingCars.map((v) => v.officialFareEtb))
        : scheduledForMatch.length > 0
        ? Math.min(...scheduledForMatch.map((s) => s.officialFareEtb))
        : null;

    const label =
      primaryCity?.destination || primaryRoute?.destination || searchQuery.trim();

    return {
      label,
      totalInside: matchingCars.length,
      minibusCount,
      busCount,
      openSeats,
      minFare,
      distanceKm: primaryCity?.distanceKm ?? primaryRoute?.distanceKm ?? null,
      estimatedDurationMin:
        primaryCity?.estimatedDurationMin ?? primaryRoute?.estimatedDurationMin ?? null,
      nextSchedule: scheduledForMatch[0] || null,
      hasRouteMatch: matchingRoutes.length > 0 || matchingCars.length > 0,
      otherMatches: matchingCityRows.slice(1, 4),
    };
  }, [query, station.availableVehicles, station.routes, station.schedules, station.tariffs, cityCounts, searchQuery]);

  return (
    <section
      id="top"
      aria-label="Adama Smart Station Overview"
      className="relative min-h-[82svh] sm:min-h-[100svh] w-full flex flex-col justify-between overflow-hidden bg-transit-navy text-white"
    >
      {/* Background: animation video only (no fallback background photo) */}
      <div className="relative h-56 sm:h-auto sm:absolute sm:inset-0 w-full shrink-0 overflow-hidden bg-transit-navy">
        <video
          src="/assets/media/Station_Hero_Green_Minibus_5aee96e1.mp4"
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          aria-label="Adama Smart Station 3D green minibus entry QR scan and automatic exit ticket animation"
          className="w-full h-full object-cover object-center pointer-events-none select-none"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-transit-navy/85 via-transit-navy/50 to-transit-navy/15 pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-t from-transit-navy via-transit-navy/35 to-transit-navy/45 sm:from-transit-navy/75 sm:via-transparent sm:to-transit-navy/35 pointer-events-none" />
      </div>

      {/* Top-Left Curved Oromia Heritage Accent Arcs */}
      <svg
        className="absolute top-0 left-0 w-24 h-24 sm:w-56 sm:h-56 lg:w-64 lg:h-64 pointer-events-none z-[1]"
        viewBox="0 0 400 400"
        fill="none"
        aria-hidden="true"
      >
        <path d="M0 0 H290 C245 155 155 245 0 290 Z" fill="#111827" fillOpacity="0.92" />
        <path d="M0 0 H235 C195 125 125 195 0 235 Z" fill="#FFFFFF" fillOpacity="0.96" />
        <path d="M0 0 H180 C145 95 95 145 0 180 Z" fill="#C81E1E" fillOpacity="0.96" />
      </svg>

      {/* Hero Centerpiece */}
      <div className="relative z-10 flex-1 flex flex-col justify-start sm:justify-center w-full max-w-7xl mx-auto px-4 sm:px-6 -mt-14 sm:mt-0 pt-0 pb-36 sm:pt-28 sm:pb-16">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.2, 0, 0, 1] }}
          className="w-full max-w-xl flex flex-col items-start gap-4 sm:gap-5"
        >
          {/* Hero Headline */}
          <h1 className="font-display uppercase font-extrabold text-[34px] leading-[1.08] tracking-[0.04em] sm:text-[52px] sm:leading-[1.06] text-white text-balance drop-shadow-[0_4px_16px_rgba(15,35,66,0.55)]">
            Adama{' '}
            <span className="text-[#4FB3DA] drop-shadow-[0_2px_12px_rgba(79,179,218,0.4)]">
              Smart
            </span>{' '}
            Station
          </h1>

          {/* Hero Subtitle */}
          <p className="uppercase font-medium text-[12px] sm:text-[13px] leading-[1.65] tracking-[0.05em] text-white/90 max-w-xl text-pretty border-l-2 border-[#4FB3DA] pl-3.5 drop-shadow-[0_2px_8px_rgba(15,35,66,0.55)]">
            Type your destination below to see live verified cars currently inside Adama station — updated automatically from Entry &amp; Exit gate QR scans.
          </p>

          {/* Instant From-Home Destination Car Counter */}
          <div className="w-full text-slate-900 space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (searchQuery.trim()) onSubmitSearch();
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 text-[#065F46] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  autoComplete="off"
                  value={searchQuery}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  onChange={(e) => onSearchQueryChange(e.target.value)}
                  placeholder="Write destination city (e.g. Addis Ababa, Bishoftu, Asella...)"
                  aria-label="Destination city to check live cars inside station"
                  className={`w-full min-h-[48px] pl-10 pr-10 py-2.5 text-base sm:text-sm font-medium bg-slate-50 border rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white transition-colors ${
                    focused || query ? 'border-[#065F46] ring-2 ring-[#065F46]/20' : 'border-slate-300'
                  }`}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchQueryChange('')}
                    aria-label="Clear destination"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-200 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="min-h-[48px] px-5 py-2.5 bg-[#4FB3DA] hover:bg-[#3A9BC2] active:scale-[0.98] text-[#0F2342] text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Bus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Check Cars</span>
              </button>
            </form>

            {/* Instant Live Answer for Typed Destination */}
            <AnimatePresence mode="wait">
              {liveMatch && (
                <motion.div
                  key={liveMatch.label + '-' + liveMatch.totalInside}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16 }}
                  className={`rounded-xl p-3.5 border tabular-nums ${
                    liveMatch.totalInside > 0
                      ? 'bg-emerald-50/90 border-emerald-200'
                      : 'bg-amber-50/80 border-amber-200'
                  }`}
                >
                  {liveMatch.hasRouteMatch ? (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-bold uppercase tracking-wide text-[#065F46] block">
                            Adama → {liveMatch.label} · Live Station Count
                          </span>
                          <p className="text-lg sm:text-xl font-bold text-slate-900 leading-tight mt-0.5">
                            <span
                              className={`font-mono ${
                                liveMatch.totalInside > 0 ? 'text-[#065F46]' : 'text-amber-800'
                              }`}
                            >
                              {liveMatch.totalInside}{' '}
                              {liveMatch.totalInside === 1 ? 'car' : 'cars'}
                            </span>{' '}
                            inside station right now
                          </p>
                          <p className="text-xs text-slate-700 mt-0.5">
                            {liveMatch.minibusCount} {liveMatch.minibusCount === 1 ? 'minibus' : 'minibuses'} ·{' '}
                            {liveMatch.busCount} {liveMatch.busCount === 1 ? 'bus' : 'buses'}
                            {liveMatch.totalInside > 0 ? ` · ${liveMatch.openSeats} open seats` : ''}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            onQuickDestination(liveMatch.label);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                            if (liveMatch.nextSchedule && onSelectSchedule) {
                              onSelectSchedule(liveMatch.nextSchedule);
                            }
                          }}
                          className="min-h-[40px] px-3.5 py-2 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <span>Open {liveMatch.label} Departures</span>
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/80 text-xs">
                        <div>
                          <span className="text-[11px] text-slate-500 block">Official Fare</span>
                          <span className="font-mono font-bold text-[#065F46]">
                            {liveMatch.minFare !== null ? `${liveMatch.minFare} ETB` : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[11px] text-slate-500 block">Distance</span>
                          <span className="font-mono font-bold text-slate-900">
                            {liveMatch.distanceKm !== null ? `${liveMatch.distanceKm} km` : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[11px] text-slate-500 block">Next Gate</span>
                          <span className="font-mono font-bold text-slate-900 truncate block">
                            {liveMatch.nextSchedule
                              ? `${formatTimeEAT(liveMatch.nextSchedule.departureTime)} · ${liveMatch.nextSchedule.gate?.gateNumber || 'TBD'}`
                              : 'Waiting entry'}
                          </span>
                        </div>
                      </div>

                      {liveMatch.otherMatches.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-slate-600">
                          <span>Also matching:</span>
                          {liveMatch.otherMatches.map((m) => (
                            <button
                              key={m.destination}
                              type="button"
                              onClick={() => onSearchQueryChange(m.destination)}
                              className="font-semibold text-[#065F46] hover:underline cursor-pointer"
                            >
                              {m.destination} ({m.insideTotal})
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-1 text-xs text-slate-700">
                      <p className="font-bold text-slate-900">
                        0 cars found for &ldquo;{searchQuery.trim()}&rdquo;
                      </p>
                      <p>
                        Try one of Adama&apos;s active routes:{' '}
                        {cityCounts.slice(0, 4).map((c, idx) => (
                          <React.Fragment key={c.destination}>
                            <button
                              type="button"
                              onClick={() => onSearchQueryChange(c.destination)}
                              className="font-semibold text-[#065F46] hover:underline cursor-pointer"
                            >
                              {c.destination}
                            </button>
                            {idx < Math.min(3, cityCounts.length - 1) ? ', ' : ''}
                          </React.Fragment>
                        ))}
                      </p>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Primary Action Row */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-4 pt-1 w-full sm:w-auto">
            <button
              type="button"
              onClick={onOpenCheckFromHome}
              className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 rounded-full bg-[#4FB3DA] hover:bg-[#3A9BC2] active:scale-[0.98] text-[#0F2342] px-6 sm:px-7 py-3 text-sm font-semibold tracking-[0.1px] shadow-lg transition-all duration-150 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"
            >
              <Radar className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Check Live Departures</span>
            </button>

            <button
              type="button"
              onClick={onOpenTariffs || onOpenStationMap}
              className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 rounded-full border border-white/50 bg-transit-navy/60 hover:bg-white/15 active:scale-[0.98] text-white px-6 py-3 text-sm font-semibold tracking-[0.1px] transition-all duration-150 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"
            >
              <span>View Official Fares</span>
            </button>
          </div>
        </motion.div>
      </div>
    </section>
  );
};
