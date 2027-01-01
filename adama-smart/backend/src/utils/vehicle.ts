import type { TransportCompany, Vehicle, VehicleLevel } from '../types/models';

export function intervalsOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  const s1 = new Date(aStart).getTime();
  const e1 = new Date(aEnd).getTime();
  const s2 = new Date(bStart).getTime();
  const e2 = new Date(bEnd).getTime();
  return s1 < e2 && s2 < e1;
}

export function normalizePlate(plate: string): string {
  return plate.replace(/[^A-Z0-9]/gi, '').toUpperCase();
}

export function normalizeVehicleLevel(value: unknown, vehicleType?: string): VehicleLevel | undefined {
  if (vehicleType && vehicleType !== 'Minibus') return undefined;
  if (value === 1 || value === 2 || value === 3) return value;
  const cleaned = String(value ?? '')
    .trim()
    .replace(/^level\s*/i, '');
  if (cleaned === '1') return 1;
  if (cleaned === '2') return 2;
  if (cleaned === '3') return 3;
  return undefined;
}

export function formatPublicVehicleRef(vehicle?: Pick<Vehicle, 'id' | 'registrationNumber' | 'vehicleType'>, company?: Pick<TransportCompany, 'code'>): string {
  if (!vehicle) return 'UNIT-TBD';
  const compCode = company?.code || 'ADM';
  const typeCode = vehicle.vehicleType === 'Minibus' ? 'MINI' : vehicle.vehicleType === 'Mid-Bus' ? 'MID' : 'BUS';
  const suffix = vehicle.registrationNumber.replace(/[^A-Z0-9]/gi, '').slice(-4).toUpperCase() || vehicle.id.slice(-4).toUpperCase();
  return `${compCode}-${typeCode}-${suffix}`;
}
