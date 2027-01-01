import crypto from 'crypto';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { CITY_MEDIA_DIR } from '../config/paths';
import { getDb, saveDb } from '../database';
import type { AuthedRequest } from '../middleware/auth';
import { appendAudit } from '../services/audit.service';
import {
  cleanText,
  detectImageExtensionByMagicBytes,
  formatMayorSummary,
  hasMayorChanged,
  isSafePhotoUrl,
  toCitySlug,
  validateCityPayload,
  validateCityRoutePayload,
  validateMayorPayload,
} from '../services/cities.service';
import type { StationDatabase } from '../types/database';
import type { CityPhoto } from '../types/models';

const CITY_MEDIA_URL_PATTERN = /^\/api\/public\/city-media\/([a-z0-9-]+\.(?:jpg|png|webp))$/i;

function setNoStoreHeaders(res: Response) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

function collectCityMediaUrls(city: {
  photos?: Array<{ url?: string }>;
  mayor?: { photoUrl?: string };
  mayorHistory?: Array<{ photoUrl?: string }>;
}): string[] {
  const urls: string[] = [];
  for (const photo of city.photos || []) {
    if (photo?.url) urls.push(photo.url);
  }
  if (city.mayor?.photoUrl) urls.push(city.mayor.photoUrl);
  for (const prev of city.mayorHistory || []) {
    if (prev?.photoUrl) urls.push(prev.photoUrl);
  }
  return urls;
}

function isMediaUrlStillReferenced(db: StationDatabase, targetUrl: string): boolean {
  const normalized = targetUrl.trim();
  if (!normalized) return false;
  for (const city of db.cities || []) {
    if (collectCityMediaUrls(city).some((u) => u.trim() === normalized)) {
      return true;
    }
  }
  return false;
}

function deleteCityMediaFileIfUnused(db: StationDatabase, rawUrl?: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  const match = CITY_MEDIA_URL_PATTERN.exec(trimmed);
  if (!match) return false;
  if (isMediaUrlStillReferenced(db, trimmed)) return false;

  const baseDir = path.resolve(CITY_MEDIA_DIR);
  const safeName = path.basename(match[1]);
  const targetPath = path.resolve(baseDir, safeName);
  if (!targetPath.startsWith(baseDir + path.sep)) return false;

  try {
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
      return true;
    }
  } catch {
    // ignore unlink failure after DB update to avoid breaking request
  }
  return false;
}

export function listPublicCities(_req: Request, res: Response) {
  setNoStoreHeaders(res);
  const db = getDb();
  const publishedCities = (db.cities || [])
    .filter((c) => c.status === 'Published')
    .sort((a, b) => a.nameEn.localeCompare(b.nameEn))
    .map((city) => {
      const activeRouteCount = (db.cityRoutes || []).filter(
        (r) => r.destinationCityId === city.id && r.status === 'Active'
      ).length;
      return {
        ...city,
        activeRouteCount,
      };
    });
  res.json({ cities: publishedCities });
}

export function getPublicCity(req: Request, res: Response) {
  setNoStoreHeaders(res);
  const db = getDb();
  const slug = String(req.params.slug || '').trim().toLowerCase();
  const city = (db.cities || []).find(
    (c) => c.status === 'Published' && (c.slug.toLowerCase() === slug || c.id === slug)
  );
  if (!city) {
    res.status(404).json({ error: 'City not found or not published.' });
    return;
  }
  const routes = (db.cityRoutes || []).filter(
    (r) => r.destinationCityId === city.id && r.status === 'Active'
  );
  res.json({ city, routes });
}

export function getCityMedia(req: Request, res: Response) {
  const rawName = String(req.params.filename || '');
  if (!/^[a-z0-9-]+\.(jpg|png|webp)$/i.test(rawName)) {
    res.status(400).json({ error: 'Invalid media filename.' });
    return;
  }
  const baseDir = path.resolve(CITY_MEDIA_DIR);
  const safeName = path.basename(rawName);
  const fullPath = path.resolve(baseDir, safeName);
  if (!fullPath.startsWith(baseDir + path.sep) || !fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'Media file not found.' });
    return;
  }
  const ext = path.extname(safeName).toLowerCase();
  const contentType =
    ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-cache, must-revalidate');
  res.sendFile(fullPath);
}

