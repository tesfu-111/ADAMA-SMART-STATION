import { AlertOctagon, CheckCircle2, MessageSquare, ShieldAlert, WifiOff, X } from 'lucide-react';
import React, { useState } from 'react';
import { apiRequest } from '../lib/api';
import { buildSmsHref, enqueueOfflineSos, formatEmergencySmsText } from '../lib/offlineSos';
import type { DriverEmergencyAlert, SOSIncidentType, UserAccount } from '../types';

interface PassengerSosModalProps {
  open: boolean;
  onClose: () => void;
  user: UserAccount | null;
  token: string | null;
  smsGatewayPhone: string;
  onQueueUpdated: () => void;
}

const PASSENGER_INCIDENTS: SOSIncidentType[] = [
  'Robbery or theft on the road',
  'Assault or physical attack',
  'Threats or intimidation',
  'Passenger or cargo theft',
  'Roadside emergency',
  'Other urgent safety incident',
];

export const PassengerSosModal: React.FC<PassengerSosModalProps> = ({
  open,
  onClose,
  user,
  token,
  smsGatewayPhone,
  onQueueUpdated,
}) => {
  const [incidentType, setIncidentType] = useState<SOSIncidentType>('Robbery or theft on the road');
  const [reporterName, setReporterName] = useState(user?.fullName || '');
  const [reporterPhone, setReporterPhone] = useState(user?.phone || '+251 9');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [gateNumber, setGateNumber] = useState('');
  const [description, setDescription] = useState('');
  const [simulateOffline, setSimulateOffline] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentAlert, setSentAlert] = useState<DriverEmergencyAlert | null>(null);
  const [offlineSaved, setOfflineSaved] = useState<{ localId: string; smsText: string } | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSentAlert(null);
    setOfflineSaved(null);
    setSubmitting(true);

    // Attempt quick geolocation capture without blocking SOS
    let coords: { lat: number; lng: number } | undefined;
    if (navigator.geolocation) {
      coords = await new Promise((resolve) => {
        const timer = setTimeout(() => resolve(undefined), 1500);
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            clearTimeout(timer);
            resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          },
          () => {
            clearTimeout(timer);
            resolve(undefined);
          },
          { timeout: 1400 }
        );
      });
    }

    const payload = {
      incidentType,
      description: description.trim() || undefined,
      reporterName: reporterName.trim() || user?.fullName || 'Passenger Caller',
      reporterPhone: reporterPhone.trim() || user?.phone || '',
      vehicleRegNumber: vehiclePlate.trim() || undefined,
      gateNumber: gateNumber.trim() || undefined,
      lat: coords?.lat,
      lng: coords?.lng,
    };

    const smsText = formatEmergencySmsText({
      callerRole: 'Passenger',
      name: payload.reporterName,
      phone: payload.reporterPhone || 'NoPhone',
      incidentType,
      vehiclePlate: payload.vehicleRegNumber,
      routeOrGate: payload.gateNumber ? `Gate ${payload.gateNumber}` : 'Adama Smart Station',
      lat: coords?.lat,
      lng: coords?.lng,
      description: payload.description,
    });

    const isOffline = simulateOffline || (typeof navigator !== 'undefined' && navigator.onLine === false);
    if (isOffline) {
      const queued = enqueueOfflineSos('/api/sos/passenger', { ...payload, submittedVia: 'offline_retry' }, smsText);
      setOfflineSaved({ localId: queued.localId, smsText });
      onQueueUpdated();
      setSubmitting(false);
      return;
    }

    try {
      const res = await apiRequest<{ alert: DriverEmergencyAlert }>('/api/sos/passenger', {
        method: 'POST',
        token,
        body: payload,
      });
      setSentAlert(res.alert);
      setDescription('');
    } catch (err) {
      // If network error occurred (not validation error), queue locally for automatic retry
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('Failed to fetch') || msg.includes('NetworkError')) {
        const queued = enqueueOfflineSos('/api/sos/passenger', { ...payload, submittedVia: 'offline_retry' }, smsText);
        setOfflineSaved({ localId: queued.localId, smsText });
        onQueueUpdated();
      } else {
        setError(msg || 'Could not dispatch emergency report.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <div className="bg-white border border-red-300 rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="bg-red-700 text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertOctagon className="w-5 h-5" />
            <div>
              <h2 className="text-base font-bold">Passenger Emergency SOS</h2>
              <p className="text-[11px] text-red-100">Direct alert to Adama City Police &amp; Station Security</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close passenger SOS"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-white/90 hover:bg-white/15 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {sentAlert && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-[#065F46] space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-sm">
                <CheckCircle2 className="w-4 h-4" />
                <span>Emergency Dispatched — {sentAlert.caseNumber}</span>
              </div>
              <p>City Police and the Station Emergency Desk have received your alert with your callback number.</p>
            </div>
          )}

          {offlineSaved && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-2.5">
              <div className="flex items-center gap-2 font-bold text-sm">
                <WifiOff className="w-4 h-4 text-[#B45309]" />
                <span>Saved Locally ({offlineSaved.localId}) — Auto-Retry Armed</span>
              </div>
              <p>
                Internet is unavailable. Your emergency alert is saved on this device and will send automatically the moment connectivity returns.
              </p>
              <div className="p-2.5 rounded bg-white border border-amber-200 font-mono text-[11px] break-words">
                {offlineSaved.smsText}
              </div>
              <a
                href={buildSmsHref(smsGatewayPhone, offlineSaved.smsText)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white font-semibold rounded-lg"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Send via SMS Fallback ({smsGatewayPhone})</span>
              </a>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-900 mb-1.5">Emergency Type</label>
              <div className="grid grid-cols-1 gap-1.5">
                {PASSENGER_INCIDENTS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setIncidentType(item)}
                    className={`min-h-[42px] px-3.5 py-2 text-left text-xs font-semibold rounded-lg border cursor-pointer ${
                      incidentType === item
                        ? 'bg-red-50 border-red-600 text-red-900 ring-1 ring-red-600'
                        : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Your Name</label>
                <input
                  type="text"
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Callback Phone *</label>
                <input
                  type="tel"
                  required
                  value={reporterPhone}
                  onChange={(e) => setReporterPhone(e.target.value)}
                  placeholder="+251 911 ..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Bus Plate (If on a bus)</label>
                <input
                  type="text"
                  value={vehiclePlate}
                  onChange={(e) => setVehiclePlate(e.target.value)}
                  placeholder="OR-3-..."
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Gate / Area (If in station)</label>
                <input
                  type="text"
                  value={gateNumber}
                  onChange={(e) => setGateNumber(e.target.value)}
                  placeholder="G1 / Waiting Hall"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Details (Optional)</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief details if safe to type..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={simulateOffline}
                onChange={(e) => setSimulateOffline(e.target.checked)}
                className="w-4 h-4 accent-amber-600"
              />
              <span>Test offline mode (save locally &amp; trigger SMS fallback)</span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] bg-red-700 hover:bg-red-800 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <ShieldAlert className="w-4 h-4" />
              <span>{submitting ? 'Sending...' : 'Send Emergency SOS Now'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
