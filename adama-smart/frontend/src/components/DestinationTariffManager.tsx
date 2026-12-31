import {
  CheckCircle2,
  Compass,
  Edit3,
  History,
  MapPin,
  Navigation,
  Power,
  Receipt,
  Route as RouteIcon,
  Search,
  ShieldCheck,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  apiRequest,
  type DestinationTariffOverviewBundle,
  formatDateTimeEAT,
  type RoadDistanceCalculationResult,
  type TariffServiceType,
} from '../lib/api';
import type { Route, Tariff, VehicleLevel } from '../types';
import { StatusText } from './StatusText';

interface DestinationTariffManagerProps {
  token: string;
  canManage: boolean;
  initialTab?: 'destinations' | 'distances' | 'tariffs' | 'history';
  onRefreshPublic?: () => void;
}

const VEHICLE_CATEGORIES = ['Minibus', 'Mid-Bus', 'Coach Bus', 'Express Coach'] as const;
const MINIBUS_LEVELS: readonly VehicleLevel[] = [1, 2, 3];
const SERVICE_TYPES: TariffServiceType[] = ['Standard', 'Express', 'VIP', 'Short-Distance Shuttle'];
const ETHIOPIAN_REGIONS = [
  'Oromia',
  'Addis Ababa',
  'Sidama',
  'Central Ethiopia',
  'South Ethiopia',
  'Harari',
  'Dire Dawa',
  'Amhara',
  'Afar',
  'Somali',
];

