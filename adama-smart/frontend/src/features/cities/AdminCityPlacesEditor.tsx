import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Compass,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Hotel,
  ImagePlus,
  Landmark,
  MapPin,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import React, { useRef, useState } from 'react';
import { apiRequest, apiUrl } from '../../lib/api';
import type { CityPlaceCategory, CityPlaceItem, CityRecord, LanguageCode } from '../../types';
interface AdminCityPlacesEditorProps {
  token: string;
  language: LanguageCode;
  city: CityRecord;
  saving: boolean;
  onChange: (next: {
    bestHotels: CityPlaceItem[];
    placesToVisit: CityPlaceItem[];
    historicPlaces: CityPlaceItem[];
  }) => void;
  onSaveCity: () => void;
}

const LABELS_BASE: Record<
  'en' | 'om' | 'am',
  {
    hotels: string;
    places: string;
    historic: string;
    addItem: string;
    editItem: string;
    updateItem: string;
    cancelEdit: string;
    saveReminder: string;
    saveNow: string;
    emptySection: string;
    uploadPhoto: string;
    uploading: string;
    removePhoto: string;
    moveUp: string;
    moveDown: string;
    hide: string;
    show: string;
    hiddenBadge: string;
    deleteBtn: string;
    confirmDelete: string;
    editBtn: string;
  }
> = {
  en: {
    hotels: 'Best Hotels',
    places: 'Places to Visit',
    historic: 'Historic Places',
    addItem: 'Add item',
    editItem: 'Edit item',
    updateItem: 'Update item',
    cancelEdit: 'Cancel',
    saveReminder:
      'Changes in this list are saved to the city when you click "Save City". Empty sections stay hidden on the public page.',
    saveNow: 'Save City',
    emptySection: 'No items in this section yet. This section is hidden on the public city page.',
    uploadPhoto: 'Upload photo',
    uploading: 'Uploading…',
    removePhoto: 'Remove photo',
    moveUp: 'Move up',
    moveDown: 'Move down',
    hide: 'Hide',
    show: 'Show',
    hiddenBadge: 'Hidden',
    deleteBtn: 'Delete',
    confirmDelete: 'Confirm?',
    editBtn: 'Edit',
  },
  om: {
    hotels: 'Hoteelota Filatamoo',
    places: 'Iddoowwan Daawwannaa',
    historic: 'Iddoowwan Seenaa',
    addItem: 'Iddoo dabali',
    editItem: 'Iddoo gulaali',
    updateItem: 'Iddoo haaromsi',
    cancelEdit: 'Haqi',
    saveReminder:
      'Jijjiiramni tarree kana keessaa yeroo "Olkaaʼi" cuqaastu magaalaatti kuufama. Kutaan duwwaa taʼe fuula ummataa irratti ni dhokata.',
    saveNow: 'Olkaaʼi',
    emptySection: 'Kutaan kun ammaaf qabiyyee hin qabu. Fuula ummataa irratti ni dhokata.',
    uploadPhoto: 'Suuraa olkaaʼi',
    uploading: 'Olfeʼamaa jira…',
    removePhoto: 'Suuraa kaasi',
    moveUp: 'Ol siqi',
    moveDown: 'Gadi siqi',
    hide: 'Dhoksi',
    show: 'Agarsiisi',
    hiddenBadge: 'Dhokataa',
    deleteBtn: 'Haqi',
    confirmDelete: 'Mirkaneessi?',
    editBtn: 'Gulaali',
  },
  am: {
    hotels: 'ምርጥ ሆቴሎች',
    places: 'የሚጎበኙ ቦታዎች',
    historic: 'ታሪካዊ ቦታዎች',
    addItem: 'ቦታ ጨምር',
    editItem: 'ቦታ አርም',
    updateItem: 'ቦታ አሻሽል',
    cancelEdit: 'ሰርዝ',
    saveReminder:
      'በዚህ ዝርዝር ውስጥ ያሉ ለውጦች "አስቀምጥ" ሲጫኑ ከከተማው ጋር ይቀመጣሉ። ባዶ ክፍሎች በሕዝብ ገጽ ላይ አይታዩም።',
    saveNow: 'አስቀምጥ',
    emptySection: 'በዚህ ክፍል ምንም ቦታ የለም። በሕዝብ ገጽ ላይ ይደበቃል።',
    uploadPhoto: 'ፎቶ ስቀል',
    uploading: 'በመስቀል ላይ…',
    removePhoto: 'ፎቶ አስወግድ',
    moveUp: 'ወደ ላይ',
    moveDown: 'ወደ ታች',
    hide: 'ደብቅ',
    show: 'አሳይ',
    hiddenBadge: 'የተደበቀ',
    deleteBtn: 'ሰርዝ',
    confirmDelete: 'ያረጋግጡ?',
    editBtn: 'አርም',
  },
};