export function uploadMayorPhoto(req: AuthedRequest, res: Response) {
  const { dataUrl, altText, permissionConfirmed } = (req.body || {}) as {
    dataUrl?: unknown;
    altText?: unknown;
    permissionConfirmed?: unknown;
  };
  const cleanAlt = cleanText(altText, 180);
  if (!cleanAlt) {
    res.status(400).json({ error: 'Alt text is required for the mayor photo.' });
    return;
  }
  if (permissionConfirmed !== true) {
    res.status(400).json({
      error: 'Confirm that the station has permission to use this photo before uploading.',
    });
    return;
  }
  if (typeof dataUrl !== 'string') {
    res.status(400).json({ error: 'Valid JPG, PNG, or WebP image data is required.' });
    return;
  }
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(
    dataUrl.trim()
  );
  if (!match) {
    res.status(400).json({ error: 'Only JPG, PNG, or WebP photos are allowed.' });
    return;
  }
  const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  const MAX_BYTES = 3 * 1024 * 1024;
  if (buffer.length === 0 || buffer.length > MAX_BYTES) {
    res.status(400).json({ error: 'Mayor photo must be 3 MB or smaller.' });
    return;
  }
  const detected = detectImageExtensionByMagicBytes(buffer);
  if (!detected) {
    res.status(400).json({
      error: 'Uploaded file is not a valid JPG, PNG, or WebP image.',
    });
    return;
  }
  fs.mkdirSync(CITY_MEDIA_DIR, { recursive: true });
  const filename = `mayor-${crypto.randomUUID()}.${detected.ext}`;
  const baseDir = path.resolve(CITY_MEDIA_DIR);
  const targetPath = path.resolve(baseDir, filename);
  if (!targetPath.startsWith(baseDir + path.sep)) {
    res.status(400).json({ error: 'Invalid target path.' });
    return;
  }
  fs.writeFileSync(targetPath, buffer);
  const actor = req.currentUser!;
  const db = getDb();
  appendAudit(
    db,
    { id: actor.id, name: actor.fullName, role: actor.role },
    'CITY_MAYOR_PHOTO_UPLOADED',
    'City',
    filename,
    `Uploaded mayor portrait (${detected.ext.toUpperCase()}, ${Math.round(buffer.length / 1024)} KB). Alt: "${cleanAlt}".`
  );
  saveDb(db);
  res.status(201).json({
    url: `/api/public/city-media/${filename}`,
    altText: cleanAlt,
    sizeBytes: buffer.length,
    mime: detected.mime,
  });
}

export function uploadCityPhoto(req: AuthedRequest, res: Response) {
  const { dataUrl } = (req.body || {}) as { dataUrl?: unknown };
  if (typeof dataUrl !== 'string') {
    res.status(400).json({ error: 'Valid JPG, PNG, or WebP image data is required.' });
    return;
  }
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(
    dataUrl.trim()
  );
  if (!match) {
    res.status(400).json({ error: 'Only JPG, PNG, or WebP photos are allowed.' });
    return;
  }
  const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  const MAX_BYTES = 5 * 1024 * 1024;
  if (buffer.length === 0 || buffer.length > MAX_BYTES) {
    res.status(400).json({ error: 'City photo must be 5 MB or smaller.' });
    return;
  }
  const detected = detectImageExtensionByMagicBytes(buffer);
  if (!detected) {
    res.status(400).json({
      error: 'Uploaded file is not a valid JPG, PNG, or WebP image.',
    });
    return;
  }
  fs.mkdirSync(CITY_MEDIA_DIR, { recursive: true });
  const filename = `city-${crypto.randomUUID()}.${detected.ext}`;
  const baseDir = path.resolve(CITY_MEDIA_DIR);
  const targetPath = path.resolve(baseDir, filename);
  if (!targetPath.startsWith(baseDir + path.sep)) {
    res.status(400).json({ error: 'Invalid target path.' });
    return;
  }
  fs.writeFileSync(targetPath, buffer);
  const actor = req.currentUser!;
  const db = getDb();
  appendAudit(
    db,
    { id: actor.id, name: actor.fullName, role: actor.role },
    'CITY_PHOTO_UPLOADED',
    'City',
    filename,
    `Uploaded city gallery photo (${detected.ext.toUpperCase()}, ${Math.round(buffer.length / 1024)} KB).`
  );
  saveDb(db);
  res.status(201).json({
    url: `/api/public/city-media/${filename}`,
    sizeBytes: buffer.length,
    mime: detected.mime,
  });
}

