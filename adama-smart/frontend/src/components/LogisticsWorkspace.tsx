import {
  AlertTriangle,
  Banknote,
  Building2,
  Camera,
  CheckCircle2,
  ClipboardList,
  Download,
  MapPin,
  MessageSquareWarning,
  Package,
  PackageCheck,
  Plus,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
  UserCheck,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TranslationBundle } from '../i18n/translations';
import {
  apiRequest,
  formatDateTimeEAT,
  type ParcelOperationsBundle,
  type ParcelPaymentMethod,
  type ParcelPaymentRecord,
  type ParcelPricingRule,
  type ParcelShipment,
} from '../lib/api';
import { getCameraStream, startVideoQrLoop } from '../lib/qrScannerHelper';
import {
  PARCEL_PAYMENT_METHODS,
  PARCEL_STATUSES,
  type UserAccount,
} from '../types';
import { getParcelStatusTone } from './ParcelPortal';

interface LogisticsWorkspaceProps {
  mode: 'admin' | 'company' | 'driver' | 'station_employee';
  user: UserAccount;
  token: string;
  t: TranslationBundle;
  onOpenParcelTracker?: (trackingNumber: string) => void;
  onRefreshParent?: () => void;
}

type LogisticsTab = 'shipments' | 'scanner' | 'payments' | 'complaints' | 'pricing';

const SCAN_CHECKPOINTS = [
  { value: 'received_adama', label: 'Package Received at Adama Station' },
  { value: 'ready_transport', label: 'Sorted & Ready for Transport' },
  { value: 'loaded_vehicle', label: 'Loaded into Vehicle (Dispatch In Transit)' },
  { value: 'transferred', label: 'Transferred Between Stations' },
  { value: 'arrived_destination', label: 'Arrived at Destination Station' },
  { value: 'ready_collection', label: 'Ready for Recipient Collection' },
] as const;

type ScanCheckpointValue = (typeof SCAN_CHECKPOINTS)[number]['value'];

