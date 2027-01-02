import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  Clock,
  Compass,
  ExternalLink,
  Factory,
  GraduationCap,
  Hotel,
  Info,
  Landmark,
  LocateFixed,
  MapPin,
  Mountain,
  Phone,
  Ruler,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { apiUrl } from '../../lib/api';
import type {
  CityPhoto,
  CityPlaceCategory,
  CityPlaceItem,
  CityRecord,
  LanguageCode,
} from '../../types';

interface CityInfoCopy {
  backToCities: string;
  previewBadge: string;
  founded: string;
  population: string;
  elevation: string;
  area: string;
  zone: string;
  region: string;
  overviewHeading: string;
  historyHeading: string;
  economyHeading: string;
  notablePlacesHeading: string;
  photosHeading: string;
  mapHeading: string;
  mapSubtitle: string;
  stationHeading: string;
  stationAddress: string;
  stationHours: string;
  stationPhone: string;
  showMyLocation: string;
  locating: string;
  locationFound: string;
  locationError: string;
  locationUnsupported: string;
  yourLocation: string;
  cityCentreLabel: string;
  busStationLabel: string;
  openInMaps: string;
  missingMapTitle: string;
  missingMapBody: string;
  goToStation: string;
  visitCityPrefix: string;
  visitCitySuffix: string;
  mayorHeading: string;
  mayorTermSince: string;
  mayorEducationLabel: string;
  mayorPlaceOfBirthLabel: string;
  mayorAgeLabel: string;
  checkDepartures: string;
  sourceLabel: string;
  checkedDateLabel: string;
  infoOnlyNote: string;
  noPhotos: string;
  noPlaces: string;
  noHistory: string;
  bestHotelsHeading: string;
  placesToVisitHeading: string;
  historicPlacesHeading: string;
  showOnMap: string;
  visitWebsite: string;
  lastUpdatedLabel: string;
  clearSelection: string;
  showingOnMapLabel: string;
}