export function addCityPhoto(req: AuthedRequest, res: Response) {
  const db = getDb();
  const actor = req.currentUser!;
  const idx = (db.cities || []).findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'City not found.' });
    return;
  }
  const city = db.cities[idx];
  const existingPhotos = Array.isArray(city.photos) ? [...city.photos] : [];
  if (existingPhotos.length >= 12) {
    res.status(400).json({ error: 'A city can have at most 12 photos.' });
    return;
  }
  const body = (req.body || {}) as Record<string, unknown>;
  const url = cleanText(body.url, 500);
  if (!isSafePhotoUrl(url)) {
    res.status(400).json({
      error: 'Photo URL must be an uploaded photo (/api/public/city-media/...), /assets/ path, or https:// link.',
    });
    return;
  }
  const photo: CityPhoto = {
    id: `ph-${crypto.randomUUID().slice(0, 8)}`,
    url,
    captionEn: cleanText(body.captionEn, 160),
    captionOm: cleanText(body.captionOm, 160),
    captionAm: cleanText(body.captionAm, 160),
  };
  const updated = {
    ...city,
    photos: [...existingPhotos, photo],
    updatedAt: new Date().toISOString(),
    updatedByName: actor.fullName,
  };
  db.cities[idx] = updated;
  appendAudit(
    db,
    { id: actor.id, name: actor.fullName, role: actor.role },
    'CITY_PHOTO_ADDED',
    'City',
    updated.nameEn,
    `Added photo "${photo.captionEn || photo.url}" to ${updated.nameEn}.`
  );
  saveDb(db);
  res.status(201).json({ city: updated, photo, message: 'Photo added' });
}

export function deleteCityPhoto(req: AuthedRequest, res: Response) {
  const db = getDb();
  const actor = req.currentUser!;
  const idx = (db.cities || []).findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'City not found.' });
    return;
  }
  const city = db.cities[idx];
  const photoId = String(req.params.photoId || '').trim();
  const existingPhotos = Array.isArray(city.photos) ? city.photos : [];
  const removed = existingPhotos.find((p) => p.id === photoId);
  if (!removed) {
    res.status(404).json({ error: 'Photo not found on this city.' });
    return;
  }
  const updated = {
    ...city,
    photos: existingPhotos.filter((p) => p.id !== photoId),
    updatedAt: new Date().toISOString(),
    updatedByName: actor.fullName,
  };
  db.cities[idx] = updated;
  const fileDeleted = deleteCityMediaFileIfUnused(db, removed.url);
  appendAudit(
    db,
    { id: actor.id, name: actor.fullName, role: actor.role },
    'CITY_PHOTO_DELETED',
    'City',
    updated.nameEn,
    `Removed photo "${removed.captionEn || removed.url}" from ${updated.nameEn}${fileDeleted ? ' (deleted file).' : '.'}`
  );
  saveDb(db);
  res.json({ city: updated, fileDeleted, message: 'Photo deleted' });
}

export function listAdminCities(_req: AuthedRequest, res: Response) {
  setNoStoreHeaders(res);
  const db = getDb();
  const cities = [...(db.cities || [])].sort((a, b) => a.nameEn.localeCompare(b.nameEn));
  const routes = [...(db.cityRoutes || [])];
  const auditLogs = (db.auditLogs || [])
    .filter((l) => l.targetType === 'City' || l.targetType === 'CityRoute')
    .slice(0, 150);
  res.json({ cities, routes, auditLogs });
}

