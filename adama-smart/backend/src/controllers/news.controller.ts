import crypto from 'crypto';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { NEWS_MEDIA_DIR } from '../config/paths';
import { getDb, saveDb } from '../database';
import type { AuthedRequest } from '../middleware/auth';
import { appendAudit } from '../services/audit.service';
import {
  applyFareUpdateFromNewsPost,
  collectReferencedMediaIds,
  dispatchNewsNotifications,
  isNewsPostActivePublic,
  reconcileScheduledNews,
  sanitizeMediaFilename,
  slugifyTitle,
  sortPublicNews,
} from '../services/news.service';
import { findMatchingTariff } from '../services/tariffs.service';
import {
  NEWS_CATEGORIES,
  type NewsAudienceTarget,
  type NewsCategory,
  type NewsFareDetails,
  type NewsMediaItem,
  type NewsPost,
  type NewsPriority,
  type NewsStatus,
} from '../types/models';
import { normalizeVehicleLevel } from '../utils/vehicle';

export function listPublicNews(req: Request, res: Response) {
  const db = getDb();
  reconcileScheduledNews(db);
  const nowMs = Date.now();
  const activePosts = sortPublicNews(db.newsPosts.filter((p) => isNewsPostActivePublic(p, nowMs)));

  const categoryCounts: Record<string, number> = {};
  for (const cat of NEWS_CATEGORIES) {
    categoryCounts[cat] = 0;
  }
  for (const p of activePosts) {
    categoryCounts[p.category] = (categoryCounts[p.category] || 0) + 1;
  }

  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const featuredOnly = req.query.featured === '1' || req.query.featured === 'true';

  let filtered = activePosts;
  if (category && category !== 'All') {
    filtered = filtered.filter((p) => p.category === category);
  }
  if (featuredOnly) {
    filtered = filtered.filter((p) => p.isFeatured);
  }
  if (q) {
    filtered = filtered.filter((p) => {
      const hay = [
        p.title,
        p.summary,
        p.content,
        p.category,
        p.authorName,
        p.fareDetails?.routeName,
        p.fareDetails?.authorityRef,
        p.translations?.om?.title,
        p.translations?.om?.summary,
        p.translations?.om?.content,
        p.translations?.am?.title,
        p.translations?.am?.summary,
        p.translations?.am?.content,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }

  res.json({
    posts: filtered,
    featured: activePosts.filter((p) => p.isFeatured).slice(0, 4),
    pinned: activePosts.filter((p) => p.isPinned),
    fareHistory: db.fareHistory,
    categoryCounts,
    totalPublished: activePosts.length,
  });
}

export function getNewsMedia(req: Request, res: Response) {
  const mediaId = String(req.params.id || '');
  if (!/^med-[a-zA-Z0-9-]+$/.test(mediaId)) {
    res.status(400).json({ error: 'Invalid media identifier.' });
    return;
  }
  const db = getDb();
  const record = db.newsMedia[mediaId];
  if (!record) {
    res.status(404).json({ error: 'Media attachment not found.' });
    return;
  }
  const baseDir = path.resolve(NEWS_MEDIA_DIR);
  const resolved = path.resolve(baseDir, record.storageName);
  if (!resolved.startsWith(baseDir + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Media file unavailable.' });
    return;
  }
  const safeName = sanitizeMediaFilename(record.fileName);
  const forceDownload = req.query.download === '1' || req.query.download === 'true';
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', record.mimeType);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.setHeader(
    'Content-Disposition',
    `${forceDownload ? 'attachment' : 'inline'}; filename="${safeName}"`
  );
  res.sendFile(resolved);
}

export function getNewsPost(req: Request, res: Response) {
  const db = getDb();
  reconcileScheduledNews(db);
  const nowMs = Date.now();
  const activePosts = sortPublicNews(db.newsPosts.filter((p) => isNewsPostActivePublic(p, nowMs)));
  const key = String(req.params.idOrSlug || '').trim();
  const post = activePosts.find((p) => p.id === key || p.slug === key);
  if (!post) {
    res.status(404).json({ error: 'News article not found or no longer active.' });
    return;
  }
  const sameCategory = activePosts.filter((p) => p.id !== post.id && p.category === post.category);
  const otherRecent = activePosts.filter((p) => p.id !== post.id && p.category !== post.category);
  const related = [...sameCategory, ...otherRecent].slice(0, 4);
  const routeFareHistory = post.fareDetails
    ? db.fareHistory.filter((h) => h.routeId === post.fareDetails!.routeId)
    : [];
  res.json({ post, related, routeFareHistory });
}

export function listAdminNews(_req: AuthedRequest, res: Response) {
  const db = getDb();
  reconcileScheduledNews(db);
  const nowMs = Date.now();
  const sorted = [...db.newsPosts].sort(
    (a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime()
  );
  const stats = {
    total: sorted.length,
    published: sorted.filter((p) => isNewsPostActivePublic(p, nowMs)).length,
    scheduled: sorted.filter((p) => p.status === 'Scheduled').length,
    drafts: sorted.filter((p) => p.status === 'Draft').length,
    archived: sorted.filter((p) => p.status === 'Archived').length,
    expired: sorted.filter(
      (p) => p.status === 'Published' && p.expiresAt && new Date(p.expiresAt).getTime() <= nowMs
    ).length,
    pinned: sorted.filter((p) => p.isPinned && p.status !== 'Archived').length,
    fareUpdates: sorted.filter((p) => p.category === 'Transport Fare Updates').length,
  };
  res.json({
    posts: sorted,
    fareHistory: db.fareHistory,
    routes: db.routes,
    tariffs: db.tariffs,
    stats,
  });
}

export function uploadNewsMedia(req: AuthedRequest, res: Response) {
  const { fileName, dataUrl, kind, caption } = req.body || {};
  if (typeof fileName !== 'string' || typeof dataUrl !== 'string' || (kind !== 'image' && kind !== 'pdf')) {
    res.status(400).json({ error: 'Provide a valid file name, kind (image or pdf), and base64 payload.' });
    return;
  }

  let mimeType = '';
  let base64Body = '';
  let ext = '';
  if (kind === 'image') {
    const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
    if (!match) {
      res.status(400).json({ error: 'Images must be PNG, JPEG, or WebP files.' });
      return;
    }
    mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
    base64Body = match[2];
    ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  } else {
    const match = /^data:(application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
    if (!match) {
      res.status(400).json({ error: 'Documents must be valid PDF files.' });
      return;
    }
    mimeType = 'application/pdf';
    base64Body = match[2];
    ext = 'pdf';
  }

  const buf = Buffer.from(base64Body, 'base64');
  const maxBytes = kind === 'image' ? 3 * 1024 * 1024 : 6 * 1024 * 1024;
  if (buf.length === 0 || buf.length > maxBytes) {
    res.status(400).json({
      error: kind === 'image' ? 'Image size must be under 3 MB.' : 'PDF document size must be under 6 MB.',
    });
    return;
  }

  // Magic-byte signature check
  if (kind === 'pdf') {
    if (buf.subarray(0, 5).toString('ascii') !== '%PDF-') {
      res.status(400).json({ error: 'Invalid PDF file signature.' });
      return;
    }
  } else if (mimeType === 'image/png') {
    if (!(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)) {
      res.status(400).json({ error: 'Invalid PNG image signature.' });
      return;
    }
  } else if (mimeType === 'image/jpeg') {
    if (!(buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)) {
      res.status(400).json({ error: 'Invalid JPEG image signature.' });
      return;
    }
  } else if (mimeType === 'image/webp') {
    if (buf.subarray(0, 4).toString('ascii') !== 'RIFF' || buf.subarray(8, 12).toString('ascii') !== 'WEBP') {
      res.status(400).json({ error: 'Invalid WebP image signature.' });
      return;
    }
  }

  const baseDir = path.resolve(NEWS_MEDIA_DIR);
  if (!fs.existsSync(baseDir)) {
    fs.mkdirSync(baseDir, { recursive: true });
  }
  const mediaId = `med-${crypto.randomUUID().slice(0, 12)}`;
  const storageName = `${mediaId}.${ext}`;
  const targetPath = path.resolve(baseDir, storageName);
  if (!targetPath.startsWith(baseDir + path.sep)) {
    res.status(400).json({ error: 'Invalid storage path.' });
    return;
  }

  fs.writeFileSync(targetPath, buf);
  const item: NewsMediaItem = {
    id: mediaId,
    kind,
    fileName: sanitizeMediaFilename(fileName),
    mimeType,
    sizeBytes: buf.length,
    caption: typeof caption === 'string' && caption.trim() ? caption.trim().slice(0, 140) : undefined,
    uploadedAt: new Date().toISOString(),
  };
  const db = getDb();
  db.newsMedia[mediaId] = { ...item, storageName };
  saveDb(db);
  res.status(201).json({ media: item });
}

export function createNewsPost(req: AuthedRequest, res: Response) {
  const db = getDb();
  const actor = req.currentUser!;
  const {
    title,
    summary,
    content,
    category,
    status,
    priority,
    isFeatured,
    isPinned,
    featuredImage,
    galleryImages,
    documents,
    publishedAt,
    scheduledFor,
    expiresAt,
    authorDepartment,
    translations,
    fareDetails,
    notifyUsersOnPublish,
    targetAudience,
  } = req.body || {};

  if (typeof title !== 'string' || title.trim().length < 4 || typeof content !== 'string' || content.trim().length < 12) {
    res.status(400).json({ error: 'News title (min 4 chars) and detailed description (min 12 chars) are required.' });
    return;
  }
  if (!NEWS_CATEGORIES.includes(category as NewsCategory)) {
    res.status(400).json({ error: 'Select a valid station news category.' });
    return;
  }
  const cleanStatus: NewsStatus = ['Draft', 'Scheduled', 'Published', 'Archived'].includes(status)
    ? status
    : 'Draft';
  const cleanPriority: NewsPriority = ['Normal', 'Important', 'Urgent'].includes(priority) ? priority : 'Normal';

  if (cleanStatus === 'Scheduled') {
    if (!scheduledFor || Number.isNaN(new Date(scheduledFor).getTime())) {
      res.status(400).json({ error: 'Provide a valid future date and time when scheduling a post.' });
      return;
    }
    if (new Date(scheduledFor).getTime() <= Date.now()) {
      res.status(400).json({ error: 'Scheduled publication time must be in the future, or choose Publish Now.' });
      return;
    }
  }

  let validatedFareDetails: NewsFareDetails | undefined;
  if (category === 'Transport Fare Updates') {
    // Strictly enforce authorized officials for official transport fare updates
    if (actor.role !== 'station_admin' && actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Only authorized Transport & Station Officials may publish official transportation fares.' });
      return;
    }
    const routeId = typeof fareDetails?.routeId === 'string' ? fareDetails.routeId : '';
    const route = db.routes.find((r) => r.id === routeId);
    const officialFareEtb = Number(fareDetails?.officialFareEtb);
    const effectiveDate = typeof fareDetails?.effectiveDate === 'string' ? fareDetails.effectiveDate.trim() : '';
    const authorityRef = typeof fareDetails?.authorityRef === 'string' ? fareDetails.authorityRef.trim() : '';
    const vehicleType = typeof fareDetails?.vehicleType === 'string' && fareDetails.vehicleType.trim()
      ? fareDetails.vehicleType.trim()
      : 'Coach Bus';
    const vehicleLevel = normalizeVehicleLevel(fareDetails?.vehicleLevel, vehicleType);

    if (!route || !Number.isFinite(officialFareEtb) || officialFareEtb <= 0 || !effectiveDate || authorityRef.length < 3) {
      res.status(400).json({
        error: 'Official fare updates require a valid route, positive fare (ETB), effective date, and official approval reference.',
      });
      return;
    }
    const existingTariff = findMatchingTariff(db.tariffs, route.id, vehicleType, vehicleLevel);
    validatedFareDetails = {
      routeId: route.id,
      routeName: route.name,
      vehicleType,
      vehicleLevel,
      officialFareEtb: Math.round(officialFareEtb * 100) / 100,
      previousFareEtb: existingTariff ? existingTariff.officialFareEtb : undefined,
      effectiveDate,
      authorityRef,
      approvedByName: actor.fullName,
      approvedByRole: actor.role,
      approvalNotes:
        typeof fareDetails?.approvalNotes === 'string' && fareDetails.approvalNotes.trim()
          ? fareDetails.approvalNotes.trim()
          : undefined,
    };
  }

  const validateMediaRef = (item: unknown): NewsMediaItem | null => {
    if (!item || typeof item !== 'object') return null;
    const id = (item as { id?: string }).id;
    if (typeof id !== 'string' || !db.newsMedia[id]) return null;
    const stored = db.newsMedia[id];
    return {
      id: stored.id,
      kind: stored.kind,
      fileName: stored.fileName,
      mimeType: stored.mimeType,
      sizeBytes: stored.sizeBytes,
      caption: typeof (item as { caption?: string }).caption === 'string' ? (item as { caption?: string }).caption : stored.caption,
      uploadedAt: stored.uploadedAt,
    };
  };

  const cleanFeaturedImg = validateMediaRef(featuredImage);
  const cleanGallery = (Array.isArray(galleryImages) ? galleryImages : [])
    .map(validateMediaRef)
    .filter((m): m is NewsMediaItem => Boolean(m && m.kind === 'image'))
    .slice(0, 8);
  const cleanDocs = (Array.isArray(documents) ? documents : [])
    .map(validateMediaRef)
    .filter((m): m is NewsMediaItem => Boolean(m && m.kind === 'pdf'))
    .slice(0, 6);

  const nowIso = new Date().toISOString();
  const id = `news-${crypto.randomUUID().slice(0, 8)}`;
  const slug = slugifyTitle(title.trim(), id);

  const cleanSummary =
    typeof summary === 'string' && summary.trim().length >= 4
      ? summary.trim()
      : content.trim().slice(0, 180) + (content.trim().length > 180 ? '...' : '');

  const cleanTranslations: NewsPost['translations'] = {};
  if (translations?.om && (translations.om.title?.trim() || translations.om.content?.trim())) {
    cleanTranslations.om = {
      title: String(translations.om.title || '').trim(),
      summary: String(translations.om.summary || '').trim(),
      content: String(translations.om.content || '').trim(),
    };
  }
  if (translations?.am && (translations.am.title?.trim() || translations.am.content?.trim())) {
    cleanTranslations.am = {
      title: String(translations.am.title || '').trim(),
      summary: String(translations.am.summary || '').trim(),
      content: String(translations.am.content || '').trim(),
    };
  }

  const validAudience = (Array.isArray(targetAudience) ? targetAudience : ['all']).filter((a): a is NewsAudienceTarget =>
    ['all', 'passenger', 'driver', 'company_admin'].includes(a)
  );

  const post: NewsPost = {
    id,
    slug,
    title: title.trim(),
    summary: cleanSummary,
    content: content.trim(),
    category: category as NewsCategory,
    status: cleanStatus,
    priority: cleanPriority,
    isFeatured: Boolean(isFeatured),
    isPinned: Boolean(isPinned),
    featuredImage: cleanFeaturedImg,
    galleryImages: cleanGallery,
    documents: cleanDocs,
    publishedAt:
      cleanStatus === 'Scheduled' && scheduledFor
        ? new Date(scheduledFor).toISOString()
        : publishedAt && !Number.isNaN(new Date(publishedAt).getTime())
        ? new Date(publishedAt).toISOString()
        : nowIso,
    scheduledFor: cleanStatus === 'Scheduled' && scheduledFor ? new Date(scheduledFor).toISOString() : undefined,
    expiresAt: expiresAt && !Number.isNaN(new Date(expiresAt).getTime()) ? new Date(expiresAt).toISOString() : undefined,
    authorId: actor.id,
    authorName: actor.fullName,
    authorRole: actor.role,
    authorDepartment:
      typeof authorDepartment === 'string' && authorDepartment.trim()
        ? authorDepartment.trim()
        : db.settings.managingAgencyName || 'Adama City Transport Agency',
    translations: cleanTranslations,
    fareDetails: validatedFareDetails,
    notifyUsersOnPublish: Boolean(notifyUsersOnPublish),
    targetAudience: validAudience.length > 0 ? validAudience : ['all'],
    createdAt: nowIso,
    updatedAt: nowIso,
    archivedAt: cleanStatus === 'Archived' ? nowIso : undefined,
  };

  db.newsPosts.unshift(post);
  if (post.status === 'Published') {
    applyFareUpdateFromNewsPost(db, post);
    dispatchNewsNotifications(db, post);
  }

  appendAudit(
    db,
    { id: actor.id, name: actor.fullName, role: actor.role },
    post.status === 'Published' ? 'NEWS_PUBLISHED' : 'NEWS_CREATED',
    'NewsPost',
    post.id,
    `${post.status} [${post.category}]: ${post.title}`
  );
  saveDb(db);
  res.status(201).json({ post });
}

export function updateNewsPost(req: AuthedRequest, res: Response) {
  const db = getDb();
  const actor = req.currentUser!;
  const post = db.newsPosts.find((p) => p.id === req.params.id);
  if (!post) {
    res.status(404).json({ error: 'News post not found.' });
    return;
  }

  const body = req.body || {};
  if (typeof body.title === 'string' && body.title.trim().length >= 4) {
    post.title = body.title.trim();
  }
  if (typeof body.summary === 'string' && body.summary.trim()) {
    post.summary = body.summary.trim();
  }
  if (typeof body.content === 'string' && body.content.trim().length >= 12) {
    post.content = body.content.trim();
  }
  if (NEWS_CATEGORIES.includes(body.category as NewsCategory)) {
    post.category = body.category as NewsCategory;
  }
  if (['Normal', 'Important', 'Urgent'].includes(body.priority)) {
    post.priority = body.priority as NewsPriority;
  }
  if (typeof body.isFeatured === 'boolean') post.isFeatured = body.isFeatured;
  if (typeof body.isPinned === 'boolean') post.isPinned = body.isPinned;
  if (typeof body.notifyUsersOnPublish === 'boolean') post.notifyUsersOnPublish = body.notifyUsersOnPublish;
  if (typeof body.authorDepartment === 'string' && body.authorDepartment.trim()) {
    post.authorDepartment = body.authorDepartment.trim();
  }

  if (body.expiresAt === null || body.expiresAt === '') {
    post.expiresAt = undefined;
  } else if (typeof body.expiresAt === 'string' && !Number.isNaN(new Date(body.expiresAt).getTime())) {
    post.expiresAt = new Date(body.expiresAt).toISOString();
  }

  if (body.translations && typeof body.translations === 'object') {
    const nextTrans: NewsPost['translations'] = {};
    if (body.translations.om && (body.translations.om.title?.trim() || body.translations.om.content?.trim())) {
      nextTrans.om = {
        title: String(body.translations.om.title || '').trim(),
        summary: String(body.translations.om.summary || '').trim(),
        content: String(body.translations.om.content || '').trim(),
      };
    }
    if (body.translations.am && (body.translations.am.title?.trim() || body.translations.am.content?.trim())) {
      nextTrans.am = {
        title: String(body.translations.am.title || '').trim(),
        summary: String(body.translations.am.summary || '').trim(),
        content: String(body.translations.am.content || '').trim(),
      };
    }
    post.translations = nextTrans;
  }

  const validateMediaRef = (item: unknown): NewsMediaItem | null => {
    if (!item || typeof item !== 'object') return null;
    const id = (item as { id?: string }).id;
    if (typeof id !== 'string' || !db.newsMedia[id]) return null;
    const stored = db.newsMedia[id];
    return {
      id: stored.id,
      kind: stored.kind,
      fileName: stored.fileName,
      mimeType: stored.mimeType,
      sizeBytes: stored.sizeBytes,
      caption: typeof (item as { caption?: string }).caption === 'string' ? (item as { caption?: string }).caption : stored.caption,
      uploadedAt: stored.uploadedAt,
    };
  };

  if (body.featuredImage === null) {
    post.featuredImage = null;
  } else if (body.featuredImage !== undefined) {
    post.featuredImage = validateMediaRef(body.featuredImage);
  }
  if (Array.isArray(body.galleryImages)) {
    post.galleryImages = body.galleryImages
      .map(validateMediaRef)
      .filter((m: NewsMediaItem | null): m is NewsMediaItem => Boolean(m && m.kind === 'image'))
      .slice(0, 8);
  }
  if (Array.isArray(body.documents)) {
    post.documents = body.documents
      .map(validateMediaRef)
      .filter((m: NewsMediaItem | null): m is NewsMediaItem => Boolean(m && m.kind === 'pdf'))
      .slice(0, 6);
  }

  if (Array.isArray(body.targetAudience)) {
    const validAudience = body.targetAudience.filter((a: unknown): a is NewsAudienceTarget =>
      typeof a === 'string' && ['all', 'passenger', 'driver', 'company_admin'].includes(a)
    );
    if (validAudience.length > 0) post.targetAudience = validAudience;
  }

  if (post.category === 'Transport Fare Updates' && body.fareDetails) {
    if (actor.role !== 'station_admin' && actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Only authorized officials may update transportation fare directives.' });
      return;
    }
    const route = db.routes.find((r) => r.id === body.fareDetails.routeId);
    const officialFareEtb = Number(body.fareDetails.officialFareEtb);
    const effectiveDate = String(body.fareDetails.effectiveDate || '').trim();
    const authorityRef = String(body.fareDetails.authorityRef || '').trim();
    const vehicleType = String(body.fareDetails.vehicleType || 'Coach Bus').trim();
    const vehicleLevel = normalizeVehicleLevel(body.fareDetails.vehicleLevel, vehicleType);
    if (!route || !Number.isFinite(officialFareEtb) || officialFareEtb <= 0 || !effectiveDate || authorityRef.length < 3) {
      res.status(400).json({ error: 'Provide a valid route, fare (ETB), effective date, and official approval reference.' });
      return;
    }
    const existingTariff = findMatchingTariff(db.tariffs, route.id, vehicleType, vehicleLevel);
    post.fareDetails = {
      routeId: route.id,
      routeName: route.name,
      vehicleType,
      vehicleLevel,
      officialFareEtb: Math.round(officialFareEtb * 100) / 100,
      previousFareEtb: existingTariff ? existingTariff.officialFareEtb : post.fareDetails?.previousFareEtb,
      effectiveDate,
      authorityRef,
      approvedByName: actor.fullName,
      approvedByRole: actor.role,
      approvalNotes:
        typeof body.fareDetails.approvalNotes === 'string' && body.fareDetails.approvalNotes.trim()
          ? body.fareDetails.approvalNotes.trim()
          : undefined,
    };
  } else if (post.category !== 'Transport Fare Updates') {
    post.fareDetails = undefined;
  }

  const nowIso = new Date().toISOString();
  if (['Draft', 'Scheduled', 'Published', 'Archived'].includes(body.status)) {
    const nextStatus = body.status as NewsStatus;
    if (nextStatus === 'Scheduled') {
      const schedStr = body.scheduledFor || post.scheduledFor;
      if (!schedStr || Number.isNaN(new Date(schedStr).getTime()) || new Date(schedStr).getTime() <= Date.now()) {
        res.status(400).json({ error: 'Scheduled publication requires a future date and time.' });
        return;
      }
      post.scheduledFor = new Date(schedStr).toISOString();
      post.publishedAt = post.scheduledFor;
    } else if (nextStatus === 'Published') {
      if (post.status !== 'Published') {
        post.publishedAt =
          typeof body.publishedAt === 'string' && !Number.isNaN(new Date(body.publishedAt).getTime())
            ? new Date(body.publishedAt).toISOString()
            : nowIso;
      }
      post.scheduledFor = undefined;
      post.archivedAt = undefined;
    } else if (nextStatus === 'Archived') {
      post.archivedAt = nowIso;
    }
    post.status = nextStatus;
  } else if (typeof body.publishedAt === 'string' && !Number.isNaN(new Date(body.publishedAt).getTime())) {
    post.publishedAt = new Date(body.publishedAt).toISOString();
  }

  post.updatedAt = nowIso;
  if (post.status === 'Published') {
    applyFareUpdateFromNewsPost(db, post);
    dispatchNewsNotifications(db, post);
  }

  appendAudit(
    db,
    { id: actor.id, name: actor.fullName, role: actor.role },
    'NEWS_UPDATED',
    'NewsPost',
    post.id,
    `Updated "${post.title}" (${post.status}).`
  );
  saveDb(db);
  res.json({ post });
}

export function deleteNewsPost(req: AuthedRequest, res: Response) {
  const db = getDb();
  const actor = req.currentUser!;
  const idx = db.newsPosts.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'News post not found.' });
    return;
  }
  const [removed] = db.newsPosts.splice(idx, 1);

  // Garbage-collect orphaned media attachments safely
  const referenced = collectReferencedMediaIds(db);
  const baseDir = path.resolve(NEWS_MEDIA_DIR);
  for (const [mediaId, record] of Object.entries(db.newsMedia)) {
    if (!referenced.has(mediaId)) {
      const resolved = path.resolve(baseDir, record.storageName);
      if (resolved.startsWith(baseDir + path.sep) && fs.existsSync(resolved)) {
        try {
          fs.unlinkSync(resolved);
        } catch {
          // ignore unlink errors
        }
      }
      delete db.newsMedia[mediaId];
    }
  }

  appendAudit(
    db,
    { id: actor.id, name: actor.fullName, role: actor.role },
    'NEWS_DELETED',
    'NewsPost',
    removed.id,
    `Deleted post "${removed.title}".`
  );
  saveDb(db);
  res.json({ ok: true, deletedId: removed.id });
}
