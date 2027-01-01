export type VehicleLevel =
  | 'level_1'
  | 'level_2'
  | 'level_3'
  | 'level_4';

export function normalizeVehicleCategory(value: unknown): string {
  const normalized = String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');

  const categories: Record<string, string> = {
    minibus: 'minibus',
    bus: 'bus',
    taxi: 'taxi',
    bajaj: 'bajaj',
    motorcycle: 'motorcycle',
    motorbike: 'motorcycle',
    truck: 'truck',
    car: 'car',
    privatecar: 'car',
    van: 'van',
  };

  return categories[normalized] ?? normalized;
}

export function normalizeVehicleLevelValue(
  value: unknown
): VehicleLevel | undefined {
  const normalized = String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

  const levels: Record<string, VehicleLevel> = {
    level_1: 'level_1',
    level_2: 'level_2',
    level_3: 'level_3',
    level_4: 'level_4',
  };

  return levels[normalized];
}
