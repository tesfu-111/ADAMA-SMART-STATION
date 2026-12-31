import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  GraduationCap,
  History,
  ImagePlus,
  Link2,
  MapPin,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Route as RouteIcon,
  Save,
  Search,
  Trash2,
  User,
  AlertTriangle,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../lib/api';
import type {
  AuditLog,
  CityMayorRecord,
  CityPhoto,
  CityRecord,
  CityRouteRecord,
  CityRouteVehicleType,
  CityStatus,
  LanguageCode,
  MayorDegreeLevel,
  MayorEducationEntry,
} from '../types';
import { CityInfoView } from './CityInfoView';
import { MayorPhotoCropper } from './MayorPhotoCropper';

interface CityManagementDashboardProps {
  token: string;
  language: LanguageCode;
  onRefreshPublic?: () => void;
}

type AdminScreen = 'list' | 'form' | 'preview' | 'history';
type FormTab = 'basic' | 'history' | 'mayor' | 'station' | 'routes' | 'photos' | 'links';
type SortKey = 'name' | 'population' | 'year' | 'updated';

const VEHICLE_TYPES: CityRouteVehicleType[] = ['Minibus', 'Midi-Bus', 'Bus', 'Coach Bus'];
const DEGREE_LEVELS: MayorDegreeLevel[] = ["Bachelor's", "Master's", 'PhD'];

function createEmptyMayorDraft(): CityMayorRecord {
  return {
    fullNameEn: '',
    fullNameOm: '',
    fullNameAm: '',
    title: 'Mayor',
    education: [],
    placeOfBirth: '',
    age: undefined,
    termStartYear: undefined,
    photoUrl: undefined,
    photoAlt: undefined,
    permissionConfirmed: false,
    note: '',
    source: '',
    lastCheckedDate: '',
    visible: true,
  };
}

function cloneMayor(mayor?: CityMayorRecord): CityMayorRecord | undefined {
  if (!mayor) return undefined;
  return {
    ...mayor,
    education: Array.isArray(mayor.education)
      ? mayor.education.map((e) => ({ ...e }))
      : [],
  };
}

function cloneCityForDraft(city: CityRecord): CityRecord {
  return {
    ...city,
    station: { ...city.station },
    photos: (city.photos || []).map((p) => ({ ...p })),
    notablePlaces: [...(city.notablePlaces || [])],
    mayor: cloneMayor(city.mayor),
    mayorHistory: Array.isArray(city.mayorHistory)
      ? city.mayorHistory.map((h) => ({
          ...h,
          education: Array.isArray(h.education) ? h.education.map((e) => ({ ...e })) : [],
        }))
      : [],
  };
}

const ADMIN_COPY_BASE: Record<
  'en' | 'om' | 'am',
  {
    title: string;
    subtitle: string;
    listTab: string;
    historyTab: string;
    addCity: string;
    searchPlaceholder: string;
    allStatuses: string;
    published: string;
    draft: string;
    hidden: string;
    sortName: string;
    sortPop: string;
    sortYear: string;
    sortUpdated: string;
    save: string;
    cancel: string;
    preview: string;
    edit: string;
    delete: string;
    publish: string;
    hide: string;
    backToList: string;
    basicTab: string;
    historyFormTab: string;
    mayorTab: string;
    stationTab: string;
    routesTab: string;
    photosTab: string;
    linksTab: string;
    addRoute: string;
    addPhoto: string;
    confirmDeleteCity: string;
    noCities: string;
    noHistory: string;
    noRoutes: string;
    saveFirstForRoutes: string;
    loading: string;
  }
> = {
  en: {
    title: 'City Management',
    subtitle:
      'Manage published Oromia cities, station locations, photos, history, and official routes & fares.',
    listTab: 'City List',
    historyTab: 'Change History',
    addCity: 'Add City',
    searchPlaceholder: 'Search cities by name or zone…',
    allStatuses: 'All statuses',
    published: 'Published',
    draft: 'Draft',
    hidden: 'Hidden',
    sortName: 'Sort: Name',
    sortPop: 'Sort: Population',
    sortYear: 'Sort: Founded Year',
    sortUpdated: 'Sort: Recently Updated',
    save: 'Save City',
    cancel: 'Cancel',
    preview: 'Preview',
    edit: 'Edit',
    delete: 'Delete',
    publish: 'Publish',
    hide: 'Hide',
    backToList: 'Back to City List',
    basicTab: 'Basic info',
    historyFormTab: 'History',
    mayorTab: 'Mayor',
    stationTab: 'Station',
    routesTab: 'Routes',
    photosTab: 'Photos',
    linksTab: 'Links',
    addRoute: 'Add Route',
    addPhoto: 'Add Photo',
    confirmDeleteCity: 'Confirm delete?',
    noCities: 'No cities match the current filters.',
    noHistory: 'No city or route changes recorded yet.',
    noRoutes: 'No routes configured for this city yet.',
    saveFirstForRoutes: 'Save this new city first to add official routes and fares.',
    loading: 'Loading city management data…',
  },
  om: {
    title: 'Bulchiinsa Magaalotaa',
    subtitle:
      'Magaalota Oromiyaa, iddoo buufataa, suuraalee, seenaa fi daandiiwwanii fi gatii seera qabeessa bulchi.',
    listTab: 'Tarree Magaalotaa',
    historyTab: 'Seenaa Jijjiiramaa',
    addCity: 'Magaalaa Dabali',
    searchPlaceholder: 'Maqaa ykn godinaan barbaadi…',
    allStatuses: 'Haala hunda',
    published: 'Kan Maxxanfame',
    draft: 'Wixinee',
    hidden: 'Kan Dhokfame',
    sortName: 'Tartiiba: Maqaa',
    sortPop: 'Tartiiba: Uummata',
    sortYear: 'Tartiiba: Bara Hund.',
    sortUpdated: 'Tartiiba: Haaromsa',
    save: 'Olkaaʼi',
    cancel: 'Haqi',
    preview: 'Duraan Ilaali',
    edit: 'Gulaali',
    delete: 'Haqi',
    publish: 'Maxxansi',
    hide: 'Dhoksi',
    backToList: 'Gara Tarree Magaalotaatti',
    basicTab: 'Odeeffannoo buʼuuraa',
    historyFormTab: 'Seenaa',
    mayorTab: 'Kantiibaa',
    stationTab: 'Buufata',
    routesTab: 'Daandiiwwan',
    photosTab: 'Suuraalee',
    linksTab: 'Marsariitii',
    addRoute: 'Daandii Dabali',
    addPhoto: 'Suuraa Dabali',
    confirmDeleteCity: 'Haquu mirkaneessi?',
    noCities: 'Magaalaan calallii kanaan wal simu hin jiru.',
    noHistory: 'Jijjiiramni ammaaf hin galmaaʼin.',
    noRoutes: 'Daandiin magaalaa kanaaf ammaaf hin qophaaʼin.',
    saveFirstForRoutes: 'Daandiiwwanii fi gatii dabaluuf dura magaalaa haaraa kana olkaaʼi.',
    loading: 'Odeeffannoo feʼaa jira…',
  },
  am: {
    title: 'የከተሞች አስተዳደር',
    subtitle:
      'የኦሮሚያ ከተሞችን፣ መናኸሪያዎችን፣ ፎቶዎችን፣ ታሪክን እንዲሁም ህጋዊ መስመሮችንና ታሪፎችን ያስተዳድሩ።',
    listTab: 'የከተሞች ዝርዝር',
    historyTab: 'የለውጥ ታሪክ',
    addCity: 'ከተማ ጨምር',
    searchPlaceholder: 'በስም ወይም በዞን ይፈልጉ…',
    allStatuses: 'ሁሉም ሁኔታዎች',
    published: 'የታተመ',
    draft: 'ረቂቅ',
    hidden: 'የተደበቀ',
    sortName: 'ደርድር: ስም',
    sortPop: 'ደርድር: ሕዝብ',
    sortYear: 'ደርድር: የተመሰረተበት',
    sortUpdated: 'ደርድር: የቅርብ ጊዜ',
    save: 'አስቀምጥ',
    cancel: 'ሰርዝ',
    preview: 'ቅድመ እይታ',
    edit: 'አርም',
    delete: 'ሰርዝ',
    publish: 'አትም',
    hide: 'ደብቅ',
    backToList: 'ወደ ከተሞች ዝርዝር',
    basicTab: 'መሰረታዊ መረጃ',
    historyFormTab: 'ታሪክ',
    mayorTab: 'ከንቲባ',
    stationTab: 'መናኸሪያ',
    routesTab: 'መስመሮች',
    photosTab: 'ፎቶዎች',
    linksTab: 'አገናኞች',
    addRoute: 'መስመር ጨምር',
    addPhoto: 'ፎቶ ጨምር',
    confirmDeleteCity: 'መሰረዝን ያረጋግጡ?',
    noCities: 'ከማጣሪያው ጋር የሚዛመድ ከተማ የለም።',
    noHistory: 'እስካሁን የተመዘገበ የለውጥ ታሪክ የለም።',
    noRoutes: 'ለዚህ ከተማ ገና መስመር አልተጨመረም።',
    saveFirstForRoutes: 'መስመሮችንና ታሪፍን ለመጨመር መጀመሪያ ከተማዋን ያስቀምጡ።',
    loading: 'መረጃ በመጫን ላይ…',
  },
};

