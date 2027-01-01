import {
  ArrowRight,
  BusFront,
  Check,
  CheckCircle2,
  ChevronDown,
  Compass,
  CreditCard,
  ExternalLink,
  Globe,
  HelpCircle,
  Home,
  MapPin,
  Menu,
  Newspaper,
  QrCode,
  Radio,
  Search,
  User as UserIcon,
  X,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Card, Input } from '@/components/ui';
import { AdminDashboard } from '@/features/admin/AdminDashboard';
import { AdminExitFeeManager } from '@/features/finance/AdminExitFeeManager';
import { AdminFinancePanel } from '@/features/finance/AdminFinancePanel';
import { AdminPaymentReviewPanel } from '@/features/finance/AdminPaymentReviewPanel';
import { AuthModal } from '@/features/auth/AuthModal';
import { BusDetailModal } from '@/features/booking/BusDetailModal';
import type { LiveConnectionState } from '@/features/departures/CheckFromHomeDashboard';
import { ControlCenterDashboard } from '@/features/admin/ControlCenterDashboard';
import { DriverPortal } from '@/features/driver/DriverPortal';
import { OfflineIndicator } from '@/components/layout/OfflineIndicator';
import { PassengerPortal, type PassengerTab } from '@/features/passenger/PassengerPortal';
import { PWAInstallButton } from '@/components/layout/PWAInstallButton';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { StaffAccessPage } from '@/features/auth/StaffAccessPage';
import { StationAssistantWidget } from '@/features/help/StationAssistantWidget';
import { StationGateScanner } from '@/features/gate/StationGateScanner';
import { getTranslations } from '@/i18n/translations';
import {
  apiRequest,
  type InAppNotification,
  type PassengerReport,
  type PublicScheduleView,
  type PublicStationBundle,
  type QueueEntry,
<<<<<<< Updated upstream
  type Ticket, apiUrl, } from '@/lib/api';
import { HELP_TRANSLATIONS, type HelpSectionId } from '@/i18n/helpI18n';
import { restoreOriginalDomText, translateDomToTigrinya } from '@/i18n/translateClient';
import type { LanguageCode, UserAccount } from '@/types';
=======
  type Ticket, apiUrl, } from './lib/api';
import { getManagingAgencyName } from './lib/agency';
import { HELP_TRANSLATIONS, type HelpSectionId } from './lib/helpI18n';
import { restoreOriginalDomText, translateDomToTigrinya } from './lib/translateClient';
import { getRoleDisplayLabel } from './lib/vehicleLevels';
import type { LanguageCode, UserAccount } from './types';
>>>>>>> Stashed changes

type ActivePortal = 'passenger' | 'driver' | 'admin' | 'control_center' | 'logistics';

const LANGUAGE_STORAGE_KEY = 'adama_preferred_language';
const VALID_LANGUAGES: ReadonlyArray<LanguageCode> = ['en', 'om', 'am', 'ti', 'wal'];

function readInitialLanguage(): LanguageCode {
  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved && VALID_LANGUAGES.includes(saved as LanguageCode)) {
      return saved as LanguageCode;
    }
  } catch {
    // ignore storage access errors
  }
  return 'en';
}

const NAVBAR_LANGUAGES: ReadonlyArray<{
  code: LanguageCode;
  short: string;
  label: string;
  meta?: string;
}> = [
  { code: 'en', short: 'EN', label: 'English' },
  { code: 'om', short: 'OM', label: 'Afaan Oromoo' },
  { code: 'am', short: 'አማ', label: 'አማርኛ' },
  { code: 'ti', short: 'ትግ', label: 'ትግርኛ', meta: 'Auto' },
  { code: 'wal', short: 'WAL', label: 'Wolayttattuwa', meta: 'Draft' },
];

