import {
  AlertTriangle,
  ArrowRight,
  Bus,
  CalendarRange,
  Camera,
  CheckCircle2,
  Clock,
  Copy,
  Cpu,
  Download,
  FileDown,
  History,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Plus,
  Printer,
  QrCode,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  apiRequest,
  formatDateTimeEAT,
  type GateDashboardBundle,
  type GateVehicleSummary, apiUrl, } from '../lib/api';
import { downloadVehicleQrCardPdf, downloadVehicleQrCardPng } from '../lib/qrCardExport';
import { getCameraStream, startVideoQrLoop } from '../lib/qrScannerHelper';
import type {
  BarrierActionStatus,
  Driver,
  ExitTicket,
  ExitTicketPaymentMethod,
  GateDirection,
  GateScanMethod,
  OfflineGateScanItem,
  ScannerDevice,
  ScannerType,
  ScheduleTrip,
  TransportCompany,
  Vehicle,
  VehicleGateLog,
} from '../types';
import { ExitTicketCard } from './ExitTicketCard';
import { StatusText } from './StatusText';

interface StationGateScannerProps {
  token: string;
  canScan: boolean;
  drivers: Driver[];
  vehicles: Vehicle[];
  companies: TransportCompany[];
  initialLogs?: VehicleGateLog[];
  agencyName?: string;
  onRefresh: () => void;
}

type GateModuleTab = 'scanners' | 'barriers' | 'vehicles' | 'destinations' | 'history' | 'reports' | 'hardware';

const OFFLINE_QUEUE_STORAGE_KEY = 'adama_gate_offline_queue_v1';

