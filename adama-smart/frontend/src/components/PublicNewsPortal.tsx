import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Globe,
  History,
  Image as ImageIcon,
  Newspaper,
  Pin,
  Receipt,
  Search,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { TranslationBundle } from '../i18n/translations';
import {
  apiRequest,
  formatDateTimeEAT,
  getLocalizedNewsText,
  getNewsMediaUrl,
  type PublicNewsDetailResponse,
  type PublicNewsListResponse,
} from '../lib/api';
import {
  NEWS_CATEGORIES,
  type FareHistoryRecord,
  type LanguageCode,
  type NewsCategory,
  type NewsPost,
} from '../types';

interface PublicNewsPortalProps {
  t: TranslationBundle;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  initialPostId?: string | null;
  onClearInitialPost?: () => void;
  onOpenTariffsDirectory?: () => void;
  previewPost?: NewsPost | null;
  previewFareHistory?: FareHistoryRecord[];
  onClosePreview?: () => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDateOnly(isoOrDate: string): string {
  try {
    return new Date(isoOrDate).toLocaleDateString([], {
      timeZone: 'Africa/Addis_Ababa',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return isoOrDate;
  }
}

export const PublicNewsPortal: React.FC<PublicNewsPortalProps> = ({
  t,
  language,
  onLanguageChange,
  initialPostId,
  onClearInitialPost,
  onOpenTariffsDirectory,
  previewPost,
  previewFareHistory,
  onClosePreview,
}) => {
  const [data, setData] = useState<PublicNewsListResponse | null>(null);
  const [loading, setLoading] = useState(!previewPost);
  const [error, setError] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'feed' | 'fare_archive'>('feed');

  // Article Detail State
  const [detail, setDetail] = useState<PublicNewsDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [articleLangOverride, setArticleLangOverride] = useState<LanguageCode | null>(null);
  const [lightboxImageId, setLightboxImageId] = useState<string | null>(null);

  const loadFeed = useCallback(async () => {
    if (previewPost) return;
    try {
      const res = await apiRequest<PublicNewsListResponse>('/api/news');
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load station news.');
    } finally {
      setLoading(false);
    }
  }, [previewPost]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  const openArticle = useCallback(
    async (idOrSlug: string) => {
      setDetailLoading(true);
      setDetailError(null);
      setArticleLangOverride(null);
      try {
        const res = await apiRequest<PublicNewsDetailResponse>(
          `/api/news/${encodeURIComponent(idOrSlug)}`
        );
        setDetail(res);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (err) {
        setDetailError(err instanceof Error ? err.message : 'Unable to open article.');
      } finally {
        setDetailLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (initialPostId && !previewPost) {
      openArticle(initialPostId);
    }
  }, [initialPostId, previewPost, openArticle]);

  const effectiveDetail: PublicNewsDetailResponse | null = useMemo(() => {
    if (previewPost) {
      return {
        post: previewPost,
        related: [],
        routeFareHistory: (previewFareHistory || []).filter(
          (h) => previewPost.fareDetails && h.routeId === previewPost.fareDetails.routeId
        ),
      };
    }
    return detail;
  }, [previewPost, previewFareHistory, detail]);

  const filteredPosts = useMemo(() => {
    const all = data?.posts || [];
    const q = searchQuery.trim().toLowerCase();
    return all.filter((p) => {
      const catOk = selectedCategory === 'All' || p.category === selectedCategory;
      if (!catOk) return false;
      if (!q) return true;
      const hay = [
        p.title,
        p.summary,
        p.content,
        p.category,
        p.authorName,
        p.authorDepartment,
        p.fareDetails?.routeName,
        p.fareDetails?.authorityRef,
        p.translations?.om?.title,
        p.translations?.om?.summary,
        p.translations?.am?.title,
        p.translations?.am?.summary,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [data?.posts, selectedCategory, searchQuery]);

  const featuredPosts = useMemo(() => {
    if (selectedCategory !== 'All' || searchQuery.trim()) return [];
    return (data?.featured || []).slice(0, 4);
  }, [data?.featured, selectedCategory, searchQuery]);

  const pinnedPosts = useMemo(() => data?.pinned || [], [data?.pinned]);

  function closeArticle() {
    if (onClosePreview) {
      onClosePreview();
      return;
    }
    setDetail(null);
    setDetailError(null);
    setArticleLangOverride(null);
    onClearInitialPost?.();
  }

  function renderCategoryLabel(cat: NewsCategory | string): string {
    return t.newsCategories[cat] || cat;
  }

  function renderCoverImage(post: NewsPost, className = 'h-48 w-full') {
    if (post.featuredImage?.id) {
      return (
        <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
          <img
            src={getNewsMediaUrl(post.featuredImage.id)}
            alt={post.featuredImage.caption || post.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/35 via-transparent to-transparent pointer-events-none" />
        </div>
      );
    }
    return (
      <div
        className={`relative overflow-hidden bg-gradient-to-br from-[#0B2545] via-[#133863] to-[#065F46] flex flex-col justify-between p-5 text-white ${className}`}
      >
        <div className="flex items-center justify-between text-[11px] text-sky-200/90 font-medium">
          <span>{renderCategoryLabel(post.category)}</span>
          {post.fareDetails ? <Receipt className="w-4 h-4 text-emerald-300" /> : <Newspaper className="w-4 h-4 text-sky-300" />}
        </div>
        <p className="font-display text-sm font-semibold text-white/95 line-clamp-2">
          {getLocalizedNewsText(post, language).title}
        </p>
      </div>
    );
  }

  // -------------------- ARTICLE DETAIL VIEW (OR ADMIN LIVE PREVIEW) --------------------
  if (effectiveDetail) {
    const post = effectiveDetail.post;
    const activeArticleLang = articleLangOverride || language;
    const localized = getLocalizedNewsText(post, activeArticleLang);
    const hasOm = Boolean(post.translations?.om?.title?.trim());
    const hasAm = Boolean(post.translations?.am?.title?.trim());
    const paragraphs = localized.content
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    const allImages = [
      ...(post.featuredImage ? [post.featuredImage] : []),
      ...(post.galleryImages || []),
    ];

    return (
      <article className="space-y-6">
        {/* Top Action & Translation Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
          <button
            type="button"
            onClick={closeArticle}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B2545] hover:text-[#065F46] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{previewPost ? 'Close Preview' : t.newsBackToFeed}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {previewPost && (
              <span className="text-xs font-semibold text-[#B45309] mr-2">
                Admin Pre-Publish Preview ({post.status})
              </span>
            )}
            <span className="text-[11px] text-slate-500 flex items-center gap-1">
              <Globe className="w-3.5 h-3.5" />
              <span>Article Language:</span>
            </span>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
              {(
                [
                  { code: 'en' as const, label: 'English', available: true },
                  { code: 'om' as const, label: 'Afaan Oromo', available: hasOm },
                  { code: 'am' as const, label: 'አማርኛ', available: hasAm },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  disabled={!opt.available}
                  onClick={() => {
                    setArticleLangOverride(opt.code);
                    if (!previewPost) onLanguageChange(opt.code);
                  }}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                    activeArticleLang === opt.code
                      ? 'bg-white text-[#065F46] shadow-xs cursor-pointer'
                      : opt.available
                      ? 'text-slate-600 hover:text-slate-900 cursor-pointer'
                      : 'text-slate-400 cursor-not-allowed opacity-60'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Main Editorial Container */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-6 sm:p-10 space-y-6 border-b border-slate-200">
            {/* Unboxed Metadata Kicker Line */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
              <span className="font-semibold text-[#065F46]">{renderCategoryLabel(post.category)}</span>
              <span aria-hidden="true">·</span>
              <span>{t.newsPublishedLabel} {formatDateTimeEAT(post.publishedAt || post.createdAt)}</span>
              {post.expiresAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{t.newsExpiresLabel} {formatDateOnly(post.expiresAt)}</span>
                </>
              )}
              {post.priority !== 'Normal' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className={post.priority === 'Urgent' ? 'font-bold text-red-700' : 'font-semibold text-[#B45309]'}>
                    {post.priority} Advisory
                  </span>
                </>
              )}
              {post.isPinned && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#0B2545]">
                    <Pin className="w-3 h-3" /> Pinned Notice
                  </span>
                </>
              )}
            </div>

            <h1 className="font-display text-2xl sm:text-4xl font-bold text-[#0B2545] tracking-tight leading-tight max-w-4xl text-balance">
              {localized.title}
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-3xl">
              {localized.summary}
            </p>

            {/* Author & Official Attribution Row */}
            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#0B2545] text-white flex items-center justify-center font-display font-bold text-sm shrink-0">
                  {post.authorName.slice(0, 1).toUpperCase()}
                </div>
                <div>
                  <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <span>{post.authorName}</span>
                    <ShieldCheck className="w-3.5 h-3.5 text-[#065F46]" />
                  </p>
                  <p className="text-slate-500">
                    {post.authorDepartment} · {post.authorRole.replace('_', ' ')}
                  </p>
                </div>
              </div>

              {post.notificationSentAt && (
                <div className="text-[11px] text-[#065F46] font-medium flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Dispatched to registered dashboards ({formatDateTimeEAT(post.notificationSentAt)})</span>
                </div>
              )}
            </div>
          </div>

          {/* Featured Image */}
          {post.featuredImage?.id && (
            <div className="bg-slate-100 border-b border-slate-200">
              <button
                type="button"
                onClick={() => setLightboxImageId(post.featuredImage!.id)}
                className="block w-full max-h-[480px] overflow-hidden cursor-zoom-in"
              >
                <img
                  src={getNewsMediaUrl(post.featuredImage.id)}
                  alt={post.featuredImage.caption || localized.title}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[480px] object-cover"
                />
              </button>
              {post.featuredImage.caption && (
                <p className="px-6 py-2.5 text-xs text-slate-600 bg-slate-50 border-t border-slate-200">
                  {post.featuredImage.caption}
                </p>
              )}
            </div>
          )}

          {/* Body Content + Margin Sidebar (Editorial Asymmetric Layout) */}
          <div className="p-6 sm:p-10 grid lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-8 space-y-6">
              {/* Official Transport Fare Directive Callout (when category === Transport Fare Updates) */}
              {post.category === 'Transport Fare Updates' && post.fareDetails && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200/80 pb-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#065F46]">
                      <Receipt className="w-4 h-4" />
                      <span>{t.newsOfficialFareBadge}</span>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#0B2545] tabular-nums">
                      {t.newsAuthorityRef}: {post.fareDetails.authorityRef}
                    </span>
                  </div>

                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
                    <div>
                      <span className="text-[11px] text-slate-500 block">Route &amp; Vehicle</span>
                      <span className="text-sm font-bold text-slate-900 block mt-0.5">
                        {post.fareDetails.routeName}
                      </span>
                      <span className="text-xs text-slate-600">
                        {post.fareDetails.vehicleType}
                        {post.fareDetails.vehicleLevel ? ` · Level ${post.fareDetails.vehicleLevel}` : ''}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">{t.newsPreviousFare}</span>
                      <span className="font-mono text-lg font-semibold text-slate-500 line-through block mt-0.5">
                        {post.fareDetails.previousFareEtb !== undefined
                          ? `${post.fareDetails.previousFareEtb} ETB`
                          : 'Initial Tariff'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">{t.newsNewFare}</span>
                      <span className="font-mono text-2xl font-bold text-[#065F46] block mt-0.5">
                        {post.fareDetails.officialFareEtb} ETB
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">{t.newsEffectiveDate}</span>
                      <span className="font-mono text-sm font-bold text-slate-900 block mt-0.5">
                        {formatDateOnly(post.fareDetails.effectiveDate)}
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-emerald-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                    <span className="flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-[#065F46]" />
                      <span>
                        {t.newsApprovedBy}: <strong>{post.fareDetails.approvedByName}</strong> ({post.fareDetails.approvedByRole.replace('_', ' ')})
                      </span>
                    </span>
                    {post.fareDetails.approvalNotes && (
                      <span className="text-slate-600">{post.fareDetails.approvalNotes}</span>
                    )}
                  </div>
                </div>
              )}

              {/* Prose Paragraphs */}
              <div className="max-w-2xl space-y-4 text-[15px] sm:text-base text-slate-800 leading-relaxed">
                {paragraphs.map((para, idx) => (
                  <p key={idx} className="whitespace-pre-line">
                    {para}
                  </p>
                ))}
              </div>

              {/* Multi-Image Gallery */}
              {post.galleryImages && post.galleryImages.length > 0 && (
                <div className="pt-6 border-t border-slate-200 space-y-3">
                  <h2 className="text-sm font-bold text-[#0B2545] flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-[#0284C7]" />
                    <span>Station Photo Gallery ({post.galleryImages.length})</span>
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {post.galleryImages.map((img) => (
                      <button
                        key={img.id}
                        type="button"
                        onClick={() => setLightboxImageId(img.id)}
                        className="group relative aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-slate-100 cursor-zoom-in"
                      >
                        <img
                          src={getNewsMediaUrl(img.id)}
                          alt={img.caption || img.fileName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Historical Fare Records for this Route */}
              {post.category === 'Transport Fare Updates' && effectiveDetail.routeFareHistory.length > 0 && (
                <div className="pt-6 border-t border-slate-200 space-y-3">
                  <h2 className="text-sm font-bold text-[#0B2545] flex items-center gap-2">
                    <History className="w-4 h-4 text-[#065F46]" />
                    <span>{t.newsFareHistoryHeading} — {post.fareDetails?.routeName}</span>
                  </h2>
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left text-xs tabular-nums">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="px-3.5 py-2.5 font-semibold">Effective Date</th>
                          <th className="px-3.5 py-2.5 font-semibold">Vehicle</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Previous</th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Approved Fare</th>
                          <th className="px-3.5 py-2.5 font-semibold">Approval Ref &amp; Official</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {effectiveDetail.routeFareHistory.map((rec) => (
                          <tr key={rec.id} className="hover:bg-slate-50">
                            <td className="px-3.5 py-2.5 font-mono text-slate-800">{formatDateOnly(rec.effectiveDate)}</td>
                            <td className="px-3.5 py-2.5 text-slate-700">{rec.vehicleType}</td>
                            <td className="px-3.5 py-2.5 text-right font-mono text-slate-500">
                              {rec.previousFareEtb !== undefined ? `${rec.previousFareEtb} ETB` : '—'}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono font-bold text-[#065F46]">
                              {rec.newFareEtb} ETB
                            </td>
                            <td className="px-3.5 py-2.5 text-slate-600">
                              <span className="font-mono font-semibold text-slate-800">{rec.authorityRef}</span>
                              {' · '}
                              {rec.approvedByName}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Right Margin Sidebar: Official PDF Attachments & Station Metadata */}
            <aside className="lg:col-span-4 space-y-5">
              <div className="border border-slate-200 rounded-xl p-5 bg-slate-50/70 space-y-3">
                <h3 className="text-sm font-bold text-[#0B2545] flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#065F46]" />
                  <span>{t.newsDocumentsHeading}</span>
                </h3>
                {post.documents && post.documents.length > 0 ? (
                  <div className="space-y-2.5">
                    {post.documents.map((doc) => (
                      <div
                        key={doc.id}
                        className="bg-white border border-slate-200 rounded-lg p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 truncate">
                              {doc.fileName}
                            </p>
                            <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                              PDF · {formatBytes(doc.sizeBytes)}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <a
                            href={getNewsMediaUrl(doc.id, false)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-md"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>View PDF</span>
                          </a>
                          <a
                            href={getNewsMediaUrl(doc.id, true)}
                            download={doc.fileName}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-[#4FB3DA] text-[#0F2342] hover:bg-[#3A9BC2] rounded-md"
                          >
                            <Download className="w-3 h-3" />
                            <span>Download</span>
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No PDF directives attached to this announcement.</p>
                )}
              </div>

              <div className="border border-slate-200 rounded-xl p-5 space-y-2.5 text-xs">
                <h3 className="text-sm font-bold text-[#0B2545]">Publication Record</h3>
                <dl className="divide-y divide-slate-100 tabular-nums">
                  <div className="py-2 flex justify-between gap-3">
                    <dt className="text-slate-500">Reference ID</dt>
                    <dd className="font-mono font-semibold text-slate-800">{post.id}</dd>
                  </div>
                  <div className="py-2 flex justify-between gap-3">
                    <dt className="text-slate-500">Category</dt>
                    <dd className="font-medium text-slate-800 text-right">{renderCategoryLabel(post.category)}</dd>
                  </div>
                  <div className="py-2 flex justify-between gap-3">
                    <dt className="text-slate-500">{t.newsPublishedLabel}</dt>
                    <dd className="text-slate-800">{formatDateTimeEAT(post.publishedAt || post.createdAt)}</dd>
                  </div>
                  <div className="py-2 flex justify-between gap-3">
                    <dt className="text-slate-500">Last Updated</dt>
                    <dd className="text-slate-800">{formatDateTimeEAT(post.updatedAt)}</dd>
                  </div>
                  {post.expiresAt && (
                    <div className="py-2 flex justify-between gap-3">
                      <dt className="text-slate-500">{t.newsExpiresLabel}</dt>
                      <dd className="text-slate-800">{formatDateOnly(post.expiresAt)}</dd>
                    </div>
                  )}
                </dl>
              </div>
            </aside>
          </div>
        </div>

        {/* Related News Section */}
        {!previewPost && effectiveDetail.related.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#0B2545]">{t.newsRelatedHeading}</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {effectiveDetail.related.map((rel) => {
                const relLoc = getLocalizedNewsText(rel, language);
                return (
                  <button
                    key={rel.id}
                    type="button"
                    onClick={() => openArticle(rel.slug || rel.id)}
                    className="group text-left bg-white border border-slate-200 rounded-xl overflow-hidden hover:border-[#065F46]/50 transition-colors flex flex-col cursor-pointer"
                  >
                    {renderCoverImage(rel, 'h-36 w-full')}
                    <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                      <div className="space-y-1.5">
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          <span className="font-semibold text-[#065F46]">{renderCategoryLabel(rel.category)}</span>
                          {' · '}
                          {formatDateOnly(rel.publishedAt)}
                        </p>
                        <h3 className="text-sm font-bold text-slate-900 line-clamp-2 group-hover:text-[#065F46]">
                          {relLoc.title}
                        </h3>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#065F46] pt-1">
                        <span>Read update</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Image Gallery Lightbox */}
        {lightboxImageId && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setLightboxImageId(null)}
          >
            <div className="relative max-w-4xl w-full" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setLightboxImageId(null)}
                aria-label="Close image preview"
                className="absolute -top-11 right-0 p-2 text-white hover:text-emerald-300 cursor-pointer"
              >
                <X className="w-6 h-6" />
              </button>
              <img
                src={getNewsMediaUrl(lightboxImageId)}
                alt="Station announcement media"
                referrerPolicy="no-referrer"
                className="w-full max-h-[80vh] object-contain rounded-xl bg-black"
              />
              {allImages.length > 1 && (
                <div className="flex justify-center gap-2 mt-3 overflow-x-auto">
                  {allImages.map((img) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setLightboxImageId(img.id)}
                      className={`w-16 h-12 rounded-lg overflow-hidden border-2 cursor-pointer ${
                        lightboxImageId === img.id ? 'border-emerald-400' : 'border-transparent opacity-65 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={getNewsMediaUrl(img.id)}
                        alt={img.fileName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </article>
    );
  }

  // -------------------- PUBLIC NEWS HOMEPAGE --------------------
  const leadFeatured = featuredPosts[0];
  const secondaryFeatured = featuredPosts.slice(1, 4);

  return (
    <div className="space-y-7">
      {/* Editorial Header & Mode Switch */}
      <section className="bg-[#0B2545] text-white rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <p className="text-xs font-medium text-sky-300 tracking-wide">
              Adama Smart Station · Official Public Information Desk
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-balance">
              {t.newsPortalTitle}
            </h1>
            <p className="text-sm text-slate-200 leading-relaxed">
              {t.newsPortalSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-white/10 rounded-xl">
              <button
                type="button"
                onClick={() => setViewMode('feed')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === 'feed' ? 'bg-white text-[#0B2545]' : 'text-white/85 hover:text-white'
                }`}
              >
                News &amp; Notices ({data?.totalPublished || 0})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('fare_archive')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === 'fare_archive' ? 'bg-white text-[#0B2545]' : 'text-white/85 hover:text-white'
                }`}
              >
                Fare Archive ({data?.fareHistory.length || 0})
              </button>
            </div>
          </div>
        </div>

        {/* Search & Language Bar */}
        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (viewMode !== 'feed') setViewMode('feed');
              }}
              placeholder={t.newsSearchPlaceholder}
              className="w-full pl-10 pr-4 py-2.5 bg-white text-slate-900 text-sm rounded-xl border-0 focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
          </div>
          {onOpenTariffsDirectory && (
            <button
              type="button"
              onClick={onOpenTariffsDirectory}
              className="px-4 py-2.5 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center justify-center gap-2"
            >
              <Receipt className="w-4 h-4" />
              <span>{t.officialTariffsTitle}</span>
            </button>
          )}
        </div>
      </section>

      {detailError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-800">
          {detailError}
        </div>
      )}

      {viewMode === 'fare_archive' ? (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-[#0B2545] flex items-center gap-2">
                <History className="w-5 h-5 text-[#065F46]" />
                <span>{t.newsFareHistoryHeading}</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Official historical record of approved transport fare directives, showing previous fares preserved for passenger and regulator reference.
              </p>
            </div>
            {onOpenTariffsDirectory && (
              <button
                type="button"
                onClick={onOpenTariffsDirectory}
                className="px-3.5 py-2 text-xs font-semibold border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                View Current Active Tariffs
              </button>
            )}
          </div>

          {!data || data.fareHistory.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-200 rounded-xl space-y-2">
              <p className="text-sm font-semibold text-slate-700">No historical fare changes have been recorded yet.</p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Whenever an authorized Transport or Station Official publishes a new Transport Fare Update, the previous fare and official approval details are preserved here automatically.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Route &amp; Vehicle</th>
                    <th className="px-4 py-3 font-semibold text-right">{t.newsPreviousFare}</th>
                    <th className="px-4 py-3 font-semibold text-right">{t.newsNewFare}</th>
                    <th className="px-4 py-3 font-semibold">{t.newsEffectiveDate}</th>
                    <th className="px-4 py-3 font-semibold">{t.newsAuthorityRef}</th>
                    <th className="px-4 py-3 font-semibold">{t.newsApprovedBy}</th>
                    <th className="px-4 py-3 font-semibold">Directive</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.fareHistory.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <span className="font-semibold text-slate-900 block">{item.routeName}</span>
                        <span className="text-slate-500">{item.vehicleType}</span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-500">
                        {item.previousFareEtb !== undefined ? `${item.previousFareEtb} ETB` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-[#065F46]">
                        {item.newFareEtb} ETB
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-800">{formatDateOnly(item.effectiveDate)}</td>
                      <td className="px-4 py-3 font-mono text-slate-800">{item.authorityRef}</td>
                      <td className="px-4 py-3 text-slate-700">
                        {item.approvedByName}
                        <span className="block text-[11px] text-slate-400">
                          {item.approvedByRole.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {item.newsPostId ? (
                          <button
                            type="button"
                            onClick={() => openArticle(item.newsPostSlug || item.newsPostId!)}
                            className="text-[#065F46] font-semibold hover:underline cursor-pointer"
                          >
                            Read Notice →
                          </button>
                        ) : (
                          <span className="text-slate-400">Tariff Desk</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <>
          {/* Interactive 9-Category Filter Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-2 flex items-center gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setSelectedCategory('All')}
              className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === 'All'
                  ? 'bg-[#0B2545] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {t.newsAllCategories} ({data?.totalPublished || 0})
            </button>
            {NEWS_CATEGORIES.map((cat) => {
              const count = data?.categoryCounts?.[cat] || 0;
              const isActive = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#4FB3DA] text-[#0F2342]'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {renderCategoryLabel(cat)}
                  {count > 0 && (
                    <span className={`ml-1.5 font-mono text-[11px] tabular-nums ${isActive ? 'text-[#0F2342]/75' : 'text-slate-400'}`}>
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {loading || detailLoading ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-sm text-slate-500">
              {t.loadingLabel}
            </div>
          ) : error ? (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-red-800">{error}</p>
              <button
                type="button"
                onClick={loadFeed}
                className="px-4 py-2 bg-red-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : (data?.totalPublished || 0) === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-3">
              <Newspaper className="w-10 h-10 text-slate-300 mx-auto" />
              <h2 className="font-display text-lg font-bold text-slate-900">{t.newsEmptyTitle}</h2>
              <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
                {t.newsEmptyHint}
              </p>
            </div>
          ) : (
            <div className="space-y-8">
              {/* Pinned Important Announcements Banner */}
              {pinnedPosts.length > 0 && selectedCategory === 'All' && !searchQuery.trim() && (
                <section className="bg-amber-50/70 border border-amber-200 rounded-xl divide-y divide-amber-200/70">
                  {pinnedPosts.slice(0, 3).map((pin) => {
                    const loc = getLocalizedNewsText(pin, language);
                    return (
                      <button
                        key={pin.id}
                        type="button"
                        onClick={() => openArticle(pin.slug || pin.id)}
                        className="w-full text-left px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-amber-100/50 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Pin className="w-4 h-4 text-[#B45309] shrink-0" />
                          <div className="min-w-0">
                            <span className="text-[11px] font-semibold text-[#B45309] block">
                              Pinned · {renderCategoryLabel(pin.category)}
                              {pin.priority !== 'Normal' ? ` · ${pin.priority}` : ''}
                            </span>
                            <span className="text-sm font-bold text-slate-900 truncate block">
                              {loc.title}
                            </span>
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-[#065F46] shrink-0">
                          Read Notice →
                        </span>
                      </button>
                    );
                  })}
                </section>
              )}

              {/* Featured News Section */}
              {leadFeatured && (
                <section className="space-y-4">
                  <h2 className="font-display text-xl font-bold text-[#0B2545]">{t.newsFeaturedHeading}</h2>
                  <div className="grid lg:grid-cols-12 gap-5 items-stretch">
                    {/* Lead Featured Card */}
                    <button
                      type="button"
                      onClick={() => openArticle(leadFeatured.slug || leadFeatured.id)}
                      className="group lg:col-span-7 text-left bg-white border border-slate-200 rounded-2xl overflow-hidden hover:border-[#065F46]/50 transition-colors flex flex-col cursor-pointer"
                    >
                      {renderCoverImage(leadFeatured, 'h-60 sm:h-72 w-full')}
                      <div className="p-6 space-y-3 flex-1 flex flex-col justify-between">
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                            <span className="font-semibold text-[#065F46]">
                              {renderCategoryLabel(leadFeatured.category)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{formatDateOnly(leadFeatured.publishedAt)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{leadFeatured.authorName}</span>
                          </div>
                          <h3 className="font-display text-xl sm:text-2xl font-bold text-[#0B2545] group-hover:text-[#065F46] text-balance">
                            {getLocalizedNewsText(leadFeatured, language).title}
                          </h3>
                          <p className="text-sm text-slate-600 leading-relaxed line-clamp-3">
                            {getLocalizedNewsText(leadFeatured, language).summary}
                          </p>
                          {leadFeatured.fareDetails && (
                            <div className="pt-2 text-xs font-mono text-[#065F46] font-semibold tabular-nums">
                              {leadFeatured.fareDetails.routeName}:{' '}
                              {leadFeatured.fareDetails.previousFareEtb !== undefined && (
                                <span className="line-through text-slate-400 mr-1.5">
                                  {leadFeatured.fareDetails.previousFareEtb} ETB
                                </span>
                              )}
                              {leadFeatured.fareDetails.officialFareEtb} ETB · Effective{' '}
                              {formatDateOnly(leadFeatured.fareDetails.effectiveDate)}
                            </div>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#065F46] pt-2">
                          <span>Read Full Announcement</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </button>

                    {/* Secondary Featured Stack */}
                    {secondaryFeatured.length > 0 && (
                      <div className="lg:col-span-5 flex flex-col gap-3">
                        {secondaryFeatured.map((item) => {
                          const loc = getLocalizedNewsText(item, language);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => openArticle(item.slug || item.id)}
                              className="group text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-[#065F46]/50 transition-colors flex gap-4 items-start flex-1 cursor-pointer"
                            >
                              {item.featuredImage?.id && (
                                <img
                                  src={getNewsMediaUrl(item.featuredImage.id)}
                                  alt={loc.title}
                                  referrerPolicy="no-referrer"
                                  className="w-24 h-20 rounded-lg object-cover shrink-0 bg-slate-100"
                                />
                              )}
                              <div className="min-w-0 space-y-1.5">
                                <p className="text-[11px] text-slate-500 tabular-nums">
                                  <span className="font-semibold text-[#065F46]">
                                    {renderCategoryLabel(item.category)}
                                  </span>
                                  {' · '}
                                  {formatDateOnly(item.publishedAt)}
                                </p>
                                <h3 className="text-sm font-bold text-[#0B2545] group-hover:text-[#065F46] line-clamp-2">
                                  {loc.title}
                                </h3>
                                <p className="text-xs text-slate-500 line-clamp-2">{loc.summary}</p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* Latest Announcements & Updates Grid */}
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-xl font-bold text-[#0B2545]">
                    {selectedCategory === 'All'
                      ? t.newsLatestHeading
                      : renderCategoryLabel(selectedCategory)}
                  </h2>
                  <span className="text-xs text-slate-500 tabular-nums">
                    Showing {filteredPosts.length} {filteredPosts.length === 1 ? 'article' : 'articles'}
                  </span>
                </div>

                {filteredPosts.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                    No published news articles match your current category or search query.
                  </div>
                ) : (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {filteredPosts.map((post) => {
                      const loc = getLocalizedNewsText(post, language);
                      return (
                        <button
                          key={post.id}
                          type="button"
                          onClick={() => openArticle(post.slug || post.id)}
                          className="group text-left bg-white border border-slate-200 rounded-xl overflow-hidden hover:border-[#065F46]/50 transition-colors flex flex-col cursor-pointer"
                        >
                          {renderCoverImage(post, 'h-44 w-full')}
                          <div className="p-5 space-y-2.5 flex-1 flex flex-col justify-between">
                            <div className="space-y-2">
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 tabular-nums">
                                <span className="font-semibold text-[#065F46]">
                                  {renderCategoryLabel(post.category)}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1">
                                  <Calendar className="w-3 h-3" />
                                  {formatDateOnly(post.publishedAt)}
                                </span>
                                {post.isPinned && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-semibold text-[#B45309]">Pinned</span>
                                  </>
                                )}
                              </div>

                              <h3 className="font-display text-base font-bold text-[#0B2545] group-hover:text-[#065F46] line-clamp-2">
                                {loc.title}
                              </h3>

                              <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                                {loc.summary}
                              </p>

                              {post.fareDetails && (
                                <div className="pt-1.5 text-[11px] font-mono text-[#065F46] font-semibold tabular-nums">
                                  {post.fareDetails.routeName} ({post.fareDetails.vehicleType}
                                  {post.fareDetails.vehicleLevel ? ` L${post.fareDetails.vehicleLevel}` : ''}) · {post.fareDetails.officialFareEtb} ETB (Eff.{' '}
                                  {formatDateOnly(post.fareDetails.effectiveDate)})
                                </div>
                              )}
                            </div>

                            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                              <span className="truncate">{post.authorName}</span>
                              <span className="shrink-0 flex items-center gap-2">
                                {post.documents.length > 0 && (
                                  <span className="inline-flex items-center gap-0.5 text-slate-600">
                                    <FileText className="w-3 h-3" /> {post.documents.length} PDF
                                  </span>
                                )}
                                <span className="font-semibold text-[#065F46]">Read →</span>
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
};
