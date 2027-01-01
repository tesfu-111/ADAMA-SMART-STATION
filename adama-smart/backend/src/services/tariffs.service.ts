import type { Tariff, TariffServiceType, VehicleLevel } from '../types/models';

export function findMatchingTariff(
  tariffs: Tariff[],
  routeId: string,
  vehicleType: string,
  vehicleLevel?: VehicleLevel,
  serviceType?: TariffServiceType
): Tariff | undefined {
  const byRoute = tariffs.filter((t) => t.routeId === routeId);
  if (byRoute.length === 0) return undefined;
  const byType = byRoute.filter((t) => t.vehicleType === vehicleType);
  const candidates = byType.length > 0 ? byType : byRoute;
  const byService = serviceType
    ? candidates.filter((t) => (t.serviceType || 'Standard') === serviceType)
    : candidates;
  const servicePool = byService.length > 0 ? byService : candidates;

  if (vehicleType === 'Minibus' && vehicleLevel) {
    const exactLevel = servicePool.find((t) => t.vehicleLevel === vehicleLevel);
    if (exactLevel) return exactLevel;
    const anyServiceLevel = candidates.find((t) => t.vehicleLevel === vehicleLevel);
    if (anyServiceLevel) return anyServiceLevel;
  }
  return servicePool[0] || candidates[0];
}
