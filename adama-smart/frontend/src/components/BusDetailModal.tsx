import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Bus, CheckCircle2, Clock, ListOrdered, MapPin, Navigation, Ticket as TicketIcon, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useEffect, useState } from 'react';
import type { TranslationBundle } from '../i18n/translations';
import {
  apiRequest,
  formatDateTimeEAT,
  formatTimeEAT,
  minutesAgo,
  type PublicGateActivityItem,
  type PublicScheduleView,
  type QueueEntry,
  type StationTrafficSummary,
} from '../lib/api';
import type { LanguageCode, Ticket, UserAccount } from '../types';
import { PassengerBookingFlow } from './PassengerBookingFlow';
import { StatusText } from './StatusText';

interface BusDetailModalProps {
  schedule: PublicScheduleView | null;
  trafficSummary?: StationTrafficSummary;
  allSchedules?: PublicScheduleView[];
  recentGateActivity?: PublicGateActivityItem[];
  t: TranslationBundle;
  language?: LanguageCode;
  user: UserAccount | null;
  token: string | null;
  digitalTicketingEnabled: boolean;
  onClose: () => void;
  onSwitchSchedule?: (schedule: PublicScheduleView) => void;
  onRequireSignIn: () => void;
  onTicketBooked: (ticket: Ticket, keepOpen?: boolean) => void;
}

