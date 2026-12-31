import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  MapPin,
  Package,
  PackageCheck,
  Printer,
  QrCode,
  Receipt,
  Search,
  Send,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TranslationBundle } from '../i18n/translations';
import {
  apiRequest,
  formatDateTimeEAT,
  type MyParcelsBundle,
  type ParcelCategory,
  type ParcelComplaintIssueType,
  type ParcelPaymentMethod,
  type ParcelPaymentRecord,
  type ParcelPriceEstimateResponse,
  type ParcelPricingRule,
  type ParcelServiceType,
  type ParcelShipment,
  type ParcelSize,
  type PublicParcelTrackingView,
} from '../lib/api';
import { getCameraStream, startVideoQrLoop } from '../lib/qrScannerHelper';
import {
  PARCEL_CATEGORIES,
  PARCEL_PAYMENT_METHODS,
  PARCEL_SIZES,
  type TransportCompany,
  type UserAccount,
} from '../types';

interface ParcelPortalProps {
  t: TranslationBundle;
  user: UserAccount | null;
  token: string | null;
  initialTrackingCode?: string | null;
  onOpenAuth: () => void;
  onRefreshNotifications?: () => void;
}

const PROGRESS_STAGES = [
  'Request Submitted',
  'Approved / Assigned',
  'Package Received',
  'In Transit',
  'Arrived / Ready',
  'Delivered',
] as const;

function getStageIndex(status: string): number {
  switch (status) {
    case 'Request Submitted':
    case 'Pending Approval':
      return 0;
    case 'Approved':
    case 'Driver Assigned':
      return 1;
    case 'Package Received':
    case 'Ready for Transport':
      return 2;
    case 'In Transit':
      return 3;
    case 'Arrived at Destination':
    case 'Ready for Collection':
      return 4;
    case 'Delivered':
      return 5;
    default:
      return -1;
  }
}

export function getParcelStatusTone(status: string): string {
  switch (status) {
    case 'Delivered':
      return 'text-[#065F46] font-semibold';
    case 'In Transit':
    case 'Arrived at Destination':
    case 'Ready for Collection':
      return 'text-[#0369A1] font-semibold';
    case 'Delayed':
      return 'text-[#B45309] font-semibold';
    case 'Reported Missing':
    case 'Cancelled':
      return 'text-[#B91C1C] font-semibold';
    default:
      return 'text-slate-800 font-semibold';
  }
}

