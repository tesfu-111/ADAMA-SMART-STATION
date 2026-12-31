import {
  AlertCircle,
  Bus,
  CheckCircle2,
  ClipboardEdit,
  Clock,
  Info,
  Radio,
  Search,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { TranslationBundle } from '../i18n/translations';
import { formatTimeEAT, minutesAgo, type PublicScheduleView } from '../lib/api';

interface VehicleOccupancyBoardProps {
  schedules: PublicScheduleView[];
  t: TranslationBundle;
  onSelectSchedule: (sch: PublicScheduleView) => void;
}

type AvailabilityFilter = 'all' | 'inside_station' | 'operating' | 'boarding' | 'in_service' | 'delayed' | 'seats_open';

export const VehicleOccupancyBoard: React.FC<VehicleOccupancyBoardProps> = ({
  schedules,
  t,
  onSelectSchedule,
}) => {
  const [filter, setFilter] = useState<AvailabilityFilter>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return schedules.filter((sch) => {
      const cap = sch.capacityInfo;
      const isOperating = cap ? cap.isOperating : sch.status !== 'Cancelled' && sch.status !== 'Arrived';
      const seatsLeft = cap ? cap.seatsRemaining : Math.max(0, sch.totalSeats - sch.reservedSeats.length);
      const isInService = sch.status === 'In Transit' || sch.status === 'Departed' || sch.vehicle?.stationPresenceStatus === 'In Service';
      const presence = sch.vehicle?.stationPresenceStatus || cap?.vehiclePresenceStatus;

      if (filter === 'inside_station' && presence !== 'Inside Station') return false;
      if (filter === 'operating' && !isOperating) return false;
      if (filter === 'boarding' && sch.status !== 'Boarding') return false;
      if (filter === 'in_service' && !isInService) return false;
      if (filter === 'delayed' && sch.status !== 'Delayed') return false;
      if (filter === 'seats_open' && (!isOperating || seatsLeft <= 0)) return false;

      if (!q) return true;
      return (
        sch.route?.name.toLowerCase().includes(q) ||
        sch.route?.destination.toLowerCase().includes(q) ||
        sch.route?.intermediateStops?.some((st) => st.toLowerCase().includes(q)) ||
        sch.vehicle?.registrationNumber.toLowerCase().includes(q) ||
        sch.company?.name.toLowerCase().includes(q)
      );
    });
  }, [schedules, filter, query]);

  const operatingCount = schedules.filter((s) =>
    s.capacityInfo ? s.capacityInfo.isOperating : s.status !== 'Cancelled' && s.status !== 'Arrived'
  ).length;
  const openSeatsVehicles = schedules.filter((s) => {
    const isOp = s.capacityInfo ? s.capacityInfo.isOperating : s.status !== 'Cancelled' && s.status !== 'Arrived';
    const left = s.capacityInfo ? s.capacityInfo.seatsRemaining : s.totalSeats - s.reservedSeats.length;
    return isOp && left > 0;
  }).length;

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5 shadow-xs">
      {/* Header & Honest Data Provenance Notice */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3.5 sm:gap-4 pb-3.5 sm:pb-4 border-b border-slate-200">
        <div className="space-y-1">
          <span className="text-[11px] sm:text-xs font-semibold text-[#065F46] block">
            Check Before Leaving Home · Real-Time &amp; Staff-Verified
          </span>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 leading-snug">
            Smart Vehicle Availability &amp; Passenger Occupancy
          </h2>
          <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
            Every vehicle displays whether it is operating, verified or manually counted passengers inside, remaining seats, official ETB fare, and last update time.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center sm:gap-6 text-xs tabular-nums shrink-0">
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 sm:p-0 sm:bg-transparent sm:border-0">
            <span className="text-[11px] text-slate-500 block">Operating Vehicles</span>
            <span className="font-mono text-base sm:text-lg font-bold text-slate-900">
              {operatingCount} / {schedules.length}
            </span>
          </div>
          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/70 px-3 py-2 sm:p-0 sm:bg-transparent sm:border-0">
            <span className="text-[11px] text-[#065F46]/80 sm:text-slate-500 block">Seats Available</span>
            <span className="font-mono text-base sm:text-lg font-bold text-[#065F46]">
              {openSeatsVehicles} vehicles
            </span>
          </div>
        </div>
      </div>

      {/* Interactive Filter Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex flex-nowrap sm:flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto no-scrollbar -mx-0.5">
          {(
            [
              ['all', 'All Vehicles'],
              ['inside_station', 'Inside Station'],
              ['operating', 'Operating'],
              ['boarding', 'Boarding'],
              ['in_service', 'In Service'],
              ['delayed', 'Delayed'],
              ['seats_open', 'Seats Open'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === key
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by city, stop, plate..."
            className="w-full min-h-[44px] pl-9 pr-3 py-2 text-base sm:text-xs border border-slate-300 rounded-xl bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#065F46]"
          />
        </div>
      </div>

      {/* Availability & Occupancy Rows */}
      {filtered.length === 0 ? (
        <div className="py-10 text-center space-y-2 border border-dashed border-slate-200 rounded-xl">
          <Bus className="w-7 h-7 text-slate-300 mx-auto" />
          <p className="text-sm text-slate-600">No vehicles match your selected availability filter.</p>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setQuery('');
            }}
            className="px-3.5 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            Show All Vehicles
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {filtered.map((sch) => {
            const cap = sch.capacityInfo;
            const isOperating = cap ? cap.isOperating : sch.status !== 'Cancelled' && sch.status !== 'Arrived';
            const seatsRemaining = cap ? cap.seatsRemaining : Math.max(0, sch.totalSeats - sch.reservedSeats.length);
            const passengersInside = cap ? cap.passengersInside : null;
            const occupancySource = cap?.occupancySource || 'reservations_only';
            const lastUpdatedAt = cap?.lastUpdatedAt || sch.gps?.updatedAt || sch.departureTime;
            const ageMin = minutesAgo(lastUpdatedAt);

            // Friendly service state combining Full when 0 seats remain
            const serviceDisplay =
              sch.status === 'Cancelled'
                ? 'Not Operating (Cancelled)'
                : sch.status === 'Delayed'
                ? 'Delayed'
                : seatsRemaining === 0
                ? 'Full'
                : sch.status === 'In Transit' || sch.status === 'Departed'
                ? 'In Service'
                : sch.status === 'Boarding'
                ? 'Boarding'
                : t.statusLabels[sch.status] || sch.status;

            const serviceTone =
              sch.status === 'Cancelled' || seatsRemaining === 0
                ? 'text-red-700'
                : sch.status === 'Delayed'
                ? 'text-[#B45309]'
                : sch.status === 'Boarding' || sch.status === 'In Transit' || sch.status === 'Departed'
                ? 'text-[#065F46]'
                : 'text-slate-700';

            const occupancyPct =
              passengersInside !== null
                ? Math.min(100, Math.round((passengersInside / Math.max(1, sch.totalSeats)) * 100))
                : Math.min(100, Math.round((sch.reservedSeats.length / Math.max(1, sch.totalSeats)) * 100));

            return (
              <div
                key={sch.id}
                className="border border-slate-200 rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between gap-3.5 sm:gap-4 hover:border-[#065F46]/50 transition-colors bg-white"
              >
                <div className="space-y-2.5 sm:space-y-3">
                  {/* Top Row: Route + Operating / Service State */}
                  <div className="flex items-start justify-between gap-2.5 sm:gap-3">
                    <div className="min-w-0">
                      <h3 className="text-[15px] sm:text-base font-bold text-slate-900 leading-snug truncate">
                        {sch.route?.name || 'Intercity Route'}
                      </h3>
                      <p className="text-xs text-slate-600 tabular-nums mt-0.5">
                        <span className="font-mono font-semibold text-slate-800">{sch.vehicle?.registrationNumber}</span>
                        {sch.vehicle?.vehicleType && (
                          <>
                            <span className="mx-1.5 text-slate-300">·</span>
                            <span className="font-semibold text-[#065F46]">
                              {sch.vehicle.vehicleType}
                              {sch.vehicle.vehicleType === 'Minibus' && sch.vehicle.vehicleLevel
                                ? ` Level ${sch.vehicle.vehicleLevel}`
                                : ''}
                            </span>
                          </>
                        )}
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span>{sch.company?.name}</span>
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span>Gate {sch.gate?.gateNumber || 'TBD'}</span>
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span className={`inline-flex items-center gap-1 text-xs font-bold ${serviceTone}`}>
                        {sch.status === 'Delayed' ? (
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{serviceDisplay}</span>
                      </span>
                      <span className="block text-[11px] text-slate-600 font-medium mt-0.5">
                        Gate: {sch.vehicle?.stationPresenceStatus || cap?.vehiclePresenceStatus || (isOperating ? 'Verified' : 'Not operating')}
                      </span>
                    </div>
                  </div>

                  {/* Occupancy & Remaining Seats Grid */}
                  <div className="grid grid-cols-3 gap-3 py-3 border-y border-slate-100 tabular-nums">
                    <div>
                      <span className="text-[11px] text-slate-500 block">Passengers Inside</span>
                      {passengersInside !== null ? (
                        <span className="font-mono text-base font-bold text-slate-900">
                          {passengersInside}
                          <span className="text-xs font-normal text-slate-500"> / {sch.totalSeats}</span>
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-slate-600 block mt-0.5">
                          Not counted ({sch.reservedSeats.length} res)
                        </span>
                      )}
                    </div>

                    <div>
                      <span className="text-[11px] text-slate-500 block">Remaining Seats</span>
                      <span
                        className={`font-mono text-base font-bold ${
                          seatsRemaining === 0
                            ? 'text-red-700'
                            : seatsRemaining <= 6
                            ? 'text-[#B45309]'
                            : 'text-[#065F46]'
                        }`}
                      >
                        {seatsRemaining}
                        <span className="text-xs font-normal text-slate-500"> left</span>
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-[11px] text-slate-500 block">Departure &amp; Fare</span>
                      <span className="font-mono text-sm font-bold text-slate-900 block">
                        {formatTimeEAT(sch.departureTime)}
                      </span>
                      <span className="font-mono text-xs font-semibold text-[#065F46]">
                        {sch.officialFareEtb} ETB
                      </span>
                    </div>
                  </div>

                  {/* Honest Capacity Progress Bar */}
                  <div className="space-y-1">
                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          seatsRemaining === 0
                            ? 'bg-red-600'
                            : passengersInside === null
                            ? 'bg-slate-400'
                            : occupancyPct >= 80
                            ? 'bg-[#C2840A]'
                            : 'bg-[#065F46]'
                        }`}
                        style={{ width: `${occupancyPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Footer: Provenance Indicator + Last Updated Time + Action */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] tabular-nums">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-1.5 font-semibold">
                      {occupancySource === 'live_verified' ? (
                        <>
                          <Radio className="w-3.5 h-3.5 text-[#065F46] shrink-0" />
                          <span className="text-[#065F46]">Live · QR &amp; Gate Verified</span>
                        </>
                      ) : occupancySource === 'manual_update' ? (
                        <>
                          <ClipboardEdit className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                          <span className="text-[#B45309]">
                            Manually Updated{cap?.updatedBy ? ` · ${cap.updatedBy}` : ''}
                          </span>
                        </>
                      ) : (
                        <>
                          <Info className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span className="text-slate-600">
                            Reservations Only (Not live onboard count)
                          </span>
                        </>
                      )}
                    </div>
                    <div className="flex items-center gap-1 text-slate-500">
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>
                        Last updated {formatTimeEAT(lastUpdatedAt)} ({ageMin}m ago)
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectSchedule(sch)}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-[40px] px-4 py-2 bg-[#4FB3DA] hover:bg-[#3A9BC2] active:scale-[0.98] text-[#0F2342] text-xs font-semibold rounded-xl sm:rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {seatsRemaining > 0 && isOperating ? 'Seats & Reserve' : 'View Status'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
