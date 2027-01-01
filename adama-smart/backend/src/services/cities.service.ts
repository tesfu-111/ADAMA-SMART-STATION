import type {
  CityMayorRecord,
  CityPhoto,
  CityRecord,
  CityRouteRecord,
  CityRouteVehicleType,
  CityStatus,
  MayorDegreeLevel,
  MayorEducationEntry,
} from '../types/models';

export const VALID_DEGREE_LEVELS: ReadonlyArray<MayorDegreeLevel> = [
  "Bachelor's",
  "Master's",
  'PhD',
];

export const VALID_CITY_STATUSES: ReadonlyArray<CityStatus> = ['Draft', 'Published', 'Hidden'];

export const VALID_VEHICLE_TYPES: ReadonlyArray<CityRouteVehicleType> = [
  'Minibus',
  'Midi-Bus',
  'Bus',
  'Coach Bus',
];

export const DEFAULT_SOURCE =
  'Central Statistical Agency of Ethiopia (CSA) & Oromia Regional Government';

export const DEFAULT_CHECKED_DATE = '2025-12-01';

export function cleanText(raw: unknown, maxLen = 400): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, ' ')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function isSafePhotoUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/assets/') || trimmed.startsWith('/api/public/city-media/')) return true;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeHttpsUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' && Boolean(u.hostname);
  } catch {
    return false;
  }
}

export function detectImageExtensionByMagicBytes(
  buf: Buffer
): { ext: 'jpg' | 'png' | 'webp'; mime: string } | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

export function formatMayorSummary(mayor?: CityMayorRecord): string {
  if (!mayor || (!mayor.fullNameEn && !mayor.fullNameOm && !mayor.fullNameAm)) {
    return 'None';
  }
  const name = mayor.fullNameEn || mayor.fullNameOm || mayor.fullNameAm;
  const parts = [name];
  if (mayor.title) parts.push(mayor.title);
  if (mayor.termStartYear) parts.push(`since ${mayor.termStartYear}`);
  if (!mayor.visible) parts.push('Hidden');
  return parts.join(' · ');
}

export function hasMayorChanged(prev?: CityMayorRecord, next?: CityMayorRecord): boolean {
  const norm = (m?: CityMayorRecord) =>
    JSON.stringify({
      en: m?.fullNameEn || '',
      om: m?.fullNameOm || '',
      am: m?.fullNameAm || '',
      title: m?.title || '',
      photoUrl: m?.photoUrl || '',
      photoAlt: m?.photoAlt || '',
      education: (m?.education || []).map((e) => ({
        d: e.degreeLevel,
        f: e.fieldOfStudy,
        i: e.institution,
      })),
      placeOfBirth: m?.placeOfBirth || '',
      age: m?.age ?? null,
      termStartYear: m?.termStartYear ?? null,
      note: m?.note || '',
      source: m?.source || '',
      lastCheckedDate: m?.lastCheckedDate || '',
      visible: m?.visible !== false,
    });
  return norm(prev) !== norm(next);
}

export interface MayorValidationResult {
  error?: string;
  mayor?: CityMayorRecord;
}

