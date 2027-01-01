import {
  Archive,
  Bell,
  CalendarClock,
  CheckCircle2,
  Eye,
  FileText,
  Globe,
  History,
  Image as ImageIcon,
  Newspaper,
  Pencil,
  Pin,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Card,
  Checkbox,
  Input,
  Label,
  Select,
  TabButton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from '@/components/ui';
import type { TranslationBundle } from '@/i18n/translations';
import {
  type AdminNewsBundle,
  apiRequest,
  formatDateTimeEAT,
  getNewsMediaUrl,
} from '@/lib/api';
import {
  NEWS_CATEGORIES,
  type LanguageCode,
  type NewsAudienceTarget,
  type NewsCategory,
  type NewsMediaItem,
  type NewsPost,
  type NewsPriority,
  type NewsStatus,
  type UserAccount,
} from '@/types';
import { PublicNewsPortal } from './PublicNewsPortal';

interface AdminNewsManagerProps {
  user: UserAccount;
  token: string;
  t: TranslationBundle;
  language: LanguageCode;
  onRefreshPublic: () => void;
}

type AdminNewsFilter = 'all' | 'published' | 'scheduled' | 'drafts' | 'archived' | 'expired' | 'fare_history';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read file.'));
    };
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

function toLocalDatetimeInput(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const AdminNewsManager: React.FC<AdminNewsManagerProps> = ({
  user,
  token,
  t,
  language,
  onRefreshPublic,
}) => {
  const [bundle, setBundle] = useState<AdminNewsBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [filterTab, setFilterTab] = useState<AdminNewsFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Editor state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [langTab, setLangTab] = useState<'en' | 'om' | 'am'>('en');
  const [saving, setSaving] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [omTitle, setOmTitle] = useState('');
  const [omSummary, setOmSummary] = useState('');
  const [omContent, setOmContent] = useState('');
  const [amTitle, setAmTitle] = useState('');
  const [amSummary, setAmSummary] = useState('');
  const [amContent, setAmContent] = useState('');

  const [category, setCategory] = useState<NewsCategory>('Station News');
  const [priority, setPriority] = useState<NewsPriority>('Normal');
  const [status, setStatus] = useState<NewsStatus>('Published');
  const [scheduledFor, setScheduledFor] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [authorDepartment, setAuthorDepartment] = useState('Adama City Transport Agency');
  const [notifyUsersOnPublish, setNotifyUsersOnPublish] = useState(true);
  const [targetAudience, setTargetAudience] = useState<NewsAudienceTarget[]>(['all']);

  // Media attachments
  const [featuredImage, setFeaturedImage] = useState<NewsMediaItem | null>(null);
  const [galleryImages, setGalleryImages] = useState<NewsMediaItem[]>([]);
  const [documents, setDocuments] = useState<NewsMediaItem[]>([]);

  // Fare update fields
  const [fareRouteId, setFareRouteId] = useState('rt-1');
  const [fareVehicleType, setFareVehicleType] = useState('Coach Bus');
  const [fareVehicleLevel, setFareVehicleLevel] = useState<1 | 2 | 3>(1);
  const [fareAmountEtb, setFareAmountEtb] = useState('');
  const [fareEffectiveDate, setFareEffectiveDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [fareAuthorityRef, setFareAuthorityRef] = useState('');
  const [fareApprovalNotes, setFareApprovalNotes] = useState('');

  const canPublishFares = user.role === 'station_admin' || user.role === 'super_admin';

  const loadAdminNews = useCallback(async () => {
    try {
      const res = await apiRequest<AdminNewsBundle>('/api/admin/news', { token });
      setBundle(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load news management console.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadAdminNews();
  }, [loadAdminNews]);

  function resetEditor() {
    setEditingId(null);
    setLangTab('en');
    setTitle('');
    setSummary('');
    setContent('');
    setOmTitle('');
    setOmSummary('');
    setOmContent('');
    setAmTitle('');
    setAmSummary('');
    setAmContent('');
    setCategory('Station News');
    setPriority('Normal');
    setStatus('Published');
    setScheduledFor('');
    setExpiresAt('');
    setIsFeatured(false);
    setIsPinned(false);
    setAuthorDepartment('Adama City Transport Agency');
    setNotifyUsersOnPublish(true);
    setTargetAudience(['all']);
    setFeaturedImage(null);
    setGalleryImages([]);
    setDocuments([]);
    setFareRouteId(bundle?.routes[0]?.id || 'rt-1');
    setFareVehicleType('Coach Bus');
    setFareVehicleLevel(1);
    setFareAmountEtb('');
    setFareEffectiveDate(new Date().toISOString().slice(0, 10));
    setFareAuthorityRef('');
    setFareApprovalNotes('');
  }

  function openNewPost() {
    resetEditor();
    setEditorOpen(true);
    setFeedback(null);
    setError(null);
  }

  function openEditPost(post: NewsPost) {
    setEditingId(post.id);
    setLangTab('en');
    setTitle(post.title);
    setSummary(post.summary);
    setContent(post.content);
    setOmTitle(post.translations?.om?.title || '');
    setOmSummary(post.translations?.om?.summary || '');
    setOmContent(post.translations?.om?.content || '');
    setAmTitle(post.translations?.am?.title || '');
    setAmSummary(post.translations?.am?.summary || '');
    setAmContent(post.translations?.am?.content || '');
    setCategory(post.category);
    setPriority(post.priority);
    setStatus(post.status);
    setScheduledFor(toLocalDatetimeInput(post.scheduledFor));
    setExpiresAt(post.expiresAt ? post.expiresAt.slice(0, 10) : '');
    setIsFeatured(post.isFeatured);
    setIsPinned(post.isPinned);
    setAuthorDepartment(post.authorDepartment || 'Adama City Transport Agency');
    setNotifyUsersOnPublish(post.notifyUsersOnPublish);
    setTargetAudience(post.targetAudience?.length ? post.targetAudience : ['all']);
    setFeaturedImage(post.featuredImage || null);
    setGalleryImages(post.galleryImages || []);
    setDocuments(post.documents || []);
    if (post.fareDetails) {
      setFareRouteId(post.fareDetails.routeId);
      setFareVehicleType(post.fareDetails.vehicleType);
      setFareVehicleLevel(post.fareDetails.vehicleLevel || 1);
      setFareAmountEtb(String(post.fareDetails.officialFareEtb));
      setFareEffectiveDate(post.fareDetails.effectiveDate.slice(0, 10));
      setFareAuthorityRef(post.fareDetails.authorityRef);
      setFareApprovalNotes(post.fareDetails.approvalNotes || '');
    } else {
      setFareRouteId(bundle?.routes[0]?.id || 'rt-1');
      setFareVehicleType('Coach Bus');
      setFareVehicleLevel(1);
      setFareAmountEtb('');
      setFareEffectiveDate(new Date().toISOString().slice(0, 10));
      setFareAuthorityRef('');
      setFareApprovalNotes('');
    }
    setEditorOpen(true);
    setFeedback(null);
    setError(null);
  }

  const currentTariffForSelection = useMemo(() => {
    if (!bundle) return undefined;
    return bundle.tariffs.find(
      (tf) =>
        tf.routeId === fareRouteId &&
        tf.vehicleType === fareVehicleType &&
        (fareVehicleType !== 'Minibus' || (tf.vehicleLevel || 1) === fareVehicleLevel)
    );
  }, [bundle, fareRouteId, fareVehicleType, fareVehicleLevel]);

  async function uploadSingleFile(file: File, kind: 'image' | 'pdf'): Promise<NewsMediaItem> {
    const maxBytes = kind === 'image' ? 3 * 1024 * 1024 : 6 * 1024 * 1024;
    if (file.size > maxBytes) {
      throw new Error(
        kind === 'image'
          ? `${file.name} exceeds 3 MB image limit.`
          : `${file.name} exceeds 6 MB PDF limit.`
      );
    }
    const dataUrl = await readFileAsDataUrl(file);
    const res = await apiRequest<{ media: NewsMediaItem }>('/api/admin/news/upload', {
      method: 'POST',
      token,
      body: {
        fileName: file.name,
        kind,
        dataUrl,
      },
    });
    return res.media;
  }

  async function handleFeaturedImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingMedia(true);
    setError(null);
    try {
      const media = await uploadSingleFile(file, 'image');
      setFeaturedImage(media);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Featured image upload failed.');
    } finally {
      setUploadingMedia(false);
    }
  }

  async function handleGalleryUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setUploadingMedia(true);
    setError(null);
    try {
      const uploaded: NewsMediaItem[] = [];
      for (const f of files.slice(0, 8 - galleryImages.length)) {
        uploaded.push(await uploadSingleFile(f, 'image'));
      }
      setGalleryImages((prev) => [...prev, ...uploaded].slice(0, 8));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gallery image upload failed.');
    } finally {
      setUploadingMedia(false);
    }
  }

  async function handlePdfUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setUploadingMedia(true);
    setError(null);
    try {
      const uploaded: NewsMediaItem[] = [];
      for (const f of files.slice(0, 6 - documents.length)) {
        uploaded.push(await uploadSingleFile(f, 'pdf'));
      }
      setDocuments((prev) => [...prev, ...uploaded].slice(0, 6));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF upload failed.');
    } finally {
      setUploadingMedia(false);
    }
  }

  function buildPayload(overrideStatus?: NewsStatus) {
    const finalStatus = overrideStatus || status;
    const selectedRoute = bundle?.routes.find((r) => r.id === fareRouteId);

    return {
      title: title.trim(),
      summary: summary.trim(),
      content: content.trim(),
      category,
      status: finalStatus,
      priority,
      isFeatured,
      isPinned,
      featuredImage,
      galleryImages,
      documents,
      scheduledFor: finalStatus === 'Scheduled' && scheduledFor ? new Date(scheduledFor).toISOString() : undefined,
      expiresAt: expiresAt ? `${expiresAt}T23:59:59.000Z` : null,
      authorDepartment: authorDepartment.trim(),
      translations: {
        ...(omTitle.trim() || omContent.trim()
          ? { om: { title: omTitle.trim(), summary: omSummary.trim(), content: omContent.trim() } }
          : {}),
        ...(amTitle.trim() || amContent.trim()
          ? { am: { title: amTitle.trim(), summary: amSummary.trim(), content: amContent.trim() } }
          : {}),
      },
      fareDetails:
        category === 'Transport Fare Updates'
          ? {
              routeId: fareRouteId,
              routeName: selectedRoute?.name || fareRouteId,
              vehicleType: fareVehicleType,
              vehicleLevel: fareVehicleType === 'Minibus' ? fareVehicleLevel : undefined,
              officialFareEtb: Number(fareAmountEtb),
              previousFareEtb: currentTariffForSelection?.officialFareEtb,
              effectiveDate: fareEffectiveDate,
              authorityRef: fareAuthorityRef.trim(),
              approvalNotes: fareApprovalNotes.trim() || undefined,
            }
          : undefined,
      notifyUsersOnPublish,
      targetAudience,
    };
  }

  function buildPreviewPost(): NewsPost {
    const selectedRoute = bundle?.routes.find((r) => r.id === fareRouteId);
    const nowIso = new Date().toISOString();
    return {
      id: editingId || 'preview-draft',
      slug: 'preview-draft',
      title: title.trim() || 'Untitled Station Announcement',
      summary: summary.trim() || content.trim().slice(0, 160) || 'Announcement summary preview...',
      content: content.trim() || 'Enter detailed article body text to preview here.',
      category,
      status,
      priority,
      isFeatured,
      isPinned,
      featuredImage,
      galleryImages,
      documents,
      publishedAt: status === 'Scheduled' && scheduledFor ? new Date(scheduledFor).toISOString() : nowIso,
      scheduledFor: status === 'Scheduled' && scheduledFor ? new Date(scheduledFor).toISOString() : undefined,
      expiresAt: expiresAt ? `${expiresAt}T23:59:59.000Z` : undefined,
      authorId: user.id,
      authorName: user.fullName,
      authorRole: user.role,
      authorDepartment,
      translations: {
        ...(omTitle.trim() || omContent.trim()
          ? { om: { title: omTitle.trim(), summary: omSummary.trim(), content: omContent.trim() } }
          : {}),
        ...(amTitle.trim() || amContent.trim()
          ? { am: { title: amTitle.trim(), summary: amSummary.trim(), content: amContent.trim() } }
          : {}),
      },
      fareDetails:
        category === 'Transport Fare Updates'
          ? {
              routeId: fareRouteId,
              routeName: selectedRoute?.name || fareRouteId,
              vehicleType: fareVehicleType,
              vehicleLevel: fareVehicleType === 'Minibus' ? fareVehicleLevel : undefined,
              officialFareEtb: Number(fareAmountEtb) || 0,
              previousFareEtb: currentTariffForSelection?.officialFareEtb,
              effectiveDate: fareEffectiveDate,
              authorityRef: fareAuthorityRef.trim() || 'PENDING-REF',
              approvedByName: user.fullName,
              approvedByRole: user.role,
              approvalNotes: fareApprovalNotes.trim() || undefined,
            }
          : undefined,
      notifyUsersOnPublish,
      targetAudience,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }

  async function handleSavePost(overrideStatus?: NewsStatus) {
    setError(null);
    setFeedback(null);
    setSaving(true);
    try {
      const payload = buildPayload(overrideStatus);
      if (editingId) {
        await apiRequest(`/api/admin/news/${editingId}`, {
          method: 'PATCH',
          token,
          body: payload,
        });
        setFeedback(`Updated "${payload.title}" (${payload.status}).`);
      } else {
        await apiRequest('/api/admin/news', {
          method: 'POST',
          token,
          body: payload,
        });
        setFeedback(
          payload.status === 'Published'
            ? `Published "${payload.title}" to the Public News Portal.`
            : `Saved "${payload.title}" as ${payload.status}.`
        );
      }
      setEditorOpen(false);
      resetEditor();
      await loadAdminNews();
      onRefreshPublic();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save news post.');
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickPatch(post: NewsPost, patch: Record<string, unknown>, msg: string) {
    setError(null);
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/news/${post.id}`, {
        method: 'PATCH',
        token,
        body: patch,
      });
      setFeedback(msg);
      await loadAdminNews();
      onRefreshPublic();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  }

  async function handleDeletePost(post: NewsPost) {
    setError(null);
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/news/${post.id}`, {
        method: 'DELETE',
        token,
      });
      setConfirmDeleteId(null);
      setFeedback(`Deleted "${post.title}".`);
      await loadAdminNews();
      onRefreshPublic();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  function toggleAudience(aud: NewsAudienceTarget) {
    if (aud === 'all') {
      setTargetAudience(['all']);
      return;
    }
    setTargetAudience((prev) => {
      const withoutAll = prev.filter((x) => x !== 'all');
      const next = withoutAll.includes(aud) ? withoutAll.filter((x) => x !== aud) : [...withoutAll, aud];
      return next.length === 0 ? ['all'] : next;
    });
  }

  const filteredPosts = useMemo(() => {
    if (!bundle) return [];
    const nowMs = Date.now();
    const q = searchQuery.trim().toLowerCase();
    return bundle.posts.filter((p) => {
      const isExpired = p.status === 'Published' && p.expiresAt && new Date(p.expiresAt).getTime() <= nowMs;
      if (filterTab === 'published' && (p.status !== 'Published' || isExpired)) return false;
      if (filterTab === 'scheduled' && p.status !== 'Scheduled') return false;
      if (filterTab === 'drafts' && p.status !== 'Draft') return false;
      if (filterTab === 'archived' && p.status !== 'Archived') return false;
      if (filterTab === 'expired' && !isExpired) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q) ||
        (p.fareDetails?.routeName || '').toLowerCase().includes(q) ||
        (p.fareDetails?.authorityRef || '').toLowerCase().includes(q)
      );
    });
  }, [bundle, filterTab, searchQuery]);

  if (loading && !bundle) {
    return (
      <Card className="p-8 text-center text-xs text-slate-500">
        Loading News &amp; Announcements Management Studio...
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Action Bar */}
      <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#065F46]">
            <ShieldCheck className="w-4 h-4" />
            <span>Authorized News &amp; Official Fare Publishing Studio</span>
          </div>
          <h3 className="text-base font-bold text-slate-900">
            News, Announcements &amp; Transport Information Management
          </h3>
          <p className="text-xs text-slate-500">
            Create, translate (EN / OM / AM), schedule, pin, preview, and publish verified station news or official transport fare directives.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            type="button"
            onClick={loadAdminNews}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync</span>
          </Button>
          <Button
            type="button"
            onClick={openNewPost}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create News Post</span>
          </Button>
        </div>
      </Card>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-[#065F46] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-800">
          {error}
        </div>
      )}

      {/* KPI Summary Strip */}
      {bundle && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 tabular-nums">
          {[
            { label: 'Active Published', val: bundle.stats.published },
            { label: 'Scheduled', val: bundle.stats.scheduled },
            { label: 'Drafts', val: bundle.stats.drafts },
            { label: 'Pinned', val: bundle.stats.pinned },
            { label: 'Fare Directives', val: bundle.stats.fareUpdates },
            { label: 'Archived / Expired', val: bundle.stats.archived + bundle.stats.expired },
          ].map((k) => (
            <Card key={k.label} className="p-3.5">
              <span className="text-[11px] text-slate-500 block">{k.label}</span>
              <span className="font-mono text-xl font-bold text-slate-900 mt-0.5 block">{k.val}</span>
            </Card>
          ))}
        </div>
      )}

      {/* CREATE / EDIT MODAL OR INLINE EDITOR */}
      {editorOpen && (
        <div className="bg-white border border-slate-300 rounded-2xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h4 className="text-base font-bold text-[#0B2545]">
                {editingId ? 'Edit Station News Post' : 'Create New Station News / Announcement'}
              </h4>
              <p className="text-xs text-slate-500">
                Author: <strong>{user.fullName}</strong> ({user.role.replace('_', ' ')})
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#0B2545] text-[#0B2545] hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview Post</span>
              </button>
              <Button
                size="icon"
                variant="ghost"
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label="Close editor"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
          </div>

          {/* Core Settings Grid */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <Label className="block mb-1">Category *</Label>
              <Select
                value={category}
                onChange={(e) => setCategory(e.target.value as NewsCategory)}
                className="w-full"
              >
                {NEWS_CATEGORIES.map((cat) => (
                  <option
                    key={cat}
                    value={cat}
                    disabled={cat === 'Transport Fare Updates' && !canPublishFares}
                  >
                    {cat}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label className="block mb-1">Priority</Label>
              <Select
                value={priority}
                onChange={(e) => setPriority(e.target.value as NewsPriority)}
                className="w-full"
              >
                <option value="Normal">Normal</option>
                <option value="Important">Important</option>
                <option value="Urgent">Urgent</option>
              </Select>
            </div>

            <div>
              <Label className="block mb-1">Publication Status</Label>
              <Select
                value={status}
                onChange={(e) => setStatus(e.target.value as NewsStatus)}
                className="w-full"
              >
                <option value="Published">Publish Immediately</option>
                <option value="Scheduled">Schedule Publication</option>
                <option value="Draft">Save as Draft</option>
                <option value="Archived">Archive</option>
              </Select>
            </div>

            <div>
              <Label className="block mb-1">Issuing Department</Label>
              <Input
                type="text"
                value={authorDepartment}
                onChange={(e) => setAuthorDepartment(e.target.value)}
                className="w-full"
              />
            </div>
          </div>

          {/* Schedule & Expiration Row */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 items-end">
            {status === 'Scheduled' && (
              <div>
                <Label className="block mb-1">
                  Scheduled Publication Date &amp; Time *
                </Label>
                <Input
                  type="datetime-local"
                  value={scheduledFor}
                  onChange={(e) => setScheduledFor(e.target.value)}
                  className="w-full"
                />
              </div>
            )}

            <div>
              <Label className="block mb-1">
                Expiration Date (Optional)
              </Label>
              <Input
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="w-full"
              />
            </div>

            <div className="flex flex-wrap gap-4 py-2 text-xs">
              <Label className="inline-flex items-center gap-2 cursor-pointer">
                <Checkbox
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                />
                <Pin className="w-3.5 h-3.5 text-[#B45309]" />
                <span>Pin Important</span>
              </Label>

              <Label className="inline-flex items-center gap-2 cursor-pointer">
                <Checkbox
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                />
                <Star className="w-3.5 h-3.5 text-[#0284C7]" />
                <span>Featured Story</span>
              </Label>

              <Label className="inline-flex items-center gap-2 cursor-pointer">
                <Checkbox
                  checked={notifyUsersOnPublish}
                  onChange={(e) => setNotifyUsersOnPublish(e.target.checked)}
                />
                <Bell className="w-3.5 h-3.5 text-[#065F46]" />
                <span>Notify Registered Users</span>
              </Label>
            </div>
          </div>

          {notifyUsersOnPublish && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-700">Notification Audience:</span>
              {(
                [
                  ['all', 'All Registered Users'],
                  ['passenger', 'Passengers'],
                  ['driver', 'Drivers'],
                  ['company_admin', 'Transport Companies'],
                ] as const
              ).map(([aud, lbl]) => {
                const active = targetAudience.includes(aud);
                return (
                  <TabButton
                    active={active}
                    look="outline"
                    key={aud}
                    type="button"
                    onClick={() => toggleAudience(aud)}
                  >
                    {lbl}
                  </TabButton>
                );
              })}
            </div>
          )}

          {/* OFFICIAL TRANSPORT FARE GOVERNANCE SECTION */}
          {category === 'Transport Fare Updates' && (
            <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#065F46]">
                  <Receipt className="w-4 h-4" />
                  <span>Official Transport Fare Directive &amp; Historical Preservation</span>
                </div>
                <span className="text-[11px] font-medium text-slate-600">
                  Authorized Official: <strong>{user.fullName}</strong> ({user.role.replace('_', ' ')})
                </span>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="lg:col-span-2">
                  <Label className="block mb-1">Route *</Label>
                  <Select
                    value={fareRouteId}
                    onChange={(e) => setFareRouteId(e.target.value)}
                    className="w-full"
                  >
                    {(bundle?.routes || []).map((rt) => (
                      <option key={rt.id} value={rt.id}>
                        {rt.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <Label className="block mb-1">Vehicle Type *</Label>
                  <Select
                    value={fareVehicleType}
                    onChange={(e) => setFareVehicleType(e.target.value)}
                    className="w-full"
                  >
                    <option value="Coach Bus">Coach Bus</option>
                    <option value="Express Coach">Express Coach</option>
                    <option value="Mid-Bus">Mid-Bus</option>
                    <option value="Minibus">Minibus</option>
                  </Select>
                </div>

                {fareVehicleType === 'Minibus' && (
                  <div>
                    <Label className="block mb-1">Minibus Level *</Label>
                    <Select
                      value={fareVehicleLevel}
                      onChange={(e) => setFareVehicleLevel(Number(e.target.value) as 1 | 2 | 3)}
                      className="w-full"
                    >
                      <option value={1}>Level 1</option>
                      <option value={2}>Level 2</option>
                      <option value={3}>Level 3</option>
                    </Select>
                  </div>
                )}

                <div>
                  <Label className="block mb-1">
                    New Official Fare (ETB) *
                  </Label>
                  <Input
                    type="number"
                    min={1}
                    step="1"
                    value={fareAmountEtb}
                    onChange={(e) => setFareAmountEtb(e.target.value)}
                    placeholder="e.g. 200"
                    className="w-full font-mono"
                  />
                </div>

                <div>
                  <Label className="block mb-1">Effective Date *</Label>
                  <Input
                    type="date"
                    value={fareEffectiveDate}
                    onChange={(e) => setFareEffectiveDate(e.target.value)}
                    className="w-full"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3 items-center">
                <div>
                  <Label className="block mb-1">
                    Official Approval Reference *
                  </Label>
                  <Input
                    type="text"
                    value={fareAuthorityRef}
                    onChange={(e) => setFareAuthorityRef(e.target.value)}
                    placeholder="e.g. OTB-DIR-2026-22"
                    className="w-full font-mono"
                  />
                </div>

                <div>
                  <Label className="block mb-1">
                    Approval / Directive Notes
                  </Label>
                  <Input
                    type="text"
                    value={fareApprovalNotes}
                    onChange={(e) => setFareApprovalNotes(e.target.value)}
                    placeholder="Approved by Oromia Transport Bureau"
                    className="w-full"
                  />
                </div>

                <div className="p-2.5 rounded-lg bg-white border border-emerald-200 text-xs tabular-nums">
                  <span className="text-[11px] text-slate-500 block">Preserved Previous Fare</span>
                  <span className="font-mono font-bold text-slate-900">
                    {currentTariffForSelection
                      ? `${currentTariffForSelection.officialFareEtb} ETB (Ref: ${currentTariffForSelection.authorityRef})`
                      : 'No prior tariff on file'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Multilingual Title, Summary & Content Tabs */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#065F46]" />
                <span>Article Content &amp; Multilingual Translations</span>
              </span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    ['en', 'English (Primary) *'],
                    ['om', 'Afaan Oromo (om)'],
                    ['am', 'Amharic (አማርኛ)'],
                  ] as const
                ).map(([code, label]) => (
                  <TabButton
                    active={langTab === code}
                    look="segment"
                    key={code}
                    type="button"
                    onClick={() => setLangTab(code)}
                  >
                    {label}
                  </TabButton>
                ))}
              </div>
            </div>

            {langTab === 'en' && (
              <div className="space-y-3">
                <div>
                  <Label className="block mb-1">Headline (English) *</Label>
                  <Input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Enter official news headline..."
                    className="w-full"
                  />
                </div>
                <div>
                  <Label className="block mb-1">Short Summary (English)</Label>
                  <Input
                    type="text"
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder="Brief 1-2 sentence summary shown on news cards and alerts..."
                    className="w-full"
                  />
                </div>
                <div>
                  <Label className="block mb-1">Detailed Description (English) *</Label>
                  <Textarea
                    rows={6}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Write the full announcement, operational instructions, or transport directive details..."
                    className="w-full"
                  />
                </div>
              </div>
            )}

            {langTab === 'om' && (
              <div className="space-y-3">
                <div>
                  <Label className="block mb-1">Mata Duree (Afaan Oromo)</Label>
                  <Input
                    type="text"
                    value={omTitle}
                    onChange={(e) => setOmTitle(e.target.value)}
                    placeholder="Mata duree oduu ykn beeksisa Afaan Oromootiin galchi..."
                    className="w-full"
                  />
                </div>
                <div>
                  <Label className="block mb-1">Cuunfaa Gabaabaa (Afaan Oromo)</Label>
                  <Input
                    type="text"
                    value={omSummary}
                    onChange={(e) => setOmSummary(e.target.value)}
                    placeholder="Cuunfaa gabaabaa Afaan Oromootiin..."
                    className="w-full"
                  />
                </div>
                <div>
                  <Label className="block mb-1">Ibsa Bal’aa (Afaan Oromo)</Label>
                  <Textarea
                    rows={6}
                    value={omContent}
                    onChange={(e) => setOmContent(e.target.value)}
                    placeholder="Ibsa guutuu Afaan Oromootiin..."
                    className="w-full"
                  />
                </div>
              </div>
            )}

            {langTab === 'am' && (
              <div className="space-y-3">
                <div>
                  <Label className="block mb-1">ርዕስ (አማርኛ)</Label>
                  <Input
                    type="text"
                    value={amTitle}
                    onChange={(e) => setAmTitle(e.target.value)}
                    placeholder="የዜና ወይም የማስታወቂያ ርዕስ በአማርኛ ያስገቡ..."
                    className="w-full"
                  />
                </div>
                <div>
                  <Label className="block mb-1">አጭር ማጠቃለያ (አማርኛ)</Label>
                  <Input
                    type="text"
                    value={amSummary}
                    onChange={(e) => setAmSummary(e.target.value)}
                    placeholder="አጭር ማጠቃለያ በአማርኛ..."
                    className="w-full"
                  />
                </div>
                <div>
                  <Label className="block mb-1">ዝርዝር መግለጫ (አማርኛ)</Label>
                  <Textarea
                    rows={6}
                    value={amContent}
                    onChange={(e) => setAmContent(e.target.value)}
                    placeholder="ሙሉ ዝርዝር መረጃ በአማርኛ..."
                    className="w-full"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Media & PDF Document Uploaders */}
          <div className="grid md:grid-cols-3 gap-4 pt-2 border-t border-slate-200">
            {/* Featured Image */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-[#065F46]" />
                  <span>Featured Image</span>
                </span>
                <Label className="text-[11px] font-semibold text-[#065F46] hover:underline cursor-pointer">
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleFeaturedImageUpload}
                    className="hidden"
                  />
                  {featuredImage ? 'Replace' : 'Upload'}
                </Label>
              </div>
              {featuredImage ? (
                <div className="space-y-1.5">
                  <img
                    src={getNewsMediaUrl(featuredImage.id)}
                    alt={featuredImage.fileName}
                    referrerPolicy="no-referrer"
                    className="w-full h-24 object-cover rounded-lg border border-slate-200"
                  />
                  <div className="flex items-center justify-between text-[11px] text-slate-600">
                    <span className="truncate">{featuredImage.fileName}</span>
                    <Button
                      variant="link"
                      type="button"
                      onClick={() => setFeaturedImage(null)}
                      className="shrink-0 ml-2 text-red-600"
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">PNG, JPG, or WebP up to 3 MB.</p>
              )}
            </div>

            {/* Multiple Gallery Images */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5 text-[#0284C7]" />
                  <span>Gallery Images ({galleryImages.length}/8)</span>
                </span>
                <Label className="text-[11px] font-semibold text-[#065F46] hover:underline cursor-pointer">
                  <input
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleGalleryUpload}
                    className="hidden"
                  />
                  Add Photos
                </Label>
              </div>
              {galleryImages.length > 0 ? (
                <div className="grid grid-cols-4 gap-1.5">
                  {galleryImages.map((img) => (
                    <div key={img.id} className="relative group">
                      <img
                        src={getNewsMediaUrl(img.id)}
                        alt={img.fileName}
                        referrerPolicy="no-referrer"
                        className="w-full h-12 object-cover rounded border border-slate-200"
                      />
                      <button
                        type="button"
                        onClick={() => setGalleryImages((prev) => prev.filter((x) => x.id !== img.id))}
                        aria-label="Remove image"
                        className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-600 text-white text-[10px] flex items-center justify-center cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">Upload multiple station or route photos.</p>
              )}
            </div>

            {/* PDF Documents */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#B45309]" />
                  <span>PDF Documents ({documents.length}/6)</span>
                </span>
                <Label className="text-[11px] font-semibold text-[#065F46] hover:underline cursor-pointer">
                  <input
                    type="file"
                    multiple
                    accept="application/pdf"
                    onChange={handlePdfUpload}
                    className="hidden"
                  />
                  Attach PDF
                </Label>
              </div>
              {documents.length > 0 ? (
                <ul className="space-y-1 text-[11px]">
                  {documents.map((doc) => (
                    <li key={doc.id} className="flex items-center justify-between gap-2 bg-white px-2 py-1 rounded border border-slate-200">
                      <span className="truncate text-slate-800">{doc.fileName}</span>
                      <Button
                        variant="link"
                        type="button"
                        onClick={() => setDocuments((prev) => prev.filter((x) => x.id !== doc.id))}
                        className="shrink-0 text-red-600"
                      >
                        Remove
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[11px] text-slate-500">Attach official signed tariff or notice PDFs (max 6 MB).</p>
              )}
            </div>
          </div>

          {/* Save & Publish Footer Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200">
            <span className="text-xs text-slate-500">
              {uploadingMedia ? 'Uploading validated media file...' : 'All articles are stored directly in the station database.'}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                type="button"
                onClick={() => setPreviewOpen(true)}
              >
                Preview
              </Button>
              <Button
                variant="secondary"
                type="button"
                disabled={saving || uploadingMedia}
                onClick={() => handleSavePost('Draft')}
              >
                Save Draft
              </Button>
              <Button
                type="button"
                disabled={saving || uploadingMedia}
                onClick={() => handleSavePost()}
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {saving
                    ? 'Saving...'
                    : status === 'Scheduled'
                    ? 'Schedule Post'
                    : status === 'Archived'
                    ? 'Save Archived'
                    : status === 'Draft'
                    ? 'Save Draft'
                    : editingId
                    ? 'Save & Publish'
                    : 'Publish Now'}
                </span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Filter Tabs & Search */}
      <Card className="p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['all', `All (${bundle?.stats.total || 0})`],
                ['published', `Published (${bundle?.stats.published || 0})`],
                ['scheduled', `Scheduled (${bundle?.stats.scheduled || 0})`],
                ['drafts', `Drafts (${bundle?.stats.drafts || 0})`],
                ['archived', `Archived (${bundle?.stats.archived || 0})`],
                ['expired', `Expired (${bundle?.stats.expired || 0})`],
                ['fare_history', `Fare History (${bundle?.fareHistory.length || 0})`],
              ] as const
            ).map(([tabId, label]) => (
              <TabButton
                active={filterTab === tabId}
                look="segment"
                key={tabId}
                type="button"
                onClick={() => setFilterTab(tabId)}
              >
                {label}
              </TabButton>
            ))}
          </div>

          {filterTab !== 'fare_history' && (
            <div className="relative min-w-[240px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by title, category, or ref..."
                className="w-full pl-8"
              />
            </div>
          )}
        </div>

        {/* Fare History Table */}
        {filterTab === 'fare_history' ? (
          !bundle || bundle.fareHistory.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No historical fare changes recorded yet. Publishing a Transport Fare Update preserves prior fares automatically.
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <Table>
                <TableHead>
                  <TableRow>
                    <TableHeader>Route &amp; Vehicle</TableHeader>
                    <TableHeader className="text-right">Previous Fare</TableHeader>
                    <TableHeader className="text-right">Approved Fare</TableHeader>
                    <TableHeader>Effective Date</TableHeader>
                    <TableHeader>Authority Ref</TableHeader>
                    <TableHeader>Approved By</TableHeader>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {bundle.fareHistory.map((h) => (
                    <TableRow key={h.id}>
                      <TableCell>
                        <span className="font-semibold text-slate-900 block">{h.routeName}</span>
                        <span className="text-slate-500">
                          {h.vehicleType}
                          {h.vehicleLevel ? ` · Level ${h.vehicleLevel}` : ''}
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-mono text-slate-500">
                        {h.previousFareEtb !== undefined ? `${h.previousFareEtb} ETB` : '—'}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-[#065F46]">
                        {h.newFareEtb} ETB
                      </TableCell>
                      <TableCell className="font-mono">{h.effectiveDate}</TableCell>
                      <TableCell className="font-mono font-semibold text-slate-800">{h.authorityRef}</TableCell>
                      <TableCell className="text-slate-700">
                        {h.approvedByName} ({h.approvedByRole.replace('_', ' ')})
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )
        ) : filteredPosts.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-slate-200 rounded-xl space-y-3">
            <Newspaper className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-800">No news posts in this view yet.</p>
              <p className="text-xs text-slate-500">
                Create an official station announcement, route update, or transport fare directive to publish dynamically.
              </p>
            </div>
            <Button
              type="button"
              onClick={openNewPost}
            >
              Create First News Post
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredPosts.map((post) => {
              const isExpired =
                post.status === 'Published' && post.expiresAt && new Date(post.expiresAt).getTime() <= Date.now();
              const statusTone =
                post.status === 'Archived' || isExpired
                  ? 'text-slate-500'
                  : post.status === 'Scheduled'
                  ? 'text-[#0284C7]'
                  : post.status === 'Draft'
                  ? 'text-[#B45309]'
                  : 'text-[#065F46]';
              return (
                <div key={post.id} className="py-4 first:pt-1 last:pb-1 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    {post.featuredImage?.id ? (
                      <img
                        src={getNewsMediaUrl(post.featuredImage.id)}
                        alt={post.title}
                        referrerPolicy="no-referrer"
                        className="w-20 h-16 rounded-lg object-cover shrink-0 border border-slate-200 bg-slate-100"
                      />
                    ) : (
                      <div className="w-20 h-16 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 text-slate-400">
                        {post.fareDetails ? <Receipt className="w-5 h-5" /> : <Newspaper className="w-5 h-5" />}
                      </div>
                    )}

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
                        <span className={`font-bold ${statusTone}`}>
                          {isExpired ? 'Expired' : post.status}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="font-semibold text-slate-700">{post.category}</span>
                        {post.isPinned && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">·</span>
                            <span className="font-semibold text-[#B45309]">Pinned</span>
                          </>
                        )}
                        {post.isFeatured && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">·</span>
                            <span className="font-semibold text-[#0284C7]">Featured</span>
                          </>
                        )}
                        {(post.translations?.om?.title || post.translations?.am?.title) && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">·</span>
                            <span className="text-slate-500">
                              Multilingual: EN
                              {post.translations?.om?.title ? ' / OM' : ''}
                              {post.translations?.am?.title ? ' / AM' : ''}
                            </span>
                          </>
                        )}
                      </div>

                      <h4 className="text-sm font-bold text-slate-900 truncate">{post.title}</h4>

                      <p className="text-xs text-slate-500 tabular-nums">
                        By {post.authorName} ·{' '}
                        {post.status === 'Scheduled' && post.scheduledFor
                          ? `Scheduled for ${formatDateTimeEAT(post.scheduledFor)}`
                          : `Published ${formatDateTimeEAT(post.publishedAt || post.createdAt)}`}
                        {post.fareDetails && (
                          <span className="font-mono font-semibold text-[#065F46]">
                            {' · '}
                            {post.fareDetails.routeName} ({post.fareDetails.officialFareEtb} ETB, Ref: {post.fareDetails.authorityRef})
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <Button
                      variant="secondary"
                      size="sm"
                      type="button"
                      onClick={() => openEditPost(post)}
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Edit</span>
                    </Button>

                    {post.status !== 'Published' && (
                      <Button
                        size="sm"
                        type="button"
                        onClick={() => handleQuickPatch(post, { status: 'Published' }, `Published "${post.title}".`)}
                      >
                        <Send className="w-3 h-3" />
                        <span>Publish</span>
                      </Button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        handleQuickPatch(
                          post,
                          { isPinned: !post.isPinned },
                          post.isPinned ? `Unpinned "${post.title}".` : `Pinned "${post.title}".`
                        )
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border rounded-lg cursor-pointer ${
                        post.isPinned
                          ? 'border-amber-300 bg-amber-50 text-[#B45309]'
                          : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Pin className="w-3 h-3" />
                      <span>{post.isPinned ? 'Unpin' : 'Pin'}</span>
                    </button>

                    {post.status !== 'Archived' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        type="button"
                        onClick={() => handleQuickPatch(post, { status: 'Archived' }, `Archived "${post.title}".`)}
                      >
                        <Archive className="w-3 h-3" />
                        <span>Archive</span>
                      </Button>
                    )}

                    {confirmDeleteId === post.id ? (
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="danger"
                          size="sm"
                          type="button"
                          onClick={() => handleDeletePost(post)}
                        >
                          Confirm Delete
                        </Button>
                        <Button
                          variant="link"
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-slate-600"
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <Button
                        variant="dangerOutline"
                        size="sm"
                        type="button"
                        onClick={() => setConfirmDeleteId(post.id)}
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete</span>
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Live Preview Modal */}
      {previewOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs overflow-y-auto p-4 sm:p-8"
          onClick={() => setPreviewOpen(false)}
        >
          <div className="max-w-5xl mx-auto" onClick={(e) => e.stopPropagation()}>
            <PublicNewsPortal
              t={t}
              language={language}
              onLanguageChange={() => {}}
              previewPost={buildPreviewPost()}
              previewFareHistory={bundle?.fareHistory || []}
              onClosePreview={() => setPreviewOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