const LABELS: Record<LanguageCode, (typeof LABELS_BASE)['en']> = {
  ...LABELS_BASE,
  ti: LABELS_BASE.en,
  wal: LABELS_BASE.en,
};

function resolveMediaUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  return trimmed.startsWith('/api/') ? apiUrl(trimmed) : trimmed;
}

function getList(city: CityRecord, cat: CityPlaceCategory): CityPlaceItem[] {
  if (cat === 'hotels') return [...(city.bestHotels || [])];
  if (cat === 'places') return [...(city.placesToVisit || [])];
  return [...(city.historicPlaces || [])];
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

interface DraftFields {
  id: string | null;
  nameEn: string;
  nameOm: string;
  nameAm: string;
  descriptionEn: string;
  descriptionOm: string;
  descriptionAm: string;
  address: string;
  latitude: string;
  longitude: string;
  photoUrl: string;
  photoAlt: string;
  websiteUrl: string;
  source: string;
  lastUpdated: string;
  visible: boolean;
}

function makeEmptyDraft(city: CityRecord): DraftFields {
  return {
    id: null,
    nameEn: '',
    nameOm: '',
    nameAm: '',
    descriptionEn: '',
    descriptionOm: '',
    descriptionAm: '',
    address: '',
    latitude: Number.isFinite(city.latitude) ? String(city.latitude) : '',
    longitude: Number.isFinite(city.longitude) ? String(city.longitude) : '',
    photoUrl: '',
    photoAlt: '',
    websiteUrl: '',
    source: '',
    lastUpdated: todayStr(),
    visible: true,
  };
}

export const AdminCityPlacesEditor: React.FC<AdminCityPlacesEditorProps> = ({
  token,
  language,
  city,
  saving,
  onChange,
  onSaveCity,
}) => {
  const copy = LABELS[language] || LABELS.en;
  const [activeCategory, setActiveCategory] = useState<CityPlaceCategory>('hotels');
  const [form, setForm] = useState<DraftFields>(() => makeEmptyDraft(city));
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const hotels = city.bestHotels || [];
  const places = city.placesToVisit || [];
  const historic = city.historicPlaces || [];
  const activeItems = getList(city, activeCategory);

  function commitList(cat: CityPlaceCategory, nextList: CityPlaceItem[]) {
    onChange({
      bestHotels: cat === 'hotels' ? nextList : [...hotels],
      placesToVisit: cat === 'places' ? nextList : [...places],
      historicPlaces: cat === 'historic' ? nextList : [...historic],
    });
  }

  function switchCategory(cat: CityPlaceCategory) {
    setActiveCategory(cat);
    setForm(makeEmptyDraft(city));
    setErrorMsg(null);
    setOkMsg(null);
    setConfirmDeleteId(null);
  }

  function resetForm() {
    setForm(makeEmptyDraft(city));
    setErrorMsg(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function startEdit(item: CityPlaceItem) {
    setForm({
      id: item.id,
      nameEn: item.nameEn,
      nameOm: item.nameOm || '',
      nameAm: item.nameAm || '',
      descriptionEn: item.descriptionEn || '',
      descriptionOm: item.descriptionOm || '',
      descriptionAm: item.descriptionAm || '',
      address: item.address || '',
      latitude: String(item.latitude),
      longitude: String(item.longitude),
      photoUrl: item.photoUrl || '',
      photoAlt: item.photoAlt || '',
      websiteUrl: item.websiteUrl || '',
      source: item.source || '',
      lastUpdated: item.lastUpdated || todayStr(),
      visible: item.visible !== false,
    });
    setErrorMsg(null);
    setOkMsg(null);
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
      setErrorMsg('Please choose a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setErrorMsg('Photo must be 3 MB or smaller.');
      return;
    }
    setUploadingPhoto(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read the selected file.'));
        reader.readAsDataURL(file);
      });
      const res = await apiRequest<{ url: string }>('/api/admin/cities/upload-place-photo', {
        method: 'POST',
        token,
        body: {
          dataUrl,
          altText: form.photoAlt.trim() || form.nameEn.trim(),
        },
      });
      setForm((prev) => ({ ...prev, photoUrl: res.url }));
      setOkMsg('Photo uploaded. Click "' + (form.id ? copy.updateItem : copy.addItem) + '" to apply.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function handleApplyItem() {
    setErrorMsg(null);
    setOkMsg(null);
    const nameEn = form.nameEn.trim();
    const address = form.address.trim();
    if (!nameEn) {
      setErrorMsg('English name is required.');
      return;
    }
    if (!address) {
      setErrorMsg('Address is required.');
      return;
    }
    const lat = Number(form.latitude);
    const lng = Number(form.longitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      setErrorMsg('Latitude must be a number between -90 and 90.');
      return;
    }
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      setErrorMsg('Longitude must be a number between -180 and 180.');
      return;
    }
    const websiteUrl = form.websiteUrl.trim();
    if (websiteUrl) {
      try {
        const parsed = new URL(websiteUrl);
        if (parsed.protocol !== 'https:') {
          setErrorMsg('Optional website link must start with https://.');
          return;
        }
      } catch {
        setErrorMsg('Optional website link must be a valid https:// URL.');
        return;
      }
    }
    const photoUrl = form.photoUrl.trim();
    if (
      photoUrl &&
      !photoUrl.startsWith('/assets/') &&
      !photoUrl.startsWith('/api/public/city-media/') &&
      !/^https?:\/\//i.test(photoUrl)
    ) {
      setErrorMsg('Photo URL must be an uploaded photo, /assets/ path, or http(s):// link.');
      return;
    }

    const item: CityPlaceItem = {
      id: form.id || `place-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      nameEn,
      nameOm: form.nameOm.trim() || undefined,
      nameAm: form.nameAm.trim() || undefined,
      descriptionEn: form.descriptionEn.trim(),
      descriptionOm: form.descriptionOm.trim() || undefined,
      descriptionAm: form.descriptionAm.trim() || undefined,
      address,
      latitude: Math.round(lat * 1_000_000) / 1_000_000,
      longitude: Math.round(lng * 1_000_000) / 1_000_000,
      photoUrl: photoUrl || undefined,
      photoAlt: form.photoAlt.trim() || undefined,
      websiteUrl: websiteUrl || undefined,
      source: form.source.trim(),
      lastUpdated: /^\d{4}-\d{2}-\d{2}$/.test(form.lastUpdated.trim())
        ? form.lastUpdated.trim()
        : todayStr(),
      visible: form.visible,
    };

    const nextList = form.id
      ? activeItems.map((existing) => (existing.id === form.id ? item : existing))
      : [...activeItems, item];
    commitList(activeCategory, nextList);
    setOkMsg(
      form.id
        ? `Updated "${item.nameEn}". Click "${copy.saveNow}" to persist.`
        : `Added "${item.nameEn}". Click "${copy.saveNow}" to persist.`
    );
    resetForm();
  }

  function handleMove(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= activeItems.length) return;
    const nextList = [...activeItems];
    const [moved] = nextList.splice(index, 1);
    nextList.splice(target, 0, moved);
    commitList(activeCategory, nextList);
  }

  function handleToggleVisible(id: string) {
    commitList(
      activeCategory,
      activeItems.map((it) => (it.id === id ? { ...it, visible: it.visible === false } : it))
    );
  }

  function handleDelete(id: string) {
    commitList(
      activeCategory,
      activeItems.filter((it) => it.id !== id)
    );
    if (form.id === id) resetForm();
    setConfirmDeleteId(null);
  }

  const tabs: { id: CityPlaceCategory; label: string; count: number; icon: React.ElementType }[] = [
    { id: 'hotels', label: copy.hotels, count: hotels.length, icon: Hotel },
    { id: 'places', label: copy.places, count: places.length, icon: Compass },
    { id: 'historic', label: copy.historic, count: historic.length, icon: Landmark },
  ];

  return (
    <div className="space-y-5">
      {/* Save Reminder */}
      <div className="rounded-xl bg-sky-50 border border-[#1D6BFF]/25 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#0F2342]">
        <p className="max-w-2xl leading-relaxed">{copy.saveReminder}</p>
        <button
          type="button"
          onClick={onSaveCity}
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1D6BFF] hover:bg-[#1558D6] disabled:opacity-60 text-white text-xs font-bold cursor-pointer shrink-0"
        >
          <Save className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{saving ? 'Saving…' : copy.saveNow}</span>
        </button>
      </div>

      {/* Category Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeCategory === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => switchCategory(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0F2342] text-white border-[#0F2342]'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-[#1D6BFF]'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-[#22D3EE]' : 'text-[#1D6BFF]'}`} aria-hidden="true" />
              <span>{tab.label}</span>
              <span className={`font-mono text-[11px] ${active ? 'text-[#22D3EE]' : 'text-slate-500'}`}>
                ({tab.count})
              </span>
            </button>
          );
        })}
      </div>

      {/* Feedback */}
      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900"
        >
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}
      {okMsg && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>{okMsg}</span>
        </div>
      )}

      {/* Add / Edit Item Form */}
      <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#0F2342] flex items-center gap-2">
            {form.id ? (
              <Edit3 className="w-4 h-4 text-[#1D6BFF]" aria-hidden="true" />
            ) : (
              <Plus className="w-4 h-4 text-[#1D6BFF]" aria-hidden="true" />
            )}
            <span>{form.id ? copy.editItem : copy.addItem}</span>
          </h3>
          {form.id && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{copy.cancelEdit}</span>
            </button>
          )}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <label className="space-y-1 text-[11px] font-semibold text-slate-600">
            <span>Name (English) *</span>
            <input
              value={form.nameEn}
              onChange={(e) => setForm({ ...form, nameEn: e.target.value })}
              placeholder="Official name"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-normal"
            />
          </label>
          <label className="space-y-1 text-[11px] font-semibold text-slate-600">
            <span>Name (Afaan Oromo)</span>
            <input
              value={form.nameOm}
              onChange={(e) => setForm({ ...form, nameOm: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-normal"
            />
          </label>
          <label className="space-y-1 text-[11px] font-semibold text-slate-600">
            <span>Name (Amharic)</span>
            <input
              value={form.nameAm}
              onChange={(e) => setForm({ ...form, nameAm: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-normal"
            />
          </label>

          <label className="space-y-1 text-[11px] font-semibold text-slate-600">
            <span>Short Description (English)</span>
            <textarea
              rows={2}
              value={form.descriptionEn}
              onChange={(e) => setForm({ ...form, descriptionEn: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-normal"
            />
          </label>
          <label className="space-y-1 text-[11px] font-semibold text-slate-600">
            <span>Short Description (Afaan Oromo)</span>
            <textarea
              rows={2}
              value={form.descriptionOm}
              onChange={(e) => setForm({ ...form, descriptionOm: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-normal"
            />
          </label>
          <label className="space-y-1 text-[11px] font-semibold text-slate-600">
            <span>Short Description (Amharic)</span>
            <textarea
              rows={2}
              value={form.descriptionAm}
              onChange={(e) => setForm({ ...form, descriptionAm: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-normal"
            />
          </label>

          <label className="space-y-1 text-[11px] font-semibold text-slate-600 sm:col-span-2 lg:col-span-1">
            <span>Address *</span>
            <input
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Street / kebele / landmark"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-normal"
            />
          </label>
          <label className="space-y-1 text-[11px] font-semibold text-slate-600">
            <span>Map Latitude *</span>
            <input
              type="number"
              step="any"
              value={form.latitude}
              onChange={(e) => setForm({ ...form, latitude: e.target.value })}
              placeholder="e.g. 8.5414"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-mono font-normal"
            />
          </label>
          <label className="space-y-1 text-[11px] font-semibold text-slate-600">
            <span>Map Longitude *</span>
            <input
              type="number"
              step="any"
              value={form.longitude}
              onChange={(e) => setForm({ ...form, longitude: e.target.value })}
              placeholder="e.g. 39.2689"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-mono font-normal"
            />
          </label>

          <label className="space-y-1 text-[11px] font-semibold text-slate-600">
            <span>Website Link (optional, https://)</span>
            <input
              type="url"
              value={form.websiteUrl}
              onChange={(e) => setForm({ ...form, websiteUrl: e.target.value })}
              placeholder="https://..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-mono font-normal"
            />
          </label>
          <label className="space-y-1 text-[11px] font-semibold text-slate-600">
            <span>Source (where verified from)</span>
            <input
              value={form.source}
              onChange={(e) => setForm({ ...form, source: e.target.value })}
              placeholder="e.g. City Tourism Office"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-normal"
            />
          </label>
          <label className="space-y-1 text-[11px] font-semibold text-slate-600">
            <span>Last Updated Date</span>
            <input
              type="date"
              value={form.lastUpdated}
              onChange={(e) => setForm({ ...form, lastUpdated: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-mono font-normal"
            />
          </label>
        </div>

        {/* Photo Upload & Preview */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F2342]">
              <ImagePlus className="w-4 h-4 text-[#1D6BFF]" aria-hidden="true" />
              <span>Photo (JPG, PNG, or WebP, max 3 MB)</span>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F2342] hover:bg-[#17335E] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#22D3EE]" aria-hidden="true" />
                <span>{uploadingPhoto ? copy.uploading : copy.uploadPhoto}</span>
              </button>
              {form.photoUrl && (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, photoUrl: '', photoAlt: '' })}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{copy.removePhoto}</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3 items-start">
            {form.photoUrl ? (
              <div className="aspect-[16/10] rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                <img
                  src={resolveMediaUrl(form.photoUrl)}
                  alt={form.photoAlt || form.nameEn || 'Preview'}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <div className="aspect-[16/10] rounded-lg border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-[11px] text-slate-400">
                No photo attached
              </div>
            )}
            <div className="sm:col-span-2 space-y-2">
              <label className="block space-y-1 text-[11px] font-semibold text-slate-600">
                <span>Photo URL (auto-filled when uploaded)</span>
                <input
                  value={form.photoUrl}
                  onChange={(e) => setForm({ ...form, photoUrl: e.target.value })}
                  placeholder="/api/public/city-media/... or https://..."
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-mono font-normal"
                />
              </label>
              <label className="block space-y-1 text-[11px] font-semibold text-slate-600">
                <span>Photo Alt Text</span>
                <input
                  value={form.photoAlt}
                  onChange={(e) => setForm({ ...form, photoAlt: e.target.value })}
                  placeholder="Short description of the photo"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-normal"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.visible}
              onChange={(e) => setForm({ ...form, visible: e.target.checked })}
              className="w-4 h-4 rounded border-slate-300 text-[#1D6BFF]"
            />
            <span>Visible on public city page</span>
          </label>

          <div className="flex items-center gap-2">
            {form.id && (
              <button
                type="button"
                onClick={resetForm}
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {copy.cancelEdit}
              </button>
            )}
            <button
              type="button"
              onClick={handleApplyItem}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F2342] hover:bg-[#17335E] text-white text-xs font-bold cursor-pointer"
            >
              {form.id ? (
                <Edit3 className="w-3.5 h-3.5 text-[#22D3EE]" aria-hidden="true" />
              ) : (
                <Plus className="w-3.5 h-3.5 text-[#22D3EE]" aria-hidden="true" />
              )}
              <span>{form.id ? copy.updateItem : copy.addItem}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Existing Items List */}
      {activeItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
          {copy.emptySection}
        </div>
      ) : (
        <div className="space-y-3">
          {activeItems.map((item, idx) => (
            <div
              key={item.id}
              className={`rounded-xl border p-4 flex flex-col sm:flex-row gap-4 items-start justify-between ${
                item.visible === false
                  ? 'bg-slate-50 border-slate-300 opacity-80'
                  : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex items-start gap-3.5 min-w-0 flex-1">
                {item.photoUrl && (
                  <div className="w-24 h-16 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                    <img
                      src={resolveMediaUrl(item.photoUrl)}
                      alt={item.photoAlt || item.nameEn}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] text-slate-400">#{idx + 1}</span>
                    <h4 className="font-bold text-sm text-[#0F2342]">{item.nameEn}</h4>
                    {item.visible === false && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                        {copy.hiddenBadge}
                      </span>
                    )}
                  </div>
                  {(item.nameOm || item.nameAm) && (
                    <p className="text-xs text-slate-500">
                      {[item.nameOm, item.nameAm].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  {item.descriptionEn && (
                    <p className="text-xs text-slate-600 line-clamp-2">{item.descriptionEn}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-[#1D6BFF]" aria-hidden="true" />
                      <span>{item.address}</span>
                    </span>
                    <span className="font-mono tabular-nums">
                      ({item.latitude.toFixed(5)}, {item.longitude.toFixed(5)})
                    </span>
                    {item.websiteUrl && (
                      <a
                        href={item.websiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#1D6BFF] hover:underline"
                      >
                        <span>Website</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    Updated: {item.lastUpdated}
                    {item.source ? ` · Source: ${item.source}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => handleMove(idx, -1)}
                  title={copy.moveUp}
                  aria-label={copy.moveUp}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-40 text-slate-700 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === activeItems.length - 1}
                  onClick={() => handleMove(idx, 1)}
                  title={copy.moveDown}
                  aria-label={copy.moveDown}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-40 text-slate-700 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleVisible(item.id)}
                  title={item.visible === false ? copy.show : copy.hide}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                >
                  {item.visible === false ? (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>{copy.show}</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>{copy.hide}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => startEdit(item)}
                  title={copy.editBtn}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 hover:bg-sky-50 text-[11px] font-semibold text-[#1D6BFF] cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{copy.editBtn}</span>
                </button>
                {confirmDeleteId === item.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="px-2 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      {copy.confirmDelete}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold cursor-pointer"
                    >
                      {copy.cancelEdit}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(item.id)}
                    title={copy.deleteBtn}
                    aria-label={copy.deleteBtn}
                    className="p-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