const COPY_BASE: Record<'en' | 'om' | 'am', CityInfoCopy> = {
  en: {
    backToCities: 'All Oromia Cities',
    previewBadge: 'Preview Mode — Not yet saved',
    founded: 'Founded',
    population: 'Population',
    elevation: 'Elevation',
    area: 'City Area',
    zone: 'Zone',
    region: 'Region',
    overviewHeading: 'About the City',
    historyHeading: 'Short History',
    economyHeading: 'Main Economy',
    notablePlacesHeading: 'Notable Places',
    photosHeading: 'City Photos',
    mapHeading: 'City Map & Bus Station',
    mapSubtitle: 'Shows the city centre and bus station. Use GPS to see where you are.',
    stationHeading: 'Bus Station Information',
    stationAddress: 'Address',
    stationHours: 'Opening Hours',
    stationPhone: 'Station Phone',
    showMyLocation: 'Show my location',
    locating: 'Finding GPS…',
    locationFound: 'Showing your live GPS location on the map.',
    locationError: 'Could not get your location. Please allow location access and try again.',
    locationUnsupported: 'GPS location is not supported on this device or browser.',
    yourLocation: 'Your Location',
    cityCentreLabel: 'City Centre',
    busStationLabel: 'Bus Station',
    openInMaps: 'Open in Google Maps',
    missingMapTitle: 'Interactive map unavailable',
    missingMapBody: 'Google Maps API key is not configured. You can still open the exact station location directly in Google Maps.',
    goToStation: 'Go to the station',
    visitCityPrefix: 'Visit ',
    visitCitySuffix: '',
    mayorHeading: 'City Leadership',
    mayorTermSince: 'Term started',
    mayorEducationLabel: 'Education',
    mayorPlaceOfBirthLabel: 'Place of birth',
    mayorAgeLabel: 'Age',
    checkDepartures: 'Check Departures',
    sourceLabel: 'Source',
    checkedDateLabel: 'Last checked',
    infoOnlyNote: 'This page shows city information only. Use "Go to the station" for minibuses, departures, and fares.',
    noPhotos: 'No photos have been added for this city yet.',
    noPlaces: 'No notable places listed yet.',
    noHistory: 'History details have not been added yet.',
    bestHotelsHeading: 'Best Hotels',
    placesToVisitHeading: 'Places to Visit',
    historicPlacesHeading: 'Historic Places',
    showOnMap: 'Show on map',
    visitWebsite: 'Visit website',
    lastUpdatedLabel: 'Last updated',
    clearSelection: 'Clear',
    showingOnMapLabel: 'Showing on map',
  },
  om: {
    backToCities: 'Magaalota Oromiyaa Hunda',
    previewBadge: 'Mulʼata Dursaa — Ammaaf hin kuufamne',
    founded: 'Bara Hundeeffama',
    population: 'Baayʼina Uummataa',
    elevation: 'Olkaʼiinsa Lafaa',
    area: 'Balʼina Magaalaa',
    zone: 'Godina',
    region: 'Naannoo',
    overviewHeading: 'Waaʼee Magaalaa',
    historyHeading: 'Seenaa Gabaabaa',
    economyHeading: 'Dinagdee Ijoo',
    notablePlacesHeading: 'Iddoowwan Beekamoo',
    photosHeading: 'Suuraawwan Magaalaa',
    mapHeading: 'Kaartaa Magaalaa fi Buufata Konkolaataa',
    mapSubtitle: 'Giddugaleessa magaalaa fi buufata konkolaataa agarsiisa. Bakka jirtu arguuf GPS fayyadami.',
    stationHeading: 'Odeeffannoo Buufata Konkolaataa',
    stationAddress: 'Teessoo',
    stationHours: 'Saʼaatii Hojii',
    stationPhone: 'Bilbila Buufataa',
    showMyLocation: 'Bakka koo agarsiisi',
    locating: 'GPS barbaadaa jira…',
    locationFound: 'Bakki GPS kee ammaa kaartaa irratti mulʼachaa jira.',
    locationError: 'Bakka kee argachuu hin dandeenye. Hayyama GPS kenniitii irra deebiʼii yaali.',
    locationUnsupported: 'Meeshaan kun tajaajila GPS hin deeggaru.',
    yourLocation: 'Bakka Kee',
    cityCentreLabel: 'Giddugaleessa Magaalaa',
    busStationLabel: 'Buufata Konkolaataa',
    openInMaps: 'Google Maps irratti bani',
    missingMapTitle: 'Kaartaan amma hin argamu',
    missingMapBody: 'Furtuun Google Maps hin qindaaʼin. Teessoo buufataa kallattiin Google Maps irratti banuu dandeessa.',
    goToStation: 'Gara buufataa deemi',
    visitCityPrefix: '',
    visitCitySuffix: ' daawwadhu',
    mayorHeading: 'Hooggana Magaalaa',
    mayorTermSince: 'Bara hojii jalqabe',
    mayorEducationLabel: 'Barnoota',
    mayorPlaceOfBirthLabel: 'Bakka dhalootaa',
    mayorAgeLabel: 'Umrii',
    checkDepartures: 'Imala Ammaa Ilaali',
    sourceLabel: 'Madda',
    checkedDateLabel: 'Yeroo dhumaa mirkanaaʼe',
    infoOnlyNote: 'Fuulli kun odeeffannoo magaalaa qofa agarsiisa. Konkolaataa, imala fi gatii ilaaluuf "Gara buufataa deemi" cuqaasi.',
    noPhotos: 'Suuraan magaalaa kanaa ammaaf hin dabalame.',
    noPlaces: 'Iddoon beekamaan ammaaf hin tarreeffamne.',
    noHistory: 'Seenaan ammaaf hin dabalame.',
    bestHotelsHeading: 'Hoteelota Filatamoo',
    placesToVisitHeading: 'Iddoowwan Daawwannaa',
    historicPlacesHeading: 'Iddoowwan Seenaa',
    showOnMap: 'Kaartaa irratti agarsiisi',
    visitWebsite: 'Marsariitii bani',
    lastUpdatedLabel: 'Yeroo dhumaa haaromfame',
    clearSelection: 'Haqi',
    showingOnMapLabel: 'Kaartaa irratti mulʼachaa jira',
  },
  am: {
    backToCities: 'ሁሉም የኦሮሚያ ከተሞች',
    previewBadge: 'ቅድመ እይታ — ገና አልተቀመጠም',
    founded: 'የተመሰረተበት ዓመት',
    population: 'የሕዝብ ብዛት',
    elevation: 'ከባህር ጠለል በላይ',
    area: 'የከተማው ስፋት',
    zone: 'ዞን',
    region: 'ክልል',
    overviewHeading: 'ስለ ከተማዋ',
    historyHeading: 'አጭር ታሪክ',
    economyHeading: 'ዋና ኢኮኖሚ',
    notablePlacesHeading: 'ታዋቂ ቦታዎች',
    photosHeading: 'የከተማዋ ፎቶዎች',
    mapHeading: 'የከተማ ካርታ እና መናኸሪያ',
    mapSubtitle: 'የከተማውን መሃል እና መናኸሪያ ያሳያል። ያሉበትን ቦታ ለማየት GPS ይጠቀሙ።',
    stationHeading: 'የመናኸሪያ መረጃ',
    stationAddress: 'አድራሻ',
    stationHours: 'የሥራ ሰዓት',
    stationPhone: 'የመናኸሪያ ስልክ',
    showMyLocation: 'ያለሁበትን ቦታ አሳይ',
    locating: 'GPS በመፈለግ ላይ…',
    locationFound: 'የእርስዎ ቀጥታ GPS ቦታ በካርታው ላይ ታይቷል።',
    locationError: 'ያሉበትን ቦታ ማግኘት አልተቻለም። እባክዎ የአካባቢ ፈቃድ ይስጡና እንደገና ይሞክሩ።',
    locationUnsupported: 'GPS በዚህ መሣሪያ ወይም አሳሽ አይደገፍም።',
    yourLocation: 'የእርስዎ ቦታ',
    cityCentreLabel: 'የከተማ መሃል',
    busStationLabel: 'መናኸሪያ',
    openInMaps: 'በGoogle Maps ይክፈቱ',
    missingMapTitle: 'ካርታ አይገኝም',
    missingMapBody: 'የGoogle Maps API ቁልፍ አልተዋቀረም። የመናኸሪያውን ትክክለኛ ቦታ በGoogle Maps መክፈት ይችላሉ።',
    goToStation: 'ወደ መናኸሪያ ይሂዱ',
    visitCityPrefix: '',
    visitCitySuffix: 'ን ይጎብኙ',
    mayorHeading: 'የከተማ አመራር',
    mayorTermSince: 'ስልጣን የጀመሩበት',
    mayorEducationLabel: 'ትምህርት',
    mayorPlaceOfBirthLabel: 'የትውልድ ቦታ',
    mayorAgeLabel: 'እድሜ',
    checkDepartures: 'መነሻዎችን ይመልከቱ',
    sourceLabel: 'ምንጭ',
    checkedDateLabel: 'መጨረሻ የተረጋገጠበት',
    infoOnlyNote: 'ይህ ገጽ የከተማዋን መረጃ ብቻ ያሳያል። ሚኒባሶችን፣ መነሻዎችንና ታሪፍ ለማየት "ወደ መናኸሪያ ይሂዱ" የሚለውን ይጫኑ።',
    noPhotos: 'ለዚህ ከተማ ፎቶዎች ገና አልተጨመሩም።',
    noPlaces: 'ታዋቂ ቦታዎች ገና አልተዘረዘሩም።',
    noHistory: 'የታሪክ መረጃ ገና አልተጨመረም።',
    bestHotelsHeading: 'ምርጥ ሆቴሎች',
    placesToVisitHeading: 'የሚጎበኙ ቦታዎች',
    historicPlacesHeading: 'ታሪካዊ ቦታዎች',
    showOnMap: 'በካርታ ላይ አሳይ',
    visitWebsite: 'ድህረ ገጽ ይክፈቱ',
    lastUpdatedLabel: 'መጨረሻ የተሻሻለበት',
    clearSelection: 'አጽዳ',
    showingOnMapLabel: 'በካርታ ላይ እየታየ ነው',
  },
};

const COPY: Record<LanguageCode, CityInfoCopy> = {
  ...COPY_BASE,
  ti: COPY_BASE.en,
  wal: COPY_BASE.en,
};

function isSafeDisplayUrl(raw: string): boolean {
  const trimmed = (raw || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/assets/') || trimmed.startsWith('/api/public/city-media/')) return true;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function resolveMediaUrl(raw: string): string {
  const trimmed = (raw || '').trim();
  return trimmed.startsWith('/api/') ? apiUrl(trimmed) : trimmed;
}

function isSafeExternalHttpsUrl(raw?: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' && u.hostname ? u.toString() : null;
  } catch {
    return null;
  }
}

function getLocalizedText(
  lang: LanguageCode,
  en: string,
  om: string,
  am: string
): string {
  if (lang === 'om' && om.trim()) return om;
  if (lang === 'am' && am.trim()) return am;
  return en || om || am;
}

