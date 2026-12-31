import { CheckCircle2, Printer, RotateCcw } from 'lucide-react';
import QRCode from 'qrcode';
import React, { useEffect, useState } from 'react';
import { formatDateTimeEAT } from '../lib/api';
import { getExitFeeStrings } from '../lib/exitFeeI18n';
import type { ExitTicket, LanguageCode } from '../types';

interface ExitTicketCardProps {
  ticket: ExitTicket;
  language?: LanguageCode;
  onReprint?: (ticket: ExitTicket) => void;
  compact?: boolean;
}

const METHOD_LABELS: Record<string, string> = {
  wallet: 'Prepaid Wallet',
  manual_cash: 'Manual Cash',
  manual_telebirr: 'Manual Telebirr',
  manual_cbe_birr: 'Manual CBE Birr',
  manual_chapa: 'Manual Chapa',
};

export const ExitTicketCard: React.FC<ExitTicketCardProps> = ({
  ticket,
  language = 'en',
  onReprint,
  compact = false,
}) => {
  const s = getExitFeeStrings(language);
  const [qrUrl, setQrUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(ticket.qrPayload, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0F2342', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [ticket.qrPayload]);

  const handlePrint = () => {
    if (onReprint) onReprint(ticket);
    window.print();
  };

  return (
    <div
      className={`bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs ${
        compact ? 'p-3.5' : 'p-4 sm:p-5'
      }`}
    >
      <div className="flex items-start justify-between gap-3 pb-3 border-b border-dashed border-slate-300">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 block">
            {ticket.stationName}
          </span>
          <h4 className="font-mono text-sm sm:text-base font-bold text-[#0F2342]">
            {ticket.ticketNumber}
          </h4>
        </div>
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
            ticket.status === 'valid'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-700 border border-red-200'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          {ticket.status === 'valid' ? s.paidBadge : ticket.status.toUpperCase()}
        </span>
      </div>

      <div className={`grid ${compact ? 'grid-cols-1 gap-3' : 'sm:grid-cols-[140px_1fr] gap-4'} pt-3 items-center`}>
        <div className="flex flex-col items-center justify-center bg-slate-50 border border-slate-200 rounded-xl p-2.5 mx-auto sm:mx-0">
          {qrUrl ? (
            <img
              src={qrUrl}
              alt={`Exit ticket QR ${ticket.ticketNumber}`}
              className="w-28 h-28 object-contain"
            />
          ) : (
            <div className="w-28 h-28 flex items-center justify-center text-xs text-slate-400">
              QR...
            </div>
          )}
          <span className="font-mono text-[10px] text-slate-500 mt-1">
            {s.paidBadge} · {ticket.feeEtb.toFixed(0)} ETB
          </span>
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs tabular-nums">
          <div>
            <span className="text-[10px] text-slate-500 block">{s.plateLabel}</span>
            <strong className="font-mono text-slate-900">{ticket.plate}</strong>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 block">{s.driverLabel}</span>
            <strong className="text-slate-900">{ticket.driverName}</strong>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 block">{s.destinationLabel}</span>
            <strong className="text-slate-900">{ticket.destination}</strong>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 block">{s.feeLabel}</span>
            <strong className="font-mono text-[#0F2342]">
              {ticket.feeEtb.toFixed(2)} ETB
            </strong>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 block">{s.exitTimeLabel}</span>
            <strong className="text-slate-800">{formatDateTimeEAT(ticket.issuedAt)}</strong>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 block">{s.paymentMethod}</span>
            <strong className="text-slate-800">
              {METHOD_LABELS[ticket.paymentMethod] || ticket.paymentMethod}
            </strong>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 mt-3 border-t border-slate-100">
        <span className="text-[11px] text-slate-500">
          {s.digitalCopyNote}
        </span>
        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold cursor-pointer whitespace-nowrap"
        >
          {ticket.printCount > 1 ? <RotateCcw className="w-3.5 h-3.5" /> : <Printer className="w-3.5 h-3.5" />}
          <span>{ticket.printCount > 1 ? s.reprintTicket : s.printTicket}</span>
        </button>
      </div>
    </div>
  );
};