export function validateMayorPayload(raw: unknown): MayorValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { mayor: undefined };
  }
  const m = raw as Record<string, unknown>;
  const fullNameEn = cleanText(m.fullNameEn, 120);
  const fullNameOm = cleanText(m.fullNameOm, 120);
  const fullNameAm = cleanText(m.fullNameAm, 120);
  const title = cleanText(m.title, 80);
  const photoUrl = cleanText(m.photoUrl, 400);
  const photoAlt = cleanText(m.photoAlt, 180);
  const placeOfBirth = cleanText(m.placeOfBirth, 140);
  const note = cleanText(m.note, 500);
  const source = cleanText(m.source, 220);
  const lastCheckedDate = cleanText(m.lastCheckedDate, 20);
  const visible = m.visible !== false;
  const permissionConfirmed = Boolean(m.permissionConfirmed);

  if (photoUrl) {
    const allowedMayorUrl =
      photoUrl.startsWith('/api/public/city-media/') ||
      photoUrl.startsWith('/assets/') ||
      isSafeHttpsUrl(photoUrl);
    if (!allowedMayorUrl) {
      return {
        error: 'Mayor photo URL must be an uploaded photo, /assets/ path, or https:// link.',
      };
    }
    if (!photoAlt) {
      return { error: 'Alt text is required when a mayor photo is attached.' };
    }
  }

  let age: number | undefined;
  if (m.age !== undefined && m.age !== null && String(m.age).trim() !== '') {
    const parsedAge = Number(m.age);
    if (!Number.isFinite(parsedAge) || !Number.isInteger(parsedAge) || parsedAge < 18 || parsedAge > 120) {
      return { error: 'Mayor age must be a whole number between 18 and 120.' };
    }
    age = parsedAge;
  }

  let termStartYear: number | undefined;
  if (
    m.termStartYear !== undefined &&
    m.termStartYear !== null &&
    String(m.termStartYear).trim() !== ''
  ) {
    const yr = Number(m.termStartYear);
    if (
      !Number.isFinite(yr) ||
      !Number.isInteger(yr) ||
      yr < 1900 ||
      yr > new Date().getFullYear() + 1
    ) {
      return { error: 'Mayor term start year must be a valid year.' };
    }
    termStartYear = yr;
  }

  const education: MayorEducationEntry[] = [];
  if (Array.isArray(m.education)) {
    for (const row of m.education.slice(0, 10)) {
      if (!row || typeof row !== 'object') continue;
      const e = row as Record<string, unknown>;
      const fieldOfStudy = cleanText(e.fieldOfStudy, 120);
      const institution = cleanText(e.institution, 160);
      const degRaw = cleanText(e.degreeLevel, 30);
      if (!fieldOfStudy && !institution) continue;
      if (!VALID_DEGREE_LEVELS.includes(degRaw as MayorDegreeLevel)) {
        return {
          error: "Each education entry degree level must be Bachelor's, Master's, or PhD.",
        };
      }
      education.push({
        id: cleanText(e.id, 40) || `edu-${Date.now()}-${education.length}`,
        degreeLevel: degRaw as MayorDegreeLevel,
        fieldOfStudy,
        institution,
      });
    }
  }

  const hasAnyContent = Boolean(
    fullNameEn ||
      fullNameOm ||
      fullNameAm ||
      photoUrl ||
      note ||
      placeOfBirth ||
      age !== undefined ||
      education.length > 0
  );
  if (!hasAnyContent) {
    return { mayor: undefined };
  }

  return {
    mayor: {
      fullNameEn,
      fullNameOm,
      fullNameAm,
      title,
      photoUrl: photoUrl || undefined,
      photoAlt: photoAlt || undefined,
      education: education.length > 0 ? education : undefined,
      placeOfBirth: placeOfBirth || undefined,
      age,
      termStartYear,
      note: note || undefined,
      source,
      lastCheckedDate,
      visible,
      permissionConfirmed: photoUrl ? permissionConfirmed : undefined,
    },
  };
}

export function toCitySlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export interface CityValidationResult {
  error?: string;
  data?: Omit<CityRecord, 'id' | 'updatedAt' | 'updatedByName'>;
}