export function createCity(req: AuthedRequest, res: Response) {
  const db = getDb();
  const actor = req.currentUser!;
  const validated = validateCityPayload(req.body);
  if (validated.error || !validated.data) {
    res.status(400).json({ error: validated.error || 'Invalid city details.' });
    return;
  }
  const baseSlug = toCitySlug(validated.data.slug || validated.data.nameEn);
  if (!baseSlug) {
    res.status(400).json({ error: 'A valid English city name is required.' });
    return;
  }
  if ((db.cities || []).some((c) => c.slug.toLowerCase() === baseSlug)) {
    res.status(409).json({ error: `A city with slug "${baseSlug}" already exists.` });
    return;
  }
  const nowIso = new Date().toISOString();
  const city = {
    id: `city-${crypto.randomUUID().slice(0, 8)}`,
    ...validated.data,
    slug: baseSlug,
    updatedAt: nowIso,
    updatedByName: actor.fullName,
  };
  if (!Array.isArray(db.cities)) db.cities = [];
  db.cities.push(city);
  appendAudit(
    db,
    { id: actor.id, name: actor.fullName, role: actor.role },
    city.status === 'Published' ? 'CITY_PUBLISHED' : 'CITY_CREATED',
    'City',
    city.nameEn,
    `Created city "${city.nameEn}" (${city.zone}, ${city.region}) with status ${city.status}.`
  );
  saveDb(db);
  const message =
    city.status === 'Published'
      ? 'City published'
      : city.status === 'Hidden'
      ? 'City hidden'
      : 'Saved';
  res.status(201).json({ city, message });
}

export function updateCity(req: AuthedRequest, res: Response) {
  const db = getDb();
  const actor = req.currentUser!;
  const idx = (db.cities || []).findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'City not found.' });
    return;
  }
  const existing = db.cities[idx];
  const validated = validateCityPayload(req.body);
  if (validated.error || !validated.data) {
    res.status(400).json({ error: validated.error || 'Invalid city details.' });
    return;
  }
  const nextSlug = toCitySlug(validated.data.slug || validated.data.nameEn);
  if (
    (db.cities || []).some(
      (c) => c.id !== existing.id && c.slug.toLowerCase() === nextSlug
    )
  ) {
    res.status(409).json({ error: `Another city already uses slug "${nextSlug}".` });
    return;
  }
  const nowIso = new Date().toISOString();
  const previousMediaUrls = collectCityMediaUrls(existing);
  const updated = {
    ...existing,
    ...validated.data,
    id: existing.id,
    slug: nextSlug || existing.slug,
    mayorHistory: existing.mayorHistory || [],
    updatedAt: nowIso,
    updatedByName: actor.fullName,
  };
  db.cities[idx] = updated;

  // Delete any uploaded city-media files that were removed and are no longer referenced
  const nextMediaSet = new Set(collectCityMediaUrls(updated).map((u) => u.trim()));
  for (const prevUrl of previousMediaUrls) {
    if (!nextMediaSet.has(prevUrl.trim())) {
      deleteCityMediaFileIfUnused(db, prevUrl);
    }
  }

  // Keep destinationCityName in sync if renamed
  if (existing.nameEn !== updated.nameEn && Array.isArray(db.cityRoutes)) {
    for (const r of db.cityRoutes) {
      if (r.destinationCityId === updated.id) {
        r.destinationCityName = updated.nameEn;
      }
    }
  }

  const statusChanged = existing.status !== updated.status;
  let action = 'CITY_UPDATED';
  let message = 'Saved';
  let detail = `Updated details for ${updated.nameEn}.`;
  if (statusChanged && updated.status === 'Published') {
    action = 'CITY_PUBLISHED';
    message = 'City published';
    detail = `Published ${updated.nameEn} to the public Oromia Cities menu.`;
  } else if (statusChanged && updated.status === 'Hidden') {
    action = 'CITY_HIDDEN';
    message = 'City hidden';
    detail = `Hidden ${updated.nameEn} from public view.`;
  } else if (statusChanged) {
    detail = `Changed ${updated.nameEn} status from ${existing.status} to ${updated.status}.`;
  }

  if (hasMayorChanged(existing.mayor, updated.mayor)) {
    appendAudit(
      db,
      { id: actor.id, name: actor.fullName, role: actor.role },
      'CITY_MAYOR_UPDATED',
      'City',
      updated.nameEn,
      `Mayor updated: [Previous: ${formatMayorSummary(existing.mayor)}] -> [New: ${formatMayorSummary(updated.mayor)}]`
    );
  }

  appendAudit(
    db,
    { id: actor.id, name: actor.fullName, role: actor.role },
    action,
    'City',
    updated.nameEn,
    detail
  );
  saveDb(db);
  res.json({ city: updated, message });
}