export const BusDetailModal: React.FC<BusDetailModalProps> = ({
  schedule,
  trafficSummary,
  allSchedules = [],
  recentGateActivity = [],
  t,
  language = 'en',
  user,
  token,
  digitalTicketingEnabled,
  onClose,
  onSwitchSchedule,
  onRequireSignIn,
  onTicketBooked,
}) => {
  const [selectedSeat, setSelectedSeat] = useState<number | null>(null);
  const [passengerName, setPassengerName] = useState(user?.fullName || '');
  const [passengerPhone, setPassengerPhone] = useState(user?.phone || '+251 9');
  const [booking, setBooking] = useState(false);
  const [queueJoined, setQueueJoined] = useState<QueueEntry | null>(null);
  const [joiningQueue, setJoiningQueue] = useState(false);
  const [paymentMode, setPaymentMode] = useState<'online' | 'desk'>('online');
  const [error, setError] = useState<string | null>(null);
  const paymentSectionRef = React.useRef<HTMLDivElement | null>(null);

  const activeSchedule = schedule ? allSchedules.find((s) => s.id === schedule.id) ?? schedule : null;

  useEffect(() => {
    setSelectedSeat(null);
    setQueueJoined(null);
    setError(null);
  }, [activeSchedule?.id]);

  if (!activeSchedule) return <AnimatePresence />;

  const destination = activeSchedule.route?.destination || '';
  const destSummary = trafficSummary?.destinationBreakdown.find((d) => d.destination === destination);
  const routeSchedules = allSchedules.filter((s) => s.route?.destination === destination);
  const routeMinibuses = routeSchedules.filter((s) => s.vehicle?.vehicleType === 'Minibus');
  const routeMinibusesInsideNow = routeMinibuses.filter(
    (s) => s.vehicle?.stationPresenceStatus === 'Inside Station'
  ).length;
  const routeMinibusesOperating = routeMinibuses.filter((s) => s.capacityInfo?.isOperating).length;
  const stationMinibusesNow = allSchedules.filter(
    (s) => s.vehicle?.vehicleType === 'Minibus' && s.vehicle?.stationPresenceStatus === 'Inside Station'
  ).length;
  const totalStationMinibuses = allSchedules.filter((s) => s.vehicle?.vehicleType === 'Minibus').length;

  const lastHourGateScans = recentGateActivity.filter((item) => minutesAgo(item.timestamp) <= 60);
  const displayGateScans = (lastHourGateScans.length > 0 ? lastHourGateScans : recentGateActivity).slice(0, 4);

  const cap = activeSchedule.capacityInfo;
  const availableSeats = cap ? cap.seatsRemaining : activeSchedule.totalSeats - activeSchedule.reservedSeats.length;
  const capacityLabel = cap ? cap.capacityState : availableSeats === 0 ? 'Full' : availableSeats <= 6 ? 'Nearly Full' : 'Available';
  const boardedCount = cap?.boardedCount ?? 0;
  const gpsAgeMin = activeSchedule.gps ? minutesAgo(activeSchedule.gps.updatedAt) : null;
  const gpsIsStale = gpsAgeMin !== null && gpsAgeMin > 5;
  const isAutoPublished = Boolean(activeSchedule.autoPublishedFromGate || activeSchedule.id.startsWith('auto-veh-'));
  const canBook =
    digitalTicketingEnabled &&
    !isAutoPublished &&
    (activeSchedule.status === 'Scheduled' || activeSchedule.status === 'Boarding' || activeSchedule.status === 'Delayed') &&
    availableSeats > 0;

  async function handleReserve(e: React.FormEvent) {
    e.preventDefault();
    if (!token) {
      onRequireSignIn();
      return;
    }
    if (!selectedSeat) {
      setError('Select an available seat from the layout.');
      return;
    }
    setError(null);
    setBooking(true);
    try {
      const res = await apiRequest<{ ticket: Ticket }>('/api/tickets', {
        method: 'POST',
        token,
        body: {
          scheduleId: activeSchedule!.id,
          seatNumber: selectedSeat,
          passengerName: passengerName || user?.fullName,
          passengerPhone: passengerPhone || user?.phone,
        },
      });
      onTicketBooked(res.ticket);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete seat reservation.');
    } finally {
      setBooking(false);
    }
  }

  async function handleJoinQueue() {
    if (!activeSchedule) return;
    setError(null);
    setJoiningQueue(true);
    try {
      const res = await apiRequest<{ queueEntry: QueueEntry }>('/api/queues/join', {
        method: 'POST',
        token,
        body: {
          scheduleId: activeSchedule.id,
          passengerName: passengerName || user?.fullName || 'Walk-in Passenger',
          passengerPhone: passengerPhone || user?.phone || '+251 911 000 000',
        },
      });
      setQueueJoined(res.queueEntry);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join boarding queue.');
    } finally {
      setJoiningQueue(false);
    }
  }

  // Compute approximate progress along route if In Transit
  const progressPct =
    activeSchedule.status === 'Arrived'
      ? 100
      : activeSchedule.status === 'In Transit' && !gpsIsStale
      ? 48
      : activeSchedule.status === 'Departed'
      ? 15
      : 0;

  return (
    <AnimatePresence>
      <motion.div
        key="bus-detail-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4"
      >
        <motion.div
          key={activeSchedule.id}
          initial={{ opacity: 0, scale: 0.98, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.98, y: 8 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          onClick={(e) => e.stopPropagation()}
          className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto shadow-xl"
        >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 sticky top-0 bg-white z-10">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-bold text-slate-900">
                {activeSchedule.route?.name || 'Intercity Departure'}
              </h2>
              <StatusText status={activeSchedule.status} label={t.statusLabels[activeSchedule.status] || activeSchedule.status} />
            </div>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {activeSchedule.company?.name} · {activeSchedule.vehicle?.vehicleType || 'Bus'}
              {activeSchedule.vehicle?.vehicleType === 'Minibus' && activeSchedule.vehicle?.vehicleLevel
                ? ` · Level ${activeSchedule.vehicle.vehicleLevel}`
                : ''}{' '}
              {activeSchedule.vehicle?.registrationNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bus details"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Live Minibus Availability Now & 1-Hour Station Entry/Exit */}
          <div className="p-4 rounded-xl bg-[#F3F6F4] border border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bus className="w-4 h-4 text-[#065F46]" />
                <h3 className="text-sm font-bold text-slate-900">
                  Live Minibuses Now &amp; 1-Hour Station Entry / Exit
                </h3>
              </div>
              {trafficSummary?.lastVerifiedEventAt && (
                <span className="text-[11px] text-slate-600 tabular-nums">
                  Last gate scan {formatTimeEAT(trafficSummary.lastVerifiedEventAt)}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-white border border-slate-200 rounded-lg p-3">
                <span className="text-[11px] font-medium text-slate-500 block">
                  Minibuses to {destination || 'Route'} Now
                </span>
                <span className="text-xl font-bold font-mono text-[#065F46] tabular-nums block mt-0.5">
                  {destSummary ? destSummary.minibusCount : routeMinibuses.length}
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {routeMinibusesInsideNow} inside · {routeMinibusesOperating} operating
                </span>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-3">
                <span className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
                  <ArrowDownLeft className="w-3.5 h-3.5 text-[#065F46]" />
                  <span>Entered (Last 1h)</span>
                </span>
                <span className="text-xl font-bold font-mono text-[#065F46] tabular-nums block mt-0.5">
                  {trafficSummary ? trafficSummary.confirmedEnteredLastHour : '—'}
                </span>
                <span className="text-[11px] text-slate-500">Confirmed QR + cam</span>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-3">
                <span className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#B45309]" />
                  <span>Exited (Last 1h)</span>
                </span>
                <span className="text-xl font-bold font-mono text-[#B45309] tabular-nums block mt-0.5">
                  {trafficSummary ? trafficSummary.confirmedExitedLastHour : '—'}
                </span>
                <span className="text-[11px] text-slate-500">Confirmed QR + cam</span>
              </div>
            </div>

            {trafficSummary && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-1 border-t border-slate-200 tabular-nums">
                <span className="text-slate-600">
                  Next 1h arrival forecast: <strong className="text-slate-900">~{trafficSummary.estimatedNextHourEntries}</strong> (prediction)
                </span>
              </div>
            )}

            {routeSchedules.length > 0 && (
              <div className="space-y-2 pt-1 border-t border-slate-200">
                <span className="text-xs font-semibold text-slate-800 block">
                  Vehicles &amp; Minibuses Serving Adama → {destination} ({routeSchedules.length} active)
                </span>
                <div className="grid sm:grid-cols-2 gap-2">
                  {routeSchedules.map((rs) => {
                    const isCurrent = rs.id === activeSchedule.id;
                    const rsCap = rs.capacityInfo;
                    const rsSeats = rsCap ? rsCap.seatsRemaining : rs.totalSeats - rs.reservedSeats.length;
                    return (
                      <button
                        key={rs.id}
                        type="button"
                        onClick={() => {
                          onSwitchSchedule?.(rs);
                          setPaymentMode('online');
                          setTimeout(() => {
                            paymentSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }, 80);
                        }}
                        className={`min-h-[44px] text-left px-3 py-2.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                          isCurrent
                            ? 'bg-[#0A1628] text-white border-cyan-400 ring-2 ring-cyan-400/50'
                            : 'bg-white border-slate-200 hover:border-[#1D6FEB]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 tabular-nums">
                          <span className={`font-bold truncate ${isCurrent ? 'text-white' : 'text-slate-900'}`}>
                            {rs.vehicle?.vehicleType || 'Bus'}
                            {rs.vehicle?.vehicleType === 'Minibus' && rs.vehicle?.vehicleLevel
                              ? ` L${rs.vehicle.vehicleLevel}`
                              : ''}{' '}
                            · <span className="font-mono">{rs.vehicle?.registrationNumber}</span>
                          </span>
                          <span className={`font-mono font-semibold shrink-0 ${isCurrent ? 'text-cyan-300' : 'text-[#065F46]'}`}>
                            {formatTimeEAT(rs.departureTime)}
                          </span>
                        </div>
                        <div className={`flex items-center justify-between gap-2 text-[11px] mt-0.5 tabular-nums ${isCurrent ? 'text-sky-200' : 'text-slate-600'}`}>
                          <span>
                            {rs.vehicle?.stationPresenceStatus || 'Scheduled'} · Gate {rs.gate?.gateNumber || 'TBD'}
                          </span>
                          <span className={`font-semibold ${isCurrent ? 'text-cyan-300' : 'text-[#1D6FEB]'}`}>
                            {rsSeats} seats · {rs.officialFareEtb} ETB {isCurrent ? '· Selected' : '→ Pay'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {displayGateScans.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-slate-200">
                <span className="text-xs font-semibold text-slate-800 block">
                  {lastHourGateScans.length > 0
                    ? `Verified Gate Scans in the Last 1 Hour (${lastHourGateScans.length})`
                    : 'Recent Verified Station Gate Scans'}
                </span>
                <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-lg">
                  {displayGateScans.map((ev) => (
                    <div key={ev.id} className="px-3 py-2 flex items-center justify-between gap-2 text-[11px] tabular-nums">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`font-semibold ${
                            ev.direction === 'Entry' ? 'text-[#065F46]' : 'text-[#B45309]'
                          }`}
                        >
                          {ev.direction === 'Entry' ? 'Entered' : 'Exited'}
                        </span>
                        <span className="font-mono font-semibold text-slate-900">{ev.registrationNumber}</span>
                        <span className="text-slate-600 truncate">
                          {ev.vehicleType}
                          {ev.vehicleType === 'Minibus' && ev.vehicleLevel ? ` · Level ${ev.vehicleLevel}` : ''} · {ev.gateCheckpoint}
                        </span>
                      </div>
                      <span className="font-mono text-slate-500 shrink-0">{formatTimeEAT(ev.timestamp)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Core Trip Facts */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-slate-200">
            <div>
              <span className="text-xs text-slate-500 block">{t.departureTime}</span>
              <span className="text-base font-bold text-slate-900 tabular-nums font-mono">
                {formatTimeEAT(activeSchedule.departureTime)}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">{t.arrivalTime}</span>
              <span className="text-base font-bold text-slate-900 tabular-nums font-mono">
                {formatTimeEAT(activeSchedule.expectedArrivalTime)}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">{t.boardingGate}</span>
              <span className="text-base font-bold text-[#065F46] tabular-nums">
                {activeSchedule.gate?.gateNumber || 'TBD'} · {activeSchedule.gate?.zone}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">{t.officialFareLabel}</span>
              <span className="text-base font-bold text-slate-900 tabular-nums font-mono">
                {activeSchedule.officialFareEtb} ETB
              </span>
            </div>
          </div>

          {/* Driver, Capacity & Stops Summary */}
          <div className="grid sm:grid-cols-2 gap-4 text-xs text-slate-600">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <span className="font-semibold text-slate-900 block">Vehicle Availability &amp; Occupancy</span>
              <p>Company: {activeSchedule.company?.name}</p>
              <p>Driver: {activeSchedule.driverPublic?.fullName || 'Assigned Verified Driver'} ({activeSchedule.driverPublic?.verificationStatus})</p>
              {(activeSchedule.vehicle?.stationPresenceStatus || cap?.vehiclePresenceStatus) && (
                <p className="tabular-nums">
                  Station Gate Status:{' '}
                  <span className="font-semibold text-[#065F46]">
                    {activeSchedule.vehicle?.stationPresenceStatus || cap?.vehiclePresenceStatus}
                  </span>
                  {cap?.lastGateEventAt ? ` · Scanned ${formatTimeEAT(cap.lastGateEventAt)}` : ''}
                </p>
              )}
              <p className="tabular-nums font-semibold text-slate-900">
                {cap?.passengersInside !== null && cap?.passengersInside !== undefined
                  ? `Inside: ${cap.passengersInside}/${activeSchedule.totalSeats}`
                  : `Inside: Not counted (${cap?.reservedCount ?? activeSchedule.reservedSeats.length} reserved)`}
                {' · '}
                {availableSeats} seats left ({capacityLabel})
              </p>
              {cap && (
                <p className="text-[11px] text-slate-500 tabular-nums">
                  Source: <span className="font-semibold text-slate-700">{cap.occupancySourceLabel}</span>
                  {' · Updated '}
                  {formatTimeEAT(cap.lastUpdatedAt)} ({minutesAgo(cap.lastUpdatedAt)}m ago)
                </p>
              )}
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <span className="font-semibold text-slate-900 block">Route &amp; Boarding Queue</span>
              <p>{activeSchedule.route?.origin} → {activeSchedule.route?.intermediateStops?.join(' → ') || 'Direct'} → {activeSchedule.route?.destination}</p>
              <p className="tabular-nums">Distance: {activeSchedule.route?.distanceKm} km · Est. {activeSchedule.route?.estimatedDurationMin} min</p>
              <div className="pt-1">
                {isAutoPublished ? (
                  <span className="font-semibold text-[#065F46]">
                    Auto-published from Entry Gate QR ({activeSchedule.entryGateCheckpoint || activeSchedule.gate?.name}) — direct walk-up boarding at station.
                  </span>
                ) : queueJoined ? (
                  <span className="font-mono font-bold text-[#065F46]">
                    Queue Assigned: {queueJoined.queueNumber} ({queueJoined.status})
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={joiningQueue}
                    onClick={handleJoinQueue}
                    className="inline-flex items-center gap-1.5 font-semibold text-[#065F46] hover:underline cursor-pointer"
                  >
                    <ListOrdered className="w-3.5 h-3.5" />
                    <span>{joiningQueue ? 'Issuing queue...' : 'Get Gate Queue Number (Walk-up)'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Live GPS Tracking Section */}
          <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Navigation className="w-4 h-4 text-[#065F46]" />
                <h3 className="text-sm font-bold text-slate-900">{t.gpsActiveLabel}</h3>
              </div>
              {activeSchedule.gps ? (
                <span className="text-xs text-slate-500 tabular-nums flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Updated {formatDateTimeEAT(activeSchedule.gps.updatedAt)} ({gpsAgeMin} min ago)</span>
                </span>
              ) : (
                <span className="text-xs text-slate-500">Tracking starts when driver begins trip</span>
              )}
            </div>

            {activeSchedule.gps && gpsIsStale && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-[#B45309]" />
                <span>
                  {t.locationUnavailableStale} {gpsAgeMin} minutes ago. Showing last recorded checkpoint only (not live).
                </span>
              </div>
            )}

            {activeSchedule.gps && !gpsIsStale ? (
              <div className="space-y-3">
                <div className="relative h-24 bg-[#F3F6F4] border border-slate-200 rounded-lg px-5 flex items-center justify-between">
                  <div className="flex flex-col items-start z-10">
                    <span className="text-[11px] font-semibold text-slate-500">ORIGIN</span>
                    <span className="text-xs font-bold text-slate-900">{activeSchedule.route?.origin}</span>
                  </div>
                  <div className="flex-1 mx-4 relative h-1.5 bg-slate-200 rounded-full">
                    <div
                      className="h-full bg-[#065F46] rounded-full transition-all"
                      style={{ width: `${progressPct}%` }}
                    />
                    <div
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 bg-[#065F46] text-white px-2 py-0.5 rounded text-[10px] font-mono shadow"
                      style={{ left: `${progressPct}%` }}
                    >
                      BUS {activeSchedule.gps.speedKmh} km/h
                    </div>
                  </div>
                  <div className="flex flex-col items-end z-10">
                    <span className="text-[11px] font-semibold text-slate-500">DESTINATION</span>
                    <span className="text-xs font-bold text-slate-900">{activeSchedule.route?.destination}</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between text-xs text-slate-600 tabular-nums">
                  <span className="flex items-center gap-1.5 font-mono">
                    <MapPin className="w-3.5 h-3.5 text-[#065F46]" />
                    Coordinates: {activeSchedule.gps.lat.toFixed(4)}, {activeSchedule.gps.lng.toFixed(4)}
                  </span>
                  <span>Current Speed: {activeSchedule.gps.speedKmh} km/h</span>
                </div>
              </div>
            ) : !activeSchedule.gps ? (
              <p className="text-xs text-slate-500">
                GPS telemetry is unavailable before departure. Buses activate live coordinate sharing once the driver starts the trip from Adama Smart Station.
              </p>
            ) : (
              <p className="text-xs font-mono text-slate-600 tabular-nums">
                Last known coordinates: {activeSchedule.gps.lat.toFixed(4)}, {activeSchedule.gps.lng.toFixed(4)}
              </p>
            )}
          </div>

          {/* Seat Selection & Digital Ticketing */}
          <div ref={paymentSectionRef} className="border-t border-slate-200 pt-5 space-y-4 scroll-mt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <TicketIcon className="w-4 h-4 text-[#1D6FEB]" />
                  <span>
                    {paymentMode === 'online'
                      ? 'Select Seats & Finish Payment'
                      : 'Digital Seat Reservation (Pay at Station)'}
                  </span>
                </h3>
                <p className="text-xs text-slate-500 tabular-nums">
                  {availableSeats} of {activeSchedule.totalSeats} seats available ·{' '}
                  {activeSchedule.officialFareEtb} ETB official fare
                </p>
              </div>
              {canBook && (
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setPaymentMode('online')}
                    className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                      paymentMode === 'online'
                        ? 'bg-[#0A1628] text-cyan-300'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Telebirr / CBE / Chapa
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMode('desk')}
                    className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                      paymentMode === 'desk'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Pay at Desk
                  </button>
                </div>
              )}
            </div>

            {canBook && paymentMode === 'online' ? (
              <PassengerBookingFlow
                key={activeSchedule.id}
                language={language}
                user={user}
                token={token}
                preselectedScheduleId={activeSchedule.id}
                compact
                onTicketConfirmed={(ticket) => onTicketBooked(ticket, true)}
              />
            ) : canBook ? (
              <form onSubmit={handleReserve} className="space-y-4">
                <div className="grid grid-cols-5 sm:grid-cols-9 gap-2 p-3 bg-slate-50 border border-slate-200 rounded-xl max-h-52 overflow-y-auto">
                  {Array.from({ length: activeSchedule.totalSeats }, (_, idx) => idx + 1).map((seat) => {
                    const isTaken = activeSchedule.reservedSeats.includes(seat);
                    const isSelected = selectedSeat === seat;
                    return (
                      <button
                        key={seat}
                        type="button"
                        disabled={isTaken}
                        onClick={() => setSelectedSeat(seat)}
                        className={`h-10 rounded-lg text-xs font-mono font-semibold tabular-nums transition-colors cursor-pointer ${
                          isTaken
                            ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                            : isSelected
                            ? 'bg-[#4FB3DA] text-[#0F2342] ring-2 ring-[#C2840A]'
                            : 'bg-white border border-slate-300 text-slate-800 hover:border-[#065F46]'
                        }`}
                      >
                        {seat}
                      </button>
                    );
                  })}
                </div>

                {error && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                    {error}
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Passenger Full Name</label>
                    <input
                      type="text"
                      value={passengerName}
                      onChange={(e) => setPassengerName(e.target.value)}
                      placeholder={user?.fullName || 'Enter passenger name'}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Passenger Phone</label>
                    <input
                      type="tel"
                      value={passengerPhone}
                      onChange={(e) => setPassengerPhone(e.target.value)}
                      placeholder="+251 911 000 000"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                  <div className="text-xs text-slate-600">
                    <span className="font-semibold text-slate-900">Payment Mode: Pay at station</span>
                    <span className="block text-slate-500">
                      Reservation generates a QR boarding ticket ({activeSchedule.officialFareEtb} ETB due at counter).
                    </span>
                  </div>
                  <button
                    type="submit"
                    disabled={booking || !selectedSeat}
                    className="px-5 py-2.5 bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {booking
                        ? 'Reserving...'
                        : selectedSeat
                        ? `${t.reserveSeat} #${selectedSeat}`
                        : t.reserveSeat}
                    </span>
                  </button>
                </div>
              </form>
            ) : isAutoPublished ? (
              <p className="text-xs text-[#065F46] p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                This vehicle was automatically published via Entry Gate QR verification ({activeSchedule.entryGateCheckpoint || 'Entry Gate'}). Walk-up passengers can board directly at the station at the official tariff of {activeSchedule.officialFareEtb} ETB.
              </p>
            ) : (
              <p className="text-xs text-slate-500 p-3 rounded-lg bg-slate-50 border border-slate-200">
                Seat reservations are closed for this trip (current status: {activeSchedule.status}).
              </p>
            )}
          </div>
        </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};
