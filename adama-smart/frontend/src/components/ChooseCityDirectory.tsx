import { apiUrl } from '../lib/api';
import { ArrowRight, Calendar, ExternalLink, MapPin, Mountain, Search, Users } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import type { CityRecord, LanguageCode } from '../types';
import { CityInfoView } from './CityInfoView';

interface PublicCitySummary extends CityRecord {
  activeRouteCount?: number;
}

interface ChooseCityDirectoryProps {
  language: LanguageCode;
  selectedSlug?: string | null;
  onSelectSlug?: (slug: string | null) => void;
  oromiaTourismUrl?: string;
  onGoToStation: (city: CityRecord) => void;
  onCheckDepartures: (city: CityRecord) => void;
}

const DIR_COPY_BASE: Record<
  'en' | 'om' | 'am',
  {
    kicker: string;
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    citiesCount: string;
    founded: string;
    population: string;
    elevation: string;
    exploreCity: string;
    loading: string;
    error: string;
    retry: string;
    empty: string;
    visitOromia: string;
  }
> = {
  en: {
    kicker: 'Oromia City Guide',
    title: 'Oromia Cities',
    subtitle:
      'Pick any published Oromia city to explore its history, population, elevation, notable places, photos, and bus station map.',
    searchPlaceholder: 'Search city by name or zone…',
    citiesCount: 'cities available',
    founded: 'Founded',
    population: 'Pop.',
    elevation: 'Elev.',
    exploreCity: 'Explore City',
    loading: 'Loading cities…',
    error: 'Could not load the city directory right now.',
    retry: 'Try again',
    empty: 'No published cities match your search.',
    visitOromia: 'Visit Oromia',
  },
  om: {
    kicker: 'Qajeelfama Magaalota Oromiyaa',
    title: 'Magaalota Oromiyaa',
    subtitle:
      'Seenaa, baayʼina uummataa, olkaʼiinsa lafaa, iddoowwan beekamoo, suuraalee fi kaartaa buufata konkolaataa ilaaluuf magaalaa filadhu.',
    searchPlaceholder: 'Maqaa magaalaa ykn godinaan barbaadi…',
    citiesCount: 'magaalonni argamaniiru',
    founded: 'Hund.',
    population: 'Uumm.',
    elevation: 'Olk.',
    exploreCity: 'Magaalaa Ilaali',
    loading: 'Magaalota feʼaa jira…',
    error: 'Tarreen magaalotaa amma feʼamuu hin dandeenye.',
    retry: 'Irra deebiʼii yaali',
    empty: 'Magaalaan barbaaddan hin argamne.',
    visitOromia: 'Oromiyaa Daawwadhu',
  },
  am: {
    kicker: 'የኦሮሚያ ከተሞች መመሪያ',
    title: 'የኦሮሚያ ከተሞች',
    subtitle:
      'ታሪክ፣ የሕዝብ ብዛት፣ ከፍታ፣ ታዋቂ ቦታዎች፣ ፎቶዎች እና የመናኸሪያ ካርታ ለማየት ማንኛውንም የኦሮሚያ ከተማ ይምረጡ።',
    searchPlaceholder: 'በከተማ ስም ወይም በዞን ይፈልጉ…',
    citiesCount: 'ከተሞች ይገኛሉ',
    founded: 'የተመሰረተ',
    population: 'ሕዝብ',
    elevation: 'ከፍታ',
    exploreCity: 'ከተማዋን ይመልከቱ',
    loading: 'ከተሞች በመጫን ላይ…',
    error: 'የከተሞችን ዝርዝር መጫን አልተቻለም።',
    retry: 'እንደገና ይሞክሩ',
    empty: 'ከፍለጋዎ ጋር የሚዛመድ ከተማ የለም።',
    visitOromia: 'ኦሮሚያን ይጎብኙ',
  },
};

const DIR_COPY: Record<LanguageCode, (typeof DIR_COPY_BASE)['en']> = {
  ...DIR_COPY_BASE,
  ti: DIR_COPY_BASE.en,
  wal: DIR_COPY_BASE.en,
};

