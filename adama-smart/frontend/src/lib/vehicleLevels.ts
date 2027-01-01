import type { LanguageCode, StationSettings, VehicleCategory, VehicleLevel, VehicleLevelNameMap } from '../types';

export const VEHICLE_CATEGORY_OPTIONS: VehicleCategory[] = ['Minibus', 'Bus'];
export const VEHICLE_LEVEL_OPTIONS: VehicleLevel[] = [1, 2, 3];

export const DEFAULT_VEHICLE_LEVEL_NAMES: VehicleLevelNameMap = {
  1: { en: 'Level 1', om: 'Sadarkaa 1', am: 'ደረጃ 1' },
  2: { en: 'Level 2', om: 'Sadarkaa 2', am: 'ደረጃ 2' },
  3: { en: 'Level 3', om: 'Sadarkaa 3', am: 'ደረጃ 3' },
};

export function normalizeVehicleCategory(rawType?: string | null): VehicleCategory {
  const cleaned = String(rawType || '').trim().toLowerCase();
  if (cleaned === 'minibus') return 'Minibus';
  return 'Bus';
}

export function normalizeVehicleLevelValue(value: unknown): VehicleLevel | undefined {
  if (value === 1 || value === 2 || value === 3) return value;
  const cleaned = String(value ?? '')
    .trim()
    .replace(/^(level|sadarkaa|ደረጃ)\s*/i, '');
  if (cleaned === '1') return 1;
  if (cleaned === '2') return 2;
  if (cleaned === '3') return 3;
  return undefined;
}

export function resolveVehicleLevelNames(
  settings?: Partial<StationSettings> | null
): VehicleLevelNameMap {
  const custom = settings?.vehicleLevelNames;
  const pick = (lvl: VehicleLevel) => ({
    en: custom?.[lvl]?.en?.trim() || DEFAULT_VEHICLE_LEVEL_NAMES[lvl].en,
    om: custom?.[lvl]?.om?.trim() || DEFAULT_VEHICLE_LEVEL_NAMES[lvl].om,
    am: custom?.[lvl]?.am?.trim() || DEFAULT_VEHICLE_LEVEL_NAMES[lvl].am,
  });
  return {
    1: pick(1),
    2: pick(2),
    3: pick(3),
  };
}

export function getVehicleLevelLabel(
  level?: VehicleLevel | number | null,
  settings?: Partial<StationSettings> | null,
  language: LanguageCode = 'en'
): string {
  const normalized = normalizeVehicleLevelValue(level);
  if (!normalized) return '';
  const names = resolveVehicleLevelNames(settings);
  const entry = names[normalized];
  if (language === 'om') return entry.om;
  if (language === 'am') return entry.am;
  return entry.en;
}

export function getVehicleTypeLabel(
  rawType?: string | null,
  language: LanguageCode = 'en'
): string {
  const category = normalizeVehicleCategory(rawType);
  if (category === 'Minibus') {
    if (language === 'om') return 'Minibaasii';
    if (language === 'am') return 'ሚኒባስ';
    return 'Minibus';
  }
  if (language === 'om') return 'Baasii';
  if (language === 'am') return 'ባስ';
  return 'Bus';
}

export function formatVehicleTypeAndLevel(
  rawType?: string | null,
  level?: VehicleLevel | number | null,
  settings?: Partial<StationSettings> | null,
  language: LanguageCode = 'en'
): string {
  const typeLabel = getVehicleTypeLabel(rawType, language);
  const levelLabel = getVehicleLevelLabel(level, settings, language);
  return levelLabel ? `${typeLabel} · ${levelLabel}` : typeLabel;
}

export function getRoleDisplayLabel(role: string, language: LanguageCode = 'en'): string {
  const map: Record<string, { en: string; om: string; am: string }> = {
    super_admin: { en: 'Super Administrator', om: 'Bulchaa Olaanaa', am: 'ዋና አስተዳዳሪ' },
    station_admin: { en: 'Station Administrator', om: 'Bulchaa Buufataa', am: 'የጣቢያ አስተዳዳሪ' },
    station_employee: { en: 'Station Employee', om: 'Hojjetaa Buufataa', am: 'የጣቢያ ሰራተኛ' },
    company_admin: { en: 'Company Admin', om: 'Bulchaa Dhaabbataa', am: 'የድርጅት አስተዳዳሪ' },
    city_police: { en: 'City Police', om: 'Poolisii Magaalaa', am: 'የከተማ ፖሊስ' },
    traffic_police: { en: 'Traffic Police', om: 'Poolisii Tiraafikaa', am: 'የትራፊክ ፖሊስ' },
    driver: { en: 'Driver', om: 'Konkolaachisaa', am: 'አሽከርካሪ' },
    passenger: { en: 'Passenger', om: 'Imalaa', am: 'ተሳፋሪ' },
  };
  const found = map[role];
  if (!found) return role.replace(/_/g, ' ');
  if (language === 'om') return found.om;
  if (language === 'am') return found.am;
  return found.en;
}
