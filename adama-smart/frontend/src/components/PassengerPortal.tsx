import {
  Bell,
  Bus,
  CheckCircle2,
  GitBranch,
  MapPin,
  Megaphone,
  Newspaper,
  Search,
} from 'lucide-react';
import { motion } from 'motion/react';
import React, { useEffect, useMemo, useState } from 'react';
import type { TranslationBundle } from '../i18n/translations';
import {
  apiRequest,
  formatDateTimeEAT,
  formatTimeEAT,
  getLocalizedNewsText,
  type InAppNotification,
  type PassengerReport,
  type PublicScheduleView,
  type PublicStationBundle,
  type QueueEntry,
  type Ticket, apiUrl, } from '../lib/api';
import type { CityRecord, CityRouteRecord, LanguageCode, UserAccount } from '../types';
import { CheckFromHomeDashboard, type LiveConnectionState } from './CheckFromHomeDashboard';
import { ChooseCityDirectory } from './ChooseCityDirectory';
import { CityStationMap } from './CityStationMap';
import { GateDisplayBoard } from './GateDisplayBoard';
import type { HelpSectionId } from '../lib/helpI18n';
import { HelpCenterView } from './HelpCenterView';
import { HeroBanner } from './HeroBanner';
import { PublicNewsPortal } from './PublicNewsPortal';
import { PWAInstallButton } from './PWAInstallButton';
import { StatusText } from './StatusText';
import { TopCityTrafficBoard } from './TopCityTrafficBoard';

export type PassengerTab =
  | 'home'
  | 'check_home'
  | 'news'
  | 'search'
  | 'cities'
  | 'station'
  | 'profile'
  | 'help';

interface PassengerPortalProps {
  tab: PassengerTab;
  onTabChange: (tab: PassengerTab) => void;
  station: PublicStationBundle;
  t: TranslationBundle;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  liveState: LiveConnectionState;
  lastSyncedAt: string;
  onManualRefresh: () => void;
  user: UserAccount | null;
  token: string | null;
  myTickets: Ticket[];
  myQueues: QueueEntry[];
  myReports: PassengerReport[];
  notifications: InAppNotification[];
  onOpenAuth: () => void;
  onSignOut: () => void;
  onDeleteAccount?: () => Promise<void> | void;
  onSelectSchedule: (sch: PublicScheduleView) => void;
  onCancelTicket: (ticketId: string) => void;
  onTicketBooked?: (ticket: Ticket) => void;
  onRefreshData: () => void;
  onPreferencesUpdated: (user: UserAccount) => void;
  homeUtilityBar?: React.ReactNode;
  selectedNewsId?: string | null;
  onOpenNewsArticle?: (postIdOrSlug?: string) => void;
  externalSearchDestination?: string;
  externalSearchKey?: number;
  selectedCitySlug?: string | null;
  onSelectedCitySlugChange?: (slug: string | null) => void;
  helpSection?: HelpSectionId;
  onHelpSectionChange?: (section: HelpSectionId) => void;
}

interface ConnectingJourneyOption {
  id: string;
  leg1: PublicScheduleView;
  leg2: PublicScheduleView;
  transferHub: string;
  layoverMin: number;
  totalFareEtb: number;
  totalDurationMin: number;
}