export function validateCityPayload(raw: unknown, existingSlug?: string): CityValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { error: 'Invalid city data submitted.' };
  }
  const input = raw as Record<string, unknown>;
  const nameEn = cleanText(input.nameEn, 80);
  const nameOm = cleanText(input.nameOm, 80);
  const nameAm = cleanText(input.nameAm, 80);
  if (!nameEn || !nameOm || !nameAm) {
    return { error: 'City name in English, Afaan Oromo, and Amharic is required.' };
  }

  const slug = toCitySlug(cleanText(input.slug, 80) || existingSlug || nameEn);
  if (!slug) {
    return { error: 'Could not generate a valid city URL slug.' };
  }

  const region = cleanText(input.region, 80) || 'Oromia';
  const zone = cleanText(input.zone, 80);
  if (!zone) {
    return { error: 'Zone or sub-region is required.' };
  }

  const yearFounded = Number(input.yearFounded);
  if (!Number.isFinite(yearFounded) || !Number.isInteger(yearFounded) || yearFounded < 500 || yearFounded > new Date().getFullYear()) {
    return { error: 'Year founded must be a valid whole year.' };
  }

  const population = Number(input.population);
  if (!Number.isFinite(population) || population < 0 || population > 50_000_000) {
    return { error: 'Population must be a valid non-negative number.' };
  }

  const populationYear = Number(input.populationYear);
  if (!Number.isFinite(populationYear) || !Number.isInteger(populationYear) || populationYear < 1900 || populationYear > new Date().getFullYear() + 1) {
    return { error: 'Population year must be a valid year.' };
  }

  const elevationM = Number(input.elevationM);
  if (!Number.isFinite(elevationM) || elevationM < -200 || elevationM > 5000) {
    return { error: 'Elevation (meters) must be a valid number.' };
  }

  const areaKm2Raw = input.areaKm2;
  let areaKm2: number | undefined;
  if (areaKm2Raw !== undefined && areaKm2Raw !== null && String(areaKm2Raw).trim() !== '') {
    const parsedArea = Number(areaKm2Raw);
    if (!Number.isFinite(parsedArea) || parsedArea < 0 || parsedArea > 100_000) {
      return { error: 'Area (km²) must be a valid positive number.' };
    }
    areaKm2 = parsedArea;
  }

  const latitude = Number(input.latitude);
  const longitude = Number(input.longitude);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    return { error: 'City latitude must be between -90 and 90.' };
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return { error: 'City longitude must be between -180 and 180.' };
  }

  const stationInput = (input.station && typeof input.station === 'object'
    ? input.station
    : {}) as Record<string, unknown>;
  const stationName = cleanText(stationInput.name, 120) || `${nameEn} Bus Station`;
  const stationLat = Number(stationInput.latitude ?? latitude);
  const stationLng = Number(stationInput.longitude ?? longitude);
  if (!Number.isFinite(stationLat) || stationLat < -90 || stationLat > 90) {
    return { error: 'Station latitude must be between -90 and 90.' };
  }
  if (!Number.isFinite(stationLng) || stationLng < -180 || stationLng > 180) {
    return { error: 'Station longitude must be between -180 and 180.' };
  }

  const statusRaw = cleanText(input.status, 20);
  const status: CityStatus = VALID_CITY_STATUSES.includes(statusRaw as CityStatus)
    ? (statusRaw as CityStatus)
    : 'Draft';

  const notablePlacesRaw = Array.isArray(input.notablePlaces)
    ? input.notablePlaces
    : typeof input.notablePlaces === 'string'
    ? input.notablePlaces.split('\n')
    : [];
  const notablePlaces = notablePlacesRaw
    .map((p) => cleanText(p, 120))
    .filter(Boolean)
    .slice(0, 20);

  const photosRaw = Array.isArray(input.photos) ? input.photos : [];
  const photos: CityPhoto[] = [];
  for (const item of photosRaw.slice(0, 12)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const url = cleanText(rec.url, 500);
    if (!isSafePhotoUrl(url)) {
      return { error: 'Every photo URL must start with https://, http://, or /assets/.' };
    }
    photos.push({
      id: cleanText(rec.id, 40) || `ph-${Date.now()}-${photos.length}`,
      url,
      captionEn: cleanText(rec.captionEn, 160),
      captionOm: cleanText(rec.captionOm, 160),
      captionAm: cleanText(rec.captionAm, 160),
    });
  }

  const officialWebsiteRaw = cleanText(input.officialWebsiteUrl, 400);
  if (status === 'Published' && !officialWebsiteRaw) {
    return {
      error: 'Official website address (starting with https://) is required when a city is published.',
    };
  }
  if (officialWebsiteRaw && !isSafeHttpsUrl(officialWebsiteRaw)) {
    return { error: 'Official city website address must start with https://.' };
  }

  const mayorCheck = validateMayorPayload(input.mayor);
  if (mayorCheck.error) {
    return { error: mayorCheck.error };
  }
  const mayor = mayorCheck.mayor;

  return {
    data: {
      slug,
      nameEn,
      nameOm,
      nameAm,
      region,
      zone,
      shortDescriptionEn: cleanText(input.shortDescriptionEn, 400),
      shortDescriptionOm: cleanText(input.shortDescriptionOm, 400),
      shortDescriptionAm: cleanText(input.shortDescriptionAm, 400),
      historyEn: cleanText(input.historyEn, 2000),
      historyOm: cleanText(input.historyOm, 2000),
      historyAm: cleanText(input.historyAm, 2000),
      yearFounded,
      population: Math.round(population),
      populationYear,
      elevationM: Math.round(elevationM),
      areaKm2,
      mainEconomyEn: cleanText(input.mainEconomyEn, 400),
      mainEconomyOm: cleanText(input.mainEconomyOm, 400),
      mainEconomyAm: cleanText(input.mainEconomyAm, 400),
      notablePlaces,
      latitude,
      longitude,
      photos,
      station: {
        name: stationName,
        address: cleanText(stationInput.address, 220),
        latitude: stationLat,
        longitude: stationLng,
        openingHours: cleanText(stationInput.openingHours, 100) || '05:00 – 21:00 EAT (Daily)',
        phone: cleanText(stationInput.phone, 40),
      },
      officialWebsiteUrl: officialWebsiteRaw || undefined,
      mayor,
      status,
      source: cleanText(input.source, 220) || DEFAULT_SOURCE,
      lastCheckedDate: cleanText(input.lastCheckedDate, 20) || new Date().toISOString().slice(0, 10),
    },
  };
}

