import { AlertTriangle, CheckCircle2, QrCode, ShieldX } from 'lucide-react';
import React, { useState } from 'react';
import { apiRequest, formatDateTimeEAT } from '../lib/api';
import { getExitFeeStrings } from '../lib/exitFeeI18n';
import type { ExitTicketVerificationResult, LanguageCode } from '../types';

interface PoliceRoadCheckPanelProps {
  token: string;
  language?: LanguageCode;
}

export const PoliceRoadCheckPanel: React.FC<PoliceRoadCheckPanelProps> = ({
  token,
  language = 'en',
}) => {
  const s = getExitFeeStrings(language);
  const [ticketInput, setTicketInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<ExitTicketVerificationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketInput.trim()) return;
    setChecking(true);
    setError(null);
    try {
      const res = await apiRequest<ExitTicketVerificationResult>(
        '/api/police/exit-tickets/verify',
        {
          method: 'POST',
          token,
          body: { ticketInput: ticketInput.trim() },
        }
      );
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setChecking(false);
    }
  };

  const verdictLabel = (verdict: ExitTicketVerificationResult['verdict']) => {
    switch (verdict) {
      case 'VALID':
        return s.verdictValid;
      case 'FAKE':
        return s.verdictFake;
      case 'EXPIRED':
        return s.verdictExpired;
      case 'REUSED':
        return s.verdictReused;
      case 'REFUNDED':
        return s.verdictRefunded;
      default:
        return s.verdictInvalid;
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#4FB3DA] text-[#0F2342] flex items-center justify-center shrink-0">
          <QrCode className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900">{s.roadCheckTitle}</h3>
          <p className="text-xs text-slate-600">{s.roadCheckSubtitle}</p>
        </div>
      </div>

      <form onSubmit={handleVerify} className="flex flex-col sm:flex-row gap-2.5">
        <input
          type="text"
          value={ticketInput}
          onChange={(e) => setTicketInput(e.target.value)}
          placeholder={s.ticketPlaceholder}
          className="flex-1 min-h-[44px] px-3.5 py-2 border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#4FB3DA]"
        />
        <button
          type="submit"
          disabled={checking || !ticketInput.trim()}
          className="min-h-[44px] px-5 py-2 rounded-xl bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-sm font-semibold whitespace-nowrap cursor-pointer disabled:opacity-60"
        >
          {checking ? s.scanning : s.verifyTicket}
        </button>
      </form>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
          {error}
        </div>
      )}

      {result && (
        <div
          className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
            result.valid
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : result.verdict === 'REUSED'
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : 'bg-red-50 border-red-300 text-red-950'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {result.valid ? (
              <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0" />
            ) : result.verdict === 'REUSED' ? (
              <AlertTriangle className="w-6 h-6 text-amber-700 shrink-0" />
            ) : (
              <ShieldX className="w-6 h-6 text-red-700 shrink-0" />
            )}
            <div>
              <h4 className="text-base font-bold">{verdictLabel(result.verdict)}</h4>
              <p className="text-xs opacity-90">{result.message}</p>
            </div>
          </div>

          {result.ticket && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-3 border-t border-black/10 text-xs tabular-nums">
              <div>
                <span className="opacity-70 block">{s.plateLabel}</span>
                <strong className="font-mono text-sm">{result.ticket.plate}</strong>
              </div>
              <div>
                <span className="opacity-70 block">{s.driverLabel}</span>
                <strong>{result.ticket.driverName}</strong>
              </div>
              <div>
                <span className="opacity-70 block">{s.stationLabel}</span>
                <strong>{result.ticket.stationName}</strong>
              </div>
              <div>
                <span className="opacity-70 block">{s.exitTimeLabel}</span>
                <strong>{formatDateTimeEAT(result.ticket.issuedAt)}</strong>
              </div>
              <div>
                <span className="opacity-70 block">{s.feeLabel}</span>
                <strong className="font-mono">
                  {result.ticket.feeEtb.toFixed(2)} ETB ·{' '}
                  {result.ticket.paid ? s.paidBadge : result.ticket.status.toUpperCase()}
                </strong>
              </div>
              <div>
                <span className="opacity-70 block">{s.destinationLabel}</span>
                <strong>{result.ticket.destination}</strong>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
