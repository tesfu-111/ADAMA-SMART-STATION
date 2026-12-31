import {
  Bus,
  CheckCircle2,
  Search,
  ShieldAlert,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import type { TranslationBundle } from '../i18n/translations';
import { apiRequest, type CapacityInfo, formatTimeEAT, type PassengerReport } from '../lib/api';
import type { Driver, ReportStatus, UserAccount, Vehicle } from '../types';
import { PoliceRoadCheckPanel } from './PoliceRoadCheckPanel';
import { StatusText } from './StatusText';

interface FleetMonitorItem {
  scheduleId: string;
  routeName: string;
  vehicleRegNumber: string;
  vehicleVerification: string;
  insuranceExpiry: string;
  driverName: string;
  driverLicense: string;
  driverVerification: string;
  companyName: string;
  gateNumber: string;
  status: string;
  departureTime: string;
  gps?: { lat: number; lng: number; speedKmh: number; updatedAt: string };
  capacityInfo: CapacityInfo;
}

interface PoliceDashboardProps {
  user: UserAccount;
  token: string;
  t: TranslationBundle;
}

export const PoliceDashboard: React.FC<PoliceDashboardProps> = ({ user, token, t }) => {
  const isCityPolice = user.role === 'city_police' || user.role === 'super_admin';
  const [reports, setReports] = useState<PassengerReport[]>([]);
  const [fleetTrips, setFleetTrips] = useState<FleetMonitorItem[]>([]);
  const [fleetFilter, setFleetFilter] = useState<'all' | 'transit' | 'delayed' | 'flagged'>('all');
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupVehicles, setLookupVehicles] = useState<(Vehicle & { company?: string; driver?: Driver })[]>([]);
  const [lookupDrivers, setLookupDrivers] = useState<Driver[]>([]);
  const [reportNotes, setReportNotes] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadPoliceData = useCallback(async () => {
    try {
      const [repRes, fleetRes] = await Promise.all([
        apiRequest<{ reports: PassengerReport[] }>('/api/reports', { token }),
        apiRequest<{ fleetTrips: FleetMonitorItem[] }>('/api/police/fleet-monitor', { token }),
      ]);
      setReports(repRes.reports);
      setFleetTrips(fleetRes.fleetTrips);
      const lkp = await apiRequest<{
        vehicles: (Vehicle & { company?: string; driver?: Driver })[];
        drivers: Driver[];
      }>(`/api/police/lookup?q=${encodeURIComponent(lookupQuery)}`, { token });
      setLookupVehicles(lkp.vehicles);
      setLookupDrivers(lkp.drivers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load police records.');
    }
  }, [token, lookupQuery]);

  useEffect(() => {
    loadPoliceData();
    const timer = setInterval(loadPoliceData, 15_000);
    return () => clearInterval(timer);
  }, [loadPoliceData]);

  async function handleReportUpdate(reportId: string, status: ReportStatus, verifiedByPolice?: boolean) {
    setError(null);
    try {
      await apiRequest(`/api/reports/${reportId}`, {
        method: 'PATCH',
        token,
        body: {
          status,
          verifiedByPolice,
          note: reportNotes[reportId] || undefined,
          assignedTo: user.fullName,
        },
      });
      setReportNotes((prev) => ({ ...prev, [reportId]: '' }));
      setFeedback('Investigation record updated.');
      loadPoliceData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Report update failed.');
    }
  }

  const filteredFleet = fleetTrips.filter((f) => {
    if (fleetFilter === 'transit') return f.status === 'In Transit' || f.status === 'Departed';
    if (fleetFilter === 'delayed') return f.status === 'Delayed';
    if (fleetFilter === 'flagged') {
      return f.vehicleVerification !== 'Verified' || f.driverVerification !== 'Verified';
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="text-xs font-semibold text-[#065F46]">
            {isCityPolice ? 'ADAMA CITY POLICE COMMAND' : 'ADAMA TRAFFIC POLICE ENFORCEMENT'}
          </span>
          <h2 className="text-xl font-bold text-slate-900">
            {isCityPolice ? 'Adama City Police Operations & Investigation Inbox' : 'Traffic Police Tariff, Fleet & Vehicle Verification Console'}
          </h2>
          <p className="text-xs text-slate-500">
            Authorized Officer: {user.fullName} · All case views and status changes are recorded in the audit log.
          </p>
        </div>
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

      {/* Road Check: Exit Ticket QR Verification */}
      <PoliceRoadCheckPanel token={token} />

      {/* LIVE REGISTERED FLEET & ACTIVE TRIP COMPLIANCE MONITOR */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Bus className="w-4 h-4 text-[#065F46]" />
              <span>Live Registered Fleet &amp; Active Trip Monitor</span>
            </h3>
            <p className="text-xs text-slate-500">
              Monitor dispatched buses, driver licenses, insurance validity, verified boarding loads, and GPS telemetry.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'All Trips'],
                ['transit', 'In Transit'],
                ['delayed', 'Delayed'],
                ['flagged', 'Compliance Flagged'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFleetFilter(k)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                  fleetFilter === k
                    ? 'bg-[#4FB3DA] text-[#0F2342] border-[#4FB3DA]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-4">Plate &amp; Operator</th>
                <th className="py-2.5 px-3">Driver &amp; License</th>
                <th className="py-2.5 px-3">Route &amp; Gate</th>
                <th className="py-2.5 px-3">Load / Capacity</th>
                <th className="py-2.5 px-3">GPS Coordinates</th>
                <th className="py-2.5 pl-3 text-right">Trip Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {filteredFleet.map((item) => (
                <tr key={item.scheduleId}>
                  <td className="py-3 pr-4">
                    <span className="font-mono font-bold text-slate-900 block">{item.vehicleRegNumber}</span>
                    <span className="text-slate-500">{item.companyName} · Ins {item.insuranceExpiry}</span>
                  </td>
                  <td className="py-3 px-3">
                    <span className="font-semibold text-slate-800 block">{item.driverName}</span>
                    <span className="font-mono text-slate-500">{item.driverLicense}</span>
                  </td>
                  <td className="py-3 px-3">
                    <span className="font-medium text-slate-900 block">{item.routeName}</span>
                    <span className="text-slate-500">Gate {item.gateNumber} · {formatTimeEAT(item.departureTime)}</span>
                  </td>
                  <td className="py-3 px-3">
                    <span className="font-semibold text-slate-800 block">{item.capacityInfo.capacityState}</span>
                    <span className="text-slate-500">{item.capacityInfo.boardedCount} boarded · {item.capacityInfo.seatsRemaining} open</span>
                  </td>
                  <td className="py-3 px-3 font-mono text-slate-600">
                    {item.gps ? (
                      <span>{item.gps.lat.toFixed(4)}, {item.gps.lng.toFixed(4)} ({item.gps.speedKmh} km/h)</span>
                    ) : (
                      <span className="text-slate-400">At terminal</span>
                    )}
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <StatusText status={item.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ORDINARY REPORTS (Stolen Vehicle for City Police / Tariff Violations for Traffic Police) */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#B45309]" />
            <span>{isCityPolice ? 'Stolen Vehicle & Safety Reports' : 'Tariff Violations & Traffic Reports'}</span>
          </h3>
          <div className="space-y-3">
            {reports
              .filter((r) => (isCityPolice ? r.type === 'stolen_vehicle' || r.type === 'station_incident' : r.type === 'tariff_violation' || r.type === 'station_incident'))
              .map((rep) => (
                <div key={rep.id} className="p-4 rounded-xl border border-slate-200 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900">{rep.referenceCode}</span>
                      <span className="text-xs text-slate-500">· {rep.type.replace('_', ' ')}</span>
                      {!rep.verifiedByPolice && rep.type === 'stolen_vehicle' && (
                        <span className="text-[11px] font-semibold text-[#B45309]">· Unverified until police review</span>
                      )}
                    </div>
                    <StatusText status={rep.status} />
                  </div>
                  <p className="text-xs text-slate-800">{rep.description}</p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    Plate: {rep.vehicleRegNumber || 'N/A'} · Reporter: {rep.reporterName} ({rep.reporterContact})
                    {rep.chargedFareEtb ? ` · Charged ${rep.chargedFareEtb} vs Official ${rep.expectedFareEtb} ETB` : ''}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <input
                      type="text"
                      value={reportNotes[rep.id] || ''}
                      onChange={(e) => setReportNotes((prev) => ({ ...prev, [rep.id]: e.target.value }))}
                      placeholder="Investigation note..."
                      className="flex-1 min-w-[180px] px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => handleReportUpdate(rep.id, 'Verified', true)}
                      className="px-3 py-1.5 text-xs font-semibold bg-[#4FB3DA] text-[#0F2342] rounded-lg cursor-pointer"
                    >
                      Verify
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReportUpdate(rep.id, 'Investigating', true)}
                      className="px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-lg cursor-pointer"
                    >
                      Investigate
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReportUpdate(rep.id, 'Resolved', rep.verifiedByPolice)}
                      className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg cursor-pointer"
                    >
                      Resolve
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>

        {/* Authorized Vehicle & Driver Lookup */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="text-base font-bold text-slate-900">Authorized Vehicle &amp; Driver Lookup</h3>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder="Search plate (OR-3-...) or license..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
            {lookupVehicles.map((v) => (
              <div key={v.id} className="py-3 space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-slate-900">{v.registrationNumber}</span>
                  <StatusText status={v.verificationStatus} />
                </div>
                <p className="text-slate-600">{v.model} · {v.company}</p>
                <p className="text-slate-500">
                  Driver: {v.driver?.fullName || 'Unassigned'} · Insurance: {v.insurancePolicy} (Exp {v.insuranceExpiry})
                </p>
              </div>
            ))}
            {lookupDrivers.map((d) => (
              <div key={d.id} className="py-3 space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">{d.fullName}</span>
                  <StatusText status={d.verificationStatus} />
                </div>
                <p className="font-mono text-slate-600">License {d.licenseNumber} · Exp {d.licenseExpiry}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