function loadOfflineQueue(): OfflineGateScanItem[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const StationGateScanner: React.FC<StationGateScannerProps> = ({
  token,
  canScan,
  drivers: propDrivers,
  vehicles: propVehicles,
  companies: propCompanies,
  initialLogs = [],
  agencyName = 'Adama City Transport Agency',
  onRefresh,
}) => {
  const [dashboard, setDashboard] = useState<GateDashboardBundle | null>(null);
  const [activeTab, setActiveTab] = useState<GateModuleTab>('scanners');

  // Entry & Exit gate inputs & scanner device bindings
  const [selectedEntryDeviceId, setSelectedEntryDeviceId] = useState('');
  const [entryQrInput, setEntryQrInput] = useState('');
  const [entryCheckpoint, setEntryCheckpoint] = useState('Entry Gate A');
  const [entryExpectedRouteId, setEntryExpectedRouteId] = useState('');
  const [entryScanMethod, setEntryScanMethod] = useState<GateScanMethod>('Automatic QR');
  const [entryManualReason, setEntryManualReason] = useState('');

  const [selectedExitDeviceId, setSelectedExitDeviceId] = useState('');
  const [exitQrInput, setExitQrInput] = useState('');
  const [exitCheckpoint, setExitCheckpoint] = useState('Exit Gate B');
  const [exitExpectedRouteId, setExitExpectedRouteId] = useState('');
  const [exitScanMethod, setExitScanMethod] = useState<GateScanMethod>('Automatic QR');
  const [exitManualReason, setExitManualReason] = useState('');

  // USB HID Keyboard-Wedge Auto-Capture Mode
  const [usbAutoGate, setUsbAutoGate] = useState<GateDirection | null>(null);
  const entryInputRef = useRef<HTMLInputElement | null>(null);
  const exitInputRef = useRef<HTMLInputElement | null>(null);

  // Offline Queue & Sync
  const [isBrowserOnline, setIsBrowserOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulateOffline, setSimulateOffline] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<OfflineGateScanItem[]>(loadOfflineQueue);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [offlineSyncMsg, setOfflineSyncMsg] = useState<string | null>(null);

  // Optional shared camera / plate OCR
  const [detectedPlate, setDetectedPlate] = useState('');
  const [plateConfidenceNote, setPlateConfidenceNote] = useState('');
  const [ocrStatus, setOcrStatus] = useState<string | null>(null);
  const [ocrRunning, setOcrRunning] = useState(false);

  const [scanningGate, setScanningGate] = useState<GateDirection | null>(null);
  const [scanResult, setScanResult] = useState<{
    direction: GateDirection;
    log?: VehicleGateLog;
    vehicle?: Vehicle;
    tripUpdated?: ScheduleTrip;
    barrierStatus?: BarrierActionStatus;
    queuedOffline?: boolean;
    queuedMessage?: string;
    exitTicket?: ExitTicket;
    exitFeeMessage?: string;
  } | null>(null);
  const [lowBalanceInfo, setLowBalanceInfo] = useState<{
    qrInput: string;
    checkpoint: string;
    requiredFeeEtb: number;
    feeRuleLabel: string;
    balanceEtb: number;
    shortfallEtb: number;
    plate?: string;
    driverName?: string;
  } | null>(null);
  const [manualPayMethod, setManualPayMethod] = useState<ExitTicketPaymentMethod>('manual_cash');
  const [manualPayReason, setManualPayReason] = useState('');
  const [manualPayBusy, setManualPayBusy] = useState(false);
  const [scanError, setScanError] = useState<{
    direction: GateDirection;
    message: string;
    rejectedUnregistered?: boolean;
    rejectedRevoked?: boolean;
    duplicateBlocked?: boolean;
    barrierStatus?: BarrierActionStatus;
  } | null>(null);
  const [mismatchInfo, setMismatchInfo] = useState<{
    direction: GateDirection;
    qrInput: string;
    expectedPlate: string;
    detectedPlate: string;
    driverName: string;
  } | null>(null);
  const [overrideReason, setOverrideReason] = useState('');

  // Camera state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraTargetGate, setCameraTargetGate] = useState<GateDirection>('Entry');
  const [cameraMsg, setCameraMsg] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Filters & search
  const [vehicleSearch, setVehicleSearch] = useState('');
  const [vehicleStatusFilter, setVehicleStatusFilter] = useState<
    'all' | 'Inside Station' | 'Exited' | 'Waiting to Enter'
  >('all');
  const [historySearch, setHistorySearch] = useState('');
  const [historyDirFilter, setHistoryDirFilter] = useState<'all' | GateDirection>('all');
  const [historyMethodFilter, setHistoryMethodFilter] = useState<'all' | GateScanMethod>('all');
  const [reportPeriod, setReportPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');

  // Registration modal / panel
  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [registerBusy, setRegisterBusy] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [registerSuccess, setRegisterSuccess] = useState<string | null>(null);
  const [regForm, setRegForm] = useState({
    registrationNumber: '',
    vehicleType: 'Minibus' as Vehicle['vehicleType'],
    vehicleLevel: 2 as 1 | 2 | 3,
    model: 'Toyota HiAce Quantum',
    capacity: 14,
    companyId: propCompanies[0]?.id || 'cmp-1',
    startingStation: 'Adama Main Station',
    assignedRouteId: '',
    driverMode: 'existing' as 'existing' | 'new',
    driverId: '',
    driverName: '',
    driverPhone: '+251 9',
    driverLicenseNumber: '',
  });

  // Modals for QR Pass, PDF/PNG/Print, Revocation & Per-Vehicle History
  const [qrModalVehicle, setQrModalVehicle] = useState<GateVehicleSummary | null>(null);
  const [qrModalDataUrl, setQrModalDataUrl] = useState<string>('');
  const [copiedPayload, setCopiedPayload] = useState(false);
  const [exportingCard, setExportingCard] = useState<'png' | 'pdf' | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revokingQr, setRevokingQr] = useState(false);
  const [revokeFeedback, setRevokeFeedback] = useState<string | null>(null);
  const [lastRevokedTokenForTest, setLastRevokedTokenForTest] = useState<string | null>(null);
  const [historyModalVehicle, setHistoryModalVehicle] = useState<GateVehicleSummary | null>(null);

  // Hardware Scanner Device Registration & API Key Management
  const [newScannerForm, setNewScannerForm] = useState({
    name: '',
    deviceCode: '',
    scannerType: 'Fixed Network' as ScannerType,
    direction: 'Entry' as GateDirection,
    gateCheckpoint: 'Entry Gate A',
    assignedRouteId: '',
    barrierEnabled: true,
    barrierControllerUrl: '',
  });
  const [creatingScanner, setCreatingScanner] = useState(false);
  const [scannerMgmtError, setScannerMgmtError] = useState<string | null>(null);
  const [revealedApiKeyInfo, setRevealedApiKeyInfo] = useState<{
    deviceCode: string;
    name: string;
    rawApiKey: string;
  } | null>(null);
  const [copiedScannerKey, setCopiedScannerKey] = useState(false);

  // Barrier control, safety telemetry & manual override state
  const [overrideTargetDevice, setOverrideTargetDevice] = useState<ScannerDevice | null>(null);
  const [barrierOverrideReason, setBarrierOverrideReason] = useState('');
  const [barrierBusyId, setBarrierBusyId] = useState<string | null>(null);
  const [barrierNotice, setBarrierNotice] = useState<string | null>(null);
  const [barrierError, setBarrierError] = useState<string | null>(null);

  const fetchDashboard = useCallback(async () => {
    try {
      const bundle = await apiRequest<GateDashboardBundle>('/api/gate-access/dashboard', { token });
      setDashboard(bundle);
    } catch {
      // ignore transient poll failure
    }
  }, [token]);

  useEffect(() => {
    fetchDashboard();
    const timer = setInterval(fetchDashboard, 10_000);

    let eventSource: EventSource | null = null;
    let skipInitialSnapshot = true;
    if (typeof window !== 'undefined' && 'EventSource' in window) {
      eventSource = new EventSource(apiUrl('/api/public/stream'));
      eventSource.addEventListener('station_update', () => {
        if (skipInitialSnapshot) {
          skipInitialSnapshot = false;
          return;
        }
        fetchDashboard();
      });
    }

    return () => {
      clearInterval(timer);
      if (eventSource) {
        eventSource.close();
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [fetchDashboard]);

  useEffect(() => {
    try {
      localStorage.setItem(OFFLINE_QUEUE_STORAGE_KEY, JSON.stringify(offlineQueue));
    } catch {
      // ignore storage quota errors
    }
  }, [offlineQueue]);

  useEffect(() => {
    const onOnline = () => setIsBrowserOnline(true);
    const onOffline = () => setIsBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (dashboard?.routes?.length && !regForm.assignedRouteId) {
      const mojoRoute = dashboard.routes.find((r) => r.destination === 'Mojo') || dashboard.routes[0];
      if (mojoRoute) {
        setRegForm((prev) => ({
          ...prev,
          assignedRouteId: mojoRoute.id,
          companyId: dashboard.companies[0]?.id || prev.companyId,
        }));
      }
    }
    if (dashboard?.scannerDevices?.length) {
      if (!selectedEntryDeviceId) {
        const firstEntry = dashboard.scannerDevices.find((d) => d.direction === 'Entry' && d.status === 'Active');
        if (firstEntry) {
          setSelectedEntryDeviceId(firstEntry.id);
          setEntryCheckpoint(firstEntry.gateCheckpoint);
        }
      }
      if (!selectedExitDeviceId) {
        const firstExit = dashboard.scannerDevices.find((d) => d.direction === 'Exit' && d.status === 'Active');
        if (firstExit) {
          setSelectedExitDeviceId(firstExit.id);
          setExitCheckpoint(firstExit.gateCheckpoint);
        }
      }
    }
  }, [dashboard, regForm.assignedRouteId, selectedEntryDeviceId, selectedExitDeviceId]);

  useEffect(() => {
    if (usbAutoGate === 'Entry') {
      entryInputRef.current?.focus();
    } else if (usbAutoGate === 'Exit') {
      exitInputRef.current?.focus();
    }
  }, [usbAutoGate, activeTab]);

  useEffect(() => {
    const tokenValue = qrModalVehicle?.qrToken || qrModalVehicle?.qrPayload;
    if (!tokenValue) {
      setQrModalDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(tokenValue, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: { dark: '#064E3B', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrModalDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [qrModalVehicle]);

  useEffect(() => {
    if (!cameraActive) return;
    let cancelled = false;
    let stopLoop: (() => void) | null = null;
    let lastVal = '';
    let lastReadAt = 0;

    async function attachCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraMsg(
          'Camera access unavailable in this browser. Scan with a USB QR reader, select a registered vehicle, or enter a plate/QR manually.'
        );
        setCameraActive(false);
        return;
      }
      try {
        let stream = streamRef.current;
        if (!stream || stream.getTracks().every((t) => t.readyState === 'ended')) {
          stream = await getCameraStream();
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          streamRef.current = stream;
        }
        const video = videoRef.current;
        if (!video) {
          setCameraMsg('Unable to attach camera preview. Use USB QR input or manual lookup.');
          return;
        }
        if (video.srcObject !== stream) {
          video.srcObject = stream;
        }
        await video.play();
        if (cancelled) return;
        setCameraMsg(`Camera active for ${cameraTargetGate} Gate. Present vehicle QR or capture license plate below.`);
        stopLoop = startVideoQrLoop(
          video,
          (val) => {
            const now = Date.now();
            if (val === lastVal && now - lastReadAt < 2500) return;
            lastVal = val;
            lastReadAt = now;
            if (cameraTargetGate === 'Entry') setEntryQrInput(val);
            else setExitQrInput(val);
            setCameraMsg(`QR read for ${cameraTargetGate} Gate: ${val.split('|')[1] || val}`);
          },
          () => cancelled
        );
      } catch {
        if (!cancelled) {
          setCameraMsg('Camera permission denied or no camera detected. Use USB QR input or manual lookup.');
          setCameraActive(false);
        }
      }
    }

    void attachCamera();

    return () => {
      cancelled = true;
      if (stopLoop) stopLoop();
    };
  }, [cameraActive, cameraTargetGate]);

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  function startCamera(targetGate: GateDirection) {
    setCameraMsg(null);
    setScanError(null);
    setCameraTargetGate(targetGate);
    setCameraActive(true);
  }

  async function runPlateOcr(imageDataUrl: string) {
    setOcrRunning(true);
    setOcrStatus(null);
    try {
      const res = await apiRequest<{
        detected: boolean;
        plateText: string;
        confidence: string;
        notes?: string;
      }>('/api/gate-access/recognize-plate', {
        method: 'POST',
        token,
        body: { imageDataUrl },
      });
      if (res.detected && res.plateText) {
        setDetectedPlate(res.plateText);
        setPlateConfidenceNote(`Camera OCR (${res.confidence}): ${res.notes || 'Plate verified from image'}`);
        setOcrStatus(`Recognized plate: ${res.plateText} (${res.confidence} confidence)`);
      } else {
        setOcrStatus('No readable number plate detected in image. Type the plate manually or retake the photo.');
      }
    } catch (err) {
      setOcrStatus(err instanceof Error ? err.message : 'Number plate recognition failed.');
    } finally {
      setOcrRunning(false);
    }
  }

  function handleCapturePlateFromVideo() {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 360;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    runPlateOcr(canvas.toDataURL('image/jpeg', 0.85));
  }

  function handlePlateFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 3_500_000) {
      setOcrStatus('Upload a JPG, PNG, or WebP vehicle photo under 3.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        runPlateOcr(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  function enqueueOfflineScan(item: Omit<OfflineGateScanItem, 'id' | 'syncStatus'>) {
    const queued: OfflineGateScanItem = {
      ...item,
      id: `off-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      syncStatus: 'Pending Sync',
    };
    setOfflineQueue((prev) => [...prev, queued]);
    setScanResult({
      direction: item.direction,
      queuedOffline: true,
      queuedMessage: `Gate offline — scan buffered locally at ${formatDateTimeEAT(item.capturedAt)} for ${item.gateCheckpoint}. Will sync automatically when reconnected.`,
    });
    if (usbAutoGate === item.direction) {
      if (item.direction === 'Entry') {
        setEntryQrInput('');
        setTimeout(() => entryInputRef.current?.focus(), 40);
      } else {
        setExitQrInput('');
        setTimeout(() => exitInputRef.current?.focus(), 40);
      }
    }
  }

  const syncOfflineQueue = useCallback(async () => {
    const pending = offlineQueue.filter((q) => q.syncStatus !== 'Syncing');
    if (pending.length === 0 || syncingOffline || simulateOffline || !isBrowserOnline) return;
    setSyncingOffline(true);
    setOfflineSyncMsg(null);
    try {
      const res = await apiRequest<{
        syncedCount: number;
        rejectedCount: number;
        results: { id?: string; synced: boolean; error?: string }[];
      }>('/api/gate/scans/sync', {
        method: 'POST',
        token,
        body: {
          scans: pending.map((q) => ({
            id: q.id,
            idempotencyKey: q.idempotencyKey,
            qrToken: q.qrInput,
            direction: q.direction,
            gateCheckpoint: q.gateCheckpoint,
            scannerDeviceId: q.scannerDeviceId,
            expectedRouteId: q.expectedRouteId,
            detectedPlate: q.detectedPlate,
            plateConfidenceNote: q.plateConfidenceNote,
            scanMethod: q.scanMethod,
            manualVerificationReason: q.manualVerificationReason,
            capturedAt: q.capturedAt,
          })),
        },
      });
      const resultMap = new Map(res.results.map((r) => [r.id, r]));
      setOfflineQueue((prev) =>
        prev.flatMap((item) => {
          const outcome = resultMap.get(item.id);
          if (!outcome) return [item];
          if (outcome.synced) return [];
          return [{ ...item, syncStatus: 'Failed' as const, lastError: outcome.error || 'Sync rejected by server' }];
        })
      );
      setOfflineSyncMsg(
        `Offline sync complete: ${res.syncedCount} synced${res.rejectedCount ? `, ${res.rejectedCount} rejected (review below)` : ''}.`
      );
      await fetchDashboard();
      onRefresh();
    } catch (err) {
      setOfflineSyncMsg(err instanceof Error ? err.message : 'Unable to sync offline gate queue.');
    } finally {
      setSyncingOffline(false);
    }
  }, [offlineQueue, syncingOffline, simulateOffline, isBrowserOnline, token, fetchDashboard, onRefresh]);

  useEffect(() => {
    if (isBrowserOnline && !simulateOffline && offlineQueue.some((q) => q.syncStatus === 'Pending Sync')) {
      syncOfflineQueue();
    }
  }, [isBrowserOnline, simulateOffline, offlineQueue, syncOfflineQueue]);

  async function submitGateScan(direction: GateDirection, withOverride = false) {
    const qrVal = direction === 'Entry' ? entryQrInput.trim() : exitQrInput.trim();
    const checkpoint = direction === 'Entry' ? entryCheckpoint : exitCheckpoint;
    const expectedRouteId = direction === 'Entry' ? entryExpectedRouteId : exitExpectedRouteId;
    const scanMethod = direction === 'Entry' ? entryScanMethod : exitScanMethod;
    const manualReason = direction === 'Entry' ? entryManualReason.trim() : exitManualReason.trim();
    const scannerDeviceId = direction === 'Entry' ? selectedEntryDeviceId : selectedExitDeviceId;

    if (!qrVal || scanningGate) return;
    setScanningGate(direction);
    setScanError(null);
    setScanResult(null);
    if (!withOverride) {
      setMismatchInfo(null);
    }

    const idempotencyKey =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const capturedAt = new Date().toISOString();

    if (simulateOffline || !isBrowserOnline) {
      enqueueOfflineScan({
        idempotencyKey,
        qrInput: qrVal,
        direction,
        gateCheckpoint: checkpoint,
        scannerDeviceId: scannerDeviceId || undefined,
        expectedRouteId: expectedRouteId || undefined,
        detectedPlate: detectedPlate.trim() ? detectedPlate.trim().toUpperCase() : undefined,
        plateConfidenceNote: detectedPlate.trim() ? plateConfidenceNote || 'Gate camera verification' : undefined,
        scanMethod,
        manualVerificationReason: scanMethod === 'Manual Verification' ? manualReason : undefined,
        capturedAt,
      });
      setScanningGate(null);
      return;
    }

    try {
      const payload: Record<string, unknown> = {
        qrToken: qrVal,
        qrInput: qrVal,
        direction,
        gateCheckpoint: checkpoint,
        scanMethod,
        idempotencyKey,
        capturedAt,
      };
      if (scannerDeviceId) {
        payload.scannerDeviceId = scannerDeviceId;
      }
      if (expectedRouteId) {
        payload.expectedRouteId = expectedRouteId;
      }
      if (scanMethod === 'Manual Verification') {
        payload.manualVerificationReason = manualReason;
      }
      if (detectedPlate.trim()) {
        payload.detectedPlate = detectedPlate.trim().toUpperCase();
        payload.plateConfidenceNote = plateConfidenceNote || 'Gate camera verification';
      }
      if (withOverride && overrideReason.trim()) {
        payload.mismatchOverrideReason = overrideReason.trim();
      }

      const res = await fetch(apiUrl('/api/gate/scans'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 402 && data.insufficientBalance) {
          setLowBalanceInfo({
            qrInput: qrVal,
            checkpoint,
            requiredFeeEtb: Number(data.requiredFeeEtb || 0),
            feeRuleLabel: String(data.feeRuleLabel || 'Official Exit Fee'),
            balanceEtb: Number(data.balanceEtb || 0),
            shortfallEtb: Number(data.shortfallEtb || 0),
            plate: data.vehicle?.registrationNumber,
            driverName: data.driver?.fullName,
          });
        }
        if (res.status === 409 && data.mismatch) {
          setMismatchInfo({
            direction,
            qrInput: qrVal,
            expectedPlate: data.expectedPlate,
            detectedPlate: data.detectedPlate,
            driverName: data.driverName,
          });
        }
        setScanError({
          direction,
          message: data.error || `Gate scan failed (${res.status})`,
          rejectedUnregistered: Boolean(data.rejectedUnregistered),
          rejectedRevoked: Boolean(data.rejectedRevoked),
          duplicateBlocked: Boolean(data.duplicateBlocked),
          barrierStatus: data.barrierStatus,
        });
        await fetchDashboard();
        if (usbAutoGate === direction) {
          if (direction === 'Entry') {
            setEntryQrInput('');
            setTimeout(() => entryInputRef.current?.focus(), 40);
          } else {
            setExitQrInput('');
            setTimeout(() => exitInputRef.current?.focus(), 40);
          }
        }
        return;
      }

      setScanResult({
        direction,
        log: data.log,
        vehicle: data.vehicle,
        tripUpdated: data.tripUpdated,
        barrierStatus: data.barrierStatus,
        exitTicket: data.exitTicket,
        exitFeeMessage: data.exitFeeMessage,
      });
      setLowBalanceInfo(null);
      setManualPayReason('');
      setMismatchInfo(null);
      setOverrideReason('');
      if (direction === 'Entry') {
        setEntryManualReason('');
        if (usbAutoGate === 'Entry') {
          setEntryQrInput('');
          setTimeout(() => entryInputRef.current?.focus(), 40);
        }
      } else {
        setExitManualReason('');
        if (usbAutoGate === 'Exit') {
          setExitQrInput('');
          setTimeout(() => exitInputRef.current?.focus(), 40);
        }
      }
      await fetchDashboard();
      onRefresh();
    } catch {
      enqueueOfflineScan({
        idempotencyKey,
        qrInput: qrVal,
        direction,
        gateCheckpoint: checkpoint,
        scannerDeviceId: scannerDeviceId || undefined,
        expectedRouteId: expectedRouteId || undefined,
        detectedPlate: detectedPlate.trim() ? detectedPlate.trim().toUpperCase() : undefined,
        plateConfidenceNote: detectedPlate.trim() ? plateConfidenceNote || 'Gate camera verification' : undefined,
        scanMethod,
        manualVerificationReason: scanMethod === 'Manual Verification' ? manualReason : undefined,
        capturedAt,
      });
    } finally {
      setScanningGate(null);
    }
  }

  async function handleRegisterVehicle(e: React.FormEvent) {
    e.preventDefault();
    setRegisterBusy(true);
    setRegisterError(null);
    setRegisterSuccess(null);
    try {
      const selectedRoute = routes.find((r) => r.id === regForm.assignedRouteId);
      const body: Record<string, unknown> = {
        registrationNumber: regForm.registrationNumber.trim().toUpperCase(),
        vehicleType: regForm.vehicleType,
        vehicleLevel: regForm.vehicleType === 'Minibus' ? regForm.vehicleLevel : undefined,
        model: regForm.model.trim(),
        capacity: Number(regForm.capacity),
        companyId: regForm.companyId,
        startingStation: regForm.startingStation.trim() || 'Adama Main Station',
        assignedRouteId: regForm.assignedRouteId,
        destination: selectedRoute?.destination || 'Mojo',
      };
      if (regForm.driverMode === 'existing' && regForm.driverId) {
        body.driverId = regForm.driverId;
      } else if (regForm.driverMode === 'new' && regForm.driverName.trim() && regForm.driverLicenseNumber.trim()) {
        body.driverName = regForm.driverName.trim();
        body.driverPhone = regForm.driverPhone.trim();
        body.driverLicenseNumber = regForm.driverLicenseNumber.trim().toUpperCase();
      }

      const res = await apiRequest<{ vehicle: Vehicle; driver?: Driver }>('/api/admin/vehicles', {
        method: 'POST',
        token,
        body,
      });

      setRegisterSuccess(
        `Registered ${res.vehicle.registrationNumber} (${res.vehicle.vehicleCode}) on ${res.vehicle.assignedRouteName}. Permanent cryptographic QR pass generated.`
      );
      setRegForm((prev) => ({
        ...prev,
        registrationNumber: '',
        driverId: '',
        driverName: '',
        driverLicenseNumber: '',
      }));
      await fetchDashboard();
      onRefresh();

      // Open generated permanent QR ID Card right away
      const cmp = companies.find((c) => c.id === res.vehicle.companyId);
      setRevokeFeedback(null);
      setRevokeReason('');
      setQrModalVehicle({
        ...res.vehicle,
        companyName: cmp?.name || 'Registered Operator',
        companyCode: cmp?.code || 'ADM',
        driverId: res.driver?.id,
        driverName: res.driver?.fullName,
        driverPhone: res.driver?.phone,
        driverLicense: res.driver?.licenseNumber,
        driverBadgeCode: res.driver?.badgeCode,
      });
    } catch (err) {
      setRegisterError(err instanceof Error ? err.message : 'Vehicle registration failed.');
    } finally {
      setRegisterBusy(false);
    }
  }

  async function handleRevokeAndReplaceQr() {
    if (!qrModalVehicle || revokingQr) return;
    setRevokingQr(true);
    setRevokeFeedback(null);
    const previousToken = qrModalVehicle.qrToken || qrModalVehicle.qrPayload || null;
    try {
      const res = await apiRequest<{
        vehicle: Vehicle;
        revokedVersion: number;
        newQrVersion: number;
      }>(`/api/admin/vehicles/${qrModalVehicle.id}/revoke-qr`, {
        method: 'POST',
        token,
        body: {
          reason: revokeReason.trim() || 'Lost or compromised QR card replaced by station administrator',
        },
      });
      if (previousToken) {
        setLastRevokedTokenForTest(previousToken);
      }
      setQrModalVehicle((prev) => (prev ? { ...prev, ...res.vehicle } : null));
      setRevokeReason('');
      setRevokeFeedback(
        `QR v${res.revokedVersion} permanently revoked. Issued new QR v${res.newQrVersion}. Any scan of the old card will be blocked.`
      );
      await fetchDashboard();
      onRefresh();
    } catch (err) {
      setRevokeFeedback(err instanceof Error ? err.message : 'Failed to revoke QR token.');
    } finally {
      setRevokingQr(false);
    }
  }

  async function handleCreateScannerDevice(e: React.FormEvent) {
    e.preventDefault();
    if (!newScannerForm.name.trim()) return;
    setCreatingScanner(true);
    setScannerMgmtError(null);
    try {
      const res = await apiRequest<{ scanner: ScannerDevice; rawApiKey: string }>('/api/admin/scanners', {
        method: 'POST',
        token,
        body: {
          name: newScannerForm.name.trim(),
          deviceCode: newScannerForm.deviceCode.trim() || undefined,
          scannerType: newScannerForm.scannerType,
          direction: newScannerForm.direction,
          gateCheckpoint: newScannerForm.gateCheckpoint.trim(),
          assignedRouteId: newScannerForm.assignedRouteId || undefined,
          barrierEnabled: newScannerForm.barrierEnabled,
          barrierControllerUrl: newScannerForm.barrierControllerUrl.trim() || undefined,
        },
      });
      setRevealedApiKeyInfo({
        deviceCode: res.scanner.deviceCode,
        name: res.scanner.name,
        rawApiKey: res.rawApiKey,
      });
      setCopiedScannerKey(false);
      setNewScannerForm((prev) => ({ ...prev, name: '', deviceCode: '', barrierControllerUrl: '' }));
      await fetchDashboard();
    } catch (err) {
      setScannerMgmtError(err instanceof Error ? err.message : 'Failed to register scanner device.');
    } finally {
      setCreatingScanner(false);
    }
  }

  async function handleToggleScannerStatus(device: ScannerDevice) {
    try {
      await apiRequest(`/api/admin/scanners/${device.id}`, {
        method: 'PATCH',
        token,
        body: { status: device.status === 'Active' ? 'Disabled' : 'Active' },
      });
      await fetchDashboard();
    } catch {
      // ignore
    }
  }

  async function handleToggleScannerBarrier(device: ScannerDevice) {
    try {
      await apiRequest(`/api/admin/scanners/${device.id}`, {
        method: 'PATCH',
        token,
        body: { barrierEnabled: !device.barrierEnabled },
      });
      await fetchDashboard();
    } catch {
      // ignore
    }
  }

  async function handleRotateScannerKey(device: ScannerDevice) {
    try {
      const res = await apiRequest<{ scanner: ScannerDevice; rawApiKey: string }>(
        `/api/admin/scanners/${device.id}/rotate-key`,
        {
          method: 'POST',
          token,
        }
      );
      setRevealedApiKeyInfo({
        deviceCode: res.scanner.deviceCode,
        name: res.scanner.name,
        rawApiKey: res.rawApiKey,
      });
      setCopiedScannerKey(false);
      await fetchDashboard();
    } catch (err) {
      setScannerMgmtError(err instanceof Error ? err.message : 'Failed to rotate scanner key.');
    }
  }

  async function handleManualBarrierOverride(
    device: ScannerDevice,
    command: 'OPEN_GATE' | 'KEEP_CLOSED',
    reasonText: string
  ) {
    setBarrierError(null);
    setBarrierNotice(null);
    setBarrierBusyId(device.id);
    try {
      const res = await apiRequest<{ scanner: ScannerDevice; barrierStatus: string }>(
        `/api/gate/barriers/${device.id}/manual-override`,
        {
          method: 'POST',
          token,
          body: { command, reason: reasonText },
        }
      );
      setBarrierNotice(
        `Authorized manual ${command === 'OPEN_GATE' ? 'OPEN' : 'LOCK CLOSED'} executed for ${res.scanner.gateCheckpoint} (${res.scanner.deviceCode}).`
      );
      setOverrideTargetDevice(null);
      setBarrierOverrideReason('');
      await fetchDashboard();
    } catch (err) {
      setBarrierError(err instanceof Error ? err.message : 'Manual barrier operation blocked.');
    } finally {
      setBarrierBusyId(null);
    }
  }

  async function handleAckBarrierFault(device: ScannerDevice) {
    setBarrierError(null);
    setBarrierNotice(null);
    setBarrierBusyId(device.id);
    try {
      await apiRequest(`/api/gate/barriers/${device.id}/ack-fault`, { method: 'POST', token });
      setBarrierNotice(`Cleared fault and restored ${device.gateCheckpoint} (${device.deviceCode}) to CLOSED.`);
      await fetchDashboard();
    } catch (err) {
      setBarrierError(err instanceof Error ? err.message : 'Failed to acknowledge fault.');
    } finally {
      setBarrierBusyId(null);
    }
  }

  async function handleSimulateBarrierFault(device: ScannerDevice, faultType: 'E_STOP' | 'PHOTOCELL_OBSTRUCTION') {
    setBarrierError(null);
    setBarrierNotice(null);
    setBarrierBusyId(device.id);
    try {
      await apiRequest(`/api/gate/barriers/${device.id}/report-fault`, {
        method: 'POST',
        token,
        body: { faultType },
      });
      setBarrierError(`Safety fault triggered on ${device.gateCheckpoint} (${device.deviceCode}): ${faultType}. Barrier locked closed.`);
      await fetchDashboard();
    } catch (err) {
      setBarrierError(err instanceof Error ? err.message : 'Failed to report fault.');
    } finally {
      setBarrierBusyId(null);
    }
  }

  async function handleSendHeartbeat(device: ScannerDevice) {
    setBarrierError(null);
    setBarrierNotice(null);
    setBarrierBusyId(device.id);
    try {
      await apiRequest('/api/gate/devices/heartbeat', {
        method: 'POST',
        token,
        body: {
          deviceId: device.id,
          barrierState: device.barrierState || 'CLOSED',
          safetySensors: device.safetySensors || {
            vehicleLoopOccupied: false,
            photocellClear: true,
            emergencyStopPressed: false,
            manualReleaseEngaged: false,
          },
        },
      });
      setBarrierNotice(`Heartbeat verified for ${device.deviceCode} (${device.gateCheckpoint}).`);
      await fetchDashboard();
    } catch (err) {
      setBarrierError(err instanceof Error ? err.message : 'Heartbeat failed.');
    } finally {
      setBarrierBusyId(null);
    }
  }

  function exportReportCsv() {
    if (!dashboard) return;
    const report = dashboard.reports[reportPeriod];
    const rows = [
      ['Adama Smart Station - Vehicle Gate Report', report.label],
      ['Generated At', new Date().toISOString()],
      ['Total Entries', String(report.entriesCount)],
      ['Total Exits', String(report.exitsCount)],
      ['Total Scans', String(report.totalScans)],
      ['Unique Vehicles', String(report.uniqueVehicles)],
      ['Average Dwell (min)', report.avgDwellMinutes !== null ? String(report.avgDwellMinutes) : 'N/A'],
      ['Manual Verifications', String(report.manualVerificationsCount)],
      ['Rejected / Blocked Attempts', String(report.rejectedCount)],
      [],
      ['Destination', 'Entries', 'Exits', 'Total Movements', 'Avg Dwell (min)'],
      ...report.byDestination.map((r) => [
        r.destination,
        String(r.entries),
        String(r.exits),
        String(r.entries + r.exits),
        r.avgDwellMinutes !== null ? String(r.avgDwellMinutes) : '',
      ]),
    ];
    const csv = rows.map((line) => line.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `adama-gate-${reportPeriod}-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleDownloadCardPng() {
    if (!qrModalVehicle || exportingCard) return;
    setExportingCard('png');
    try {
      await downloadVehicleQrCardPng(qrModalVehicle, agencyName);
    } finally {
      setExportingCard(null);
    }
  }

  async function handleDownloadCardPdf() {
    if (!qrModalVehicle || exportingCard) return;
    setExportingCard('pdf');
    try {
      await downloadVehicleQrCardPdf(qrModalVehicle, agencyName);
    } finally {
      setExportingCard(null);
    }
  }

  // Fallback derived lists while dashboard loads
  const routes = dashboard?.routes || [];
  const companies = dashboard?.companies || propCompanies;
  const drivers = dashboard?.drivers || propDrivers;
  const logs = dashboard?.logs || initialLogs;
  const securityAttempts = dashboard?.securityAttempts || [];
  const scannerDevices = dashboard?.scannerDevices || [];
  const vehicleVisits = dashboard?.vehicleVisits || [];
  const barrierCommands = dashboard?.barrierCommands || [];
  const deviceErrorLogs = dashboard?.deviceErrorLogs || [];
  const openVisits = useMemo(() => vehicleVisits.filter((v) => v.status === 'OPEN'), [vehicleVisits]);

  const vehicles: GateVehicleSummary[] = useMemo(() => {
    if (dashboard?.vehicles) return dashboard.vehicles;
    return propVehicles.map((v) => {
      const cmp = propCompanies.find((c) => c.id === v.companyId);
      const drv = propDrivers.find((d) => d.assignedVehicleId === v.id);
      return {
        ...v,
        companyName: cmp?.name || 'Unassigned',
        companyCode: cmp?.code || '—',
        driverId: drv?.id,
        driverName: drv?.fullName,
        driverPhone: drv?.phone,
        driverLicense: drv?.licenseNumber,
        driverBadgeCode: drv?.badgeCode,
      };
    });
  }, [dashboard, propVehicles, propCompanies, propDrivers]);

  const stats = useMemo(() => {
    if (dashboard?.stats) return dashboard.stats;
    const minibuses = vehicles.filter((v) => v.vehicleType === 'Minibus');
    return {
      totalRegisteredMinibuses: minibuses.length,
      totalRegisteredVehicles: vehicles.length,
      verifiedMinibuses: minibuses.filter((v) => v.verificationStatus === 'Verified').length,
      insideStationCount: vehicles.filter((v) => v.stationPresenceStatus === 'Inside Station').length,
      exitedCount: vehicles.filter(
        (v) =>
          v.stationPresenceStatus === 'Departed' ||
          v.stationPresenceStatus === 'Exited' ||
          v.stationPresenceStatus === 'Outside Station' ||
          v.stationPresenceStatus === 'In Service'
      ).length,
      waitingToEnterCount: vehicles.filter(
        (v) => !v.stationPresenceStatus || v.stationPresenceStatus === 'Waiting to Enter'
      ).length,
      inServiceCount: vehicles.filter((v) => v.stationPresenceStatus === 'In Service').length,
      totalScans: logs.length,
      todayEntriesCount: logs.filter((l) => l.direction === 'Entry').length,
      todayExitsCount: logs.filter((l) => l.direction === 'Exit').length,
      rejectedAttemptsCount: securityAttempts.length,
      openVisitsCount: openVisits.length,
      barrierFaultsCount: scannerDevices.filter((s) => s.barrierState === 'FAULT').length,
      onlineControllersCount: scannerDevices.filter((s) => s.status === 'Active').length,
    };
  }, [dashboard, vehicles, logs, securityAttempts, openVisits.length, scannerDevices]);

  const filteredVehicles = useMemo(() => {
    const q = vehicleSearch.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (vehicleStatusFilter === 'Inside Station' && v.stationPresenceStatus !== 'Inside Station') return false;
      if (
        vehicleStatusFilter === 'Exited' &&
        v.stationPresenceStatus !== 'Departed' &&
        v.stationPresenceStatus !== 'Exited' &&
        v.stationPresenceStatus !== 'Outside Station' &&
        v.stationPresenceStatus !== 'In Service'
      ) {
        return false;
      }
      if (
        vehicleStatusFilter === 'Waiting to Enter' &&
        v.stationPresenceStatus &&
        v.stationPresenceStatus !== 'Waiting to Enter'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        v.registrationNumber.toLowerCase().includes(q) ||
        (v.vehicleCode || '').toLowerCase().includes(q) ||
        (v.driverName || '').toLowerCase().includes(q) ||
        (v.destination || '').toLowerCase().includes(q) ||
        (v.assignedRouteName || '').toLowerCase().includes(q) ||
        v.companyName.toLowerCase().includes(q)
      );
    });
  }, [vehicles, vehicleSearch, vehicleStatusFilter]);

  const filteredLogs = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return logs.filter((l) => {
      if (historyDirFilter !== 'all' && l.direction !== historyDirFilter) return false;
      if (historyMethodFilter !== 'all' && (l.scanMethod || 'Automatic QR') !== historyMethodFilter) return false;
      if (!q) return true;
      return (
        l.expectedPlate.toLowerCase().includes(q) ||
        (l.vehicleCode || '').toLowerCase().includes(q) ||
        l.driverName.toLowerCase().includes(q) ||
        (l.destination || '').toLowerCase().includes(q) ||
        (l.assignedRouteName || '').toLowerCase().includes(q) ||
        l.companyName.toLowerCase().includes(q) ||
        l.logCode.toLowerCase().includes(q)
      );
    });
  }, [logs, historyDirFilter, historyMethodFilter, historySearch]);

  const vehicleSpecificLogs = useMemo(() => {
    if (!historyModalVehicle) return [];
    return logs.filter((l) => l.vehicleId === historyModalVehicle.id);
  }, [logs, historyModalVehicle]);

  const activeReport = dashboard?.reports[reportPeriod];

  return (
    <div className="space-y-5">
      {/* Real-Time Fleet & Gate Summary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 tabular-nums">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500 block">Registered Minibuses</span>
          <span className="text-2xl font-bold font-mono text-slate-900 mt-1 block">
            {stats.totalRegisteredMinibuses}
          </span>
          <span className="text-[11px] text-slate-500">
            {stats.totalRegisteredVehicles} total fleet · {stats.verifiedMinibuses} verified
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500 block">Inside Station</span>
          <span className="text-2xl font-bold font-mono text-[#065F46] mt-1 block">
            {stats.insideStationCount}
          </span>
          <span className="text-[11px] text-slate-500">Entry gate scanned &amp; active</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500 block">Exited</span>
          <span className="text-2xl font-bold font-mono text-sky-700 mt-1 block">
            {stats.exitedCount}
          </span>
          <span className="text-[11px] text-slate-500">Departed via exit gate</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500 block">Waiting to Enter</span>
          <span className="text-2xl font-bold font-mono text-[#B45309] mt-1 block">
            {stats.waitingToEnterCount}
          </span>
          <span className="text-[11px] text-slate-500">Awaiting entry gate scan</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500 block">Gate Audit &amp; Alerts</span>
          <span className="text-2xl font-bold font-mono text-slate-900 mt-1 block">
            {stats.totalScans}
          </span>
          <span className="text-[11px] text-red-700 font-medium">
            {stats.rejectedAttemptsCount} rejected / blocked
          </span>
        </div>
      </div>

      {/* Vehicle Entry & Exit — 4-Step Quick Test Strip */}
      <div className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-start sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-white">
              Vehicle Entry and Exit
            </h2>
            <p className="text-xs text-slate-300">
              Test vehicle registration, QR scanning, security checks and gate status — every action updates passenger Home counts live.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-[11px] font-semibold text-emerald-200 whitespace-nowrap">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />
            <span>Live Sync Active</span>
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-left tabular-nums">
          <button
            type="button"
            onClick={() => {
              setActiveTab('vehicles');
              if (canScan) setShowRegisterForm(true);
            }}
            className="rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 p-3 transition-colors cursor-pointer text-left space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-emerald-300">
                1. Registration
              </span>
              <Bus className="w-4 h-4 text-emerald-300 shrink-0" />
            </div>
            <p className="text-sm font-bold text-white">
              {stats.totalRegisteredVehicles} Registered
            </p>
            <p className="text-[11px] text-slate-300 leading-snug">
              Register vehicle &amp; generate QR pass →
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('scanners');
              const candidateEntry = vehicles.find(
                (v) => v.verificationStatus === 'Verified' && v.stationPresenceStatus !== 'Inside Station'
              );
              const candidateExit = vehicles.find(
                (v) => v.verificationStatus === 'Verified' && v.stationPresenceStatus === 'Inside Station'
              );
              if (candidateEntry?.qrToken || candidateEntry?.qrPayload) {
                setEntryQrInput(candidateEntry.qrToken || candidateEntry.qrPayload || '');
              }
              if (candidateExit?.qrToken || candidateExit?.qrPayload) {
                setExitQrInput(candidateExit.qrToken || candidateExit.qrPayload || '');
              }
            }}
            className="rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 p-3 transition-colors cursor-pointer text-left space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-sky-300">
                2. QR Scanning
              </span>
              <QrCode className="w-4 h-4 text-sky-300 shrink-0" />
            </div>
            <p className="text-sm font-bold text-white">
              {stats.todayEntriesCount} In · {stats.todayExitsCount} Out
            </p>
            <p className="text-[11px] text-slate-300 leading-snug">
              Load valid QR token for Entry / Exit →
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('scanners');
              setEntryQrInput(lastRevokedTokenForTest || 'VQR-UNREGISTERED-FAKE-9999');
            }}
            className="rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 p-3 transition-colors cursor-pointer text-left space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-amber-300">
                3. Security Checks
              </span>
              <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />
            </div>
            <p className="text-sm font-bold text-white">
              {stats.rejectedAttemptsCount} Blocked
            </p>
            <p className="text-[11px] text-slate-300 leading-snug">
              Load invalid/revoked QR test →
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('barriers')}
            className="rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 p-3 transition-colors cursor-pointer text-left space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-emerald-300">
                4. Gate Status
              </span>
              <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
            </div>
            <p className="text-sm font-bold text-white">
              {stats.onlineControllersCount} Online · {stats.barrierFaultsCount} Faults
            </p>
            <p className="text-[11px] text-slate-300 leading-snug">
              Inspect barriers &amp; safety locks →
            </p>
          </button>
        </div>
      </div>

      {/* Sub-Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-2">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ['scanners', 'Entry & Exit Gates', QrCode],
              ['barriers', 'Barriers & Safety', ShieldCheck],
              ['vehicles', 'Vehicles & QR Passes', Bus],
              ['destinations', 'By Destination', MapPin],
              ['history', 'Movements & Rejects', History],
              ['reports', 'Daily / Weekly / Monthly', CalendarRange],
              ['hardware', 'Scanners & Edge API', Cpu],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                activeTab === id ? 'bg-[#4FB3DA] text-[#0F2342]' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
              {id === 'barriers' && stats.barrierFaultsCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded bg-red-600 text-white text-[10px] font-mono">
                  {stats.barrierFaultsCount}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {canScan && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('vehicles');
                setShowRegisterForm(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Register Minibus</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              fetchDashboard();
              onRefresh();
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* TAB 1: DEDICATED ENTRY & EXIT QR SCANNERS */}
      {activeTab === 'scanners' && (
        <div className="space-y-5">
          {!canScan ? (
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-950 flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#B45309] shrink-0" />
              <span>
                Read-Only Gate Monitor — Automatic QR scanning and manual verification overrides are restricted to authorized Station Administrators.
              </span>
            </div>
          ) : (
            <>
              {/* Connectivity & Offline Scan Buffer Control Bar */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className={`inline-flex items-center gap-1.5 font-semibold ${
                      isBrowserOnline && !simulateOffline ? 'text-[#065F46]' : 'text-[#B45309]'
                    }`}
                  >
                    {isBrowserOnline && !simulateOffline ? (
                      <Wifi className="w-4 h-4" />
                    ) : (
                      <WifiOff className="w-4 h-4" />
                    )}
                    <span>
                      {isBrowserOnline && !simulateOffline
                        ? 'Gate Backend Online · Real-Time Barrier & SSE Sync Active'
                        : 'Offline Gate Buffer Active — Scans Stored Locally Until Reconnected'}
                    </span>
                  </span>
                  {offlineQueue.length > 0 && (
                    <span className="font-mono font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                      {offlineQueue.length} Queued Scan{offlineQueue.length === 1 ? '' : 's'}
                    </span>
                  )}
                  {offlineSyncMsg && <span className="text-slate-700 font-medium">{offlineSyncMsg}</span>}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSimulateOffline((p) => !p)}
                    className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                      simulateOffline
                        ? 'bg-amber-50 border-amber-400 text-amber-900'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {simulateOffline ? 'Exit Offline Test Mode' : 'Simulate Offline Mode'}
                  </button>
                  {offlineQueue.length > 0 && (
                    <>
                      <button
                        type="button"
                        disabled={syncingOffline || simulateOffline || !isBrowserOnline}
                        onClick={syncOfflineQueue}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${syncingOffline ? 'animate-spin' : ''}`} />
                        <span>{syncingOffline ? 'Syncing...' : 'Sync Queued Scans'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setOfflineQueue([])}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-slate-300 text-slate-600 hover:bg-slate-50 rounded-lg cursor-pointer"
                        title="Clear queued offline items"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Clear Queue</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {offlineQueue.length > 0 && (
                <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 space-y-2 text-xs">
                  <div className="font-bold text-amber-950 flex items-center justify-between">
                    <span>Buffered Offline Gate Scans ({offlineQueue.length})</span>
                    <span className="text-[11px] font-normal text-amber-800">
                      Preserves original capture timestamps &amp; idempotency keys on sync
                    </span>
                  </div>
                  <div className="divide-y divide-amber-200/80 max-h-40 overflow-y-auto tabular-nums">
                    {offlineQueue.map((q) => (
                      <div key={q.id} className="py-1.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <StatusText status={q.direction} />
                          <span className="font-mono font-semibold text-slate-900">{q.qrInput.slice(0, 26)}</span>
                          <span className="text-slate-600">· {q.gateCheckpoint}</span>
                          <span className="text-slate-500">· Captured {formatDateTimeEAT(q.capturedAt)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-semibold ${
                              q.syncStatus === 'Failed' ? 'text-red-700' : 'text-amber-900'
                            }`}
                          >
                            {q.syncStatus}
                            {q.lastError ? `: ${q.lastError}` : ''}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Live Webcam Feed Banner (shared across Entry / Exit camera triggers) */}
              {cameraActive && (
                <div className="grid sm:grid-cols-12 gap-4 items-center bg-slate-950 rounded-xl p-4 text-white">
                  <div className="sm:col-span-7 aspect-video rounded-lg overflow-hidden bg-black">
                    <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
                  </div>
                  <div className="sm:col-span-5 space-y-2.5 text-xs">
                    <p className="font-semibold text-emerald-300">
                      Live {cameraTargetGate} Gate Camera Feed
                    </p>
                    <p className="text-slate-300">
                      Present the minibus QR sticker or capture a frame to verify the physical number plate.
                    </p>
                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        disabled={ocrRunning}
                        onClick={handleCapturePlateFromVideo}
                        className="w-full py-2 px-3 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                      >
                        {ocrRunning ? 'Reading Plate...' : 'Capture Frame & Read Plate'}
                      </button>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="w-full py-2 px-3 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-lg cursor-pointer"
                      >
                        Close Gate Camera
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {cameraMsg && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2 text-xs text-slate-700">
                  {cameraMsg}
                </div>
              )}

              {/* Scan Rejection Alert or Verified Result */}
              {scanError && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-300 space-y-2.5 text-xs text-red-950">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5">
                      <ShieldAlert className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="font-bold text-sm text-red-900">
                          {scanError.rejectedRevoked
                            ? `${scanError.direction} Gate Security Block — Revoked QR Token`
                            : scanError.rejectedUnregistered
                            ? `${scanError.direction} Gate Rejection — Unregistered Vehicle`
                            : scanError.duplicateBlocked
                            ? `${scanError.direction} Gate Blocked — Duplicate / Sequence Violation`
                            : `${scanError.direction} Gate Verification Failed`}
                        </p>
                        <p className="text-red-900">{scanError.message}</p>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-red-100 border border-red-300 font-mono text-[11px] font-bold text-red-900 shrink-0">
                      BARRIER: {scanError.barrierStatus || 'KEEP_CLOSED'}
                    </span>
                  </div>
                  {mismatchInfo && (
                    <div className="pt-2.5 border-t border-red-200 space-y-2">
                      <p className="text-[11px] text-red-800">
                        Expected Plate: <span className="font-mono font-bold">{mismatchInfo.expectedPlate}</span> · Camera Detected:{' '}
                        <span className="font-mono font-bold">{mismatchInfo.detectedPlate}</span> · Security alert sent to City Police.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={overrideReason}
                          onChange={(e) => setOverrideReason(e.target.value)}
                          placeholder="Station Admin override reason (min 5 chars)..."
                          className="flex-1 min-w-[220px] px-3 py-1.5 text-xs border border-red-300 rounded-lg bg-white text-slate-900"
                        />
                        <button
                          type="button"
                          disabled={scanningGate !== null || overrideReason.trim().length < 5}
                          onClick={() => submitGateScan(mismatchInfo.direction, true)}
                          className="px-3.5 py-1.5 bg-red-700 hover:bg-red-800 text-white font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                        >
                          Admin Override &amp; Log
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {scanResult && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-xs text-[#065F46] space-y-1.5">
                  {scanResult.queuedOffline ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-amber-900 flex items-center gap-2">
                        <WifiOff className="w-4 h-4 shrink-0" />
                        <span>{scanResult.queuedMessage}</span>
                      </span>
                    </div>
                  ) : (
                    scanResult.log && (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-sm flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>
                              {scanResult.log.logCode} · {scanResult.log.direction} Gate Cleared ({scanResult.log.gateCheckpoint})
                            </span>
                          </span>
                          <div className="flex items-center gap-2">
                            {scanResult.barrierStatus && (
                              <span className="px-2 py-0.5 rounded bg-emerald-100 border border-emerald-300 font-mono text-[11px] font-bold text-[#065F46]">
                                BARRIER: {scanResult.barrierStatus}
                              </span>
                            )}
                            <StatusText status={scanResult.log.newVehicleStatus} />
                          </div>
                        </div>
                        <div className="text-slate-800 tabular-nums flex flex-wrap gap-x-3 gap-y-1">
                          <span>
                            Vehicle: <strong className="font-mono">{scanResult.log.expectedPlate}</strong> ({scanResult.log.vehicleCode || '—'})
                          </span>
                          <span>·</span>
                          <span>
                            Route: <strong>{scanResult.log.assignedRouteName || scanResult.log.destination}</strong>
                          </span>
                          <span>·</span>
                          <span>
                            Driver: <strong>{scanResult.log.driverName}</strong>
                          </span>
                          <span>·</span>
                          <span>
                            Method: <strong>{scanResult.log.scanMethod || 'Automatic QR'}</strong>
                            {scanResult.log.scannerDeviceCode ? ` (${scanResult.log.scannerDeviceCode})` : ''}
                          </span>
                          {typeof scanResult.log.dwellMinutes === 'number' && (
                            <>
                              <span>·</span>
                              <span>
                                Dwell Time: <strong className="font-mono">{scanResult.log.dwellMinutes} min</strong>
                              </span>
                            </>
                          )}
                          <span>·</span>
                          <span>Recorded: {formatDateTimeEAT(scanResult.log.timestamp)}</span>
                        </div>
                        {scanResult.exitFeeMessage && (
                          <p className="font-bold text-emerald-900 pt-1">
                            {scanResult.exitFeeMessage}
                          </p>
                        )}
                        {scanResult.exitTicket && (
                          <div className="pt-2">
                            <ExitTicketCard ticket={scanResult.exitTicket} compact />
                          </div>
                        )}
                      </>
                    )
                  )}
                </div>
              )}

              {lowBalanceInfo && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-red-800">Insufficient balance</h4>
                      <p className="text-xs text-amber-900">
                        Barrier stays CLOSED until the exit fee is paid.{' '}
                        {lowBalanceInfo.plate ? `Vehicle ${lowBalanceInfo.plate}` : ''}{' '}
                        {lowBalanceInfo.driverName ? `(${lowBalanceInfo.driverName})` : ''}
                      </p>
                    </div>
                    <div className="font-mono text-right tabular-nums">
                      <span className="block">Fee: <strong>{lowBalanceInfo.requiredFeeEtb.toFixed(2)} ETB</strong></span>
                      <span className="block">Balance: <strong>{lowBalanceInfo.balanceEtb.toFixed(2)} ETB</strong></span>
                      <span className="block text-red-700 font-bold">Shortfall: {lowBalanceInfo.shortfallEtb.toFixed(2)} ETB</span>
                    </div>
                  </div>
                  <div className="grid sm:grid-cols-[180px_1fr_auto] gap-2">
                    <select
                      value={manualPayMethod}
                      onChange={(e) => setManualPayMethod(e.target.value as ExitTicketPaymentMethod)}
                      className="px-3 py-2 border border-amber-300 rounded-lg bg-white text-xs"
                    >
                      <option value="manual_cash">Manual Cash</option>
                      <option value="manual_telebirr">Manual Telebirr</option>
                      <option value="manual_cbe_birr">Manual CBE Birr</option>
                      <option value="manual_chapa">Manual Chapa</option>
                    </select>
                    <input
                      type="text"
                      value={manualPayReason}
                      onChange={(e) => setManualPayReason(e.target.value)}
                      placeholder="Required reason (e.g. Paid cash at exit booth #2)"
                      className="px-3 py-2 border border-amber-300 rounded-lg bg-white text-xs"
                    />
                    <button
                      type="button"
                      disabled={manualPayBusy || !manualPayReason.trim()}
                      onClick={async () => {
                        setManualPayBusy(true);
                        try {
                          const res = await fetch(apiUrl('/api/gate/scans'), {
                            method: 'POST',
                            headers: {
                              'Content-Type': 'application/json',
                              Authorization: `Bearer ${token}`,
                            },
                            body: JSON.stringify({
                              qrToken: lowBalanceInfo.qrInput,
                              qrInput: lowBalanceInfo.qrInput,
                              direction: 'Exit',
                              gateCheckpoint: lowBalanceInfo.checkpoint,
                              scanMethod: 'Automatic QR',
                              idempotencyKey: `manual-exit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                              manualPaymentMethod: manualPayMethod,
                              exitFeeOverrideReason: manualPayReason.trim(),
                            }),
                          });
                          const d = await res.json().catch(() => ({}));
                          if (!res.ok) {
                            setScanError({ direction: 'Exit', message: d.error || 'Manual override failed.' });
                            return;
                          }
                          setScanResult({
                            direction: 'Exit',
                            log: d.log,
                            vehicle: d.vehicle,
                            tripUpdated: d.tripUpdated,
                            barrierStatus: d.barrierStatus,
                            exitTicket: d.exitTicket,
                            exitFeeMessage: d.exitFeeMessage,
                          });
                          setScanError(null);
                          setLowBalanceInfo(null);
                          setManualPayReason('');
                          await fetchDashboard();
                          onRefresh();
                        } finally {
                          setManualPayBusy(false);
                        }
                      }}
                      className="px-4 py-2 rounded-lg bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] font-semibold whitespace-nowrap cursor-pointer disabled:opacity-60"
                    >
                      {manualPayBusy ? 'Scanning...' : 'Record Payment & Open Barrier'}
                    </button>
                  </div>
                </div>
              )}

              {/* Dual Dedicated Entry Gate Scanner & Exit Gate Scanner */}
              <div className="grid lg:grid-cols-2 gap-5">
                {/* ENTRY GATE QR SCANNER */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <LogIn className="w-4 h-4 text-[#065F46]" />
                        <span>Entry Gate QR Scanner</span>
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Verifies cryptographic QR token &amp; route, opens barrier relay, and sets status to Inside Station.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setUsbAutoGate((cur) => (cur === 'Entry' ? null : 'Entry'))}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                          usbAutoGate === 'Entry'
                            ? 'bg-[#4FB3DA] border-[#4FB3DA] text-[#0F2342]'
                            : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                        }`}
                        title="Keep Entry input focused & auto-clear after each USB scanner read"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>{usbAutoGate === 'Entry' ? 'USB Armed' : 'USB Mode'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startCamera('Entry')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-[#065F46] text-[#065F46] hover:bg-emerald-50 rounded-lg cursor-pointer shrink-0"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Camera</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Registered Entry Scanner Device
                      </label>
                      <select
                        value={selectedEntryDeviceId}
                        onChange={(e) => {
                          setSelectedEntryDeviceId(e.target.value);
                          const dev = scannerDevices.find((d) => d.id === e.target.value);
                          if (dev) setEntryCheckpoint(dev.gateCheckpoint);
                        }}
                        className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">Gate Desk Browser Session</option>
                        {scannerDevices
                          .filter((d) => d.direction === 'Entry')
                          .map((d) => (
                            <option key={d.id} value={d.id} disabled={d.status !== 'Active'}>
                              {d.deviceCode} · {d.scannerType} ({d.status})
                            </option>
                          ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Select Registered Vehicle (Quick Token)
                      </label>
                      <select
                        value=""
                        onChange={(e) => {
                          if (e.target.value) setEntryQrInput(e.target.value);
                        }}
                        className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">Choose vehicle QR token...</option>
                        {vehicles
                          .filter((v) => v.verificationStatus === 'Verified')
                          .map((v) => (
                            <option key={v.id} value={v.qrToken || v.qrPayload || ''}>
                              {v.vehicleCode} · {v.registrationNumber} → {v.destination} ({v.stationPresenceStatus || 'Waiting'})
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Entry Gate Lane</label>
                      <select
                        value={entryCheckpoint}
                        onChange={(e) => setEntryCheckpoint(e.target.value)}
                        className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option>Entry Gate A</option>
                        <option>Minibus Entry Gate B</option>
                        <option>North Corridor Entry Gate</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Route Lane Check
                      </label>
                      <select
                        value={entryExpectedRouteId}
                        onChange={(e) => setEntryExpectedRouteId(e.target.value)}
                        className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">All Station Routes</option>
                        {routes.map((r) => (
                          <option key={r.id} value={r.id}>
                            Only {r.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Verification Mode
                      </label>
                      <select
                        value={entryScanMethod}
                        onChange={(e) => setEntryScanMethod(e.target.value as GateScanMethod)}
                        className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="Automatic QR">Automatic QR Token</option>
                        <option value="Manual Verification">Manual Fallback</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <label className="block text-[11px] font-semibold text-slate-700">
                        {entryScanMethod === 'Automatic QR'
                          ? 'Cryptographic Vehicle QR Token (USB HID / Camera)'
                          : 'Manual Lookup: Plate Number / Vehicle ID / QR Token'}
                      </label>
                      <div className="flex items-center gap-2.5">
                        {lastRevokedTokenForTest && (
                          <button
                            type="button"
                            onClick={() => setEntryQrInput(lastRevokedTokenForTest)}
                            className="text-[11px] font-medium text-amber-800 hover:underline cursor-pointer"
                          >
                            Test Revoked QR
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setEntryQrInput('VQR-UNREGISTERED-FAKE-9999')}
                          className="text-[11px] font-medium text-red-700 hover:underline cursor-pointer"
                        >
                          Test Unregistered
                        </button>
                      </div>
                    </div>
                    <input
                      ref={entryInputRef}
                      type="text"
                      value={entryQrInput}
                      onChange={(e) => setEntryQrInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && entryQrInput.trim()) {
                          e.preventDefault();
                          submitGateScan('Entry', false);
                        }
                      }}
                      placeholder={
                        entryScanMethod === 'Automatic QR'
                          ? 'Scan vehicle QR card (VQR-...) — USB scanner auto-submits on Enter'
                          : 'Enter Plate (OR-3-M20418) or Vehicle ID (ADM-MIN-0418)'
                      }
                      className={`w-full px-3 py-2 text-xs font-mono border rounded-lg ${
                        usbAutoGate === 'Entry'
                          ? 'border-[#065F46] ring-2 ring-emerald-200 bg-emerald-50/30'
                          : 'border-slate-300'
                      }`}
                    />
                  </div>

                  {entryScanMethod === 'Manual Verification' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-amber-900 mb-1">
                        Manual Entry Verification Reason (Required)
                      </label>
                      <input
                        type="text"
                        value={entryManualReason}
                        onChange={(e) => setEntryManualReason(e.target.value)}
                        placeholder="e.g. Gate A optical scanner offline — verified vehicle registration card"
                        className="w-full px-3 py-2 text-xs border border-amber-300 bg-amber-50 rounded-lg"
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={
                      scanningGate !== null ||
                      !entryQrInput.trim() ||
                      (entryScanMethod === 'Manual Verification' && entryManualReason.trim().length < 5)
                    }
                    onClick={() => submitGateScan('Entry', false)}
                    className="w-full min-h-[40px] px-4 py-2 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    {scanningGate === 'Entry' ? 'Verifying Vehicle Entry...' : 'Scan & Record Station Entry'}
                  </button>
                </div>

                {/* EXIT GATE QR SCANNER */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <LogOut className="w-4 h-4 text-sky-700" />
                        <span>Exit Gate QR Scanner</span>
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Records exit timestamp, updates status to Exited, and blocks duplicate exits or exit without entry.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setUsbAutoGate((cur) => (cur === 'Exit' ? null : 'Exit'))}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                          usbAutoGate === 'Exit'
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                        }`}
                        title="Keep Exit input focused & auto-clear after each USB scanner read"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>{usbAutoGate === 'Exit' ? 'USB Armed' : 'USB Mode'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startCamera('Exit')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-slate-300 text-slate-800 hover:bg-slate-50 rounded-lg cursor-pointer shrink-0"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Camera</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Registered Exit Scanner Device
                      </label>
                      <select
                        value={selectedExitDeviceId}
                        onChange={(e) => {
                          setSelectedExitDeviceId(e.target.value);
                          const dev = scannerDevices.find((d) => d.id === e.target.value);
                          if (dev) setExitCheckpoint(dev.gateCheckpoint);
                        }}
                        className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">Gate Desk Browser Session</option>
                        {scannerDevices
                          .filter((d) => d.direction === 'Exit')
                          .map((d) => (
                            <option key={d.id} value={d.id} disabled={d.status !== 'Active'}>
                              {d.deviceCode} · {d.scannerType} ({d.status})
                            </option>
                          ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Select Vehicle at Exit (Quick Token)
                      </label>
                      <select
                        value=""
                        onChange={(e) => {
                          if (e.target.value) setExitQrInput(e.target.value);
                        }}
                        className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">Choose vehicle QR token...</option>
                        {vehicles
                          .filter((v) => v.verificationStatus === 'Verified')
                          .map((v) => (
                            <option key={v.id} value={v.qrToken || v.qrPayload || ''}>
                              {v.vehicleCode} · {v.registrationNumber} → {v.destination} ({v.stationPresenceStatus || 'Waiting'})
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Exit Gate Lane</label>
                      <select
                        value={exitCheckpoint}
                        onChange={(e) => setExitCheckpoint(e.target.value)}
                        className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option>Exit Gate B</option>
                        <option>Express Exit Gate C</option>
                        <option>South Corridor Exit Gate</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Route Lane Check
                      </label>
                      <select
                        value={exitExpectedRouteId}
                        onChange={(e) => setExitExpectedRouteId(e.target.value)}
                        className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">All Station Routes</option>
                        {routes.map((r) => (
                          <option key={r.id} value={r.id}>
                            Only {r.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Verification Mode
                      </label>
                      <select
                        value={exitScanMethod}
                        onChange={(e) => setExitScanMethod(e.target.value as GateScanMethod)}
                        className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="Automatic QR">Automatic QR Token</option>
                        <option value="Manual Verification">Manual Fallback</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-semibold text-slate-700">
                        {exitScanMethod === 'Automatic QR'
                          ? 'Cryptographic Vehicle QR Token (USB HID / Camera)'
                          : 'Manual Lookup: Plate Number / Vehicle ID / QR Token'}
                      </label>
                      <span className="text-[11px] text-slate-500">Must be Inside Station</span>
                    </div>
                    <input
                      ref={exitInputRef}
                      type="text"
                      value={exitQrInput}
                      onChange={(e) => setExitQrInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && exitQrInput.trim()) {
                          e.preventDefault();
                          submitGateScan('Exit', false);
                        }
                      }}
                      placeholder="Scan same vehicle QR token presented at entry (VQR-...)..."
                      className={`w-full px-3 py-2 text-xs font-mono border rounded-lg ${
                        usbAutoGate === 'Exit'
                          ? 'border-sky-700 ring-2 ring-sky-200 bg-sky-50/30'
                          : 'border-slate-300'
                      }`}
                    />
                  </div>

                  {exitScanMethod === 'Manual Verification' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-amber-900 mb-1">
                        Manual Exit Verification Reason (Required)
                      </label>
                      <input
                        type="text"
                        value={exitManualReason}
                        onChange={(e) => setExitManualReason(e.target.value)}
                        placeholder="e.g. Damaged windshield QR — plate visually confirmed at Exit Gate B"
                        className="w-full px-3 py-2 text-xs border border-amber-300 bg-amber-50 rounded-lg"
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={
                      scanningGate !== null ||
                      !exitQrInput.trim() ||
                      (exitScanMethod === 'Manual Verification' && exitManualReason.trim().length < 5)
                    }
                    onClick={() => submitGateScan('Exit', false)}
                    className="w-full min-h-[40px] px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    {scanningGate === 'Exit' ? 'Verifying Vehicle Exit...' : 'Scan & Record Station Exit'}
                  </button>
                </div>
              </div>

              {/* Optional Plate OCR Cross-Check Bar */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-0.5 max-w-md">
                  <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#065F46]" />
                    <span>Optional Plate Cross-Check (Anti-Swap Camera Verification)</span>
                  </span>
                  <p className="text-[11px] text-slate-600">
                    Upload or type a license plate to verify the physical minibus matches the scanned QR code.
                  </p>
                  {ocrStatus && <p className="text-[11px] font-medium text-[#065F46]">{ocrStatus}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 hover:border-[#065F46] rounded-lg text-xs font-semibold text-slate-800 cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-[#065F46]" />
                    <span>{ocrRunning ? 'Reading...' : 'Upload Plate Photo'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePlateFileUpload}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="text"
                    value={detectedPlate}
                    onChange={(e) => {
                      setDetectedPlate(e.target.value.toUpperCase());
                      if (!plateConfidenceNote) setPlateConfidenceNote('Gate officer visual/camera input');
                    }}
                    placeholder="Observed Plate (optional)"
                    className="w-44 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
                  />
                  {detectedPlate && (
                    <button
                      type="button"
                      onClick={() => {
                        setDetectedPlate('');
                        setPlateConfidenceNote('');
                        setOcrStatus(null);
                      }}
                      className="px-2.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            </>
          )}

          {/* Quick Live Presence Overview under scanners */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Vehicles Currently Inside Station ({stats.insideStationCount})
              </h3>
              <button
                type="button"
                onClick={() => setActiveTab('vehicles')}
                className="text-xs font-semibold text-[#065F46] hover:underline cursor-pointer"
              >
                View all registered vehicles &amp; QR codes →
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Vehicle ID &amp; Plate</th>
                    <th className="py-2 px-3">Assigned Route</th>
                    <th className="py-2 px-3">Driver</th>
                    <th className="py-2 px-3">Entered At</th>
                    <th className="py-2 pl-3 text-right">Quick Exit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {vehicles
                    .filter((v) => v.stationPresenceStatus === 'Inside Station')
                    .map((v) => (
                      <tr key={v.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 pr-3">
                          <span className="font-mono font-bold text-slate-900 block">{v.registrationNumber}</span>
                          <span className="font-mono text-[11px] text-[#065F46]">{v.vehicleCode}</span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{v.assignedRouteName || `Adama → ${v.destination}`}</td>
                        <td className="py-2.5 px-3 text-slate-800">{v.driverName || 'Pool Driver'}</td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {v.lastEntryAt ? formatDateTimeEAT(v.lastEntryAt) : '—'}
                        </td>
                        <td className="py-2.5 pl-3 text-right">
                          {canScan ? (
                            <button
                              type="button"
                              onClick={() => {
                                setExitQrInput(v.qrToken || v.qrPayload || '');
                              }}
                              className="px-2.5 py-1 text-[11px] font-semibold border border-slate-300 hover:bg-slate-100 rounded-md cursor-pointer"
                            >
                              Load into Exit Scanner
                            </button>
                          ) : (
                            <StatusText status="Inside Station" />
                          )}
                        </td>
                      </tr>
                    ))}
                  {vehicles.filter((v) => v.stationPresenceStatus === 'Inside Station').length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-slate-500">
                        No vehicles are currently inside the station.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: REGISTERED VEHICLES, REGISTRATION FORM & QR PASSES */}
      {activeTab === 'vehicles' && (
        <div className="space-y-5">
          {canScan && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Minibus &amp; Vehicle Registration</h3>
                  <p className="text-xs text-slate-500">
                    Register every minibus with driver details, capacity, starting station, destination, and assigned route to generate its unique Vehicle ID &amp; QR Code.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRegisterForm((p) => !p)}
                  className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50"
                >
                  {showRegisterForm ? 'Hide Registration Form' : 'Open Registration Form'}
                </button>
              </div>

              {registerError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900">
                  {registerError}
                </div>
              )}
              {registerSuccess && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-[#065F46] font-medium">
                  {registerSuccess}
                </div>
              )}

              {showRegisterForm && (
                <form onSubmit={handleRegisterVehicle} className="pt-3 border-t border-slate-200 space-y-4">
                  <div className="grid sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Vehicle Plate Number *
                      </label>
                      <input
                        required
                        placeholder="OR-3-A77410"
                        value={regForm.registrationNumber}
                        onChange={(e) => setRegForm({ ...regForm, registrationNumber: e.target.value })}
                        className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Vehicle Type</label>
                      <select
                        value={regForm.vehicleType}
                        onChange={(e) => {
                          const vt = e.target.value as Vehicle['vehicleType'];
                          setRegForm({
                            ...regForm,
                            vehicleType: vt,
                            capacity: vt === 'Minibus' ? 14 : vt === 'Mid-Bus' ? 28 : 45,
                          });
                        }}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="Minibus">Minibus</option>
                        <option value="Mid-Bus">Mid-Bus</option>
                        <option value="Coach Bus">Coach Bus</option>
                        <option value="Express Coach">Express Coach</option>
                      </select>
                    </div>
                    {regForm.vehicleType === 'Minibus' && (
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Minibus Level (1–3)
                        </label>
                        <select
                          value={regForm.vehicleLevel}
                          onChange={(e) =>
                            setRegForm({
                              ...regForm,
                              vehicleLevel: Number(e.target.value) as 1 | 2 | 3,
                            })
                          }
                          className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                        >
                          <option value={1}>Level 1</option>
                          <option value={2}>Level 2</option>
                          <option value={3}>Level 3</option>
                        </select>
                      </div>
                    )}
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Model &amp; Capacity *
                      </label>
                      <div className="flex gap-2">
                        <input
                          required
                          placeholder="Model"
                          value={regForm.model}
                          onChange={(e) => setRegForm({ ...regForm, model: e.target.value })}
                          className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        />
                        <input
                          type="number"
                          min={4}
                          max={70}
                          required
                          value={regForm.capacity}
                          onChange={(e) => setRegForm({ ...regForm, capacity: Number(e.target.value) })}
                          className="w-20 px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Transport Company *
                      </label>
                      <select
                        value={regForm.companyId}
                        onChange={(e) => setRegForm({ ...regForm, companyId: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        {companies.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.code})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Starting Station
                      </label>
                      <input
                        required
                        value={regForm.startingStation}
                        onChange={(e) => setRegForm({ ...regForm, startingStation: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Assigned Route &amp; Destination *
                      </label>
                      <select
                        required
                        value={regForm.assignedRouteId}
                        onChange={(e) => setRegForm({ ...regForm, assignedRouteId: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        {routes.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name} (Dest: {r.destination})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Driver Details */}
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800">Driver Assignment</span>
                      <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setRegForm({ ...regForm, driverMode: 'existing' })}
                          className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                            regForm.driverMode === 'existing' ? 'bg-[#4FB3DA] text-[#0F2342]' : 'text-slate-600'
                          }`}
                        >
                          Select Existing Driver
                        </button>
                        <button
                          type="button"
                          onClick={() => setRegForm({ ...regForm, driverMode: 'new' })}
                          className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                            regForm.driverMode === 'new' ? 'bg-[#4FB3DA] text-[#0F2342]' : 'text-slate-600'
                          }`}
                        >
                          Add New Driver
                        </button>
                      </div>
                    </div>

                    {regForm.driverMode === 'existing' ? (
                      <select
                        value={regForm.driverId}
                        onChange={(e) => setRegForm({ ...regForm, driverId: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">Assign existing verified driver (or leave unassigned)...</option>
                        {drivers.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.fullName} · {d.phone} · License {d.licenseNumber}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="grid sm:grid-cols-3 gap-3">
                        <input
                          required
                          placeholder="Driver Full Name"
                          value={regForm.driverName}
                          onChange={(e) => setRegForm({ ...regForm, driverName: e.target.value })}
                          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                        <input
                          required
                          placeholder="Phone (+251 9...)"
                          value={regForm.driverPhone}
                          onChange={(e) => setRegForm({ ...regForm, driverPhone: e.target.value })}
                          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                        <input
                          required
                          placeholder="License # (ET-OR-DL-...)"
                          value={regForm.driverLicenseNumber}
                          onChange={(e) => setRegForm({ ...regForm, driverLicenseNumber: e.target.value })}
                          className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={registerBusy}
                      className="px-5 py-2 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      {registerBusy ? 'Registering & Generating QR...' : 'Register Vehicle & Generate QR Code'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Vehicle Search & Presence Directory */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Registered Vehicles, Routes &amp; QR Passes ({filteredVehicles.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Search by plate number, vehicle ID, driver name, or destination city.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={vehicleSearch}
                    onChange={(e) => setVehicleSearch(e.target.value)}
                    placeholder="Plate, driver, destination..."
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {(['all', 'Inside Station', 'Exited', 'Waiting to Enter'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setVehicleStatusFilter(st)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                        vehicleStatusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      {st === 'all' ? 'All' : st === 'Exited' ? 'Departed / Exited' : st}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-3">Vehicle ID &amp; Plate</th>
                    <th className="py-2.5 px-3">Type &amp; Capacity</th>
                    <th className="py-2.5 px-3">Assigned Route</th>
                    <th className="py-2.5 px-3">Driver &amp; Company</th>
                    <th className="py-2.5 px-3">Last Entry / Exit</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 pl-3 text-right">QR &amp; History</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {filteredVehicles.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3">
                        <span className="font-mono font-bold text-slate-900 block">{v.registrationNumber}</span>
                        <span className="font-mono text-[11px] text-[#065F46]">
                          {v.vehicleCode || v.id} · QR v{v.qrVersion || 1}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-medium text-slate-900 block">
                          {v.vehicleType}
                          {v.vehicleType === 'Minibus' && v.vehicleLevel ? ` · Level ${v.vehicleLevel}` : ''}
                        </span>
                        <span className="text-slate-500">
                          {v.model} · {v.capacity} seats
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-semibold text-slate-900 block">
                          {v.assignedRouteName || `${v.startingStation || 'Adama'} → ${v.destination || '—'}`}
                        </span>
                        <span className="text-[11px] text-slate-500">From {v.startingStation || 'Adama Main Station'}</span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-semibold text-slate-900 block">{v.driverName || 'Unassigned'}</span>
                        <span className="text-slate-500">{v.companyName}</span>
                      </td>
                      <td className="py-2.5 px-3 text-[11px] text-slate-600">
                        <div>In: {v.lastEntryAt ? formatDateTimeEAT(v.lastEntryAt) : '—'}</div>
                        <div>Out: {v.lastExitAt ? formatDateTimeEAT(v.lastExitAt) : '—'}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusText status={v.stationPresenceStatus || 'Waiting to Enter'} />
                      </td>
                      <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setCopiedPayload(false);
                              setRevokeFeedback(null);
                              setRevokeReason('');
                              setQrModalVehicle(v);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-[#065F46] text-[#065F46] hover:bg-emerald-50 rounded-md cursor-pointer"
                          >
                            <QrCode className="w-3 h-3" />
                            <span>QR ID Card</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setHistoryModalVehicle(v)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-md cursor-pointer"
                          >
                            <History className="w-3 h-3" />
                            <span>History</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredVehicles.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-500">
                        No registered vehicles match your search or status filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: GROUPED BY DESTINATION */}
      {activeTab === 'destinations' && (
        <div className="grid md:grid-cols-2 gap-4">
          {(dashboard?.groupedByDestination || []).map((grp) => (
            <div key={grp.destination} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-200">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
                    <span>Adama</span>
                    <ArrowRight className="w-4 h-4 text-[#065F46]" />
                    <span>{grp.destination}</span>
                  </h3>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {grp.totalVehicles} vehicles ({grp.minibusCount} minibuses)
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs tabular-nums">
                  <span className="font-mono font-bold text-[#065F46]">{grp.insideCount} Inside</span>
                  <span className="text-slate-300">·</span>
                  <span className="font-mono font-bold text-sky-700">{grp.exitedCount} Exited</span>
                  <span className="text-slate-300">·</span>
                  <span className="font-mono font-bold text-[#B45309]">{grp.waitingCount} Waiting</span>
                </div>
              </div>

              <div className="divide-y divide-slate-100 text-xs tabular-nums max-h-64 overflow-y-auto">
                {grp.vehicles.map((v) => (
                  <div key={v.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900">{v.registrationNumber}</span>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono text-[#065F46]">{v.vehicleCode}</span>
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-600">{v.capacity} seats</span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {v.driverName || 'Pool Driver'} · {v.companyName}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusText status={v.stationPresenceStatus || 'Waiting to Enter'} />
                      <button
                        type="button"
                        onClick={() => {
                          setCopiedPayload(false);
                          setRevokeFeedback(null);
                          setRevokeReason('');
                          setQrModalVehicle(v);
                        }}
                        className="p-1.5 border border-slate-200 hover:bg-slate-100 rounded-md cursor-pointer"
                        title="View QR Pass"
                      >
                        <QrCode className="w-3.5 h-3.5 text-slate-700" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: ENTRY & EXIT HISTORY + SECURITY REJECTION LOGS */}
      {activeTab === 'history' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Complete Vehicle Entry &amp; Exit Ledger</h3>
                <p className="text-xs text-slate-500">
                  Timestamped gate scans with route assignment, dwell duration, and scan method.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Plate, driver, destination..."
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <select
                  value={historyMethodFilter}
                  onChange={(e) => setHistoryMethodFilter(e.target.value as 'all' | GateScanMethod)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">All Scan Methods</option>
                  <option value="Automatic QR">Automatic QR</option>
                  <option value="Manual Verification">Manual Verification</option>
                </select>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {(['all', 'Entry', 'Exit'] as const).map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => setHistoryDirFilter(dir)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                        historyDirFilter === dir ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      {dir === 'all' ? 'All' : dir}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-3">Log &amp; Time</th>
                    <th className="py-2.5 px-3">Gate &amp; Direction</th>
                    <th className="py-2.5 px-3">Vehicle &amp; Route</th>
                    <th className="py-2.5 px-3">Driver &amp; Method</th>
                    <th className="py-2.5 px-3">Dwell Time</th>
                    <th className="py-2.5 pl-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {filteredLogs.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3">
                        <span className="font-mono font-bold text-slate-900 block">{l.logCode}</span>
                        <span className="text-slate-500">{formatDateTimeEAT(l.timestamp)}</span>
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusText status={l.direction} />
                        <span className="block text-slate-500 mt-0.5">
                          {l.gateCheckpoint}
                          {l.scannerDeviceCode ? ` · ${l.scannerDeviceCode}` : ''}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-mono font-bold text-slate-900 block">
                          {l.expectedPlate} {l.vehicleCode ? `(${l.vehicleCode})` : ''}
                        </span>
                        <span className="text-slate-600">{l.assignedRouteName || l.destination || l.companyName}</span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-semibold text-slate-900 block">{l.driverName}</span>
                        <span className="text-slate-500">
                          {l.scanMethod || 'Automatic QR'} · {l.scannedByName}
                          {l.syncedOffline ? ' · Offline Sync' : ''}
                        </span>
                        {l.manualVerificationReason && (
                          <span className="block text-[11px] text-amber-800 mt-0.5">
                            Manual Note: {l.manualVerificationReason}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-700">
                        {typeof l.dwellMinutes === 'number' ? `${l.dwellMinutes} min` : '—'}
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        <StatusText status={l.newVehicleStatus} />
                        {l.barrierStatus && (
                          <span className="block text-[10px] font-mono text-slate-500 mt-0.5">
                            Barrier: {l.barrierStatus}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredLogs.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">
                        No entry or exit records match the current filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Rejected / Blocked Gate Security Attempts */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-700" />
                <span>Rejected &amp; Blocked Gate Security Log ({securityAttempts.length})</span>
              </h3>
              <span className="text-xs text-slate-500">Unregistered vehicles &amp; invalid sequence blocks</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Timestamp</th>
                    <th className="py-2 px-3">Scanned Payload</th>
                    <th className="py-2 px-3">Gate &amp; Direction</th>
                    <th className="py-2 px-3">Reason</th>
                    <th className="py-2 pl-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {securityAttempts.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">{formatDateTimeEAT(a.timestamp)}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{a.scannedCode}</td>
                      <td className="py-2.5 px-3 text-slate-700">
                        {a.gateCheckpoint} · {a.directionAttempted}
                        {a.scannerDeviceCode ? ` · ${a.scannerDeviceCode}` : ''}
                      </td>
                      <td className="py-2.5 px-3 text-red-900">{a.reason}</td>
                      <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                        <StatusText status={a.status} />
                      </td>
                    </tr>
                  ))}
                  {securityAttempts.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-slate-500">
                        No rejected or blocked gate attempts recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: DAILY, WEEKLY & MONTHLY REPORTS */}
      {activeTab === 'reports' && activeReport && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Vehicle Gate Traffic Reports</h3>
                <p className="text-xs text-slate-500">{activeReport.label} · Adama Smart Station</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {(['daily', 'weekly', 'monthly'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setReportPeriod(p)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize cursor-pointer ${
                        reportPeriod === p ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={exportReportCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 tabular-nums">
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                <span className="text-[11px] text-slate-500 block">Entries</span>
                <span className="text-lg font-bold font-mono text-[#065F46]">{activeReport.entriesCount}</span>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                <span className="text-[11px] text-slate-500 block">Exits</span>
                <span className="text-lg font-bold font-mono text-sky-700">{activeReport.exitsCount}</span>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                <span className="text-[11px] text-slate-500 block">Total Scans</span>
                <span className="text-lg font-bold font-mono text-slate-900">{activeReport.totalScans}</span>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                <span className="text-[11px] text-slate-500 block">Unique Vehicles</span>
                <span className="text-lg font-bold font-mono text-slate-900">{activeReport.uniqueVehicles}</span>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                <span className="text-[11px] text-slate-500 block">Avg Dwell</span>
                <span className="text-lg font-bold font-mono text-slate-900">
                  {activeReport.avgDwellMinutes !== null ? `${activeReport.avgDwellMinutes}m` : '—'}
                </span>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                <span className="text-[11px] text-slate-500 block">Blocked Attempts</span>
                <span className="text-lg font-bold font-mono text-red-700">{activeReport.rejectedCount}</span>
              </div>
            </div>

            {activeReport.chartSeries.length > 0 && (
              <div className="h-64 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activeReport.chartSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="Entries" fill="#065F46" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Exits" fill="#0369A1" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            <div className="overflow-x-auto pt-2">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Destination Route</th>
                    <th className="py-2 px-3">Entries</th>
                    <th className="py-2 px-3">Exits</th>
                    <th className="py-2 px-3">Total Movements</th>
                    <th className="py-2 pl-3 text-right">Avg Dwell Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {activeReport.byDestination.map((row) => (
                    <tr key={row.destination}>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900">Adama → {row.destination}</td>
                      <td className="py-2.5 px-3 font-mono text-[#065F46]">{row.entries}</td>
                      <td className="py-2.5 px-3 font-mono text-sky-700">{row.exits}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{row.entries + row.exits}</td>
                      <td className="py-2.5 pl-3 text-right font-mono text-slate-700">
                        {row.avgDwellMinutes !== null ? `${row.avgDwellMinutes} min` : '—'}
                      </td>
                    </tr>
                  ))}
                  {activeReport.byDestination.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-slate-500">
                        No gate movement records logged in this period yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BARRIER STATUS, SAFETY INTERLOCKS, OPEN VISITS & MANUAL OVERRIDE */}
      {activeTab === 'barriers' && (
        <div className="space-y-5">
          {barrierNotice && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-[#065F46] font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{barrierNotice}</span>
            </div>
          )}
          {barrierError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 font-medium flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{barrierError}</span>
            </div>
          )}

          {/* Gate Lane Controllers & Safety Sensor Matrix */}
          <div className="grid lg:grid-cols-2 gap-4">
            {scannerDevices.map((dev) => {
              const seenMs = dev.lastSeenAt ? Date.now() - new Date(dev.lastSeenAt).getTime() : Infinity;
              const isOnline = dev.status === 'Active' && seenMs <= 90_000;
              const sensors = dev.safetySensors || {
                vehicleLoopOccupied: false,
                photocellClear: true,
                emergencyStopPressed: false,
                manualReleaseEngaged: false,
              };
              const isFault = dev.barrierState === 'FAULT' || sensors.emergencyStopPressed;
              return (
                <div
                  key={dev.id}
                  className={`bg-white border rounded-xl p-4 space-y-3 ${
                    isFault ? 'border-red-300 bg-red-50/20' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold ${
                            dev.direction === 'Entry'
                              ? 'bg-emerald-100 text-[#065F46]'
                              : 'bg-sky-100 text-sky-900'
                          }`}
                        >
                          {dev.direction === 'Entry' ? <LogIn className="w-3 h-3" /> : <LogOut className="w-3 h-3" />}
                          {dev.direction} Gate
                        </span>
                        <span className="font-mono text-xs font-bold text-slate-900">{dev.deviceCode}</span>
                        <span
                          className={`text-[11px] font-semibold ${
                            isOnline ? 'text-[#065F46]' : 'text-amber-700'
                          }`}
                        >
                          {isOnline ? '● Controller Online' : '○ Heartbeat Stale'}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 mt-1">
                        {dev.gateCheckpoint} · {dev.name}
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        {dev.scannerType} · Host: <span className="font-mono">{dev.controllerHost || 'edge-gate.local'}</span> ·
                        Last heartbeat {dev.lastSeenAt ? formatDateTimeEAT(dev.lastSeenAt) : 'never'}
                      </p>
                    </div>
                    <div className="text-right">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-lg font-mono text-xs font-bold ${
                          isFault
                            ? 'bg-red-700 text-white'
                            : dev.barrierState === 'OPEN'
                            ? 'bg-[#4FB3DA] text-[#0F2342]'
                            : 'bg-slate-900 text-white'
                        }`}
                      >
                        BARRIER: {dev.barrierState || 'CLOSED'}
                      </span>
                    </div>
                  </div>

                  {/* Safety Interlock Inputs */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                    <div className="p-2 rounded-lg border border-slate-200 bg-slate-50">
                      <span className="text-slate-500 block">Vehicle Loop</span>
                      <span className="font-semibold text-slate-900">
                        {sensors.vehicleLoopOccupied ? 'Occupied' : 'Clear'}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg border border-slate-200 bg-slate-50">
                      <span className="text-slate-500 block">Photocell Beam</span>
                      <span className={`font-semibold ${sensors.photocellClear ? 'text-[#065F46]' : 'text-red-700'}`}>
                        {sensors.photocellClear ? 'Clear (Safe)' : 'Obstructed'}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg border border-slate-200 bg-slate-50">
                      <span className="text-slate-500 block">Emergency Stop</span>
                      <span className={`font-semibold ${sensors.emergencyStopPressed ? 'text-red-700' : 'text-slate-900'}`}>
                        {sensors.emergencyStopPressed ? 'ENGAGED' : 'Normal'}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg border border-slate-200 bg-slate-50">
                      <span className="text-slate-500 block">Manual Key</span>
                      <span className="font-semibold text-slate-900">
                        {sensors.manualReleaseEngaged ? 'Released' : 'Locked'}
                      </span>
                    </div>
                  </div>

                  {dev.lastFaultMessage && (
                    <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 flex items-center justify-between gap-2">
                      <span>{dev.lastFaultMessage}</span>
                      {canScan && (
                        <button
                          type="button"
                          disabled={barrierBusyId === dev.id}
                          onClick={() => handleAckBarrierFault(dev)}
                          className="px-2.5 py-1 rounded bg-red-700 hover:bg-red-800 text-white font-semibold text-[11px] shrink-0 cursor-pointer"
                        >
                          Acknowledge &amp; Reset
                        </button>
                      )}
                    </div>
                  )}

                  {canScan && (
                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 text-xs">
                      <button
                        type="button"
                        disabled={barrierBusyId === dev.id}
                        onClick={() => {
                          setOverrideTargetDevice(dev);
                          setBarrierOverrideReason('');
                        }}
                        className="px-2.5 py-1.5 font-semibold bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] rounded-lg cursor-pointer disabled:opacity-50"
                      >
                        Manual Open / Close
                      </button>
                      <button
                        type="button"
                        disabled={barrierBusyId === dev.id}
                        onClick={() => handleSendHeartbeat(dev)}
                        className="px-2.5 py-1.5 font-semibold border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg cursor-pointer disabled:opacity-50"
                      >
                        Ping Heartbeat
                      </button>
                      <button
                        type="button"
                        disabled={barrierBusyId === dev.id}
                        onClick={() => handleSimulateBarrierFault(dev, 'E_STOP')}
                        className="px-2.5 py-1.5 font-semibold border border-red-200 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer disabled:opacity-50"
                      >
                        Test E-Stop Lock
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {overrideTargetDevice && canScan && (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-amber-950">
                  Authorized Manual Barrier Override · {overrideTargetDevice.gateCheckpoint} ({overrideTargetDevice.deviceCode})
                </h4>
                <button
                  type="button"
                  onClick={() => setOverrideTargetDevice(null)}
                  className="text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-amber-900">
                Every manual barrier activation requires an authorization reason and is recorded in the immutable station audit log. Safety interlocks (Emergency Stop &amp; Fault lock) remain enforced.
              </p>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={barrierOverrideReason}
                  onChange={(e) => setBarrierOverrideReason(e.target.value)}
                  placeholder="Enter mandatory reason (e.g. Emergency ambulance clearance / damaged windshield QR verified)..."
                  className="flex-1 min-w-[240px] px-3 py-2 bg-white border border-amber-300 rounded-lg"
                />
                <button
                  type="button"
                  disabled={barrierOverrideReason.trim().length < 5 || barrierBusyId === overrideTargetDevice.id}
                  onClick={() => handleManualBarrierOverride(overrideTargetDevice, 'OPEN_GATE', barrierOverrideReason)}
                  className="px-3.5 py-2 font-semibold bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] rounded-lg cursor-pointer disabled:opacity-50"
                >
                  Authorize OPEN_GATE
                </button>
                <button
                  type="button"
                  disabled={barrierOverrideReason.trim().length < 5 || barrierBusyId === overrideTargetDevice.id}
                  onClick={() => handleManualBarrierOverride(overrideTargetDevice, 'KEEP_CLOSED', barrierOverrideReason)}
                  className="px-3.5 py-2 font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg cursor-pointer disabled:opacity-50"
                >
                  Force KEEP_CLOSED
                </button>
              </div>
            </div>
          )}

          {/* Open Station Visits (Vehicles Currently Inside Station) */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Active Open Station Visits — Vehicles Inside Station ({openVisits.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Atomic PostgreSQL visit invariant enforces at most one OPEN visit per vehicle until Exit Gate scan closes it.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Visit Code</th>
                    <th className="py-2 px-3">Vehicle &amp; Plate</th>
                    <th className="py-2 px-3">Assigned Route</th>
                    <th className="py-2 px-3">Entry Gate</th>
                    <th className="py-2 px-3">Entered At</th>
                    <th className="py-2 pl-3 text-right">Visit State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {openVisits.map((v) => (
                    <tr key={v.id}>
                      <td className="py-2.5 pr-3 font-mono font-bold text-slate-900">{v.visitCode}</td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">
                        {v.registrationNumber} {v.vehicleCode ? `(${v.vehicleCode})` : ''}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{v.assignedRouteName || '—'}</td>
                      <td className="py-2.5 px-3 text-slate-700">{v.entryGateCheckpoint}</td>
                      <td className="py-2.5 px-3 text-slate-600">{formatDateTimeEAT(v.entryTime)}</td>
                      <td className="py-2.5 pl-3 text-right">
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-[#065F46] font-mono font-bold text-[11px]">
                          OPEN · INSIDE
                        </span>
                      </td>
                    </tr>
                  ))}
                  {openVisits.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-5 text-center text-slate-500">
                        No open station visits currently inside the terminal.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Expiring Authenticated Barrier Commands & Device Error Logs */}
          <div className="grid lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                Expiring Authenticated Barrier Commands ({barrierCommands.length})
              </h3>
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto text-xs tabular-nums">
                {barrierCommands.map((cmd) => (
                  <div key={cmd.id} className="py-2.5 flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900">{cmd.commandCode}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            cmd.command === 'OPEN_GATE' ? 'bg-emerald-100 text-[#065F46]' : 'bg-red-100 text-red-900'
                          }`}
                        >
                          {cmd.command}
                        </span>
                        <span className="text-[11px] text-slate-500">{cmd.source}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        {cmd.gateCheckpoint} ({cmd.gateDeviceCode}) · By {cmd.authorizedBy}
                      </p>
                      <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                        HMAC {cmd.hmacSignature.slice(0, 16)}… · TTL {formatDateTimeEAT(cmd.expiresAt)}
                      </p>
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-slate-700 shrink-0">
                      {cmd.executionState}
                    </span>
                  </div>
                ))}
                {barrierCommands.length === 0 && (
                  <p className="py-6 text-center text-slate-500">
                    No barrier commands dispatched yet. Scan a vehicle QR or trigger a manual check.
                  </p>
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                Controller &amp; Barrier Fault Logs ({deviceErrorLogs.length})
              </h3>
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto text-xs tabular-nums">
                {deviceErrorLogs.map((err) => (
                  <div key={err.id} className="py-2.5 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-red-800">
                        {err.deviceCode} · {err.code}
                      </span>
                      <span className="text-[11px] text-slate-500">{formatDateTimeEAT(err.timestamp)}</span>
                    </div>
                    <p className="text-slate-700">{err.message}</p>
                    <span className="text-[10px] text-slate-500">
                      {err.acknowledged ? `Acknowledged by ${err.acknowledgedBy}` : 'Unacknowledged fault'}
                    </span>
                  </div>
                ))}
                {deviceErrorLogs.length === 0 && (
                  <p className="py-6 text-center text-slate-500">
                    All gate controllers and barrier safety loops operating normally.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: HARDWARE SCANNER DEVICES & EDGE API */}
      {activeTab === 'hardware' && (
        <div className="space-y-5">
          {revealedApiKeyInfo && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 space-y-2 text-xs text-[#065F46]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold text-sm">
                    Hardware API Key Issued for {revealedApiKeyInfo.deviceCode} ({revealedApiKeyInfo.name})
                  </p>
                  <p className="text-slate-700">
                    Copy this key now — for security, the server stores only a cryptographic hash and will not show it again.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRevealedApiKeyInfo(null)}
                  className="p-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <code className="flex-1 min-w-[240px] px-3 py-2 bg-white border border-emerald-300 rounded-lg font-mono text-slate-900 break-all">
                  {revealedApiKeyInfo.rawApiKey}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(revealedApiKeyInfo.rawApiKey);
                    setCopiedScannerKey(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#4FB3DA] text-[#0F2342] font-semibold rounded-lg cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedScannerKey ? 'Copied Key' : 'Copy API Key'}</span>
                </button>
              </div>
            </div>
          )}

          <div className="grid lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Registered Gate Scanner Terminals</h3>
                <p className="text-xs text-slate-500">
                  Each fixed network gate scanner or handheld USB terminal is authenticated and locked to its Entry or Exit direction.
                </p>
              </div>

              <div className="divide-y divide-slate-200 text-xs tabular-nums">
                {scannerDevices.map((dev) => (
                  <div key={dev.id} className="py-3.5 flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-slate-900">{dev.deviceCode}</span>
                        <span className="font-semibold text-slate-800">{dev.name}</span>
                        <StatusText status={dev.status} />
                      </div>
                      <p className="text-slate-600">
                        {dev.scannerType} · Locked to <strong>{dev.direction}</strong> ({dev.gateCheckpoint}) · Key{' '}
                        <code className="font-mono text-slate-800">{dev.apiKeyPreview}</code>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Scans: <strong className="font-mono">{dev.lastScanCount}</strong> · Barrier Relay:{' '}
                        <strong>{dev.barrierEnabled ? 'Armed (Auto Open on Valid QR)' : 'Disabled'}</strong>
                        {dev.lastSeenAt ? ` · Last active ${formatDateTimeEAT(dev.lastSeenAt)}` : ''}
                      </p>
                    </div>

                    {canScan && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleScannerBarrier(dev)}
                          className="px-2.5 py-1.5 text-[11px] font-semibold border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                        >
                          {dev.barrierEnabled ? 'Disable Barrier' : 'Enable Barrier'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRotateScannerKey(dev)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                        >
                          <KeyRound className="w-3 h-3" />
                          <span>Rotate Key</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleScannerStatus(dev)}
                          className={`px-2.5 py-1.5 text-[11px] font-semibold border rounded-md cursor-pointer ${
                            dev.status === 'Active'
                              ? 'border-red-300 text-red-700 hover:bg-red-50'
                              : 'border-[#065F46] text-[#065F46] hover:bg-emerald-50'
                          }`}
                        >
                          {dev.status === 'Active' ? 'Disable' : 'Activate'}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {scannerDevices.length === 0 && (
                  <p className="py-6 text-center text-slate-500">No scanner devices registered yet.</p>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 space-y-4">
              {canScan && (
                <form
                  onSubmit={handleCreateScannerDevice}
                  className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs"
                >
                  <h3 className="text-sm font-bold text-slate-900">Register Hardware Scanner</h3>
                  {scannerMgmtError && (
                    <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-900">
                      {scannerMgmtError}
                    </div>
                  )}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Scanner Name *</label>
                    <input
                      required
                      value={newScannerForm.name}
                      onChange={(e) => setNewScannerForm({ ...newScannerForm, name: e.target.value })}
                      placeholder="e.g. North Gate Fixed QR Pedestal"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Scanner Type</label>
                      <select
                        value={newScannerForm.scannerType}
                        onChange={(e) =>
                          setNewScannerForm({ ...newScannerForm, scannerType: e.target.value as ScannerType })
                        }
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="Fixed Network">Fixed Network</option>
                        <option value="Handheld USB">Handheld USB</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Gate Direction *</label>
                      <select
                        value={newScannerForm.direction}
                        onChange={(e) => {
                          const dir = e.target.value as GateDirection;
                          setNewScannerForm({
                            ...newScannerForm,
                            direction: dir,
                            gateCheckpoint: dir === 'Entry' ? 'Entry Gate A' : 'Exit Gate B',
                          });
                        }}
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="Entry">Entry Gate Only</option>
                        <option value="Exit">Exit Gate Only</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Checkpoint Name</label>
                      <input
                        required
                        value={newScannerForm.gateCheckpoint}
                        onChange={(e) => setNewScannerForm({ ...newScannerForm, gateCheckpoint: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Device Code (Optional)</label>
                      <input
                        value={newScannerForm.deviceCode}
                        onChange={(e) => setNewScannerForm({ ...newScannerForm, deviceCode: e.target.value })}
                        placeholder="SCN-ENT-04"
                        className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Barrier Relay Webhook URL (Optional)
                    </label>
                    <input
                      value={newScannerForm.barrierControllerUrl}
                      onChange={(e) =>
                        setNewScannerForm({ ...newScannerForm, barrierControllerUrl: e.target.value })
                      }
                      placeholder="http://192.168.10.45/relay/open"
                      className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-slate-800 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newScannerForm.barrierEnabled}
                      onChange={(e) => setNewScannerForm({ ...newScannerForm, barrierEnabled: e.target.checked })}
                    />
                    <span>Trigger Barrier Open Command on Validated Scan</span>
                  </label>
                  <button
                    type="submit"
                    disabled={creatingScanner}
                    className="w-full py-2 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    {creatingScanner ? 'Provisioning Device...' : 'Register Scanner & Issue API Key'}
                  </button>
                </form>
              )}

              <div className="bg-slate-900 text-slate-100 rounded-xl p-4 space-y-2 text-xs">
                <p className="font-bold text-emerald-300">Physical Gate Scanner HTTP Contract</p>
                <p className="text-slate-300 text-[11px]">
                  Configure network pedestals or USB-to-HTTP bridge agents to stream scanned QR tokens directly to:
                </p>
                <pre className="p-3 rounded-lg bg-slate-950 text-[11px] font-mono overflow-x-auto text-emerald-200">
{`POST /api/gate/scans
Headers:
  X-Scanner-Device-Id: SCN-ENTRY-01
  X-Scanner-Api-Key: <issued-device-key>
Body:
  {
    "qrToken": "VQR-...",
    "direction": "Entry",
    "idempotencyKey": "<unique-scan-uuid>"
  }`}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VEHICLE QR IDENTIFICATION CARD MODAL (PNG, PDF, PRINT, REVOKE/REPLACE) */}
      {qrModalVehicle && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-5 space-y-4 my-auto">
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-200">
              <div>
                <span className="text-[11px] font-semibold text-[#065F46] uppercase tracking-wider">
                  Adama Smart Station · Permanent Vehicle QR Identification Card
                </span>
                <h4 className="text-lg font-bold font-mono text-slate-900">
                  {qrModalVehicle.registrationNumber} · QR v{qrModalVehicle.qrVersion || 1}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setQrModalVehicle(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Printable Card Surface */}
            <div
              id="printable-vehicle-qr-card"
              className="border-2 border-[#065F46] rounded-xl overflow-hidden bg-white"
            >
              <div className="bg-[#065F46] text-white px-4 py-2.5 flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-semibold tracking-wider uppercase text-emerald-100 block">
                    Adama Smart Station · Official Gate Pass
                  </span>
                  <span className="text-sm font-bold">Permanent Vehicle Identification Card</span>
                </div>
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-emerald-800 border border-emerald-400/50">
                  v{qrModalVehicle.qrVersion || 1}
                </span>
              </div>

              <div className="p-4 grid sm:grid-cols-12 gap-4 items-center">
                <div className="sm:col-span-5 flex flex-col items-center p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                  {qrModalDataUrl ? (
                    <img
                      src={qrModalDataUrl}
                      alt={`Vehicle QR for ${qrModalVehicle.registrationNumber}`}
                      className="w-40 h-40 object-contain bg-white p-1.5 rounded border border-slate-200"
                    />
                  ) : (
                    <div className="w-40 h-40 flex items-center justify-center text-xs text-slate-500">
                      Generating QR...
                    </div>
                  )}
                  <span className="mt-1.5 font-mono text-[10px] text-slate-600 text-center break-all">
                    {(qrModalVehicle.qrToken || qrModalVehicle.qrPayload || '').slice(0, 14)}...
                    {(qrModalVehicle.qrToken || qrModalVehicle.qrPayload || '').slice(-6)}
                  </span>
                </div>

                <div className="sm:col-span-7 space-y-2 text-xs">
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 uppercase block">Plate &amp; Vehicle ID</span>
                    <span className="text-base font-mono font-bold text-slate-900 block">
                      {qrModalVehicle.registrationNumber}
                    </span>
                    <span className="font-mono font-semibold text-[#065F46]">{qrModalVehicle.vehicleCode}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500 uppercase block">Assigned Route</span>
                    <span className="font-semibold text-slate-900">
                      {qrModalVehicle.assignedRouteName || `Adama → ${qrModalVehicle.destination}`}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[10px] font-semibold text-slate-500 uppercase block">Operator</span>
                      <span className="font-medium text-slate-900">{qrModalVehicle.companyName}</span>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold text-slate-500 uppercase block">Driver &amp; Seats</span>
                      <span className="font-medium text-slate-900">
                        {qrModalVehicle.driverName || 'Pool'} · {qrModalVehicle.capacity}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <p className="text-[11px] text-slate-500">
              Encodes a permanent random cryptographic token only (no plate or driver PII). Reprint anytime if damaged; revoke immediately if lost or copied.
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const tok = qrModalVehicle.qrToken || qrModalVehicle.qrPayload;
                  if (tok) {
                    navigator.clipboard?.writeText(tok);
                    setCopiedPayload(true);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedPayload ? 'Copied Token' : 'Copy Token'}</span>
              </button>
              <button
                type="button"
                disabled={exportingCard !== null}
                onClick={handleDownloadCardPng}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{exportingCard === 'png' ? 'Rendering...' : 'Download PNG'}</span>
              </button>
              <button
                type="button"
                disabled={exportingCard !== null}
                onClick={handleDownloadCardPdf}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] rounded-lg cursor-pointer disabled:opacity-50"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>{exportingCard === 'pdf' ? 'Building PDF...' : 'Download PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / Reprint</span>
              </button>
            </div>

            {canScan && (
              <div className="pt-3 border-t border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900 flex items-center gap-1.5">
                    <RotateCcw className="w-3.5 h-3.5 text-red-700" />
                    <span>Revoke Compromised QR &amp; Issue Replacement</span>
                  </span>
                  {(qrModalVehicle.revokedQrTokens?.length || 0) > 0 && (
                    <span className="text-[11px] font-mono text-slate-500">
                      {qrModalVehicle.revokedQrTokens?.length} revoked pass(es)
                    </span>
                  )}
                </div>
                {revokeFeedback && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950">
                    {revokeFeedback}
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={revokeReason}
                    onChange={(e) => setRevokeReason(e.target.value)}
                    placeholder="Reason (e.g. Lost windshield card or suspected copy)..."
                    className="flex-1 min-w-[200px] px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    disabled={revokingQr}
                    onClick={handleRevokeAndReplaceQr}
                    className="px-3 py-1.5 text-xs font-semibold bg-red-700 hover:bg-red-800 text-white rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    {revokingQr ? 'Revoking...' : 'Revoke & Replace QR'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PER-VEHICLE MOVEMENT HISTORY MODAL */}
      {historyModalVehicle && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-5 space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
              <div>
                <h4 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#065F46]" />
                  <span>
                    Movement History · {historyModalVehicle.registrationNumber} ({historyModalVehicle.vehicleCode})
                  </span>
                </h4>
                <p className="text-xs text-slate-500">
                  {historyModalVehicle.assignedRouteName} · Driver: {historyModalVehicle.driverName || 'Unassigned'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryModalVehicle(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 text-xs tabular-nums">
              {vehicleSpecificLogs.map((l) => (
                <div key={l.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <StatusText status={l.direction} />
                      <span className="font-mono font-bold text-slate-900">{l.logCode}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-700">{l.gateCheckpoint}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {l.scanMethod || 'Automatic QR'} · Officer: {l.scannedByName}
                      {typeof l.dwellMinutes === 'number' ? ` · Dwell: ${l.dwellMinutes} min` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <StatusText status={l.newVehicleStatus} />
                    <span className="block text-[11px] text-slate-500 mt-0.5">
                      {formatDateTimeEAT(l.timestamp)}
                    </span>
                  </div>
                </div>
              ))}
              {vehicleSpecificLogs.length === 0 && (
                <p className="py-6 text-center text-slate-500">
                  No gate entries or exits recorded for this vehicle yet.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
