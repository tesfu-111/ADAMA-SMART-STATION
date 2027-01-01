import crypto from 'crypto';
import type { ParcelPriceEstimateResponse } from '../types/api';
import type { StationDatabase, StoredParcelShipment, StoredUser } from '../types/database';
import type { ParcelServiceType, ParcelShipment, ParcelSize } from '../types/models';

export function normalizePhoneDigits(phone: string): string {
  const digits = String(phone || '').replace(/[^0-9]/g, '');
  if (digits.length >= 9) return digits.slice(-9);
  return digits;
}

export function sanitizeParcel(parcel: StoredParcelShipment): ParcelShipment {
  const { recipientOtpHash: _otpHash, ...safe } = parcel;
  return safe;
}

export function extractParcelCode(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (trimmed.toUpperCase().startsWith('ADAMA-PARCEL|')) {
    const parts = trimmed.split('|');
    return (parts[1] || '').trim().toUpperCase();
  }
  return trimmed.toUpperCase();
}

export function computeParcelPrice(
  db: StationDatabase,
  destinationCity: string,
  size: ParcelSize,
  weightKg: number,
  serviceType: ParcelServiceType
): ParcelPriceEstimateResponse {
  const rule =
    db.parcelPricingRules.find(
      (r) => r.active && r.destinationCity.toLowerCase() === destinationCity.trim().toLowerCase()
    ) || db.parcelPricingRules[0];
  const safeWeight = Math.max(0.2, Math.min(500, Number(weightKg) || 1));
  const sizeMultiplier = rule?.sizeMultipliers?.[size] || 1;
  const expressMultiplier = serviceType === 'Express' ? rule?.expressMultiplier || 1.45 : 1;
  const baseFeeEtb = rule?.baseFeeEtb || 180;
  const perKgEtb = rule?.perKgEtb || 35;
  const weightChargeEtb = Math.round(safeWeight * perKgEtb);
  const rawTotal = (baseFeeEtb + weightChargeEtb) * sizeMultiplier * expressMultiplier;
  const totalEtb = Math.max(50, Math.round(rawTotal / 5) * 5);
  return {
    destinationCity: rule?.destinationCity || destinationCity,
    stationName: rule?.stationName || `${destinationCity} Bus Terminal`,
    baseFeeEtb,
    weightChargeEtb,
    sizeMultiplier,
    expressMultiplier,
    totalEtb,
    estimatedTransitHours:
      serviceType === 'Express'
        ? rule?.estimatedTransitHoursExpress || 3
        : rule?.estimatedTransitHoursStandard || 5,
  };
}

export function isEmployeeAuthorizedForParcel(user: StoredUser, parcel: StoredParcelShipment): boolean {
  if (user.role === 'super_admin' || user.role === 'station_admin') return true;
  if (user.role !== 'station_employee') return false;
  const city = (user.stationCity || '').trim().toLowerCase();
  if (!city || city === 'all stations' || city === 'all') return true;
  return city === 'adama' || parcel.destinationCity.toLowerCase() === city;
}

export function isActorAuthorizedForParcel(user: StoredUser, parcel: StoredParcelShipment): boolean {
  if (user.role === 'station_admin' || user.role === 'super_admin') return true;
  if (user.role === 'station_employee') return isEmployeeAuthorizedForParcel(user, parcel);
  if (user.role === 'company_admin') return !parcel.companyId || parcel.companyId === user.companyId;
  if (user.role === 'driver') return parcel.driverId === user.driverId || parcel.companyId === user.companyId;
  const userPhone = normalizePhoneDigits(user.phone);
  const recPhone = normalizePhoneDigits(parcel.recipientPhone);
  return (
    parcel.senderUserId === user.id ||
    parcel.recipientUserId === user.id ||
    (Boolean(userPhone) && userPhone === recPhone)
  );
}

export function notifyParcelStakeholders(
  db: StationDatabase,
  parcel: StoredParcelShipment,
  title: string,
  message: string
): void {
  const nowIso = new Date().toISOString();
  const recipientUser =
    (parcel.recipientUserId ? db.users.find((u) => u.id === parcel.recipientUserId) : undefined) ||
    db.users.find(
      (u) =>
        normalizePhoneDigits(u.phone) &&
        normalizePhoneDigits(u.phone) === normalizePhoneDigits(parcel.recipientPhone)
    );

  const targetUserIds = new Set<string>();
  if (parcel.senderUserId) targetUserIds.add(parcel.senderUserId);
  if (recipientUser) targetUserIds.add(recipientUser.id);

  for (const uid of targetUserIds) {
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: uid,
      title,
      message,
      category: 'Parcel',
      parcelId: parcel.id,
      trackingNumber: parcel.trackingNumber,
      read: false,
      createdAt: nowIso,
    });
  }
  if (db.notifications.length > 500) {
    db.notifications.length = 500;
  }
}