export const ParcelPortal: React.FC<ParcelPortalProps> = ({
  t,
  user,
  token,
  initialTrackingCode,
  onOpenAuth,
  onRefreshNotifications,
}) => {
  const [subTab, setSubTab] = useState<'track' | 'send' | 'sent' | 'incoming'>('track');

  // Public pricing & companies
  const [pricingRules, setPricingRules] = useState<ParcelPricingRule[]>([]);
  const [companies, setCompanies] = useState<Pick<TransportCompany, 'id' | 'name' | 'code' | 'assignedRouteIds'>[]>([]);

  // Tracking lookup
  const [trackInput, setTrackInput] = useState(initialTrackingCode || '');
  const [trackedParcel, setTrackedParcel] = useState<PublicParcelTrackingView | null>(null);
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [trackedQrUrl, setTrackedQrUrl] = useState('');
  const [cameraScanOpen, setCameraScanOpen] = useState(false);
  const [cameraMsg, setCameraMsg] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Authenticated sender/recipient data
  const [myBundle, setMyBundle] = useState<MyParcelsBundle>({
    sent: [],
    incoming: [],
    payments: [],
    complaints: [],
  });
  const [loadingMine, setLoadingMine] = useState(false);

  // Send Parcel Form
  const [senderName, setSenderName] = useState(user?.fullName || '');
  const [senderPhone, setSenderPhone] = useState(user?.phone || '+251 9');
  const [senderCompanyName, setSenderCompanyName] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('+251 9');
  const [destinationCity, setDestinationCity] = useState('Addis Ababa');
  const [packageDescription, setPackageDescription] = useState('');
  const [category, setCategory] = useState<ParcelCategory>('Documents & Letters');
  const [size, setSize] = useState<ParcelSize>('Small');
  const [weightKg, setWeightKg] = useState('2');
  const [serviceType, setServiceType] = useState<ParcelServiceType>('Standard');
  const [declaredValueEtb, setDeclaredValueEtb] = useState('');
  const [fragile, setFragile] = useState(false);
  const [preferredCompanyId, setPreferredCompanyId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formFeedback, setFormFeedback] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Modals: QR Waybill, Payment, Receipt, Complaint
  const [activeParcelModal, setActiveParcelModal] = useState<ParcelShipment | null>(null);
  const [modalQrUrl, setModalQrUrl] = useState('');
  const [payTarget, setPayTarget] = useState<ParcelShipment | null>(null);
  const [payMethod, setPayMethod] = useState<ParcelPaymentMethod>('Telebirr');
  const [payRef, setPayRef] = useState('');
  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [receiptModal, setReceiptModal] = useState<{ parcel: ParcelShipment; payment: ParcelPaymentRecord } | null>(null);
  const [complaintTarget, setComplaintTarget] = useState<ParcelShipment | null>(null);
  const [complaintType, setComplaintType] = useState<ParcelComplaintIssueType>('Delayed');
  const [complaintDesc, setComplaintDesc] = useState('');
  const [complaintBusy, setComplaintBusy] = useState(false);
  const [complaintMsg, setComplaintMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setSenderName((prev) => prev || user.fullName);
      setSenderPhone((prev) => (prev === '+251 9' || !prev ? user.phone : prev));
    }
  }, [user]);

  const loadPricing = useCallback(async () => {
    try {
      const res = await apiRequest<{
        pricingRules: ParcelPricingRule[];
        companies: Pick<TransportCompany, 'id' | 'name' | 'code' | 'assignedRouteIds'>[];
      }>('/api/parcels/pricing');
      setPricingRules(res.pricingRules);
      setCompanies(res.companies);
      if (res.pricingRules.length > 0 && !res.pricingRules.some((r) => r.destinationCity === destinationCity)) {
        setDestinationCity(res.pricingRules[0].destinationCity);
      }
    } catch {
      // handled gracefully
    }
  }, [destinationCity]);

  const loadMine = useCallback(async () => {
    if (!token || !user) {
      setMyBundle({ sent: [], incoming: [], payments: [], complaints: [] });
      return;
    }
    setLoadingMine(true);
    try {
      const data = await apiRequest<MyParcelsBundle>('/api/parcels/mine', { token });
      setMyBundle(data);
    } catch {
      // ignore transient error
    } finally {
      setLoadingMine(false);
    }
  }, [token, user]);

  useEffect(() => {
    loadPricing();
  }, [loadPricing]);

  useEffect(() => {
    loadMine();
  }, [loadMine]);

  const handleTrackLookup = useCallback(async (codeToLookup: string) => {
    const clean = codeToLookup.trim();
    if (!clean) return;
    setTrackLoading(true);
    setTrackError(null);
    try {
      const res = await apiRequest<{ parcel: PublicParcelTrackingView }>(
        `/api/parcels/track/${encodeURIComponent(clean)}`
      );
      setTrackedParcel(res.parcel);
    } catch (err) {
      setTrackedParcel(null);
      setTrackError(err instanceof Error ? err.message : 'Package not found.');
    } finally {
      setTrackLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialTrackingCode) {
      setTrackInput(initialTrackingCode);
      setSubTab('track');
      handleTrackLookup(initialTrackingCode);
    }
  }, [initialTrackingCode, handleTrackLookup]);

  useEffect(() => {
    if (!trackedParcel?.qrPayload) {
      setTrackedQrUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(trackedParcel.qrPayload, {
      width: 164,
      margin: 1,
      color: { dark: '#0B2545', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setTrackedQrUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [trackedParcel?.qrPayload]);

  useEffect(() => {
    if (!activeParcelModal?.qrPayload) {
      setModalQrUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(activeParcelModal.qrPayload, {
      width: 192,
      margin: 1,
      color: { dark: '#064E3B', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setModalQrUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeParcelModal?.qrPayload]);

  const handleTrackLookupRef = useRef(handleTrackLookup);
  handleTrackLookupRef.current = handleTrackLookup;

  useEffect(() => {
    if (!cameraScanOpen) return;
    let cancelled = false;
    let stopLoop: (() => void) | null = null;
    let handledDetection = false;

    async function attachCamera() {
      setCameraMsg(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraMsg('Camera unavailable in this browser. Enter or paste tracking code above.');
        return;
      }
      try {
        const stream = await getCameraStream();
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) {
          setCameraMsg('Unable to attach camera preview. Enter the tracking number manually.');
          return;
        }
        video.srcObject = stream;
        await video.play();
        if (cancelled) return;
        stopLoop = startVideoQrLoop(
          video,
          (raw) => {
            if (handledDetection || cancelled) return;
            handledDetection = true;
            setTrackInput(raw);
            setCameraScanOpen(false);
            void handleTrackLookupRef.current(raw);
          },
          () => cancelled
        );
      } catch {
        if (!cancelled) {
          setCameraMsg('Camera permission denied. Enter the tracking number manually.');
        }
      }
    }

    void attachCamera();

    return () => {
      cancelled = true;
      if (stopLoop) stopLoop();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
    };
  }, [cameraScanOpen]);

  function startCameraQrScan() {
    setCameraMsg(null);
    setCameraScanOpen(true);
  }

  const liveEstimate: ParcelPriceEstimateResponse | null = useMemo(() => {
    const rule =
      pricingRules.find((r) => r.destinationCity === destinationCity) || pricingRules[0];
    if (!rule) return null;
    const w = Math.max(0.2, Math.min(500, Number(weightKg) || 1));
    const sizeMult = rule.sizeMultipliers[size] || 1;
    const expMult = serviceType === 'Express' ? rule.expressMultiplier : 1;
    const weightChargeEtb = Math.round(w * rule.perKgEtb);
    const totalEtb = Math.max(50, Math.round(((rule.baseFeeEtb + weightChargeEtb) * sizeMult * expMult) / 5) * 5);
    return {
      destinationCity: rule.destinationCity,
      stationName: rule.stationName,
      baseFeeEtb: rule.baseFeeEtb,
      weightChargeEtb,
      sizeMultiplier: sizeMult,
      expressMultiplier: expMult,
      totalEtb,
      estimatedTransitHours:
        serviceType === 'Express' ? rule.estimatedTransitHoursExpress : rule.estimatedTransitHoursStandard,
    };
  }, [pricingRules, destinationCity, weightKg, size, serviceType]);

  async function handleCreateParcel(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !user) {
      onOpenAuth();
      return;
    }
    setFormError(null);
    setFormFeedback(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ parcel: ParcelShipment }>('/api/parcels', {
        method: 'POST',
        token,
        body: {
          senderName,
          senderPhone,
          senderCompanyName,
          recipientName,
          recipientPhone,
          destinationCity,
          packageDescription,
          category,
          size,
          weightKg: Number(weightKg),
          serviceType,
          declaredValueEtb: declaredValueEtb ? Number(declaredValueEtb) : undefined,
          fragile,
          companyId: preferredCompanyId || undefined,
        },
      });
      setFormFeedback(
        `Parcel ${res.parcel.trackingNumber} submitted (${res.parcel.estimatedPriceEtb} ETB). You can now complete payment and print your QR waybill.`
      );
      setRecipientName('');
      setPackageDescription('');
      setDeclaredValueEtb('');
      setActiveParcelModal(res.parcel);
      await loadMine();
      onRefreshNotifications?.();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to submit delivery request.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePaySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !payTarget) return;
    setPayError(null);
    setPayBusy(true);
    try {
      const res = await apiRequest<{ parcel: ParcelShipment; payment: ParcelPaymentRecord }>(
        `/api/parcels/${payTarget.id}/pay`,
        {
          method: 'POST',
          token,
          body: { method: payMethod, transactionRef: payRef },
        }
      );
      setPayTarget(null);
      setPayRef('');
      setReceiptModal({ parcel: res.parcel, payment: res.payment });
      await loadMine();
      onRefreshNotifications?.();
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Payment failed.');
    } finally {
      setPayBusy(false);
    }
  }

  async function handleComplaintSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !complaintTarget) return;
    setComplaintMsg(null);
    setComplaintBusy(true);
    try {
      await apiRequest(`/api/parcels/${complaintTarget.id}/complaints`, {
        method: 'POST',
        token,
        body: { issueType: complaintType, description: complaintDesc },
      });
      setComplaintTarget(null);
      setComplaintDesc('');
      setComplaintMsg('Complaint registered with Station Logistics Administration.');
      await loadMine();
      onRefreshNotifications?.();
    } catch (err) {
      setComplaintMsg(err instanceof Error ? err.message : 'Unable to submit complaint.');
    } finally {
      setComplaintBusy(false);
    }
  }

  function renderParcelCard(p: ParcelShipment, isIncoming = false) {
    const payment = myBundle.payments.find((pay) => pay.parcelId === p.id);
    return (
      <div
        key={p.id}
        className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-bold text-slate-900 text-sm">{p.trackingNumber}</span>
              <span aria-hidden="true">·</span>
              <span className={getParcelStatusTone(p.status)}>
                {t.parcelStatusLabels[p.status] || p.status}
              </span>
              <span aria-hidden="true">·</span>
              <span>{p.serviceType}</span>
            </div>
            <h3 className="text-base font-bold text-slate-900">
              Adama → {p.destinationCity} ({p.destinationStation})
            </h3>
            <p className="text-xs text-slate-600">
              {p.packageDescription} · {t.parcelCategories[p.category] || p.category} · {p.size} ·{' '}
              <span className="font-mono tabular-nums">{p.weightKg} kg</span>
              {p.fragile ? ' · Fragile' : ''}
            </p>
            <p className="text-xs text-slate-500">
              {isIncoming ? `From: ${p.senderName} (${p.senderPhone})` : `Recipient: ${p.recipientName} (${p.recipientPhone})`}
              {p.companyName ? ` · Carrier: ${p.companyName}` : ''}
              {p.vehicleRegNumber ? ` · Vehicle: ${p.vehicleRegNumber}` : ''}
            </p>
          </div>

          <div className="sm:text-right shrink-0 space-y-1 tabular-nums">
            <p className="font-mono text-lg font-bold text-[#065F46]">{p.finalPriceEtb} ETB</p>
            <p className={`text-xs font-semibold ${p.paymentStatus === 'Paid' ? 'text-[#065F46]' : 'text-[#B45309]'}`}>
              {p.paymentStatus === 'Paid' ? `Paid (${p.paymentMethod || 'Verified'})` : p.paymentStatus}
            </p>
            <p className="text-[11px] text-slate-400">{formatDateTimeEAT(p.createdAt)}</p>
          </div>
        </div>

        {p.incidentFlag && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
            <span>
              <strong>{p.incidentFlag.type}:</strong> {p.incidentFlag.note} ({p.incidentFlag.reportedByName})
            </span>
          </div>
        )}

        {p.deliveryConfirmation && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-[#065F46] flex items-center gap-2">
            <PackageCheck className="w-4 h-4 shrink-0" />
            <span>
              Collected by <strong>{p.deliveryConfirmation.receivedByName}</strong> (ID: {p.deliveryConfirmation.receiverIdRef}) on{' '}
              {formatDateTimeEAT(p.deliveryConfirmation.deliveredAt)}
              {p.deliveryConfirmation.otpVerified ? ' · Phone OTP Verified' : ''}
            </span>
          </div>
        )}

        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveParcelModal(p)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <QrCode className="w-3.5 h-3.5 text-[#065F46]" />
            <span>QR &amp; Timeline</span>
          </button>

          {!isIncoming && p.paymentStatus !== 'Paid' && p.status !== 'Cancelled' && (
            <button
              type="button"
              onClick={() => {
                setPayTarget(p);
                setPayError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>{t.parcelPayBtn}</span>
            </button>
          )}

          {p.paymentStatus === 'Paid' && payment && (
            <button
              type="button"
              onClick={() => setReceiptModal({ parcel: p, payment })}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-emerald-300 bg-emerald-50 text-[#065F46] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Receipt {payment.receiptNumber}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setComplaintTarget(p);
              setComplaintMsg(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-[#B45309]" />
            <span>Report Issue</span>
          </button>
        </div>
      </div>
    );
  }

  const activeStage = trackedParcel ? getStageIndex(trackedParcel.status) : -1;

  return (
    <section className="space-y-6">
      {/* Header & Workspace Switcher */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#065F46]">
            <Package className="w-4 h-4" />
            <span>ADAMA INTERCITY LOGISTICS</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            {t.parcelPortalTitle}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">{t.parcelPortalSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
          {[
            { id: 'track', label: t.parcelTrackBtn },
            { id: 'send', label: t.parcelSendHeading },
            { id: 'sent', label: `${t.parcelMyHeading} (${myBundle.sent.length})` },
            { id: 'incoming', label: `${t.parcelIncomingHeading} (${myBundle.incoming.length})` },
          ].map((tabItem) => (
            <button
              key={tabItem.id}
              type="button"
              onClick={() => setSubTab(tabItem.id as typeof subTab)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                subTab === tabItem.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tabItem.label}
            </button>
          ))}
        </div>
      </div>

      {complaintMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-[#065F46] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{complaintMsg}</span>
        </div>
      )}

      {/* 1. TRACK PARCEL BY ID OR QR */}
      {subTab === 'track' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900">{t.parcelTrackHeading}</h2>
              <button
                type="button"
                onClick={startCameraQrScan}
                className="min-h-[44px] px-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#065F46] hover:underline cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Scan Package QR</span>
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleTrackLookup(trackInput);
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={trackInput}
                  onChange={(e) => setTrackInput(e.target.value)}
                  placeholder={t.parcelTrackPlaceholder}
                  className="w-full min-h-[46px] pl-10 pr-4 py-3 text-base sm:text-sm font-mono border border-slate-300 rounded-xl"
                />
              </div>
              <button
                type="submit"
                disabled={trackLoading || !trackInput.trim()}
                className="min-h-[46px] px-6 py-3 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {trackLoading ? t.loadingLabel : t.parcelTrackBtn}
              </button>
            </form>

            {cameraScanOpen && (
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Camera QR Scanner</span>
                  <button
                    type="button"
                    onClick={() => setCameraScanOpen(false)}
                    className="min-h-[44px] px-3 text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
                <div className="max-w-sm rounded-lg overflow-hidden bg-black aspect-video">
                  <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
                </div>
                {cameraMsg && <p className="text-xs text-slate-600">{cameraMsg}</p>}
              </div>
            )}

            {trackError && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                {trackError}
              </div>
            )}
          </div>

          {trackedParcel ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-6">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono text-base font-bold text-slate-900">
                      {trackedParcel.trackingNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={getParcelStatusTone(trackedParcel.status)}>
                      {t.parcelStatusLabels[trackedParcel.status] || trackedParcel.status}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{trackedParcel.serviceType}</span>
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                    <span>{trackedParcel.originCity}</span>
                    <ArrowRight className="w-4 h-4 text-[#065F46]" />
                    <span>{trackedParcel.destinationCity}</span>
                  </h3>
                  <p className="text-xs text-slate-600">
                    Destination Station: <strong>{trackedParcel.destinationStation}</strong> ·{' '}
                    {t.parcelCategories[trackedParcel.category] || trackedParcel.category} · {trackedParcel.size} ·{' '}
                    <span className="font-mono tabular-nums">{trackedParcel.weightKg} kg</span>
                  </p>
                  {trackedParcel.companyName && (
                    <p className="text-xs text-slate-600">
                      Carrier: <strong>{trackedParcel.companyName}</strong>
                      {trackedParcel.vehicleRegNumber ? ` · Vehicle ${trackedParcel.vehicleRegNumber}` : ''}
                    </p>
                  )}
                </div>

                {trackedQrUrl && (
                  <div className="flex items-center gap-3 p-3 border border-slate-200 rounded-xl bg-slate-50 shrink-0">
                    <img src={trackedQrUrl} alt="Parcel tracking QR code" className="w-20 h-20 rounded" />
                    <div className="text-[11px] text-slate-600 space-y-1">
                      <p className="font-bold text-slate-900">Official Parcel QR</p>
                      <p className="font-mono">{trackedParcel.trackingNumber}</p>
                      <p className="tabular-nums font-semibold text-[#065F46]">
                        {trackedParcel.estimatedPriceEtb} ETB · {trackedParcel.paymentStatus}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* 6-Stage Progress Bar */}
              {activeStage >= 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-2">
                  {PROGRESS_STAGES.map((stage, idx) => {
                    const reached = idx <= activeStage;
                    return (
                      <div
                        key={stage}
                        className={`p-2.5 rounded-lg border text-xs ${
                          reached
                            ? 'bg-emerald-50 border-emerald-200 text-[#065F46] font-semibold'
                            : 'bg-slate-50 border-slate-200 text-slate-400'
                        }`}
                      >
                        <span className="font-mono text-[10px] block tabular-nums">0{idx + 1}</span>
                        <span>{stage}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {trackedParcel.deliveryConfirmation && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-[#065F46] flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>
                    Released to <strong>{trackedParcel.deliveryConfirmation.receivedByName}</strong> on{' '}
                    {formatDateTimeEAT(trackedParcel.deliveryConfirmation.deliveredAt)}
                    {trackedParcel.deliveryConfirmation.otpVerified ? ' (Phone OTP Verified)' : ''}
                  </span>
                </div>
              )}

              {/* Timestamped Chain of Custody / Scan History */}
              <div className="space-y-3">
                <h4 className="text-sm font-bold text-slate-900">Chain of Custody &amp; QR Scan History</h4>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {trackedParcel.scanHistory.map((ev) => (
                    <div key={ev.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">{ev.eventType}</span>
                          <span aria-hidden="true">·</span>
                          <span className={getParcelStatusTone(ev.statusAfter)}>
                            {t.parcelStatusLabels[ev.statusAfter] || ev.statusAfter}
                          </span>
                        </div>
                        <p className="text-slate-600">
                          {ev.location}
                          {ev.notes ? ` — ${ev.notes}` : ''}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Recorded by {ev.scannedByName} ({ev.scannedByRole.replace('_', ' ')})
                        </p>
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                        {formatDateTimeEAT(ev.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid md:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                <Send className="w-5 h-5 text-[#065F46]" />
                <h3 className="text-sm font-bold text-slate-900">1. Request &amp; Transparent Pricing</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Calculate official intercity delivery rates across 12+ Ethiopian destinations before submitting.
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                <QrCode className="w-5 h-5 text-[#065F46]" />
                <h3 className="text-sm font-bold text-slate-900">2. End-to-End QR Custody</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Every intake, vehicle loading, station transfer, and destination arrival scan is logged with user &amp; timestamp.
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                <ShieldCheck className="w-5 h-5 text-[#065F46]" />
                <h3 className="text-sm font-bold text-slate-900">3. OTP-Verified Handover</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Destination station staff verify tracking ID, recipient identity, and SMS OTP before releasing cargo.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. SEND NEW PARCEL FORM + LIVE PRICE ESTIMATOR */}
      {subTab === 'send' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateParcel}
            className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{t.parcelSendHeading}</h2>
                <p className="text-xs text-slate-500">
                  Origin: Adama Smart Station · Verified intercity carriers only
                </p>
              </div>
              {!user && (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="px-4 py-2 bg-[#4FB3DA] text-[#0F2342] text-xs font-semibold rounded-lg cursor-pointer"
                >
                  {t.signIn} / {t.register}
                </button>
              )}
            </div>

            {formError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">{formError}</div>
            )}
            {formFeedback && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-[#065F46]">
                {formFeedback}
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Sender Full Name</label>
                <input
                  type="text"
                  required
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="Abebe Bikila"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Sender Phone</label>
                <input
                  type="tel"
                  required
                  value={senderPhone}
                  onChange={(e) => setSenderPhone(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Business / Organization (Optional)
                </label>
                <input
                  type="text"
                  value={senderCompanyName}
                  onChange={(e) => setSenderCompanyName(e.target.value)}
                  placeholder="e.g. Rift Valley Trading PLC"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Destination City</label>
                <select
                  value={destinationCity}
                  onChange={(e) => setDestinationCity(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {pricingRules.map((rule) => (
                    <option key={rule.id} value={rule.destinationCity}>
                      {rule.destinationCity} — {rule.stationName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Recipient Full Name</label>
                <input
                  type="text"
                  required
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="Chaltu Regassa"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Recipient Phone (For OTP &amp; Alerts)</label>
                <input
                  type="tel"
                  required
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Package Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ParcelCategory)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {PARCEL_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {t.parcelCategories[cat] || cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Package Size</label>
                <select
                  value={size}
                  onChange={(e) => setSize(e.target.value as ParcelSize)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {PARCEL_SIZES.map((sz) => (
                    <option key={sz} value={sz}>
                      {t.parcelSizes[sz] || sz}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Weight (kg)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.2"
                  max="500"
                  required
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Delivery Speed</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['Standard', 'Express'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setServiceType(mode)}
                      className={`py-2.5 px-3 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                        serviceType === mode
                          ? 'bg-[#4FB3DA] text-[#0F2342] border-[#4FB3DA]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Preferred Transport Company (Optional)
                </label>
                <select
                  value={preferredCompanyId}
                  onChange={(e) => setPreferredCompanyId(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Any Verified Station Carrier</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Package Description</label>
              <textarea
                rows={2}
                required
                value={packageDescription}
                onChange={(e) => setPackageDescription(e.target.value)}
                placeholder="Describe contents cleanly (e.g., Sealed university documents, spare automotive parts)..."
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fragile}
                  onChange={(e) => setFragile(e.target.checked)}
                  className="w-4 h-4 accent-[#065F46]"
                />
                <span>Fragile handling required</span>
              </label>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500">Declared Value (ETB, optional):</span>
                <input
                  type="number"
                  min="0"
                  value={declaredValueEtb}
                  onChange={(e) => setDeclaredValueEtb(e.target.value)}
                  placeholder="0"
                  className="w-28 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] py-3 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-sm font-semibold rounded-xl cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : user ? t.parcelSubmitBtn : `${t.signIn} to ${t.parcelSubmitBtn}`}
            </button>
          </form>

          {/* Live Price Quote Breakdown Card */}
          <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 space-y-4 lg:sticky lg:top-24">
            <div className="flex items-center gap-2 text-xs font-bold text-[#065F46]">
              <Banknote className="w-4 h-4" />
              <span>{t.parcelEstimatedPrice}</span>
            </div>
            {liveEstimate ? (
              <div className="space-y-3 tabular-nums">
                <div>
                  <p className="text-xs text-slate-500">Adama → {liveEstimate.destinationCity}</p>
                  <p className="text-xs font-semibold text-slate-800">{liveEstimate.stationName}</p>
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  <div className="py-2 flex justify-between">
                    <span className="text-slate-600">Station Base Fee</span>
                    <span className="font-mono font-semibold">{liveEstimate.baseFeeEtb} ETB</span>
                  </div>
                  <div className="py-2 flex justify-between">
                    <span className="text-slate-600">Weight Charge ({weightKg || 1} kg)</span>
                    <span className="font-mono font-semibold">{liveEstimate.weightChargeEtb} ETB</span>
                  </div>
                  <div className="py-2 flex justify-between">
                    <span className="text-slate-600">Size Factor ({size})</span>
                    <span className="font-mono font-semibold">×{liveEstimate.sizeMultiplier}</span>
                  </div>
                  <div className="py-2 flex justify-between">
                    <span className="text-slate-600">Service Tier ({serviceType})</span>
                    <span className="font-mono font-semibold">×{liveEstimate.expressMultiplier}</span>
                  </div>
                  <div className="py-2 flex justify-between">
                    <span className="text-slate-600">Est. Transit Duration</span>
                    <span className="font-mono font-semibold">~{liveEstimate.estimatedTransitHours} hrs</span>
                  </div>
                </div>
                <div className="pt-3 border-t border-slate-200 flex items-baseline justify-between">
                  <span className="text-xs font-bold text-slate-700">Total Official Price</span>
                  <span className="font-mono text-2xl font-bold text-[#065F46]">
                    {liveEstimate.totalEtb} ETB
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Pay at Adama Station desk or via Telebirr, CBE Birr, Chapa Digital, or Bank Transfer after submission.
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-500">{t.loadingLabel}</p>
            )}
          </aside>
        </div>
      )}

      {/* 3. SENT PACKAGES & HISTORY */}
      {subTab === 'sent' && (
        <div className="space-y-4">
          {!user ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
              <Package className="w-8 h-8 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-900">Sign in to view your sent packages &amp; receipts</h3>
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-5 py-2.5 bg-[#4FB3DA] text-[#0F2342] text-xs font-semibold rounded-lg cursor-pointer"
              >
                {t.signIn}
              </button>
            </div>
          ) : loadingMine ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              {t.loadingLabel}
            </div>
          ) : myBundle.sent.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
              <Package className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-900">{t.parcelEmptyTitle}</p>
              <p className="text-xs text-slate-500">{t.parcelEmptyHint}</p>
              <button
                type="button"
                onClick={() => setSubTab('send')}
                className="px-4 py-2 bg-[#4FB3DA] text-[#0F2342] text-xs font-semibold rounded-lg cursor-pointer"
              >
                {t.parcelSendHeading}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {myBundle.sent.map((p) => renderParcelCard(p, false))}
              {myBundle.complaints.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">Your Parcel Complaints</h3>
                  <div className="divide-y divide-slate-100">
                    {myBundle.complaints.map((c) => (
                      <div key={c.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-mono font-bold text-slate-900">{c.complaintCode}</span>
                          <span className="mx-2 text-slate-300">·</span>
                          <span className="font-semibold text-slate-800">{c.trackingNumber}</span>
                          <span className="mx-2 text-slate-300">·</span>
                          <span className="text-[#B45309] font-semibold">{c.issueType}</span>
                          <p className="text-slate-600 mt-0.5">{c.description}</p>
                          {c.resolutionNotes && (
                            <p className="text-[#065F46] mt-0.5">Resolution: {c.resolutionNotes}</p>
                          )}
                        </div>
                        <span className="font-semibold text-slate-800">{c.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 4. INCOMING PACKAGES TO RECIPIENT */}
      {subTab === 'incoming' && (
        <div className="space-y-4">
          {!user ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
              <MapPin className="w-8 h-8 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-900">Sign in to view incoming packages addressed to your phone</h3>
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-5 py-2.5 bg-[#4FB3DA] text-[#0F2342] text-xs font-semibold rounded-lg cursor-pointer"
              >
                {t.signIn}
              </button>
            </div>
          ) : myBundle.incoming.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
              <PackageCheck className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-900">No incoming parcels matched to {user.phone}.</p>
              <p className="text-xs text-slate-500">
                Packages sent to your registered phone number appear here automatically with collection alerts and OTP notifications.
              </p>
            </div>
          ) : (
            <div className="space-y-4">{myBundle.incoming.map((p) => renderParcelCard(p, true))}</div>
          )}
        </div>
      )}

      {/* MODAL: QR WAYBILL & FULL TIMELINE */}
      {activeParcelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Parcel QR Waybill &amp; Custody Log</h3>
                <p className="text-xs font-mono text-slate-500">{activeParcelModal.trackingNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveParcelModal(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                {modalQrUrl && (
                  <img src={modalQrUrl} alt="Parcel QR code" className="w-36 h-36 rounded-lg bg-white p-1 border border-slate-200 shrink-0" />
                )}
                <div className="space-y-1.5 text-xs">
                  <p className="font-mono font-bold text-base text-slate-900">{activeParcelModal.trackingNumber}</p>
                  <p className={getParcelStatusTone(activeParcelModal.status)}>
                    {t.parcelStatusLabels[activeParcelModal.status] || activeParcelModal.status}
                  </p>
                  <p className="text-slate-700">
                    <strong>Route:</strong> Adama → {activeParcelModal.destinationCity} ({activeParcelModal.destinationStation})
                  </p>
                  <p className="text-slate-700">
                    <strong>Recipient:</strong> {activeParcelModal.recipientName} ({activeParcelModal.recipientPhone})
                  </p>
                  <p className="font-mono text-[11px] text-slate-500 break-all">{activeParcelModal.qrPayload}</p>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-900">Scan &amp; Movement Log</h4>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {activeParcelModal.scanHistory.map((ev) => (
                    <div key={ev.id} className="p-3 text-xs flex justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900">{ev.eventType}</p>
                        <p className="text-slate-600">{ev.location}{ev.notes ? ` · ${ev.notes}` : ''}</p>
                        <p className="text-[11px] text-slate-400">{ev.scannedByName}</p>
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                        {formatDateTimeEAT(ev.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: PAYMENT */}
      {payTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handlePaySubmit}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Parcel Delivery Payment</h3>
                <p className="text-xs font-mono text-slate-500">{payTarget.trackingNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#065F46]">Amount Due</span>
                <span className="font-mono text-xl font-bold text-[#065F46] tabular-nums">
                  {payTarget.finalPriceEtb} ETB
                </span>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Method</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as ParcelPaymentMethod)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {PARCEL_PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              {payMethod !== 'Cash at Station' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Digital Transaction Reference (Optional for instant gateway confirmation)
                  </label>
                  <input
                    type="text"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="e.g. TXN-TELEBIRR-98412"
                    className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              )}
              {payError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">{payError}</div>
              )}
              <button
                type="submit"
                disabled={payBusy}
                className="w-full min-h-[44px] py-2.5 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-60"
              >
                {payBusy ? 'Processing...' : `Confirm ${payTarget.finalPriceEtb} ETB Payment`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: OFFICIAL PAYMENT RECEIPT */}
      {receiptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-[#065F46]" />
                <h3 className="text-base font-bold text-slate-900">Official Payment Receipt</h3>
              </div>
              <button
                type="button"
                onClick={() => setReceiptModal(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs tabular-nums">
              <div className="text-center space-y-1 border-b border-slate-200 pb-3">
                <p className="font-bold text-sm text-slate-900">Adama Smart Station — Logistics Division</p>
                <p className="font-mono font-bold text-[#065F46]">{receiptModal.payment.receiptNumber}</p>
              </div>
              <div className="divide-y divide-slate-100">
                <div className="py-2 flex justify-between">
                  <span className="text-slate-500">Tracking Number</span>
                  <span className="font-mono font-bold text-slate-900">{receiptModal.parcel.trackingNumber}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-slate-500">Route</span>
                  <span className="font-semibold text-slate-900">Adama → {receiptModal.parcel.destinationCity}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-slate-500">Sender</span>
                  <span className="font-semibold text-slate-900">{receiptModal.parcel.senderName}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-slate-500">Payment Method</span>
                  <span className="font-semibold text-slate-900">{receiptModal.payment.method}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-slate-500">Reference</span>
                  <span className="font-mono text-slate-800">{receiptModal.payment.transactionRef}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-slate-500">Paid At</span>
                  <span className="font-mono text-slate-800">{formatDateTimeEAT(receiptModal.payment.paidAt)}</span>
                </div>
                <div className="py-2.5 flex justify-between text-sm font-bold text-[#065F46]">
                  <span>Total Paid</span>
                  <span className="font-mono">{receiptModal.payment.amountEtb} ETB</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="w-full min-h-[42px] py-2 border border-slate-300 text-slate-800 text-xs font-semibold rounded-xl flex items-center justify-center gap-2 hover:bg-slate-50 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print Receipt</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SUBMIT COMPLAINT */}
      {complaintTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleComplaintSubmit}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Submit Parcel Complaint</h3>
                <p className="text-xs font-mono text-slate-500">{complaintTarget.trackingNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setComplaintTarget(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Issue Type</label>
                <select
                  value={complaintType}
                  onChange={(e) => setComplaintType(e.target.value as ParcelComplaintIssueType)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {(['Delayed', 'Damaged', 'Missing / Lost', 'Overcharged', 'Wrong Delivery', 'Other'] as const).map(
                    (it) => (
                      <option key={it} value={it}>
                        {it}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Details</label>
                <textarea
                  rows={3}
                  required
                  minLength={6}
                  value={complaintDesc}
                  onChange={(e) => setComplaintDesc(e.target.value)}
                  placeholder="Describe the issue clearly for logistics investigation..."
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={complaintBusy}
                className="w-full min-h-[44px] py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-60"
              >
                {complaintBusy ? 'Submitting...' : 'Submit Complaint'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
