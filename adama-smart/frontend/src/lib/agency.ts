import type { LanguageCode, StationSettings } from '../types';

export const DEFAULT_AGENCY_NAME_EN = 'Adama City Transport Agency';
export const DEFAULT_AGENCY_NAME_OM = 'Ejensii Geejjiba Magaalaa Adaamaa';
export const DEFAULT_AGENCY_NAME_AM = 'የአዳማ ከተማ ትራንስፖርት ኤጀንሲ';

export function getManagingAgencyName(
  settings?: Partial<StationSettings> | null,
  language: LanguageCode = 'en'
): string {
  const en = settings?.managingAgencyName?.trim() || DEFAULT_AGENCY_NAME_EN;
  const om = settings?.managingAgencyNameOm?.trim() || DEFAULT_AGENCY_NAME_OM;
  const am = settings?.managingAgencyNameAm?.trim() || DEFAULT_AGENCY_NAME_AM;
  if (language === 'om') return om;
  if (language === 'am') return am;
  return en;
}

export function getManagedByLabel(
  settings?: Partial<StationSettings> | null,
  language: LanguageCode = 'en'
): string {
  const agency = getManagingAgencyName(settings, language);
  if (language === 'om') return `Kan bulchamu: ${agency}`;
  if (language === 'am') return `የሚተዳደረው በ${agency}`;
  return `Managed by ${agency}`;
}

export function getIssuedByLabel(
  settings?: Partial<StationSettings> | null,
  language: LanguageCode = 'en'
): string {
  const agency = getManagingAgencyName(settings, language);
  if (language === 'om') return `Kan baase: ${agency}`;
  if (language === 'am') return `የተሰጠው በ${agency}`;
  return `Issued by ${agency}`;
}