const ADMIN_COPY: Record<LanguageCode, (typeof ADMIN_COPY_BASE)['en']> = {
  ...ADMIN_COPY_BASE,
  ti: ADMIN_COPY_BASE.en,
  wal: ADMIN_COPY_BASE.en,
};

function createEmptyCityDraft(): CityRecord {
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: '',
    slug: '',
    nameEn: '',
    nameOm: '',
    nameAm: '',
    region: 'Oromia',
    zone: '',
    shortDescriptionEn: '',
    shortDescriptionOm: '',
    shortDescriptionAm: '',
    historyEn: '',
    historyOm: '',
    historyAm: '',
    yearFounded: 1920,
    population: 50000,
    populationYear: 2023,
    elevationM: 1800,
    areaKm2: undefined,
    mainEconomyEn: '',
    mainEconomyOm: '',
    mainEconomyAm: '',
    notablePlaces: [],
    latitude: 8.54,
    longitude: 39.27,
    photos: [],
    station: {
      name: '',
      address: '',
      latitude: 8.54,
      longitude: 39.27,
      openingHours: '05:00 – 21:00 EAT (Daily)',
      phone: '',
    },
    status: 'Draft',
    source: 'Central Statistical Agency of Ethiopia (CSA) & Oromia Regional Government',
    lastCheckedDate: today,
    updatedAt: new Date().toISOString(),
    updatedByName: '',
  };
}

function statusBadgeClass(status: CityStatus): string {
  if (status === 'Published') {
    return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  }
  if (status === 'Hidden') {
    return 'bg-slate-100 text-slate-700 border-slate-300';
  }
  return 'bg-amber-50 text-amber-800 border-amber-200';
}

