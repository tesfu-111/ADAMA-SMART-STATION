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
  ImageUp,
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
import {
  Button,
  Card,
  Checkbox,
  Input,
  Label,
  Modal,
  Select,
  TabButton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from '@/components/ui';
import { apiRequest, apiUrl } from '@/lib/api';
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
} from '@/types';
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

const ADMIN_COPY: Partial<Record<LanguageCode, (typeof ADMIN_COPY_BASE)['en']>> = {
  ...ADMIN_COPY_BASE,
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
  const copy = ADMIN_COPY[language] || ADMIN_COPY_BASE.en;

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
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoBusyId, setPhotoBusyId] = useState<string | null>(null);
  const cityPhotoInputRef = React.useRef<HTMLInputElement | null>(null);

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
          body: newMayorDraft,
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
            body: payload,
          }
        );
        setDraft(cloneCityForDraft(res.city));
        showToast('ok', res.message || 'Saved');
      } else {
        const res = await apiRequest<{ city: CityRecord; message: string }>('/api/admin/cities', {
          method: 'POST',
          token,
          body: payload,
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
          body: { ...city, status: nextStatus },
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

  async function attachPhotoToDraftOrServer(url: string) {
    const captionEn = newPhotoCaptionEn.trim();
    const captionOm = newPhotoCaptionOm.trim();
    const captionAm = newPhotoCaptionAm.trim();

    if (isEditingExisting && draft.id) {
      const res = await apiRequest<{ city: CityRecord; message: string }>(
        `/api/admin/cities/${draft.id}/photos`,
        {
          method: 'POST',
          token,
          body: { url, captionEn, captionOm, captionAm },
        }
      );
      setDraft((prev) => ({
        ...prev,
        photos: (res.city.photos || []).map((p) => ({ ...p })),
      }));
      showToast('ok', res.message || 'Photo added');
      await fetchAdminCities();
      onRefreshPublic?.();
    } else {
      const next: CityPhoto = {
        id: `ph-${Date.now()}`,
        url,
        captionEn,
        captionOm,
        captionAm,
      };
      setDraft((prev) => ({ ...prev, photos: [...(prev.photos || []), next] }));
      showToast('ok', 'Photo added — click Save City to publish it.');
    }

    setNewPhotoUrl('');
    setNewPhotoCaptionEn('');
    setNewPhotoCaptionOm('');
    setNewPhotoCaptionAm('');
  }

  async function handleAddPhoto() {
    const url = newPhotoUrl.trim();
    if (!url) {
      showToast('error', 'Enter a photo URL or upload an image file.');
      return;
    }
    const valid =
      url.startsWith('/api/public/city-media/') ||
      url.startsWith('/assets/') ||
      url.startsWith('https://') ||
      url.startsWith('http://');
    if (!valid) {
      showToast(
        'error',
        'Photo URL must start with https://, http://, /assets/, or /api/public/city-media/.'
      );
      return;
    }
    setUploadingPhoto(true);
    try {
      await attachPhotoToDraftOrServer(url);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not add photo.');
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleUploadCityPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type.toLowerCase())) {
      showToast('error', 'Only JPG, PNG, or WebP photos are allowed.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('error', 'Photo is too large. Maximum size is 5 MB.');
      e.target.value = '';
      return;
    }

    setUploadingPhoto(true);
    setNotice(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read the selected image file.'));
        reader.readAsDataURL(file);
      });
      const uploaded = await apiRequest<{ url: string }>('/api/admin/cities/upload-photo', {
        method: 'POST',
        token,
        body: { dataUrl },
      });
      await attachPhotoToDraftOrServer(uploaded.url);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not upload photo.');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  }

  async function handleRemovePhoto(photoId: string) {
    setNotice(null);
    if (isEditingExisting && draft.id) {
      setPhotoBusyId(photoId);
      try {
        const res = await apiRequest<{ city: CityRecord; message: string }>(
          `/api/admin/cities/${draft.id}/photos/${encodeURIComponent(photoId)}`,
          {
            method: 'DELETE',
            token,
          }
        );
        setDraft((prev) => ({
          ...prev,
          photos: (res.city.photos || []).map((p) => ({ ...p })),
        }));
        showToast('ok', res.message || 'Photo deleted');
        await fetchAdminCities();
        onRefreshPublic?.();
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Could not remove photo.');
      } finally {
        setPhotoBusyId(null);
      }
      return;
    }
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
            body,
          }
        );
        showToast('ok', res.message || 'Saved');
      } else {
        const res = await apiRequest<{ message: string }>(
          `/api/admin/cities/${draft.id}/routes`,
          {
            method: 'POST',
            token,
            body,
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
        body: {
          originCity: route.originCity,
          distanceKm: route.distanceKm,
          officialFareEtb: route.officialFareEtb,
          travelTimeMin: route.travelTimeMin,
          vehicleType: route.vehicleType,
          status: route.status === 'Active' ? 'Paused' : 'Active',
        },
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
          <Button
            type="button"
            onClick={openAddCity}
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{copy.addCity}</span>
          </Button>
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
        <Card className="p-8 text-center text-sm text-slate-500">
          {copy.loading}
        </Card>
      )}

      {/* SCREEN 1: CITY LIST */}
      {!loading && screen === 'list' && (
        <div className="space-y-4">
          {/* Summary Counters */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Card className="p-4">
              <span className="text-xs text-slate-500 block">Total Cities</span>
              <span className="font-mono text-2xl font-bold text-[#0F2342] tabular-nums">
                {cities.length}
              </span>
            </Card>
            <Card className="p-4">
              <span className="text-xs text-emerald-700 block">{copy.published}</span>
              <span className="font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                {counts.published}
              </span>
            </Card>
            <Card className="p-4">
              <span className="text-xs text-amber-700 block">{copy.draft}</span>
              <span className="font-mono text-2xl font-bold text-amber-700 tabular-nums">
                {counts.draft}
              </span>
            </Card>
            <Card className="p-4">
              <span className="text-xs text-slate-600 block">{copy.hidden}</span>
              <span className="font-mono text-2xl font-bold text-slate-700 tabular-nums">
                {counts.hidden}
              </span>
            </Card>
          </div>

          {/* Search, Filter & Sort Controls */}
          <Card className="p-4 flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <Input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={copy.searchPlaceholder}
                className="w-full pl-9 bg-slate-50"
              />
            </div>

            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | CityStatus)}
              className="bg-slate-50"
            >
              <option value="All">{copy.allStatuses}</option>
              <option value="Published">{copy.published}</option>
              <option value="Draft">{copy.draft}</option>
              <option value="Hidden">{copy.hidden}</option>
            </Select>

            <Select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="bg-slate-50"
            >
              <option value="name">{copy.sortName}</option>
              <option value="population">{copy.sortPop}</option>
              <option value="year">{copy.sortYear}</option>
              <option value="updated">{copy.sortUpdated}</option>
            </Select>
          </Card>

          {/* Table */}
          <Card className="overflow-x-auto">
            <Table className="min-w-[760px]">
              <TableHead>
                <TableRow>
                  <TableHeader>City (EN / OM / AM)</TableHeader>
                  <TableHeader>Zone</TableHeader>
                  <TableHeader>Population</TableHeader>
                  <TableHeader>Routes</TableHeader>
                  <TableHeader>Status</TableHeader>
                  <TableHeader>Updated</TableHeader>
                  <TableHeader className="text-right">Actions</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredCities.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="py-8 text-center text-slate-500">
                      {copy.noCities}
                    </TableCell>
                  </TableRow>
                )}
                {filteredCities.map((city) => {
                  const rc = routeCountsByCity[city.id] || { active: 0, total: 0 };
                  return (
                    <TableRow key={city.id}>
                      <TableCell>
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
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">
                        <div>{city.zone}</div>
                        <div className="text-slate-400">{city.region}</div>
                      </TableCell>
                      <TableCell className="font-mono text-xs tabular-nums text-slate-700">
                        {Number(city.population || 0).toLocaleString()}
                        <span className="block text-[11px] text-slate-400">
                          Est. {city.yearFounded}
                        </span>
                      </TableCell>
                      <TableCell className="font-mono text-xs tabular-nums">
                        <Button
                          variant="link"
                          type="button"
                          onClick={() => openEditCity(city, 'routes')}
                        >
                          {rc.active} active / {rc.total} total
                        </Button>
                      </TableCell>
                      <TableCell>
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusBadgeClass(
                            city.status
                          )}`}
                        >
                          {city.status}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs text-slate-500">
                        <div className="font-mono tabular-nums">
                          {city.updatedAt.slice(0, 10)}
                        </div>
                        {city.updatedByName && (
                          <div className="text-[11px] text-slate-400 truncate max-w-[120px]">
                            {city.updatedByName}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          <Button
                            size="icon"
                            variant="secondary"
                            type="button"
                            onClick={() => openPreview(city)}
                            title={copy.preview}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="secondary"
                            type="button"
                            onClick={() => openEditCity(city, 'basic')}
                            title={copy.edit}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </Button>
                          {city.status !== 'Published' ? (
                            <Button
                              size="sm"
                              type="button"
                              onClick={() => void handleQuickStatus(city, 'Published')}
                            >
                              {copy.publish}
                            </Button>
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
                              <Button
                                variant="danger"
                                size="sm"
                                type="button"
                                onClick={() => void handleDeleteCity(city)}
                              >
                                {copy.confirmDeleteCity}
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                {copy.cancel}
                              </Button>
                            </div>
                          ) : (
                            <Button
                              size="icon"
                              variant="dangerOutline"
                              type="button"
                              onClick={() => setConfirmDeleteId(city.id)}
                              title={copy.delete}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        </div>
      )}

      {/* SCREEN 2: CITY FORM (5 TABS) */}
      {!loading && screen === 'form' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button
              variant="link"
              type="button"
              onClick={() => setScreen('list')}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{copy.backToList}</span>
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openPreview(previewDraft)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#1D6BFF] text-[#1D6BFF] hover:bg-sky-50 text-xs font-bold cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{copy.preview}</span>
              </button>
              <Button
                type="button"
                onClick={() => void handleSaveCity()}
                disabled={saving}
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving…' : copy.save}</span>
              </Button>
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
                    <Button
                      variant="link"
                      type="button"
                      onClick={() => setFormTab('mayor')}
                      className="underline"
                    >
                      Open Mayor tab
                    </Button>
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
                    <Button
                      variant="link"
                      type="button"
                      onClick={() => setFormTab('links')}
                      className="text-red-800 hover:text-red-900 underline"
                    >
                      Open Links tab
                    </Button>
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
              <TabButton
                active={formTab === t.id}
                look="outline"
                key={t.id}
                type="button"
                onClick={() => setFormTab(t.id)}
              >
                {t.label}
              </TabButton>
            ))}
          </div>

          <Card
            as="form"
            onSubmit={handleSaveCity}
            className="p-5 sm:p-6 space-y-5"
          >
            {/* TAB 1: Basic Info */}
            {formTab === 'basic' && (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <Label className="space-y-1">
                  <span>Name (English) *</span>
                  <Input
                    required
                    value={draft.nameEn}
                    onChange={(e) => setDraft({ ...draft, nameEn: e.target.value })}
                    className="w-full"
                  />
                </Label>
                <Label className="space-y-1">
                  <span>Name (Afaan Oromo)</span>
                  <Input
                    value={draft.nameOm}
                    onChange={(e) => setDraft({ ...draft, nameOm: e.target.value })}
                    className="w-full"
                  />
                </Label>
                <Label className="space-y-1">
                  <span>Name (Amharic)</span>
                  <Input
                    value={draft.nameAm}
                    onChange={(e) => setDraft({ ...draft, nameAm: e.target.value })}
                    className="w-full"
                  />
                </Label>

                <Label className="space-y-1">
                  <span>URL Slug (optional)</span>
                  <Input
                    value={draft.slug}
                    placeholder="auto-generated"
                    onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                    className="w-full font-mono"
                  />
                </Label>
                <Label className="space-y-1">
                  <span>Region *</span>
                  <Input
                    required
                    value={draft.region}
                    onChange={(e) => setDraft({ ...draft, region: e.target.value })}
                    className="w-full"
                  />
                </Label>
                <Label className="space-y-1">
                  <span>Zone *</span>
                  <Input
                    required
                    value={draft.zone}
                    onChange={(e) => setDraft({ ...draft, zone: e.target.value })}
                    className="w-full"
                  />
                </Label>

                <Label className="space-y-1">
                  <span>Status</span>
                  <Select
                    value={draft.status}
                    onChange={(e) => setDraft({ ...draft, status: e.target.value as CityStatus })}
                    className="w-full"
                  >
                    <option value="Draft">Draft (not visible publicly)</option>
                    <option value="Published">Published (visible in Oromia Cities)</option>
                    <option value="Hidden">Hidden (removed from public view)</option>
                  </Select>
                </Label>
                <Label className="space-y-1">
                  <span>Year Founded *</span>
                  <Input
                    required
                    type="number"
                    min={500}
                    max={new Date().getFullYear()}
                    value={draft.yearFounded}
                    onChange={(e) => setDraft({ ...draft, yearFounded: Number(e.target.value) })}
                    className="w-full font-mono"
                  />
                </Label>
                <Label className="space-y-1">
                  <span>Population *</span>
                  <Input
                    required
                    type="number"
                    min={0}
                    value={draft.population}
                    onChange={(e) => setDraft({ ...draft, population: Number(e.target.value) })}
                    className="w-full font-mono"
                  />
                </Label>

                <Label className="space-y-1">
                  <span>Population Year *</span>
                  <Input
                    required
                    type="number"
                    min={1900}
                    max={new Date().getFullYear() + 1}
                    value={draft.populationYear}
                    onChange={(e) => setDraft({ ...draft, populationYear: Number(e.target.value) })}
                    className="w-full font-mono"
                  />
                </Label>
                <Label className="space-y-1">
                  <span>Elevation (m) *</span>
                  <Input
                    required
                    type="number"
                    value={draft.elevationM}
                    onChange={(e) => setDraft({ ...draft, elevationM: Number(e.target.value) })}
                    className="w-full font-mono"
                  />
                </Label>
                <Label className="space-y-1">
                  <span>Area (km²)</span>
                  <Input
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
                    className="w-full font-mono"
                  />
                </Label>

                <Label className="space-y-1">
                  <span>City Center Latitude *</span>
                  <Input
                    required
                    type="number"
                    step="0.0001"
                    value={draft.latitude}
                    onChange={(e) => setDraft({ ...draft, latitude: Number(e.target.value) })}
                    className="w-full font-mono"
                  />
                </Label>
                <Label className="space-y-1">
                  <span>City Center Longitude *</span>
                  <Input
                    required
                    type="number"
                    step="0.0001"
                    value={draft.longitude}
                    onChange={(e) => setDraft({ ...draft, longitude: Number(e.target.value) })}
                    className="w-full font-mono"
                  />
                </Label>
                <Label className="space-y-1">
                  <span>Last Checked Date</span>
                  <Input
                    type="date"
                    value={draft.lastCheckedDate}
                    onChange={(e) => setDraft({ ...draft, lastCheckedDate: e.target.value })}
                    className="w-full font-mono"
                  />
                </Label>

                <Label className="space-y-1 sm:col-span-2 lg:col-span-3">
                  <span>
                    Official website address{' '}
                    {draft.status === 'Published' ? '(required to publish, https://) *' : '(https://)'}
                  </span>
                  <Input
                    type="url"
                    required={draft.status === 'Published'}
                    value={draft.officialWebsiteUrl || ''}
                    onChange={(e) =>
                      setDraft({ ...draft, officialWebsiteUrl: e.target.value })
                    }
                    placeholder="https://example-city.gov.et"
                    className="w-full font-mono"
                  />
                </Label>

                <Label className="space-y-1 sm:col-span-2 lg:col-span-3">
                  <span>Information Source</span>
                  <Input
                    value={draft.source}
                    onChange={(e) => setDraft({ ...draft, source: e.target.value })}
                    className="w-full"
                  />
                </Label>
              </div>
            )}

            {/* TAB 2: History, Economy & Notable Places */}
            {formTab === 'history' && (
              <div className="space-y-4">
                <div className="grid lg:grid-cols-3 gap-4">
                  <Label className="space-y-1">
                    <span>Short Description (EN)</span>
                    <Textarea
                      rows={3}
                      value={draft.shortDescriptionEn}
                      onChange={(e) => setDraft({ ...draft, shortDescriptionEn: e.target.value })}
                      className="w-full"
                    />
                  </Label>
                  <Label className="space-y-1">
                    <span>Short Description (OM)</span>
                    <Textarea
                      rows={3}
                      value={draft.shortDescriptionOm}
                      onChange={(e) => setDraft({ ...draft, shortDescriptionOm: e.target.value })}
                      className="w-full"
                    />
                  </Label>
                  <Label className="space-y-1">
                    <span>Short Description (AM)</span>
                    <Textarea
                      rows={3}
                      value={draft.shortDescriptionAm}
                      onChange={(e) => setDraft({ ...draft, shortDescriptionAm: e.target.value })}
                      className="w-full"
                    />
                  </Label>
                </div>

                <div className="grid lg:grid-cols-3 gap-4">
                  <Label className="space-y-1">
                    <span>Short History (EN)</span>
                    <Textarea
                      rows={4}
                      value={draft.historyEn}
                      onChange={(e) => setDraft({ ...draft, historyEn: e.target.value })}
                      className="w-full"
                    />
                  </Label>
                  <Label className="space-y-1">
                    <span>Short History (OM)</span>
                    <Textarea
                      rows={4}
                      value={draft.historyOm}
                      onChange={(e) => setDraft({ ...draft, historyOm: e.target.value })}
                      className="w-full"
                    />
                  </Label>
                  <Label className="space-y-1">
                    <span>Short History (AM)</span>
                    <Textarea
                      rows={4}
                      value={draft.historyAm}
                      onChange={(e) => setDraft({ ...draft, historyAm: e.target.value })}
                      className="w-full"
                    />
                  </Label>
                </div>

                <div className="grid lg:grid-cols-3 gap-4">
                  <Label className="space-y-1">
                    <span>Main Economy (EN)</span>
                    <Textarea
                      rows={2}
                      value={draft.mainEconomyEn}
                      onChange={(e) => setDraft({ ...draft, mainEconomyEn: e.target.value })}
                      className="w-full"
                    />
                  </Label>
                  <Label className="space-y-1">
                    <span>Main Economy (OM)</span>
                    <Textarea
                      rows={2}
                      value={draft.mainEconomyOm}
                      onChange={(e) => setDraft({ ...draft, mainEconomyOm: e.target.value })}
                      className="w-full"
                    />
                  </Label>
                  <Label className="space-y-1">
                    <span>Main Economy (AM)</span>
                    <Textarea
                      rows={2}
                      value={draft.mainEconomyAm}
                      onChange={(e) => setDraft({ ...draft, mainEconomyAm: e.target.value })}
                      className="w-full"
                    />
                  </Label>
                </div>

                <Label className="block space-y-1">
                  <span>Notable Places (one place per line)</span>
                  <Textarea
                    rows={4}
                    value={notablePlacesText}
                    onChange={(e) => setNotablePlacesText(e.target.value)}
                    placeholder="Lake Hora&#10;City Square&#10;Main University"
                    className="w-full"
                  />
                </Label>
              </div>
            )}

            {/* TAB 3: Station Details */}
            {formTab === 'station' && (
              <div className="grid sm:grid-cols-2 gap-4">
                <Label className="space-y-1">
                  <span>Station Name *</span>
                  <Input
                    value={draft.station.name}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        station: { ...draft.station, name: e.target.value },
                      })
                    }
                    placeholder={`${draft.nameEn || 'City'} Bus Station`}
                    className="w-full"
                  />
                </Label>
                <Label className="space-y-1">
                  <span>Opening Hours</span>
                  <Input
                    value={draft.station.openingHours}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        station: { ...draft.station, openingHours: e.target.value },
                      })
                    }
                    className="w-full"
                  />
                </Label>
                <Label className="space-y-1 sm:col-span-2">
                  <span>Address</span>
                  <Input
                    value={draft.station.address}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        station: { ...draft.station, address: e.target.value },
                      })
                    }
                    className="w-full"
                  />
                </Label>
                <Label className="space-y-1">
                  <span>Station Latitude *</span>
                  <Input
                    type="number"
                    step="0.0001"
                    value={draft.station.latitude}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        station: { ...draft.station, latitude: Number(e.target.value) },
                      })
                    }
                    className="w-full font-mono"
                  />
                </Label>
                <Label className="space-y-1">
                  <span>Station Longitude *</span>
                  <Input
                    type="number"
                    step="0.0001"
                    value={draft.station.longitude}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        station: { ...draft.station, longitude: Number(e.target.value) },
                      })
                    }
                    className="w-full font-mono"
                  />
                </Label>
                <Label className="space-y-1">
                  <span>Phone Number</span>
                  <Input
                    value={draft.station.phone}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        station: { ...draft.station, phone: e.target.value },
                      })
                    }
                    placeholder="+251 22 111 0911"
                    className="w-full font-mono"
                  />
                </Label>
                <div className="flex items-end">
                  <Button
                    variant="secondary"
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
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#1D6BFF]" />
                    <span>Copy city center coordinates</span>
                  </Button>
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
                        <Label className="space-y-1 lg:col-span-2">
                          <span>Origin Station / City</span>
                          <Input
                            value={routeOrigin}
                            onChange={(e) => setRouteOrigin(e.target.value)}
                            className="w-full"
                          />
                        </Label>
                        <Label className="space-y-1">
                          <span>Distance (km)</span>
                          <Input
                            type="number"
                            step="0.1"
                            min="1"
                            value={routeDistance}
                            onChange={(e) => setRouteDistance(e.target.value)}
                            className="w-full font-mono"
                          />
                        </Label>
                        <Label className="space-y-1">
                          <span>Fare (ETB)</span>
                          <Input
                            type="number"
                            min="1"
                            value={routeFare}
                            onChange={(e) => setRouteFare(e.target.value)}
                            className="w-full font-mono"
                          />
                        </Label>
                        <Label className="space-y-1">
                          <span>Time (min)</span>
                          <Input
                            type="number"
                            min="1"
                            value={routeTime}
                            onChange={(e) => setRouteTime(e.target.value)}
                            className="w-full font-mono"
                          />
                        </Label>
                        <Label className="space-y-1">
                          <span>Vehicle Type</span>
                          <Select
                            value={routeVehicle}
                            onChange={(e) =>
                              setRouteVehicle(e.target.value as CityRouteVehicleType)
                            }
                            className="w-full"
                          >
                            {VEHICLE_TYPES.map((vt) => (
                              <option key={vt} value={vt}>
                                {vt}
                              </option>
                            ))}
                          </Select>
                        </Label>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <Select
                          value={routeStatus}
                          onChange={(e) =>
                            setRouteStatus(e.target.value === 'Paused' ? 'Paused' : 'Active')
                          }
                        >
                          <option value="Active">Active</option>
                          <option value="Paused">Paused</option>
                        </Select>
                        <div className="flex items-center gap-2">
                          {editingRouteId && (
                            <Button
                              variant="secondary"
                              size="sm"
                              type="button"
                              onClick={resetRouteForm}
                            >
                              {copy.cancel}
                            </Button>
                          )}
                          <Button
                            size="sm"
                            type="button"
                            onClick={() => void handleSaveRoute()}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{editingRouteId ? 'Update Route' : copy.addRoute}</span>
                          </Button>
                        </div>
                      </div>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <Table className="min-w-[600px]">
                        <TableHead>
                          <TableRow>
                            <TableHeader>Origin → Destination</TableHeader>
                            <TableHeader>Vehicle</TableHeader>
                            <TableHeader>Distance</TableHeader>
                            <TableHeader>Official Fare</TableHeader>
                            <TableHeader>Time</TableHeader>
                            <TableHeader>Status</TableHeader>
                            <TableHeader className="text-right">Actions</TableHeader>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {draftRoutes.length === 0 && (
                            <TableRow>
                              <TableCell colSpan={7} className="py-6 text-center text-slate-500">
                                {copy.noRoutes}
                              </TableCell>
                            </TableRow>
                          )}
                          {draftRoutes.map((rt) => (
                            <TableRow key={rt.id}>
                              <TableCell className="font-semibold text-[#0F2342]">
                                {rt.originCity} → {rt.destinationCityName}
                              </TableCell>
                              <TableCell className="text-slate-600">{rt.vehicleType}</TableCell>
                              <TableCell className="font-mono tabular-nums">
                                {rt.distanceKm} km
                              </TableCell>
                              <TableCell className="font-mono font-bold text-[#1D6BFF] tabular-nums">
                                {rt.officialFareEtb} ETB
                              </TableCell>
                              <TableCell className="font-mono tabular-nums">
                                {rt.travelTimeMin} min
                              </TableCell>
                              <TableCell>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                    rt.status === 'Active'
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : 'bg-slate-100 text-slate-600 border-slate-300'
                                  }`}
                                >
                                  {rt.status}
                                </span>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center justify-end gap-1.5">
                                  <Button
                                    size="icon"
                                    variant="secondary"
                                    type="button"
                                    onClick={() => startEditRoute(rt)}
                                    title="Edit route"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </Button>
                                  <Button
                                    size="icon"
                                    variant="secondary"
                                    type="button"
                                    onClick={() => void handleToggleRouteStatus(rt)}
                                    title={rt.status === 'Active' ? 'Pause' : 'Resume'}
                                  >
                                    {rt.status === 'Active' ? (
                                      <PauseCircle className="w-3.5 h-3.5" />
                                    ) : (
                                      <PlayCircle className="w-3.5 h-3.5 text-emerald-600" />
                                    )}
                                  </Button>
                                  <Button
                                    size="icon"
                                    variant="dangerOutline"
                                    type="button"
                                    onClick={() => void handleDeleteRoute(rt.id)}
                                    title="Remove route"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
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
                    <Label className="space-y-1 sm:col-span-2">
                      <span>Photo URL (https://, http://, /assets/..., or upload a file below)</span>
                      <Input
                        value={newPhotoUrl}
                        onChange={(e) => setNewPhotoUrl(e.target.value)}
                        placeholder="/assets/cities/bishoftu_crater_lake.jpg"
                        className="w-full font-mono"
                      />
                    </Label>
                    <Label className="space-y-1">
                      <span>Caption (English)</span>
                      <Input
                        value={newPhotoCaptionEn}
                        onChange={(e) => setNewPhotoCaptionEn(e.target.value)}
                        className="w-full"
                      />
                    </Label>
                    <Label className="space-y-1">
                      <span>Caption (Afaan Oromo)</span>
                      <Input
                        value={newPhotoCaptionOm}
                        onChange={(e) => setNewPhotoCaptionOm(e.target.value)}
                        className="w-full"
                      />
                    </Label>
                    <Label className="space-y-1 sm:col-span-2">
                      <span>Caption (Amharic)</span>
                      <Input
                        value={newPhotoCaptionAm}
                        onChange={(e) => setNewPhotoCaptionAm(e.target.value)}
                        className="w-full"
                      />
                    </Label>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={cityPhotoInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => void handleUploadCityPhoto(e)}
                      className="hidden"
                    />
                    <Button
                      variant="dark"
                      type="button"
                      disabled={uploadingPhoto}
                      onClick={() => cityPhotoInputRef.current?.click()}
                    >
                      <ImageUp className="w-3.5 h-3.5 text-[#22D3EE]" />
                      <span>{uploadingPhoto ? 'Uploading…' : 'Upload Photo File'}</span>
                    </Button>
                    <Button
                      variant="secondary"
                      type="button"
                      disabled={uploadingPhoto}
                      onClick={() => void handleAddPhoto()}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{copy.addPhoto}</span>
                    </Button>
                    <span className="text-[11px] text-slate-500">
                      JPG, PNG, or WebP · Max 5 MB
                    </span>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {(draft.photos || []).map((photo) => (
                    <Card
                      key={photo.id}
                      className="overflow-hidden"
                    >
                      <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                        <img
                          src={photo.url.startsWith('/api/') ? apiUrl(photo.url) : photo.url}
                          alt={photo.captionEn || 'City photo'}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-3 space-y-2">
                        <p className="text-xs font-semibold text-[#0F2342] truncate">
                          {photo.captionEn || photo.url}
                        </p>
                        <Button
                          variant="link"
                          type="button"
                          disabled={photoBusyId === photo.id}
                          onClick={() => void handleRemovePhoto(photo.id)}
                          className="text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{photoBusyId === photo.id ? 'Removing…' : 'Remove'}</span>
                        </Button>
                      </div>
                    </Card>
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
                      <Label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F2342] cursor-pointer">
                        <Checkbox
                          checked={mayor.visible !== false}
                          onChange={(e) => updateMayor({ visible: e.target.checked })}
                        />
                        <span>Show Mayor card</span>
                      </Label>
                      {isEditingExisting && draft.id && (
                        <Button
                          variant="dark"
                          type="button"
                          onClick={openChangeMayorModal}
                        >
                          <RefreshCw className="w-3.5 h-3.5 text-[#22D3EE]" aria-hidden="true" />
                          <span>Change Mayor</span>
                        </Button>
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
                    <Label className="space-y-1">
                      <span>Full Name (English)</span>
                      <Input
                        value={mayor.fullNameEn}
                        onChange={(e) => updateMayor({ fullNameEn: e.target.value })}
                        placeholder="e.g. Full name in English"
                        className="w-full"
                      />
                    </Label>
                    <Label className="space-y-1">
                      <span>Full Name (Afaan Oromo)</span>
                      <Input
                        value={mayor.fullNameOm}
                        onChange={(e) => updateMayor({ fullNameOm: e.target.value })}
                        className="w-full"
                      />
                    </Label>
                    <Label className="space-y-1">
                      <span>Full Name (Amharic)</span>
                      <Input
                        value={mayor.fullNameAm}
                        onChange={(e) => updateMayor({ fullNameAm: e.target.value })}
                        className="w-full"
                      />
                    </Label>

                    <Label className="space-y-1">
                      <span>Official Title</span>
                      <Input
                        value={mayor.title}
                        onChange={(e) => updateMayor({ title: e.target.value })}
                        placeholder="Mayor"
                        className="w-full"
                      />
                    </Label>
                    <Label className="space-y-1">
                      <span>Place of Birth</span>
                      <Input
                        value={mayor.placeOfBirth || ''}
                        onChange={(e) => updateMayor({ placeOfBirth: e.target.value })}
                        placeholder="Leave empty if unknown"
                        className="w-full"
                      />
                    </Label>
                    <Label className="space-y-1">
                      <span>Age (18–120)</span>
                      <Input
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
                        className="w-full font-mono"
                      />
                    </Label>

                    <Label className="space-y-1">
                      <span>Term Start Year</span>
                      <Input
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
                        className="w-full font-mono"
                      />
                    </Label>
                    <Label className="space-y-1">
                      <span>Last Checked Date</span>
                      <Input
                        type="date"
                        value={mayor.lastCheckedDate || ''}
                        onChange={(e) => updateMayor({ lastCheckedDate: e.target.value })}
                        className="w-full font-mono"
                      />
                    </Label>
                    <Label className="space-y-1">
                      <span>Information Source</span>
                      <Input
                        value={mayor.source || ''}
                        onChange={(e) => updateMayor({ source: e.target.value })}
                        placeholder="Official city registry or statement"
                        className="w-full"
                      />
                    </Label>

                    <Label className="space-y-1 sm:col-span-2 lg:col-span-3">
                      <span>Short Note (optional)</span>
                      <Textarea
                        rows={2}
                        value={mayor.note || ''}
                        onChange={(e) => updateMayor({ note: e.target.value })}
                        placeholder="Brief public note about term or office..."
                        className="w-full"
                      />
                    </Label>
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
                      <Button
                        size="sm"
                        type="button"
                        onClick={addEducationRow}
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Add Education</span>
                      </Button>
                    </div>
                    {educationList.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No education entries added yet. Section stays hidden on the public page when empty.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {educationList.map((edu, idx) => (
                          <Card
                            key={edu.id || idx}
                            className="grid sm:grid-cols-12 gap-2.5 items-end p-3"
                          >
                            <Label className="space-y-1 sm:col-span-3">
                              <span>Degree Level</span>
                              <Select
                                value={edu.degreeLevel}
                                onChange={(e) =>
                                  updateEducationRow(idx, {
                                    degreeLevel: e.target.value as MayorDegreeLevel,
                                  })
                                }
                                className="w-full"
                              >
                                {DEGREE_LEVELS.map((lvl) => (
                                  <option key={lvl} value={lvl}>
                                    {lvl}
                                  </option>
                                ))}
                              </Select>
                            </Label>
                            <Label className="space-y-1 sm:col-span-4">
                              <span>Field of Study</span>
                              <Input
                                value={edu.fieldOfStudy}
                                onChange={(e) =>
                                  updateEducationRow(idx, { fieldOfStudy: e.target.value })
                                }
                                placeholder="e.g. Public Administration"
                                className="w-full"
                              />
                            </Label>
                            <Label className="space-y-1 sm:col-span-4">
                              <span>Institution</span>
                              <Input
                                value={edu.institution}
                                onChange={(e) =>
                                  updateEducationRow(idx, { institution: e.target.value })
                                }
                                placeholder="e.g. University name"
                                className="w-full"
                              />
                            </Label>
                            <div className="sm:col-span-1 flex justify-end">
                              <Button
                                size="icon"
                                variant="dangerOutline"
                                type="button"
                                onClick={() => removeEducationRow(idx)}
                                title="Remove education entry"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </Button>
                            </div>
                          </Card>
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
                      <Card className="divide-y divide-slate-200">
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
                      </Card>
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

                  <Label className="block space-y-1">
                    <span>
                      Official website address{' '}
                      {draft.status === 'Published'
                        ? '(required when published, must start with https://) *'
                        : '(must start with https://)'}
                    </span>
                    <Input
                      type="url"
                      required={draft.status === 'Published'}
                      value={draft.officialWebsiteUrl || ''}
                      onChange={(e) =>
                        setDraft({ ...draft, officialWebsiteUrl: e.target.value })
                      }
                      placeholder="https://example-city.gov.et"
                      className="w-full font-mono"
                    />
                  </Label>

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
                    <Label className="space-y-1">
                      <span>Primary Source of City Information</span>
                      <Input
                        value={draft.source}
                        onChange={(e) => setDraft({ ...draft, source: e.target.value })}
                        className="w-full"
                      />
                    </Label>
                    <Label className="space-y-1">
                      <span>Last Updated / Checked Date</span>
                      <Input
                        type="date"
                        value={draft.lastCheckedDate}
                        onChange={(e) => setDraft({ ...draft, lastCheckedDate: e.target.value })}
                        className="w-full font-mono"
                      />
                    </Label>
                  </div>
                </div>
              );
            })()}
          </Card>
        </div>
      )}

      {/* SCREEN 3: PREVIEW */}
      {!loading && screen === 'preview' && previewCity && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              variant="link"
              type="button"
              onClick={() => setScreen(isEditingExisting || draft.nameEn ? 'form' : 'list')}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{copy.backToList}</span>
            </Button>
            <Button
              type="button"
              onClick={() => openEditCity(previewCity, 'basic')}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{copy.edit}</span>
            </Button>
          </div>
          <CityInfoView city={previewCity} language={language} isPreview />
        </div>
      )}

      {/* SCREEN 4: CHANGE HISTORY */}
      {!loading && screen === 'history' && (
        <Card className="overflow-x-auto">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-[#1D6BFF]" />
            <h3 className="text-sm font-bold text-[#0F2342]">{copy.historyTab}</h3>
          </div>
          <Table className="min-w-[680px]">
            <TableHead>
              <TableRow>
                <TableHeader>Date & Time</TableHeader>
                <TableHeader>Staff Member</TableHeader>
                <TableHeader>Action</TableHeader>
                <TableHeader>Target</TableHeader>
                <TableHeader>Details</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {auditLogs.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-slate-500">
                    {copy.noHistory}
                  </TableCell>
                </TableRow>
              )}
              {auditLogs.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell className="font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {new Date(entry.createdAt).toLocaleString()}
                  </TableCell>
                  <TableCell>
                    <span className="font-semibold text-[#0F2342] block">{entry.actorName}</span>
                    <span className="text-[11px] text-slate-400">{entry.actorRole}</span>
                  </TableCell>
                  <TableCell>
                    <span className="font-mono text-[11px] font-bold text-[#1D6BFF]">
                      {entry.action}
                    </span>
                  </TableCell>
                  <TableCell className="font-semibold text-slate-700">{entry.targetId}</TableCell>
                  <TableCell className="text-slate-600">{entry.details}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {/* CHANGE MAYOR MODAL */}
      {showChangeMayorModal && (
        <Modal
          className="items-start overflow-y-auto sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-mayor-heading"
          onClick={() => !changingMayor && setShowChangeMayorModal(false)}
        >
          <Card
            as="form"
            onSubmit={handleConfirmChangeMayor}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl shadow-2xl overflow-hidden my-6"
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
                <Label className="space-y-1">
                  <span>New Mayor Name (EN) *</span>
                  <Input
                    required
                    value={newMayorDraft.fullNameEn}
                    onChange={(e) =>
                      setNewMayorDraft({ ...newMayorDraft, fullNameEn: e.target.value })
                    }
                    className="w-full"
                  />
                </Label>
                <Label className="space-y-1">
                  <span>New Mayor Name (OM)</span>
                  <Input
                    value={newMayorDraft.fullNameOm}
                    onChange={(e) =>
                      setNewMayorDraft({ ...newMayorDraft, fullNameOm: e.target.value })
                    }
                    className="w-full"
                  />
                </Label>
                <Label className="space-y-1">
                  <span>New Mayor Name (AM)</span>
                  <Input
                    value={newMayorDraft.fullNameAm}
                    onChange={(e) =>
                      setNewMayorDraft({ ...newMayorDraft, fullNameAm: e.target.value })
                    }
                    className="w-full"
                  />
                </Label>

                <Label className="space-y-1">
                  <span>Official Title</span>
                  <Input
                    value={newMayorDraft.title}
                    onChange={(e) =>
                      setNewMayorDraft({ ...newMayorDraft, title: e.target.value })
                    }
                    placeholder="Mayor"
                    className="w-full"
                  />
                </Label>
                <Label className="space-y-1">
                  <span>Place of Birth</span>
                  <Input
                    value={newMayorDraft.placeOfBirth || ''}
                    onChange={(e) =>
                      setNewMayorDraft({ ...newMayorDraft, placeOfBirth: e.target.value })
                    }
                    placeholder="Leave empty if unknown"
                    className="w-full"
                  />
                </Label>
                <Label className="space-y-1">
                  <span>Age (18–120)</span>
                  <Input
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
                    className="w-full font-mono"
                  />
                </Label>

                <Label className="space-y-1">
                  <span>Term Start Year</span>
                  <Input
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
                    className="w-full font-mono"
                  />
                </Label>
                <Label className="space-y-1">
                  <span>Last Checked Date</span>
                  <Input
                    type="date"
                    value={newMayorDraft.lastCheckedDate || ''}
                    onChange={(e) =>
                      setNewMayorDraft({ ...newMayorDraft, lastCheckedDate: e.target.value })
                    }
                    className="w-full font-mono"
                  />
                </Label>
                <Label className="space-y-1">
                  <span>Information Source</span>
                  <Input
                    value={newMayorDraft.source || ''}
                    onChange={(e) =>
                      setNewMayorDraft({ ...newMayorDraft, source: e.target.value })
                    }
                    placeholder="Official city registry or statement"
                    className="w-full"
                  />
                </Label>

                <Label className="space-y-1 sm:col-span-2 lg:col-span-3">
                  <span>Short Note (optional)</span>
                  <Textarea
                    rows={2}
                    value={newMayorDraft.note || ''}
                    onChange={(e) =>
                      setNewMayorDraft({ ...newMayorDraft, note: e.target.value })
                    }
                    className="w-full"
                  />
                </Label>
              </div>

              {/* New Mayor Education Entries */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F2342]">
                    <GraduationCap className="w-4 h-4 text-[#1D6BFF]" aria-hidden="true" />
                    <span>Education ({(newMayorDraft.education || []).length})</span>
                  </span>
                  <Button
                    size="sm"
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
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Add Education</span>
                  </Button>
                </div>
                {(newMayorDraft.education || []).map((edu, idx) => (
                  <Card
                    key={edu.id || idx}
                    className="grid sm:grid-cols-12 gap-2.5 items-end p-3"
                  >
                    <Label className="space-y-1 sm:col-span-3">
                      <span>Degree Level</span>
                      <Select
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
                        className="w-full"
                      >
                        {DEGREE_LEVELS.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ))}
                      </Select>
                    </Label>
                    <Label className="space-y-1 sm:col-span-4">
                      <span>Field of Study</span>
                      <Input
                        value={edu.fieldOfStudy}
                        onChange={(e) =>
                          setNewMayorDraft({
                            ...newMayorDraft,
                            education: (newMayorDraft.education || []).map((row, i) =>
                              i === idx ? { ...row, fieldOfStudy: e.target.value } : row
                            ),
                          })
                        }
                        className="w-full"
                      />
                    </Label>
                    <Label className="space-y-1 sm:col-span-4">
                      <span>Institution</span>
                      <Input
                        value={edu.institution}
                        onChange={(e) =>
                          setNewMayorDraft({
                            ...newMayorDraft,
                            education: (newMayorDraft.education || []).map((row, i) =>
                              i === idx ? { ...row, institution: e.target.value } : row
                            ),
                          })
                        }
                        className="w-full"
                      />
                    </Label>
                    <div className="sm:col-span-1 flex justify-end">
                      <Button
                        size="icon"
                        variant="dangerOutline"
                        type="button"
                        onClick={() =>
                          setNewMayorDraft({
                            ...newMayorDraft,
                            education: (newMayorDraft.education || []).filter((_, i) => i !== idx),
                          })
                        }
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </Card>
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

              <Label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F2342] cursor-pointer">
                <Checkbox
                  checked={newMayorDraft.visible !== false}
                  onChange={(e) =>
                    setNewMayorDraft({ ...newMayorDraft, visible: e.target.checked })
                  }
                />
                <span>Show new Mayor card on public city page immediately</span>
              </Label>
            </div>

            <div className="bg-slate-50 border-t border-slate-200 px-5 py-4 flex items-center justify-end gap-2.5">
              <Button
                variant="secondary"
                type="button"
                disabled={changingMayor}
                onClick={() => setShowChangeMayorModal(false)}
              >
                {copy.cancel}
              </Button>
              <Button
                type="submit"
                disabled={changingMayor}
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{changingMayor ? 'Updating…' : 'Save New Mayor'}</span>
              </Button>
            </div>
          </Card>
        </Modal>
      )}
    </div>
  );
};
