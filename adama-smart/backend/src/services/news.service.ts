import crypto from 'crypto';
import path from 'path';
import { saveDb } from '../database';
import { appendAudit } from './audit.service';
import { findMatchingTariff } from './tariffs.service';
import type { StationDatabase } from '../types/database';
import type { NewsAudienceTarget, NewsPost } from '../types/models';

export function slugifyTitle(title: string, fallbackId: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return base ? `${base}-${fallbackId.slice(-5)}` : fallbackId;
}

export function isNewsPostActivePublic(post: NewsPost, nowMs = Date.now()): boolean {
  if (post.status !== 'Published') return false;
  if (post.expiresAt) {
    const expMs = new Date(post.expiresAt).getTime();
    if (!Number.isNaN(expMs) && expMs <= nowMs) return false;
  }
  return true;
}

export function sortPublicNews(posts: NewsPost[]): NewsPost[] {
  return [...posts].sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    const ta = new Date(a.publishedAt || a.createdAt).getTime();
    const tb = new Date(b.publishedAt || b.createdAt).getTime();
    return tb - ta;
  });
}

export function applyFareUpdateFromNewsPost(db: StationDatabase, post: NewsPost): void {
  if (post.category !== 'Transport Fare Updates' || !post.fareDetails || post.status !== 'Published') {
    return;
  }
  const fd = post.fareDetails;
  const nowIso = new Date().toISOString();
  const alreadyRecorded = db.fareHistory.some(
    (h) =>
      h.newsPostId === post.id &&
      h.newFareEtb === fd.officialFareEtb &&
      h.effectiveDate === fd.effectiveDate &&
      h.authorityRef === fd.authorityRef
  );
  if (alreadyRecorded) return;

  const existingTariff = findMatchingTariff(
    db.tariffs,
    fd.routeId,
    fd.vehicleType,
    fd.vehicleLevel
  );
  const exactTariff = db.tariffs.find(
    (t) =>
      t.routeId === fd.routeId &&
      t.vehicleType === fd.vehicleType &&
      (fd.vehicleType !== 'Minibus' || t.vehicleLevel === fd.vehicleLevel)
  );
  const previousFare = exactTariff
    ? exactTariff.officialFareEtb
    : existingTariff
    ? existingTariff.officialFareEtb
    : fd.previousFareEtb;
  fd.previousFareEtb = previousFare;

  if (exactTariff) {
    exactTariff.previousFareEtb = exactTariff.officialFareEtb;
    exactTariff.officialFareEtb = fd.officialFareEtb;
    exactTariff.effectiveDate = fd.effectiveDate;
    exactTariff.authorityRef = fd.authorityRef;
    exactTariff.notes = fd.approvalNotes || exactTariff.notes;
    exactTariff.updatedAt = nowIso;
  } else {
    db.tariffs.push({
      id: `trf-${crypto.randomUUID().slice(0, 8)}`,
      routeId: fd.routeId,
      vehicleType: fd.vehicleType,
      vehicleLevel: fd.vehicleType === 'Minibus' ? fd.vehicleLevel : undefined,
      officialFareEtb: fd.officialFareEtb,
      previousFareEtb: previousFare,
      effectiveDate: fd.effectiveDate,
      authorityRef: fd.authorityRef,
      notes: fd.approvalNotes,
      updatedAt: nowIso,
    });
  }

  db.fareHistory.unshift({
    id: `fhr-${crypto.randomUUID().slice(0, 8)}`,
    routeId: fd.routeId,
    routeName: fd.routeName,
    vehicleType: fd.vehicleType,
    vehicleLevel: fd.vehicleType === 'Minibus' ? fd.vehicleLevel : undefined,
    previousFareEtb: previousFare,
    newFareEtb: fd.officialFareEtb,
    effectiveDate: fd.effectiveDate,
    authorityRef: fd.authorityRef,
    approvedByName: fd.approvedByName,
    approvedByRole: fd.approvedByRole,
    approvalNotes: fd.approvalNotes,
    newsPostId: post.id,
    newsPostSlug: post.slug,
    recordedAt: nowIso,
  });
}

export function dispatchNewsNotifications(db: StationDatabase, post: NewsPost): number {
  if (post.status !== 'Published' || post.notificationSentAt) return 0;
  const shouldNotify =
    post.notifyUsersOnPublish ||
    post.isPinned ||
    post.priority !== 'Normal' ||
    post.category === 'Transport Fare Updates';
  if (!shouldNotify) return 0;

  const nowIso = new Date().toISOString();
  const audience = post.targetAudience && post.targetAudience.length > 0 ? post.targetAudience : (['all'] as NewsAudienceTarget[]);
  const recipients = db.users.filter(
    (u) =>
      u.status === 'Active' &&
      u.notificationPrefs.announcements !== false &&
      (audience.includes('all') || audience.includes(u.role as NewsAudienceTarget))
  );

  const isFare = post.category === 'Transport Fare Updates' && post.fareDetails;
  const notifTitle = isFare
    ? `Official Fare Update: ${post.fareDetails!.routeName} (${post.fareDetails!.officialFareEtb} ETB)`
    : `${post.priority !== 'Normal' ? `[${post.priority}] ` : ''}${post.title}`;
  const notifMessage = isFare
    ? `New ${post.fareDetails!.vehicleType} fare ${post.fareDetails!.officialFareEtb} ETB effective ${post.fareDetails!.effectiveDate} (Ref: ${post.fareDetails!.authorityRef}).`
    : post.summary;

  for (const recipient of recipients) {
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: recipient.id,
      title: notifTitle,
      message: notifMessage,
      category: isFare ? 'Fare' : 'News',
      newsPostId: post.id,
      newsSlug: post.slug,
      read: false,
      createdAt: nowIso,
    });
  }

  post.notificationSentAt = nowIso;
  post.notificationChannels = [
    'Registered User Dashboards',
    'In-App Notification Center',
    'Public Station News Portal',
    ...(post.priority === 'Urgent' ? ['Station Priority Alert Banner'] : []),
  ];
  return recipients.length;
}

export function reconcileScheduledNews(db: StationDatabase): boolean {
  const nowMs = Date.now();
  let changed = false;
  for (const post of db.newsPosts) {
    if (post.status === 'Scheduled' && post.scheduledFor) {
      const schedMs = new Date(post.scheduledFor).getTime();
      if (!Number.isNaN(schedMs) && schedMs <= nowMs) {
        const nowIso = new Date().toISOString();
        post.status = 'Published';
        post.publishedAt = post.scheduledFor;
        post.updatedAt = nowIso;
        applyFareUpdateFromNewsPost(db, post);
        const notifiedCount = dispatchNewsNotifications(db, post);
        appendAudit(
          db,
          { id: 'system', name: 'News Scheduler', role: 'system' },
          'NEWS_SCHEDULED_PUBLISHED',
          'NewsPost',
          post.id,
          `Auto-published scheduled post "${post.title}" (${post.category}); notified ${notifiedCount} registered user(s).`
        );
        changed = true;
      }
    }
  }
  if (changed) {
    saveDb(db);
  }
  return changed;
}

export function sanitizeMediaFilename(name: string): string {
  const base = path.basename(String(name || 'attachment')).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || 'attachment';
}

export function collectReferencedMediaIds(db: StationDatabase): Set<string> {
  const used = new Set<string>();
  for (const p of db.newsPosts) {
    if (p.featuredImage?.id) used.add(p.featuredImage.id);
    for (const img of p.galleryImages || []) used.add(img.id);
    for (const doc of p.documents || []) used.add(doc.id);
  }
  return used;
}