export const CityManagementDashboard: React.FC<CityManagementDashboardProps> = ({
  token,
  language,
  onRefreshPublic,
}) => {
  const copy = ADMIN_COPY[language] || ADMIN_COPY.en;

  const [screen, setScreen] = useState<AdminScreen>('list');
  const [formTab, setFormTab] = useState<FormTab>('basic');
  const [cities, setCities] = useState<CityRecord[]>([]);
  const [routes, setRoutes] = useState<CityRouteRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | CityStatus>('All');
  const [sortBy, setSortBy] = useState<SortKey>('name');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [draft, setDraft] = useState<CityRecord>(createEmptyCityDraft());
  const [notablePlacesText, setNotablePlacesText] = useState('');
  const [isEditingExisting, setIsEditingExisting] = useState(false);
  const [previewCity, setPreviewCity] = useState<CityRecord | null>(null);

  // Photo input state
  const [newPhotoUrl, setNewPhotoUrl] = useState('');
  const [newPhotoCaptionEn, setNewPhotoCaptionEn] = useState('');
  const [newPhotoCaptionOm, setNewPhotoCaptionOm] = useState('');
  const [newPhotoCaptionAm, setNewPhotoCaptionAm] = useState('');

  // Route form state
  const [editingRouteId, setEditingRouteId] = useState<string | null>(null);
  const [routeOrigin, setRouteOrigin] = useState('Adama');
  const [routeDistance, setRouteDistance] = useState('');
  const [routeFare, setRouteFare] = useState('');
  const [routeTime, setRouteTime] = useState('');
  const [routeVehicle, setRouteVehicle] = useState<CityRouteVehicleType>('Minibus');
  const [routeStatus, setRouteStatus] = useState<'Active' | 'Paused'>('Active');

  // Change Mayor modal state
  const [showChangeMayorModal, setShowChangeMayorModal] = useState(false);
  const [newMayorDraft, setNewMayorDraft] = useState<CityMayorRecord>(createEmptyMayorDraft());
  const [changingMayor, setChangingMayor] = useState(false);
  const [changeMayorError, setChangeMayorError] = useState<string | null>(null);

  async function fetchAdminCities() {
    setLoading(true);
    try {
      const data = await apiRequest<{
        cities: CityRecord[];
        routes: CityRouteRecord[];
        auditLogs: AuditLog[];
      }>('/api/admin/cities', { token });
      setCities(Array.isArray(data.cities) ? data.cities : []);
      setRoutes(Array.isArray(data.routes) ? data.routes : []);
      setAuditLogs(Array.isArray(data.auditLogs) ? data.auditLogs : []);
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load cities.',
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void fetchAdminCities();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  function showToast(type: 'ok' | 'error', text: string) {
    setNotice({ type, text });
    if (type === 'ok') {
      window.setTimeout(() => {
        setNotice((cur) => (cur?.text === text ? null : cur));
      }, 4000);
    }
  }

  function openAddCity() {
    const empty = createEmptyCityDraft();
    setDraft(empty);
    setNotablePlacesText('');
    setIsEditingExisting(false);
    setFormTab('basic');
    resetRouteForm();
    setScreen('form');
    setNotice(null);
  }

  function openEditCity(city: CityRecord, initialTab: FormTab = 'basic') {
    setDraft(cloneCityForDraft(city));
    setNotablePlacesText((city.notablePlaces || []).join('\n'));
    setIsEditingExisting(true);
    setFormTab(initialTab);
    resetRouteForm();
    setScreen('form');
    setNotice(null);
  }

  function openChangeMayorModal() {
    setNewMayorDraft(createEmptyMayorDraft());
    setChangeMayorError(null);
    setShowChangeMayorModal(true);
  }

  async function handleConfirmChangeMayor(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.id) return;
    setChangeMayorError(null);
    setChangingMayor(true);
    try {
      const res = await apiRequest<{ city: CityRecord; message: string }>(
        `/api/admin/cities/${draft.id}/change-mayor`,
        {
          method: 'POST',
          token,
          body: JSON.stringify(newMayorDraft),
        }
      );
      setDraft(cloneCityForDraft(res.city));
      setShowChangeMayorModal(false);
      showToast('ok', res.message || 'Mayor changed');
      await fetchAdminCities();
      onRefreshPublic?.();
    } catch (err) {
      setChangeMayorError(err instanceof Error ? err.message : 'Could not change mayor.');
    } finally {
      setChangingMayor(false);
    }
  }

  function openPreview(city: CityRecord) {
    setPreviewCity(city);
    setScreen('preview');
  }

  function resetRouteForm() {
    setEditingRouteId(null);
    setRouteOrigin('Adama');
    setRouteDistance('');
    setRouteFare('');
    setRouteTime('');
    setRouteVehicle('Minibus');
    setRouteStatus('Active');
  }

  function startEditRoute(route: CityRouteRecord) {
    setEditingRouteId(route.id);
    setRouteOrigin(route.originCity);
    setRouteDistance(String(route.distanceKm));
    setRouteFare(String(route.officialFareEtb));
    setRouteTime(String(route.travelTimeMin));
    setRouteVehicle(route.vehicleType);
    setRouteStatus(route.status);
  }

  async function handleSaveCity(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setSaving(true);
    setNotice(null);
    const payload = {
      ...draft,
      notablePlaces: notablePlacesText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    };
    try {
      if (isEditingExisting && draft.id) {
        const res = await apiRequest<{ city: CityRecord; message: string }>(
          `/api/admin/cities/${draft.id}`,
          {
            method: 'PUT',
            token,
            body: JSON.stringify(payload),
          }
        );
        setDraft(cloneCityForDraft(res.city));
        showToast('ok', res.message || 'Saved');
      } else {
        const res = await apiRequest<{ city: CityRecord; message: string }>('/api/admin/cities', {
          method: 'POST',
          token,
          body: JSON.stringify(payload),
        });
        setDraft(cloneCityForDraft(res.city));
        setIsEditingExisting(true);
        showToast('ok', res.message || 'Saved');
      }
      await fetchAdminCities();
      onRefreshPublic?.();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not save city.');
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickStatus(city: CityRecord, nextStatus: CityStatus) {
    setNotice(null);
    try {
      const res = await apiRequest<{ city: CityRecord; message: string }>(
        `/api/admin/cities/${city.id}`,
        {
          method: 'PUT',
          token,
          body: JSON.stringify({ ...city, status: nextStatus }),
        }
      );
      showToast('ok', res.message || 'Saved');
      await fetchAdminCities();
      onRefreshPublic?.();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not update status.');
    }
  }

  async function handleDeleteCity(city: CityRecord) {
    setNotice(null);
    try {
      await apiRequest(`/api/admin/cities/${city.id}`, {
        method: 'DELETE',
        token,
      });
      setConfirmDeleteId(null);
      showToast('ok', 'City deleted');
      await fetchAdminCities();
      onRefreshPublic?.();
    } catch (err) {
      setConfirmDeleteId(null);
      showToast('error', err instanceof Error ? err.message : 'Could not delete city.');
    }
  }

  function handleAddPhoto() {
    const url = newPhotoUrl.trim();
    if (!url) {
      showToast('error', 'Enter a photo URL (https://, http://, or /assets/...).');
      return;
    }
    const valid =
      url.startsWith('/assets/') || url.startsWith('https://') || url.startsWith('http://');
    if (!valid) {
      showToast('error', 'Photo URL must start with https://, http://, or /assets/.');
      return;
    }
    const next: CityPhoto = {
      id: `ph-${Date.now()}`,
      url,
      captionEn: newPhotoCaptionEn.trim(),
      captionOm: newPhotoCaptionOm.trim(),
      captionAm: newPhotoCaptionAm.trim(),
    };
    setDraft((prev) => ({ ...prev, photos: [...(prev.photos || []), next] }));
    setNewPhotoUrl('');
    setNewPhotoCaptionEn('');
    setNewPhotoCaptionOm('');
    setNewPhotoCaptionAm('');
  }

  function handleRemovePhoto(photoId: string) {
    setDraft((prev) => ({
      ...prev,
      photos: (prev.photos || []).filter((p) => p.id !== photoId),
    }));
  }

  async function handleSaveRoute() {
    if (!draft.id) {
      showToast('error', copy.saveFirstForRoutes);
      return;
    }
    setNotice(null);
    const body = {
      originCity: routeOrigin.trim(),
      distanceKm: Number(routeDistance),
      officialFareEtb: Number(routeFare),
      travelTimeMin: Number(routeTime),
      vehicleType: routeVehicle,
      status: routeStatus,
    };
    try {
      if (editingRouteId) {
        const res = await apiRequest<{ message: string }>(
          `/api/admin/city-routes/${editingRouteId}`,
          {
            method: 'PUT',
            token,
            body: JSON.stringify(body),
          }
        );
        showToast('ok', res.message || 'Saved');
      } else {
        const res = await apiRequest<{ message: string }>(
          `/api/admin/cities/${draft.id}/routes`,
          {
            method: 'POST',
            token,
            body: JSON.stringify(body),
          }
        );
        showToast('ok', res.message || 'Saved');
      }
      resetRouteForm();
      await fetchAdminCities();
      onRefreshPublic?.();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not save route.');
    }
  }

  async function handleToggleRouteStatus(route: CityRouteRecord) {
    try {
      await apiRequest(`/api/admin/city-routes/${route.id}`, {
        method: 'PUT',
        token,
        body: JSON.stringify({
          originCity: route.originCity,
          distanceKm: route.distanceKm,
          officialFareEtb: route.officialFareEtb,
          travelTimeMin: route.travelTimeMin,
          vehicleType: route.vehicleType,
          status: route.status === 'Active' ? 'Paused' : 'Active',
        }),
      });
      showToast('ok', 'Saved');
      await fetchAdminCities();
      onRefreshPublic?.();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not update route.');
    }
  }

  async function handleDeleteRoute(routeId: string) {
    try {
      await apiRequest(`/api/admin/city-routes/${routeId}`, {
        method: 'DELETE',
        token,
      });
      showToast('ok', 'Saved');
      await fetchAdminCities();
      onRefreshPublic?.();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not remove route.');
    }
  }

  const routeCountsByCity = useMemo(() => {
    const map: Record<string, { active: number; total: number }> = {};
    for (const r of routes) {
      if (!map[r.destinationCityId]) {
        map[r.destinationCityId] = { active: 0, total: 0 };
      }
      map[r.destinationCityId].total += 1;
      if (r.status === 'Active') map[r.destinationCityId].active += 1;
    }
    return map;
  }, [routes]);

  const filteredCities = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = cities.filter((c) => {
      const matchesQ =
        !q ||
        c.nameEn.toLowerCase().includes(q) ||
        c.nameOm.toLowerCase().includes(q) ||
        c.nameAm.toLowerCase().includes(q) ||
        c.zone.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'All' || c.status === statusFilter;
      return matchesQ && matchesStatus;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'population') return b.population - a.population;
      if (sortBy === 'year') return a.yearFounded - b.yearFounded;
      if (sortBy === 'updated') return b.updatedAt.localeCompare(a.updatedAt);
      return a.nameEn.localeCompare(b.nameEn);
    });
  }, [cities, search, statusFilter, sortBy]);

  const draftRoutes = useMemo(
    () => (draft.id ? routes.filter((r) => r.destinationCityId === draft.id) : []),
    [routes, draft.id]
  );

  const previewDraft: CityRecord = useMemo(
    () => ({
      ...draft,
      notablePlaces: notablePlacesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    }),
    [draft, notablePlacesText]
  );

  const counts = useMemo(
    () => ({
      published: cities.filter((c) => c.status === 'Published').length,
      draft: cities.filter((c) => c.status === 'Draft').length,
      hidden: cities.filter((c) => c.status === 'Hidden').length,
    }),
    [cities]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-2xl bg-[#0F2342] text-white p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-[#1D6BFF]/25">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#22D3EE]">
            <Globe className="w-4 h-4" aria-hidden="true" />
            <span>Station Admin & Super Admin Only</span>
          </span>
          <h2 className="font-display text-2xl font-bold">{copy.title}</h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">{copy.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setScreen('list')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              screen === 'list'
                ? 'bg-[#22D3EE] text-[#0F2342]'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            {copy.listTab}
          </button>
          <button
            type="button"
            onClick={() => setScreen('history')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              screen === 'history'
                ? 'bg-[#22D3EE] text-[#0F2342]'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <History className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{copy.historyTab}</span>
          </button>
          <button
            type="button"
            onClick={openAddCity}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D6BFF] hover:bg-[#1558D6] text-white text-xs font-bold transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{copy.addCity}</span>
          </button>
        </div>
      </div>

      {/* Status Toast / Error Banner */}
      {notice && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {notice.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {loading && (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
          {copy.loading}
        </div>
      )}

      {/* SCREEN 1: CITY LIST */}
      {!loading && screen === 'list' && (
        <div className="space-y-4">
          {/* Summary Counters */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-white border border-slate-200 p-4">
              <span className="text-xs text-slate-500 block">Total Cities</span>
              <span className="font-mono text-2xl font-bold text-[#0F2342] tabular-nums">
                {cities.length}
              </span>
            </div>
            <div className="rounded-xl bg-white border border-slate-200 p-4">
              <span className="text-xs text-emerald-700 block">{copy.published}</span>
              <span className="font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                {counts.published}
              </span>
            </div>
            <div className="rounded-xl bg-white border border-slate-200 p-4">
              <span className="text-xs text-amber-700 block">{copy.draft}</span>
              <span className="font-mono text-2xl font-bold text-amber-700 tabular-nums">
                {counts.draft}
              </span>
            </div>
            <div className="rounded-xl bg-white border border-slate-200 p-4">
              <span className="text-xs text-slate-600 block">{copy.hidden}</span>
              <span className="font-mono text-2xl font-bold text-slate-700 tabular-nums">
                {counts.hidden}
              </span>
            </div>
          </div>

          {/* Search, Filter & Sort Controls */}
          <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={copy.searchPlaceholder}
                className="w-full min-h-[40px] pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1D6BFF]"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | CityStatus)}
              className="min-h-[40px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1D6BFF]"
            >
              <option value="All">{copy.allStatuses}</option>
              <option value="Published">{copy.published}</option>
              <option value="Draft">{copy.draft}</option>
              <option value="Hidden">{copy.hidden}</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="min-h-[40px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1D6BFF]"
            >
              <option value="name">{copy.sortName}</option>
              <option value="population">{copy.sortPop}</option>
              <option value="year">{copy.sortYear}</option>
              <option value="updated">{copy.sortUpdated}</option>
            </select>
          </div>

          {/* Table */}
          <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[760px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">City (EN / OM / AM)</th>
                  <th className="px-4 py-3">Zone</th>
                  <th className="px-4 py-3">Population</th>
                  <th className="px-4 py-3">Routes</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCities.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      {copy.noCities}
                    </td>
                  </tr>
                )}
                {filteredCities.map((city) => {
                  const rc = routeCountsByCity[city.id] || { active: 0, total: 0 };
                  return (
                    <tr key={city.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#0F2342]">{city.nameEn}</div>
                        <div className="text-xs text-slate-500">
                          {city.nameOm} {city.nameAm ? `· ${city.nameAm}` : ''}
                        </div>
                        {city.status === 'Published' &&
                          (!city.mayor?.fullNameEn &&
                            !city.mayor?.fullNameOm &&
                            !city.mayor?.fullNameAm) && (
                            <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>Mayor name missing</span>
                            </span>
                          )}
                        {city.status === 'Published' && !city.officialWebsiteUrl && (
                          <span className="mt-1 ml-2 inline-flex items-center gap-1 text-[11px] font-semibold text-red-600">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            <span>Website missing</span>
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div>{city.zone}</div>
                        <div className="text-slate-400">{city.region}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-700">
                        {Number(city.population || 0).toLocaleString()}
                        <span className="block text-[11px] text-slate-400">
                          Est. {city.yearFounded}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">
                        <button
                          type="button"
                          onClick={() => openEditCity(city, 'routes')}
                          className="text-[#1D6BFF] hover:underline font-semibold cursor-pointer"
                        >
                          {rc.active} active / {rc.total} total
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusBadgeClass(
                            city.status
                          )}`}
                        >
                          {city.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        <div className="font-mono tabular-nums">
                          {city.updatedAt.slice(0, 10)}
                        </div>
                        {city.updatedByName && (
                          <div className="text-[11px] text-slate-400 truncate max-w-[120px]">
                            {city.updatedByName}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => openPreview(city)}
                            title={copy.preview}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditCity(city, 'basic')}
                            title={copy.edit}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-sky-50 text-[#1D6BFF] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {city.status !== 'Published' ? (
                            <button
                              type="button"
                              onClick={() => void handleQuickStatus(city, 'Published')}
                              className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              {copy.publish}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleQuickStatus(city, 'Hidden')}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-[11px] font-bold cursor-pointer"
                            >
                              <EyeOff className="w-3 h-3" />
                              <span>{copy.hide}</span>
                            </button>
                          )}

                          {confirmDeleteId === city.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleDeleteCity(city)}
                                className="px-2 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer"
                              >
                                {copy.confirmDeleteCity}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold cursor-pointer"
                              >
                                {copy.cancel}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(city.id)}
                              title={copy.delete}
                              className="p-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SCREEN 2: CITY FORM (5 TABS) */}
      {!loading && screen === 'form' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setScreen('list')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F2342] hover:text-[#1D6BFF] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{copy.backToList}</span>
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openPreview(previewDraft)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#1D6BFF] text-[#1D6BFF] hover:bg-sky-50 text-xs font-bold cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{copy.preview}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSaveCity()}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D6BFF] hover:bg-[#1558D6] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving…' : copy.save}</span>
              </button>
            </div>
          </div>

          {/* Pre-publish warnings: Mayor name & Official website address */}
          {(() => {
            const hasMayorName = Boolean(
              draft.mayor?.fullNameEn?.trim() ||
                draft.mayor?.fullNameOm?.trim() ||
                draft.mayor?.fullNameAm?.trim()
            );
            const hasWebsite = Boolean((draft.officialWebsiteUrl || '').trim());
            const showMayorWarn = !hasMayorName;
            const showSiteWarn = draft.status === 'Published' && !hasWebsite;
            if (!showMayorWarn && !showSiteWarn) return null;
            return (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 space-y-1.5 text-xs text-amber-900">
                {showMayorWarn && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        Mayor&apos;s name is missing. Add it in the Mayor tab before publishing so it appears on the city page.
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setFormTab('mayor')}
                      className="font-bold text-[#0F2342] underline hover:text-[#1D6BFF] cursor-pointer"
                    >
                      Open Mayor tab
                    </button>
                  </div>
                )}
                {showSiteWarn && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-red-800">
                      <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                      <span>
                        Official website address (https://) is required when publishing this city.
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setFormTab('links')}
                      className="font-bold text-red-800 underline hover:text-red-900 cursor-pointer"
                    >
                      Open Links tab
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          {/* 7 Form Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {(
              [
                { id: 'basic', label: copy.basicTab },
                { id: 'history', label: copy.historyFormTab },
                { id: 'mayor', label: copy.mayorTab },
                { id: 'station', label: copy.stationTab },
                { id: 'routes', label: `${copy.routesTab} (${draftRoutes.length})` },
                { id: 'photos', label: `${copy.photosTab} (${(draft.photos || []).length})` },
                { id: 'links', label: copy.linksTab },
              ] as { id: FormTab; label: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFormTab(t.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                  formTab === t.id
                    ? 'bg-[#0F2342] text-white border-[#0F2342]'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-[#1D6BFF]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={handleSaveCity}
            className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5"
          >
            {/* TAB 1: Basic Info */}
            {formTab === 'basic' && (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Name (English) *</span>
                  <input
                    required
                    value={draft.nameEn}
                    onChange={(e) => setDraft({ ...draft, nameEn: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Name (Afaan Oromo)</span>
                  <input
                    value={draft.nameOm}
                    onChange={(e) => setDraft({ ...draft, nameOm: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Name (Amharic)</span>
                  <input
                    value={draft.nameAm}
                    onChange={(e) => setDraft({ ...draft, nameAm: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                  />
                </label>

                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>URL Slug (optional)</span>
                  <input
                    value={draft.slug}
                    placeholder="auto-generated"
                    onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Region *</span>
                  <input
                    required
                    value={draft.region}
                    onChange={(e) => setDraft({ ...draft, region: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Zone *</span>
                  <input
                    required
                    value={draft.zone}
                    onChange={(e) => setDraft({ ...draft, zone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                  />
                </label>

                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Status</span>
                  <select
                    value={draft.status}
                    onChange={(e) => setDraft({ ...draft, status: e.target.value as CityStatus })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal bg-white"
                  >
                    <option value="Draft">Draft (not visible publicly)</option>
                    <option value="Published">Published (visible in Oromia Cities)</option>
                    <option value="Hidden">Hidden (removed from public view)</option>
                  </select>
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Year Founded *</span>
                  <input
                    required
                    type="number"
                    min={500}
                    max={new Date().getFullYear()}
                    value={draft.yearFounded}
                    onChange={(e) => setDraft({ ...draft, yearFounded: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Population *</span>
                  <input
                    required
                    type="number"
                    min={0}
                    value={draft.population}
                    onChange={(e) => setDraft({ ...draft, population: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-normal"
                  />
                </label>

                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Population Year *</span>
                  <input
                    required
                    type="number"
                    min={1900}
                    max={new Date().getFullYear() + 1}
                    value={draft.populationYear}
                    onChange={(e) => setDraft({ ...draft, populationYear: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Elevation (m) *</span>
                  <input
                    required
                    type="number"
                    value={draft.elevationM}
                    onChange={(e) => setDraft({ ...draft, elevationM: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Area (km²)</span>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    value={draft.areaKm2 ?? ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        areaKm2: e.target.value === '' ? undefined : Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-normal"
                  />
                </label>

                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>City Center Latitude *</span>
                  <input
                    required
                    type="number"
                    step="0.0001"
                    value={draft.latitude}
                    onChange={(e) => setDraft({ ...draft, latitude: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>City Center Longitude *</span>
                  <input
                    required
                    type="number"
                    step="0.0001"
                    value={draft.longitude}
                    onChange={(e) => setDraft({ ...draft, longitude: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Last Checked Date</span>
                  <input
                    type="date"
                    value={draft.lastCheckedDate}
                    onChange={(e) => setDraft({ ...draft, lastCheckedDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-normal"
                  />
                </label>

                <label className="space-y-1 text-xs font-semibold text-slate-700 sm:col-span-2 lg:col-span-3">
                  <span>
                    Official website address{' '}
                    {draft.status === 'Published' ? '(required to publish, https://) *' : '(https://)'}
                  </span>
                  <input
                    type="url"
                    required={draft.status === 'Published'}
                    value={draft.officialWebsiteUrl || ''}
                    onChange={(e) =>
                      setDraft({ ...draft, officialWebsiteUrl: e.target.value })
                    }
                    placeholder="https://example-city.gov.et"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-normal"
                  />
                </label>

                <label className="space-y-1 text-xs font-semibold text-slate-700 sm:col-span-2 lg:col-span-3">
                  <span>Information Source</span>
                  <input
                    value={draft.source}
                    onChange={(e) => setDraft({ ...draft, source: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                  />
                </label>
              </div>
            )}

            {/* TAB 2: History, Economy & Notable Places */}
            {formTab === 'history' && (
              <div className="space-y-4">
                <div className="grid lg:grid-cols-3 gap-4">
                  <label className="space-y-1 text-xs font-semibold text-slate-700">
                    <span>Short Description (EN)</span>
                    <textarea
                      rows={3}
                      value={draft.shortDescriptionEn}
                      onChange={(e) => setDraft({ ...draft, shortDescriptionEn: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-slate-700">
                    <span>Short Description (OM)</span>
                    <textarea
                      rows={3}
                      value={draft.shortDescriptionOm}
                      onChange={(e) => setDraft({ ...draft, shortDescriptionOm: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-slate-700">
                    <span>Short Description (AM)</span>
                    <textarea
                      rows={3}
                      value={draft.shortDescriptionAm}
                      onChange={(e) => setDraft({ ...draft, shortDescriptionAm: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                    />
                  </label>
                </div>

                <div className="grid lg:grid-cols-3 gap-4">
                  <label className="space-y-1 text-xs font-semibold text-slate-700">
                    <span>Short History (EN)</span>
                    <textarea
                      rows={4}
                      value={draft.historyEn}
                      onChange={(e) => setDraft({ ...draft, historyEn: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-slate-700">
                    <span>Short History (OM)</span>
                    <textarea
                      rows={4}
                      value={draft.historyOm}
                      onChange={(e) => setDraft({ ...draft, historyOm: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-slate-700">
                    <span>Short History (AM)</span>
                    <textarea
                      rows={4}
                      value={draft.historyAm}
                      onChange={(e) => setDraft({ ...draft, historyAm: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                    />
                  </label>
                </div>

                <div className="grid lg:grid-cols-3 gap-4">
                  <label className="space-y-1 text-xs font-semibold text-slate-700">
                    <span>Main Economy (EN)</span>
                    <textarea
                      rows={2}
                      value={draft.mainEconomyEn}
                      onChange={(e) => setDraft({ ...draft, mainEconomyEn: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-slate-700">
                    <span>Main Economy (OM)</span>
                    <textarea
                      rows={2}
                      value={draft.mainEconomyOm}
                      onChange={(e) => setDraft({ ...draft, mainEconomyOm: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-slate-700">
                    <span>Main Economy (AM)</span>
                    <textarea
                      rows={2}
                      value={draft.mainEconomyAm}
                      onChange={(e) => setDraft({ ...draft, mainEconomyAm: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                    />
                  </label>
                </div>

                <label className="block space-y-1 text-xs font-semibold text-slate-700">
                  <span>Notable Places (one place per line)</span>
                  <textarea
                    rows={4}
                    value={notablePlacesText}
                    onChange={(e) => setNotablePlacesText(e.target.value)}
                    placeholder="Lake Hora&#10;City Square&#10;Main University"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                  />
                </label>
              </div>
            )}

            {/* TAB 3: Station Details */}
            {formTab === 'station' && (
              <div className="grid sm:grid-cols-2 gap-4">
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Station Name *</span>
                  <input
                    value={draft.station.name}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        station: { ...draft.station, name: e.target.value },
                      })
                    }
                    placeholder={`${draft.nameEn || 'City'} Bus Station`}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Opening Hours</span>
                  <input
                    value={draft.station.openingHours}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        station: { ...draft.station, openingHours: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-700 sm:col-span-2">
                  <span>Address</span>
                  <input
                    value={draft.station.address}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        station: { ...draft.station, address: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Station Latitude *</span>
                  <input
                    type="number"
                    step="0.0001"
                    value={draft.station.latitude}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        station: { ...draft.station, latitude: Number(e.target.value) },
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Station Longitude *</span>
                  <input
                    type="number"
                    step="0.0001"
                    value={draft.station.longitude}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        station: { ...draft.station, longitude: Number(e.target.value) },
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Phone Number</span>
                  <input
                    value={draft.station.phone}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        station: { ...draft.station, phone: e.target.value },
                      })
                    }
                    placeholder="+251 22 111 0911"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-normal"
                  />
                </label>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        station: {
                          ...draft.station,
                          latitude: draft.latitude,
                          longitude: draft.longitude,
                        },
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-[#0F2342] cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#1D6BFF]" />
                    <span>Copy city center coordinates</span>
                  </button>
                </div>
              </div>
            )}

            {/* TAB 4: Routes & Fares */}
            {formTab === 'routes' && (
              <div className="space-y-5">
                {!draft.id ? (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900">
                    {copy.saveFirstForRoutes}
                  </div>
                ) : (
                  <>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                      <h3 className="text-sm font-bold text-[#0F2342] flex items-center gap-2">
                        <RouteIcon className="w-4 h-4 text-[#1D6BFF]" />
                        <span>
                          {editingRouteId ? 'Edit Route' : copy.addRoute} → {draft.nameEn}
                        </span>
                      </h3>
                      <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3">
                        <label className="space-y-1 text-[11px] font-semibold text-slate-600 lg:col-span-2">
                          <span>Origin Station / City</span>
                          <input
                            value={routeOrigin}
                            onChange={(e) => setRouteOrigin(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-normal"
                          />
                        </label>
                        <label className="space-y-1 text-[11px] font-semibold text-slate-600">
                          <span>Distance (km)</span>
                          <input
                            type="number"
                            step="0.1"
                            min="1"
                            value={routeDistance}
                            onChange={(e) => setRouteDistance(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-mono font-normal"
                          />
                        </label>
                        <label className="space-y-1 text-[11px] font-semibold text-slate-600">
                          <span>Fare (ETB)</span>
                          <input
                            type="number"
                            min="1"
                            value={routeFare}
                            onChange={(e) => setRouteFare(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-mono font-normal"
                          />
                        </label>
                        <label className="space-y-1 text-[11px] font-semibold text-slate-600">
                          <span>Time (min)</span>
                          <input
                            type="number"
                            min="1"
                            value={routeTime}
                            onChange={(e) => setRouteTime(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-mono font-normal"
                          />
                        </label>
                        <label className="space-y-1 text-[11px] font-semibold text-slate-600">
                          <span>Vehicle Type</span>
                          <select
                            value={routeVehicle}
                            onChange={(e) =>
                              setRouteVehicle(e.target.value as CityRouteVehicleType)
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-normal"
                          >
                            {VEHICLE_TYPES.map((vt) => (
                              <option key={vt} value={vt}>
                                {vt}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <select
                          value={routeStatus}
                          onChange={(e) =>
                            setRouteStatus(e.target.value === 'Paused' ? 'Paused' : 'Active')
                          }
                          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                        >
                          <option value="Active">Active</option>
                          <option value="Paused">Paused</option>
                        </select>
                        <div className="flex items-center gap-2">
                          {editingRouteId && (
                            <button
                              type="button"
                              onClick={resetRouteForm}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                            >
                              {copy.cancel}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleSaveRoute()}
                            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#1D6BFF] hover:bg-[#1558D6] text-white text-xs font-bold cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{editingRouteId ? 'Update Route' : copy.addRoute}</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left text-xs min-w-[600px]">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                          <tr>
                            <th className="px-3 py-2.5">Origin → Destination</th>
                            <th className="px-3 py-2.5">Vehicle</th>
                            <th className="px-3 py-2.5">Distance</th>
                            <th className="px-3 py-2.5">Official Fare</th>
                            <th className="px-3 py-2.5">Time</th>
                            <th className="px-3 py-2.5">Status</th>
                            <th className="px-3 py-2.5 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {draftRoutes.length === 0 && (
                            <tr>
                              <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                                {copy.noRoutes}
                              </td>
                            </tr>
                          )}
                          {draftRoutes.map((rt) => (
                            <tr key={rt.id}>
                              <td className="px-3 py-2.5 font-semibold text-[#0F2342]">
                                {rt.originCity} → {rt.destinationCityName}
                              </td>
                              <td className="px-3 py-2.5 text-slate-600">{rt.vehicleType}</td>
                              <td className="px-3 py-2.5 font-mono tabular-nums">
                                {rt.distanceKm} km
                              </td>
                              <td className="px-3 py-2.5 font-mono font-bold text-[#1D6BFF] tabular-nums">
                                {rt.officialFareEtb} ETB
                              </td>
                              <td className="px-3 py-2.5 font-mono tabular-nums">
                                {rt.travelTimeMin} min
                              </td>
                              <td className="px-3 py-2.5">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                    rt.status === 'Active'
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : 'bg-slate-100 text-slate-600 border-slate-300'
                                  }`}
                                >
                                  {rt.status}
                                </span>
                              </td>
                              <td className="px-3 py-2.5">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => startEditRoute(rt)}
                                    title="Edit route"
                                    className="p-1 rounded border border-slate-200 hover:bg-sky-50 text-[#1D6BFF] cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleRouteStatus(rt)}
                                    title={rt.status === 'Active' ? 'Pause' : 'Resume'}
                                    className="p-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                                  >
                                    {rt.status === 'Active' ? (
                                      <PauseCircle className="w-3.5 h-3.5" />
                                    ) : (
                                      <PlayCircle className="w-3.5 h-3.5 text-emerald-600" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteRoute(rt.id)}
                                    title="Remove route"
                                    className="p-1 rounded border border-red-200 hover:bg-red-50 text-red-600 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* TAB 5: Photos */}
            {formTab === 'photos' && (
              <div className="space-y-5">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                  <h3 className="text-sm font-bold text-[#0F2342] flex items-center gap-2">
                    <ImagePlus className="w-4 h-4 text-[#1D6BFF]" />
                    <span>{copy.addPhoto}</span>
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <label className="space-y-1 text-[11px] font-semibold text-slate-600 sm:col-span-2">
                      <span>Photo URL (https://, http://, or /assets/...)</span>
                      <input
                        value={newPhotoUrl}
                        onChange={(e) => setNewPhotoUrl(e.target.value)}
                        placeholder="/assets/cities/bishoftu_crater_lake.jpg"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-mono font-normal"
                      />
                    </label>
                    <label className="space-y-1 text-[11px] font-semibold text-slate-600">
                      <span>Caption (English)</span>
                      <input
                        value={newPhotoCaptionEn}
                        onChange={(e) => setNewPhotoCaptionEn(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-normal"
                      />
                    </label>
                    <label className="space-y-1 text-[11px] font-semibold text-slate-600">
                      <span>Caption (Afaan Oromo)</span>
                      <input
                        value={newPhotoCaptionOm}
                        onChange={(e) => setNewPhotoCaptionOm(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-normal"
                      />
                    </label>
                    <label className="space-y-1 text-[11px] font-semibold text-slate-600 sm:col-span-2">
                      <span>Caption (Amharic)</span>
                      <input
                        value={newPhotoCaptionAm}
                        onChange={(e) => setNewPhotoCaptionAm(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-normal"
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddPhoto}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F2342] hover:bg-[#17335E] text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#22D3EE]" />
                    <span>{copy.addPhoto}</span>
                  </button>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {(draft.photos || []).map((photo) => (
                    <div
                      key={photo.id}
                      className="rounded-xl overflow-hidden border border-slate-200 bg-white"
                    >
                      <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                        <img
                          src={photo.url}
                          alt={photo.captionEn || 'City photo'}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-3 space-y-2">
                        <p className="text-xs font-semibold text-[#0F2342] truncate">
                          {photo.captionEn || photo.url}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(photo.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 3: Mayor (Leadership Profile, Education, Photo Crop & Change Mayor) */}
            {formTab === 'mayor' && (() => {
              const mayor: CityMayorRecord = draft.mayor || createEmptyMayorDraft();
              const educationList: MayorEducationEntry[] = Array.isArray(mayor.education)
                ? mayor.education
                : [];
              const mayorHistoryList = Array.isArray(draft.mayorHistory)
                ? draft.mayorHistory
                : [];
              const updateMayor = (patch: Partial<CityMayorRecord>) => {
                setDraft((prev) => {
                  const base = prev.mayor || createEmptyMayorDraft();
                  return {
                    ...prev,
                    mayor: {
                      ...base,
                      ...patch,
                    },
                  };
                });
              };
              const addEducationRow = () => {
                updateMayor({
                  education: [
                    ...educationList,
                    {
                      id: `edu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      degreeLevel: "Bachelor's",
                      fieldOfStudy: '',
                      institution: '',
                    },
                  ],
                });
              };
              const updateEducationRow = (
                index: number,
                patch: Partial<MayorEducationEntry>
              ) => {
                updateMayor({
                  education: educationList.map((row, idx) =>
                    idx === index ? { ...row, ...patch } : row
                  ),
                });
              };
              const removeEducationRow = (index: number) => {
                updateMayor({
                  education: educationList.filter((_, idx) => idx !== index),
                });
              };

              return (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                    <div className="flex items-center gap-2">
                      <User className="w-5 h-5 text-[#1D6BFF]" />
                      <div>
                        <h3 className="text-sm font-bold text-[#0F2342]">Mayor & City Leadership</h3>
                        <p className="text-xs text-slate-500">
                          Empty fields are hidden automatically on the public city page. Never enter unverified or guessed facts.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F2342] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={mayor.visible !== false}
                          onChange={(e) => updateMayor({ visible: e.target.checked })}
                          className="rounded border-slate-300 text-[#1D6BFF] focus:ring-[#1D6BFF]"
                        />
                        <span>Show Mayor card</span>
                      </label>
                      {isEditingExisting && draft.id && (
                        <button
                          type="button"
                          onClick={openChangeMayorModal}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F2342] hover:bg-[#17335E] text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5 text-[#22D3EE]" aria-hidden="true" />
                          <span>Change Mayor</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {!mayor.fullNameEn?.trim() &&
                    !mayor.fullNameOm?.trim() &&
                    !mayor.fullNameAm?.trim() && (
                      <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>
                          Mayor&apos;s name is currently blank. The Mayor card stays hidden on the public page until a name is saved.
                        </span>
                      </div>
                    )}

                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <label className="space-y-1 text-xs font-semibold text-slate-700">
                      <span>Full Name (English)</span>
                      <input
                        value={mayor.fullNameEn}
                        onChange={(e) => updateMayor({ fullNameEn: e.target.value })}
                        placeholder="e.g. Full name in English"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                      />
                    </label>
                    <label className="space-y-1 text-xs font-semibold text-slate-700">
                      <span>Full Name (Afaan Oromo)</span>
                      <input
                        value={mayor.fullNameOm}
                        onChange={(e) => updateMayor({ fullNameOm: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                      />
                    </label>
                    <label className="space-y-1 text-xs font-semibold text-slate-700">
                      <span>Full Name (Amharic)</span>
                      <input
                        value={mayor.fullNameAm}
                        onChange={(e) => updateMayor({ fullNameAm: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                      />
                    </label>

                    <label className="space-y-1 text-xs font-semibold text-slate-700">
                      <span>Official Title</span>
                      <input
                        value={mayor.title}
                        onChange={(e) => updateMayor({ title: e.target.value })}
                        placeholder="Mayor"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                      />
                    </label>
                    <label className="space-y-1 text-xs font-semibold text-slate-700">
                      <span>Place of Birth</span>
                      <input
                        value={mayor.placeOfBirth || ''}
                        onChange={(e) => updateMayor({ placeOfBirth: e.target.value })}
                        placeholder="Leave empty if unknown"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                      />
                    </label>
                    <label className="space-y-1 text-xs font-semibold text-slate-700">
                      <span>Age (18–120)</span>
                      <input
                        type="number"
                        min={18}
                        max={120}
                        value={mayor.age ?? ''}
                        onChange={(e) =>
                          updateMayor({
                            age: e.target.value === '' ? undefined : Number(e.target.value),
                          })
                        }
                        placeholder="Leave empty if unknown"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-normal"
                      />
                    </label>

                    <label className="space-y-1 text-xs font-semibold text-slate-700">
                      <span>Term Start Year</span>
                      <input
                        type="number"
                        min={1900}
                        max={new Date().getFullYear() + 1}
                        value={mayor.termStartYear ?? ''}
                        onChange={(e) =>
                          updateMayor({
                            termStartYear:
                              e.target.value === '' ? undefined : Number(e.target.value),
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-normal"
                      />
                    </label>
                    <label className="space-y-1 text-xs font-semibold text-slate-700">
                      <span>Last Checked Date</span>
                      <input
                        type="date"
                        value={mayor.lastCheckedDate || ''}
                        onChange={(e) => updateMayor({ lastCheckedDate: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-normal"
                      />
                    </label>
                    <label className="space-y-1 text-xs font-semibold text-slate-700">
                      <span>Information Source</span>
                      <input
                        value={mayor.source || ''}
                        onChange={(e) => updateMayor({ source: e.target.value })}
                        placeholder="Official city registry or statement"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                      />
                    </label>

                    <label className="space-y-1 text-xs font-semibold text-slate-700 sm:col-span-2 lg:col-span-3">
                      <span>Short Note (optional)</span>
                      <textarea
                        rows={2}
                        value={mayor.note || ''}
                        onChange={(e) => updateMayor({ note: e.target.value })}
                        placeholder="Brief public note about term or office..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                      />
                    </label>
                  </div>

                  {/* Education Entries Editor */}
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <GraduationCap className="w-4 h-4 text-[#1D6BFF]" aria-hidden="true" />
                        <h4 className="text-xs font-bold text-[#0F2342]">
                          Education ({educationList.length})
                        </h4>
                      </div>
                      <button
                        type="button"
                        onClick={addEducationRow}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1D6BFF] hover:bg-[#1558D6] text-white text-[11px] font-bold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Add Education</span>
                      </button>
                    </div>
                    {educationList.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No education entries added yet. Section stays hidden on the public page when empty.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {educationList.map((edu, idx) => (
                          <div
                            key={edu.id || idx}
                            className="grid sm:grid-cols-12 gap-2.5 items-end rounded-xl bg-white border border-slate-200 p-3"
                          >
                            <label className="space-y-1 text-[11px] font-semibold text-slate-600 sm:col-span-3">
                              <span>Degree Level</span>
                              <select
                                value={edu.degreeLevel}
                                onChange={(e) =>
                                  updateEducationRow(idx, {
                                    degreeLevel: e.target.value as MayorDegreeLevel,
                                  })
                                }
                                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-normal bg-white"
                              >
                                {DEGREE_LEVELS.map((lvl) => (
                                  <option key={lvl} value={lvl}>
                                    {lvl}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="space-y-1 text-[11px] font-semibold text-slate-600 sm:col-span-4">
                              <span>Field of Study</span>
                              <input
                                value={edu.fieldOfStudy}
                                onChange={(e) =>
                                  updateEducationRow(idx, { fieldOfStudy: e.target.value })
                                }
                                placeholder="e.g. Public Administration"
                                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-normal"
                              />
                            </label>
                            <label className="space-y-1 text-[11px] font-semibold text-slate-600 sm:col-span-4">
                              <span>Institution</span>
                              <input
                                value={edu.institution}
                                onChange={(e) =>
                                  updateEducationRow(idx, { institution: e.target.value })
                                }
                                placeholder="e.g. University name"
                                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-normal"
                              />
                            </label>
                            <div className="sm:col-span-1 flex justify-end">
                              <button
                                type="button"
                                onClick={() => removeEducationRow(idx)}
                                title="Remove education entry"
                                className="p-2 rounded-lg border border-red-200 hover:bg-red-50 text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <MayorPhotoCropper
                    token={token}
                    currentPhotoUrl={mayor.photoUrl}
                    currentAltText={mayor.photoAlt}
                    currentPermissionConfirmed={mayor.permissionConfirmed}
                    onChange={(nextPhoto) =>
                      updateMayor({
                        photoUrl: nextPhoto.photoUrl,
                        photoAlt: nextPhoto.photoAlt,
                        permissionConfirmed: nextPhoto.permissionConfirmed,
                      })
                    }
                  />

                  {/* Former Mayors History List */}
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <History className="w-4 h-4 text-[#0F2342]" aria-hidden="true" />
                      <h4 className="text-xs font-bold text-[#0F2342]">
                        Former Mayors History ({mayorHistoryList.length})
                      </h4>
                    </div>
                    {mayorHistoryList.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No former mayors recorded yet. When you use &ldquo;Change Mayor&rdquo;, the outgoing mayor is saved here automatically.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-200 rounded-xl bg-white border border-slate-200">
                        {mayorHistoryList.map((entry, historyIdx) => {
                          const displayName =
                            entry.fullNameEn || entry.fullNameOm || entry.fullNameAm || 'Mayor';
                          return (
                            <div
                              key={`${entry.replacedAt}-${displayName}-${historyIdx}`}
                              className="p-3.5 space-y-1 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <span className="font-bold text-[#0F2342]">{displayName}</span>
                                  {entry.title && (
                                    <span className="ml-2 text-slate-500">{entry.title}</span>
                                  )}
                                </div>
                                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                                  Replaced {new Date(entry.replacedAt).toLocaleDateString()}
                                  {entry.replacedByName ? ` · by ${entry.replacedByName}` : ''}
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-slate-600">
                                {entry.termStartYear && (
                                  <span className="tabular-nums">
                                    Term started: {entry.termStartYear}
                                  </span>
                                )}
                                {typeof entry.age === 'number' && (
                                  <span className="tabular-nums">Age: {entry.age}</span>
                                )}
                                {entry.placeOfBirth && (
                                  <span>Born: {entry.placeOfBirth}</span>
                                )}
                              </div>
                              {Array.isArray(entry.education) && entry.education.length > 0 && (
                                <ul className="text-[11px] text-slate-600 space-y-0.5 pt-0.5">
                                  {entry.education.map((ed, i) => (
                                    <li key={ed.id || i}>
                                      <strong className="text-[#0F2342]">{ed.degreeLevel}</strong>
                                      {ed.fieldOfStudy ? ` — ${ed.fieldOfStudy}` : ''}
                                      {ed.institution ? ` · ${ed.institution}` : ''}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* TAB 7: Links (Official City Website + Source) */}
            {formTab === 'links' && (() => {
              const websiteTrim = (draft.officialWebsiteUrl || '').trim();
              let isValidHttps = false;
              if (websiteTrim) {
                try {
                  const u = new URL(websiteTrim);
                  isValidHttps = u.protocol === 'https:' && Boolean(u.hostname);
                } catch {
                  isValidHttps = false;
                }
              }
              return (
                <div className="space-y-5">
                  <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
                    <Link2 className="w-5 h-5 text-[#1D6BFF]" />
                    <div>
                      <h3 className="text-sm font-bold text-[#0F2342]">Official Links & Source Verification</h3>
                      <p className="text-xs text-slate-500">
                        When a valid https:// website is set, a separate &ldquo;Visit {draft.nameEn || 'City'}&rdquo; button appears on the public city page and opens in a new tab. If empty, the button is hidden.
                      </p>
                    </div>
                  </div>

                  <label className="block space-y-1 text-xs font-semibold text-slate-700">
                    <span>
                      Official website address{' '}
                      {draft.status === 'Published'
                        ? '(required when published, must start with https://) *'
                        : '(must start with https://)'}
                    </span>
                    <input
                      type="url"
                      required={draft.status === 'Published'}
                      value={draft.officialWebsiteUrl || ''}
                      onChange={(e) =>
                        setDraft({ ...draft, officialWebsiteUrl: e.target.value })
                      }
                      placeholder="https://example-city.gov.et"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono font-normal"
                    />
                  </label>

                  {websiteTrim && !isValidHttps && (
                    <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                      Website address must be a valid URL starting with https://
                    </p>
                  )}

                  {websiteTrim && isValidHttps && (
                    <div className="flex flex-wrap items-center gap-3 rounded-xl bg-cyan-50 border border-cyan-200 px-4 py-3 text-xs text-[#0F2342]">
                      <span className="font-semibold">
                        Public button preview: &ldquo;Visit {draft.nameEn || 'City'}&rdquo;
                      </span>
                      <a
                        href={websiteTrim}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-bold text-[#1D6BFF] hover:underline"
                      >
                        <span>Test link in new tab</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}

                  <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                    <label className="space-y-1 text-xs font-semibold text-slate-700">
                      <span>Primary Source of City Information</span>
                      <input
                        value={draft.source}
                        onChange={(e) => setDraft({ ...draft, source: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                      />
                    </label>
                    <label className="space-y-1 text-xs font-semibold text-slate-700">
                      <span>Last Updated / Checked Date</span>
                      <input
                        type="date"
                        value={draft.lastCheckedDate}
                        onChange={(e) => setDraft({ ...draft, lastCheckedDate: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-normal"
                      />
                    </label>
                  </div>
                </div>
              );
            })()}
          </form>
        </div>
      )}

      {/* SCREEN 3: PREVIEW */}
      {!loading && screen === 'preview' && previewCity && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setScreen(isEditingExisting || draft.nameEn ? 'form' : 'list')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F2342] hover:text-[#1D6BFF] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{copy.backToList}</span>
            </button>
            <button
              type="button"
              onClick={() => openEditCity(previewCity, 'basic')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D6BFF] text-white text-xs font-bold cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{copy.edit}</span>
            </button>
          </div>
          <CityInfoView city={previewCity} language={language} isPreview />
        </div>
      )}

      {/* SCREEN 4: CHANGE HISTORY */}
      {!loading && screen === 'history' && (
        <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-[#1D6BFF]" />
            <h3 className="text-sm font-bold text-[#0F2342]">{copy.historyTab}</h3>
          </div>
          <table className="w-full text-left text-xs min-w-[680px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
              <tr>
                <th className="px-4 py-3">Date & Time</th>
                <th className="px-4 py-3">Staff Member</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    {copy.noHistory}
                  </td>
                </tr>
              )}
              {auditLogs.map((entry) => (
                <tr key={entry.id}>
                  <td className="px-4 py-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {new Date(entry.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-semibold text-[#0F2342] block">{entry.actorName}</span>
                    <span className="text-[11px] text-slate-400">{entry.actorRole}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-mono text-[11px] font-bold text-[#1D6BFF]">
                      {entry.action}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-700">{entry.targetId}</td>
                  <td className="px-4 py-3 text-slate-600">{entry.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* CHANGE MAYOR MODAL */}
      {showChangeMayorModal && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#0F2342]/70 p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-mayor-heading"
          onClick={() => !changingMayor && setShowChangeMayorModal(false)}
        >
          <form
            onSubmit={handleConfirmChangeMayor}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden my-6"
          >
            <div className="bg-[#0F2342] text-white px-5 py-4 flex items-center justify-between gap-3">
              <div>
                <h3 id="change-mayor-heading" className="font-display text-lg font-bold">
                  Change Mayor — {draft.nameEn}
                </h3>
                <p className="text-xs text-slate-300">
                  The current mayor will move to Former Mayors History and the public page updates immediately.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !changingMayor && setShowChangeMayorModal(false)}
                aria-label="Close Change Mayor dialog"
                className="p-1.5 rounded-lg hover:bg-white/10 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {changeMayorError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900">
                  {changeMayorError}
                </div>
              )}

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>New Mayor Name (EN) *</span>
                  <input
                    required
                    value={newMayorDraft.fullNameEn}
                    onChange={(e) =>
                      setNewMayorDraft({ ...newMayorDraft, fullNameEn: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>New Mayor Name (OM)</span>
                  <input
                    value={newMayorDraft.fullNameOm}
                    onChange={(e) =>
                      setNewMayorDraft({ ...newMayorDraft, fullNameOm: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>New Mayor Name (AM)</span>
                  <input
                    value={newMayorDraft.fullNameAm}
                    onChange={(e) =>
                      setNewMayorDraft({ ...newMayorDraft, fullNameAm: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                  />
                </label>

                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Official Title</span>
                  <input
                    value={newMayorDraft.title}
                    onChange={(e) =>
                      setNewMayorDraft({ ...newMayorDraft, title: e.target.value })
                    }
                    placeholder="Mayor"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Place of Birth</span>
                  <input
                    value={newMayorDraft.placeOfBirth || ''}
                    onChange={(e) =>
                      setNewMayorDraft({ ...newMayorDraft, placeOfBirth: e.target.value })
                    }
                    placeholder="Leave empty if unknown"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Age (18–120)</span>
                  <input
                    type="number"
                    min={18}
                    max={120}
                    value={newMayorDraft.age ?? ''}
                    onChange={(e) =>
                      setNewMayorDraft({
                        ...newMayorDraft,
                        age: e.target.value === '' ? undefined : Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-normal"
                  />
                </label>

                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Term Start Year</span>
                  <input
                    type="number"
                    min={1900}
                    max={new Date().getFullYear() + 1}
                    value={newMayorDraft.termStartYear ?? ''}
                    onChange={(e) =>
                      setNewMayorDraft({
                        ...newMayorDraft,
                        termStartYear:
                          e.target.value === '' ? undefined : Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Last Checked Date</span>
                  <input
                    type="date"
                    value={newMayorDraft.lastCheckedDate || ''}
                    onChange={(e) =>
                      setNewMayorDraft({ ...newMayorDraft, lastCheckedDate: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-normal"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Information Source</span>
                  <input
                    value={newMayorDraft.source || ''}
                    onChange={(e) =>
                      setNewMayorDraft({ ...newMayorDraft, source: e.target.value })
                    }
                    placeholder="Official city registry or statement"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                  />
                </label>

                <label className="space-y-1 text-xs font-semibold text-slate-700 sm:col-span-2 lg:col-span-3">
                  <span>Short Note (optional)</span>
                  <textarea
                    rows={2}
                    value={newMayorDraft.note || ''}
                    onChange={(e) =>
                      setNewMayorDraft({ ...newMayorDraft, note: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-normal"
                  />
                </label>
              </div>

              {/* New Mayor Education Entries */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F2342]">
                    <GraduationCap className="w-4 h-4 text-[#1D6BFF]" aria-hidden="true" />
                    <span>Education ({(newMayorDraft.education || []).length})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setNewMayorDraft({
                        ...newMayorDraft,
                        education: [
                          ...(newMayorDraft.education || []),
                          {
                            id: `edu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                            degreeLevel: "Bachelor's",
                            fieldOfStudy: '',
                            institution: '',
                          },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1D6BFF] hover:bg-[#1558D6] text-white text-[11px] font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Add Education</span>
                  </button>
                </div>
                {(newMayorDraft.education || []).map((edu, idx) => (
                  <div
                    key={edu.id || idx}
                    className="grid sm:grid-cols-12 gap-2.5 items-end rounded-xl bg-white border border-slate-200 p-3"
                  >
                    <label className="space-y-1 text-[11px] font-semibold text-slate-600 sm:col-span-3">
                      <span>Degree Level</span>
                      <select
                        value={edu.degreeLevel}
                        onChange={(e) =>
                          setNewMayorDraft({
                            ...newMayorDraft,
                            education: (newMayorDraft.education || []).map((row, i) =>
                              i === idx
                                ? { ...row, degreeLevel: e.target.value as MayorDegreeLevel }
                                : row
                            ),
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-normal bg-white"
                      >
                        {DEGREE_LEVELS.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 text-[11px] font-semibold text-slate-600 sm:col-span-4">
                      <span>Field of Study</span>
                      <input
                        value={edu.fieldOfStudy}
                        onChange={(e) =>
                          setNewMayorDraft({
                            ...newMayorDraft,
                            education: (newMayorDraft.education || []).map((row, i) =>
                              i === idx ? { ...row, fieldOfStudy: e.target.value } : row
                            ),
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-normal"
                      />
                    </label>
                    <label className="space-y-1 text-[11px] font-semibold text-slate-600 sm:col-span-4">
                      <span>Institution</span>
                      <input
                        value={edu.institution}
                        onChange={(e) =>
                          setNewMayorDraft({
                            ...newMayorDraft,
                            education: (newMayorDraft.education || []).map((row, i) =>
                              i === idx ? { ...row, institution: e.target.value } : row
                            ),
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-normal"
                      />
                    </label>
                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          setNewMayorDraft({
                            ...newMayorDraft,
                            education: (newMayorDraft.education || []).filter((_, i) => i !== idx),
                          })
                        }
                        className="p-2 rounded-lg border border-red-200 hover:bg-red-50 text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <MayorPhotoCropper
                token={token}
                currentPhotoUrl={newMayorDraft.photoUrl}
                currentAltText={newMayorDraft.photoAlt}
                currentPermissionConfirmed={newMayorDraft.permissionConfirmed}
                onChange={(nextPhoto) =>
                  setNewMayorDraft({
                    ...newMayorDraft,
                    photoUrl: nextPhoto.photoUrl,
                    photoAlt: nextPhoto.photoAlt,
                    permissionConfirmed: nextPhoto.permissionConfirmed,
                  })
                }
              />

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F2342] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newMayorDraft.visible !== false}
                  onChange={(e) =>
                    setNewMayorDraft({ ...newMayorDraft, visible: e.target.checked })
                  }
                  className="rounded border-slate-300 text-[#1D6BFF] focus:ring-[#1D6BFF]"
                />
                <span>Show new Mayor card on public city page immediately</span>
              </label>
            </div>

            <div className="bg-slate-50 border-t border-slate-200 px-5 py-4 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={changingMayor}
                onClick={() => setShowChangeMayorModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                {copy.cancel}
              </button>
              <button
                type="submit"
                disabled={changingMayor}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#1D6BFF] hover:bg-[#1558D6] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{changingMayor ? 'Updating…' : 'Save New Mayor'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
