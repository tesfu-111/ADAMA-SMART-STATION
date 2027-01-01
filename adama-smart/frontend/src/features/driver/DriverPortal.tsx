import {
  BadgeCheck,
  Bell,
  Camera,
  CheckCircle2,
  Copy,
  ListOrdered,
  LogIn,
  LogOut,
  MapPin,
  Navigation,
  Newspaper,
  QrCode,
  Truck,
  Wrench,
} from 'lucide-react';
import QRCode from 'qrcode';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Card, Input, Label, StatusText, Textarea } from '@/components/ui';
import type { TranslationBundle } from '@/i18n/translations';
import {
  apiRequest,
  type DriverWorkspaceBundle,
  formatDateTimeEAT,
  formatTimeEAT,
  type InAppNotification,
  type QueueEntry,
<<<<<<< Updated upstream:adama-smart/frontend/src/features/driver/DriverPortal.tsx
} from '@/lib/api';
import type { QueueEntryStatus, TripStatus, UserAccount } from '@/types';
=======
} from '../lib/api';
import { formatVehicleTypeAndLevel } from '../lib/vehicleLevels';
import type { QueueEntryStatus, TripStatus, UserAccount } from '../types';
>>>>>>> Stashed changes:adama-smart/frontend/src/components/DriverPortal.tsx
import { DriverWalletPanel } from './DriverWalletPanel';
import { LogisticsWorkspace } from '@/features/parcels/LogisticsWorkspace';
import { QrScannerModal } from '@/features/gate/QrScannerModal';

interface DriverPortalProps {
  user: UserAccount;
  token: string;
  t: TranslationBundle;
  onRefreshPublic: () => void;
  onOpenNews?: (postIdOrSlug?: string) => void;
  onOpenParcelTracker?: (trackingNumber: string) => void;
}