export const LogisticsWorkspace: React.FC<LogisticsWorkspaceProps> = ({
  mode,
  user,
  token,
  t,
  onOpenParcelTracker,
  onRefreshParent,
}) => {
  const [bundle, setBundle] = useState<ParcelOperationsBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<LogisticsTab>('shipments');
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [cityFilter, setCityFilter] = useState<string>('All');

  // Scanner Station state
  const [scanCode, setScanCode] = useState('');
  const [scanAction, setScanAction] = useState<ScanCheckpointValue>(
    mode === 'station_employee' ? 'arrived_destination' : mode === 'driver' ? 'loaded_vehicle' : 'received_adama'
  );
  const [scanLocation, setScanLocation] = useState(
    user.stationCity && user.stationCity !== 'All Stations' ? `${user.stationCity} Station` : ''
  );
  const [scanVehicleId, setScanVehicleId] = useState('');
  const [scanNotes, setScanNotes] = useState('');
  const [scanBusy, setScanBusy] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraMsg, setCameraMsg] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Modals
  const [detailParcel, setDetailParcel] = useState<ParcelShipment | null>(null);
  const [detailQrUrl, setDetailQrUrl] = useState('');

  const [assignTarget, setAssignTarget] = useState<ParcelShipment | null>(null);
  const [assignCompanyId, setAssignCompanyId] = useState(user.companyId || '');
  const [assignVehicleId, setAssignVehicleId] = useState('');
  const [assignDriverId, setAssignDriverId] = useState('');
  const [assignScheduleId, setAssignScheduleId] = useState('');
  const [assignBusy, setAssignBusy] = useState(false);

  const [payTarget, setPayTarget] = useState<ParcelShipment | null>(null);
  const [payMethod, setPayMethod] = useState<ParcelPaymentMethod>('Cash at Station');
  const [payRef, setPayRef] = useState('');
  const [payBusy, setPayBusy] = useState(false);

  const [releaseTarget, setReleaseTarget] = useState<ParcelShipment | null>(null);
  const [releaseTrackingCode, setReleaseTrackingCode] = useState('');
  const [releaseName, setReleaseName] = useState('');
  const [releaseIdRef, setReleaseIdRef] = useState('');
  const [releasePhone, setReleasePhone] = useState('');
  const [releaseOtp, setReleaseOtp] = useState('');
  const [releaseBypassOffline, setReleaseBypassOffline] = useState(false);
  const [releaseNotes, setReleaseNotes] = useState('');
  const [otpPreview, setOtpPreview] = useState<{ maskedPhone: string; demoOtpPreview: string } | null>(null);
  const [otpBusy, setOtpBusy] = useState(false);
  const [releaseBusy, setReleaseBusy] = useState(false);

  const [incidentTarget, setIncidentTarget] = useState<ParcelShipment | null>(null);
  const [incidentType, setIncidentType] = useState<'Delayed' | 'Damaged' | 'Lost'>('Delayed');
  const [incidentLocation, setIncidentLocation] = useState('');
  const [incidentNote, setIncidentNote] = useState('');
  const [incidentBusy, setIncidentBusy] = useState(false);

  // Complaint triage drafts
  const [complaintDrafts, setComplaintDrafts] = useState<Record<string, { status: string; notes: string }>>({});

  // Pricing rule management (admin mode)
  const [editingRule, setEditingRule] = useState<ParcelPricingRule | null>(null);
  const [newRuleOpen, setNewRuleOpen] = useState(false);
  const [ruleForm, setRuleForm] = useState({
    destinationCity: '',
    stationName: '',
    baseFeeEtb: 140,
    perKgEtb: 25,
    expressMultiplier: 1.45,
    estimatedTransitHoursStandard: 4,
    estimatedTransitHoursExpress: 3,
    small: 1,
    medium: 1.25,
    large: 1.6,
    xlarge: 2.1,
  });

  const loadOperations = useCallback(
    async (manual = false) => {
      if (manual) setRefreshing(true);
      try {
        const res = await apiRequest<ParcelOperationsBundle>('/api/parcels/operations', { token });
        setBundle(res);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load parcel operations.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token]
  );

  useEffect(() => {
    loadOperations();
  }, [loadOperations]);

  useEffect(() => {
    if (!detailParcel?.qrPayload) {
      setDetailQrUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(detailParcel.qrPayload, {
      width: 180,
      margin: 1,
      color: { dark: '#064E3B', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setDetailQrUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [detailParcel]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => {
    if (!cameraOpen) return;
    let cancelled = false;
    let stopLoop: (() => void) | null = null;

    async function startCamera() {
      setCameraMsg(null);
      try {
        const stream = await getCameraStream();
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) {
          setCameraMsg('Unable to attach camera preview. Enter or paste tracking code manually.');
          return;
        }
        video.srcObject = stream;
        await video.play();
        if (cancelled) return;
        stopLoop = startVideoQrLoop(
          video,
          (raw) => {
            if (cancelled) return;
            setScanCode(raw);
            stopCamera();
          },
          () => cancelled
        );
      } catch {
        if (!cancelled) {
          setCameraMsg('Camera unavailable. Enter or paste tracking code manually.');
        }
      }
    }

    void startCamera();
    return () => {
      cancelled = true;
      if (stopLoop) stopLoop();
      stopCamera();
    };
  }, [cameraOpen, stopCamera]);

  const cities = useMemo(() => {
    if (!bundle) return [];
    const set = new Set<string>(bundle.pricingRules.map((r) => r.destinationCity));
    bundle.parcels.forEach((p) => set.add(p.destinationCity));
    return Array.from(set).sort();
  }, [bundle]);

  const filteredParcels = useMemo(() => {
    if (!bundle) return [];
    const q = searchQuery.trim().toLowerCase();
    return bundle.parcels.filter((p) => {
      if (statusFilter !== 'All' && p.status !== statusFilter) return false;
      if (cityFilter !== 'All' && p.destinationCity !== cityFilter) return false;
      if (!q) return true;
      return (
        p.trackingNumber.toLowerCase().includes(q) ||
        p.senderName.toLowerCase().includes(q) ||
        p.recipientName.toLowerCase().includes(q) ||
        p.recipientPhone.toLowerCase().includes(q) ||
        p.destinationCity.toLowerCase().includes(q) ||
        p.packageDescription.toLowerCase().includes(q) ||
        (p.vehicleRegNumber || '').toLowerCase().includes(q) ||
        (p.driverName || '').toLowerCase().includes(q)
      );
    });
  }, [bundle, searchQuery, statusFilter, cityFilter]);

  async function handleAcceptReject(parcel: ParcelShipment, action: 'accept' | 'reject') {
    setError(null);
    setFeedback(null);
    try {
      await apiRequest(`/api/parcels/${parcel.id}/accept-reject`, {
        method: 'POST',
        token,
        body: {
          action,
          reason: action === 'reject' ? 'Schedule or capacity unavailable at this time' : undefined,
        },
      });
      setFeedback(
        action === 'accept'
          ? `Parcel ${parcel.trackingNumber} accepted.`
          : `Parcel ${parcel.trackingNumber} declined / re-queued.`
      );
      await loadOperations(true);
      onRefreshParent?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update parcel decision.');
    }
  }

  function openAssignModal(parcel: ParcelShipment) {
    const defaultComp =
      mode === 'company' ? user.companyId || '' : parcel.companyId || bundle?.companies[0]?.id || '';
    const matchingDriver = bundle?.drivers.find((d) => d.companyId === defaultComp);
    const matchingVehicle =
      bundle?.vehicles.find((v) => v.id === matchingDriver?.assignedVehicleId) ||
      bundle?.vehicles.find((v) => v.companyId === defaultComp);

    setAssignTarget(parcel);
    setAssignCompanyId(defaultComp);
    setAssignDriverId(parcel.driverId || matchingDriver?.id || '');
    setAssignVehicleId(parcel.vehicleId || matchingVehicle?.id || '');
    setAssignScheduleId(parcel.scheduleId || '');
  }

  async function handleAssignSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!assignTarget) return;
    setAssignBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/parcels/${assignTarget.id}/assign`, {
        method: 'POST',
        token,
        body: {
          companyId: assignCompanyId,
          vehicleId: assignVehicleId,
          driverId: assignDriverId,
          scheduleId: assignScheduleId || undefined,
        },
      });
      setFeedback(`Assigned carrier, vehicle, and driver for ${assignTarget.trackingNumber}.`);
      setAssignTarget(null);
      await loadOperations(true);
      onRefreshParent?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assignment failed.');
    } finally {
      setAssignBusy(false);
    }
  }

  async function handleQuickScanSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!scanCode.trim()) return;
    setScanBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ parcel: ParcelShipment; message: string }>('/api/parcels/scan', {
        method: 'POST',
        token,
        body: {
          code: scanCode.trim(),
          eventAction: scanAction,
          location: scanLocation.trim() || undefined,
          vehicleId: scanVehicleId || undefined,
          notes: scanNotes.trim() || undefined,
        },
      });
      setFeedback(res.message);
      setScanNotes('');
      await loadOperations(true);
      onRefreshParent?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'QR scan update failed.');
    } finally {
      setScanBusy(false);
    }
  }

  async function handlePaySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!payTarget) return;
    setPayBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ parcel: ParcelShipment; payment: ParcelPaymentRecord }>(
        `/api/parcels/${payTarget.id}/pay`,
        {
          method: 'POST',
          token,
          body: { method: payMethod, transactionRef: payRef.trim() || undefined },
        }
      );
      setFeedback(`Payment receipt ${res.payment.receiptNumber} recorded (${res.payment.amountEtb} ETB).`);
      setPayTarget(null);
      setPayRef('');
      await loadOperations(true);
      onRefreshParent?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment recording failed.');
    } finally {
      setPayBusy(false);
    }
  }

  function openReleaseModal(parcel: ParcelShipment) {
    setReleaseTarget(parcel);
    setReleaseTrackingCode(parcel.trackingNumber);
    setReleaseName(parcel.recipientName);
    setReleasePhone(parcel.recipientPhone);
    setReleaseIdRef('');
    setReleaseOtp('');
    setReleaseBypassOffline(false);
    setReleaseNotes('');
    setOtpPreview(null);
  }

  async function handleRequestRecipientOtp() {
    if (!releaseTarget) return;
    setOtpBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ ok: boolean; maskedPhone: string; demoOtpPreview: string }>(
        `/api/parcels/${releaseTarget.id}/recipient-otp`,
        { method: 'POST', token }
      );
      setOtpPreview({ maskedPhone: res.maskedPhone, demoOtpPreview: res.demoOtpPreview });
      setFeedback(`Verification OTP sent to recipient phone (${res.maskedPhone}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send verification OTP.');
    } finally {
      setOtpBusy(false);
    }
  }

  async function handleReleaseSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!releaseTarget) return;
    setReleaseBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/parcels/${releaseTarget.id}/release`, {
        method: 'POST',
        token,
        body: {
          trackingCode: releaseTrackingCode.trim(),
          receivedByName: releaseName.trim(),
          receiverIdRef: releaseIdRef.trim(),
          receiverPhone: releasePhone.trim(),
          otpCode: releaseOtp.trim(),
          bypassOtpOffline: releaseBypassOffline,
          notes: releaseNotes.trim() || undefined,
        },
      });
      setFeedback(`Parcel ${releaseTarget.trackingNumber} verified and released to ${releaseName.trim()}.`);
      setReleaseTarget(null);
      await loadOperations(true);
      onRefreshParent?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Recipient verification failed.');
    } finally {
      setReleaseBusy(false);
    }
  }

  async function handleIncidentSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!incidentTarget) return;
    setIncidentBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/parcels/${incidentTarget.id}/incident`, {
        method: 'POST',
        token,
        body: {
          incidentType,
          location: incidentLocation.trim() || undefined,
          note: incidentNote.trim(),
        },
      });
      setFeedback(`Incident (${incidentType}) logged on ${incidentTarget.trackingNumber}.`);
      setIncidentTarget(null);
      setIncidentNote('');
      setIncidentLocation('');
      await loadOperations(true);
      onRefreshParent?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log incident.');
    } finally {
      setIncidentBusy(false);
    }
  }

  async function handleUpdateComplaint(complaintId: string, fallbackStatus: string) {
    const draft = complaintDrafts[complaintId];
    const status = draft?.status || fallbackStatus;
    const resolutionNotes = draft?.notes || '';
    setError(null);
    try {
      await apiRequest(`/api/parcels/complaints/${complaintId}`, {
        method: 'PATCH',
        token,
        body: { status, resolutionNotes },
      });
      setFeedback('Parcel complaint updated.');
      await loadOperations(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update complaint.');
    }
  }

  async function handleSaveRule(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      if (editingRule) {
        await apiRequest(`/api/parcels/pricing/${editingRule.id}`, {
          method: 'PATCH',
          token,
          body: {
            stationName: ruleForm.stationName,
            baseFeeEtb: Number(ruleForm.baseFeeEtb),
            perKgEtb: Number(ruleForm.perKgEtb),
            expressMultiplier: Number(ruleForm.expressMultiplier),
            estimatedTransitHoursStandard: Number(ruleForm.estimatedTransitHoursStandard),
            estimatedTransitHoursExpress: Number(ruleForm.estimatedTransitHoursExpress),
            sizeMultipliers: {
              Small: Number(ruleForm.small),
              Medium: Number(ruleForm.medium),
              Large: Number(ruleForm.large),
              'Extra Large': Number(ruleForm.xlarge),
            },
          },
        });
        setFeedback(`Updated parcel pricing rule for ${editingRule.destinationCity}.`);
        setEditingRule(null);
      } else {
        await apiRequest('/api/parcels/pricing', {
          method: 'POST',
          token,
          body: {
            destinationCity: ruleForm.destinationCity,
            stationName: ruleForm.stationName,
            baseFeeEtb: Number(ruleForm.baseFeeEtb),
            perKgEtb: Number(ruleForm.perKgEtb),
            expressMultiplier: Number(ruleForm.expressMultiplier),
            estimatedTransitHoursStandard: Number(ruleForm.estimatedTransitHoursStandard),
            estimatedTransitHoursExpress: Number(ruleForm.estimatedTransitHoursExpress),
            sizeMultipliers: {
              Small: Number(ruleForm.small),
              Medium: Number(ruleForm.medium),
              Large: Number(ruleForm.large),
              'Extra Large': Number(ruleForm.xlarge),
            },
          },
        });
        setFeedback(`Added destination city pricing rule for ${ruleForm.destinationCity}.`);
        setNewRuleOpen(false);
      }
      await loadOperations(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save pricing rule.');
    }
  }

  async function handleToggleRuleActive(rule: ParcelPricingRule) {
    setError(null);
    try {
      await apiRequest(`/api/parcels/pricing/${rule.id}`, {
        method: 'PATCH',
        token,
        body: { active: !rule.active },
      });
      setFeedback(`${rule.destinationCity} pricing rule ${!rule.active ? 'activated' : 'paused'}.`);
      await loadOperations(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to toggle rule.');
    }
  }

  function exportPaymentsCsv() {
    if (!bundle) return;
    const rows = [
      ['Receipt Number', 'Tracking Number', 'Paid By', 'Method', 'Transaction Ref', 'Amount (ETB)', 'Recorded By', 'Paid At'],
      ...bundle.payments.map((p) => [
        p.receiptNumber,
        p.trackingNumber,
        p.paidByName,
        p.method,
        p.transactionRef,
        String(p.amountEtb),
        p.recordedByName,
        p.paidAt,
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `adama-parcel-payments-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading && !bundle) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
        {t.loadingLabel}
      </div>
    );
  }

  if (!bundle) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center space-y-3">
        <p className="text-sm font-semibold text-red-800">{error || 'Unable to load parcel operations.'}</p>
        <button
          type="button"
          onClick={() => loadOperations(true)}
          className="px-4 py-2 bg-red-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const { stats, companies, vehicles, drivers, schedules, payments, complaints, pricingRules } = bundle;
  const canAssign = mode === 'admin' || mode === 'company';
  const canAcceptReject = mode === 'admin' || mode === 'company' || mode === 'driver';
  const canRecordPay = mode === 'admin' || mode === 'station_employee';
  const canRelease = mode === 'admin' || mode === 'station_employee';
  const canTriageComplaint = mode === 'admin' || mode === 'company';

  const modeTitle =
    mode === 'station_employee'
      ? `Destination & Station Parcel Desk${user.stationCity ? ` — ${user.stationCity}` : ''}`
      : mode === 'driver'
      ? 'Assigned Cargo & Parcel Deliveries'
      : mode === 'company'
      ? 'Company Parcel Logistics & Dispatch'
      : 'Intercity Parcel Logistics & Revenue Control';

  const availableTabs: { id: LogisticsTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'shipments', label: 'Shipments Queue', icon: <Package className="w-4 h-4" />, badge: bundle.parcels.length },
    { id: 'scanner', label: 'QR Checkpoint Scan', icon: <QrCode className="w-4 h-4" /> },
    ...(mode !== 'driver'
      ? [{ id: 'payments' as LogisticsTab, label: 'Payments & Revenue', icon: <Receipt className="w-4 h-4" />, badge: payments.length }]
      : []),
    {
      id: 'complaints',
      label: 'Complaints',
      icon: <MessageSquareWarning className="w-4 h-4" />,
      badge: stats.openComplaints,
    },
    ...(mode === 'admin'
      ? [{ id: 'pricing' as LogisticsTab, label: 'Pricing Rules', icon: <SlidersHorizontal className="w-4 h-4" />, badge: pricingRules.length }]
      : []),
  ];

  return (
    <section className="space-y-5">
      {/* Header & Refresh */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#065F46]">
            <PackageCheck className="w-4 h-4" />
            <span>INTERCITY PARCEL LOGISTICS MODULE</span>
          </div>
          <h3 className="text-lg font-bold text-slate-900">{modeTitle}</h3>
          <p className="text-xs text-slate-500">
            Real-time parcel intake, QR chain-of-custody scanning, multi-city destination release, and verified recipient OTP handoff.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onOpenParcelTracker && (
            <button
              type="button"
              onClick={() => onOpenParcelTracker('')}
              className="px-3.5 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg cursor-pointer"
            >
              Public Parcel Portal
            </button>
          )}
          <button
            type="button"
            onClick={() => loadOperations(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] rounded-lg cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Syncing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 tabular-nums">
        {[
          { label: 'Total Requests', val: stats.totalRequests },
          { label: 'Awaiting Approval', val: stats.awaitingApproval },
          { label: 'In Transit / Active', val: stats.inTransit },
          { label: 'Awaiting Collection', val: stats.awaitingCollection },
          { label: 'Delivered', val: stats.delivered },
          { label: 'Delayed / Missing', val: stats.delayedOrMissing, alert: stats.delayedOrMissing > 0 },
          ...(mode !== 'driver'
            ? [
                { label: 'Paid Revenue', val: `${stats.paidRevenueEtb.toLocaleString()} ETB` },
                { label: 'Unpaid Balance', val: `${stats.unpaidAmountEtb.toLocaleString()} ETB` },
              ]
            : []),
          { label: 'Open Complaints', val: stats.openComplaints, alert: stats.openComplaints > 0 },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className={`bg-white border rounded-xl p-4 ${
              kpi.alert ? 'border-amber-300 bg-amber-50/30' : 'border-slate-200'
            }`}
          >
            <span className="text-xs text-slate-500 block">{kpi.label}</span>
            <span className={`text-xl font-bold font-mono mt-1 block ${kpi.alert ? 'text-[#B45309]' : 'text-slate-900'}`}>
              {kpi.val}
            </span>
          </div>
        ))}
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 bg-white border border-slate-200 rounded-xl w-fit">
        {availableTabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              setError(null);
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              tab === item.id ? 'bg-[#4FB3DA] text-[#0F2342]' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
            {typeof item.badge === 'number' && (
              <span className={`font-mono text-[11px] ${tab === item.id ? 'text-[#0F2342]/75' : 'text-slate-400'}`}>
                ({item.badge})
              </span>
            )}
          </button>
        ))}
      </div>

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

      {/* TAB 1: SHIPMENTS QUEUE */}
      {tab === 'shipments' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ADM-PKG-..., phone, recipient, plate..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="All">All Delivery Statuses</option>
              {PARCEL_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="All">All Destination Cities</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  Adama → {c}
                </option>
              ))}
            </select>
          </div>

          {filteredParcels.length === 0 ? (
            <div className="p-10 text-center space-y-2 border border-dashed border-slate-200 rounded-xl">
              <Package className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-800">{t.parcelEmptyTitle}</p>
              <p className="text-xs text-slate-500">
                Parcels submitted through the Sender Portal or Station Desk appear here automatically in real time.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {filteredParcels.map((p) => {
                const canAccept =
                  canAcceptReject &&
                  ['Request Submitted', 'Pending Approval', 'Approved'].includes(p.status);
                const canReject =
                  canAcceptReject && !['Delivered', 'Cancelled'].includes(p.status);
                const canScan = !['Delivered', 'Cancelled'].includes(p.status);

                return (
                  <div key={p.id} className="py-4 first:pt-1 last:pb-1 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-slate-900">{p.trackingNumber}</span>
                          <span className="text-slate-300">·</span>
                          <span className={getParcelStatusTone(p.status)}>
                            {t.parcelStatusLabels[p.status] || p.status}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono text-slate-700">
                            {p.serviceType} · {p.weightKg} kg · {p.size}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-slate-900">
                          Adama → {p.destinationCity}{' '}
                          <span className="text-xs font-normal text-slate-500">({p.destinationStation})</span>
                        </p>
                        <p className="text-xs text-slate-600">
                          {p.category}: {p.packageDescription}
                          {p.fragile ? ' · Fragile' : ''}
                        </p>
                      </div>

                      <div className="text-right tabular-nums text-xs space-y-0.5">
                        <p className="font-mono font-bold text-sm text-[#065F46]">{p.finalPriceEtb} ETB</p>
                        <p className={p.paymentStatus === 'Paid' ? 'text-[#065F46] font-semibold' : 'text-[#B45309] font-semibold'}>
                          {p.paymentStatus}
                          {p.paymentMethod ? ` (${p.paymentMethod})` : ''}
                        </p>
                        <p className="text-[11px] text-slate-400">{formatDateTimeEAT(p.updatedAt)}</p>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-3 gap-2 text-xs bg-slate-50 border border-slate-200 rounded-lg p-3">
                      <div>
                        <span className="text-[11px] text-slate-500 block">Sender</span>
                        <span className="font-semibold text-slate-900">{p.senderName}</span>
                        <span className="text-slate-600 block font-mono">{p.senderPhone}</span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 block">Recipient</span>
                        <span className="font-semibold text-slate-900">{p.recipientName}</span>
                        <span className="text-slate-600 block font-mono">{p.recipientPhone}</span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 block">Carrier &amp; Driver</span>
                        <span className="font-semibold text-slate-900">{p.companyName || 'Awaiting Carrier'}</span>
                        <span className="text-slate-600 block font-mono">
                          {p.vehicleRegNumber ? `${p.vehicleRegNumber} · ${p.driverName || ''}` : 'Driver/Vehicle Unassigned'}
                        </span>
                      </div>
                    </div>

                    {p.incidentFlag && (
                      <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0" />
                        <span>
                          <strong>{p.incidentFlag.type}:</strong> {p.incidentFlag.note} (by {p.incidentFlag.reportedByName})
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {canAccept && (
                        <button
                          type="button"
                          onClick={() => handleAcceptReject(p, 'accept')}
                          className="px-3 py-1.5 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          Accept Request
                        </button>
                      )}
                      {canAssign && p.status !== 'Delivered' && p.status !== 'Cancelled' && (
                        <button
                          type="button"
                          onClick={() => openAssignModal(p)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          <Truck className="w-3.5 h-3.5" />
                          <span>{p.driverId ? 'Reassign Vehicle/Driver' : 'Assign Vehicle & Driver'}</span>
                        </button>
                      )}
                      {canScan && (
                        <button
                          type="button"
                          onClick={() => {
                            setScanCode(p.trackingNumber);
                            setTab('scanner');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#065F46] text-[#065F46] hover:bg-emerald-50 text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>Scan Checkpoint</span>
                        </button>
                      )}
                      {canRecordPay && p.paymentStatus !== 'Paid' && p.status !== 'Cancelled' && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayTarget(p);
                            setPayMethod('Cash at Station');
                            setPayRef('');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          <Banknote className="w-3.5 h-3.5" />
                          <span>Record Payment</span>
                        </button>
                      )}
                      {canRelease && !['Delivered', 'Cancelled'].includes(p.status) && (
                        <button
                          type="button"
                          onClick={() => openReleaseModal(p)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Verify Recipient &amp; Release</span>
                        </button>
                      )}
                      {!['Delivered', 'Cancelled'].includes(p.status) && (
                        <button
                          type="button"
                          onClick={() => {
                            setIncidentTarget(p);
                            setIncidentType('Delayed');
                            setIncidentNote('');
                            setIncidentLocation('');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-amber-300 text-[#B45309] hover:bg-amber-50 text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Report Lost / Delayed</span>
                        </button>
                      )}
                      {canReject && (
                        <button
                          type="button"
                          onClick={() => handleAcceptReject(p, 'reject')}
                          className="px-3 py-1.5 border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          {mode === 'driver' ? 'Decline Assignment' : 'Reject'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDetailParcel(p)}
                        className="ml-auto text-xs font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                      >
                        QR &amp; Audit Log ({p.scanHistory.length})
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: QR CHECKPOINT SCANNER */}
      {tab === 'scanner' && (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleQuickScanSubmit}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <QrCode className="w-5 h-5 text-[#065F46]" />
                <span>Scan Parcel QR Code / Checkpoint Update</span>
              </h3>
              <button
                type="button"
                onClick={() => setCameraOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{cameraOpen ? 'Stop Camera' : 'Camera QR Scan'}</span>
              </button>
            </div>

            {cameraOpen && (
              <div className="p-3 rounded-xl bg-slate-950 text-white space-y-2">
                <video ref={videoRef} playsInline muted className="w-full max-h-52 object-cover rounded-lg bg-slate-900" />
                {cameraMsg && <p className="text-xs text-amber-300">{cameraMsg}</p>}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tracking Number or Scanned QR Payload *
              </label>
              <input
                type="text"
                required
                value={scanCode}
                onChange={(e) => setScanCode(e.target.value)}
                placeholder="ADM-PKG-2026-000001 or ADAMA-PARCEL|ADM-PKG-..."
                className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Checkpoint Event *</label>
              <select
                value={scanAction}
                onChange={(e) => setScanAction(e.target.value as ScanCheckpointValue)}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {SCAN_CHECKPOINTS.map((cp) => (
                  <option key={cp.value} value={cp.value}>
                    {cp.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Station / Checkpoint Location
                </label>
                <input
                  type="text"
                  value={scanLocation}
                  onChange={(e) => setScanLocation(e.target.value)}
                  placeholder="e.g. Adama Gate 2 Loading Bay"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Link Verified Vehicle (Optional)
                </label>
                <select
                  value={scanVehicleId}
                  onChange={(e) => setScanVehicleId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Keep assigned vehicle</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.registrationNumber} ({v.vehicleType})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Handler Note (Optional)</label>
              <input
                type="text"
                value={scanNotes}
                onChange={(e) => setScanNotes(e.target.value)}
                placeholder="e.g. Loaded in rear luggage compartment, sealed intact"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={scanBusy}
              className="w-full min-h-[44px] py-2.5 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-60"
            >
              {scanBusy ? 'Recording Scan...' : 'Record Timestamped QR Scan'}
            </button>
          </form>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h4 className="text-sm font-bold text-slate-900">Quick-Select Active Parcels</h4>
            {bundle.parcels.filter((p) => !['Delivered', 'Cancelled'].includes(p.status)).length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No active parcels waiting to be scanned.</p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                {bundle.parcels
                  .filter((p) => !['Delivered', 'Cancelled'].includes(p.status))
                  .slice(0, 12)
                  .map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setScanCode(p.trackingNumber)}
                      className="w-full text-left py-2.5 px-2 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer space-y-0.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-bold text-slate-900">{p.trackingNumber}</span>
                        <span className={getParcelStatusTone(p.status)}>{p.status}</span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Adama → {p.destinationCity} · {p.packageDescription}
                      </p>
                    </button>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: PAYMENTS & REVENUE LEDGER */}
      {tab === 'payments' && mode !== 'driver' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Delivery Revenue &amp; Payment Ledger</h3>
              <p className="text-xs text-slate-500">
                Verified cash and digital gateway receipts issued across all parcel shipments
              </p>
            </div>
            <button
              type="button"
              onClick={exportPaymentsCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Payments CSV</span>
            </button>
          </div>

          {payments.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">No parcel payments recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-3">Receipt</th>
                    <th className="py-2.5 px-3">Tracking</th>
                    <th className="py-2.5 px-3">Paid By</th>
                    <th className="py-2.5 px-3">Method &amp; Ref</th>
                    <th className="py-2.5 px-3">Recorded By</th>
                    <th className="py-2.5 px-3">Timestamp</th>
                    <th className="py-2.5 pl-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {payments.map((pay) => (
                    <tr key={pay.id}>
                      <td className="py-2.5 pr-3 font-mono font-bold text-[#065F46]">{pay.receiptNumber}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-900">{pay.trackingNumber}</td>
                      <td className="py-2.5 px-3 text-slate-800">{pay.paidByName}</td>
                      <td className="py-2.5 px-3">
                        <span className="font-semibold text-slate-900 block">{pay.method}</span>
                        <span className="font-mono text-[11px] text-slate-500">{pay.transactionRef}</span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{pay.recordedByName}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-500">{formatDateTimeEAT(pay.paidAt)}</td>
                      <td className="py-2.5 pl-3 text-right font-mono font-bold text-slate-900">
                        {pay.amountEtb} ETB
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: COMPLAINTS */}
      {tab === 'complaints' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="text-base font-bold text-slate-900">Sender &amp; Recipient Parcel Complaints</h3>
          {complaints.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">No parcel complaints logged.</p>
          ) : (
            <div className="divide-y divide-slate-200">
              {complaints.map((c) => {
                const draft = complaintDrafts[c.id] || {
                  status: c.status,
                  notes: c.resolutionNotes || '',
                };
                return (
                  <div key={c.id} className="py-4 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900">{c.complaintCode}</span>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono text-[#065F46]">{c.trackingNumber}</span>
                        <span className="text-slate-300">·</span>
                        <span className="font-semibold text-[#B45309]">{c.issueType}</span>
                      </div>
                      <span className="font-semibold text-slate-800">{c.status}</span>
                    </div>
                    <p className="text-slate-700">{c.description}</p>
                    <p className="text-[11px] text-slate-500">
                      Submitted by {c.submittedByName} ({c.submittedByRole}) · {formatDateTimeEAT(c.createdAt)}
                    </p>
                    {canTriageComplaint && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <select
                          value={draft.status}
                          onChange={(e) =>
                            setComplaintDrafts((prev) => ({
                              ...prev,
                              [c.id]: { ...draft, status: e.target.value },
                            }))
                          }
                          className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="Open">Open</option>
                          <option value="Investigating">Investigating</option>
                          <option value="Resolved">Resolved</option>
                        </select>
                        <input
                          type="text"
                          value={draft.notes}
                          onChange={(e) =>
                            setComplaintDrafts((prev) => ({
                              ...prev,
                              [c.id]: { ...draft, notes: e.target.value },
                            }))
                          }
                          placeholder="Resolution note or compensation/action taken..."
                          className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() => handleUpdateComplaint(c.id, c.status)}
                          className="px-3.5 py-1.5 bg-[#4FB3DA] text-[#0F2342] font-semibold rounded-lg cursor-pointer"
                        >
                          Save Update
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: ADMIN PRICING RULES */}
      {tab === 'pricing' && mode === 'admin' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Destination City Tariff &amp; Weight Rules</h3>
              <p className="text-xs text-slate-500">
                Configure authoritative base fees, per-kg rates, size multipliers, and Express service rates
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingRule(null);
                setRuleForm({
                  destinationCity: '',
                  stationName: '',
                  baseFeeEtb: 140,
                  perKgEtb: 25,
                  expressMultiplier: 1.45,
                  estimatedTransitHoursStandard: 4,
                  estimatedTransitHoursExpress: 3,
                  small: 1,
                  medium: 1.25,
                  large: 1.6,
                  xlarge: 2.1,
                });
                setNewRuleOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#4FB3DA] text-[#0F2342] text-xs font-semibold rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Destination City</span>
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 bg-slate-50">
                    <th className="py-3 px-4">Destination City &amp; Station</th>
                    <th className="py-3 px-3">Base Fee</th>
                    <th className="py-3 px-3">Per kg</th>
                    <th className="py-3 px-3">Express Rate</th>
                    <th className="py-3 px-3">Transit Hours</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {pricingRules.map((rule) => (
                    <tr key={rule.id}>
                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-900 block">{rule.destinationCity}</span>
                        <span className="text-slate-500">{rule.stationName}</span>
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold text-slate-900">{rule.baseFeeEtb} ETB</td>
                      <td className="py-3 px-3 font-mono text-slate-800">{rule.perKgEtb} ETB/kg</td>
                      <td className="py-3 px-3 font-mono text-slate-800">×{rule.expressMultiplier}</td>
                      <td className="py-3 px-3 font-mono text-slate-600">
                        {rule.estimatedTransitHoursStandard}h Std / {rule.estimatedTransitHoursExpress}h Exp
                      </td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => handleToggleRuleActive(rule)}
                          className={`font-semibold cursor-pointer ${rule.active ? 'text-[#065F46]' : 'text-slate-400'}`}
                        >
                          {rule.active ? 'Active' : 'Paused'}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setNewRuleOpen(false);
                            setEditingRule(rule);
                            setRuleForm({
                              destinationCity: rule.destinationCity,
                              stationName: rule.stationName,
                              baseFeeEtb: rule.baseFeeEtb,
                              perKgEtb: rule.perKgEtb,
                              expressMultiplier: rule.expressMultiplier,
                              estimatedTransitHoursStandard: rule.estimatedTransitHoursStandard,
                              estimatedTransitHoursExpress: rule.estimatedTransitHoursExpress,
                              small: rule.sizeMultipliers.Small,
                              medium: rule.sizeMultipliers.Medium,
                              large: rule.sizeMultipliers.Large,
                              xlarge: rule.sizeMultipliers['Extra Large'],
                            });
                          }}
                          className="text-xs font-semibold text-[#065F46] hover:underline cursor-pointer"
                        >
                          Edit Tariff
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: PARCEL QR & AUDIT LOG */}
      {detailParcel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Parcel QR &amp; Custody Audit Log</h3>
                <p className="text-xs font-mono text-[#065F46]">{detailParcel.trackingNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailParcel(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="flex flex-col sm:flex-row gap-4 items-center bg-slate-50 border border-slate-200 rounded-xl p-4">
                {detailQrUrl && (
                  <img
                    src={detailQrUrl}
                    alt={`QR ${detailParcel.trackingNumber}`}
                    className="w-32 h-32 rounded-lg border border-slate-200 bg-white p-1"
                  />
                )}
                <div className="text-xs space-y-1">
                  <p className="font-bold text-sm text-slate-900">
                    Adama → {detailParcel.destinationCity} ({detailParcel.destinationStation})
                  </p>
                  <p className={getParcelStatusTone(detailParcel.status)}>{detailParcel.status}</p>
                  <p className="text-slate-600">
                    Sender: {detailParcel.senderName} ({detailParcel.senderPhone})
                  </p>
                  <p className="text-slate-600">
                    Recipient: {detailParcel.recipientName} ({detailParcel.recipientPhone})
                  </p>
                </div>
              </div>

              {detailParcel.deliveryConfirmation && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#065F46]" />
                    <span>Delivery Confirmation</span>
                  </p>
                  <p>
                    Collected by {detailParcel.deliveryConfirmation.receivedByName} (ID:{' '}
                    {detailParcel.deliveryConfirmation.receiverIdRef})
                  </p>
                  <p>
                    Released by {detailParcel.deliveryConfirmation.confirmedByName} at{' '}
                    {formatDateTimeEAT(detailParcel.deliveryConfirmation.deliveredAt)}
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Timestamped Scan History
                </h4>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {detailParcel.scanHistory.map((ev) => (
                    <div key={ev.id} className="p-3 flex items-start justify-between gap-2 text-xs">
                      <div className="space-y-0.5">
                        <p className="font-semibold text-slate-900">
                          {ev.eventType} → <span className="text-[#065F46]">{ev.statusAfter}</span>
                        </p>
                        <p className="text-slate-600 flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-slate-400" />
                          <span>{ev.location}</span>
                        </p>
                        {ev.notes && <p className="text-slate-500">{ev.notes}</p>}
                        <p className="text-[11px] text-slate-400">
                          Responsible User: {ev.scannedByName} ({ev.scannedByRole})
                        </p>
                      </div>
                      <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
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

      {/* MODAL: ASSIGN COMPANY / VEHICLE / DRIVER */}
      {assignTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleAssignSubmit}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Assign Verified Carrier &amp; Driver</h3>
                <p className="text-xs font-mono text-slate-500">{assignTarget.trackingNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setAssignTarget(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs">
              {mode === 'admin' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Transport Company *</label>
                  <select
                    required
                    value={assignCompanyId}
                    onChange={(e) => setAssignCompanyId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Select company...</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Verified Vehicle *</label>
                <select
                  required
                  value={assignVehicleId}
                  onChange={(e) => setAssignVehicleId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Select verified vehicle...</option>
                  {vehicles
                    .filter((v) => !assignCompanyId || v.companyId === assignCompanyId)
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.registrationNumber} — {v.vehicleType} ({v.stationPresenceStatus || 'Outside'})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Licensed Driver *</label>
                <select
                  required
                  value={assignDriverId}
                  onChange={(e) => setAssignDriverId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Select verified driver...</option>
                  {drivers
                    .filter((d) => !assignCompanyId || d.companyId === assignCompanyId)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.fullName} ({d.phone})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Link Trip Schedule (Optional)</label>
                <select
                  value={assignScheduleId}
                  onChange={(e) => setAssignScheduleId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Unlinked / Flexible Dispatch</option>
                  {schedules
                    .filter((s) => !assignCompanyId || s.companyId === assignCompanyId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.route?.name || s.routeId} · {s.vehicleRegNumber || ''} · {s.status}
                      </option>
                    ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={assignBusy}
                className="w-full min-h-[44px] py-2.5 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-60"
              >
                {assignBusy ? 'Assigning...' : 'Confirm Assignment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: STATION RECORD PAYMENT */}
      {payTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handlePaySubmit}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Record Parcel Payment</h3>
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
            <div className="p-5 space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                <span className="font-semibold text-[#065F46]">Official Tariff Due</span>
                <span className="font-mono text-lg font-bold text-[#065F46]">{payTarget.finalPriceEtb} ETB</span>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Payment Method</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as ParcelPaymentMethod)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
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
                  <label className="block font-semibold text-slate-700 mb-1">Transaction Reference</label>
                  <input
                    type="text"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="e.g. TXN-948210"
                    className="w-full px-3 py-2 font-mono text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              )}
              <button
                type="submit"
                disabled={payBusy}
                className="w-full min-h-[44px] py-2.5 bg-[#4FB3DA] text-[#0F2342] font-semibold rounded-xl cursor-pointer disabled:opacity-60"
              >
                {payBusy ? 'Recording...' : `Confirm ${payTarget.finalPriceEtb} ETB Payment & Generate Receipt`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: RECIPIENT VERIFICATION & COLLECTION RELEASE */}
      {releaseTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleReleaseSubmit}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Recipient Verification &amp; Package Release</h3>
                <p className="text-xs font-mono text-[#065F46]">{releaseTarget.trackingNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setReleaseTarget(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <p className="font-bold text-slate-900">
                  Expected Recipient: {releaseTarget.recipientName} ({releaseTarget.recipientPhone})
                </p>
                <p className="text-slate-600">
                  Destination: {releaseTarget.destinationStation} · Payment Status:{' '}
                  <strong className={releaseTarget.paymentStatus === 'Paid' ? 'text-[#065F46]' : 'text-[#B45309]'}>
                    {releaseTarget.paymentStatus} ({releaseTarget.finalPriceEtb} ETB)
                  </strong>
                </p>
              </div>

              <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-sky-950">Step 1: Recipient Phone OTP Verification</span>
                  <button
                    type="button"
                    disabled={otpBusy}
                    onClick={handleRequestRecipientOtp}
                    className="px-3 py-1.5 bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                  >
                    {otpBusy ? 'Sending...' : otpPreview ? 'Resend 6-Digit OTP' : 'Send 6-Digit OTP'}
                  </button>
                </div>
                {otpPreview && (
                  <p className="text-[11px] text-sky-900">
                    OTP dispatched to <strong>{otpPreview.maskedPhone}</strong> · Desk verification code preview:{' '}
                    <span className="font-mono font-bold text-sky-950 bg-white px-2 py-0.5 rounded border border-sky-200">
                      {otpPreview.demoOtpPreview}
                    </span>
                  </p>
                )}
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Verified Tracking Number or Scanned QR *
                  </label>
                  <input
                    type="text"
                    required
                    value={releaseTrackingCode}
                    onChange={(e) => setReleaseTrackingCode(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Receiver Full Name *</label>
                  <input
                    type="text"
                    required
                    value={releaseName}
                    onChange={(e) => setReleaseName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    National / Kebele ID / Passport Ref *
                  </label>
                  <input
                    type="text"
                    required
                    value={releaseIdRef}
                    onChange={(e) => setReleaseIdRef(e.target.value)}
                    placeholder="e.g. ETH-ID-491820"
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Receiver Phone *</label>
                  <input
                    type="tel"
                    required
                    value={releasePhone}
                    onChange={(e) => setReleasePhone(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    6-Digit OTP {!releaseBypassOffline && '*'}
                  </label>
                  <input
                    type="text"
                    required={!releaseBypassOffline}
                    disabled={releaseBypassOffline}
                    value={releaseOtp}
                    onChange={(e) => setReleaseOtp(e.target.value)}
                    placeholder="123456"
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={releaseBypassOffline}
                  onChange={(e) => setReleaseBypassOffline(e.target.checked)}
                  className="w-4 h-4 accent-[#065F46]"
                />
                <span>SMS unavailable — release after physical government ID check &amp; counter confirmation</span>
              </label>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Release Notes (Optional)</label>
                <input
                  type="text"
                  value={releaseNotes}
                  onChange={(e) => setReleaseNotes(e.target.value)}
                  placeholder="Condition verified in presence of recipient"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <button
                type="submit"
                disabled={releaseBusy}
                className="w-full min-h-[44px] py-2.5 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] font-semibold rounded-xl cursor-pointer disabled:opacity-60"
              >
                {releaseBusy ? 'Confirming Delivery...' : 'Confirm Recipient Identity & Mark Delivered'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: REPORT LOST / DAMAGED / DELAYED */}
      {incidentTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleIncidentSubmit}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Report Parcel Incident</h3>
                <p className="text-xs font-mono text-slate-500">{incidentTarget.trackingNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setIncidentTarget(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Incident Category *</label>
                <select
                  value={incidentType}
                  onChange={(e) => setIncidentType(e.target.value as 'Delayed' | 'Damaged' | 'Lost')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Delayed">Delayed (Updates status to Delayed)</option>
                  <option value="Damaged">Damaged (Updates status to Delayed / Damaged)</option>
                  <option value="Lost">Lost / Missing (Updates status to Reported Missing)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Current Checkpoint / Location</label>
                <input
                  type="text"
                  value={incidentLocation}
                  onChange={(e) => setIncidentLocation(e.target.value)}
                  placeholder="e.g. Modjo Highway Checkpoint"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Details *</label>
                <textarea
                  rows={3}
                  required
                  minLength={4}
                  value={incidentNote}
                  onChange={(e) => setIncidentNote(e.target.value)}
                  placeholder="Describe delay reason, package damage, or missing status..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={incidentBusy}
                className="w-full min-h-[44px] py-2.5 bg-red-700 hover:bg-red-800 text-white font-semibold rounded-xl cursor-pointer disabled:opacity-60"
              >
                {incidentBusy ? 'Submitting...' : 'Log Incident & Notify Stakeholders'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ADD / EDIT PRICING RULE */}
      {(editingRule || newRuleOpen) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSaveRule}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingRule ? `Edit Pricing: ${editingRule.destinationCity}` : 'New Destination City Pricing'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingRule(null);
                  setNewRuleOpen(false);
                }}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              {!editingRule && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Destination City *</label>
                  <input
                    required
                    value={ruleForm.destinationCity}
                    onChange={(e) => setRuleForm({ ...ruleForm, destinationCity: e.target.value })}
                    placeholder="e.g. Mekelle"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              )}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Destination Station Name *</label>
                <input
                  required
                  value={ruleForm.stationName}
                  onChange={(e) => setRuleForm({ ...ruleForm, stationName: e.target.value })}
                  placeholder="e.g. Hawassa Regional Terminal"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Base ETB</label>
                  <input
                    type="number"
                    min={10}
                    required
                    value={ruleForm.baseFeeEtb}
                    onChange={(e) => setRuleForm({ ...ruleForm, baseFeeEtb: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Per kg ETB</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={ruleForm.perKgEtb}
                    onChange={(e) => setRuleForm({ ...ruleForm, perKgEtb: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Express ×</label>
                  <input
                    type="number"
                    step="0.05"
                    min={1}
                    required
                    value={ruleForm.expressMultiplier}
                    onChange={(e) => setRuleForm({ ...ruleForm, expressMultiplier: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Standard Hours</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={ruleForm.estimatedTransitHoursStandard}
                    onChange={(e) =>
                      setRuleForm({ ...ruleForm, estimatedTransitHoursStandard: Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Express Hours</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={ruleForm.estimatedTransitHoursExpress}
                    onChange={(e) =>
                      setRuleForm({ ...ruleForm, estimatedTransitHoursExpress: Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">S ×</label>
                  <input
                    type="number"
                    step="0.05"
                    min={0.5}
                    value={ruleForm.small}
                    onChange={(e) => setRuleForm({ ...ruleForm, small: Number(e.target.value) })}
                    className="w-full px-2 py-1.5 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">M ×</label>
                  <input
                    type="number"
                    step="0.05"
                    min={0.5}
                    value={ruleForm.medium}
                    onChange={(e) => setRuleForm({ ...ruleForm, medium: Number(e.target.value) })}
                    className="w-full px-2 py-1.5 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">L ×</label>
                  <input
                    type="number"
                    step="0.05"
                    min={0.5}
                    value={ruleForm.large}
                    onChange={(e) => setRuleForm({ ...ruleForm, large: Number(e.target.value) })}
                    className="w-full px-2 py-1.5 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">XL ×</label>
                  <input
                    type="number"
                    step="0.05"
                    min={0.5}
                    value={ruleForm.xlarge}
                    onChange={(e) => setRuleForm({ ...ruleForm, xlarge: Number(e.target.value) })}
                    className="w-full px-2 py-1.5 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full min-h-[44px] py-2.5 bg-[#4FB3DA] text-[#0F2342] font-semibold rounded-xl cursor-pointer"
              >
                Save Pricing Rule
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};

export default LogisticsWorkspace;