function MapCameraSync({
  centerLat,
  centerLng,
  stationLat,
  stationLng,
  userCoords,
  focusedCoords,
}: {
  centerLat: number;
  centerLng: number;
  stationLat: number;
  stationLng: number;
  userCoords: { lat: number; lng: number } | null;
  focusedCoords: { lat: number; lng: number } | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    if (focusedCoords) {
      map.panTo(focusedCoords);
      map.setZoom(16);
      return;
    }
    const diff =
      Math.abs(centerLat - stationLat) > 0.002 || Math.abs(centerLng - stationLng) > 0.002;
    if (userCoords || diff) {
      const bounds = new google.maps.LatLngBounds();
      bounds.extend({ lat: centerLat, lng: centerLng });
      bounds.extend({ lat: stationLat, lng: stationLng });
      if (userCoords) bounds.extend(userCoords);
      map.fitBounds(bounds, { top: 70, right: 70, bottom: 70, left: 70 });
      return;
    }
    map.panTo({ lat: stationLat, lng: stationLng });
    map.setZoom(13);
  }, [map, centerLat, centerLng, stationLat, stationLng, userCoords, focusedCoords]);

  return null;
}

const PLACE_MARKER_COLORS: Record<CityPlaceCategory, { bg: string; border: string; glyph: string }> = {
  hotels: { bg: '#D97706', border: '#78350F', glyph: '#FFFFFF' },
  places: { bg: '#059669', border: '#064E3B', glyph: '#FFFFFF' },
  historic: { bg: '#4F46E5', border: '#312E81', glyph: '#FFFFFF' },
};

