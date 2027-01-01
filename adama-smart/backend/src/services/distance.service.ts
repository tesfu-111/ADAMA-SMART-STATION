import type { RoadDistanceCalculationResult } from '../types/api';
import type { Route } from '../types/models';

export const ADAMA_STATION_COORDS = { lat: 8.5400, lng: 39.2700 };

export const ETHIOPIAN_HIGHWAY_CORRIDORS: Record<
  string,
  { lat: number; lng: number; roadDistanceKm: number; durationMin: number; notes: string }
> = {
  'addis ababa': { lat: 9.0192, lng: 38.7525, roadDistanceKm: 99, durationMin: 95, notes: 'Adama–Addis Ababa Expressway (A10 / E1)' },
  finfinnee: { lat: 9.0192, lng: 38.7525, roadDistanceKm: 99, durationMin: 95, notes: 'Adama–Addis Ababa Expressway (A10 / E1)' },
  bishoftu: { lat: 8.7523, lng: 38.9785, roadDistanceKm: 52, durationMin: 50, notes: 'Modjo–Bishoftu Highway Corridor' },
  modjo: { lat: 8.5868, lng: 39.1211, roadDistanceKm: 20, durationMin: 25, notes: 'Adama–Modjo Expressway Link' },
  mojo: { lat: 8.5868, lng: 39.1211, roadDistanceKm: 20, durationMin: 25, notes: 'Adama–Modjo Expressway Link' },
  asella: { lat: 7.9500, lng: 39.1333, roadDistanceKm: 76, durationMin: 90, notes: 'Adama–Dera–Iteya–Asella Arsi Highway' },
  assela: { lat: 7.9500, lng: 39.1333, roadDistanceKm: 76, durationMin: 90, notes: 'Adama–Dera–Iteya–Asella Arsi Highway' },
  ziway: { lat: 7.9347, lng: 38.7192, roadDistanceKm: 132, durationMin: 130, notes: 'Modjo–Meki–Ziway (Batu) Rift Valley Highway' },
  batu: { lat: 7.9347, lng: 38.7192, roadDistanceKm: 132, durationMin: 130, notes: 'Modjo–Meki–Batu (Ziway) Rift Valley Highway' },
  meki: { lat: 8.1517, lng: 38.8211, roadDistanceKm: 96, durationMin: 95, notes: 'Modjo–Koka–Meki Rift Valley Highway' },
  shashemene: { lat: 7.2000, lng: 38.6000, roadDistanceKm: 222, durationMin: 225, notes: 'Modjo–Ziway–Arsi Negele–Shashemene Highway' },
  hawassa: { lat: 7.0504, lng: 38.4955, roadDistanceKm: 247, durationMin: 245, notes: 'Modjo–Ziway–Shashemene–Hawassa Expressway Corridor' },
  'bale robe': { lat: 7.1167, lng: 40.0000, roadDistanceKm: 342, durationMin: 400, notes: 'Asella–Bekoji–Dodola–Bale Robe Mountain Highway' },
  robe: { lat: 7.1167, lng: 40.0000, roadDistanceKm: 342, durationMin: 400, notes: 'Asella–Bekoji–Dodola–Bale Robe Mountain Highway' },
  jimma: { lat: 7.6734, lng: 36.8344, roadDistanceKm: 446, durationMin: 465, notes: 'Adama–Addis Ababa–Weliso–Wolkite–Jimma Highway' },
  metehara: { lat: 8.9025, lng: 39.9194, roadDistanceKm: 94, durationMin: 90, notes: 'Adama–Welenchiti–Metehara Awash Highway' },
  awash: { lat: 8.9833, lng: 40.1667, roadDistanceKm: 126, durationMin: 125, notes: 'Adama–Metehara–Awash Arba Highway' },
  chiro: { lat: 9.0706, lng: 40.8650, roadDistanceKm: 226, durationMin: 240, notes: 'Adama–Awash–Meiso–Chiro Eastern Highway' },
  harar: { lat: 9.3139, lng: 42.1182, roadDistanceKm: 422, durationMin: 420, notes: 'Adama–Awash–Chiro–Harar Trunk Highway' },
  'dire dawa': { lat: 9.5931, lng: 41.8661, roadDistanceKm: 356, durationMin: 350, notes: 'Adama–Awash–Mieso–Dire Dawa Trunk Highway' },
  ambo: { lat: 8.9833, lng: 37.8500, roadDistanceKm: 214, durationMin: 220, notes: 'Adama–Addis Ababa–Holeta–Ambo Highway' },
  nekemte: { lat: 9.0833, lng: 36.5500, roadDistanceKm: 418, durationMin: 430, notes: 'Adama–Addis Ababa–Ambo–Nekemte Western Highway' },
  dilla: { lat: 6.4100, lng: 38.3100, roadDistanceKm: 334, durationMin: 340, notes: 'Adama–Hawassa–Yirgalem–Dilla Southern Highway' },
  'wolaita sodo': { lat: 6.8600, lng: 37.7600, roadDistanceKm: 368, durationMin: 375, notes: 'Adama–Shashemene–Alaba–Wolaita Sodo Highway' },
  'bahir dar': { lat: 11.5742, lng: 37.3614, roadDistanceKm: 584, durationMin: 590, notes: 'Adama–Addis Ababa–Debre Markos–Bahir Dar Highway' },
};

