import crypto from 'crypto';
import type { Response } from 'express';
import { getDb, saveDb } from '../database';
import type { AuthedRequest } from '../middleware/auth';
import { appendAudit } from '../services/audit.service';
import type { StoredUser } from '../types/database';
import type { UserRole } from '../types/models';
import { hashPassword, sanitizeUser } from '../utils/security';

// Facilities & Announcements
export function createFacility(req: AuthedRequest, res: Response) {
  const db = getDb();
  const { name, category, zone, mapX, mapY, openHours, description } = req.body || {};
  if (!name || !category || !zone) {
    res.status(400).json({ error: 'Facility name, category, and zone are required.' });
    return;
  }
  const facility = {
    id: `fac-${crypto.randomUUID().slice(0, 8)}`,
    name: String(name).trim(),
    category,
    zone: String(zone).trim(),
    mapX: Math.max(5, Math.min(95, Number(mapX) || 50)),
    mapY: Math.max(5, Math.min(95, Number(mapY) || 50)),
    openHours: String(openHours || '05:00 – 22:00').trim(),
    description: String(description || '').trim(),
    isOpen: true,
  };
  db.facilities.push(facility);
  appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'FACILITY_ADDED', 'Facility', facility.name, `Added to ${facility.zone}.`);
  saveDb(db);
  res.status(201).json({ facility });
}

export function toggleFacility(req: AuthedRequest, res: Response) {
  const db = getDb();
  const facility = db.facilities.find((f) => f.id === req.params.id);
  if (!facility) {
    res.status(404).json({ error: 'Facility not found.' });
    return;
  }
  facility.isOpen = !facility.isOpen;
  saveDb(db);
  res.json({ facility });
}

export function createAnnouncement(req: AuthedRequest, res: Response) {
  const db = getDb();
  const { title, message, priority } = req.body || {};
  if (!title || !message) {
    res.status(400).json({ error: 'Title and message are required.' });
    return;
  }
  const announcement = {
    id: `ann-${crypto.randomUUID().slice(0, 8)}`,
    title: String(title).trim(),
    message: String(message).trim(),
    priority: (['Normal', 'Important', 'Urgent'].includes(priority) ? priority : 'Normal') as 'Normal' | 'Important' | 'Urgent',
    publishedBy: req.currentUser!.fullName,
    createdAt: new Date().toISOString(),
  };
  db.announcements.unshift(announcement);
  db.notifications.unshift({
    id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
    targetRole: 'all',
    title: announcement.title,
    message: announcement.message,
    category: 'Announcement',
    read: false,
    createdAt: announcement.createdAt,
  });
  appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'ANNOUNCEMENT_PUBLISHED', 'Announcement', announcement.id, announcement.title);
  saveDb(db);
  res.status(201).json({ announcement });
}

// Station Settings, Logo Upload, and Super Admin User Management
export function updateSettings(req: AuthedRequest, res: Response) {
  const db = getDb();
  const {
    managingAgencyName,
    managingAgencyNameOm,
    managingAgencyNameAm,
    openingHours,
    emergencyDeskPhone,
    cityPolicePhone,
    trafficPolicePhone,
    smsEmergencyGatewayNumber,
    sosEscalationMinutes,
    digitalTicketingEnabled,
    stationLogoDataUrl,
    oromiaTourismUrl,
    stationAddress,
    contactEmail,
    stationMapUrl,
    telegramUrl,
    facebookUrl,
    tiktokUrl,
    youtubeUrl,
  } = req.body || {};
  if (typeof managingAgencyName === 'string' && managingAgencyName.trim()) {
    db.settings.managingAgencyName = managingAgencyName.trim().slice(0, 120);
  }
  if (typeof managingAgencyNameOm === 'string') {
    db.settings.managingAgencyNameOm = managingAgencyNameOm.trim().slice(0, 120);
  }
  if (typeof managingAgencyNameAm === 'string') {
    db.settings.managingAgencyNameAm = managingAgencyNameAm.trim().slice(0, 120);
  }
  if (typeof openingHours === 'string') db.settings.openingHours = openingHours.trim().slice(0, 120);
  if (typeof emergencyDeskPhone === 'string') db.settings.emergencyDeskPhone = emergencyDeskPhone.trim().slice(0, 60);
  if (typeof stationAddress === 'string') db.settings.stationAddress = stationAddress.trim().slice(0, 200);
  if (contactEmail === null || (typeof contactEmail === 'string' && contactEmail.trim() === '')) {
    db.settings.contactEmail = '';
  } else if (typeof contactEmail === 'string') {
    const trimmedEmail = contactEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail) || trimmedEmail.length > 120) {
      res.status(400).json({ error: 'Enter a valid email address for the station contact email.' });
      return;
    }
    db.settings.contactEmail = trimmedEmail;
  }
  if (typeof cityPolicePhone === 'string' && cityPolicePhone.trim()) db.settings.cityPolicePhone = cityPolicePhone.trim();
  if (typeof trafficPolicePhone === 'string' && trafficPolicePhone.trim()) db.settings.trafficPolicePhone = trafficPolicePhone.trim();
  if (typeof smsEmergencyGatewayNumber === 'string' && smsEmergencyGatewayNumber.trim()) db.settings.smsEmergencyGatewayNumber = smsEmergencyGatewayNumber.trim();
  if (typeof sosEscalationMinutes === 'number' && sosEscalationMinutes >= 1 && sosEscalationMinutes <= 60) {
    db.settings.sosEscalationMinutes = sosEscalationMinutes;
  }
  if (typeof digitalTicketingEnabled === 'boolean') {
    db.settings.digitalTicketingEnabled = digitalTicketingEnabled;
  }
  const httpsFields: ReadonlyArray<{
    key: 'oromiaTourismUrl' | 'stationMapUrl' | 'telegramUrl' | 'facebookUrl' | 'tiktokUrl' | 'youtubeUrl';
    value: unknown;
    label: string;
  }> = [
    { key: 'oromiaTourismUrl', value: oromiaTourismUrl, label: 'Visit Oromia' },
    { key: 'stationMapUrl', value: stationMapUrl, label: 'Station Map' },
    { key: 'telegramUrl', value: telegramUrl, label: 'Telegram' },
    { key: 'facebookUrl', value: facebookUrl, label: 'Facebook' },
    { key: 'tiktokUrl', value: tiktokUrl, label: 'TikTok' },
    { key: 'youtubeUrl', value: youtubeUrl, label: 'YouTube' },
  ];
  for (const field of httpsFields) {
    if (field.value === undefined) continue;
    if (field.value === null || (typeof field.value === 'string' && field.value.trim() === '')) {
      db.settings[field.key] = '';
    } else if (typeof field.value === 'string') {
      const trimmedUrl = field.value.trim();
      try {
        const parsed = new URL(trimmedUrl);
        if (parsed.protocol !== 'https:' || !parsed.hostname) {
          res.status(400).json({ error: `${field.label} link must start with https://.` });
          return;
        }
        db.settings[field.key] = parsed.toString();
      } catch {
        res.status(400).json({ error: `Enter a valid https:// address for ${field.label}.` });
        return;
      }
    }
  }
  if (stationLogoDataUrl === null) {
    db.settings.stationLogoDataUrl = undefined;
  } else if (typeof stationLogoDataUrl === 'string') {
    // Strictly validate raster image data URL (no SVG/HTML XSS payloads) and max ~500KB
    if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(stationLogoDataUrl) || stationLogoDataUrl.length > 700_000) {
      res.status(400).json({ error: 'Station logo must be a PNG, JPG, or WebP image under 500 KB.' });
      return;
    }
    db.settings.stationLogoDataUrl = stationLogoDataUrl;
  }
  appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'SETTINGS_UPDATED', 'StationSettings', 'global', 'Updated station configuration.');
  saveDb(db);
  res.json({ settings: db.settings });
}