function PlaceMarker({
  item,
  category,
  categoryLabel,
  name,
  isFocused,
  onSelect,
  onClose,
  openInMapsLabel,
}: {
  item: CityPlaceItem;
  category: CityPlaceCategory;
  categoryLabel: string;
  name: string;
  isFocused: boolean;
  onSelect: () => void;
  onClose: () => void;
  openInMapsLabel: string;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const colors = PLACE_MARKER_COLORS[category];

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: item.latitude, lng: item.longitude }}
        title={name}
        zIndex={isFocused ? 95 : 70}
        onClick={onSelect}
      >
        <Pin
          background={colors.bg}
          borderColor={colors.border}
          glyphColor={colors.glyph}
          scale={isFocused ? 1.35 : 1.0}
        />
      </AdvancedMarker>
      {isFocused && marker && (
        <InfoWindow anchor={marker} maxWidth={250} onCloseClick={onClose}>
          <div className="p-0.5 space-y-1 text-slate-900">
            <span
              className="text-[11px] font-semibold block"
              style={{ color: colors.bg }}
            >
              {categoryLabel}
            </span>
            <p className="text-sm font-bold leading-snug">{name}</p>
            {item.address && <p className="text-xs text-slate-600">{item.address}</p>}
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${item.latitude},${item.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-[#1D6BFF] hover:underline"
            >
              <span>{openInMapsLabel}</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function CityCentreMarker({
  cityName,
  label,
  lat,
  lng,
  openInMapsLabel,
}: {
  cityName: string;
  label: string;
  lat: number;
  lng: number;
  openInMapsLabel: string;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(false);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat, lng }}
        title={`${cityName} — ${label}`}
        zIndex={80}
        onClick={() => setOpen(true)}
      >
        <Pin
          background="#0F2342"
          borderColor="#22D3EE"
          glyphColor="#22D3EE"
          scale={1.15}
        />
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} maxWidth={230} onCloseClick={() => setOpen(false)}>
          <div className="p-0.5 space-y-1 text-slate-900">
            <span className="text-[11px] font-semibold text-[#0F2342] block">{label}</span>
            <p className="text-sm font-bold leading-snug">{cityName}</p>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-[#1D6BFF] hover:underline"
            >
              <span>{openInMapsLabel}</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function StationMarker({
  stationName,
  label,
  lat,
  lng,
  address,
  openInMapsLabel,
}: {
  stationName: string;
  label: string;
  lat: number;
  lng: number;
  address: string;
  openInMapsLabel: string;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(true);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat, lng }}
        title={stationName}
        zIndex={90}
        onClick={() => setOpen(true)}
      >
        <Pin
          background="#1D6BFF"
          borderColor="#0F2342"
          glyphColor="#FFFFFF"
          scale={1.25}
        />
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} maxWidth={250} onCloseClick={() => setOpen(false)}>
          <div className="p-0.5 space-y-1 text-slate-900">
            <span className="text-[11px] font-semibold text-[#1D6BFF] block">
              {label}
            </span>
            <p className="text-sm font-bold leading-snug">{stationName}</p>
            {address && <p className="text-xs text-slate-600">{address}</p>}
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-[#0F2342] hover:underline"
            >
              <span>{openInMapsLabel}</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function UserLocationMarker({
  coords,
  label,
}: {
  coords: { lat: number; lng: number };
  label: string;
}) {
  return (
    <AdvancedMarker position={coords} title={label} zIndex={100}>
      <div className="flex items-center justify-center w-6 h-6 rounded-full bg-[#22D3EE] border-2 border-[#0F2342] shadow-md">
        <span className="w-2.5 h-2.5 rounded-full bg-[#0F2342]" />
      </div>
    </AdvancedMarker>
  );
}

export interface CityInfoViewProps {
  city: CityRecord;
  language: LanguageCode;
  onBack?: () => void;
  onGoToStation?: (city: CityRecord) => void;
  onCheckDepartures?: (city: CityRecord) => void;
  isPreview?: boolean;
}

export const CityInfoView: React.FC<CityInfoViewProps> = ({
  city,
  language,
  onBack,
  onGoToStation,
  onCheckDepartures,
  isPreview = false,
}) => {
  const copy = COPY[language] || COPY.en;
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationMsg, setLocationMsg] = useState<{ type: 'ok' | 'error'; text: string } | null>(
    null
  );
  const [lightboxPhoto, setLightboxPhoto] = useState<CityPhoto | null>(null);
  const [focusedPlace, setFocusedPlace] = useState<{
    item: CityPlaceItem;
    category: CityPlaceCategory;
  } | null>(null);
  const mapSectionRef = useRef<HTMLElement | null>(null);

  // Reset GPS feedback and selected place when switching cities
  useEffect(() => {
    setLocationMsg(null);
    setLightboxPhoto(null);
    setFocusedPlace(null);
  }, [city.id]);

  const visibleHotels: CityPlaceItem[] = (city.bestHotels || []).filter(
    (item: CityPlaceItem) => item.visible !== false
  );
  const visiblePlaces: CityPlaceItem[] = (city.placesToVisit || []).filter(
    (item: CityPlaceItem) => item.visible !== false
  );
  const visibleHistoric: CityPlaceItem[] = (city.historicPlaces || []).filter(
    (item: CityPlaceItem) => item.visible !== false
  );
  const allVisiblePlaceMarkers: { item: CityPlaceItem; category: CityPlaceCategory; label: string }[] = [
    ...visibleHotels.map((item: CityPlaceItem) => ({
      item,
      category: 'hotels' as const,
      label: copy.bestHotelsHeading,
    })),
    ...visiblePlaces.map((item: CityPlaceItem) => ({
      item,
      category: 'places' as const,
      label: copy.placesToVisitHeading,
    })),
    ...visibleHistoric.map((item: CityPlaceItem) => ({
      item,
      category: 'historic' as const,
      label: copy.historicPlacesHeading,
    })),
  ].filter(
    (entry) =>
      typeof entry.item.latitude === 'number' &&
      Number.isFinite(entry.item.latitude) &&
      typeof entry.item.longitude === 'number' &&
      Number.isFinite(entry.item.longitude)
  );

  function handleShowPlaceOnMap(item: CityPlaceItem, category: CityPlaceCategory) {
    setFocusedPlace({ item, category });
    mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  const stationLat =
    typeof city.station?.latitude === 'number' && Number.isFinite(city.station.latitude)
      ? city.station.latitude
      : city.latitude;
  const stationLng =
    typeof city.station?.longitude === 'number' && Number.isFinite(city.station.longitude)
      ? city.station.longitude
      : city.longitude;

  const safePhotos = (city.photos || []).filter((p) => isSafeDisplayUrl(p.url));
  const coverPhoto = safePhotos[0]?.url || '/assets/cities/oromia_regional_boulevard.jpg';

  const shortDescription = getLocalizedText(
    language,
    city.shortDescriptionEn,
    city.shortDescriptionOm,
    city.shortDescriptionAm
  );
  const history = getLocalizedText(language, city.historyEn, city.historyOm, city.historyAm);
  const economy = getLocalizedText(
    language,
    city.mainEconomyEn,
    city.mainEconomyOm,
    city.mainEconomyAm
  );

  function handleShowMyLocation() {
    if (!navigator.geolocation) {
      setLocationMsg({ type: 'error', text: copy.locationUnsupported });
      return;
    }
    setLocating(true);
    setLocationMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setLocating(false);
        setLocationMsg({ type: 'ok', text: copy.locationFound });
      },
      () => {
        setLocating(false);
        setLocationMsg({ type: 'error', text: copy.locationError });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  return (
    <article className="flex flex-col gap-6 pb-8">
      {isPreview && (
        <div className="order-0 flex items-center gap-2 rounded-xl border border-[#22D3EE]/50 bg-[#0F2342] px-4 py-2.5 text-xs font-semibold text-[#22D3EE]">
          <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{copy.previewBadge}</span>
        </div>
      )}

      {/* Top Back Navigation */}
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="order-0 self-start min-h-[44px] inline-flex items-center gap-2 text-sm font-semibold text-[#0F2342] hover:text-[#1D6BFF] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>{copy.backToCities}</span>
        </button>
      )}

      {/* Hero Banner with Trilingual City Name (shows after map on mobile, top on desktop) */}
      <div className="order-2 lg:order-none relative overflow-hidden rounded-3xl bg-[#0F2342] text-white border border-[#1D6BFF]/20 shadow-xl">
        <img
          src={resolveMediaUrl(coverPhoto)}
          alt={city.nameEn}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F2342] via-[#0F2342]/80 to-[#0F2342]/50" />

        <div className="relative z-10 p-6 sm:p-8 lg:p-10 space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#22D3EE]">
            <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {city.zone} · {city.region}
            </span>
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white">
              {city.nameEn}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-base sm:text-lg text-slate-200">
              {city.nameOm && (
                <span className="font-medium text-[#22D3EE]">{city.nameOm}</span>
              )}
              {city.nameOm && city.nameAm && (
                <span className="text-slate-400" aria-hidden="true">
                  ·
                </span>
              )}
              {city.nameAm && <span className="font-medium text-white">{city.nameAm}</span>}
            </div>
          </div>

          {shortDescription && (
            <p className="max-w-3xl text-sm sm:text-base text-slate-200 leading-relaxed">
              {shortDescription}
            </p>
          )}

          {/* TWO Separate Primary Buttons: Visit [City] (external https://) & Go to the station */}
          {(() => {
            const safeWebsite = isSafeExternalHttpsUrl(city.officialWebsiteUrl);
            const visitLabel = `${copy.visitCityPrefix}${city.nameEn}${copy.visitCitySuffix}`;
            return (
              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-2">
                {safeWebsite && (
                  <a
                    href={safeWebsite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#22D3EE] hover:bg-[#06B6D4] px-5 py-3 text-sm font-bold text-[#0F2342] shadow-lg shadow-[#22D3EE]/20 transition-colors"
                  >
                    <span className="truncate">{visitLabel}</span>
                    <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </a>
                )}
                {onGoToStation && (
                  <button
                    type="button"
                    onClick={() => onGoToStation(city)}
                    className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D6BFF] hover:bg-[#1558D6] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-[#1D6BFF]/25 transition-colors cursor-pointer"
                  >
                    <Building2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{copy.goToStation}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </button>
                )}
                {onCheckDepartures && (
                  <button
                    type="button"
                    onClick={() => onCheckDepartures(city)}
                    className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-[#22D3EE]/40 px-4 py-3 text-sm font-semibold text-white transition-colors cursor-pointer"
                  >
                    <Compass className="w-4 h-4 text-[#22D3EE] shrink-0" aria-hidden="true" />
                    <span>{copy.checkDepartures}</span>
                  </button>
                )}
              </div>
            );
          })()}
          <p className="text-xs text-slate-300 max-w-2xl">{copy.infoOnlyNote}</p>
        </div>
      </div>

      {/* Mayor Card (near the top; hides every empty field and never shows placeholders) */}
      {(() => {
        const mayor = city.mayor;
        const mayorName = mayor
          ? getLocalizedText(
              language,
              mayor.fullNameEn || '',
              mayor.fullNameOm || '',
              mayor.fullNameAm || ''
            ).trim()
          : '';
        if (!mayor || mayor.visible === false || !mayorName) return null;

        const safeMayorPhoto =
          mayor.photoUrl && isSafeDisplayUrl(mayor.photoUrl) ? mayor.photoUrl : null;
        const mayorTitle = (mayor.title || '').trim();
        const placeOfBirth = (mayor.placeOfBirth || '').trim();
        const hasAge = typeof mayor.age === 'number' && Number.isFinite(mayor.age) && mayor.age > 0;
        const hasTermStart =
          typeof mayor.termStartYear === 'number' &&
          Number.isFinite(mayor.termStartYear) &&
          mayor.termStartYear > 0;
        const educationEntries = (mayor.education || []).filter(
          (e) => e.degreeLevel || e.fieldOfStudy?.trim() || e.institution?.trim()
        );
        const noteText = (mayor.note || '').trim();
        const sourceText = (mayor.source || '').trim();
        const checkedText = (mayor.lastCheckedDate || '').trim();
        const showMetaLine = Boolean(sourceText || checkedText);
        const hasDetailsGrid = Boolean(hasTermStart || hasAge || placeOfBirth);

        return (
          <section
            aria-label={copy.mayorHeading}
            className="order-5 lg:order-none rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-start gap-5 shadow-xs"
          >
            {safeMayorPhoto && (
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                <img
                  src={resolveMediaUrl(safeMayorPhoto)}
                  alt={(mayor.photoAlt || mayorName).trim()}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              </div>
            )}
            <div className="flex-1 min-w-0 space-y-2.5">
              <div className="space-y-1">
                {mayorTitle && (
                  <p className="text-xs font-bold text-[#1D6BFF] uppercase tracking-wide">
                    {mayorTitle}
                  </p>
                )}
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0F2342]">
                  {mayorName}
                </h2>
                {(mayor.fullNameOm?.trim() && mayor.fullNameOm.trim() !== mayorName) ||
                (mayor.fullNameAm?.trim() && mayor.fullNameAm.trim() !== mayorName) ? (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
                    {mayor.fullNameOm?.trim() && mayor.fullNameOm.trim() !== mayorName && (
                      <span>{mayor.fullNameOm.trim()}</span>
                    )}
                    {mayor.fullNameAm?.trim() && mayor.fullNameAm.trim() !== mayorName && (
                      <span>{mayor.fullNameAm.trim()}</span>
                    )}
                  </div>
                ) : null}
              </div>

              {hasDetailsGrid && (
                <dl className="flex flex-wrap gap-x-6 gap-y-2 text-xs pt-0.5">
                  {hasTermStart && (
                    <div>
                      <dt className="text-slate-500 font-medium">{copy.mayorTermSince}</dt>
                      <dd className="font-mono font-bold text-[#0F2342] tabular-nums">
                        {mayor.termStartYear}
                      </dd>
                    </div>
                  )}
                  {hasAge && (
                    <div>
                      <dt className="text-slate-500 font-medium">{copy.mayorAgeLabel}</dt>
                      <dd className="font-mono font-bold text-[#0F2342] tabular-nums">
                        {mayor.age}
                      </dd>
                    </div>
                  )}
                  {placeOfBirth && (
                    <div>
                      <dt className="text-slate-500 font-medium">{copy.mayorPlaceOfBirthLabel}</dt>
                      <dd className="font-semibold text-[#0F2342]">{placeOfBirth}</dd>
                    </div>
                  )}
                </dl>
              )}

              {educationEntries.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <h3 className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F2342]">
                    <GraduationCap className="w-3.5 h-3.5 text-[#1D6BFF]" aria-hidden="true" />
                    <span>{copy.mayorEducationLabel}</span>
                  </h3>
                  <ul className="space-y-1">
                    {educationEntries.map((edu, idx) => {
                      const field = (edu.fieldOfStudy || '').trim();
                      const inst = (edu.institution || '').trim();
                      return (
                        <li key={edu.id || idx} className="text-xs text-slate-700 leading-snug">
                          <span className="font-bold text-[#0F2342]">{edu.degreeLevel}</span>
                          {field ? <span> — {field}</span> : null}
                          {inst ? <span className="text-slate-500"> · {inst}</span> : null}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {noteText && (
                <p className="text-sm text-slate-700 leading-relaxed pt-0.5">{noteText}</p>
              )}

              {showMetaLine && (
                <p className="text-[11px] text-slate-500 pt-1 break-words">
                  {sourceText ? (
                    <span>
                      {copy.sourceLabel}:{' '}
                      {(() => {
                        const safeSourceUrl = isSafeExternalHttpsUrl(sourceText);
                        if (safeSourceUrl) {
                          return (
                            <a
                              href={safeSourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#1D6BFF] hover:underline"
                            >
                              {sourceText}
                            </a>
                          );
                        }
                        return sourceText;
                      })()}
                    </span>
                  ) : null}
                  {sourceText && checkedText ? <span> · </span> : null}
                  {checkedText ? (
                    <span className="tabular-nums">
                      {copy.checkedDateLabel}: {checkedText}
                    </span>
                  ) : null}
                </p>
              )}
            </div>
          </section>
        );
      })()}

      {/* Key Facts Strip */}
      <div className="order-3 lg:order-none grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Calendar className="w-3.5 h-3.5 text-[#1D6BFF]" aria-hidden="true" />
            <span>{copy.founded}</span>
          </div>
          <p className="font-mono text-xl font-bold text-[#0F2342] tabular-nums">
            {city.yearFounded}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Users className="w-3.5 h-3.5 text-[#1D6BFF]" aria-hidden="true" />
            <span>{copy.population}</span>
          </div>
          <p className="font-mono text-xl font-bold text-[#0F2342] tabular-nums">
            {Number(city.population || 0).toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">({city.populationYear})</p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Mountain className="w-3.5 h-3.5 text-[#1D6BFF]" aria-hidden="true" />
            <span>{copy.elevation}</span>
          </div>
          <p className="font-mono text-xl font-bold text-[#0F2342] tabular-nums">
            {Number(city.elevationM || 0).toLocaleString()} m
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Ruler className="w-3.5 h-3.5 text-[#1D6BFF]" aria-hidden="true" />
            <span>{copy.area}</span>
          </div>
          <p className="font-mono text-xl font-bold text-[#0F2342] tabular-nums">
            {typeof city.areaKm2 === 'number' && city.areaKm2 > 0
              ? `${city.areaKm2} km²`
              : `${city.zone}`}
          </p>
          <p className="text-[11px] text-slate-500">{city.region}</p>
        </div>
      </div>

      {/* Main Content Grid: uses contents on mobile so map renders first, 12-col grid on desktop */}
      <div className="contents lg:grid lg:grid-cols-12 lg:gap-6">
        {/* Left Column: History, Economy, Notable Places */}
        <div className="order-4 lg:order-none lg:col-span-5 space-y-5">
          <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-3">
            <h2 className="font-display text-lg font-bold text-[#0F2342] flex items-center gap-2">
              <Landmark className="w-5 h-5 text-[#1D6BFF]" aria-hidden="true" />
              <span>{copy.historyHeading}</span>
            </h2>
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {history || copy.noHistory}
            </p>
          </section>

          <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-3">
            <h2 className="font-display text-lg font-bold text-[#0F2342] flex items-center gap-2">
              <Factory className="w-5 h-5 text-[#1D6BFF]" aria-hidden="true" />
              <span>{copy.economyHeading}</span>
            </h2>
            <p className="text-sm text-slate-700 leading-relaxed">
              {economy || '—'}
            </p>
          </section>

          <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-3">
            <h2 className="font-display text-lg font-bold text-[#0F2342] flex items-center gap-2">
              <MapPin className="w-5 h-5 text-[#1D6BFF]" aria-hidden="true" />
              <span>{copy.notablePlacesHeading}</span>
            </h2>
            {(city.notablePlaces || []).length === 0 ? (
              <p className="text-sm text-slate-500">{copy.noPlaces}</p>
            ) : (
              <ul className="space-y-2">
                {city.notablePlaces.map((place, idx) => (
                  <li
                    key={`${place}-${idx}`}
                    className="flex items-start gap-2.5 text-sm text-slate-700"
                  >
                    <span
                      className="mt-1.5 w-2 h-2 rounded-full bg-[#1D6BFF] shrink-0"
                      aria-hidden="true"
                    />
                    <span>{place}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Right Column: Interactive Map + Bus Station Details (first on mobile) */}
        <div className="order-1 lg:order-none lg:col-span-7 space-y-5">
          <section
            ref={mapSectionRef}
            className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4 scroll-mt-24"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F2342]">
                  {copy.mapHeading}
                </h2>
                <p className="text-xs text-slate-500">{copy.mapSubtitle}</p>
              </div>
              <button
                type="button"
                onClick={handleShowMyLocation}
                disabled={locating}
                className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F2342] hover:bg-[#17335E] disabled:opacity-60 px-4 py-2.5 text-xs font-bold text-white transition-colors shrink-0 cursor-pointer"
              >
                <LocateFixed className="w-4 h-4 text-[#22D3EE]" aria-hidden="true" />
                <span>{locating ? copy.locating : copy.showMyLocation}</span>
              </button>
            </div>

            {focusedPlace && (
              <div
                role="status"
                className="rounded-xl border border-[#1D6BFF]/30 bg-sky-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#0F2342]"
              >
                <div className="min-w-0 space-y-0.5">
                  <span className="font-semibold text-[#1D6BFF] block">
                    {copy.showingOnMapLabel} ·{' '}
                    {focusedPlace.category === 'hotels'
                      ? copy.bestHotelsHeading
                      : focusedPlace.category === 'places'
                      ? copy.placesToVisitHeading
                      : copy.historicPlacesHeading}
                  </span>
                  <p className="font-bold truncate">
                    {getLocalizedText(
                      language,
                      focusedPlace.item.nameEn,
                      focusedPlace.item.nameOm || '',
                      focusedPlace.item.nameAm || ''
                    )}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    {focusedPlace.item.address} ·{' '}
                    <span className="font-mono tabular-nums">
                      {focusedPlace.item.latitude.toFixed(5)}, {focusedPlace.item.longitude.toFixed(5)}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${focusedPlace.item.latitude},${focusedPlace.item.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1D6BFF] hover:bg-[#1558D6] px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors"
                  >
                    <span>{copy.openInMaps}</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setFocusedPlace(null)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-2 py-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                    <span>{copy.clearSelection}</span>
                  </button>
                </div>
              </div>
            )}

            {locationMsg && (
              <div
                role="status"
                className={`rounded-xl px-3.5 py-2.5 text-xs font-medium border ${
                  locationMsg.type === 'ok'
                    ? 'bg-cyan-50 border-cyan-200 text-[#0F2342]'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                {locationMsg.text}
              </div>
            )}

            {!apiKey ? (
              <div className="h-[340px] sm:h-[380px] rounded-xl border border-slate-200 bg-slate-50 flex flex-col items-center justify-center p-6 text-center space-y-3">
                <MapPin className="w-9 h-9 text-[#1D6BFF]" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[#0F2342]">
                  {focusedPlace
                    ? getLocalizedText(
                        language,
                        focusedPlace.item.nameEn,
                        focusedPlace.item.nameOm || '',
                        focusedPlace.item.nameAm || ''
                      )
                    : copy.missingMapTitle}
                </h3>
                <p className="text-xs text-slate-600 max-w-sm">
                  {focusedPlace ? focusedPlace.item.address : copy.missingMapBody}
                </p>
                <p className="font-mono text-xs text-slate-500 tabular-nums">
                  {focusedPlace
                    ? `${focusedPlace.item.latitude.toFixed(5)}, ${focusedPlace.item.longitude.toFixed(5)}`
                    : `${stationLat.toFixed(4)}, ${stationLng.toFixed(4)}`}
                </p>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${
                    focusedPlace ? focusedPlace.item.latitude : stationLat
                  },${focusedPlace ? focusedPlace.item.longitude : stationLng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D6BFF] hover:bg-[#1558D6] px-4 py-2 text-xs font-bold text-white transition-colors"
                >
                  <span>{copy.openInMaps}</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            ) : (
              <div className="h-[340px] sm:h-[380px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                <APIProvider
                  apiKey={apiKey}
                  libraries={['marker']}
                  language={language === 'am' ? 'am' : 'en'}
                  region="ET"
                >
                  <GoogleMap
                    mapId="DEMO_MAP_ID"
                    defaultCenter={{ lat: city.latitude, lng: city.longitude }}
                    defaultZoom={13}
                    gestureHandling="cooperative"
                    mapTypeControl={false}
                    streetViewControl={false}
                    fullscreenControl
                    internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                    className="w-full h-full"
                  >
                    <MapCameraSync
                      centerLat={city.latitude}
                      centerLng={city.longitude}
                      stationLat={stationLat}
                      stationLng={stationLng}
                      userCoords={userCoords}
                      focusedCoords={
                        focusedPlace
                          ? { lat: focusedPlace.item.latitude, lng: focusedPlace.item.longitude }
                          : null
                      }
                    />
                    <CityCentreMarker
                      cityName={city.nameEn}
                      label={copy.cityCentreLabel}
                      lat={city.latitude}
                      lng={city.longitude}
                      openInMapsLabel={copy.openInMaps}
                    />
                    <StationMarker
                      stationName={city.station?.name || `${city.nameEn} Bus Station`}
                      label={copy.busStationLabel}
                      lat={stationLat}
                      lng={stationLng}
                      address={city.station?.address || ''}
                      openInMapsLabel={copy.openInMaps}
                    />
                    {allVisiblePlaceMarkers.map(({ item, category, label }) => (
                      <PlaceMarker
                        key={`${category}-${item.id}`}
                        item={item}
                        category={category}
                        categoryLabel={label}
                        name={getLocalizedText(
                          language,
                          item.nameEn,
                          item.nameOm || '',
                          item.nameAm || ''
                        )}
                        isFocused={
                          focusedPlace?.item.id === item.id && focusedPlace?.category === category
                        }
                        onSelect={() => setFocusedPlace({ item, category })}
                        onClose={() => setFocusedPlace(null)}
                        openInMapsLabel={copy.openInMaps}
                      />
                    ))}
                    {userCoords && (
                      <UserLocationMarker coords={userCoords} label={copy.yourLocation} />
                    )}
                  </GoogleMap>
                </APIProvider>
              </div>
            )}

            {/* Map Legend */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] font-semibold text-slate-600 px-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0F2342] border border-[#22D3EE]" aria-hidden="true" />
                <span>{copy.cityCentreLabel}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#1D6BFF] border border-[#0F2342]" aria-hidden="true" />
                <span>{copy.busStationLabel}</span>
              </span>
              {visibleHotels.length > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#D97706] border border-[#78350F]" aria-hidden="true" />
                  <span>{copy.bestHotelsHeading}</span>
                </span>
              )}
              {visiblePlaces.length > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#059669] border border-[#064E3B]" aria-hidden="true" />
                  <span>{copy.placesToVisitHeading}</span>
                </span>
              )}
              {visibleHistoric.length > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#4F46E5] border border-[#312E81]" aria-hidden="true" />
                  <span>{copy.historicPlacesHeading}</span>
                </span>
              )}
              {userCoords && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#22D3EE] border border-[#0F2342]" aria-hidden="true" />
                  <span>{copy.yourLocation}</span>
                </span>
              )}
            </div>

            {/* Station Info Details */}
            <div className="rounded-xl bg-[#0F2342] text-white p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold text-[#22D3EE] block">
                    {copy.stationHeading}
                  </span>
                  <h3 className="text-base font-bold">
                    {city.station?.name || `${city.nameEn} Bus Station`}
                  </h3>
                </div>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${stationLat},${stationLng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#22D3EE] hover:underline"
                >
                  <span>{copy.openInMaps}</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 text-xs text-slate-200 pt-1">
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-[#22D3EE] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <span className="text-slate-400 block">{copy.stationAddress}</span>
                    <span>{city.station?.address || `${city.nameEn}, ${city.region}`}</span>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Clock className="w-4 h-4 text-[#22D3EE] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <span className="text-slate-400 block">{copy.stationHours}</span>
                    <span>{city.station?.openingHours || '05:00 – 21:00 EAT (Daily)'}</span>
                  </div>
                </div>
                {city.station?.phone && (
                  <div className="flex items-start gap-2 sm:col-span-2">
                    <Phone className="w-4 h-4 text-[#22D3EE] shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <span className="text-slate-400 block">{copy.stationPhone}</span>
                      <a
                        href={`tel:${city.station.phone.replace(/\s+/g, '')}`}
                        className="font-mono text-white hover:text-[#22D3EE]"
                      >
                        {city.station.phone}
                      </a>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Best Hotels, Places to Visit & Historic Places (hidden when empty) */}
      {(
        [
          {
            category: 'hotels' as const,
            title: copy.bestHotelsHeading,
            items: visibleHotels,
            icon: Hotel,
            accentClass: 'text-amber-700',
            badgeClass: 'bg-amber-50 border-amber-200 text-amber-800',
          },
          {
            category: 'places' as const,
            title: copy.placesToVisitHeading,
            items: visiblePlaces,
            icon: Compass,
            accentClass: 'text-emerald-700',
            badgeClass: 'bg-emerald-50 border-emerald-200 text-emerald-800',
          },
          {
            category: 'historic' as const,
            title: copy.historicPlacesHeading,
            items: visibleHistoric,
            icon: Landmark,
            accentClass: 'text-indigo-700',
            badgeClass: 'bg-indigo-50 border-indigo-200 text-indigo-800',
          },
        ] as const
      )
        .filter((sec) => sec.items.length > 0)
        .map((sec) => {
          const SectionIcon = sec.icon;
          const latestUpdated = sec.items
            .map((it) => (it.lastUpdated || '').trim())
            .filter(Boolean)
            .sort()
            .at(-1);
          const uniqueSources = Array.from(
            new Set(sec.items.map((it) => (it.source || '').trim()).filter(Boolean))
          );

          return (
            <section
              key={sec.category}
              aria-label={sec.title}
              className="order-6 lg:order-none rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${sec.badgeClass}`}
                  >
                    <SectionIcon className="w-4.5 h-4.5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F2342]">
                      {sec.title}
                    </h2>
                    {(latestUpdated || uniqueSources.length > 0) && (
                      <p className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {latestUpdated && (
                          <span className="tabular-nums">
                            {copy.lastUpdatedLabel}: {latestUpdated}
                          </span>
                        )}
                        {latestUpdated && uniqueSources.length > 0 && (
                          <span aria-hidden="true">·</span>
                        )}
                        {uniqueSources.length > 0 && (
                          <span>
                            {copy.sourceLabel}: {uniqueSources.join(', ')}
                          </span>
                        )}
                      </p>
                    )}
                  </div>
                </div>
                <span className="font-mono text-xs font-bold text-slate-500 tabular-nums">
                  {sec.items.length}
                </span>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                {sec.items.map((item) => {
                  const itemName = getLocalizedText(
                    language,
                    item.nameEn,
                    item.nameOm || '',
                    item.nameAm || ''
                  );
                  const itemDesc = getLocalizedText(
                    language,
                    item.descriptionEn,
                    item.descriptionOm || '',
                    item.descriptionAm || ''
                  );
                  const safePhoto =
                    item.photoUrl && isSafeDisplayUrl(item.photoUrl) ? item.photoUrl : null;
                  const safeWebsite = isSafeExternalHttpsUrl(item.websiteUrl);
                  const isFocused =
                    focusedPlace?.item.id === item.id && focusedPlace?.category === sec.category;

                  return (
                    <article
                      key={item.id}
                      className={`flex flex-col rounded-2xl overflow-hidden border transition-colors bg-slate-50/60 ${
                        isFocused
                          ? 'border-[#1D6BFF] ring-2 ring-[#1D6BFF]/20 bg-white'
                          : 'border-slate-200 hover:border-[#1D6BFF]/60 bg-white'
                      }`}
                    >
                      {safePhoto && (
                        <div className="aspect-[16/10] w-full overflow-hidden bg-slate-200 shrink-0">
                          <img
                            src={resolveMediaUrl(safePhoto)}
                            alt={(item.photoAlt || itemName).trim()}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}

                      <div className="flex-1 flex flex-col p-4 space-y-3">
                        <div className="space-y-1">
                          <h3 className="font-display text-base font-bold text-[#0F2342] leading-snug">
                            {itemName}
                          </h3>
                          {itemDesc && (
                            <p className="text-xs text-slate-600 leading-relaxed">{itemDesc}</p>
                          )}
                        </div>

                        <div className="space-y-1.5 text-xs text-slate-700">
                          {item.address && (
                            <p className="flex items-start gap-1.5">
                              <MapPin
                                className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${sec.accentClass}`}
                                aria-hidden="true"
                              />
                              <span>{item.address}</span>
                            </p>
                          )}
                          <p className="font-mono text-[11px] text-slate-500 tabular-nums pl-5">
                            {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)}
                          </p>
                        </div>

                        <div className="mt-auto pt-2 flex flex-wrap items-center gap-2 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => handleShowPlaceOnMap(item, sec.category)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F2342] hover:bg-[#17335E] px-3 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
                          >
                            <MapPin className="w-3.5 h-3.5 text-[#22D3EE]" aria-hidden="true" />
                            <span>{copy.showOnMap}</span>
                          </button>

                          {safeWebsite && (
                            <a
                              href={safeWebsite}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 hover:border-[#1D6BFF] bg-white px-3 py-2 text-xs font-semibold text-[#1D6BFF] transition-colors"
                            >
                              <span>{copy.visitWebsite}</span>
                              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                            </a>
                          )}
                        </div>

                        {(item.lastUpdated || item.source) && (
                          <p className="text-[11px] text-slate-400 leading-snug pt-0.5 break-words">
                            {item.lastUpdated && (
                              <span className="tabular-nums">
                                {copy.lastUpdatedLabel}: {item.lastUpdated}
                              </span>
                            )}
                            {item.lastUpdated && item.source ? ' · ' : ''}
                            {item.source ? (
                              <span>
                                {copy.sourceLabel}: {item.source}
                              </span>
                            ) : null}
                          </p>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}

      {/* Photo Gallery */}
      <section className="order-7 lg:order-none rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-[#0F2342]">{copy.photosHeading}</h2>
        {safePhotos.length === 0 ? (
          <p className="text-sm text-slate-500">{copy.noPhotos}</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {safePhotos.map((photo) => {
              const caption = getLocalizedText(
                language,
                photo.captionEn || '',
                photo.captionOm || '',
                photo.captionAm || ''
              );
              return (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setLightboxPhoto(photo)}
                  className="group text-left rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 hover:border-[#1D6BFF] transition-colors cursor-pointer"
                >
                  <div className="aspect-[16/10] w-full overflow-hidden bg-slate-200">
                    <img
                      src={resolveMediaUrl(photo.url)}
                      alt={caption || city.nameEn}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  {caption && (
                    <div className="p-3 text-xs font-medium text-slate-700">{caption}</div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Source & Verification Footer */}
      <footer className="order-8 lg:order-none flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-2xl bg-slate-50 border border-slate-200 px-5 py-3.5 text-xs text-slate-600">
        <div className="flex items-start sm:items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#1D6BFF] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
          <span>
            <strong className="text-[#0F2342]">{copy.sourceLabel}:</strong> {city.source}
          </span>
        </div>
        <div className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
          {copy.checkedDateLabel}: {city.lastCheckedDate}
        </div>
      </footer>

      {/* Bottom Links: Visit [City] (if https:// URL exists) & Go to the station */}
      {(onGoToStation || onCheckDepartures || isSafeExternalHttpsUrl(city.officialWebsiteUrl)) && (
        <div className="order-9 lg:order-none flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-between gap-4 rounded-2xl bg-[#0F2342] p-5 sm:p-6 text-white">
          <div className="space-y-1">
            <p className="font-display text-base sm:text-lg font-bold">{city.nameEn}</p>
            <p className="text-xs text-slate-300">{copy.infoOnlyNote}</p>
          </div>
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 w-full sm:w-auto">
            {(() => {
              const safeWebsite = isSafeExternalHttpsUrl(city.officialWebsiteUrl);
              if (!safeWebsite) return null;
              return (
                <a
                  href={safeWebsite}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#22D3EE] hover:bg-[#06B6D4] px-4 py-2.5 text-sm font-bold text-[#0F2342] transition-colors"
                >
                  <span className="truncate">{`${copy.visitCityPrefix}${city.nameEn}${copy.visitCitySuffix}`}</span>
                  <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                </a>
              );
            })()}
            {onGoToStation && (
              <button
                type="button"
                onClick={() => onGoToStation(city)}
                className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D6BFF] hover:bg-[#1558D6] px-4 py-2.5 text-sm font-bold text-white transition-colors cursor-pointer"
              >
                <span>{copy.goToStation}</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            )}
            {onCheckDepartures && (
              <button
                type="button"
                onClick={() => onCheckDepartures(city)}
                className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#22D3EE]/50 bg-white/10 hover:bg-white/20 px-4 py-2.5 text-sm font-bold text-white transition-colors cursor-pointer"
              >
                <span>{copy.checkDepartures}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Photo Lightbox */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="relative max-w-4xl w-full rounded-2xl overflow-hidden bg-[#0F2342] text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              aria-label="Close photo preview"
              className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 flex items-center justify-center text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={resolveMediaUrl(lightboxPhoto.url)}
              alt={lightboxPhoto.captionEn || city.nameEn}
              className="w-full max-h-[75vh] object-contain bg-black"
            />
            {(lightboxPhoto.captionEn || lightboxPhoto.captionOm || lightboxPhoto.captionAm) && (
              <div className="p-4 text-sm text-slate-100">
                {getLocalizedText(
                  language,
                  lightboxPhoto.captionEn || '',
                  lightboxPhoto.captionOm || '',
                  lightboxPhoto.captionAm || ''
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </article>
  );
};