export const DestinationTariffManager: React.FC<DestinationTariffManagerProps> = ({
  token,
  canManage,
  initialTab = 'destinations',
  onRefreshPublic,
}) => {
  const [activeTab, setActiveTab] = useState<'destinations' | 'distances' | 'tariffs' | 'history'>(initialTab);
  const [overview, setOverview] = useState<DestinationTariffOverviewBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filters
  const [destSearch, setDestSearch] = useState('');
  const [destStatusFilter, setDestStatusFilter] = useState<'All' | 'Active' | 'Suspended'>('All');
  const [tariffRouteFilter, setTariffRouteFilter] = useState('All');
  const [tariffCategoryFilter, setTariffCategoryFilter] = useState('All');
  const [tariffLevelFilter, setTariffLevelFilter] = useState<'All' | '1' | '2' | '3'>('All');

  // Destination Add/Edit form
  const [editingRouteId, setEditingRouteId] = useState<string | null>(null);
  const [destForm, setDestForm] = useState({
    startingStation: 'Adama Smart Station',
    origin: 'Adama',
    destination: '',
    region: 'Oromia',
    zone: '',
    routeDescription: '',
    intermediateStops: '',
    distanceKm: 90,
    estimatedDurationMin: 95,
    distanceSource: 'Ethiopian Roads Authority (ERA) Corridor Survey',
    distanceVerified: true,
    distanceNotes: '',
    lat: '',
    lng: '',
    status: 'Active' as 'Active' | 'Suspended',
    initialFareEtb: '',
    initialVehicleType: 'Minibus',
    initialVehicleLevel: 1 as VehicleLevel,
    initialServiceType: 'Standard' as TariffServiceType,
    initialAuthorityRef: 'OTB-DIR-2026-22',
  });
  const [calculatingDistance, setCalculatingDistance] = useState(false);
  const [calcPreview, setCalcPreview] = useState<RoadDistanceCalculationResult | null>(null);

  // Inline road distance verification editor
  const [editingDistRouteId, setEditingDistRouteId] = useState<string | null>(null);
  const [distEditForm, setDistEditForm] = useState({
    distanceKm: 0,
    estimatedDurationMin: 0,
    distanceSource: '',
    distanceVerified: true,
    distanceNotes: '',
  });
  const [expandedDistHistoryId, setExpandedDistHistoryId] = useState<string | null>(null);

  // Official Tariff form
  const [trfForm, setTrfForm] = useState({
    routeId: '',
    vehicleType: 'Minibus',
    vehicleLevel: 1 as VehicleLevel,
    serviceType: 'Standard' as TariffServiceType,
    officialFareEtb: '',
    effectiveDate: new Date().toISOString().slice(0, 10),
    authorityRef: 'OTB-DIR-2026-24',
    notes: '',
    syncSchedules: true,
  });
  const [expandedTariffId, setExpandedTariffId] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const loadData = useCallback(async () => {
    try {
      const res = await apiRequest<DestinationTariffOverviewBundle>('/api/admin/destinations-tariffs/overview', { token });
      setOverview(res);
      setTrfForm((prev) => {
        if (prev.routeId) return prev;
        const firstActive = res.destinations.find((d) => d.status === 'Active') || res.destinations[0];
        return firstActive ? { ...prev, routeId: firstActive.id } : prev;
      });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load destinations and official tariffs.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCalculateRoadDistance(targetDest?: string, applyToDistanceEdit?: Route) {
    const destName = (targetDest || destForm.destination).trim();
    if (!destName) {
      setError('Enter a destination city name first to calculate actual road route distance.');
      return;
    }
    setCalculatingDistance(true);
    setError(null);
    setFeedback(null);
    try {
      const result = await apiRequest<RoadDistanceCalculationResult>('/api/admin/destinations/calculate-distance', {
        method: 'POST',
        token,
        body: {
          destination: destName,
          lat: !applyToDistanceEdit && destForm.lat ? Number(destForm.lat) : applyToDistanceEdit?.lat,
          lng: !applyToDistanceEdit && destForm.lng ? Number(destForm.lng) : applyToDistanceEdit?.lng,
        },
      });
      if (applyToDistanceEdit) {
        setEditingDistRouteId(applyToDistanceEdit.id);
        setDistEditForm({
          distanceKm: result.distanceKm,
          estimatedDurationMin: result.estimatedDurationMin,
          distanceSource: result.source,
          distanceVerified: true,
          distanceNotes: result.notes || `Calculated via ${result.source}`,
        });
        setFeedback(`Live road distance calculated for ${applyToDistanceEdit.destination}: ${result.distanceKm} km (${result.source}). Review and click Save Verified Distance.`);
      } else {
        setCalcPreview(result);
        setDestForm((prev) => ({
          ...prev,
          distanceKm: result.distanceKm,
          estimatedDurationMin: result.estimatedDurationMin,
          distanceSource: result.source,
          distanceVerified: true,
          distanceNotes: result.notes || prev.distanceNotes,
          routeDescription: prev.routeDescription || result.notes || '',
          lat: result.lat !== undefined ? String(result.lat) : prev.lat,
          lng: result.lng !== undefined ? String(result.lng) : prev.lng,
        }));
        setFeedback(`Calculated actual road route from Adama Smart Station to ${destName}: ${result.distanceKm} km (${result.estimatedDurationMin} min via ${result.source}).`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to calculate road route distance.');
    } finally {
      setCalculatingDistance(false);
    }
  }

  function resetDestForm() {
    setEditingRouteId(null);
    setCalcPreview(null);
    setDestForm({
      startingStation: 'Adama Smart Station',
      origin: 'Adama',
      destination: '',
      region: 'Oromia',
      zone: '',
      routeDescription: '',
      intermediateStops: '',
      distanceKm: 90,
      estimatedDurationMin: 95,
      distanceSource: 'Ethiopian Roads Authority (ERA) Corridor Survey',
      distanceVerified: true,
      distanceNotes: '',
      lat: '',
      lng: '',
      status: 'Active',
      initialFareEtb: '',
      initialVehicleType: 'Minibus',
      initialVehicleLevel: 1,
      initialServiceType: 'Standard',
      initialAuthorityRef: 'OTB-DIR-2026-22',
    });
  }

  function startEditRoute(rt: Route) {
    setEditingRouteId(rt.id);
    setCalcPreview(null);
    setDestForm({
      startingStation: rt.startingStation || 'Adama Smart Station',
      origin: rt.origin || 'Adama',
      destination: rt.destination,
      region: rt.region || 'Oromia',
      zone: rt.zone || rt.destination,
      routeDescription: rt.routeDescription || '',
      intermediateStops: rt.intermediateStops.join(', '),
      distanceKm: rt.distanceKm,
      estimatedDurationMin: rt.estimatedDurationMin,
      distanceSource: rt.distanceSource || 'Ethiopian Roads Authority (ERA) Corridor Survey',
      distanceVerified: rt.distanceVerified ?? true,
      distanceNotes: '',
      lat: rt.lat !== undefined ? String(rt.lat) : '',
      lng: rt.lng !== undefined ? String(rt.lng) : '',
      status: rt.status,
      initialFareEtb: '',
      initialVehicleType: 'Minibus',
      initialVehicleLevel: 1,
      initialServiceType: 'Standard',
      initialAuthorityRef: 'OTB-DIR-2026-22',
    });
    setActiveTab('destinations');
  }

  async function handleSaveDestination(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      if (editingRouteId) {
        await apiRequest(`/api/admin/routes/${editingRouteId}`, {
          method: 'PATCH',
          token,
          body: {
            startingStation: destForm.startingStation,
            origin: destForm.origin,
            destination: destForm.destination,
            region: destForm.region,
            zone: destForm.zone || destForm.destination,
            routeDescription: destForm.routeDescription,
            intermediateStops: destForm.intermediateStops,
            distanceKm: Number(destForm.distanceKm),
            estimatedDurationMin: Number(destForm.estimatedDurationMin),
            distanceSource: destForm.distanceSource,
            distanceVerified: destForm.distanceVerified,
            distanceNotes: destForm.distanceNotes || undefined,
            lat: destForm.lat ? Number(destForm.lat) : undefined,
            lng: destForm.lng ? Number(destForm.lng) : undefined,
            status: destForm.status,
          },
        });
        setFeedback(`Updated destination "${destForm.destination}" (${destForm.distanceKm} km) and synced fleet route records.`);
      } else {
        await apiRequest('/api/admin/routes', {
          method: 'POST',
          token,
          body: {
            startingStation: destForm.startingStation,
            origin: destForm.origin,
            destination: destForm.destination,
            region: destForm.region,
            zone: destForm.zone || destForm.destination,
            routeDescription: destForm.routeDescription,
            intermediateStops: destForm.intermediateStops,
            distanceKm: Number(destForm.distanceKm),
            estimatedDurationMin: Number(destForm.estimatedDurationMin),
            distanceSource: destForm.distanceSource,
            distanceVerified: destForm.distanceVerified,
            distanceNotes: destForm.distanceNotes || undefined,
            lat: destForm.lat ? Number(destForm.lat) : undefined,
            lng: destForm.lng ? Number(destForm.lng) : undefined,
            status: destForm.status,
            initialFareEtb: destForm.initialFareEtb ? Number(destForm.initialFareEtb) : undefined,
            vehicleType: destForm.initialVehicleType,
            vehicleLevel: destForm.initialVehicleType === 'Minibus' ? destForm.initialVehicleLevel : undefined,
            serviceType: destForm.initialServiceType,
            authorityRef: destForm.initialAuthorityRef,
          },
        });
        setFeedback(`Registered destination "${destForm.destination}" (${destForm.distanceKm} km road distance).`);
      }
      resetDestForm();
      await loadData();
      onRefreshPublic?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save destination.');
    }
  }

  async function handleToggleDestinationStatus(rt: Route) {
    setError(null);
    setFeedback(null);
    const nextStatus = rt.status === 'Active' ? 'Suspended' : 'Active';
    try {
      await apiRequest(`/api/admin/routes/${rt.id}`, {
        method: 'PATCH',
        token,
        body: { status: nextStatus },
      });
      setFeedback(`Destination ${rt.destination} (${rt.destinationId || rt.id}) is now ${nextStatus === 'Active' ? 'Active' : 'Deactivated'}.`);
      await loadData();
      onRefreshPublic?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update destination status.');
    }
  }

  async function handleSaveVerifiedDistance(routeId: string) {
    setError(null);
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/routes/${routeId}`, {
        method: 'PATCH',
        token,
        body: {
          distanceKm: Number(distEditForm.distanceKm),
          estimatedDurationMin: Number(distEditForm.estimatedDurationMin) || undefined,
          distanceSource: distEditForm.distanceSource,
          distanceVerified: distEditForm.distanceVerified,
          distanceNotes: distEditForm.distanceNotes,
        },
      });
      setEditingDistRouteId(null);
      setFeedback('Road distance verified and recorded with update history.');
      await loadData();
      onRefreshPublic?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update road distance.');
    }
  }

  async function handleSaveTariff(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ tariff: Tariff; syncedSchedulesCount?: number }>('/api/admin/tariffs', {
        method: 'POST',
        token,
        body: {
          routeId: trfForm.routeId,
          vehicleType: trfForm.vehicleType,
          vehicleLevel: trfForm.vehicleType === 'Minibus' ? trfForm.vehicleLevel : undefined,
          serviceType: trfForm.serviceType,
          officialFareEtb: Number(trfForm.officialFareEtb),
          effectiveDate: trfForm.effectiveDate,
          authorityRef: trfForm.authorityRef,
          notes: trfForm.notes,
          syncSchedules: trfForm.syncSchedules,
        },
      });
      const levelText = res.tariff.vehicleLevel ? ` · Level ${res.tariff.vehicleLevel}` : '';
      setFeedback(
        `Official tariff set to ${res.tariff.officialFareEtb} ETB (${res.tariff.vehicleType}${levelText} · ${res.tariff.serviceType || 'Standard'}).${
          res.syncedSchedulesCount ? ` Synced ${res.syncedSchedulesCount} upcoming departure(s).` : ''
        }`
      );
      setTrfForm((prev) => ({ ...prev, officialFareEtb: '', notes: '' }));
      await loadData();
      onRefreshPublic?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save official tariff.');
    }
  }

  const destinations = overview?.destinations || [];
  const tariffs = overview?.tariffs || [];
  const fareHistory = overview?.fareHistory || [];
  const vehicles = overview?.vehicles || [];
  const schedules = overview?.schedules || [];
  const fareComplaints = overview?.fareComplaints || [];

  const filteredDestinations = useMemo(() => {
    const q = destSearch.trim().toLowerCase();
    return destinations.filter((rt) => {
      if (destStatusFilter !== 'All' && rt.status !== destStatusFilter) return false;
      if (!q) return true;
      return (
        rt.destination.toLowerCase().includes(q) ||
        (rt.destinationId || '').toLowerCase().includes(q) ||
        (rt.region || '').toLowerCase().includes(q) ||
        (rt.zone || '').toLowerCase().includes(q) ||
        rt.intermediateStops.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [destinations, destSearch, destStatusFilter]);

  const filteredTariffs = useMemo(() => {
    return tariffs.filter((t) => {
      if (tariffRouteFilter !== 'All' && t.routeId !== tariffRouteFilter) return false;
      if (tariffCategoryFilter !== 'All' && t.vehicleType !== tariffCategoryFilter) return false;
      if (tariffLevelFilter !== 'All' && String(t.vehicleLevel || '') !== tariffLevelFilter) return false;
      return true;
    });
  }, [tariffs, tariffRouteFilter, tariffCategoryFilter, tariffLevelFilter]);

  const matchedExistingTariff = useMemo(() => {
    if (!trfForm.routeId) return undefined;
    return tariffs.find(
      (t) =>
        t.routeId === trfForm.routeId &&
        t.vehicleType === trfForm.vehicleType &&
        (trfForm.vehicleType !== 'Minibus' || t.vehicleLevel === trfForm.vehicleLevel) &&
        (t.serviceType || 'Standard') === trfForm.serviceType
    );
  }, [tariffs, trfForm.routeId, trfForm.vehicleType, trfForm.vehicleLevel, trfForm.serviceType]);

  const allDistanceHistory = useMemo(() => {
    const entries: Array<{
      destinationId: string;
      destination: string;
      distanceKm: number;
      source: string;
      updatedBy: string;
      updatedAt: string;
      notes?: string;
    }> = [];
    destinations.forEach((rt) => {
      (rt.distanceHistory || []).forEach((h) => {
        entries.push({
          destinationId: rt.destinationId || rt.id,
          destination: rt.destination,
          distanceKm: h.distanceKm,
          source: h.source,
          updatedBy: h.updatedBy,
          updatedAt: h.updatedAt,
          notes: h.notes,
        });
      });
    });
    return entries.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [destinations]);

  const activeDestinationsCount = destinations.filter((d) => d.status === 'Active').length;
  const suspendedDestinationsCount = destinations.filter((d) => d.status !== 'Active').length;
  const verifiedDistancesCount = destinations.filter((d) => d.distanceVerified).length;
  const openComplaintsCount = fareComplaints.filter((c) => c.status !== 'Resolved' && c.status !== 'Rejected').length;

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-xs text-slate-500">
        Loading destination corridors, road distances, and official passenger tariffs...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 tabular-nums">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <span className="text-[11px] font-medium text-slate-500 block">Active Destinations</span>
          <span className="font-mono text-2xl font-bold text-[#065F46]">{activeDestinationsCount}</span>
          <span className="text-[11px] text-slate-500 block">From Adama Smart Station</span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <span className="text-[11px] font-medium text-slate-500 block">Deactivated Routes</span>
          <span className="font-mono text-2xl font-bold text-slate-800">{suspendedDestinationsCount}</span>
          <span className="text-[11px] text-slate-500 block">Hidden from public booking</span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <span className="text-[11px] font-medium text-slate-500 block">Verified Road Distances</span>
          <span className="font-mono text-2xl font-bold text-slate-900">
            {verifiedDistancesCount}/{destinations.length}
          </span>
          <span className="text-[11px] text-slate-500 block">Actual road routes (KM)</span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <span className="text-[11px] font-medium text-slate-500 block">Official Tariffs</span>
          <span className="font-mono text-2xl font-bold text-[#065F46]">{tariffs.length}</span>
          <span className="text-[11px] text-slate-500 block">Approved ETB fares</span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <span className="text-[11px] font-medium text-slate-500 block">Open Fare Complaints</span>
          <span className={`font-mono text-2xl font-bold ${openComplaintsCount > 0 ? 'text-[#B45309]' : 'text-slate-900'}`}>
            {openComplaintsCount}
          </span>
          <span className="text-[11px] text-slate-500 block">Overcharge reports to Police</span>
        </div>
      </div>

      {/* Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 border border-slate-200 rounded-xl">
          {[
            { id: 'destinations', label: 'Destinations & Routes', icon: <RouteIcon className="w-3.5 h-3.5" /> },
            { id: 'distances', label: 'Road Distance Verification', icon: <Navigation className="w-3.5 h-3.5" /> },
            { id: 'tariffs', label: 'Official Passenger Tariffs', icon: <Receipt className="w-3.5 h-3.5" /> },
            { id: 'history', label: 'Tariff & Distance History', icon: <History className="w-3.5 h-3.5" /> },
          ].map((tabItem) => (
            <button
              key={tabItem.id}
              type="button"
              onClick={() => setActiveTab(tabItem.id as typeof activeTab)}
              className={`px-3 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                activeTab === tabItem.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tabItem.icon}
              <span>{tabItem.label}</span>
            </button>
          ))}
        </div>

        {!canManage && (
          <div className="px-3 py-2 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-700">
            Read-only view — only authorized Station Administrators may modify destinations, road distances, or official ETB tariffs.
          </div>
        )}
      </div>

      {feedback && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-[#065F46]">
          {feedback}
        </div>
      )}
      {error && (
        <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* TAB 1: DESTINATIONS & ROUTES */}
      {activeTab === 'destinations' && (
        <div className="space-y-5">
          {canManage && (
            <form onSubmit={handleSaveDestination} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {editingRouteId ? 'Edit Destination & Route Corridor' : 'Register New Destination from Adama Smart Station'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Each destination receives a unique Destination ID, verified driving road distance (KM), intermediate stops, and official starting tariff.
                  </p>
                </div>
                {editingRouteId && (
                  <button
                    type="button"
                    onClick={resetDestForm}
                    className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Starting Station</label>
                  <input
                    required
                    value={destForm.startingStation}
                    onChange={(e) => setDestForm({ ...destForm, startingStation: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Destination City / Town</label>
                  <div className="flex gap-1.5">
                    <input
                      required
                      placeholder="e.g. Dire Dawa"
                      value={destForm.destination}
                      onChange={(e) => setDestForm({ ...destForm, destination: e.target.value })}
                      className="flex-1 min-w-0 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      disabled={calculatingDistance}
                      onClick={() => handleCalculateRoadDistance()}
                      title="Calculate actual driving road distance from Adama Smart Station"
                      className="px-2.5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      <span>{calculatingDistance ? 'Calculating...' : 'Road KM'}</span>
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Region</label>
                  <select
                    value={destForm.region}
                    onChange={(e) => setDestForm({ ...destForm, region: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {ETHIOPIAN_REGIONS.map((reg) => (
                      <option key={reg} value={reg}>{reg}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Administrative Zone</label>
                  <input
                    placeholder="e.g. East Shewa / Dire Dawa"
                    value={destForm.zone}
                    onChange={(e) => setDestForm({ ...destForm, zone: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Road Distance (KM)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    required
                    value={destForm.distanceKm}
                    onChange={(e) => setDestForm({ ...destForm, distanceKm: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Est. Travel Duration (Min)</label>
                  <input
                    type="number"
                    min="15"
                    required
                    value={destForm.estimatedDurationMin}
                    onChange={(e) => setDestForm({ ...destForm, estimatedDurationMin: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Distance Source</label>
                  <input
                    value={destForm.distanceSource}
                    onChange={(e) => setDestForm({ ...destForm, distanceSource: e.target.value })}
                    placeholder="OSRM / ERA Highway Survey"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Status</label>
                  <select
                    value={destForm.status}
                    onChange={(e) => setDestForm({ ...destForm, status: e.target.value as 'Active' | 'Suspended' })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Active">Active (Available for Trips &amp; Booking)</option>
                    <option value="Suspended">Deactivated / Suspended</option>
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Intermediate Stops (comma-separated)</label>
                  <input
                    placeholder="e.g. Welenchiti, Metehara, Awash"
                    value={destForm.intermediateStops}
                    onChange={(e) => setDestForm({ ...destForm, intermediateStops: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Highway Corridor / Route Description</label>
                  <input
                    placeholder="Main corridor description from Adama Smart Station..."
                    value={destForm.routeDescription}
                    onChange={(e) => setDestForm({ ...destForm, routeDescription: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {!editingRouteId && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600 block">
                    Optional Initial Official Passenger Tariff (ETB)
                  </span>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    <input
                      type="number"
                      min="1"
                      placeholder="Official Fare (ETB)"
                      value={destForm.initialFareEtb}
                      onChange={(e) => setDestForm({ ...destForm, initialFareEtb: e.target.value })}
                      className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
                    />
                    <select
                      value={destForm.initialVehicleType}
                      onChange={(e) => setDestForm({ ...destForm, initialVehicleType: e.target.value })}
                      className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {VEHICLE_CATEGORIES.map((vc) => (
                        <option key={vc} value={vc}>{vc}</option>
                      ))}
                    </select>
                    {destForm.initialVehicleType === 'Minibus' && (
                      <select
                        value={destForm.initialVehicleLevel}
                        onChange={(e) => setDestForm({ ...destForm, initialVehicleLevel: Number(e.target.value) as VehicleLevel })}
                        className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white font-semibold"
                      >
                        {MINIBUS_LEVELS.map((lvl) => (
                          <option key={lvl} value={lvl}>Level {lvl}</option>
                        ))}
                      </select>
                    )}
                    <select
                      value={destForm.initialServiceType}
                      onChange={(e) => setDestForm({ ...destForm, initialServiceType: e.target.value as TariffServiceType })}
                      className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {SERVICE_TYPES.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                    <input
                      placeholder="Authority Ref (e.g. OTB-DIR-2026-22)"
                      value={destForm.initialAuthorityRef}
                      onChange={(e) => setDestForm({ ...destForm, initialAuthorityRef: e.target.value })}
                      className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                </div>
              )}

              {calcPreview && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-[#065F46] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Actual road route verified: <strong>{calcPreview.distanceKm} km</strong> · ~{calcPreview.estimatedDurationMin} min ({calcPreview.source})
                  </span>
                  <span className="font-mono text-[11px]">
                    Method: {calcPreview.calculationMethod === 'osrm_driving_route' ? 'Live Driving Route' : 'ERA Highway Corridor'}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={destForm.distanceVerified}
                    onChange={(e) => setDestForm({ ...destForm, distanceVerified: e.target.checked })}
                    className="w-4 h-4 accent-[#065F46]"
                  />
                  <span>Mark road distance as officially verified by administration</span>
                </label>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                >
                  {editingRouteId ? 'Save Destination Changes' : 'Register Destination & Route'}
                </button>
              </div>
            </form>
          )}

          {/* Destination Search & Registry */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Registered Intercity Destinations ({filteredDestinations.length})</h3>
                <p className="text-xs text-slate-500">
                  Connected automatically to Vehicle Assignments, QR Gate Scanning, Schedules, and Passenger Fare Search.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={destSearch}
                    onChange={(e) => setDestSearch(e.target.value)}
                    placeholder="Filter ID, city, region, stop..."
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <select
                  value={destStatusFilter}
                  onChange={(e) => setDestStatusFilter(e.target.value as 'All' | 'Active' | 'Suspended')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="All">All Statuses</option>
                  <option value="Active">Active Only</option>
                  <option value="Suspended">Deactivated Only</option>
                </select>
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {filteredDestinations.map((rt) => {
                const routeTariffs = tariffs.filter((t) => t.routeId === rt.id);
                const routeVehicles = vehicles.filter(
                  (v) => v.assignedRouteId === rt.id || v.destination?.toLowerCase() === rt.destination.toLowerCase()
                );
                const routeSchedules = schedules.filter((s) => s.routeId === rt.id && s.status !== 'Cancelled');
                const minFare = routeTariffs.length ? Math.min(...routeTariffs.map((t) => t.officialFareEtb)) : null;

                return (
                  <div key={rt.id} className="py-4 first:pt-1 last:pb-1 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-[#065F46]">{rt.destinationId || rt.id}</span>
                        <span className="text-slate-300">·</span>
                        <span className="text-sm font-bold text-slate-900">{rt.name}</span>
                        <StatusText status={rt.status === 'Active' ? 'Active' : 'Suspended'} label={rt.status === 'Active' ? 'Active' : 'Deactivated'} />
                        {rt.distanceVerified && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#065F46]">
                            <ShieldCheck className="w-3.5 h-3.5" /> Verified Road KM
                          </span>
                        )}
                      </div>
                      <p className="text-slate-600">
                        Start: <strong className="text-slate-800">{rt.startingStation || 'Adama Smart Station'}</strong>
                        {' · '}
                        Region: <strong className="text-slate-800">{rt.region || 'Oromia'}</strong> ({rt.zone || rt.destination} Zone)
                        {' · '}
                        Stops: {rt.intermediateStops.length > 0 ? rt.intermediateStops.join(' · ') : 'Direct Express'}
                      </p>
                      {rt.routeDescription && <p className="text-slate-500">{rt.routeDescription}</p>}
                    </div>

                    <div className="flex flex-wrap items-center gap-4 shrink-0 tabular-nums">
                      <div className="text-left lg:text-right">
                        <span className="font-mono font-bold text-sm text-slate-900 block">
                          {rt.distanceKm} km · {rt.estimatedDurationMin} min
                        </span>
                        <span className="text-[11px] text-slate-500 block">
                          {routeVehicles.length} fleet · {routeSchedules.length} trips · {minFare !== null ? `from ${minFare} ETB` : 'No tariff yet'}
                        </span>
                      </div>
                      {canManage && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => startEditRoute(rt)}
                            className="px-2.5 py-1.5 border border-slate-300 hover:bg-slate-50 rounded-lg text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleDestinationStatus(rt)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                              rt.status === 'Active'
                                ? 'border border-amber-300 text-[#B45309] hover:bg-amber-50'
                                : 'bg-[#4FB3DA] text-[#0F2342] hover:bg-[#3A9BC2]'
                            }`}
                          >
                            <Power className="w-3.5 h-3.5" />
                            <span>{rt.status === 'Active' ? 'Deactivate' : 'Activate'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ROAD DISTANCE VERIFICATION */}
      {activeTab === 'distances' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">Actual Road Route Distance Management</h3>
            <p className="text-xs text-slate-500">
              Calculates driving road distances from Adama Smart Station (8.5400° N, 39.2700° E) via real highway routes — never straight-line approximations. Every verification saves date, source, and officer history.
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {destinations.map((rt) => {
              const isEditingThis = editingDistRouteId === rt.id;
              const isExpanded = expandedDistHistoryId === rt.id;
              return (
                <div key={rt.id} className="py-4 space-y-3 text-xs">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-[#065F46]">{rt.destinationId || rt.id}</span>
                        <span className="font-bold text-sm text-slate-900">Adama Smart Station → {rt.destination}</span>
                        {rt.distanceVerified ? (
                          <span className="inline-flex items-center gap-1 text-[#065F46] font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                          </span>
                        ) : (
                          <span className="text-[#B45309] font-semibold">Unverified</span>
                        )}
                      </div>
                      <p className="text-slate-600 tabular-nums">
                        Source: <strong className="text-slate-800">{rt.distanceSource || 'ERA Survey'}</strong>
                        {' · '}
                        Updated: {rt.distanceUpdatedAt ? formatDateTimeEAT(rt.distanceUpdatedAt) : 'N/A'}
                        {rt.distanceUpdatedBy ? ` by ${rt.distanceUpdatedBy}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0 tabular-nums">
                      <span className="font-mono text-base font-bold text-slate-900 mr-2">{rt.distanceKm} km</span>
                      <button
                        type="button"
                        onClick={() => setExpandedDistHistoryId(isExpanded ? null : rt.id)}
                        className="px-2.5 py-1.5 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                      >
                        History ({rt.distanceHistory?.length || 0})
                      </button>
                      {canManage && (
                        <>
                          <button
                            type="button"
                            disabled={calculatingDistance}
                            onClick={() => handleCalculateRoadDistance(rt.destination, rt)}
                            className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Compass className="w-3.5 h-3.5" />
                            <span>Calculate Road Route</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditingThis) {
                                setEditingDistRouteId(null);
                              } else {
                                setEditingDistRouteId(rt.id);
                                setDistEditForm({
                                  distanceKm: rt.distanceKm,
                                  estimatedDurationMin: rt.estimatedDurationMin,
                                  distanceSource: rt.distanceSource || 'Ethiopian Roads Authority (ERA) Highway Survey',
                                  distanceVerified: rt.distanceVerified ?? true,
                                  distanceNotes: '',
                                });
                              }
                            }}
                            className="px-2.5 py-1.5 border border-[#065F46] text-[#065F46] hover:bg-emerald-50 rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                          >
                            {isEditingThis ? 'Close' : 'Verify / Edit'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {isEditingThis && canManage && (
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 grid sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Road Distance (KM)</label>
                        <input
                          type="number"
                          step="0.1"
                          min="1"
                          value={distEditForm.distanceKm}
                          onChange={(e) => setDistEditForm({ ...distEditForm, distanceKm: Number(e.target.value) })}
                          className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Duration (Min)</label>
                        <input
                          type="number"
                          min="15"
                          value={distEditForm.estimatedDurationMin}
                          onChange={(e) => setDistEditForm({ ...distEditForm, estimatedDurationMin: Number(e.target.value) })}
                          className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Verification Source</label>
                        <input
                          value={distEditForm.distanceSource}
                          onChange={(e) => setDistEditForm({ ...distEditForm, distanceSource: e.target.value })}
                          className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Audit Note</label>
                        <input
                          value={distEditForm.distanceNotes}
                          onChange={(e) => setDistEditForm({ ...distEditForm, distanceNotes: e.target.value })}
                          placeholder="Reason / highway segment..."
                          className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSaveVerifiedDistance(rt.id)}
                        className="px-3 py-2 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        Save Verified Distance
                      </button>
                    </div>
                  )}

                  {isExpanded && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600 block">
                        Distance Verification History — {rt.destination}
                      </span>
                      {(rt.distanceHistory || []).map((dh, idx) => (
                        <div key={idx} className="flex flex-wrap items-center justify-between gap-2 py-1 border-b border-slate-200/70 last:border-b-0 tabular-nums">
                          <span>
                            <strong className="font-mono text-slate-900">{dh.distanceKm} km</strong> · {dh.source}
                            {dh.notes ? ` — ${dh.notes}` : ''}
                          </span>
                          <span className="text-slate-500">
                            {dh.updatedBy} · {formatDateTimeEAT(dh.updatedAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: OFFICIAL PASSENGER TARIFFS */}
      {activeTab === 'tariffs' && (
        <div className="space-y-5">
          {canManage && (
            <form onSubmit={handleSaveTariff} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Publish or Update Official Passenger Tariff (ETB)</h3>
                <p className="text-xs text-slate-500">
                  Authorized Station Administrators set official tariffs per destination, vehicle category, and approved service type. Previous fares and effective dates are archived automatically. Drivers cannot modify official fares.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Destination Route</label>
                  <select
                    required
                    value={trfForm.routeId}
                    onChange={(e) => setTrfForm({ ...trfForm, routeId: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {destinations.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.destinationId || r.id} · {r.name} ({r.distanceKm} km{r.status !== 'Active' ? ' · Inactive' : ''})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Vehicle Category</label>
                  <select
                    value={trfForm.vehicleType}
                    onChange={(e) => setTrfForm({ ...trfForm, vehicleType: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {VEHICLE_CATEGORIES.map((vc) => (
                      <option key={vc} value={vc}>{vc}</option>
                    ))}
                  </select>
                </div>

                {trfForm.vehicleType === 'Minibus' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Minibus Level (1–3)</label>
                    <select
                      value={trfForm.vehicleLevel}
                      onChange={(e) => setTrfForm({ ...trfForm, vehicleLevel: Number(e.target.value) as VehicleLevel })}
                      className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                    >
                      {MINIBUS_LEVELS.map((lvl) => (
                        <option key={lvl} value={lvl}>Level {lvl}</option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Approved Service Type</label>
                  <select
                    value={trfForm.serviceType}
                    onChange={(e) => setTrfForm({ ...trfForm, serviceType: e.target.value as TariffServiceType })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {SERVICE_TYPES.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Official Fare (ETB)
                    {matchedExistingTariff && (
                      <span className="ml-1.5 text-[#065F46] font-mono">
                        (Current: {matchedExistingTariff.officialFareEtb} ETB)
                      </span>
                    )}
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    placeholder={matchedExistingTariff ? String(matchedExistingTariff.officialFareEtb) : 'e.g. 165'}
                    value={trfForm.officialFareEtb}
                    onChange={(e) => setTrfForm({ ...trfForm, officialFareEtb: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Effective Date</label>
                  <input
                    type="date"
                    required
                    value={trfForm.effectiveDate}
                    onChange={(e) => setTrfForm({ ...trfForm, effectiveDate: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Authority Directive Ref</label>
                  <input
                    required
                    value={trfForm.authorityRef}
                    onChange={(e) => setTrfForm({ ...trfForm, authorityRef: e.target.value })}
                    placeholder="OTB-DIR-2026-24"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 items-center">
                <input
                  value={trfForm.notes}
                  onChange={(e) => setTrfForm({ ...trfForm, notes: e.target.value })}
                  placeholder="Optional tariff approval note or directive explanation..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={trfForm.syncSchedules}
                      onChange={(e) => setTrfForm({ ...trfForm, syncSchedules: e.target.checked })}
                      className="w-4 h-4 accent-[#065F46]"
                    />
                    <span>Sync upcoming departures automatically</span>
                  </label>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    {matchedExistingTariff ? 'Update Official Tariff' : 'Publish Official Tariff'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Approved Tariff Registry */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Approved Official Passenger Tariff Schedule ({filteredTariffs.length})</h3>
                <p className="text-xs text-slate-500">Live fares displayed to passengers prior to departure.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={tariffRouteFilter}
                  onChange={(e) => setTariffRouteFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="All">All Destinations</option>
                  {destinations.map((rt) => (
                    <option key={rt.id} value={rt.id}>{rt.destination}</option>
                  ))}
                </select>
                <select
                  value={tariffCategoryFilter}
                  onChange={(e) => setTariffCategoryFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="All">All Categories</option>
                  {VEHICLE_CATEGORIES.map((vc) => (
                    <option key={vc} value={vc}>{vc}</option>
                  ))}
                </select>
                <select
                  value={tariffLevelFilter}
                  onChange={(e) => setTariffLevelFilter(e.target.value as 'All' | '1' | '2' | '3')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="All">All Levels</option>
                  {MINIBUS_LEVELS.map((lvl) => (
                    <option key={lvl} value={String(lvl)}>Level {lvl}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {filteredTariffs.map((trf) => {
                const route = destinations.find((r) => r.id === trf.routeId);
                const prevRecords = trf.previousTariffRecords || [];
                const isExpanded = expandedTariffId === trf.id;

                return (
                  <div key={trf.id} className="py-3.5 space-y-2 text-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-[#065F46]">{route?.destinationId || trf.routeId}</span>
                          <span className="font-bold text-sm text-slate-900">{route?.name || trf.routeId}</span>
                          <span className="text-slate-600 font-semibold">
                            {trf.vehicleType}
                            {trf.vehicleLevel ? ` · Level ${trf.vehicleLevel}` : ''} · {trf.serviceType || 'Standard'}
                          </span>
                          {route && route.status !== 'Active' && (
                            <StatusText status="Suspended" label="Route Deactivated" />
                          )}
                        </div>
                        <p className="text-slate-500 font-mono tabular-nums">
                          {route ? `${route.distanceKm} km · ` : ''}
                          Ref: {trf.authorityRef} · Effective {trf.effectiveDate}
                          {trf.updatedByName ? ` · Approved by ${trf.updatedByName}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 shrink-0 tabular-nums">
                        <div className="text-left sm:text-right">
                          <span className="font-mono font-bold text-base text-[#065F46] block">
                            {trf.officialFareEtb} ETB
                          </span>
                          {trf.previousFareEtb && (
                            <span className="text-[11px] text-slate-400 line-through block">
                              Prev: {trf.previousFareEtb} ETB
                            </span>
                          )}
                        </div>
                        {prevRecords.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setExpandedTariffId(isExpanded ? null : trf.id)}
                            className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                          >
                            Prev Records ({prevRecords.length})
                          </button>
                        )}
                        {canManage && (
                          <button
                            type="button"
                            onClick={() =>
                              setTrfForm({
                                routeId: trf.routeId,
                                vehicleType: trf.vehicleType,
                                vehicleLevel: trf.vehicleLevel || 1,
                                serviceType: trf.serviceType || 'Standard',
                                officialFareEtb: String(trf.officialFareEtb),
                                effectiveDate: new Date().toISOString().slice(0, 10),
                                authorityRef: trf.authorityRef,
                                notes: trf.notes || '',
                                syncSchedules: true,
                              })
                            }
                            className="px-2.5 py-1.5 border border-[#065F46] text-[#065F46] hover:bg-emerald-50 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Update Fare
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && prevRecords.length > 0 && (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600 block">
                          Previous Tariff Records
                        </span>
                        {prevRecords.map((pr, idx) => (
                          <div key={idx} className="flex flex-wrap items-center justify-between gap-2 py-1 border-b border-slate-200/70 last:border-b-0 tabular-nums">
                            <span>
                              <strong className="font-mono text-slate-900">{pr.officialFareEtb} ETB</strong> · Ref: {pr.authorityRef} · Effective {pr.effectiveDate}
                            </span>
                            <span className="text-slate-500">
                              Archived {formatDateTimeEAT(pr.recordedAt)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: TARIFF & DISTANCE HISTORY */}
      {activeTab === 'history' && (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-900">Official Fare Change Archive ({fareHistory.length})</h3>
            <div className="divide-y divide-slate-100 text-xs">
              {fareHistory.map((fh) => (
                <div key={fh.id} className="py-3 space-y-1 tabular-nums">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      {fh.routeName} ({fh.vehicleType}{fh.vehicleLevel ? ` · Level ${fh.vehicleLevel}` : ''} · {fh.serviceType || 'Standard'})
                    </span>
                    <span className="font-mono font-bold text-[#065F46]">
                      {fh.previousFareEtb ? `${fh.previousFareEtb} → ` : ''}
                      {fh.newFareEtb} ETB
                    </span>
                  </div>
                  <p className="text-slate-500">
                    Effective {fh.effectiveDate} · Ref: <span className="font-mono">{fh.authorityRef}</span> · Approved by {fh.approvedByName} ({formatDateTimeEAT(fh.recordedAt)})
                  </p>
                  {fh.approvalNotes && <p className="text-slate-600">{fh.approvalNotes}</p>}
                </div>
              ))}
              {fareHistory.length === 0 && (
                <p className="py-6 text-center text-slate-500">No fare history updates recorded yet.</p>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#065F46]" />
              <span>Road Distance Update Log ({allDistanceHistory.length})</span>
            </h3>
            <div className="divide-y divide-slate-100 text-xs">
              {allDistanceHistory.slice(0, 25).map((dh, idx) => (
                <div key={idx} className="py-2.5 space-y-1 tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      <span className="font-mono text-[#065F46] mr-1.5">{dh.destinationId}</span>
                      Adama → {dh.destination}
                    </span>
                    <span className="font-mono font-bold text-slate-900">{dh.distanceKm} km</span>
                  </div>
                  <p className="text-slate-500">
                    {dh.source} · {dh.updatedBy} · {formatDateTimeEAT(dh.updatedAt)}
                  </p>
                  {dh.notes && <p className="text-slate-600">{dh.notes}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