function getSafeCover(city: CityRecord): string {
  const first = (city.photos || [])[0]?.url?.trim() || '';
  if (first.startsWith('/assets/')) return first;
  try {
    const u = new URL(first);
    if (u.protocol === 'https:' || u.protocol === 'http:') return first;
  } catch {
    // fall through to default local asset
  }
  return '/assets/cities/oromia_regional_boulevard.jpg';
}

export const ChooseCityDirectory: React.FC<ChooseCityDirectoryProps> = ({
  language,
  selectedSlug,
  onSelectSlug,
  oromiaTourismUrl,
  onGoToStation,
  onCheckDepartures,
}) => {
  const copy = DIR_COPY[language] || DIR_COPY.en;
  const safeVisitOromiaUrl = useMemo(() => {
    const raw = (oromiaTourismUrl || '').trim();
    if (!raw) return null;
    try {
      const parsed = new URL(raw);
      return parsed.protocol === 'https:' && parsed.hostname ? parsed.toString() : null;
    } catch {
      return null;
    }
  }, [oromiaTourismUrl]);
  const [cities, setCities] = useState<PublicCitySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [localSlug, setLocalSlug] = useState<string | null>(null);

  const activeSlug = onSelectSlug ? selectedSlug ?? null : localSlug;

  function setSlug(next: string | null) {
    if (onSelectSlug) {
      onSelectSlug(next);
    } else {
      setLocalSlug(next);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function loadCities() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/public/cities'));
      if (!res.ok) throw new Error('Request failed');
      const data = await res.json();
      setCities(Array.isArray(data.cities) ? data.cities : []);
    } catch {
      setError(copy.error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadCities();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cities;
    return cities.filter(
      (c) =>
        c.nameEn.toLowerCase().includes(q) ||
        c.nameOm.toLowerCase().includes(q) ||
        c.nameAm.toLowerCase().includes(q) ||
        c.zone.toLowerCase().includes(q) ||
        c.region.toLowerCase().includes(q)
    );
  }, [cities, query]);

  const [freshCity, setFreshCity] = useState<CityRecord | null>(null);

  const activeCity = useMemo(
    () =>
      activeSlug
        ? cities.find((c) => c.slug === activeSlug || c.id === activeSlug) || null
        : null,
    [cities, activeSlug]
  );

  useEffect(() => {
    if (!activeSlug) {
      setFreshCity(null);
      return;
    }
    let cancelled = false;
    fetch(apiUrl(`/api/public/cities/${encodeURIComponent(activeSlug)}`))
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.city) {
          setFreshCity(data.city as CityRecord);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [activeSlug]);

  const displayedCity =
    freshCity && activeSlug && (freshCity.slug === activeSlug || freshCity.id === activeSlug)
      ? freshCity
      : activeCity;

  if (displayedCity) {
    return (
      <div className="space-y-5">
        {/* Compact City Switcher Bar */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {cities.map((c) => {
            const isActive = c.id === displayedCity.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSlug(c.slug)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[#0F2342] text-white border-[#0F2342]'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-[#1D6BFF] hover:text-[#1D6BFF]'
                }`}
              >
                {c.nameEn}
              </button>
            );
          })}
          {safeVisitOromiaUrl && (
            <>
              <span className="h-6 w-px bg-slate-200 mx-1 shrink-0" aria-hidden="true" />
              <a
                href={safeVisitOromiaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap bg-[#0F2342] hover:bg-[#1D6BFF] text-[#22D3EE] hover:text-white transition-colors shrink-0"
              >
                <span>{copy.visitOromia}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </a>
            </>
          )}
        </div>

        <CityInfoView
          city={displayedCity}
          language={language}
          onBack={() => setSlug(null)}
          onGoToStation={onGoToStation}
          onCheckDepartures={onCheckDepartures}
        />
      </div>
    );
  }

  return (
    <section className="space-y-6 pb-8">
      {/* Header Banner */}
      <div className="rounded-3xl bg-[#0F2342] text-white p-6 sm:p-8 lg:p-10 border border-[#1D6BFF]/25">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#22D3EE]">
              <MapPin className="w-4 h-4" aria-hidden="true" />
              <span>{copy.kicker}</span>
            </span>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
              {copy.title}
            </h1>
            <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
              {copy.subtitle}
            </p>
            {safeVisitOromiaUrl && (
              <div className="pt-2">
                <a
                  href={safeVisitOromiaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#22D3EE] hover:bg-[#06B6D4] px-4 py-2.5 text-sm font-bold text-[#0F2342] shadow-lg shadow-[#22D3EE]/20 transition-colors"
                >
                  <span>{copy.visitOromia}</span>
                  <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                </a>
              </div>
            )}
          </div>

          <div className="w-full lg:w-80 space-y-2 shrink-0">
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={copy.searchPlaceholder}
                aria-label={copy.searchPlaceholder}
                className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#22D3EE]"
              />
            </div>
            {!loading && !error && (
              <p className="text-xs text-[#22D3EE] font-medium tabular-nums">
                {filtered.length} {copy.citiesCount}
              </p>
            )}
          </div>
        </div>
      </div>

      {loading && (
        <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
          {copy.loading}
        </div>
      )}

      {!loading && error && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-6 text-center space-y-3">
          <p className="text-sm font-medium text-amber-900">{error}</p>
          <button
            type="button"
            onClick={() => void loadCities()}
            className="px-4 py-2 rounded-xl bg-[#0F2342] text-white text-xs font-bold cursor-pointer"
          >
            {copy.retry}
          </button>
        </div>
      )}

      {!loading && !error && filtered.length === 0 && (
        <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
          {copy.empty}
        </div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((city) => (
            <button
              key={city.id}
              type="button"
              onClick={() => setSlug(city.slug)}
              className="group text-left rounded-2xl overflow-hidden bg-white border border-slate-200 hover:border-[#1D6BFF] hover:shadow-lg transition-all flex flex-col cursor-pointer"
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0F2342]">
                <img
                  src={getSafeCover(city)}
                  alt={city.nameEn}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0F2342]/80 via-transparent to-transparent" />
                <div className="absolute bottom-3 left-4 right-4 text-white">
                  <span className="text-[11px] font-semibold text-[#22D3EE] block">
                    {city.zone}
                  </span>
                  <h2 className="font-display text-xl font-bold leading-tight">
                    {city.nameEn}
                  </h2>
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs font-medium text-slate-600">
                    {city.nameOm && <span className="text-[#1D6BFF]">{city.nameOm}</span>}
                    {city.nameOm && city.nameAm && <span aria-hidden="true">·</span>}
                    {city.nameAm && <span>{city.nameAm}</span>}
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                    {language === 'om' && city.shortDescriptionOm
                      ? city.shortDescriptionOm
                      : language === 'am' && city.shortDescriptionAm
                      ? city.shortDescriptionAm
                      : city.shortDescriptionEn}
                  </p>
                </div>

                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <div className="grid grid-cols-3 gap-2 text-[11px] tabular-nums">
                    <div>
                      <span className="flex items-center gap-1 text-slate-400">
                        <Calendar className="w-3 h-3" aria-hidden="true" />
                        <span>{copy.founded}</span>
                      </span>
                      <span className="font-mono font-bold text-[#0F2342]">
                        {city.yearFounded}
                      </span>
                    </div>
                    <div>
                      <span className="flex items-center gap-1 text-slate-400">
                        <Users className="w-3 h-3" aria-hidden="true" />
                        <span>{copy.population}</span>
                      </span>
                      <span className="font-mono font-bold text-[#0F2342]">
                        {Math.round((city.population || 0) / 1000)}k
                      </span>
                    </div>
                    <div>
                      <span className="flex items-center gap-1 text-slate-400">
                        <Mountain className="w-3 h-3" aria-hidden="true" />
                        <span>{copy.elevation}</span>
                      </span>
                      <span className="font-mono font-bold text-[#0F2342]">
                        {city.elevationM}m
                      </span>
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1D6BFF] group-hover:translate-x-0.5 transition-transform">
                    <span>{copy.exploreCity}</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
};
