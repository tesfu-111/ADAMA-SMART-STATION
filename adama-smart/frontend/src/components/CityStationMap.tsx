import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
} from '@vis.gl/react-google-maps';
import { ArrowRight, ExternalLink, MapPin, Navigation, Search } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { PublicScheduleView, PublicStationBundle } from '../lib/api';
import type { LanguageCode } from '../types';

export interface CityStationPoint {
  destination: string;
  destinationId?: string;
  startingStation: string;
  region: string;
  zone?: string;
  distanceKm: number;
  estimatedDurationMin: number;
  lat: number;
  lng: number;
  insideVehicles: number;
  totalVehicles: number;
  minibusCount: number;
  busCount: number;
  startingFareEtb: number;
}

const ADAMA_HUB: { name: string; lat: number; lng: number } = {
  name: 'Adama Smart Station',
  lat: 8.54,
  lng: 39.27,
};

const COPY_BASE: Record<
  'en' | 'om' | 'am',
  {
    kicker: string;
    title: string;
    subtitle: string;
    allCities: string;
    searchPlaceholder: string;
    hubLabel: string;
    viewDepartures: string;
    openInGoogleMaps: string;
    insideNow: string;
    vehiclesLabel: string;
    fromFare: string;
    distanceLabel: string;
    durationLabel: string;
    liveBusLabel: string;
    noMatches: string;
    missingKeyTitle: string;
    missingKeyBody: string;
  }
> = {
  en: {
    kicker: 'Interactive Network Map',
    title: 'City Station Map · All Destinations',
    subtitle:
      'Select Adama Smart Station or any connected city to inspect distance, official fares, and live vehicles ready for departure.',
    allCities: 'All Cities',
    searchPlaceholder: 'Filter city stations...',
    hubLabel: 'Central Departure Hub',
    viewDepartures: 'View Live Departures',
    openInGoogleMaps: 'Open in Google Maps',
    insideNow: 'inside now',
    vehiclesLabel: 'vehicles',
    fromFare: 'from',
    distanceLabel: 'Distance',
    durationLabel: 'Est. Drive',
    liveBusLabel: 'Active GPS bus',
    noMatches: 'No city stations match your search.',
    missingKeyTitle: 'Map unavailable',
    missingKeyBody: 'Google Maps API key is not configured for this environment.',
  },
  om: {
    kicker: 'Kaartaa Buufata Magaalotaa',
    title: 'Kaartaa Buufataa · Magaalota Hunda',
    subtitle:
      'Fageenya, gatii seera qabeessaa fi konkolaattota qophii taʼan ilaaluuf Buufata Adaamaa ykn magaalaa kamiyyuu filadhaa.',
    allCities: 'Magaalota Hunda',
    searchPlaceholder: 'Magaalaa barbaadi...',
    hubLabel: 'Buufata Kaʼumsaa Giddugaleessaa',
    viewDepartures: 'Amma Ilaali',
    openInGoogleMaps: 'Google Maps irratti bani',
    insideNow: 'keessa jira',
    vehiclesLabel: 'konkolaataa',
    fromFare: 'irraa',
    distanceLabel: 'Fageenya',
    durationLabel: 'Yeroo Imalaa',
    liveBusLabel: 'GPS hojii irra',
    noMatches: 'Magaalaan barbaaddan hin argamne.',
    missingKeyTitle: 'Kaartaan hin argamne',
    missingKeyBody: 'Furtuun Google Maps naannoo kanaaf hin qindaaʼin.',
  },
  am: {
    kicker: 'የመዳረሻ ጣቢያዎች ካርታ',
    title: 'የከተማ መናኸሪያ ካርታ · ሁሉም ከተሞች',
    subtitle:
      'ርቀትን፣ ህጋዊ ታሪፍን እና ለመነሳት ዝግጁ የሆኑ ተሽከርካሪዎችን ለማየት አዳማ ስማርት መናኸሪያን ወይም ማንኛውንም ከተማ ይምረጡ።',
    allCities: 'ሁሉም ከተሞች',
    searchPlaceholder: 'ከተማ ይፈልጉ...',
    hubLabel: 'ዋና መነሻ መናኸሪያ',
    viewDepartures: 'ቀጥታ መነሻዎችን ይመልከቱ',
    openInGoogleMaps: 'በGoogle Maps ይክፈቱ',
    insideNow: 'ውስጥ አሉ',
    vehiclesLabel: 'ተሽከርካሪዎች',
    fromFare: 'ከ',
    distanceLabel: 'ርቀት',
    durationLabel: 'የጉዞ ጊዜ',
    liveBusLabel: 'ቀጥታ GPS',
    noMatches: 'የሚዛመድ ከተማ አልተገኘም።',
    missingKeyTitle: 'ካርታ አይገኝም',
    missingKeyBody: 'የGoogle Maps API ቁልፍ ለዚህ አካባቢ አልተዋቀረም።',
  },
};