export default function App() {
  const [language, setLanguage] = useState<LanguageCode>(() => readInitialLanguage());
  const [translateUnavailable, setTranslateUnavailable] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [autoNoteDismissed, setAutoNoteDismissed] = useState(false);
  const [langActiveIdx, setLangActiveIdx] = useState(0);
  const t = getTranslations(language);
  const helpContent = HELP_TRANSLATIONS[language];

  // Auth token kept strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserAccount | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [activePortal, setActivePortal] = useState<ActivePortal>('passenger');
  const [stationEmployeeTab, setStationEmployeeTab] = useState<'gate_access' | 'payments'>('gate_access');
  const [passengerTab, setPassengerTab] = useState<PassengerTab>('home');
  const [isStaffAccessRoute, setIsStaffAccessRoute] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.location.pathname.replace(/\/+$/, '') === '/staff-access' : false
  );

  useEffect(() => {
    const syncRoute = () => {
      setIsStaffAccessRoute(window.location.pathname.replace(/\/+$/, '') === '/staff-access');
    };
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

  const [station, setStation] = useState<PublicStationBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [liveState, setLiveState] = useState<LiveConnectionState>('connecting');
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(() => new Date().toISOString());
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  const [myTickets, setMyTickets] = useState<Ticket[]>([]);
  const [myQueues, setMyQueues] = useState<QueueEntry[]>([]);
  const [myReports, setMyReports] = useState<PassengerReport[]>([]);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [selectedSchedule, setSelectedSchedule] = useState<PublicScheduleView | null>(null);
  const [selectedNewsPostId, setSelectedNewsPostId] = useState<string | null>(null);
  const [selectedCitySlug, setSelectedCitySlug] = useState<string | null>(null);
  const [cityMenuOpen, setCityMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileCitiesExpanded, setMobileCitiesExpanded] = useState(false);
  const [publishedCities, setPublishedCities] = useState<
    { id: string; slug: string; nameEn: string; nameOm: string; nameAm: string; zone: string }[]
  >([]);
  const cityMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileCityMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileNavBtnRef = useRef<HTMLButtonElement | null>(null);
  const cityButtonRef = useRef<HTMLButtonElement | null>(null);
  const cityHoverCloseTimerRef = useRef<number | null>(null);

  const oromiaCitiesLabel =
    language === 'om'
      ? 'Magaalota Oromiyaa'
      : language === 'am'
      ? 'የኦሮሚያ ከተሞች'
      : 'Oromia Cities';

  const visitOromiaLabel =
    language === 'om'
      ? 'Oromiyaa Daawwadhu'
      : language === 'am'
      ? 'ኦሮሚያን ይጎብኙ'
      : 'Visit Oromia';

  const safeOromiaTourismUrl = useMemo(() => {
    const raw = (station?.settings.oromiaTourismUrl || '').trim();
    if (!raw) return null;
    try {
      const parsed = new URL(raw);
      return parsed.protocol === 'https:' && parsed.hostname ? parsed.toString() : null;
    } catch {
      return null;
    }
  }, [station?.settings.oromiaTourismUrl]);

  const openCityMenu = useCallback(() => {
    if (cityHoverCloseTimerRef.current !== null) {
      window.clearTimeout(cityHoverCloseTimerRef.current);
      cityHoverCloseTimerRef.current = null;
    }
    setHelpMenuOpen(false);
    setLangMenuOpen(false);
    setHeaderSearchOpen(false);
    setCityMenuOpen(true);
  }, []);

  const scheduleCloseCityMenu = useCallback(() => {
    if (cityHoverCloseTimerRef.current !== null) {
      window.clearTimeout(cityHoverCloseTimerRef.current);
    }
    cityHoverCloseTimerRef.current = window.setTimeout(() => {
      setCityMenuOpen(false);
      cityHoverCloseTimerRef.current = null;
    }, 220);
  }, []);

  useEffect(() => {
    return () => {
      if (cityHoverCloseTimerRef.current !== null) {
        window.clearTimeout(cityHoverCloseTimerRef.current);
      }
    };
  }, []);

  const fetchPublishedCities = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/api/public/cities'));
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.cities)) {
        const list = [...data.cities].sort((a, b) => {
          const priority = (slug: string) =>
            slug === 'adama' ? 0 : slug === 'bale-robe' ? 1 : 2;
          const diff = priority(a.slug) - priority(b.slug);
          return diff !== 0 ? diff : a.nameEn.localeCompare(b.nameEn);
        });
        setPublishedCities(list);
      }
    } catch {
      // keep existing list
    }
  }, []);

  useEffect(() => {
    void fetchPublishedCities();
  }, [fetchPublishedCities]);

  const fetchPublicStation = useCallback(async () => {
    try {
      const data = await apiRequest<PublicStationBundle>('/api/public/station');
      setStation(data);
      setLastSyncedAt(data.serverGeneratedAt || new Date().toISOString());
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to reach Adama Smart Station server.');
      setLiveState('delayed');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchUserData = useCallback(async () => {
    if (!token || !user) {
      setMyTickets([]);
      setMyQueues([]);
      setMyReports([]);
      setNotifications([]);
      return;
    }
    try {
      const [tktRes, qRes, repRes, ntfRes] = await Promise.all([
        apiRequest<{ tickets: Ticket[] }>('/api/tickets/mine', { token }),
        apiRequest<{ queues: QueueEntry[] }>('/api/queues', { token }),
        apiRequest<{ reports: PassengerReport[] }>('/api/reports', { token }),
        apiRequest<{ notifications: InAppNotification[] }>('/api/notifications', { token }),
      ]);
      setMyTickets(tktRes.tickets);
      setMyQueues(qRes.queues);
      setMyReports(repRes.reports);
      setNotifications(ntfRes.notifications);
    } catch {
      // ignore transient refresh error
    }
  }, [token, user]);

  useEffect(() => {
    fetchPublicStation();

    let eventSource: EventSource | null = null;
    if (typeof window !== 'undefined' && 'EventSource' in window) {
      eventSource = new EventSource(apiUrl('/api/public/stream'));
      eventSource.onopen = () => {
        setLiveState('live');
      };
      eventSource.addEventListener('station_update', (evt) => {
        try {
          const data = JSON.parse((evt as MessageEvent<string>).data) as PublicStationBundle;
          setStation(data);
          setLastSyncedAt(data.serverGeneratedAt || new Date().toISOString());
          setLiveState('live');
          setLoadError(null);
          setLoading(false);
        } catch {
          // ignore malformed SSE event frame
        }
      });
      eventSource.onerror = () => {
        setLiveState('delayed');
      };
    } else {
      setLiveState('delayed');
    }

    // Fallback poll keeps data reasonably fresh even if SSE drops behind a proxy
    const timer = setInterval(fetchPublicStation, 25_000);
    return () => {
      clearInterval(timer);
      if (eventSource) {
        eventSource.close();
      }
    };
  }, [fetchPublicStation]);

  useEffect(() => {
    fetchUserData();
  }, [fetchUserData]);

  function resetLanguageToEnglish() {
    if (language === 'ti') {
      restoreOriginalDomText(document.getElementById('root'));
    }
    try {
      window.localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    } catch {
      // ignore storage access errors
    }
    setLanguage('en');
  }

  function handleAuthenticated(newToken: string, newUser: UserAccount) {
    setToken(newToken);
    setUser(newUser);
    if (typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/staff-access') {
      window.history.replaceState(null, '', '/');
      setIsStaffAccessRoute(false);
    }
    // Automatically route role users into their dedicated operational portal
    if (newUser.role === 'driver') {
      setActivePortal('driver');
    } else if (newUser.role === 'station_employee') {
      setActivePortal('logistics');
    } else if (
      newUser.role === 'city_police' ||
      newUser.role === 'traffic_police' ||
      newUser.role === 'station_admin' ||
      newUser.role === 'super_admin'
    ) {
      setActivePortal('control_center');
    } else if (newUser.role === 'company_admin') {
      setActivePortal('admin');
    } else {
      setActivePortal('passenger');
      setPassengerTab('profile');
    }
  }

  async function handleSignOut() {
    const activeToken = token;
    setToken(null);
    setUser(null);
    setActivePortal('passenger');
    setPassengerTab('home');
    resetLanguageToEnglish();
    try {
      await fetch(apiUrl('/api/auth/logout'), {
        method: 'POST',
        credentials: 'include',
        headers: activeToken ? { Authorization: `Bearer ${activeToken}` } : {},
      });
    } catch {
      // session already cleared locally
    }
  }

  async function handleDeleteAccount() {
    if (!token) return;
    await apiRequest('/api/auth/account', { method: 'DELETE', token });
    setToken(null);
    setUser(null);
    setMyTickets([]);
    setMyQueues([]);
    setMyReports([]);
    setNotifications([]);
    setActivePortal('passenger');
    setPassengerTab('home');
    resetLanguageToEnglish();
  }

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      if (language === 'en') {
        window.localStorage.removeItem(LANGUAGE_STORAGE_KEY);
      } else {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
      }
    } catch {
      // ignore storage quota / privacy mode errors
    }
    if (language === 'ti') {
      setAutoNoteDismissed(false);
    }
  }, [language]);

  function handleLanguageChange(lang: LanguageCode) {
    if (language === 'ti' && lang !== 'ti') {
      restoreOriginalDomText(document.getElementById('root'));
    }
    setLanguage(lang);
    try {
      if (lang === 'en') {
        window.localStorage.removeItem(LANGUAGE_STORAGE_KEY);
      } else {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
      }
    } catch {
      // ignore storage errors
    }
  }

  async function handleCancelTicket(ticketId: string) {
    if (!token) return;
    try {
      await apiRequest(`/api/tickets/${ticketId}/cancel`, { method: 'POST', token });
      await Promise.all([fetchPublicStation(), fetchUserData()]);
    } catch {
      // handled cleanly on reload
    }
  }

  function handleTicketBooked(ticket: Ticket, keepOpen = false) {
    setMyTickets((prev) => [ticket, ...prev]);
    if (!keepOpen) {
      setSelectedSchedule(null);
      setActivePortal('passenger');
      setPassengerTab('profile');
    }
    fetchPublicStation();
    fetchUserData();
  }

  function handleOpenNewsArticle(postIdOrSlug?: string) {
    setSelectedNewsPostId(postIdOrSlug ?? null);
    setActivePortal('passenger');
    setPassengerTab('news');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;

  const rolePortalLabel =
    user?.role === 'driver'
      ? t.navDriver
      : user?.role === 'station_employee'
      ? 'Station Employee'
      : user?.role === 'company_admin'
      ? t.navCompany
      : user?.role === 'city_police' ||
        user?.role === 'traffic_police' ||
        user?.role === 'station_admin' ||
        user?.role === 'super_admin'
      ? t.navControlCenter
      : null;

  const rolePortalTarget: ActivePortal | null =
    user?.role === 'driver'
      ? 'driver'
      : user?.role === 'station_employee'
      ? 'logistics'
      : user?.role === 'company_admin'
      ? 'admin'
      : user?.role === 'city_police' ||
        user?.role === 'traffic_police' ||
        user?.role === 'station_admin' ||
        user?.role === 'super_admin'
      ? 'control_center'
      : null;

  const [scrolledOverHero, setScrolledOverHero] = useState(false);
  const [headerSearchOpen, setHeaderSearchOpen] = useState(false);
  const [headerSearchQuery, setHeaderSearchQuery] = useState('');
  const [headerSearchActiveIdx, setHeaderSearchActiveIdx] = useState(-1);
  const [headerSearchDestination, setHeaderSearchDestination] = useState('');
  const [headerSearchKey, setHeaderSearchKey] = useState(0);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [helpMenuOpen, setHelpMenuOpen] = useState(false);
  const [helpSection, setHelpSection] = useState<HelpSectionId>('help_info');

  const headerRef = useRef<HTMLElement | null>(null);
  const headerSearchInputRef = useRef<HTMLInputElement | null>(null);
  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const langButtonRef = useRef<HTMLButtonElement | null>(null);
  const langOptionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const helpMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileHelpMenuRef = useRef<HTMLDivElement | null>(null);

  const openHelpSection = useCallback((sectionId: HelpSectionId) => {
    setHelpSection(sectionId);
    setActivePortal('passenger');
    setPassengerTab('help');
    setHelpMenuOpen(false);
    setLangMenuOpen(false);
    setHeaderSearchOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const root = document.getElementById('root');
    if (language !== 'ti') {
      restoreOriginalDomText(root);
      setTranslateUnavailable(false);
      setIsTranslating(false);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled || !root) return;
      setIsTranslating(true);
      const result = await translateDomToTigrinya(root, controller.signal);
      if (!cancelled) {
        setIsTranslating(false);
        setTranslateUnavailable(result.unavailable);
      }
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [language, activePortal, passengerTab, helpSection, loading, authModalOpen, helpMenuOpen, headerSearchOpen, selectedSchedule]);

  useEffect(() => {
    function handleScroll() {
      setScrolledOverHero(window.scrollY > 48);
    }
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (!langMenuOpen) return;
    const currentIdx = Math.max(
      0,
      NAVBAR_LANGUAGES.findIndex((item) => item.code === language)
    );
    setLangActiveIdx(currentIdx);
    const focusTimer = window.setTimeout(() => {
      langOptionRefs.current[currentIdx]?.focus();
    }, 30);

    function handleOutside(e: MouseEvent) {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setLangMenuOpen(false);
        langButtonRef.current?.focus();
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [langMenuOpen, language]);

  useEffect(() => {
    if (!helpMenuOpen) return;
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      const inDesktop = helpMenuRef.current?.contains(target) ?? false;
      const inMobile = mobileHelpMenuRef.current?.contains(target) ?? false;
      if (!inDesktop && !inMobile) {
        setHelpMenuOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setHelpMenuOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [helpMenuOpen]);

  useEffect(() => {
    if (!cityMenuOpen) return;
    void fetchPublishedCities();
    function handleOutside(e: MouseEvent | TouchEvent) {
      const target = e.target as Node;
      const inDesktop = cityMenuRef.current?.contains(target) ?? false;
      const inMobile = mobileCityMenuRef.current?.contains(target) ?? false;
      if (!inDesktop && !inMobile) {
        setCityMenuOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setCityMenuOpen(false);
        if (cityMenuRef.current?.contains(document.activeElement)) {
          cityButtonRef.current?.focus();
        }
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [cityMenuOpen, fetchPublishedCities]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    void fetchPublishedCities();
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMobileNavOpen(false);
        mobileNavBtnRef.current?.focus();
      }
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKey);
    };
  }, [mobileNavOpen, fetchPublishedCities]);

  useEffect(() => {
    if (!headerSearchOpen) return;
    const timer = window.setTimeout(() => {
      headerSearchInputRef.current?.focus();
    }, 60);
    function handleOutside(e: MouseEvent) {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setHeaderSearchOpen(false);
        setHeaderSearchActiveIdx(-1);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handleOutside);
    };
  }, [headerSearchOpen]);

  const headerSearchSuggestions = useMemo(() => {
    const list = station?.trafficSummary.destinationBreakdown || [];
    const q = headerSearchQuery.trim().toLowerCase();
    const filtered = q
      ? list.filter(
          (d) =>
            d.destination.toLowerCase().includes(q) ||
            (d.region || '').toLowerCase().includes(q) ||
            (d.zone || '').toLowerCase().includes(q)
        )
      : list;
    return filtered.slice(0, 6);
  }, [station, headerSearchQuery]);

  const isFullBleedHome = activePortal === 'passenger' && passengerTab === 'home' && Boolean(station);
  const useTransparentHeroNav = isFullBleedHome && !scrolledOverHero && !headerSearchOpen;

  function handleNavbarSearchClick() {
    setLangMenuOpen(false);
    setHeaderSearchOpen((prev) => !prev);
    setHeaderSearchActiveIdx(-1);
  }

  function submitHeaderSearch(chosenDestination?: string) {
    const target = (chosenDestination ?? headerSearchQuery).trim();
    setHeaderSearchDestination(target);
    setHeaderSearchKey((prev) => prev + 1);
    setHeaderSearchOpen(false);
    setHeaderSearchActiveIdx(-1);
    setActivePortal('passenger');
    setPassengerTab('check_home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleHeaderSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHeaderSearchActiveIdx((prev) =>
        headerSearchSuggestions.length === 0 ? -1 : (prev + 1) % headerSearchSuggestions.length
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHeaderSearchActiveIdx((prev) =>
        headerSearchSuggestions.length === 0
          ? -1
          : (prev - 1 + headerSearchSuggestions.length) % headerSearchSuggestions.length
      );
    } else if (e.key === 'Escape') {
      setHeaderSearchOpen(false);
      setHeaderSearchActiveIdx(-1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (headerSearchActiveIdx >= 0 && headerSearchSuggestions[headerSearchActiveIdx]) {
        submitHeaderSearch(headerSearchSuggestions[headerSearchActiveIdx].destination);
      } else {
        submitHeaderSearch();
      }
    }
  }

  const utilityAndOfflineStrip =
    rolePortalLabel && rolePortalTarget ? (
      <div className="flex items-center justify-end lg:hidden">
        <div className="flex items-center gap-1 p-0.5 bg-slate-200/80 rounded-lg">
          <button
            type="button"
            onClick={() => setActivePortal('passenger')}
            className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
              activePortal === 'passenger' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Passenger
          </button>
          <button
            type="button"
            onClick={() => setActivePortal(rolePortalTarget)}
            className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
              activePortal === rolePortalTarget ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {rolePortalLabel}
          </button>
        </div>
      </div>
    ) : null;

  if (isStaffAccessRoute && !user) {
    return (
      <MotionConfig reducedMotion="user">
        <StaffAccessPage
          language={language}
          settings={station?.settings}
          onAuthenticated={handleAuthenticated}
          onBackHome={() => {
            window.history.replaceState(null, '', '/');
            setIsStaffAccessRoute(false);
          }}
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-[100svh] flex flex-col bg-[#F6F8F7] text-slate-900 pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-8">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {/* Floating Overlay Header (Transparent Over Dusk Hero -> Frosted White on Scroll/Inner Views) */}
      <header
        ref={headerRef}
        className={`${
          isFullBleedHome ? 'fixed top-0 inset-x-0' : 'sticky top-0'
        } z-30 pt-[env(safe-area-inset-top)] transition-all duration-300 ${
          useTransparentHeroNav
            ? 'bg-transparent text-white'
            : 'bg-white/95 backdrop-blur-md border-b border-slate-200 text-slate-900 shadow-xs'
        }`}
      >
        <div
          className={`max-w-7xl mx-auto px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 ${
            useTransparentHeroNav ? 'py-3 sm:py-5 lg:py-6' : 'h-14 sm:h-16 lg:h-20'
          }`}
        >
          {/* Left: Mobile Hamburger + Brand Mark */}
          <div className="flex items-center gap-2 min-w-0 shrink sm:shrink-0">
            <button
              ref={mobileNavBtnRef}
              type="button"
              onClick={() => {
                setHelpMenuOpen(false);
                setLangMenuOpen(false);
                setCityMenuOpen(false);
                setHeaderSearchOpen(false);
                setMobileNavOpen(true);
              }}
              aria-label="Open navigation menu"
              aria-expanded={mobileNavOpen}
              aria-controls="mobile-side-drawer"
              className={`lg:hidden inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full border transition-colors shrink-0 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE] ${
                useTransparentHeroNav
                  ? 'border-[#22D3EE]/50 bg-[#0F2342]/80 text-white hover:bg-[#0F2342]'
                  : 'border-slate-200 bg-white text-[#0F2342] hover:bg-slate-100'
              }`}
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                setActivePortal('passenger');
                setPassengerTab('home');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`flex items-center gap-1.5 sm:gap-2 text-left min-w-0 shrink sm:shrink-0 min-h-[44px] cursor-pointer transition-colors ${
                useTransparentHeroNav
                  ? 'bg-transit-navy/90 px-2.5 sm:px-4 py-1 rounded-full border border-white/15 shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white'
                  : 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-transit-navy rounded-full'
              }`}
            >
              {station?.settings.stationLogoDataUrl ? (
                <img
                  src={station.settings.stationLogoDataUrl}
                  alt="Adama Smart Station official logo"
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-full object-contain shrink-0"
                />
            ) : (
              <span className="inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#4FB3DA] text-[#0F2342] shadow-sm shrink-0">
                <BusFront className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              </span>
            )}
            <span
              className={`font-display text-sm sm:text-lg lg:text-[22px] lg:leading-[28px] font-normal tracking-tight whitespace-nowrap truncate ${
                useTransparentHeroNav ? 'text-white' : 'text-transit-navy'
              }`}
            >
              <span className="sm:hidden">Adama</span>
              <span
                className={`hidden sm:inline uppercase font-bold tracking-[0.09em] text-[15px] lg:text-[18px] leading-none ${
                  useTransparentHeroNav
                    ? 'text-white drop-shadow-[0_1px_2px_rgba(15,35,66,0.45)]'
                    : 'text-[#0F2342]'
                }`}
              >
                {t.brandName}
              </span>
            </span>
            </button>
          </div>

          {/* Center: Primary Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className={`hidden lg:flex items-center gap-1.5 shrink-0 transition-all duration-200 ${
              useTransparentHeroNav ? 'text-white/90' : 'text-slate-700'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setActivePortal('passenger');
                setPassengerTab('home');
              }}
              className={`px-4 py-2 rounded-full text-[13px] font-semibold tracking-[0.02em] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                activePortal === 'passenger' && passengerTab === 'home'
                  ? 'bg-[#4FB3DA] text-[#0F2342] shadow-sm'
                  : useTransparentHeroNav
                  ? 'text-white/90 hover:bg-white/15 hover:text-white'
                  : 'text-slate-700 hover:bg-white hover:text-[#0F2342]'
              }`}
            >
              {t.navHome}
            </button>
            <button
              type="button"
              onClick={() => {
                setActivePortal('passenger');
                setPassengerTab('check_home');
              }}
              className={`px-4 py-2 rounded-full text-[13px] font-semibold tracking-[0.02em] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                activePortal === 'passenger' && (passengerTab === 'check_home' || passengerTab === 'search')
                  ? 'bg-[#4FB3DA] text-[#0F2342] shadow-sm'
                  : useTransparentHeroNav
                  ? 'text-white/90 hover:bg-white/15 hover:text-white'
                  : 'text-slate-700 hover:bg-white hover:text-[#0F2342]'
              }`}
            >
              {language === 'en' ? 'Check Live Departures' : t.navCheckFromHome}
            </button>
            <button
              type="button"
              onClick={() => handleOpenNewsArticle(undefined)}
              className={`px-4 py-2 rounded-full text-[13px] font-semibold tracking-[0.02em] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                activePortal === 'passenger' && passengerTab === 'news'
                  ? 'bg-[#4FB3DA] text-[#0F2342] shadow-sm'
                  : useTransparentHeroNav
                  ? 'text-white/90 hover:bg-white/15 hover:text-white'
                  : 'text-slate-700 hover:bg-white hover:text-[#0F2342]'
              }`}
            >
              {t.navNews}
            </button>
            <button
              type="button"
              onClick={() => {
                setActivePortal('passenger');
                setPassengerTab('station');
              }}
              className={`px-4 py-2 rounded-full text-[13px] font-semibold tracking-[0.02em] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                activePortal === 'passenger' && passengerTab === 'station'
                  ? 'bg-[#4FB3DA] text-[#0F2342] shadow-sm'
                  : useTransparentHeroNav
                  ? 'text-white/90 hover:bg-white/15 hover:text-white'
                  : 'text-slate-700 hover:bg-white hover:text-[#0F2342]'
              }`}
            >
              {t.navStation}
            </button>
            <div
              ref={cityMenuRef}
              className="relative shrink-0"
              onMouseEnter={openCityMenu}
              onMouseLeave={scheduleCloseCityMenu}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setCityMenuOpen(false);
                }
              }}
            >
              <button
                ref={cityButtonRef}
                type="button"
                onClick={() => {
                  if (cityHoverCloseTimerRef.current !== null) {
                    window.clearTimeout(cityHoverCloseTimerRef.current);
                    cityHoverCloseTimerRef.current = null;
                  }
                  setHelpMenuOpen(false);
                  setLangMenuOpen(false);
                  setHeaderSearchOpen(false);
                  setCityMenuOpen((prev) => !prev);
                }}
                aria-haspopup="menu"
                aria-expanded={cityMenuOpen}
                className={`px-4 py-2 rounded-full text-[13px] font-semibold tracking-[0.02em] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE] ${
                  activePortal === 'passenger' && passengerTab === 'cities'
                    ? 'bg-[#4FB3DA] text-[#0F2342] shadow-sm'
                    : cityMenuOpen
                    ? useTransparentHeroNav
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 text-[#0F2342]'
                    : useTransparentHeroNav
                    ? 'text-white/90 hover:bg-white/15 hover:text-white'
                    : 'text-slate-700 hover:bg-white hover:text-[#0F2342]'
                }`}
              >
                <span>{oromiaCitiesLabel}</span>
              </button>

              <AnimatePresence>
                {cityMenuOpen && (
                  <motion.div
                    role="menu"
                    aria-label={oromiaCitiesLabel}
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute left-0 pt-2.5 w-64 z-50"
                  >
                    <div className="relative rounded-2xl bg-white border border-[#0F2342]/15 shadow-[0_16px_42px_rgba(15,35,66,0.22)] py-2 text-slate-700">
                      <span
                        aria-hidden="true"
                        className="absolute -top-[7px] left-6 w-3.5 h-3.5 rotate-45 bg-white border-l border-t border-[#0F2342]/15"
                      />
                      <div className="relative z-10 px-3.5 py-1.5 border-b border-slate-100 flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-[#0F2342]">
                          {oromiaCitiesLabel}
                        </span>
                        <Button
                          variant="link"
                          type="button"
                          onClick={() => {
                            setCityMenuOpen(false);
                            setSelectedCitySlug(null);
                            setActivePortal('passenger');
                            setPassengerTab('cities');
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        >
                          {language === 'om' ? 'Hunda' : language === 'am' ? 'ሁሉም' : 'View all'}
                        </Button>
                      </div>
                      <div className="relative z-10 max-h-72 overflow-y-auto py-1">
                        {publishedCities.map((c) => {
                          const isActive =
                            activePortal === 'passenger' &&
                            passengerTab === 'cities' &&
                            selectedCitySlug === c.slug;
                          const label =
                            language === 'om' && c.nameOm
                              ? c.nameOm
                              : language === 'am' && c.nameAm
                              ? c.nameAm
                              : c.nameEn;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setCityMenuOpen(false);
                                setSelectedCitySlug(c.slug);
                                setActivePortal('passenger');
                                setPassengerTab('cities');
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              className={`w-full text-left px-3.5 py-2 flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:bg-[#1D6BFF]/10 ${
                                isActive
                                  ? 'bg-[#1D6BFF]/10 text-[#1D6BFF] font-bold'
                                  : 'hover:bg-slate-50 text-slate-700 font-medium'
                              }`}
                            >
                              <span className="truncate">{label}</span>
                              {label !== c.nameEn && (
                                <span className="text-[10px] text-slate-400 shrink-0">{c.nameEn}</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      {safeOromiaTourismUrl && (
                        <div className="relative z-10 mt-1 pt-2 px-2.5 border-t border-slate-200">
                          <a
                            href={safeOromiaTourismUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            role="menuitem"
                            onClick={() => setCityMenuOpen(false)}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F2342] hover:bg-[#1D6BFF] px-3.5 py-2.5 text-xs font-bold text-[#22D3EE] hover:text-white transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
                          >
                            <span>{visitOromiaLabel}</span>
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          </a>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            {rolePortalLabel && rolePortalTarget && (
              <button
                type="button"
                onClick={() => setActivePortal(rolePortalTarget)}
                className={`px-4 py-2 rounded-full text-[13px] font-semibold tracking-[0.02em] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  activePortal === rolePortalTarget
                    ? 'bg-[#4FB3DA] text-[#0F2342] shadow-sm'
                    : useTransparentHeroNav
                    ? 'text-white/90 hover:bg-white/15 hover:text-white'
                    : 'text-slate-700 hover:bg-white hover:text-[#0F2342]'
                }`}
              >
                {rolePortalLabel}
              </button>
            )}

            {/* Help Dropdown Trigger & Floating Popover Card */}
            <div ref={helpMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  setLangMenuOpen(false);
                  setHeaderSearchOpen(false);
                  setHelpMenuOpen((prev) => !prev);
                }}
                aria-haspopup="menu"
                aria-expanded={helpMenuOpen}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[13px] font-semibold tracking-[0.02em] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  activePortal === 'passenger' && passengerTab === 'help'
                    ? 'bg-[#4FB3DA] text-[#0F2342] shadow-sm'
                    : helpMenuOpen
                    ? useTransparentHeroNav
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 text-[#0F2342]'
                    : useTransparentHeroNav
                    ? 'text-white/90 hover:bg-white/15 hover:text-white'
                    : 'text-slate-700 hover:bg-white hover:text-[#0F2342]'
                }`}
              >
                <span>{helpContent.navLabel}</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-150 ${helpMenuOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {helpMenuOpen && (
                <div
                  role="menu"
                  aria-label={helpContent.menuTitle}
                  className="absolute left-1/2 -translate-x-1/2 mt-3 w-72 rounded-xl bg-white border border-slate-200/90 shadow-[0_14px_38px_rgba(15,35,66,0.18)] py-2.5 text-slate-700 z-50"
                >
                  {/* Centered Upward Pointer Caret */}
                  <span
                    aria-hidden="true"
                    className="absolute -top-[7px] left-1/2 -translate-x-1/2 w-3.5 h-3.5 rotate-45 bg-white border-l border-t border-slate-200/90"
                  />
                  {helpContent.menuItems.map((item) => {
                    const isActive =
                      activePortal === 'passenger' &&
                      passengerTab === 'help' &&
                      helpSection === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        onClick={() => openHelpSection(item.id)}
                        className={`relative z-10 w-full px-6 py-3 text-left text-[15px] leading-snug transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#4FB3DA]/12 text-[#0F2342] font-semibold'
                            : 'text-slate-600 font-medium hover:bg-slate-50 hover:text-[#0F2342]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>

          {/* Right: Utility Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Desktop Install PWA Button */}
            <PWAInstallButton variant="header" overHero={useTransparentHeroNav} />

            {/* Keep ref wrapper hidden on mobile; full menu lives in side drawer */}
            <div ref={mobileCityMenuRef} className="hidden" aria-hidden="true" />
            <div ref={mobileHelpMenuRef} className="hidden" aria-hidden="true" />

            {/* Navbar Language Selector (all 5 languages in native script) */}
            <div ref={langMenuRef} className="relative" data-no-translate>
              <button
                ref={langButtonRef}
                type="button"
                onClick={() => {
                  setHelpMenuOpen(false);
                  setHeaderSearchOpen(false);
                  setLangMenuOpen((prev) => !prev);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    e.preventDefault();
                    setLangMenuOpen(true);
                  }
                }}
                aria-label="Select language"
                aria-haspopup="menu"
                aria-expanded={langMenuOpen}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] rounded-full border px-3 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold tracking-[0.1px] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE] ${
                  useTransparentHeroNav
                    ? 'border-[#22D3EE]/50 bg-[#0F2342]/75 text-white hover:bg-[#0F2342]/95'
                    : langMenuOpen
                    ? 'border-[#1D6BFF] bg-[#0F2342] text-white'
                    : 'border-slate-200 bg-white text-[#0F2342] hover:border-[#1D6BFF]/60 hover:bg-slate-50'
                }`}
              >
                <Globe className={`w-4 h-4 shrink-0 ${useTransparentHeroNav || langMenuOpen ? 'text-[#22D3EE]' : 'text-[#1D6BFF]'}`} />
                <span>{NAVBAR_LANGUAGES.find((item) => item.code === language)?.short ?? 'EN'}</span>
                <ChevronDown
                  className={`hidden sm:block w-3.5 h-3.5 transition-transform duration-150 ${langMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>

              <AnimatePresence>
                {langMenuOpen && (
                  <motion.div
                    role="menu"
                    aria-label="Language options"
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                    onKeyDown={(e) => {
                      const count = NAVBAR_LANGUAGES.length;
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        const next = (langActiveIdx + 1) % count;
                        setLangActiveIdx(next);
                        langOptionRefs.current[next]?.focus();
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        const prev = (langActiveIdx - 1 + count) % count;
                        setLangActiveIdx(prev);
                        langOptionRefs.current[prev]?.focus();
                      } else if (e.key === 'Home') {
                        e.preventDefault();
                        setLangActiveIdx(0);
                        langOptionRefs.current[0]?.focus();
                      } else if (e.key === 'End') {
                        e.preventDefault();
                        setLangActiveIdx(count - 1);
                        langOptionRefs.current[count - 1]?.focus();
                      } else if (e.key === 'Tab') {
                        setLangMenuOpen(false);
                      }
                    }}
                    className="absolute right-0 mt-2.5 w-60 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-white border border-[#0F2342]/15 shadow-[0_16px_42px_rgba(15,35,66,0.22)] overflow-hidden text-slate-900 z-50"
                  >
                    <div className="px-4 py-2.5 bg-[#0F2342] text-white flex items-center justify-between gap-2 border-b border-[#22D3EE]/30">
                      <span className="text-[11px] font-semibold tracking-wider uppercase text-[#22D3EE]">
                        Select Language
                      </span>
                      <Globe className="w-3.5 h-3.5 text-[#22D3EE]" aria-hidden="true" />
                    </div>
                    <div className="py-1.5">
                      {NAVBAR_LANGUAGES.map((opt, idx) => {
                        const active = language === opt.code;
                        return (
                          <button
                            key={opt.code}
                            ref={(el) => {
                              langOptionRefs.current[idx] = el;
                            }}
                            type="button"
                            role="menuitemradio"
                            aria-checked={active}
                            onMouseEnter={() => setLangActiveIdx(idx)}
                            onClick={() => {
                              handleLanguageChange(opt.code);
                              setLangMenuOpen(false);
                              langButtonRef.current?.focus();
                            }}
                            className={`w-full px-3.5 py-2.5 text-left text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:bg-[#1D6BFF]/10 ${
                              active
                                ? 'bg-[#1D6BFF]/10 text-[#0F2342] font-semibold'
                                : 'text-slate-700 hover:bg-slate-50 hover:text-[#0F2342]'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-8 text-center font-mono text-[11px] font-semibold shrink-0 ${
                                  active ? 'text-[#1D6BFF]' : 'text-slate-400'
                                }`}
                              >
                                {opt.short}
                              </span>
                              <span className="truncate">{opt.label}</span>
                            </span>
                            <span className="flex items-center gap-1.5 shrink-0">
                              {opt.meta && (
                                <span className="text-[10px] font-medium text-slate-400">
                                  {opt.meta}
                                </span>
                              )}
                              {active && (
                                <Check className="w-4 h-4 text-[#1D6BFF] shrink-0" aria-hidden="true" />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Subtle machine-translation note near language button on Tigrinya pages */}
              {language === 'ti' && !autoNoteDismissed && (
                <div
                  role="note"
                  data-no-translate
                  className="absolute right-0 top-full mt-2 w-64 max-w-[calc(100vw-1.5rem)] rounded-xl bg-[#0F2342]/95 text-white border border-[#22D3EE]/40 shadow-lg px-3 py-2 text-[11px] leading-snug z-40 flex items-start gap-2"
                >
                  <span
                    className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${
                      isTranslating ? 'bg-[#22D3EE] animate-pulse' : 'bg-[#22D3EE]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="flex-1 break-words">
                    Translated automatically. Please check important details.
                    {translateUnavailable ? ' (Showing English until translation service is available.)' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAutoNoteDismissed(true)}
                    aria-label="Dismiss translation notice"
                    className="text-white/60 hover:text-white p-0.5 -mr-1 -mt-0.5 shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Secondary Pill CTA Button */}
            {user ? (
              activePortal !== 'passenger' ? (
                <div className="flex items-center gap-2 shrink-0">
                  <div
                    className={`hidden sm:flex flex-col items-end leading-tight px-2 ${
                      useTransparentHeroNav ? 'text-white' : 'text-[#0F2342]'
                    }`}
                  >
                    <span className="text-xs font-bold whitespace-nowrap">{user.fullName}</span>
                    <span
                      className={`text-[10px] font-semibold whitespace-nowrap ${
                        useTransparentHeroNav ? 'text-[#22D3EE]' : 'text-[#065F46]'
                      }`}
                    >
                      {getRoleDisplayLabel(user.role, language)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className={`inline-flex items-center justify-center min-h-[40px] rounded-full border px-3.5 sm:px-4 py-1.5 text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE] ${
                      useTransparentHeroNav
                        ? 'border-red-300/60 bg-red-950/60 text-white hover:bg-red-900/80'
                        : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                    }`}
                  >
                    {t.signOut || 'Sign Out'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setActivePortal('passenger');
                    setPassengerTab('profile');
                  }}
                  className={`inline-flex items-center justify-center min-h-[44px] rounded-full border px-3.5 sm:px-6 py-2 text-xs sm:text-sm font-semibold tracking-[0.1px] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE] ${
                    useTransparentHeroNav
                      ? 'border-[#22D3EE]/50 bg-[#0F2342]/75 text-white hover:bg-[#0F2342]/95'
                      : 'border-slate-200 bg-white text-[#0F2342] hover:border-[#1D6BFF]/60 hover:bg-slate-50'
                  }`}
                >
                  <span className="sm:hidden">{user.fullName.split(' ')[0]}</span>
                  <span className="hidden sm:inline">
                    {user.fullName.split(' ')[0]} · {t.navProfile}
                  </span>
                  {unreadNotificationsCount > 0 ? ` (${unreadNotificationsCount})` : ''}
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className={`inline-flex items-center justify-center min-h-[44px] rounded-full border px-3.5 sm:px-6 py-2 text-xs sm:text-sm font-semibold tracking-[0.1px] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE] ${
                  useTransparentHeroNav
                    ? 'border-[#22D3EE]/50 bg-[#0F2342]/75 text-white hover:bg-[#0F2342]/95'
                    : 'border-slate-200 bg-white text-[#0F2342] hover:border-[#1D6BFF]/60 hover:bg-slate-50'
                }`}
              >
                {t.signIn}
              </button>
            )}
          </div>
        </div>

        {/* Expandable Header Destination & Vehicle Search Bar */}
        <AnimatePresence>
          {headerSearchOpen && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="border-t border-slate-200 bg-white text-slate-900 shadow-lg"
            >
              <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3 space-y-2.5">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitHeaderSearch();
                  }}
                  className="flex items-center gap-2 bg-slate-50 border border-slate-300 rounded-xl p-1.5 focus-within:border-[#065F46] focus-within:bg-white transition-colors"
                >
                  <Search className="w-4 h-4 text-slate-400 ml-2.5 shrink-0 pointer-events-none" />
                  <Input
                    ref={headerSearchInputRef}
                    id="header-destination-search"
                    type="text"
                    value={headerSearchQuery}
                    onChange={(e) => {
                      setHeaderSearchQuery(e.target.value);
                      setHeaderSearchActiveIdx(-1);
                    }}
                    onKeyDown={handleHeaderSearchKeyDown}
                    placeholder="Search destination (e.g. Addis Ababa, Bishoftu, Asella, Hawassa...)"
                    aria-label="Search destination"
                    className="w-full"
                  />
                  {headerSearchQuery && (
                    <Button
                      size="icon"
                      variant="ghost"
                      type="button"
                      onClick={() => {
                        setHeaderSearchQuery('');
                        setHeaderSearchActiveIdx(-1);
                        headerSearchInputRef.current?.focus();
                      }}
                      aria-label="Clear search"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  )}
                  <Button
                    type="submit"
                    className="shrink-0"
                  >
                    <span>Search</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="link"
                    type="button"
                    onClick={() => setHeaderSearchOpen(false)}
                    aria-label="Close search"
                    className="text-slate-500 hover:text-slate-800"
                  >
                    Close
                  </Button>
                </form>

                {headerSearchSuggestions.length > 0 && (
                  <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2">
                    {headerSearchSuggestions.map((dest, idx) => {
                      const highlighted = idx === headerSearchActiveIdx;
                      const minibusNow = dest.availableMinibusesInsideCount ?? dest.minibusCount;
                      return (
                        <button
                          key={dest.destination}
                          type="button"
                          onMouseEnter={() => setHeaderSearchActiveIdx(idx)}
                          onClick={() => submitHeaderSearch(dest.destination)}
                          className={`min-h-[44px] px-3 py-2 rounded-lg border text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            highlighted
                              ? 'bg-emerald-50 border-[#065F46]'
                              : 'bg-white border-slate-200 hover:border-[#065F46]/60 hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <span className="font-bold text-slate-900 block truncate">
                              Adama → {dest.destination}
                            </span>
                            <span className="text-[11px] text-slate-600 tabular-nums">
                              {minibusNow} minibus inside · {dest.distanceKm ? `${dest.distanceKm} km` : 'Route'}
                            </span>
                          </div>
                          <span className="font-mono font-bold text-[#065F46] whitespace-nowrap shrink-0 tabular-nums">
                            {dest.startingFareEtb} ETB
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Mobile Role Switcher Strip when not on full-bleed Home Hero */}
      {!isFullBleedHome && utilityAndOfflineStrip && (
        <div className="w-full px-3.5 sm:px-6 lg:px-8 pt-4 lg:hidden">
          {utilityAndOfflineStrip}
        </div>
      )}

      {/* Main Content Viewport */}
      <main
        className={
          isFullBleedHome
            ? 'flex-1 w-full'
            : 'flex-1 w-full px-3.5 sm:px-6 lg:px-8 py-5'
        }
      >
        {loading && !station ? (
          <Card className="p-12 text-center text-sm text-slate-500">
            {t.loadingLabel}
          </Card>
        ) : loadError && !station ? (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-red-800">{loadError}</p>
            <Button
              variant="danger"
              type="button"
              onClick={fetchPublicStation}
            >
              Retry Connection
            </Button>
          </div>
        ) : station ? (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activePortal}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {activePortal === 'passenger' && (
                <PassengerPortal
                  tab={passengerTab}
                  onTabChange={setPassengerTab}
                  station={station}
                  t={t}
                  language={language}
                  onLanguageChange={handleLanguageChange}
                  liveState={liveState}
                  lastSyncedAt={lastSyncedAt}
                  onManualRefresh={() => {
                    fetchPublicStation();
                    void fetchPublishedCities();
                  }}
                  selectedCitySlug={selectedCitySlug}
                  onSelectedCitySlugChange={setSelectedCitySlug}
                  user={user}
                  token={token}
                  myTickets={myTickets}
                  myQueues={myQueues}
                  myReports={myReports}
                  notifications={notifications}
                  onOpenAuth={() => setAuthModalOpen(true)}
                  onSignOut={handleSignOut}
                  onDeleteAccount={handleDeleteAccount}
                  onSelectSchedule={setSelectedSchedule}
                  onCancelTicket={handleCancelTicket}
                  onTicketBooked={handleTicketBooked}
                  onRefreshData={() => {
                    fetchPublicStation();
                    fetchUserData();
                  }}
                  onPreferencesUpdated={setUser}
                  homeUtilityBar={utilityAndOfflineStrip}
                  selectedNewsId={selectedNewsPostId}
                  onOpenNewsArticle={handleOpenNewsArticle}
                  externalSearchDestination={headerSearchDestination}
                  externalSearchKey={headerSearchKey}
                  helpSection={helpSection}
                  onHelpSectionChange={setHelpSection}
                />
              )}

              {activePortal === 'driver' && token && user && (
                <DriverPortal
                  user={user}
                  token={token}
                  t={t}
                  onRefreshPublic={fetchPublicStation}
                  onOpenNews={handleOpenNewsArticle}
                />
              )}

              {activePortal === 'logistics' && token && user && (
                <div className="space-y-5">
                  <Card className="p-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setStationEmployeeTab('gate_access')}
                      className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                        stationEmployeeTab === 'gate_access'
                          ? 'bg-[#4FB3DA] text-[#0F2342]'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <QrCode className="w-4 h-4 shrink-0" />
                      <span>Gate Entry &amp; Exit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStationEmployeeTab('payments')}
                      className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                        stationEmployeeTab === 'payments'
                          ? 'bg-[#4FB3DA] text-[#0F2342]'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <CreditCard className="w-4 h-4 shrink-0" />
                      <span>Payments, Tickets &amp; Refunds</span>
                    </button>
                  </Card>

                  {stationEmployeeTab === 'gate_access' ? (
                    <StationGateScanner
                      token={token}
                      canScan={true}
                      canManageRecords={false}
                      settings={station?.settings}
                      language={language}
                      drivers={[]}
                      vehicles={[]}
                      companies={[]}
                      agencyName={getManagingAgencyName(station?.settings, language)}
                      onRefresh={() => {
                        fetchPublicStation();
                        fetchUserData();
                      }}
                    />
                  ) : (
                    <div className="space-y-6">
                      <AdminPaymentReviewPanel
                        token={token}
                        userRole={user.role}
                        onChanged={() => {
                          fetchPublicStation();
                          fetchUserData();
                        }}
                      />
                      <AdminExitFeeManager
                        token={token}
                        language={language}
                        settings={station?.settings}
                        canEditFees={false}
                      />
                      <AdminFinancePanel token={token} />
                    </div>
                  )}
                </div>
              )}

              {activePortal === 'control_center' && token && user && (
                <ControlCenterDashboard
                  user={user}
                  token={token}
                  t={t}
                  language={language}
                  settings={station?.settings}
                  onRefreshPublic={fetchPublicStation}
                />
              )}

              {activePortal === 'admin' && token && user && (
                <AdminDashboard
                  user={user}
                  token={token}
                  t={t}
                  language={language}
                  onRefreshPublic={fetchPublicStation}
                  onOpenNews={handleOpenNewsArticle}
                />
              )}
            </motion.div>
          </AnimatePresence>
        ) : null}
      </main>

      {/* Full Public Footer on Public Website Only; Thin One-Line Bar on Staff & Admin Dashboards */}
      {activePortal === 'passenger' ? (
        <SiteFooter
          language={language}
          settings={station?.settings}
          onLanguageChange={handleLanguageChange}
          onNavigateHome={() => {
            setActivePortal('passenger');
            setPassengerTab('home');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onNavigateCheckLive={() => {
            setActivePortal('passenger');
            setPassengerTab('check_home');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onNavigateStation={() => {
            setActivePortal('passenger');
            setPassengerTab('station');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onNavigateFares={() => {
            setActivePortal('passenger');
            setPassengerTab('station');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onNavigateNews={() => handleOpenNewsArticle(undefined)}
          onNavigateCities={() => {
            setSelectedCitySlug(null);
            setActivePortal('passenger');
            setPassengerTab('cities');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenHelpSection={openHelpSection}
        />
      ) : (
        <footer className="border-t border-slate-200 bg-white px-4 sm:px-6 lg:px-8 py-2.5 text-xs text-slate-600">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="font-semibold text-slate-900 truncate">
                {getManagingAgencyName(station?.settings, language)}
              </span>
              <span className="text-slate-300">·</span>
              <span className="font-mono text-[11px] text-slate-500">v2.4</span>
            </div>
            <button
              type="button"
              onClick={() => openHelpSection('help_info')}
              className="inline-flex items-center gap-1 font-semibold text-[#065F46] hover:underline cursor-pointer whitespace-nowrap"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Help</span>
            </button>
          </div>
        </footer>
      )}

      {/* Mobile Install Prompt Banner & Offline Connectivity Indicator */}
      <PWAInstallButton variant="banner" />
      <OfflineIndicator />

      {/* Full-Height Mobile Side Menu Drawer */}
      <AnimatePresence>
        {mobileNavOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Mobile navigation menu">
            <motion.button
              type="button"
              aria-label="Close navigation menu"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setMobileNavOpen(false)}
              className="fixed inset-0 bg-[#0A1628]/65 backdrop-blur-xs cursor-pointer"
            />
            <motion.aside
              id="mobile-side-drawer"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-[86vw] max-w-[340px] h-full bg-[#0F2342] text-white shadow-2xl flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
            >
              {/* Drawer Header */}
              <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-white/10 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#4FB3DA] text-[#0F2342] shrink-0">
                    <BusFront className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold tracking-wide text-white truncate">
                      {t.brandName}
                    </p>
                    <p className="text-[11px] text-[#22D3EE] truncate">Adama, Oromia</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close navigation menu"
                  className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              {/* Scrollable Drawer Body */}
              <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
                {[
                  {
                    id: 'home' as PassengerTab,
                    label: t.navHome,
                    icon: Home,
                    active: activePortal === 'passenger' && passengerTab === 'home',
                  },
                  {
                    id: 'check_home' as PassengerTab,
                    label: language === 'en' ? 'Check Live Departures' : t.navCheckFromHome,
                    icon: Radio,
                    active:
                      activePortal === 'passenger' &&
                      (passengerTab === 'check_home' || passengerTab === 'search'),
                  },
                  {
                    id: 'news' as PassengerTab,
                    label: t.navNews,
                    icon: Newspaper,
                    active: activePortal === 'passenger' && passengerTab === 'news',
                  },
                  {
                    id: 'station' as PassengerTab,
                    label: t.navStation,
                    icon: Compass,
                    active: activePortal === 'passenger' && passengerTab === 'station',
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setMobileNavOpen(false);
                        setActivePortal('passenger');
                        if (item.id === 'news') {
                          handleOpenNewsArticle(undefined);
                        } else {
                          setPassengerTab(item.id);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }
                      }}
                      className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-left text-sm font-semibold transition-colors cursor-pointer ${
                        item.active
                          ? 'bg-[#4FB3DA] text-[#0F2342]'
                          : 'text-white/90 hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span className="break-words">{item.label}</span>
                    </button>
                  );
                })}

                {/* Expandable Oromia Cities Single-Column List */}
                <div className="rounded-xl border border-white/15 bg-white/5 overflow-hidden my-1.5">
                  <button
                    type="button"
                    onClick={() => setMobileCitiesExpanded((prev) => !prev)}
                    aria-expanded={mobileCitiesExpanded}
                    className={`w-full min-h-[48px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-sm font-semibold transition-colors cursor-pointer ${
                      activePortal === 'passenger' && passengerTab === 'cities'
                        ? 'text-[#22D3EE]'
                        : 'text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <MapPin className="w-5 h-5 text-[#22D3EE] shrink-0" aria-hidden="true" />
                      <span className="break-words">{oromiaCitiesLabel}</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-white/70 shrink-0 transition-transform ${
                        mobileCitiesExpanded ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {mobileCitiesExpanded && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden border-t border-white/10"
                      >
                        <div className="flex flex-col py-1">
                          <button
                            type="button"
                            onClick={() => {
                              setMobileNavOpen(false);
                              setSelectedCitySlug(null);
                              setActivePortal('passenger');
                              setPassengerTab('cities');
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="w-full min-h-[44px] px-4 py-2 text-left text-xs font-bold text-[#22D3EE] hover:bg-white/10 cursor-pointer"
                          >
                            {language === 'om' ? 'Magaalota Hunda' : language === 'am' ? 'ሁሉንም ከተሞች ይመልከቱ' : 'View All Cities'}
                          </button>
                          {publishedCities.map((c) => {
                            const label =
                              language === 'om' && c.nameOm
                                ? c.nameOm
                                : language === 'am' && c.nameAm
                                ? c.nameAm
                                : c.nameEn;
                            const isActive =
                              activePortal === 'passenger' &&
                              passengerTab === 'cities' &&
                              selectedCitySlug === c.slug;
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => {
                                  setMobileNavOpen(false);
                                  setSelectedCitySlug(c.slug);
                                  setActivePortal('passenger');
                                  setPassengerTab('cities');
                                  window.scrollTo({ top: 0, behavior: 'smooth' });
                                }}
                                className={`w-full min-h-[44px] px-4 py-2 text-left text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                  isActive
                                    ? 'bg-[#1D6BFF] text-white font-bold'
                                    : 'text-white/90 hover:bg-white/10'
                                }`}
                              >
                                <span className="break-words">{label}</span>
                                {label !== c.nameEn && (
                                  <span className="text-[11px] text-white/60 shrink-0">{c.nameEn}</span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                        {safeOromiaTourismUrl && (
                          <div className="p-2.5 border-t border-white/15">
                            <a
                              href={safeOromiaTourismUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => setMobileNavOpen(false)}
                              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#22D3EE] hover:bg-[#06B6D4] px-3.5 py-2.5 text-sm font-bold text-[#0F2342] transition-colors"
                            >
                              <span>{visitOromiaLabel}</span>
                              <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                            </a>
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Staff Role Portal Link */}
                {rolePortalLabel && rolePortalTarget && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileNavOpen(false);
                      setActivePortal(rolePortalTarget);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-left text-sm font-semibold border border-[#22D3EE]/35 transition-colors cursor-pointer ${
                      activePortal === rolePortalTarget
                        ? 'bg-[#1D6BFF] text-white'
                        : 'bg-[#1D6BFF]/15 text-[#22D3EE] hover:bg-[#1D6BFF]/30'
                    }`}
                  >
                    <Compass className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <span className="break-words">{rolePortalLabel}</span>
                  </button>
                )}

                {/* Help Section Links */}
                <div className="pt-3 mt-2 border-t border-white/10 space-y-1">
                  <p className="px-3.5 pb-1 text-[11px] font-bold uppercase tracking-wider text-white/55 flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{helpContent.navLabel}</span>
                  </p>
                  {helpContent.menuItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setMobileNavOpen(false);
                        openHelpSection(item.id);
                      }}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl text-left text-sm text-white/85 hover:bg-white/10 transition-colors cursor-pointer break-words"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Drawer Footer: Quick Language & Account */}
              <div className="shrink-0 p-3.5 border-t border-white/10 bg-[#0A1628]/60 space-y-2.5">
                <div className="grid grid-cols-3 gap-1.5">
                  {NAVBAR_LANGUAGES.slice(0, 3).map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => handleLanguageChange(opt.code)}
                      className={`min-h-[44px] rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        language === opt.code
                          ? 'bg-[#22D3EE] text-[#0F2342] border-[#22D3EE]'
                          : 'bg-white/5 text-white border-white/15 hover:bg-white/15'
                      }`}
                    >
                      {opt.short}
                    </button>
                  ))}
                </div>
                {user ? (
                  <Button
                    variant="secondary"
                    size="lg"
                    type="button"
                    onClick={() => {
                      setMobileNavOpen(false);
                      setActivePortal('passenger');
                      setPassengerTab('profile');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="w-full"
                  >
                    <UserIcon className="w-4 h-4" aria-hidden="true" />
                    <span className="truncate">{user.fullName}</span>
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    type="button"
                    onClick={() => {
                      setMobileNavOpen(false);
                      setAuthModalOpen(true);
                    }}
                    className="w-full"
                  >
                    <UserIcon className="w-4 h-4" aria-hidden="true" />
                    <span>{t.signIn}</span>
                  </Button>
                )}
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>


      {/* Public AI Station Assistant Chat Widget */}
      {activePortal === 'passenger' && !authModalOpen && (
        <StationAssistantWidget
          language={language}
          emergencyPhone={station?.settings.emergencyDeskPhone}
          onOpenContact={() => openHelpSection('contact')}
          onOpenReportProblem={() => {
            setActivePortal('passenger');
            setPassengerTab('station');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}

      {/* Bus Details, GPS & Seat Reservation Modal */}
      <BusDetailModal
        schedule={selectedSchedule}
        trafficSummary={station?.trafficSummary}
        allSchedules={station?.schedules}
        recentGateActivity={station?.recentGateActivity}
        t={t}
        language={language}
        user={user}
        token={token}
        digitalTicketingEnabled={station?.settings.digitalTicketingEnabled ?? true}
        onClose={() => setSelectedSchedule(null)}
        onSwitchSchedule={(sch) => setSelectedSchedule(sch)}
        onRequireSignIn={() => setAuthModalOpen(true)}
        onTicketBooked={handleTicketBooked}
      />

      {/* Public Passenger Sign-In Modal */}
      <AuthModal
        open={authModalOpen}
        language={language}
        settings={station?.settings}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
    </MotionConfig>
  );
}