export function createUser(req: AuthedRequest, res: Response) {
  const db = getDb();
  const { email, username, fullName, phone, role, password, companyId, stationCity } = req.body || {};
  const allowedRoles: UserRole[] = [
    'station_admin',
    'station_employee',
    'company_admin',
    'driver',
    'passenger',
    'traffic_police',
    'city_police',
    'super_admin',
  ];
  if (!email || !fullName || !password || String(password).length < 8 || !allowedRoles.includes(role)) {
    res.status(400).json({ error: 'Email, full name, password (min 8 characters), and valid role are required.' });
    return;
  }
  if (role === 'super_admin' && req.currentUser!.role !== 'super_admin') {
    res.status(403).json({ error: 'Insufficient permissions to create this account.' });
    return;
  }
  const cleanEmail = String(email).trim().toLowerCase();
  const cleanUsername = typeof username === 'string' && username.trim() ? username.trim().toLowerCase() : undefined;
  if (db.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    res.status(409).json({ error: 'Email already exists.' });
    return;
  }
  if (cleanUsername && db.users.some((u) => typeof u.username === 'string' && u.username.toLowerCase() === cleanUsername)) {
    res.status(409).json({ error: 'Username already exists.' });
    return;
  }
  const newUser: StoredUser = {
    id: `usr-${crypto.randomUUID().slice(0, 8)}`,
    email: cleanEmail,
    username: cleanUsername,
    fullName: String(fullName).trim(),
    phone: String(phone || '+251 911 000 000').trim(),
    role,
    companyId: companyId || undefined,
    stationCity: role === 'station_employee' ? String(stationCity || 'All Stations').trim() : undefined,
    status: 'Active',
    preferredLanguage: 'en',
    notificationPrefs: { departureReminders: true, gateChanges: true, boardingAlerts: true, announcements: true },
    createdAt: new Date().toISOString(),
    passwordHash: hashPassword(String(password)),
  };
  db.users.push(newUser);
  appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'USER_CREATED', 'User', newUser.email, `Created ${role} account.`);
  saveDb(db);
  res.status(201).json({ user: sanitizeUser(newUser) });
}

export function updateUserStatus(req: AuthedRequest, res: Response) {
  const db = getDb();
  const target = db.users.find((u) => u.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (target.id === req.currentUser!.id) {
    res.status(400).json({ error: 'Cannot suspend your own active account.' });
    return;
  }
  if (target.role === 'super_admin' && req.currentUser!.role !== 'super_admin') {
    res.status(403).json({ error: 'Insufficient permissions to modify this account.' });
    return;
  }
  target.status = target.status === 'Active' ? 'Suspended' : 'Active';
  appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'USER_STATUS_TOGGLED', 'User', target.email, `Account ${target.status}.`);
  saveDb(db);
  res.json({ user: sanitizeUser(target) });
}

export function resetUserTwoFactor(req: AuthedRequest, res: Response) {
  const db = getDb();
  const target = db.users.find((u) => u.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  target.totpSecret = undefined;
  target.totpEnabled = false;
  appendAudit(db, { id: req.currentUser!.id, name: req.currentUser!.fullName, role: req.currentUser!.role }, 'ADMIN_2FA_RESET', 'User', target.email, 'Reset two-step verification; user must re-enroll on next sign-in.');
  saveDb(db);
  res.json({ user: sanitizeUser(target) });
}