const COPY: Record<LanguageCode, (typeof COPY_BASE)['en']> = {
  ...COPY_BASE,
  ti: COPY_BASE.en,
  wal: COPY_BASE.en,
};

function CorridorPolylines({
  cities,
  selectedCity,
}: {
  cities: CityStationPoint[];
  selectedCity: string | null;
}) {
  const map = useMap();
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  useEffect(() => {
    if (!map) return;

    // Clear previous polylines before redrawing
    for (const line of polylinesRef.current) {
      line.setMap(null);
    }
    polylinesRef.current = [];

    const created: google.maps.Polyline[] = [];
    for (const city of cities) {
      const isSelected = selectedCity !== null && city.destination === selectedCity;
      const line = new google.maps.Polyline({
        path: [
          { lat: ADAMA_HUB.lat, lng: ADAMA_HUB.lng },
          { lat: city.lat, lng: city.lng },
        ],
        geodesic: true,
        strokeColor: isSelected ? '#0284C7' : '#065F46',
        strokeOpacity: selectedCity ? (isSelected ? 0.92 : 0.18) : 0.42,
        strokeWeight: isSelected ? 4 : 2,
        clickable: false,
        map,
      });
      created.push(line);
    }

    polylinesRef.current = created;

    return () => {
      for (const line of polylinesRef.current) {
        line.setMap(null);
      }
      polylinesRef.current = [];
    };
  }, [map, cities, selectedCity]);

  return null;
}

function MapViewportController({
  cities,
  selectedCity,
}: {
  cities: CityStationPoint[];
  selectedCity: string | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map) return;

    if (selectedCity) {
      const match = cities.find((c) => c.destination === selectedCity);
      if (match) {
        const bounds = new google.maps.LatLngBounds();
        bounds.extend({ lat: ADAMA_HUB.lat, lng: ADAMA_HUB.lng });
        bounds.extend({ lat: match.lat, lng: match.lng });
        map.fitBounds(bounds, { top: 64, right: 64, bottom: 64, left: 64 });
        return;
      }
    }

    if (cities.length > 0) {
      const bounds = new google.maps.LatLngBounds();
      bounds.extend({ lat: ADAMA_HUB.lat, lng: ADAMA_HUB.lng });
      for (const c of cities) {
        bounds.extend({ lat: c.lat, lng: c.lng });
      }
      map.fitBounds(bounds, { top: 48, right: 48, bottom: 48, left: 48 });
    }
  }, [map, cities, selectedCity]);

  return null;
}