export const DriverPortal: React.FC<DriverPortalProps> = ({
  user,
  token,
  t,
  onRefreshPublic,
  onOpenNews,
  onOpenParcelTracker,
}) => {
  const [workspace, setWorkspace] = useState<DriverWorkspaceBundle | null>(null);
  const [queues, setQueues] = useState<QueueEntry[]>([]);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // GPS tracking state
  const [gpsSharing, setGpsSharing] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);
  const [lastCoords, setLastCoords] = useState<{ lat: number; lng: number } | null>(null);
  const watchIdRef = useRef<number | null>(null);

  // Ticket verifier & QR scanner modal
  const [ticketCodeInput, setTicketCodeInput] = useState('');
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  // Manual onboard passenger headcount per trip
  const [occupancyDrafts, setOccupancyDrafts] = useState<Record<string, string>>({});

  // Vehicle problem quick report
  const [problemDesc, setProblemDesc] = useState('');

  // Driver QR badge state
  const [badgeQrUrl, setBadgeQrUrl] = useState('');
  const [copiedBadge, setCopiedBadge] = useState(false);
  const [gateBusy, setGateBusy] = useState(false);

  const loadWorkspace = useCallback(async () => {
    try {
      const [data, qRes, ntfRes] = await Promise.all([
        apiRequest<DriverWorkspaceBundle>('/api/driver/workspace', { token }),
        apiRequest<{ queues: QueueEntry[] }>('/api/queues', { token }),
        apiRequest<{ notifications: InAppNotification[] }>('/api/notifications', { token }).catch(() => ({
          notifications: [] as InAppNotification[],
        })),
      ]);
      setWorkspace(data);
      setQueues(qRes.queues);
      setNotifications(ntfRes.notifications);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load driver workspace.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  async function handleMarkNotificationsRead() {
    try {
      await apiRequest('/api/notifications/mark-read', { method: 'POST', token });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    loadWorkspace();
    const timer = setInterval(loadWorkspace, 15_000);
    return () => {
      clearInterval(timer);
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [loadWorkspace]);

  useEffect(() => {
    const payload = workspace?.vehicle?.qrPayload || workspace?.driver.badgeQrPayload;
    if (!payload) {
      setBadgeQrUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(payload, {
      width: 176,
      margin: 1,
      color: { dark: '#064E3B', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setBadgeQrUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [workspace?.vehicle?.qrPayload, workspace?.driver.badgeQrPayload]);

  const activeTrip =
    workspace?.schedules.find((s) => s.status === 'In Transit' || s.status === 'Departed') ||
    workspace?.schedules.find((s) => s.status === 'Boarding' || s.status === 'Scheduled') ||
    workspace?.schedules[0];

  const activeGateQueues = activeTrip
    ? queues.filter((q) => q.gateId === activeTrip.gateId || q.scheduleId === activeTrip.id)
    : [];

  async function sendGpsPing(tripId: string, lat: number, lng: number, speedKmh = 68) {
    try {
      await apiRequest(`/api/driver/trips/${tripId}/gps`, {
        method: 'POST',
        token,
        body: { lat, lng, speedKmh },
      });
      setLastCoords({ lat, lng });
      setGpsStatusMsg(`GPS updated at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`);
      loadWorkspace();
      onRefreshPublic();
    } catch (err) {
      setGpsStatusMsg(err instanceof Error ? err.message : 'GPS update failed.');
    }
  }

  function startBrowserGpsWatch(tripId: string) {
    if (!navigator.geolocation) {
      setGpsStatusMsg('Browser geolocation is unavailable on this device. Use manual coordinate check-in.');
      return;
    }
    setGpsSharing(true);
    setGpsStatusMsg('Requesting smartphone/browser GPS permission...');
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const kmh = pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : 65;
        sendGpsPing(tripId, pos.coords.latitude, pos.coords.longitude, kmh);
      },
      () => {
        setGpsStatusMsg('Location permission denied or unavailable. You may send a manual coordinate update when safe.');
        setGpsSharing(false);
      },
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 10_000 }
    );
  }

  async function handleTripStatusChange(tripId: string, status: TripStatus) {
    setFeedback(null);
    try {
      const payload: Record<string, unknown> = { status };
      if (status === 'In Transit') {
        payload.lat = lastCoords?.lat ?? 8.5401;
        payload.lng = lastCoords?.lng ?? 39.2689;
        payload.speedKmh = 42;
      }
      await apiRequest(`/api/driver/trips/${tripId}/status`, {
        method: 'POST',
        token,
        body: payload,
      });
      if (status === 'In Transit') {
        startBrowserGpsWatch(tripId);
      } else if (status === 'Arrived') {
        if (watchIdRef.current !== null && navigator.geolocation) {
          navigator.geolocation.clearWatch(watchIdRef.current);
          watchIdRef.current = null;
        }
        setGpsSharing(false);
      }
      setFeedback(`Trip status updated to ${status}.`);
      loadWorkspace();
      onRefreshPublic();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update trip status.');
    }
  }

  async function handleVerifyTicket(e: React.FormEvent) {
    e.preventDefault();
    if (!ticketCodeInput.trim()) return;
    setVerifyMessage(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/tickets/verify', {
        method: 'POST',
        token,
        body: { ticketCode: ticketCodeInput.trim(), scheduleId: activeTrip?.id },
      });
      setVerifyMessage(res.message);
      setTicketCodeInput('');
      loadWorkspace();
      onRefreshPublic();
    } catch (err) {
      setVerifyMessage(err instanceof Error ? err.message : 'Ticket verification failed.');
    }
  }

  async function handleCallNextQueue() {
    if (!activeTrip) return;
    setError(null);
    try {
      const res = await apiRequest<{ queueEntry: QueueEntry }>('/api/queues/call-next', {
        method: 'POST',
        token,
        body: { gateId: activeTrip.gateId },
      });
      setFeedback(`Now calling queue ${res.queueEntry.queueNumber} (${res.queueEntry.passengerName}).`);
      loadWorkspace();
      onRefreshPublic();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No waiting passengers in queue.');
    }
  }

  async function handleUpdateQueueStatus(entryId: string, status: QueueEntryStatus) {
    setError(null);
    try {
      const res = await apiRequest<{ queueEntry: QueueEntry }>(`/api/queues/${entryId}/status`, {
        method: 'POST',
        token,
        body: { status },
      });
      setFeedback(`Queue ${res.queueEntry.queueNumber} marked ${res.queueEntry.status}.`);
      loadWorkspace();
      onRefreshPublic();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update queue status.');
    }
  }

  async function handleUpdateOccupancy(tripId: string, totalSeats: number) {
    const raw = occupancyDrafts[tripId];
    const count = Number(raw);
    if (raw === undefined || raw === '' || !Number.isInteger(count) || count < 0 || count > totalSeats) {
      setError(`Enter a valid passenger count between 0 and ${totalSeats}.`);
      return;
    }
    setError(null);
    setFeedback(null);
    try {
      await apiRequest(`/api/trips/${tripId}/occupancy`, {
        method: 'POST',
        token,
        body: { passengersInside: count },
      });
      setFeedback(`Updated onboard passenger count to ${count}/${totalSeats} (marked Manually Updated).`);
      loadWorkspace();
      onRefreshPublic();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update passenger count.');
    }
  }

  async function handleVehicleProblem(e: React.FormEvent) {
    e.preventDefault();
    if (!problemDesc.trim()) return;
    try {
      await apiRequest('/api/reports', {
        method: 'POST',
        token,
        body: {
          type: 'station_incident',
          vehicleRegNumber: workspace?.vehicle?.registrationNumber,
          routeName: activeTrip?.route?.name,
          description: `Driver Vehicle Issue Report: ${problemDesc.trim()}`,
        },
      });
      setProblemDesc('');
      setFeedback('Vehicle issue submitted to Station & Company Maintenance.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit vehicle report.');
    }
  }

  async function handleCopyBadgePayload() {
    const text = workspace?.vehicle?.qrPayload || workspace?.driver.badgeQrPayload || workspace?.driver.badgeCode;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBadge(true);
      setTimeout(() => setCopiedBadge(false), 2000);
    } catch {
      setError('Unable to copy QR payload automatically.');
    }
  }

  async function handleSelfGateScan(direction: 'Entry' | 'Exit') {
    const qrInput = workspace?.vehicle?.qrPayload || workspace?.vehicle?.vehicleCode || workspace?.driver.badgeQrPayload || workspace?.driver.badgeCode;
    if (!qrInput) return;
    setGateBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ log: { logCode: string; newVehicleStatus: string; gateCheckpoint: string } }>(
        '/api/gate-access/scan',
        {
          method: 'POST',
          token,
          body: { qrInput, direction },
        }
      );
      setFeedback(
        `Gate ${direction} recorded (${res.log.logCode} at ${res.log.gateCheckpoint}). Vehicle status updated to ${res.log.newVehicleStatus}.`
      );
      await loadWorkspace();
      onRefreshPublic();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gate scan failed.');
    } finally {
      setGateBusy(false);
    }
  }

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">{t.loadingLabel}</div>;
  }

  if (!workspace) {
    return (
      <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800">
        {error || 'Driver workspace unavailable.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Station News, Fare Updates & Dispatch Alerts for Drivers */}
      {notifications.length > 0 && (
        <Card className="p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
              <Bell className="w-4 h-4 text-[#065F46]" />
              <span>Station Advisories &amp; Fare Updates</span>
              {notifications.some((n) => !n.read) && (
                <span className="font-mono text-[11px] font-semibold text-[#065F46] tabular-nums">
                  ({notifications.filter((n) => !n.read).length} unread)
                </span>
              )}
            </div>
            <div className="flex items-center gap-3">
              {notifications.some((n) => !n.read) && (
                <Button
                  variant="link"
                  type="button"
                  onClick={handleMarkNotificationsRead}
                  className="text-slate-600 hover:text-slate-900"
                >
                  Mark all read
                </Button>
              )}
              {onOpenNews && (
                <Button
                  variant="link"
                  type="button"
                  onClick={() => onOpenNews()}
                >
                  <Newspaper className="w-3.5 h-3.5" />
                  <span>{t.navNews}</span>
                </Button>
              )}
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {notifications.slice(0, 3).map((n) => (
              <div key={n.id} className="py-2 flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900">{n.title}</span>
                    {!n.read && <span className="text-[11px] font-semibold text-[#065F46]">New</span>}
                  </div>
                  <p className="text-xs text-slate-600">{n.message}</p>
                  {(n.newsSlug || n.newsPostId) && onOpenNews && (
                    <Button
                      variant="link"
                      type="button"
                      onClick={() => onOpenNews(n.newsSlug || n.newsPostId)}
                    >
                      {t.newsReadMoreBtn} →
                    </Button>
                  )}
                  {n.trackingNumber && onOpenParcelTracker && (
                    <Button
                      variant="link"
                      type="button"
                      onClick={() => onOpenParcelTracker(n.trackingNumber!)}
                    >
                      Track {n.trackingNumber} →
                    </Button>
                  )}
                </div>
                <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                  {formatTimeEAT(n.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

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

      {/* Driver & Vehicle Verified Summary */}
      <div className="grid md:grid-cols-3 gap-4">
        <Card className="p-4 space-y-1.5">
          <span className="text-xs text-slate-500">Driver Profile</span>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-slate-900">{workspace.driver.fullName}</h3>
            <StatusText status={workspace.driver.verificationStatus} />
          </div>
          <p className="text-xs text-slate-600 font-mono tabular-nums">
            License: {workspace.driver.licenseNumber} · Exp {workspace.driver.licenseExpiry}
          </p>
        </Card>

<<<<<<< Updated upstream:adama-smart/frontend/src/features/driver/DriverPortal.tsx
        <Card className="p-4 space-y-1.5">
          <span className="text-xs text-slate-500">Assigned Vehicle &amp; Route</span>
=======
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
          <span className="text-xs text-slate-500">Assigned Vehicle &amp; Route (Agency-Controlled)</span>
>>>>>>> Stashed changes:adama-smart/frontend/src/components/DriverPortal.tsx
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold font-mono text-slate-900">
              {workspace.vehicle?.registrationNumber || 'Unassigned'}
            </h3>
            {workspace.vehicle && <StatusText status={workspace.vehicle.verificationStatus} />}
          </div>
          <p className="text-xs text-slate-600">
            {workspace.vehicle?.vehicleCode ? `${workspace.vehicle.vehicleCode} · ` : ''}
            {workspace.vehicle
              ? `${formatVehicleTypeAndLevel(workspace.vehicle.vehicleType, workspace.vehicle.vehicleLevel)} · `
              : ''}
            {workspace.driver.assignedRouteName || workspace.vehicle?.assignedRouteName || 'Unassigned Route'} · {workspace.vehicle?.capacity} seats
          </p>
<<<<<<< Updated upstream:adama-smart/frontend/src/features/driver/DriverPortal.tsx
        </Card>
=======
          <p className="text-[11px] text-slate-500">
            Route assignments cannot be edited by drivers. To change your route, visit the Adama City Transport Agency office.
          </p>
          {workspace.driver.routeHistory && workspace.driver.routeHistory.length > 0 && (
            <div className="mt-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] text-sky-950">
              <strong>Latest Route Assignment Change:</strong>{' '}
              {workspace.driver.routeHistory[0].oldRouteName} → <strong>{workspace.driver.routeHistory[0].newRouteName}</strong>
              {' '} (Effective {workspace.driver.routeHistory[0].effectiveDate}) — {workspace.driver.routeHistory[0].reason}
            </div>
          )}
        </div>
>>>>>>> Stashed changes:adama-smart/frontend/src/components/DriverPortal.tsx

        <Card className="p-4 space-y-1.5">
          <span className="text-xs text-slate-500">Browser GPS Status</span>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-slate-900">
              {gpsSharing ? 'Sharing Active Trip' : 'Ready for Trip'}
            </h3>
            <Navigation className="w-4 h-4 text-[#065F46]" />
          </div>
          <p className="text-[11px] text-slate-500">
            {gpsStatusMsg || 'Mobile browsers may pause GPS if screen sleeps; keep portal open during trip.'}
          </p>
        </Card>
      </div>

      {/* Verified Driver QR Identification Badge & Gate Entry/Exit History */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <Card className="lg:col-span-6 p-5 flex flex-col sm:flex-row gap-5 items-start sm:items-center justify-between">
          <div className="space-y-2 flex-1 min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#065F46]">
              <BadgeCheck className="w-4 h-4 shrink-0" />
              <span>OFFICIAL VEHICLE ENTRY &amp; EXIT QR PASS</span>
            </div>

            {workspace.driver.verificationStatus === 'Verified' && (workspace.vehicle?.qrPayload || workspace.driver.badgeQrPayload) ? (
              <>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                    {workspace.vehicle?.vehicleCode || workspace.driver.badgeCode}
                  </span>
                  <span className="text-slate-300">·</span>
                  <StatusText status={workspace.vehicle?.stationPresenceStatus || 'Waiting to Enter'} />
                </div>

                <div className="text-xs text-slate-600 space-y-1 tabular-nums">
                  <p>
                    Vehicle:{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      {workspace.vehicle?.registrationNumber || 'Unassigned'}
                    </span>
                    {workspace.vehicle?.vehicleType && (
                      <>
                        {' · '}
                        <span className="font-semibold text-[#065F46]">
                          {formatVehicleTypeAndLevel(workspace.vehicle.vehicleType, workspace.vehicle.vehicleLevel)}
                        </span>
                      </>
                    )}
                    {' · '}
                    Route: <span className="font-semibold text-slate-900">{workspace.vehicle?.assignedRouteName || 'Station Route'}</span>
                  </p>
                  <p>
                    Driver: <span className="font-semibold text-slate-900">{workspace.driver.fullName}</span>
                    {' · '}
                    <span className="font-mono">{workspace.driver.badgeCode}</span>
                    {' · '}
                    {workspace.company?.name}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {workspace.vehicle?.lastEntryAt
                      ? `Last Entry: ${formatDateTimeEAT(workspace.vehicle.lastEntryAt)}`
                      : 'No entry recorded'}
                    {' · '}
                    {workspace.vehicle?.lastExitAt
                      ? `Last Exit: ${formatDateTimeEAT(workspace.vehicle.lastExitAt)}`
                      : 'No exit recorded'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    type="button"
                    onClick={handleCopyBadgePayload}
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedBadge ? 'Badge Payload Copied' : 'Copy QR Payload'}</span>
                  </Button>
                  <Button
                    size="sm"
                    type="button"
                    disabled={gateBusy}
                    onClick={() => handleSelfGateScan('Entry')}
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Scan Gate Entry</span>
                  </Button>
                  <Button
                    variant="dark"
                    size="sm"
                    type="button"
                    disabled={gateBusy}
                    onClick={() => handleSelfGateScan('Exit')}
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Scan Gate Exit</span>
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-600">
                Your unique station QR identification badge activates automatically once Adama City Transport Agency verifies your driver license and assigned vehicle.
              </p>
            )}
          </div>

          {workspace.driver.verificationStatus === 'Verified' && badgeQrUrl && (
            <Card className="shrink-0 flex flex-col items-center p-2.5">
              <img
                src={badgeQrUrl}
                alt={`Driver Gate Badge QR for ${workspace.driver.fullName}`}
                className="w-28 h-28 object-contain"
              />
              <span className="mt-1 font-mono text-[10px] font-semibold text-slate-600 tabular-nums">
                {workspace.vehicle?.registrationNumber || workspace.driver.badgeCode}
              </span>
            </Card>
          )}
        </Card>

        <Card className="lg:col-span-6 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">Recent Station Gate Scans</h3>
            <span className="text-[11px] text-slate-500 tabular-nums">
              {workspace.recentGateLogs?.length || 0} recorded
            </span>
          </div>
          {!workspace.recentGateLogs || workspace.recentGateLogs.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">
              No entrance or exit QR gate scans recorded yet. Present your QR badge at the station gate on arrival and departure.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto text-xs tabular-nums">
              {workspace.recentGateLogs.map((log) => (
                <div key={log.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-slate-900">{log.direction}</span>
                      <span className="text-slate-300">·</span>
                      <span className="font-medium text-slate-700">{log.gateCheckpoint}</span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {log.logCode} · Plate check: {log.plateVerificationStatus}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <StatusText status={log.newVehicleStatus} />
                    <span className="block text-[11px] text-slate-500 mt-0.5">
                      {formatDateTimeEAT(log.timestamp)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Active & Assigned Trips */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Truck className="w-4 h-4 text-[#065F46]" />
            <span>Assigned Trips &amp; Departure Controls</span>
          </h3>
        </div>

        <div className="divide-y divide-slate-200">
          {workspace.schedules.map((sch) => (
            <div key={sch.id} className="py-4 first:pt-0 last:pb-0 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-sm font-bold text-slate-900">{sch.route?.name}</span>
                  <StatusText status={sch.status} label={t.statusLabels[sch.status] || sch.status} />
                </div>
                <p className="text-xs text-slate-600 tabular-nums">
                  Gate {sch.gate?.gateNumber} · Departure {formatTimeEAT(sch.departureTime)} ·{' '}
                  {sch.capacityInfo?.passengersInside !== null && sch.capacityInfo?.passengersInside !== undefined
                    ? `${sch.capacityInfo.passengersInside}/${sch.totalSeats} inside (${sch.capacityInfo.occupancySourceLabel})`
                    : `${sch.reservedSeats.length}/${sch.totalSeats} reserved`}
                </p>
                {sch.gps && (
                  <p className="text-xs font-mono text-slate-500 tabular-nums flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#065F46]" />
                    <span>
                      Last GPS: {sch.gps.lat.toFixed(4)}, {sch.gps.lng.toFixed(4)} ({formatDateTimeEAT(sch.gps.updatedAt)})
                    </span>
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Label>Passengers inside:</Label>
                  <Input
                    type="number"
                    min={0}
                    max={sch.totalSeats}
                    value={
                      occupancyDrafts[sch.id] ??
                      (sch.capacityInfo?.passengersInside !== null && sch.capacityInfo?.passengersInside !== undefined
                        ? String(sch.capacityInfo.passengersInside)
                        : '')
                    }
                    onChange={(e) => setOccupancyDrafts((prev) => ({ ...prev, [sch.id]: e.target.value }))}
                    placeholder={`0-${sch.totalSeats}`}
                    className="w-20 font-mono"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    type="button"
                    onClick={() => handleUpdateOccupancy(sch.id, sch.totalSeats)}
                  >
                    Save Manual Count
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {sch.status === 'Scheduled' && (
                  <Button
                    variant="secondary"
                    size="lg"
                    type="button"
                    onClick={() => handleTripStatusChange(sch.id, 'Boarding')}
                  >
                    Open Boarding
                  </Button>
                )}
                {(sch.status === 'Scheduled' || sch.status === 'Boarding' || sch.status === 'Boarding Closed') && (
                  <Button
                    size="lg"
                    type="button"
                    onClick={() => handleTripStatusChange(sch.id, 'In Transit')}
                  >
                    {t.startTrip}
                  </Button>
                )}
                {(sch.status === 'In Transit' || sch.status === 'Departed') && (
                  <>
                    <Button
                      variant="success"
                      size="lg"
                      type="button"
                      onClick={() => {
                        if (navigator.geolocation) {
                          navigator.geolocation.getCurrentPosition(
                            (pos) => sendGpsPing(sch.id, pos.coords.latitude, pos.coords.longitude, 72),
                            () => sendGpsPing(sch.id, (sch.gps?.lat ?? 8.65) + 0.015, (sch.gps?.lng ?? 39.12) - 0.018, 74)
                          );
                        } else {
                          sendGpsPing(sch.id, (sch.gps?.lat ?? 8.65) + 0.015, (sch.gps?.lng ?? 39.12) - 0.018, 74);
                        }
                      }}
                    >
                      {t.shareGpsNow}
                    </Button>
                    <Button
                      variant="warning"
                      size="lg"
                      type="button"
                      onClick={() => handleTripStatusChange(sch.id, 'Delayed')}
                    >
                      Mark Delayed
                    </Button>
                    <Button
                      variant="dark"
                      size="lg"
                      type="button"
                      onClick={() => handleTripStatusChange(sch.id, 'Arrived')}
                    >
                      {t.finishTrip}
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Digital Gate Queue Management */}
      {activeTrip && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ListOrdered className="w-4 h-4 text-[#065F46]" />
                <span>Smart Gate Boarding Queue ({activeTrip.gate?.gateNumber || 'Gate'})</span>
              </h3>
              <p className="text-xs text-slate-500 tabular-nums">
                {activeGateQueues.filter((q) => q.status === 'Waiting').length} waiting ·{' '}
                {activeGateQueues.filter((q) => q.status === 'Called').length} called ·{' '}
                {activeGateQueues.filter((q) => q.status === 'Boarded').length} boarded
              </p>
            </div>
            <Button
              type="button"
              onClick={handleCallNextQueue}
            >
              Call Next Passenger
            </Button>
          </div>

          {activeGateQueues.length === 0 ? (
            <p className="text-xs text-slate-500">No passengers in this gate queue yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {activeGateQueues.map((q) => (
                <div key={q.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="tabular-nums">
                    <span className="font-mono font-bold text-slate-900">{q.queueNumber}</span>
                    <span className="mx-2 text-slate-300">·</span>
                    <span className="font-semibold text-slate-800">{q.passengerName}</span>
                    {q.ticketCode && (
                      <>
                        <span className="mx-2 text-slate-300">·</span>
                        <span className="font-mono text-[#065F46]">{q.ticketCode}</span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusText status={q.status} />
                    {(q.status === 'Waiting' || q.status === 'Called') && (
                      <>
                        <Button
                          variant="dark"
                          size="sm"
                          type="button"
                          onClick={() => handleUpdateQueueStatus(q.id, 'Boarded')}
                        >
                          Boarded
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          type="button"
                          onClick={() => handleUpdateQueueStatus(q.id, 'Skipped')}
                        >
                          Skip
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Boarding QR Verifier & Vehicle Problem Report */}
      <div className="grid md:grid-cols-2 gap-5">
        <Card as="form" onSubmit={handleVerifyTicket} className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <QrCode className="w-4 h-4 text-[#065F46]" />
              <span>{t.verifyTicketBtn}</span>
            </h3>
            <Button
              variant="link"
              type="button"
              onClick={() => setScannerOpen(true)}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Open QR Scanner</span>
            </Button>
          </div>
          <p className="text-xs text-slate-500">
            Scan passenger QR pass or enter ticket ID (e.g. <span className="font-mono">ADM-TKT-90412</span>) to verify boarding.
          </p>
          <div className="flex gap-2">
            <Input
              type="text"
              value={ticketCodeInput}
              onChange={(e) => setTicketCodeInput(e.target.value)}
              placeholder="ADM-TKT-XXXXX"
              className="flex-1 font-mono"
            />
            <Button
              size="lg"
              type="submit"
            >
              Verify
            </Button>
          </div>
          {verifyMessage && <p className="text-xs font-medium text-[#065F46]">{verifyMessage}</p>}
        </Card>

        <Card as="form" onSubmit={handleVehicleProblem} className="p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Wrench className="w-4 h-4 text-[#B45309]" />
            <span>Report Vehicle Mechanical / Service Problem</span>
          </h3>
          <Textarea
            rows={2}
            value={problemDesc}
            onChange={(e) => setProblemDesc(e.target.value)}
            placeholder="Describe tire, brake, AC, or mechanical issue..."
            className="w-full"
          />
          <Button
            variant="dark"
            size="lg"
            type="submit"
          >
            Send Maintenance Report
          </Button>
        </Card>
      </div>

      {/* Driver Prepaid Wallet (ETB) & Digital Exit Tickets */}
      <DriverWalletPanel token={token} />

      {/* Intercity Cargo & Parcel Deliveries Assigned to Driver */}
      <LogisticsWorkspace
        mode="driver"
        user={user}
        token={token}
        t={t}
        onOpenParcelTracker={onOpenParcelTracker}
        onRefreshParent={() => {
          loadWorkspace();
          onRefreshPublic();
        }}
      />

      {/* QR Boarding Camera/Code Scanner Modal */}
      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        token={token}
        scheduleId={activeTrip?.id}
        onVerified={(_tkt, msg) => {
          setFeedback(msg);
          loadWorkspace();
          onRefreshPublic();
        }}
      />
    </div>
  );
};