export async function calculateRoadRouteDistance(
  destinationName: string,
  latInput?: number,
  lngInput?: number,
  existingRoutes: Route[] = []
): Promise<RoadDistanceCalculationResult> {
  const cleanDest = destinationName.trim();
  const key = cleanDest.toLowerCase();
  const knownCorridor = ETHIOPIAN_HIGHWAY_CORRIDORS[key];
  const matchedExisting = existingRoutes.find((r) => r.destination.toLowerCase() === key);

  let targetLat = Number.isFinite(Number(latInput)) ? Number(latInput) : knownCorridor?.lat ?? matchedExisting?.lat;
  let targetLng = Number.isFinite(Number(lngInput)) ? Number(lngInput) : knownCorridor?.lng ?? matchedExisting?.lng;

  if ((targetLat === undefined || targetLng === undefined) && cleanDest) {
    try {
      const geoCtrl = new AbortController();
      const geoTimer = setTimeout(() => geoCtrl.abort(), 3500);
      const geoRes = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=et&q=${encodeURIComponent(cleanDest)}`,
        {
          headers: { 'User-Agent': 'AdamaSmartStation/1.0' },
          signal: geoCtrl.signal,
        }
      );
      clearTimeout(geoTimer);
      if (geoRes.ok) {
        const hits = (await geoRes.json()) as Array<{ lat?: string; lon?: string }>;
        if (hits[0]?.lat && hits[0]?.lon) {
          targetLat = Number(hits[0].lat);
          targetLng = Number(hits[0].lon);
        }
      }
    } catch {
      // Fall through to corridor lookup if offline
    }
  }

  if (targetLat !== undefined && targetLng !== undefined && Number.isFinite(targetLat) && Number.isFinite(targetLng)) {
    try {
      const osrmCtrl = new AbortController();
      const osrmTimer = setTimeout(() => osrmCtrl.abort(), 4000);
      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${ADAMA_STATION_COORDS.lng},${ADAMA_STATION_COORDS.lat};${targetLng},${targetLat}?overview=false`;
      const osrmRes = await fetch(osrmUrl, { signal: osrmCtrl.signal });
      clearTimeout(osrmTimer);
      if (osrmRes.ok) {
        const osrmJson = (await osrmRes.json()) as {
          code?: string;
          routes?: Array<{ distance?: number; duration?: number }>;
        };
        const routeHit = osrmJson.routes?.[0];
        if (osrmJson.code === 'Ok' && routeHit?.distance && routeHit.distance > 0) {
          return {
            origin: 'Adama Smart Station',
            destination: cleanDest,
            distanceKm: Math.round((routeHit.distance / 1000) * 10) / 10,
            estimatedDurationMin: Math.max(20, Math.round((routeHit.duration || 3600) / 60)),
            source: 'OSRM Live Driving Road Route (OpenStreetMap)',
            calculationMethod: 'osrm_driving_route',
            lat: targetLat,
            lng: targetLng,
            notes: knownCorridor?.notes || `Actual driving road path from Adama Smart Station to ${cleanDest}.`,
          };
        }
      }
    } catch {
      // Fall through to verified ERA road corridor table if OSRM is unreachable
    }
  }

  if (knownCorridor) {
    return {
      origin: 'Adama Smart Station',
      destination: cleanDest,
      distanceKm: knownCorridor.roadDistanceKm,
      estimatedDurationMin: knownCorridor.durationMin,
      source: 'Ethiopian Roads Authority (ERA) Highway Corridor Table',
      calculationMethod: 'ethiopian_highway_corridor_verified',
      lat: knownCorridor.lat,
      lng: knownCorridor.lng,
      notes: knownCorridor.notes,
    };
  }

  throw new Error(
    `Unable to fetch live driving road route for "${cleanDest}" right now. Enter verified road kilometers manually or provide destination coordinates.`
  );
}