export const PassengerPortal: React.FC<PassengerPortalProps> = ({
  tab,
  onTabChange,
  station,
  t,
  language,
  onLanguageChange,
  liveState,
  lastSyncedAt,
  onManualRefresh,
  user,
  token,
  myTickets,
  myQueues,
  myReports,
  notifications,
  onOpenAuth,
  onSignOut,
  onDeleteAccount,
  onSelectSchedule,
  onCancelTicket,
  onTicketBooked,
  onRefreshData,
  onPreferencesUpdated,
  homeUtilityBar,
  selectedNewsId,
  onOpenNewsArticle,
  externalSearchDestination,
  externalSearchKey,
  selectedCitySlug: controlledCitySlug,
  onSelectedCitySlugChange,
  helpSection = 'help_info',
  onHelpSectionChange,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [checkHomeDest, setCheckHomeDest] = useState('');
  const [localCitySlug, setLocalCitySlug] = useState<string | null>(null);
  const selectedCitySlug = onSelectedCitySlugChange
    ? controlledCitySlug ?? null
    : localCitySlug;
  const setSelectedCitySlug = (next: string | null) => {
    if (onSelectedCitySlugChange) {
      onSelectedCitySlugChange(next);
    } else {
      setLocalCitySlug(next);
    }
  };
  const [focusedStationCity, setFocusedStationCity] = useState<CityRecord | null>(null);
  const [focusedStationRoutes, setFocusedStationRoutes] = useState<CityRouteRecord[]>([]);
  const [destinationFilter, setDestinationFilter] = useState('All');
  const [companyFilter, setCompanyFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [recentSearches, setRecentSearches] = useState<string[]>(['Addis Ababa', 'Hawassa', 'Asella', 'Bishoftu']);

  useEffect(() => {
    if (!externalSearchKey) return;
    const clean = (externalSearchDestination || '').trim();
    setCheckHomeDest(clean);
    setSearchQuery(clean);
  }, [externalSearchKey, externalSearchDestination]);

  // Station tariffs filter state
  const [tariffSearch, setTariffSearch] = useState('');
  const [tariffLevelFilter, setTariffLevelFilter] = useState<'all' | '1' | '2' | '3'>('all');

  const destinations = useMemo(() => {
    const all = new Set<string>();
    station.routes.forEach((r) => {
      all.add(r.destination);
      r.intermediateStops?.forEach((stop) => all.add(stop));
    });
    return Array.from(all);
  }, [station.routes]);

  const filteredSchedules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return station.schedules.filter((s) => {
      const destTarget = destinationFilter.toLowerCase();
      const destOk =
        destinationFilter === 'All' ||
        s.route?.destination.toLowerCase() === destTarget ||
        s.route?.intermediateStops?.some((st) => st.toLowerCase() === destTarget);
      const compOk = companyFilter === 'All' || s.companyId === companyFilter;
      const statOk = statusFilter === 'All' || s.status === statusFilter;
      const qOk =
        !q ||
        s.route?.name.toLowerCase().includes(q) ||
        s.route?.destination.toLowerCase().includes(q) ||
        s.route?.intermediateStops?.some((st) => st.toLowerCase().includes(q)) ||
        s.company?.name.toLowerCase().includes(q) ||
        s.vehicle?.registrationNumber.toLowerCase().includes(q);
      return destOk && compOk && statOk && qOk;
    });
  }, [station.schedules, searchQuery, destinationFilter, companyFilter, statusFilter]);

  const connectingJourneys = useMemo<ConnectingJourneyOption[]>(() => {
    const targetRaw = (destinationFilter !== 'All' ? destinationFilter : searchQuery.trim()).toLowerCase();
    if (!targetRaw) return [];

    const options: ConnectingJourneyOption[] = [];
    const activeSchedules = station.schedules.filter(
      (s) => s.status !== 'Cancelled' && s.status !== 'Arrived'
    );

    for (const leg1 of activeSchedules) {
      const leg1Hub = leg1.route?.destination;
      if (!leg1Hub || leg1Hub.toLowerCase() === targetRaw) continue;

      const leg1ArrMs = new Date(leg1.expectedArrivalTime).getTime();
      for (const leg2 of activeSchedules) {
        if (leg2.id === leg1.id) continue;
        const leg2MatchesTarget =
          leg2.route?.destination.toLowerCase().includes(targetRaw) ||
          leg2.route?.intermediateStops?.some((st) => st.toLowerCase().includes(targetRaw));
        if (!leg2MatchesTarget) continue;

        const sharesTransferPoint =
          leg2.route?.origin.toLowerCase() === leg1Hub.toLowerCase() ||
          leg2.route?.intermediateStops?.some((st) => st.toLowerCase() === leg1Hub.toLowerCase());
        if (!sharesTransferPoint) continue;

        const leg2DepMs = new Date(leg2.departureTime).getTime();
        const layoverMin = Math.round((leg2DepMs - leg1ArrMs) / 60_000);
        if (layoverMin >= 15 && layoverMin <= 360) {
          options.push({
            id: `${leg1.id}->${leg2.id}`,
            leg1,
            leg2,
            transferHub: leg1Hub,
            layoverMin,
            totalFareEtb: leg1.officialFareEtb + leg2.officialFareEtb,
            totalDurationMin:
              (leg1.route?.estimatedDurationMin || 90) +
              layoverMin +
              (leg2.route?.estimatedDurationMin || 90),
          });
        }
      }
    }
    return options.slice(0, 4);
  }, [station.schedules, destinationFilter, searchQuery]);

  function handleQuickSearch(dest: string) {
    setCheckHomeDest(dest);
    setDestinationFilter(dest);
    setSearchQuery('');
    setRecentSearches((prev) => [dest, ...prev.filter((d) => d !== dest)].slice(0, 5));
    onTabChange('check_home');
  }

  const selectedDestinationInfo = useMemo(() => {
    const target = (destinationFilter !== 'All' ? destinationFilter : searchQuery.trim()).toLowerCase();
    if (!target) return null;
    const matchedRoute = station.routes.find(
      (r) =>
        r.destination.toLowerCase() === target ||
        r.name.toLowerCase() === target ||
        r.intermediateStops?.some((st) => st.toLowerCase() === target)
    );
    if (!matchedRoute) return null;
    const routeTariffs = station.tariffs.filter((trf) => trf.routeId === matchedRoute.id);
    const routeSchedules = station.schedules.filter((s) => s.routeId === matchedRoute.id);
    const nextSchedule =
      routeSchedules.find((s) => s.status === 'Boarding') ||
      routeSchedules.find((s) => s.status === 'Scheduled') ||
      routeSchedules[0];
    return {
      route: matchedRoute,
      tariffs: routeTariffs,
      schedules: routeSchedules,
      nextSchedule,
    };
  }, [station.routes, station.tariffs, station.schedules, destinationFilter, searchQuery]);

  async function handleToggleNotifPref(key: keyof UserAccount['notificationPrefs']) {
    if (!user || !token) return;
    const updated = { ...user.notificationPrefs, [key]: !user.notificationPrefs[key] };
    try {
      const res = await apiRequest<{ user: UserAccount }>('/api/auth/preferences', {
        method: 'PATCH',
        token,
        body: { notificationPrefs: updated },
      });
      onPreferencesUpdated(res.user);
    } catch {
      // ignore
    }
  }

  async function handleMarkNotificationsRead() {
    if (!token) return;
    await apiRequest('/api/notifications/read-all', { method: 'POST', token });
    onRefreshData();
  }

  function renderScheduleRow(sch: PublicScheduleView) {
    const cap = sch.capacityInfo;
    const seatsLeft = cap ? cap.seatsRemaining : sch.totalSeats - sch.reservedSeats.length;
    const capacityState = cap ? cap.capacityState : seatsLeft === 0 ? 'Full' : seatsLeft <= 6 ? 'Nearly Full' : 'Available';
    const capTone =
      capacityState === 'Full'
        ? 'text-red-700'
        : capacityState === 'Nearly Full'
        ? 'text-[#B45309]'
        : 'text-[#065F46]';

    return (
      <div
        key={sch.id}
        onClick={() => onSelectSchedule(sch)}
        className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl p-3.5 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 hover:border-[#065F46]/60 hover:bg-emerald-50/20 active:bg-slate-50 transition-colors cursor-pointer"
      >
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <h4 className="text-[15px] sm:text-base font-bold text-slate-900 truncate">
              {sch.route?.name || 'Intercity Bus'}
            </h4>
            <StatusText status={sch.status} label={t.statusLabels[sch.status] || sch.status} />
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 tabular-nums">
            <span className="font-medium text-slate-800">{sch.company?.name}</span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-slate-700">
              {sch.vehicle?.vehicleType}
              {sch.vehicle?.vehicleType === 'Minibus' && sch.vehicle?.vehicleLevel
                ? ` · Level ${sch.vehicle.vehicleLevel}`
                : ''}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{sch.vehicle?.registrationNumber}</span>
            {sch.vehicle?.stationPresenceStatus && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-slate-700">{sch.vehicle.stationPresenceStatus}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{t.boardingGate} {sch.gate?.gateNumber || 'TBD'}</span>
            <span aria-hidden="true">·</span>
            <span className={`font-semibold ${capTone}`}>
              {capacityState} ({seatsLeft}/{sch.totalSeats} {t.seatsAvailable})
            </span>
          </div>
          <p className="text-[11px] sm:text-xs text-slate-500 tabular-nums leading-relaxed">
            Stops: {sch.route?.intermediateStops?.join(' · ') || 'Express'}
            {cap && (
              <>
                {' · '}
                {cap.passengersInside !== null
                  ? `${cap.passengersInside}/${sch.totalSeats} inside`
                  : `${cap.reservedCount} reserved`}
                {' · '}
                <span className="font-medium text-slate-700">{cap.occupancySourceLabel}</span>
                {' · Updated '}
                {formatTimeEAT(cap.lastUpdatedAt)}
              </>
            )}
          </p>
        </div>

        <div className="flex items-center justify-between md:justify-end gap-4 pt-2.5 md:pt-0 border-t md:border-t-0 border-slate-100 shrink-0">
          <div className="text-left md:text-right tabular-nums">
            <span className="block font-mono text-base font-bold text-slate-900">
              {formatTimeEAT(sch.departureTime)}
            </span>
            <span className="block font-mono text-xs font-semibold text-[#065F46]">
              {sch.officialFareEtb} ETB
            </span>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectSchedule(sch);
            }}
            className="min-h-[44px] px-4 py-2 bg-[#4FB3DA] hover:bg-[#3A9BC2] active:scale-[0.98] text-[#0F2342] text-xs font-semibold rounded-xl sm:rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.trackBus}
          </button>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      key={tab}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-8"
    >
      {/* HOME TAB */}
      {tab === 'home' && (
        <div>
          {/* Full-Bleed Atmospheric Terminal Hero */}
          <HeroBanner
            station={station}
            t={t}
            language={language}
            onLanguageChange={onLanguageChange}
            lastSyncedAt={lastSyncedAt}
            onManualRefresh={onManualRefresh}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            onSubmitSearch={() => {
              setCheckHomeDest(searchQuery.trim());
              onTabChange('check_home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            popularDestinations={destinations}
            onQuickDestination={handleQuickSearch}
            onOpenCheckFromHome={() => {
              setCheckHomeDest('');
              onTabChange('check_home');
            }}
            onOpenSchedules={() => onTabChange('search')}
            onOpenTariffs={() => onTabChange('station')}
            onSelectSchedule={onSelectSchedule}
            onOpenStationMap={() => {
              document.getElementById('city-station-map')?.scrollIntoView({ behavior: 'smooth' });
            }}
            onOpenReports={() => onTabChange('station')}
          />

          <div className="w-full px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5 sm:space-y-8">
            {homeUtilityBar}

            {/* All-Day Top 10 Cities Vehicle Entry & Exit Leaderboard */}
            <TopCityTrafficBoard
              station={station}
              language={language}
              onSelectCity={(destination) => handleQuickSearch(destination)}
              onOpenLiveMonitor={() => {
                setCheckHomeDest('');
                onTabChange('check_home');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />

            {/* Interactive Google Maps City Station Map (All Destinations) */}
            <CityStationMap
              station={station}
              language={language}
              onSelectCity={(destination) => handleQuickSearch(destination)}
            />

            {/* Live Smart Digital Departure Board */}
            <GateDisplayBoard
              gates={station.gates}
              schedules={station.schedules}
              gateQueueSummaries={station.gateQueueSummaries}
              t={t}
            />

            {/* Upcoming Departures & Announcements Split */}
            <section className="grid lg:grid-cols-12 gap-5 sm:gap-6 items-start">
              <div className="lg:col-span-8 space-y-3 sm:space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900">{t.upcomingDepartures}</h2>
                  <button
                    type="button"
                    onClick={() => onTabChange('search')}
                    className="text-xs font-semibold text-[#065F46] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Planner →
                  </button>
                </div>
                <div className="space-y-2.5 sm:space-y-3">
                  {station.schedules.slice(0, 4).map(renderScheduleRow)}
                </div>
              </div>

              <div className="lg:col-span-4 space-y-3 sm:space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
                    <Megaphone className="w-5 h-5 text-[#065F46] shrink-0" />
                    <span>{t.announcementsTitle}</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => onTabChange('news')}
                    className="text-xs font-semibold text-[#065F46] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t.newsViewAllBtn} →
                  </button>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl divide-y divide-slate-200 overflow-hidden">
                  {station.latestNews && station.latestNews.length > 0 ? (
                    station.latestNews.slice(0, 4).map((post) => {
                      const localized = getLocalizedNewsText(post, language);
                      return (
                        <button
                          key={post.id}
                          type="button"
                          onClick={() => onOpenNewsArticle?.(post.slug || post.id)}
                          className="w-full text-left p-3.5 sm:p-4 space-y-1.5 hover:bg-slate-50 active:bg-slate-100 transition-colors cursor-pointer block"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                            <span className="text-[11px] font-semibold text-[#065F46]">
                              {t.newsCategories[post.category] || post.category}
                              {post.isPinned ? ' · Pinned' : ''}
                            </span>
                            <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                              {formatDateTimeEAT(post.publishedAt || post.createdAt)}
                            </span>
                          </div>
                          <h3 className="text-sm font-bold text-slate-900 line-clamp-2">{localized.title}</h3>
                          <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">{localized.summary}</p>
                        </button>
                      );
                    })
                  ) : (
                    <div className="p-5 text-center space-y-2">
                      <Newspaper className="w-6 h-6 text-slate-300 mx-auto" />
                      <p className="text-xs font-semibold text-slate-800">{t.newsEmptyTitle}</p>
                      <p className="text-[11px] text-slate-500">{t.newsEmptyHint}</p>
                      <button
                        type="button"
                        onClick={() => onTabChange('news')}
                        className="text-xs font-semibold text-[#065F46] hover:underline cursor-pointer"
                      >
                        {t.newsViewAllBtn} →
                      </button>
                    </div>
                  )}
                </div>

                {/* Recent Searches */}
                <div className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl p-3.5 sm:p-4 space-y-2.5">
                  <span className="text-xs font-semibold text-slate-700 block">Recent Searches</span>
                  <div className="flex flex-nowrap sm:flex-wrap gap-2 overflow-x-auto no-scrollbar pb-0.5">
                    {recentSearches.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => handleQuickSearch(item)}
                        className="min-h-[38px] px-3.5 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-800 rounded-full whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      >
                        Adama → {item}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* CHECK BUSES FROM HOME DASHBOARD */}
      {tab === 'check_home' && (
        <div className="space-y-4">
          <CheckFromHomeDashboard
            key={`${checkHomeDest || 'all'}-${externalSearchKey || 0}`}
            station={station}
            t={t}
            language={language}
            liveState={liveState}
            lastSyncedAt={lastSyncedAt}
            initialDestination={checkHomeDest}
            onManualRefresh={onManualRefresh}
            onSelectSchedule={onSelectSchedule}
          />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => onTabChange('search')}
              className="text-xs font-semibold text-[#065F46] hover:underline cursor-pointer"
            >
              Need 2-leg connecting routes? Open Smart Journey Planner →
            </button>
          </div>
        </div>
      )}

      {/* PUBLIC NEWS, ANNOUNCEMENTS & FARE ARCHIVE */}
      {tab === 'news' && (
        <PublicNewsPortal
          t={t}
          language={language}
          onLanguageChange={onLanguageChange}
          initialPostId={selectedNewsId}
          onClearInitialPost={() => onOpenNewsArticle?.(undefined)}
          onOpenTariffsDirectory={() => onTabChange('station')}
        />
      )}

      {/* SEARCH & SMART JOURNEY PLANNER TAB */}
      {tab === 'search' && (
        <section className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Smart Journey Planner &amp; Departures</h2>
                <p className="text-xs text-slate-500">
                  Enter any final city or intermediate stop to view direct departures, official ETB fares, seat capacity, and connecting routes.
                </p>
              </div>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Destination, stop, bus plate..."
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <select
                value={destinationFilter}
                onChange={(e) => setDestinationFilter(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="All">{t.allDestinations}</option>
                {destinations.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>

              <select
                value={companyFilter}
                onChange={(e) => setCompanyFilter(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="All">{t.allCompanies}</option>
                {station.companies.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="All">{t.allStatuses}</option>
                {Object.keys(t.statusLabels).map((st) => (
                  <option key={st} value={st}>{t.statusLabels[st]}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Passenger Destination Fare & Road Distance Summary Card */}
          {selectedDestinationInfo && (
            <div className="bg-white border border-emerald-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#065F46] block">
                    Official Passenger Route &amp; Tariff Information · {selectedDestinationInfo.route.destinationId || selectedDestinationInfo.route.id}
                  </span>
                  <h3 className="text-lg font-bold text-slate-900">
                    {selectedDestinationInfo.route.startingStation || 'Adama Smart Station'} → {selectedDestinationInfo.route.destination}
                  </h3>
                  <p className="text-xs text-slate-600">
                    {selectedDestinationInfo.route.region || 'Oromia'} · {selectedDestinationInfo.route.zone || selectedDestinationInfo.route.destination} Zone
                    {selectedDestinationInfo.route.intermediateStops.length > 0
                      ? ` · Stops: ${selectedDestinationInfo.route.intermediateStops.join(' · ')}`
                      : ' · Direct Corridor'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 text-xs tabular-nums">
                <div>
                  <span className="text-[11px] text-slate-500 block">Total Road Distance</span>
                  <span className="font-mono text-base font-bold text-slate-900">
                    {selectedDestinationInfo.route.distanceKm} km
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    ~{selectedDestinationInfo.route.estimatedDurationMin} min road travel
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">Official Passenger Fare</span>
                  {selectedDestinationInfo.tariffs.length > 0 ? (
                    <div className="space-y-0.5">
                      {selectedDestinationInfo.tariffs
                        .slice()
                        .sort((a, b) => a.vehicleType.localeCompare(b.vehicleType) || (a.vehicleLevel || 0) - (b.vehicleLevel || 0))
                        .map((tf) => (
                          <span key={tf.id} className="block font-mono font-bold text-[#065F46]">
                            {tf.officialFareEtb} ETB{' '}
                            <span className="font-sans font-normal text-slate-600">
                              ({tf.vehicleType}
                              {tf.vehicleLevel ? ` · Level ${tf.vehicleLevel}` : ''} · {tf.serviceType || 'Standard'})
                            </span>
                          </span>
                        ))}
                    </div>
                  ) : (
                    <span className="font-mono text-base font-bold text-[#065F46]">
                      {selectedDestinationInfo.nextSchedule?.officialFareEtb || '—'} ETB
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">Available Vehicles</span>
                  <span className="font-mono text-base font-bold text-slate-900">
                    {selectedDestinationInfo.schedules.length} active
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    {selectedDestinationInfo.schedules.filter((s) => s.vehicle?.stationPresenceStatus === 'Inside Station').length} inside station now
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">Next Departure &amp; Gate</span>
                  <span className="font-mono text-base font-bold text-slate-900">
                    {selectedDestinationInfo.nextSchedule
                      ? `${formatTimeEAT(selectedDestinationInfo.nextSchedule.departureTime)} · ${selectedDestinationInfo.nextSchedule.gate?.gateNumber || 'TBD'}`
                      : 'No active departure'}
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    {selectedDestinationInfo.nextSchedule?.status || 'Check schedule'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Direct Departures */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide">
              Direct Departures ({filteredSchedules.length})
            </h3>
            {filteredSchedules.map(renderScheduleRow)}
            {filteredSchedules.length === 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
                <Bus className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm text-slate-600">{t.emptySchedules}</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setDestinationFilter('All');
                    setCompanyFilter('All');
                    setStatusFilter('All');
                  }}
                  className="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            )}
          </div>

          {/* Connecting Routes (Smart Journey Planner) */}
          {connectingJourneys.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <GitBranch className="w-4 h-4 text-[#065F46]" />
                <h3 className="text-sm font-bold text-slate-900">
                  Connecting Route Options (2-Leg Journeys)
                </h3>
              </div>
              <div className="space-y-3">
                {connectingJourneys.map((cj) => (
                  <div
                    key={cj.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 text-xs">
                      <p className="text-sm font-bold text-slate-900">
                        {cj.leg1.route?.origin} → {cj.transferHub} → {cj.leg2.route?.destination}
                      </p>
                      <p className="text-slate-600 tabular-nums">
                        Leg 1: {cj.leg1.route?.name} ({formatTimeEAT(cj.leg1.departureTime)}, {cj.leg1.officialFareEtb} ETB)
                        <span className="mx-1.5">·</span>
                        Transfer at {cj.transferHub} ({cj.layoverMin}m layover)
                        <span className="mx-1.5">·</span>
                        Leg 2: {cj.leg2.route?.name} ({formatTimeEAT(cj.leg2.departureTime)}, {cj.leg2.officialFareEtb} ETB)
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 tabular-nums">
                      <span className="font-mono font-bold text-sm text-[#065F46]">
                        {cj.totalFareEtb} ETB total
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectSchedule(cj.leg1)}
                        className="px-3 py-2 bg-[#4FB3DA] text-[#0F2342] text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        Book Leg 1
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectSchedule(cj.leg2)}
                        className="px-3 py-2 border border-slate-300 bg-white text-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        Book Leg 2
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* OROMIA CITIES DIRECTORY & CITY INFORMATION PAGES */}
      {tab === 'cities' && (
        <ChooseCityDirectory
          language={language}
          selectedSlug={selectedCitySlug}
          onSelectSlug={setSelectedCitySlug}
          oromiaTourismUrl={station.settings.oromiaTourismUrl}
          onGoToStation={(city) => {
            setFocusedStationCity(city);
            setFocusedStationRoutes([]);
            setTariffSearch(city.slug === 'adama' ? '' : city.nameEn);
            fetch(apiUrl(`/api/public/cities/${encodeURIComponent(city.slug)}`))
              .then((r) => (r.ok ? r.json() : null))
              .then((data) => {
                if (data && Array.isArray(data.routes)) {
                  setFocusedStationRoutes(data.routes);
                }
              })
              .catch(() => undefined);
            onTabChange('station');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onCheckDepartures={(city) => {
            setCheckHomeDest(city.slug === 'adama' ? '' : city.nameEn);
            onTabChange('check_home');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}

      {/* STATION TAB (Official Tariffs) */}
      {tab === 'station' && (
        <section className="space-y-5">
          {focusedStationCity && (
            <div className="rounded-2xl bg-[#0F2342] text-white p-5 sm:p-6 space-y-4 border border-[#1D6BFF]/30">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#22D3EE]">
                    <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {focusedStationCity.zone} · {focusedStationCity.region}
                    </span>
                  </span>
                  <h3 className="font-display text-xl sm:text-2xl font-bold">
                    {focusedStationCity.station?.name || `${focusedStationCity.nameEn} Bus Station`}
                  </h3>
                  <p className="text-xs text-slate-300">
                    {focusedStationCity.station?.address} · {focusedStationCity.station?.openingHours}
                    {focusedStationCity.station?.phone ? ` · ${focusedStationCity.station.phone}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setCheckHomeDest(
                        focusedStationCity.slug === 'adama' ? '' : focusedStationCity.nameEn
                      );
                      onTabChange('check_home');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#1D6BFF] hover:bg-[#1558D6] text-xs font-bold text-white cursor-pointer"
                  >
                    Check Live Departures
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCitySlug(focusedStationCity.slug);
                      onTabChange('cities');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-[#22D3EE]/40 text-xs font-bold text-white cursor-pointer"
                  >
                    Back to {focusedStationCity.nameEn} Info
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFocusedStationCity(null);
                      setFocusedStationRoutes([]);
                      setTariffSearch('');
                    }}
                    className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    Show All
                  </button>
                </div>
              </div>

              {focusedStationRoutes.length > 0 && (
                <div className="rounded-xl bg-white/10 border border-white/10 overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[520px]">
                    <thead className="text-[#22D3EE] border-b border-white/10">
                      <tr>
                        <th className="px-3 py-2">Route</th>
                        <th className="px-3 py-2">Vehicle</th>
                        <th className="px-3 py-2">Distance</th>
                        <th className="px-3 py-2">Est. Time</th>
                        <th className="px-3 py-2 text-right">Official Fare</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {focusedStationRoutes.map((rt) => (
                        <tr key={rt.id}>
                          <td className="px-3 py-2 font-semibold text-white">
                            {rt.originCity} → {rt.destinationCityName}
                          </td>
                          <td className="px-3 py-2 text-slate-200">{rt.vehicleType}</td>
                          <td className="px-3 py-2 font-mono tabular-nums text-slate-200">
                            {rt.distanceKm} km
                          </td>
                          <td className="px-3 py-2 font-mono tabular-nums text-slate-200">
                            {rt.travelTimeMin} min
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-bold text-[#22D3EE] tabular-nums">
                            {rt.officialFareEtb} ETB
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{t.officialTariffsTitle}</h3>
                <p className="text-xs text-slate-600 mt-0.5">{t.officialTariffNotice}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
                  {(
                    [
                      ['all', 'All'],
                      ['1', 'Minibus L1'],
                      ['2', 'Minibus L2'],
                      ['3', 'Minibus L3'],
                    ] as const
                  ).map(([lvl, label]) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setTariffLevelFilter(lvl)}
                      className={`px-2.5 py-1 font-semibold rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                        tariffLevelFilter === lvl
                          ? 'bg-white text-[#065F46] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={tariffSearch}
                  onChange={(e) => setTariffSearch(e.target.value)}
                  placeholder="Filter destination..."
                  className="w-full sm:w-52 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 pr-4">Route &amp; Origin</th>
                    <th className="py-2.5 px-4">Road KM</th>
                    <th className="py-2.5 px-4">Category &amp; Service</th>
                    <th className="py-2.5 px-4">Official Fare</th>
                    <th className="py-2.5 pl-4">Effective Date &amp; Ref</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {station.tariffs
                    .filter((trf) => {
                      if (tariffLevelFilter !== 'all') {
                        if (trf.vehicleType !== 'Minibus' || String(trf.vehicleLevel || 1) !== tariffLevelFilter) {
                          return false;
                        }
                      }
                      const route = station.routes.find((r) => r.id === trf.routeId);
                      return (
                        !tariffSearch.trim() ||
                        route?.name.toLowerCase().includes(tariffSearch.toLowerCase()) ||
                        route?.destination.toLowerCase().includes(tariffSearch.toLowerCase()) ||
                        (route?.destinationId || '').toLowerCase().includes(tariffSearch.toLowerCase())
                      );
                    })
                    .map((trf) => {
                      const route = station.routes.find((r) => r.id === trf.routeId);
                      return (
                        <tr key={trf.id}>
                          <td className="py-3 pr-4">
                            <span className="font-medium text-slate-900 block">{route?.name}</span>
                            <span className="text-[11px] text-slate-500">
                              {route?.startingStation || 'Adama Smart Station'} · {route?.destinationId || trf.routeId} ({route?.region || 'Oromia'})
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums">
                            {route ? `${route.distanceKm} km` : '—'}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {trf.vehicleType}
                            {trf.vehicleLevel ? ` · Level ${trf.vehicleLevel}` : ''} · {trf.serviceType || 'Standard'}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-[#065F46] tabular-nums">
                            {trf.officialFareEtb} ETB
                            {trf.previousFareEtb && (
                              <span className="ml-2 text-[11px] font-normal text-slate-400 line-through">
                                {trf.previousFareEtb} ETB
                              </span>
                            )}
                          </td>
                          <td className="py-3 pl-4 text-xs text-slate-500 font-mono tabular-nums">
                            {trf.effectiveDate} · {trf.authorityRef}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* PROFILE TAB */}
      {tab === 'profile' && (
        <section className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-5">
            <PWAInstallButton variant="card" />
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">{t.languageLabel}</h2>
                <MapPin className="w-4 h-4 text-[#065F46]" />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {[
                  { code: 'en', label: 'English' },
                  { code: 'om', label: 'Afaan Oromoo' },
                  { code: 'am', label: 'አማርኛ' },
                  { code: 'ti', label: 'ትግርኛ' },
                  { code: 'wal', label: 'Wolayttattuwa' },
                ].map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => onLanguageChange(lang.code as LanguageCode)}
                    className={`min-h-[44px] px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer break-words ${
                      language === lang.code
                        ? 'bg-[#0F2342] text-white border-[#1D6BFF] ring-1 ring-[#22D3EE]/50'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:border-[#4FB3DA]/60'
                    }`}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              {user ? (
                <>
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-[#065F46] font-semibold uppercase tracking-wide">
                        {user.role.replace('_', ' ')}
                      </span>
                      {(user.authProvider === 'google' || user.authProvider === 'apple') && (
                        <span className="text-[11px] font-medium text-slate-500">
                          {user.authProvider === 'google' ? 'Google account' : 'Apple account'}
                        </span>
                      )}
                    </div>
                    <h3 className="text-lg font-bold text-slate-900">{user.fullName}</h3>
                    <p className="text-xs text-slate-500 font-mono break-all">
                      {user.email}
                      {user.phone ? ` · ${user.phone}` : ''}
                    </p>
                  </div>
                  <div className="border-t border-slate-200 pt-3 space-y-2">
                    <span className="text-xs font-semibold text-slate-800 block">Notification Preferences</span>
                    {(
                      [
                        ['departureReminders', 'Departure reminders'],
                        ['gateChanges', 'Gate & boarding updates'],
                        ['boardingAlerts', 'Boarding closing alerts'],
                        ['announcements', 'Station announcements'],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="flex items-center justify-between text-xs text-slate-700 py-1 cursor-pointer">
                        <span>{label}</span>
                        <input
                          type="checkbox"
                          checked={user.notificationPrefs[key]}
                          onChange={() => handleToggleNotifPref(key)}
                          className="w-4 h-4 accent-[#065F46]"
                        />
                      </label>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="w-full min-h-[44px] py-2 border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    {t.signOut}
                  </button>

                  {user.role === 'passenger' && onDeleteAccount && (
                    <PassengerDeleteAccountControl
                      language={language}
                      onDeleteAccount={onDeleteAccount}
                    />
                  )}
                </>
              ) : (
                <div className="space-y-3">
                  <h3 className="text-base font-bold text-slate-900">Account &amp; Role Portals</h3>
                  <p className="text-xs text-slate-500">
                    {language === 'om'
                      ? 'Imaltoonni Google ykn Apple waliin seenu. Hojjettoonni maqaa fayyadamaa ykn imeelii fi jecha icciitiin seenu.'
                      : language === 'am'
                      ? 'ተጓዦች በGoogle ወይም በApple ይግቡ። ሰራተኞች በተጠቃሚ ስም ወይም ኢሜይል እና የይለፍ ቃል ይግቡ።'
                      : 'Passengers sign in with Google or Apple. Staff sign in with username or email and password.'}
                  </p>
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="w-full min-h-[44px] py-2.5 bg-[#0F2342] hover:bg-[#1D6BFF] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    {t.signIn}
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#065F46]" />
                  <span>In-App Notifications</span>
                </h3>
                {user && notifications.some((n) => !n.read) && (
                  <button
                    type="button"
                    onClick={handleMarkNotificationsRead}
                    className="text-xs font-semibold text-[#065F46] hover:underline cursor-pointer"
                  >
                    Mark all read
                  </button>
                )}
              </div>
              {notifications.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  {user ? 'You are caught up on all station alerts.' : 'Sign in to view personalized departure and ticket notifications.'}
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {notifications.map((n) => (
                    <div key={n.id} className="py-3 flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">{n.title}</span>
                          {!n.read && (
                            <span className="text-[11px] font-semibold text-[#065F46] flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> New
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600">{n.message}</p>
                        {(n.newsSlug || n.newsPostId) && (
                          <button
                            type="button"
                            onClick={() => onOpenNewsArticle?.(n.newsSlug || n.newsPostId)}
                            className="text-[11px] font-semibold text-[#065F46] hover:underline cursor-pointer"
                          >
                            {t.newsReadMoreBtn} →
                          </button>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                        {formatTimeEAT(n.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {user && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h3 className="text-base font-bold text-slate-900">Your Submitted Reports</h3>
                {myReports.length === 0 ? (
                  <p className="text-xs text-slate-500">No reports submitted under this account.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {myReports.map((r) => (
                      <div key={r.id} className="py-3 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-slate-800">{r.referenceCode}</span>
                          <StatusText status={r.status} />
                        </div>
                        <p className="text-xs text-slate-700">{r.description}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {tab === 'help' && (
        <HelpCenterView
          section={helpSection}
          onSectionChange={(next) => onHelpSectionChange?.(next)}
          station={station}
          language={language}
          onOpenLiveDepartures={() => {
            onTabChange('check_home');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenStationInfo={() => {
            onTabChange('station');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenNews={() => {
            onOpenNewsArticle?.(undefined);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}
    </motion.div>
  );
};

const DELETE_COPY: Record<
  'en' | 'om' | 'am',
  {
    trigger: string;
    confirmPrompt: string;
    confirmBtn: string;
    deleting: string;
    cancel: string;
    errorFallback: string;
  }
> = {
  en: {
    trigger: 'Delete Account',
    confirmPrompt: 'Delete your passenger account permanently? This removes your name, email, and notifications and signs you out.',
    confirmBtn: 'Yes, delete my account',
    deleting: 'Deleting...',
    cancel: 'Cancel',
    errorFallback: 'Could not delete your account. Please try again.',
  },
  om: {
    trigger: 'Herrega Haqi',
    confirmPrompt: 'Herrega imaltootaa keessan dhaabbataan haquu barbaadduu? Maqaan, imeeliin fi beeksisoonni ni haqamu.',
    confirmBtn: 'Eeyyee, herrega koo haqi',
    deleting: 'Haqaa jira...',
    cancel: 'Dhiisi',
    errorFallback: 'Herrega keessan haquu hin dandeenye. Irra deebi’aa yaalaa.',
  },
  am: {
    trigger: 'መለያ ሰርዝ',
    confirmPrompt: 'የተጓዥ መለያዎን እስከመጨረሻው መሰረዝ ይፈልጋሉ? ስምዎ፣ ኢሜይልዎ እና ማሳወቂያዎችዎ ይሰረዛሉ።',
    confirmBtn: 'አዎ፣ መለያዬን ሰርዝ',
    deleting: 'በመሰረዝ ላይ...',
    cancel: 'ተወው',
    errorFallback: 'መለያዎን መሰረዝ አልተቻለም። እባክዎ እንደገና ይሞክሩ።',
  },
};

const PassengerDeleteAccountControl: React.FC<{
  language: LanguageCode;
  onDeleteAccount: () => Promise<void> | void;
}> = ({ language, onDeleteAccount }) => {
  const c = language === 'om' ? DELETE_COPY.om : language === 'am' ? DELETE_COPY.am : DELETE_COPY.en;
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    setBusy(true);
    setError(null);
    try {
      await onDeleteAccount();
    } catch (err) {
      setError(err instanceof Error ? err.message : c.errorFallback);
      setBusy(false);
    }
  }

  if (!confirming) {
    return (
      <div className="pt-1 border-t border-slate-100">
        <button
          type="button"
          onClick={() => {
            setConfirming(true);
            setError(null);
          }}
          className="w-full min-h-[40px] py-2 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
        >
          {c.trigger}
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-3 space-y-2.5">
      <p className="text-xs text-red-900 leading-relaxed">{c.confirmPrompt}</p>
      {error && (
        <p className="text-[11px] font-medium text-red-700" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={handleConfirm}
          className="flex-1 min-h-[40px] px-3 py-2 bg-red-700 hover:bg-red-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60"
        >
          {busy ? c.deleting : c.confirmBtn}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setConfirming(false);
            setError(null);
          }}
          className="min-h-[40px] px-3 py-2 bg-white border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-60"
        >
          {c.cancel}
        </button>
      </div>
    </div>
  );
};