export function changeMayor(req: AuthedRequest, res: Response) {
  const db = getDb();
  const actor = req.currentUser!;
  const idx = (db.cities || []).findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'City not found.' });
    return;
  }
  const checked = validateMayorPayload(req.body);
  if (checked.error) {
    res.status(400).json({ error: checked.error });
    return;
  }
  if (
    !checked.mayor ||
    (!checked.mayor.fullNameEn &&
      !checked.mayor.fullNameOm &&
      !checked.mayor.fullNameAm)
  ) {
    res.status(400).json({ error: "Enter the new mayor's full name before saving." });
    return;
  }
  const city = db.cities[idx];
  const nowIso = new Date().toISOString();
  const previousMayor = city.mayor;
  const history = Array.isArray(city.mayorHistory) ? [...city.mayorHistory] : [];
  if (
    previousMayor &&
    (previousMayor.fullNameEn || previousMayor.fullNameOm || previousMayor.fullNameAm)
  ) {
    history.unshift({
      ...previousMayor,
      replacedAt: nowIso,
      replacedByName: actor.fullName,
    });
  }
  const updated = {
    ...city,
    mayor: checked.mayor,
    mayorHistory: history.slice(0, 50),
    updatedAt: nowIso,
    updatedByName: actor.fullName,
  };
  db.cities[idx] = updated;
  appendAudit(
    db,
    { id: actor.id, name: actor.fullName, role: actor.role },
    'CITY_MAYOR_CHANGED',
    'City',
    updated.nameEn,
    `Changed mayor: [Moved to history: ${formatMayorSummary(previousMayor)}] -> [New: ${formatMayorSummary(updated.mayor)}]`
  );
  saveDb(db);
  res.json({ city: updated, message: 'Mayor changed' });
}

export function deleteCity(req: AuthedRequest, res: Response) {
  const db = getDb();
  const actor = req.currentUser!;
  const idx = (db.cities || []).findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'City not found.' });
    return;
  }
  const city = db.cities[idx];
  const activeRoutes = (db.cityRoutes || []).filter(
    (r) => r.destinationCityId === city.id && r.status === 'Active'
  );
  if (activeRoutes.length > 0) {
    res.status(409).json({
      error: `Cannot delete ${city.nameEn} because it has ${activeRoutes.length} active route(s). Hide the city instead or pause/remove its active routes first.`,
    });
    return;
  }
  const removedMediaUrls = collectCityMediaUrls(city);
  db.cities.splice(idx, 1);
  db.cityRoutes = (db.cityRoutes || []).filter((r) => r.destinationCityId !== city.id);
  for (const mediaUrl of removedMediaUrls) {
    deleteCityMediaFileIfUnused(db, mediaUrl);
  }
  appendAudit(
    db,
    { id: actor.id, name: actor.fullName, role: actor.role },
    'CITY_DELETED',
    'City',
    city.nameEn,
    `Deleted city "${city.nameEn}" (no active routes remained).`
  );
  saveDb(db);
  res.json({ ok: true, message: 'City deleted' });
}

