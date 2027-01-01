import { Maximize2, Minimize2, Monitor } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { StatusText, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui';
import type { TranslationBundle } from '@/i18n/translations';
import { formatTimeEAT, type GateQueueSummary, type PublicScheduleView } from '@/lib/api';
import type { Gate } from '@/types';

interface GateDisplayBoardProps {
  gates: Gate[];
  schedules: PublicScheduleView[];
  gateQueueSummaries?: GateQueueSummary[];
  t: TranslationBundle;
  allowFullscreenToggle?: boolean;
}

export const GateDisplayBoard: React.FC<GateDisplayBoardProps> = ({
  gates,
  schedules,
  gateQueueSummaries = [],
  t,
  allowFullscreenToggle = true,
}) => {
  const [fullscreen, setFullscreen] = useState(false);
  const [nowClock, setNowClock] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setNowClock(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const orderedSchedules = [...schedules].sort(
    (a, b) => new Date(a.departureTime).getTime() - new Date(b.departureTime).getTime()
  );

  const boardContent = (
    <div
      className={`bg-[#0B1F19] text-white border border-[#144033] overflow-hidden ${
        fullscreen ? 'min-h-screen w-full rounded-none flex flex-col' : 'rounded-2xl'
      }`}
    >
      <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-b border-[#164537] flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Monitor className="w-5 h-5 text-[#FBBF24] shrink-0" />
          <div className="min-w-0">
            <h3 className={`${fullscreen ? 'text-xl' : 'text-sm sm:text-base'} font-bold tracking-tight truncate`}>
              {t.liveGateBoard}
            </h3>
            <p className="text-[11px] text-emerald-200/75 leading-snug">
              Auto-synced from verified station schedules
            </p>
          </div>
        </div>
        <div className="flex items-center justify-between w-full sm:w-auto gap-2.5 sm:gap-3">
          <span className="font-mono text-[11px] sm:text-xs text-[#FBBF24] tabular-nums">
            ADAMA EAT · {nowClock}
          </span>
          {allowFullscreenToggle && (
            <button
              type="button"
              onClick={() => setFullscreen((prev) => !prev)}
              className="min-h-[34px] px-2.5 sm:px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] sm:text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{fullscreen ? 'Exit Screen' : 'Station Screen Mode'}</span>
              <span className="sm:hidden">{fullscreen ? 'Exit' : 'Fullscreen'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Card List (No horizontal table scrolling on phones) */}
      <div className="md:hidden divide-y divide-[#164537]">
        {orderedSchedules.map((sch) => {
          const gate = gates.find((g) => g.id === sch.gateId);
          const qSum = gateQueueSummaries.find((q) => q.gateId === sch.gateId);
          const cap = sch.capacityInfo;
          const capColor =
            cap?.capacityState === 'Full'
              ? 'text-red-300'
              : cap?.capacityState === 'Nearly Full'
              ? 'text-[#FBBF24]'
              : 'text-emerald-300';

          return (
            <div key={sch.id} className="p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-xs font-bold text-[#0B1F19] bg-[#FBBF24] px-2 py-0.5 rounded-md tabular-nums shrink-0">
                    {sch.gate?.gateNumber || gate?.gateNumber || 'TBD'}
                  </span>
                  <span className="text-sm font-bold text-white truncate">
                    {sch.route?.destination || 'Intercity'}
                  </span>
                </div>
                <span className="inline-flex items-center px-2 py-0.5 rounded bg-white/10 text-[11px] font-semibold shrink-0">
                  <StatusText
                    status={sch.status}
                    label={t.statusLabels[sch.status] || sch.status}
                  />
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs tabular-nums bg-[#102E25]/80 rounded-xl px-3 py-2">
                <div>
                  <span className="text-[10px] text-emerald-200/65 block">Departure</span>
                  <span className="font-mono font-bold text-white">{formatTimeEAT(sch.departureTime)}</span>
                </div>
                <div>
                  <span className="text-[10px] text-emerald-200/65 block">Official Fare</span>
                  <span className="font-mono font-bold text-[#FBBF24]">{sch.officialFareEtb} ETB</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-emerald-200/65 block">Seats Left</span>
                  <span className={`font-semibold ${capColor}`}>
                    {cap ? `${cap.seatsRemaining}/${sch.totalSeats}` : `${sch.totalSeats - sch.reservedSeats.length}/${sch.totalSeats}`}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] text-emerald-100/80">
                <span className="truncate">
                  <span className="font-mono font-semibold text-white">
                    {sch.vehicle?.registrationNumber}
                  </span>
                  {sch.vehicle?.vehicleType && (
                    <>
                      {' · '}
                      {sch.vehicle.vehicleType}
                      {sch.vehicle.vehicleType === 'Minibus' && sch.vehicle.vehicleLevel
                        ? ` L${sch.vehicle.vehicleLevel}`
                        : ''}
                    </>
                  )}
                  {' · '}
                  {sch.company?.name}
                </span>
                <span className="font-mono shrink-0 text-emerald-200/90 tabular-nums">
                  {qSum && qSum.calledNumbers.length > 0
                    ? `Call ${qSum.calledNumbers[qSum.calledNumbers.length - 1]}`
                    : qSum
                    ? `${qSum.waitingCount} wait`
                    : '—'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop & Tablet Digital Table */}
      <div className="hidden md:block overflow-x-auto flex-1">
        <Table className="w-full text-left border-collapse">
          <TableHead className="bg-transparent border-white/10">
            <TableRow className="border-b border-[#164537] text-[11px] font-semibold text-emerald-200/70 in-[tbody]:hover:bg-white/5">
              <TableHeader className="py-3 px-5">Gate</TableHeader>
              <TableHeader className="py-3 px-4">Destination</TableHeader>
              <TableHeader className="py-3 px-4">Bus &amp; Company</TableHeader>
              <TableHeader className="py-3 px-4">Departure</TableHeader>
              <TableHeader className="py-3 px-4">Fare</TableHeader>
              <TableHeader className="py-3 px-4">Verified Capacity</TableHeader>
              <TableHeader className="py-3 px-4">Queue</TableHeader>
              <TableHeader className="py-3 px-5 text-right">Status</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody className="divide-y divide-[#13382D] text-sm">
            {orderedSchedules.map((sch) => {
              const gate = gates.find((g) => g.id === sch.gateId);
              const qSum = gateQueueSummaries.find((q) => q.gateId === sch.gateId);
              const cap = sch.capacityInfo;
              const capColor =
                cap?.capacityState === 'Full'
                  ? 'text-red-300'
                  : cap?.capacityState === 'Nearly Full'
                  ? 'text-[#FBBF24]'
                  : 'text-emerald-300';

              return (
                <TableRow key={sch.id} className="hover:bg-[#102E25] transition-colors">
                  <TableCell className="py-3.5 px-5 font-mono font-bold text-[#FBBF24] tabular-nums whitespace-nowrap">
                    {sch.gate?.gateNumber || gate?.gateNumber || 'TBD'}
                  </TableCell>
                  <TableCell className="py-3.5 px-4 font-semibold text-white">
                    {sch.route?.destination || 'Intercity'}
                  </TableCell>
                  <TableCell className="py-3.5 px-4 text-xs text-emerald-100/85">
                    <span className="font-mono font-semibold text-white">
                      {sch.vehicle?.registrationNumber}
                    </span>
                    {sch.vehicle?.vehicleType && (
                      <>
                        <span className="mx-1.5 text-emerald-200/40">·</span>
                        <span>
                          {sch.vehicle.vehicleType}
                          {sch.vehicle.vehicleType === 'Minibus' && sch.vehicle.vehicleLevel
                            ? ` L${sch.vehicle.vehicleLevel}`
                            : ''}
                        </span>
                      </>
                    )}
                    <span className="mx-1.5 text-emerald-200/40">·</span>
                    <span>{sch.company?.name}</span>
                  </TableCell>
                  <TableCell className="py-3.5 px-4 font-mono text-xs tabular-nums text-emerald-100">
                    {formatTimeEAT(sch.departureTime)}
                  </TableCell>
                  <TableCell className="py-3.5 px-4 font-mono text-xs tabular-nums text-white font-semibold">
                    {sch.officialFareEtb} ETB
                  </TableCell>
                  <TableCell className="py-3.5 px-4 text-xs tabular-nums">
                    {cap ? (
                      <span className={`font-semibold ${capColor}`}>
                        {cap.capacityState} ({cap.seatsRemaining}/{sch.totalSeats} left)
                      </span>
                    ) : (
                      <span className="text-emerald-200/70">
                        {sch.totalSeats - sch.reservedSeats.length}/{sch.totalSeats} left
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="py-3.5 px-4 font-mono text-xs text-emerald-100/85 tabular-nums">
                    {qSum && qSum.calledNumbers.length > 0
                      ? `Call ${qSum.calledNumbers[qSum.calledNumbers.length - 1]}`
                      : qSum
                      ? `${qSum.waitingCount} waiting`
                      : '—'}
                  </TableCell>
                  <TableCell className="py-3.5 px-5 text-right whitespace-nowrap">
                    <span className="inline-flex items-center justify-end px-2.5 py-1 rounded bg-white/10 text-xs font-semibold">
                      <StatusText
                        status={sch.status}
                        label={t.statusLabels[sch.status] || sch.status}
                      />
                    </span>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );

  if (fullscreen) {
    return <div className="fixed inset-0 z-50 bg-[#0B1F19] overflow-y-auto">{boardContent}</div>;
  }

  return boardContent;
};
