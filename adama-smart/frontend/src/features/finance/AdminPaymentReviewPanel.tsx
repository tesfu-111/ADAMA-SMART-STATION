import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Smartphone,
  X,
  XCircle,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Button,
  Card,
  Checkbox,
  Input,
  Label,
  Modal,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from '@/components/ui';
import { apiRequest, formatDateTimeEAT } from '@/lib/api';
import type { PaymentAccountSettings, TicketPayment, UserRole } from '@/types';

export interface ReviewPaymentItem extends TicketPayment {
  hasReceiptFile?: boolean;
  receiptUrl?: string | null;
  expectedOfficialFareEtb?: number;
  holdStatus?: string | null;
  duplicateReferenceWarning?: boolean;
}

interface ReviewResponse {
  waiting: ReviewPaymentItem[];
  recentReviewed: ReviewPaymentItem[];
  counts: {
    waiting: number;
    approved: number;
    rejected: number;
  };
}

interface AdminPaymentReviewPanelProps {
  token: string;
  userRole: UserRole;
  onChanged?: () => void;
}

export const AdminPaymentReviewPanel: React.FC<AdminPaymentReviewPanelProps> = ({
  token,
  userRole,
  onChanged,
}) => {
  const canEditSettings = userRole === 'station_admin' || userRole === 'super_admin';

  const [tab, setTab] = useState<'review' | 'settings'>('review');
  const [data, setData] = useState<ReviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Rejection modal state
  const [rejectTarget, setRejectTarget] = useState<ReviewPaymentItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Private authenticated receipt viewer modal
  const [previewItem, setPreviewItem] = useState<ReviewPaymentItem | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Payment account settings state
  const [settings, setSettings] = useState<PaymentAccountSettings>({
    telebirrAccountName: '',
    telebirrNumber: '',
    cbeAccountName: '',
    cbeAccountNumber: '',
    isDemoPaymentAccounts: true,
  });
  const [savingSettings, setSavingSettings] = useState(false);

  const loadReviewQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<ReviewResponse>('/api/admin/payments/to-review', { token });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load payments to review.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  const loadPaymentSettings = useCallback(async () => {
    if (!canEditSettings) return;
    try {
      const res = await apiRequest<{ paymentAccounts: PaymentAccountSettings }>(
        '/api/admin/payment-settings',
        { token }
      );
      if (res.paymentAccounts) setSettings(res.paymentAccounts);
    } catch {
      // Keep defaults empty if unauthorized or failed
    }
  }, [token, canEditSettings]);

  useEffect(() => {
    void loadReviewQueue();
    void loadPaymentSettings();
  }, [loadReviewQueue, loadPaymentSettings]);

  // Revoke blob URL on unmount or modal close
  useEffect(() => {
    return () => {
      if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
    };
  }, [previewBlobUrl]);

  const openPrivateReceipt = async (item: ReviewPaymentItem) => {
    if (!item.receiptUrl) return;
    if (previewBlobUrl) {
      URL.revokeObjectURL(previewBlobUrl);
      setPreviewBlobUrl(null);
    }
    setPreviewItem(item);
    setPreviewLoading(true);
    setError(null);
    try {
      const res = await fetch(item.receiptUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        throw new Error('Could not open private receipt file.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      setPreviewBlobUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open receipt.');
      setPreviewItem(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  const closePreview = () => {
    if (previewBlobUrl) {
      URL.revokeObjectURL(previewBlobUrl);
      setPreviewBlobUrl(null);
    }
    setPreviewItem(null);
  };

  const handleApprove = async (item: ReviewPaymentItem) => {
    setBusyId(item.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ ticket?: { ticketCode: string }; message: string }>(
        `/api/admin/payments/${encodeURIComponent(item.id)}/approve`,
        { method: 'POST', token }
      );
      setFeedback(
        `${res.message || 'Payment confirmed'}${res.ticket?.ticketCode ? ` — Issued QR ticket ${res.ticket.ticketCode}` : ''}`
      );
      await loadReviewQueue();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not approve receipt.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setBusyId(rejectTarget.id);
    setError(null);
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/payments/${encodeURIComponent(rejectTarget.id)}/reject`, {
        method: 'POST',
        token,
        body: { reason: rejectReason.trim() },
      });
      setFeedback(`Receipt rejected for ${rejectTarget.bookingCode || rejectTarget.paymentRef}. Passenger notified to re-upload.`);
      setRejectTarget(null);
      setRejectReason('');
      await loadReviewQueue();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reject receipt.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ paymentAccounts: PaymentAccountSettings; message: string }>(
        '/api/admin/payment-settings',
        {
          method: 'PUT',
          token,
          body: settings,
        }
      );
      setSettings(res.paymentAccounts);
      setFeedback('Official Telebirr and CBE payment accounts saved.');
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save payment settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-2xl bg-[#0F2342] text-white p-5 flex flex-wrap items-center justify-between gap-3 border border-[#1D6BFF]/25">
        <div className="space-y-0.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#22D3EE] uppercase">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Manual Payment Verification</span>
          </span>
          <h2 className="font-display text-xl font-bold">Payments to Review</h2>
          <p className="text-xs text-slate-300">
            Verify uploaded Telebirr &amp; CBE receipts against official station accounts before QR tickets are issued.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('review')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              tab === 'review'
                ? 'bg-[#22D3EE] text-[#0F2342]'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            Payments to review ({data?.counts.waiting ?? 0})
          </button>
          {canEditSettings && (
            <button
              type="button"
              onClick={() => setTab('settings')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                tab === 'settings'
                  ? 'bg-[#22D3EE] text-[#0F2342]'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <Settings className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Telebirr &amp; CBE Accounts</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadReviewQueue()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* TAB 1: PAYMENTS TO REVIEW */}
      {tab === 'review' && (
        <div className="space-y-5">
          {/* Counters */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
            <div className="rounded-xl bg-white border border-amber-200 p-4">
              <span className="text-[11px] font-semibold text-amber-700 block">Waiting for review</span>
              <span className="font-mono text-2xl font-black text-amber-700">
                {data?.counts.waiting ?? 0}
              </span>
            </div>
            <div className="rounded-xl bg-white border border-emerald-200 p-4">
              <span className="text-[11px] font-semibold text-emerald-700 block">Approved</span>
              <span className="font-mono text-2xl font-black text-emerald-700">
                {data?.counts.approved ?? 0}
              </span>
            </div>
            <div className="rounded-xl bg-white border border-red-200 p-4">
              <span className="text-[11px] font-semibold text-red-700 block">Rejected</span>
              <span className="font-mono text-2xl font-black text-red-700">
                {data?.counts.rejected ?? 0}
              </span>
            </div>
          </div>

          {/* Pending Receipts Cards */}
          <div className="space-y-3">
            {loading && !data ? (
              <Card className="p-8 text-center text-sm text-slate-500">
                Loading receipts…
              </Card>
            ) : (data?.waiting || []).length === 0 ? (
              <Card className="p-8 text-center space-y-1">
                <Clock className="w-7 h-7 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-[#0F2342]">All caught up</p>
                <p className="text-xs text-slate-500">No payment receipts are waiting for confirmation right now.</p>
              </Card>
            ) : (
              (data?.waiting || []).map((item) => {
                const amountMatches =
                  !item.expectedOfficialFareEtb || item.amountEtb === item.expectedOfficialFareEtb;
                return (
                  <Card
                    key={item.id}
                    className="p-4 sm:p-5 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-black text-[#0F2342]">
                            {item.bookingCode || item.paymentRef}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                            Waiting for confirmation
                          </span>
                          {item.duplicateReferenceWarning && (
                            <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-800 text-[10px] font-bold inline-flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" /> Duplicate Ref!
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600">
                          <strong className="text-[#0F2342]">{item.payerName}</strong> ({item.payerPhone}) ·{' '}
                          {item.destination || 'Route'} · Plate{' '}
                          <span className="font-mono font-semibold">{item.vehiclePlate || 'TBA'}</span> · Seat(s){' '}
                          <span className="font-mono font-semibold">
                            {(item.seatNumbers || []).join(', ') || item.seatCount || 1}
                          </span>
                        </p>
                      </div>
                      <div className="text-left sm:text-right tabular-nums">
                        <div className="font-mono text-xl font-black text-[#1D6BFF]">
                          {item.amountEtb} ETB
                        </div>
                        <div className={`text-[11px] font-semibold ${amountMatches ? 'text-emerald-700' : 'text-red-700'}`}>
                          Official fare: {item.expectedOfficialFareEtb ?? item.amountEtb} ETB
                        </div>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-3 gap-3 text-xs">
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                        <span className="text-slate-500 block">Method &amp; Reference</span>
                        <span className="font-bold text-[#0F2342] block uppercase">
                          {item.provider === 'telebirr' ? 'Telebirr' : 'CBE'}
                        </span>
                        <span className="font-mono font-bold text-[#1D6BFF] break-all">
                          {item.receiptReferenceNumber || '—'}
                        </span>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                        <span className="text-slate-500 block">Receiver Account</span>
                        <span className="font-semibold text-[#0F2342] block truncate">
                          {item.receiverAccountName || '—'}
                        </span>
                        <span className="font-mono text-slate-700">{item.receiverAccountNumber || '—'}</span>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-slate-500 block">Uploaded Receipt</span>
                          <span className="text-[11px] font-semibold text-slate-700 block truncate">
                            {item.receiptMimeType === 'application/pdf' ? 'PDF Document' : 'Image'} ·{' '}
                            {item.receiptSizeBytes ? `${Math.round(item.receiptSizeBytes / 1024)} KB` : ''}
                          </span>
                        </div>
                        {item.receiptUrl && (
                          <Button
                            variant="dark"
                            size="sm"
                            type="button"
                            onClick={() => void openPrivateReceipt(item)}
                            className="shrink-0"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#22D3EE]" />
                            <span>View</span>
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        Uploaded {formatDateTimeEAT(item.receiptUploadedAt || item.createdAt)}
                      </span>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="dangerOutline"
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => {
                            setRejectTarget(item);
                            setRejectReason('');
                          }}
                        >
                          <XCircle className="w-4 h-4" />
                          <span>Reject</span>
                        </Button>
                        <Button
                          type="button"
                          disabled={busyId === item.id || item.duplicateReferenceWarning}
                          onClick={() => void handleApprove(item)}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{busyId === item.id ? 'Processing…' : 'Approve & Issue QR'}</span>
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })
            )}
          </div>

          {/* Recently Reviewed Table */}
          {(data?.recentReviewed || []).length > 0 && (
            <Card className="overflow-x-auto">
              <div className="px-4 py-3 border-b border-slate-200 text-xs font-bold text-[#0F2342]">
                Recent Approvals &amp; Rejections (Staff Log)
              </div>
              <Table className="min-w-[680px]">
                <TableHead>
                  <TableRow>
                    <TableHeader>Booking / Ref</TableHeader>
                    <TableHeader>Passenger</TableHeader>
                    <TableHeader>Amount</TableHeader>
                    <TableHeader>Status</TableHeader>
                    <TableHeader>Reviewed By</TableHeader>
                    <TableHeader>Receipt</TableHeader>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(data?.recentReviewed || []).map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-mono">
                        <div className="font-bold text-[#0F2342]">{item.bookingCode || item.paymentRef}</div>
                        <div className="text-[11px] text-slate-500">{item.receiptReferenceNumber || '—'}</div>
                      </TableCell>
                      <TableCell>
                        <div className="font-semibold text-slate-800">{item.payerName}</div>
                        <div className="text-[11px] text-slate-500">{item.ticketCode || item.rejectionReason || ''}</div>
                      </TableCell>
                      <TableCell className="font-mono font-bold tabular-nums">{item.amountEtb} ETB</TableCell>
                      <TableCell>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            item.status === 'CONFIRMED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {item.status === 'CONFIRMED' ? 'Payment confirmed' : 'Receipt rejected'}
                        </span>
                      </TableCell>
                      <TableCell className="text-[11px] text-slate-600">
                        <div className="font-semibold text-[#0F2342]">{item.reviewedByName || '—'}</div>
                        <div className="tabular-nums">
                          {item.reviewedAt ? formatDateTimeEAT(item.reviewedAt) : '—'}
                        </div>
                      </TableCell>
                      <TableCell>
                        {item.receiptUrl && (
                          <Button
                            variant="link"
                            type="button"
                            onClick={() => void openPrivateReceipt(item)}
                          >
                            <Eye className="w-3.5 h-3.5" /> Open
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </div>
      )}

      {/* TAB 2: ADMIN TELEBIRR & CBE PAYMENT SETTINGS */}
      {tab === 'settings' && canEditSettings && (
        <Card
          as="form"
          onSubmit={handleSaveSettings}
          className="p-5 sm:p-6 space-y-5"
        >
          <div>
            <h3 className="font-display text-base font-bold text-[#0F2342]">
              Official Receiving Payment Accounts
            </h3>
            <p className="text-xs text-slate-500">
              Passengers see these exact names and numbers on the payment screen with a Copy button. Never store PINs, passwords, or card numbers here.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F2342]">
                <Smartphone className="w-4 h-4 text-[#1D6BFF]" />
                <span>Telebirr</span>
              </div>
              <Label className="block space-y-1">
                <span>Account Name *</span>
                <Input
                  required
                  value={settings.telebirrAccountName}
                  onChange={(e) => setSettings({ ...settings, telebirrAccountName: e.target.value })}
                  className="w-full"
                />
              </Label>
              <Label className="block space-y-1">
                <span>Telebirr Number *</span>
                <Input
                  required
                  value={settings.telebirrNumber}
                  onChange={(e) => setSettings({ ...settings, telebirrNumber: e.target.value })}
                  className="w-full font-mono"
                />
              </Label>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F2342]">
                <Building2 className="w-4 h-4 text-[#1D6BFF]" />
                <span>Commercial Bank of Ethiopia (CBE)</span>
              </div>
              <Label className="block space-y-1">
                <span>Account Name *</span>
                <Input
                  required
                  value={settings.cbeAccountName}
                  onChange={(e) => setSettings({ ...settings, cbeAccountName: e.target.value })}
                  className="w-full"
                />
              </Label>
              <Label className="block space-y-1">
                <span>CBE Account Number *</span>
                <Input
                  required
                  value={settings.cbeAccountNumber}
                  onChange={(e) => setSettings({ ...settings, cbeAccountNumber: e.target.value })}
                  className="w-full font-mono"
                />
              </Label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <Label className="inline-flex items-center gap-2 cursor-pointer">
              <Checkbox
                checked={Boolean(settings.isDemoPaymentAccounts)}
                onChange={(e) =>
                  setSettings({ ...settings, isDemoPaymentAccounts: e.target.checked })
                }
              />
              <span>Label these accounts as Demo mode on checkout</span>
            </Label>
            <Button
              size="lg"
              type="submit"
              disabled={savingSettings}
            >
              <Save className="w-4 h-4" />
              <span>{savingSettings ? 'Saving…' : 'Save Payment Accounts'}</span>
            </Button>
          </div>
        </Card>
      )}

      {/* PRIVATE RECEIPT VIEWER MODAL */}
      {previewItem && (
        <Modal
          role="dialog"
          aria-modal="true"
          onClick={closePreview}
        >
          <div
            className="w-full max-w-3xl rounded-2xl overflow-hidden bg-[#0F2342] text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 flex items-center justify-between border-b border-white/15">
              <div className="text-xs">
                <span className="font-mono font-bold text-[#22D3EE]">
                  {previewItem.bookingCode || previewItem.paymentRef}
                </span>
                <span className="ml-2 text-slate-300">
                  Ref: {previewItem.receiptReferenceNumber} · {previewItem.amountEtb} ETB
                </span>
              </div>
              <button
                type="button"
                onClick={closePreview}
                aria-label="Close receipt viewer"
                className="p-1 rounded-lg hover:bg-white/10 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-slate-900 flex items-center justify-center min-h-[300px] max-h-[75vh] overflow-auto">
              {previewLoading ? (
                <span className="text-sm text-slate-300">Loading private receipt…</span>
              ) : previewBlobUrl && previewItem.receiptMimeType === 'application/pdf' ? (
                <iframe
                  title={`Receipt PDF ${previewItem.receiptReferenceNumber}`}
                  src={previewBlobUrl}
                  className="w-full h-[65vh] rounded-lg bg-white"
                />
              ) : previewBlobUrl ? (
                <img
                  src={previewBlobUrl}
                  alt={`Payment receipt ${previewItem.receiptReferenceNumber}`}
                  className="max-h-[70vh] w-auto object-contain rounded-lg"
                />
              ) : (
                <div className="text-slate-400 text-xs flex items-center gap-2">
                  <FileText className="w-4 h-4" /> Receipt unavailable
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* REJECT REASON MODAL */}
      {rejectTarget && (
        <Modal
          role="dialog"
          aria-modal="true"
          onClick={() => !busyId && setRejectTarget(null)}
        >
          <Card
            as="form"
            onSubmit={handleConfirmReject}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden shadow-2xl"
          >
            <div className="bg-[#0F2342] text-white px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-sm font-bold">Reject Receipt</h3>
              <button
                type="button"
                onClick={() => !busyId && setRejectTarget(null)}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-xs text-slate-600">
                Booking <strong className="font-mono text-[#0F2342]">{rejectTarget.bookingCode || rejectTarget.paymentRef}</strong> · Ref{' '}
                <strong className="font-mono">{rejectTarget.receiptReferenceNumber}</strong>. Explain why so the passenger can upload a new receipt.
              </p>
              <Label className="block space-y-1">
                <span>Rejection Reason *</span>
                <Textarea
                  required
                  minLength={3}
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. Blurry screenshot, wrong amount received, or reference number not found."
                  className="w-full"
                />
              </Label>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="secondary"
                  type="button"
                  onClick={() => setRejectTarget(null)}
                >
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  type="submit"
                  disabled={busyId === rejectTarget.id || rejectReason.trim().length < 3}
                >
                  {busyId === rejectTarget.id ? 'Rejecting…' : 'Confirm Reject'}
                </Button>
              </div>
            </div>
          </Card>
        </Modal>
      )}
    </div>
  );
};