export function createCityRoute(req: AuthedRequest, res: Response) {
  const db = getDb();
  const actor = req.currentUser!;
  const city = (db.cities || []).find((c) => c.id === req.params.id);
  if (!city) {
    res.status(404).json({ error: 'Destination city not found.' });
    return;
  }
  const validated = validateCityRoutePayload(req.body);
  if (validated.error || !validated.data) {
    res.status(400).json({ error: validated.error || 'Invalid route details.' });
    return;
  }
  const route = {
    id: `cr-${crypto.randomUUID().slice(0, 8)}`,
    destinationCityId: city.id,
    destinationCityName: city.nameEn,
    ...validated.data,
    updatedAt: new Date().toISOString(),
    updatedByName: actor.fullName,
  };
  if (!Array.isArray(db.cityRoutes)) db.cityRoutes = [];
  db.cityRoutes.push(route);
  appendAudit(
    db,
    { id: actor.id, name: actor.fullName, role: actor.role },
    'CITY_ROUTE_CREATED',
    'CityRoute',
    `${route.originCity} -> ${city.nameEn}`,
    `Added ${route.vehicleType} route (${route.distanceKm} km, ${route.officialFareEtb} ETB, ${route.travelTimeMin} min, ${route.status}).`
  );
  saveDb(db);
  res.status(201).json({ route, message: 'Saved' });
}

export function updateCityRoute(req: AuthedRequest, res: Response) {
  const db = getDb();
  const actor = req.currentUser!;
  const idx = (db.cityRoutes || []).findIndex((r) => r.id === req.params.routeId);
  if (idx === -1) {
    res.status(404).json({ error: 'City route not found.' });
    return;
  }
  const existing = db.cityRoutes[idx];
  const validated = validateCityRoutePayload(req.body);
  if (validated.error || !validated.data) {
    res.status(400).json({ error: validated.error || 'Invalid route details.' });
    return;
  }
  const updated = {
    ...existing,
    ...validated.data,
    id: existing.id,
    destinationCityId: existing.destinationCityId,
    destinationCityName: existing.destinationCityName,
    updatedAt: new Date().toISOString(),
    updatedByName: actor.fullName,
  };
  db.cityRoutes[idx] = updated;
  const fareChanged = existing.officialFareEtb !== updated.officialFareEtb;
  const detail = fareChanged
    ? `Updated fare ${existing.officialFareEtb} ETB -> ${updated.officialFareEtb} ETB (${updated.distanceKm} km, ${updated.travelTimeMin} min, ${updated.status}).`
    : `Updated route (${updated.vehicleType}, ${updated.distanceKm} km, ${updated.officialFareEtb} ETB, ${updated.travelTimeMin} min, ${updated.status}).`;
  appendAudit(
    db,
    { id: actor.id, name: actor.fullName, role: actor.role },
    fareChanged ? 'CITY_FARE_UPDATED' : 'CITY_ROUTE_UPDATED',
    'CityRoute',
    `${updated.originCity} -> ${updated.destinationCityName}`,
    cleanText(detail, 300)
  );
  saveDb(db);
  res.json({ route: updated, message: 'Saved' });
}

export function deleteCityRoute(req: AuthedRequest, res: Response) {
  const db = getDb();
  const actor = req.currentUser!;
  const idx = (db.cityRoutes || []).findIndex((r) => r.id === req.params.routeId);
  if (idx === -1) {
    res.status(404).json({ error: 'City route not found.' });
    return;
  }
  const removed = db.cityRoutes[idx];
  db.cityRoutes.splice(idx, 1);
  appendAudit(
    db,
    { id: actor.id, name: actor.fullName, role: actor.role },
    'CITY_ROUTE_DELETED',
    'CityRoute',
    `${removed.originCity} -> ${removed.destinationCityName}`,
    `Removed ${removed.vehicleType} route (${removed.officialFareEtb} ETB).`
  );
  saveDb(db);
  res.json({ ok: true, message: 'Saved' });
}