export interface RouteValidationResult {
  error?: string;
  data?: Omit<CityRouteRecord, 'id' | 'destinationCityId' | 'destinationCityName' | 'updatedAt' | 'updatedByName'>;
}

export function validateCityRoutePayload(raw: unknown): RouteValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { error: 'Invalid route data submitted.' };
  }
  const input = raw as Record<string, unknown>;
  const originCity = cleanText(input.originCity, 80);
  if (!originCity) {
    return { error: 'Origin city/station is required.' };
  }
  const distanceKm = Number(input.distanceKm);
  if (!Number.isFinite(distanceKm) || distanceKm <= 0 || distanceKm > 5000) {
    return { error: 'Road distance (km) must be greater than 0.' };
  }
  const officialFareEtb = Number(input.officialFareEtb);
  if (!Number.isFinite(officialFareEtb) || officialFareEtb <= 0 || officialFareEtb > 100_000) {
    return { error: 'Official fare (ETB) must be greater than 0.' };
  }
  const travelTimeMin = Number(input.travelTimeMin);
  if (!Number.isFinite(travelTimeMin) || travelTimeMin <= 0 || travelTimeMin > 3000) {
    return { error: 'Travel time (minutes) must be greater than 0.' };
  }
  const vtRaw = cleanText(input.vehicleType, 30);
  const vehicleType: CityRouteVehicleType = VALID_VEHICLE_TYPES.includes(vtRaw as CityRouteVehicleType)
    ? (vtRaw as CityRouteVehicleType)
    : 'Minibus';
  const status = input.status === 'Paused' ? 'Paused' : 'Active';

  return {
    data: {
      originCity,
      distanceKm: Math.round(distanceKm * 10) / 10,
      officialFareEtb: Math.round(officialFareEtb),
      travelTimeMin: Math.round(travelTimeMin),
      vehicleType,
      status,
    },
  };
}
