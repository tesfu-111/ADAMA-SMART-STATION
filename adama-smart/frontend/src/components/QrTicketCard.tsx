import QRCode from 'qrcode';
import React, { useEffect, useState } from 'react';
import type { PublicScheduleView, QueueEntry } from '../lib/api';
import { formatDateTimeEAT } from '../lib/api';
import type { Ticket } from '../types';
import { StatusText } from './StatusText';

interface QrTicketCardProps {
  ticket: Ticket;
  schedule?: PublicScheduleView;
  queueEntry?: QueueEntry;
  onCancel?: (ticketId: string) => void;
  payAtStationNote: string;
  agencyName?: string;
}

export const QrTicketCard: React.FC<QrTicketCardProps> = ({
  ticket,
  schedule,
  queueEntry,
  onCancel,
  payAtStationNote,
  agencyName = 'Adama City Transport Agency',
}) => {
  const [qrUrl, setQrUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(ticket.qrPayload, {
      width: 180,
      margin: 1,
      color: { dark: '#064E3B', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [ticket.qrPayload]);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row gap-5 items-start sm:items-center justify-between">
      <div className="space-y-2 flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-sm font-semibold text-[#065F46] tabular-nums">
            {ticket.ticketCode}
          </span>
          {(queueEntry?.queueNumber || ticket.queueNumber) && (
            <>
              <span className="text-slate-300">·</span>
              <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                Queue {queueEntry?.queueNumber || ticket.queueNumber}
                {queueEntry ? ` (${queueEntry.status})` : ''}
              </span>
            </>
          )}
          <span className="text-slate-300">·</span>
          <StatusText status={ticket.status} />
        </div>

        <h3 className="text-base font-semibold text-slate-900">
          {schedule?.route?.name || (ticket.destination ? `Adama → ${ticket.destination}` : 'Adama Intercity Route')}
        </h3>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
          <span>
            {ticket.seatNumbers && ticket.seatNumbers.length > 1
              ? `Seats #${ticket.seatNumbers.join(', ')}`
              : `Seat #${ticket.seatNumber}`}
          </span>
          <span>·</span>
          <span>Gate {schedule?.gate?.gateNumber || 'TBD'}</span>
          <span>·</span>
          <span>{ticket.totalAmountEtb ?? ticket.fareEtb} ETB</span>
          <span>·</span>
          <span
            className={`font-medium ${
              ticket.paymentStatus.startsWith('Paid') ? 'text-emerald-700' : 'text-[#B45309]'
            }`}
          >
            {ticket.paymentStatus}
          </span>
        </div>

        {schedule && (
          <p className="text-xs text-slate-500 tabular-nums">
            {schedule.company?.name} · Bus {schedule.vehicle?.registrationNumber} · Departs {formatDateTimeEAT(schedule.departureTime)}
          </p>
        )}

        <p className="text-xs text-slate-500">{payAtStationNote}</p>
        <p className="text-[11px] font-medium text-slate-500">Issued by {agencyName}</p>

        {onCancel && ticket.status === 'Confirmed' && (
          <div className="pt-2">
            <button
              type="button"
              onClick={() => onCancel(ticket.id)}
              className="px-3.5 py-2 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
            >
              Cancel Reservation
            </button>
          </div>
        )}
      </div>

      <div className="shrink-0 flex flex-col items-center p-2 border border-slate-200 rounded-lg bg-white">
        {qrUrl ? (
          <img
            src={qrUrl}
            alt={`Boarding QR for ${ticket.ticketCode}`}
            className="w-28 h-28 object-contain"
          />
        ) : (
          <div className="w-28 h-28 bg-slate-100 rounded flex items-center justify-center text-xs text-slate-400">
            QR
          </div>
        )}
        <span className="mt-1 font-mono text-[10px] text-slate-500 tabular-nums">
          SEAT {ticket.seatNumber}
        </span>
      </div>
    </div>
  );
};