function HubMarker({
  hubLabel,
  insideCount,
  isOpen,
  onSelect,
  onClose,
}: {
  hubLabel: string;
  insideCount: number;
  isOpen: boolean;
  onSelect: () => void;
  onClose: () => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: ADAMA_HUB.lat, lng: ADAMA_HUB.lng }}
        title={ADAMA_HUB.name}
        zIndex={100}
        onClick={onSelect}
      >
        <Pin
          background="#065F46"
          borderColor="#043B2B"
          glyphColor="#FFFFFF"
          scale={1.25}
        />
      </AdvancedMarker>
      {isOpen && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={onClose}>
          <div className="text-slate-900 space-y-1.5 p-0.5">
            <span className="text-[11px] font-semibold text-[#065F46] block">
              {hubLabel}
            </span>
            <h3 className="text-sm font-bold text-slate-900">{ADAMA_HUB.name}</h3>
            <p className="text-xs text-slate-600 tabular-nums">
              {insideCount} vehicles inside station now
            </p>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${ADAMA_HUB.lat},${ADAMA_HUB.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#065F46] hover:underline pt-1"
            >
              <span>Open in Google Maps</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function CityStationPin({
  city,
  isSelected,
  isInfoOpen,
  copy,
  onSelect,
  onClose,
  onNavigateDepartures,
}: {
  city: CityStationPoint;
  isSelected: boolean;
  isInfoOpen: boolean;
  copy: (typeof COPY)[LanguageCode];
  onSelect: () => void;
  onClose: () => void;
  onNavigateDepartures: (destination: string) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: city.lat, lng: city.lng }}
        title={`${city.destination} (${city.distanceKm} km)`}
        zIndex={isSelected ? 90 : 50}
        onClick={onSelect}
      >
        <Pin
          background={isSelected ? '#0284C7' : '#0F2342'}
          borderColor="#FFFFFF"
          glyphColor="#FFFFFF"
          scale={isSelected ? 1.2 : 0.98}
        />
      </AdvancedMarker>
      {isInfoOpen && marker && (
        <InfoWindow anchor={marker} maxWidth={270} onCloseClick={onClose}>
          <div className="text-slate-900 space-y-2 p-0.5">
            <div>
              <span className="text-[11px] font-medium text-slate-500 block">
                {city.region}
                {city.zone ? ` · ${city.zone}` : ''}
              </span>
              <h3 className="text-sm font-bold text-slate-900">
                Adama → {city.destination}
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs tabular-nums border-t border-slate-100 pt-1.5">
              <div>
                <span className="text-[10px] text-slate-500 block">{copy.distanceLabel}</span>
                <span className="font-mono font-semibold text-slate-900">{city.distanceKm} km</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">{copy.durationLabel}</span>
                <span className="font-mono font-semibold text-slate-900">~{city.estimatedDurationMin} min</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">Official Fare</span>
                <span className="font-mono font-semibold text-[#065F46]">
                  {copy.fromFare} {city.startingFareEtb} ETB
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">Available</span>
                <span className="font-mono font-semibold text-slate-900">
                  {city.totalVehicles} {copy.vehiclesLabel}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-slate-100">
              <button
                type="button"
                onClick={() => onNavigateDepartures(city.destination)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#065F46] hover:underline cursor-pointer"
              >
                <span>{copy.viewDepartures}</span>
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </button>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${city.lat},${city.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:underline"
              >
                <span>Maps</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function ActiveBusMarker({
  schedule,
  liveBusLabel,
}: {
  schedule: PublicScheduleView;
  liveBusLabel: string;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(false);

  if (!schedule.gps) return null;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: schedule.gps.lat, lng: schedule.gps.lng }}
        title={schedule.vehicle?.registrationNumber || liveBusLabel}
        zIndex={70}
        onClick={() => setOpen(true)}
      >
        <div className="flex items-center justify-center w-6 h-6 rounded-full bg-amber-500 border-2 border-white text-white shadow-md">
          <Navigation className="w-3 h-3" aria-hidden="true" />
        </div>
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} maxWidth={230} onCloseClick={() => setOpen(false)}>
          <div className="text-slate-900 space-y-1 p-0.5 text-xs tabular-nums">
            <span className="text-[11px] font-semibold text-amber-700 block">
              {liveBusLabel}
            </span>
            <p className="font-bold">{schedule.route?.name || 'Active Route'}</p>
            <p className="font-mono text-[11px] text-slate-600">
              {schedule.vehicle?.registrationNumber || 'Vehicle'} · {schedule.gps.speedKmh} km/h
            </p>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

interface CityStationMapProps {
  station: PublicStationBundle;
  language?: LanguageCode;
  selectedCityName?: string;
  compact?: boolean;
  onSelectCity?: (destination: string) => void;
}

export const CityStationMap: React.FC<CityStationMapProps> = ({
  station,
  language = 'en',
  selectedCityName,
  compact = false,
  onSelectCity,
}) => {
  const copy = COPY[language];
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

  const [cityQuery, setCityQuery] = useState('');
  const [activeCity, setActiveCity] = useState<string | null>(null);
  const [openInfoKey, setOpenInfoKey] = useState<string | null>(null);

  const cityPoints = useMemo<CityStationPoint[]>(() => {
    const byName: Record<string, CityStationPoint> = {};
    const breakdownByName: Record<string, (typeof station.trafficSummary.destinationBreakdown)[number]> = {};

    for (const row of station.trafficSummary.destinationBreakdown || []) {
      breakdownByName[row.destination.toLowerCase()] = row;
    }

    for (const route of station.routes || []) {
      if (typeof route.lat !== 'number' || typeof route.lng !== 'number') continue;
      const key = route.destination.toLowerCase();
      if (byName[key]) continue;
      const summary = breakdownByName[key];
      const routeTariffs = (station.tariffs || []).filter((tf) => tf.routeId === route.id);
      const lowestTariff = routeTariffs.length
        ? Math.min(...routeTariffs.map((tf) => tf.officialFareEtb))
        : summary?.startingFareEtb || 0;

      byName[key] = {
        destination: route.destination,
        destinationId: route.destinationId,
        startingStation: route.startingStation || ADAMA_HUB.name,
        region: route.region || 'Oromia',
        zone: route.zone,
        distanceKm: route.distanceKm,
        estimatedDurationMin: route.estimatedDurationMin,
        lat: route.lat,
        lng: route.lng,
        insideVehicles: summary?.availableVehiclesInsideCount ?? summary?.insideStationVehicles ?? 0,
        totalVehicles: summary?.totalVehicles ?? 0,
        minibusCount: summary?.minibusCount ?? 0,
        busCount: summary?.busCount ?? 0,
        startingFareEtb: summary?.startingFareEtb || lowestTariff,
      };
    }

    return Object.values(byName).sort((a, b) => a.distanceKm - b.distanceKm);
  }, [station.routes, station.tariffs, station.trafficSummary.destinationBreakdown]);

  // Sync external selectedCityName prop (e.g. when typing/selecting a city in Check Live Departures)
  useEffect(() => {
    const clean = (selectedCityName || '').trim().toLowerCase();
    if (!clean) {
      setActiveCity(null);
      setOpenInfoKey(null);
      return;
    }
    const matched = cityPoints.find(
      (c) =>
        c.destination.toLowerCase() === clean ||
        c.destination.toLowerCase().includes(clean)
    );
    if (matched) {
      setActiveCity(matched.destination);
      setOpenInfoKey(matched.destination);
    } else {
      setActiveCity(null);
    }
  }, [selectedCityName, cityPoints]);

  const filteredCities = useMemo(() => {
    const q = cityQuery.trim().toLowerCase();
    if (!q) return cityPoints;
    return cityPoints.filter(
      (c) =>
        c.destination.toLowerCase().includes(q) ||
        c.region.toLowerCase().includes(q) ||
        (c.zone || '').toLowerCase().includes(q)
    );
  }, [cityPoints, cityQuery]);

  const liveGpsSchedules = useMemo(
    () => (station.schedules || []).filter((s) => Boolean(s.gps)),
    [station.schedules]
  );

  function handleCitySelect(destination: string) {
    setActiveCity(destination);
    setOpenInfoKey(destination);
  }

  function handleClearSelection() {
    setActiveCity(null);
    setOpenInfoKey(null);
  }

  function handleNavigate(destination: string) {
    if (onSelectCity) {
      onSelectCity(destination);
    }
  }

  return (
    <section
      id="city-station-map"
      aria-labelledby="city-station-map-heading"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5 scroll-mt-20"
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 pb-4 border-b border-slate-200">
        <div className="space-y-1 max-w-2xl">
          <span className="text-xs font-semibold text-[#065F46] tracking-wide block">
            {copy.kicker}
          </span>
          <h2
            id="city-station-map-heading"
            className="font-display text-lg sm:text-2xl leading-tight text-transit-navy [text-wrap:balance]"
          >
            {copy.title}
          </h2>
          {!compact && (
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {copy.subtitle}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 shrink-0 tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#065F46]" aria-hidden="true" />
            <span>Adama Hub</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0F2342]" aria-hidden="true" />
            <span>{cityPoints.length} Cities</span>
          </span>
          {liveGpsSchedules.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" aria-hidden="true" />
              <span>{liveGpsSchedules.length} Live GPS</span>
            </span>
          )}
        </div>
      </div>

      {/* Main Layout: Sidebar Directory + Interactive Google Map */}
      <div className="grid lg:grid-cols-12 gap-5 items-stretch">
        {/* City Station Directory */}
        <div className="lg:col-span-4 flex flex-col gap-3 min-w-0">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder={copy.searchPlaceholder}
                aria-label={copy.searchPlaceholder}
                className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#065F46] focus:bg-white"
              />
            </div>
            <button
              type="button"
              onClick={handleClearSelection}
              className={`min-h-[42px] px-3 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeCity === null
                  ? 'bg-transit-navy text-white border-transit-navy'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {copy.allCities}
            </button>
          </div>

          <div
            className={`divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-y-auto ${
              compact ? 'max-h-[300px] lg:max-h-[350px]' : 'max-h-[320px] lg:max-h-[452px]'
            }`}
          >
            {/* Central Adama Hub Row */}
            <button
              type="button"
              onClick={() => {
                setActiveCity(null);
                setOpenInfoKey('__hub__');
              }}
              className={`w-full text-left px-3.5 py-3 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                openInfoKey === '__hub__' ? 'bg-emerald-50' : 'hover:bg-slate-50'
              }`}
            >
              <div className="min-w-0">
                <span className="text-sm font-bold text-[#065F46] block truncate">
                  {ADAMA_HUB.name}
                </span>
                <span className="text-[11px] text-slate-500 block">
                  {copy.hubLabel}
                </span>
              </div>
              <span className="font-mono text-xs font-bold text-[#065F46] tabular-nums shrink-0">
                {station.trafficSummary.confirmedInsideCount} in
              </span>
            </button>

            {filteredCities.map((city) => {
              const selected = activeCity === city.destination;
              return (
                <button
                  key={city.destination}
                  type="button"
                  onClick={() => handleCitySelect(city.destination)}
                  className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer min-h-[52px] ${
                    selected ? 'bg-sky-50' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <span
                      className={`text-sm font-semibold block truncate ${
                        selected ? 'text-[#0284C7]' : 'text-slate-900'
                      }`}
                    >
                      {city.destination}
                    </span>
                    <span className="text-[11px] text-slate-500 block truncate tabular-nums">
                      {city.distanceKm} km · ~{city.estimatedDurationMin}m
                      {city.startingFareEtb > 0 ? ` · ${city.startingFareEtb} ETB` : ''}
                    </span>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <span className="font-mono text-xs font-bold text-slate-900 block">
                      {city.insideVehicles} {copy.insideNow}
                    </span>
                    <span className="text-[11px] text-slate-500 block">
                      {city.totalVehicles} {copy.vehiclesLabel}
                    </span>
                  </div>
                </button>
              );
            })}

            {filteredCities.length === 0 && (
              <div className="p-5 text-center text-xs text-slate-500">
                {copy.noMatches}
              </div>
            )}
          </div>
        </div>

        {/* Google Map Canvas (Explicit height required per CF2) */}
        <div className="lg:col-span-8 min-w-0">
          {!apiKey ? (
            <div
              className={`w-full ${
                compact ? 'h-[360px] sm:h-[400px]' : 'h-[400px] sm:h-[460px] lg:h-[508px]'
              } rounded-xl border border-slate-200 bg-slate-50 flex flex-col items-center justify-center p-6 text-center space-y-2`}
            >
              <MapPin className="w-8 h-8 text-slate-400" aria-hidden="true" />
              <h3 className="text-sm font-bold text-slate-900">{copy.missingKeyTitle}</h3>
              <p className="text-xs text-slate-500 max-w-sm">{copy.missingKeyBody}</p>
            </div>
          ) : (
            <div
              className={`w-full ${
                compact ? 'h-[360px] sm:h-[400px]' : 'h-[400px] sm:h-[460px] lg:h-[508px]'
              } rounded-xl overflow-hidden border border-slate-200 bg-slate-100`}
            >
              <APIProvider
                apiKey={apiKey}
                libraries={['marker']}
                language={language === 'am' ? 'am' : 'en'}
                region="ET"
              >
                <GoogleMap
                  mapId="DEMO_MAP_ID"
                  defaultCenter={{ lat: ADAMA_HUB.lat, lng: ADAMA_HUB.lng }}
                  defaultZoom={7}
                  gestureHandling="cooperative"
                  mapTypeControl={false}
                  streetViewControl={false}
                  fullscreenControl
                  className="w-full h-full"
                >
                  <MapViewportController cities={cityPoints} selectedCity={activeCity} />
                  <CorridorPolylines cities={cityPoints} selectedCity={activeCity} />

                  <HubMarker
                    hubLabel={copy.hubLabel}
                    insideCount={station.trafficSummary.confirmedInsideCount}
                    isOpen={openInfoKey === '__hub__'}
                    onSelect={() => {
                      setActiveCity(null);
                      setOpenInfoKey('__hub__');
                    }}
                    onClose={() => setOpenInfoKey(null)}
                  />

                  {cityPoints.map((city) => (
                    <CityStationPin
                      key={city.destination}
                      city={city}
                      isSelected={activeCity === city.destination}
                      isInfoOpen={openInfoKey === city.destination}
                      copy={copy}
                      onSelect={() => handleCitySelect(city.destination)}
                      onClose={() => setOpenInfoKey(null)}
                      onNavigateDepartures={handleNavigate}
                    />
                  ))}

                  {liveGpsSchedules.map((sch) => (
                    <ActiveBusMarker
                      key={sch.id}
                      schedule={sch}
                      liveBusLabel={copy.liveBusLabel}
                    />
                  ))}
                </GoogleMap>
              </APIProvider>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
