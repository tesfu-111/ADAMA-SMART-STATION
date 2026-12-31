import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  RefreshCw,
  RotateCcw,
  Ticket as TicketIcon,
  XCircle,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import {
  apiRequest,
  formatDateTimeEAT,
  type AdminBookingFinanceResponse,
} from '../lib/api';
import type { RefundRequestStatus } from '../types';

interface AdminFinancePanelProps {
  token: string;
}

type FinanceTab = 'payments' | 'tickets' | 'daily' | 'refunds';

export const AdminFinancePanel: React.FC<AdminFinancePanelProps> = ({ token }) => {
  const [data, setData] = useState<AdminBookingFinanceResponse | null>(null);
  const [tab, setTab] = useState<FinanceTab>('payments');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadFinance = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<AdminBookingFinanceResponse>('/api/admin/booking-finance', { token });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load booking & payment records.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadFinance();
  }, [loadFinance]);

  const updateRefund = async (refundId: string, status: RefundRequestStatus) => {
    setBusyId(refundId);
    setError(null);
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/refunds/${encodeURIComponent(refundId)}`, {
        method: 'PATCH',
        token,
        body: { status },
      });
      setFeedback(`Refund request marked as ${status}.`);
      await loadFinance();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update refund request.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
        Loading payments, tickets, daily totals &amp; refund requests...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0A1628] via-[#0F2A54] to-[#1D6FEB] p-5 text-white flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-bold tracking-wider text-cyan-300 uppercase">
            Digital Booking Finance
          </span>
          <h2 className="text-xl font-extrabold">Payments, Tickets, Daily Totals &amp; Refunds</h2>
        </div>
        <button
          type="button"
          onClick={loadFinance}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Summary */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <span className="text-[11px] font-semibold text-slate-500 block">Today&apos;s Revenue</span>
            <span className="font-mono text-2xl font-black text-[#0A1628]">
              {data.todayTotals.confirmedRevenueEtb} <span className="text-xs font-bold text-[#1D6FEB]">ETB</span>
            </span>
            <span className="text-[11px] text-slate-500 block mt-1">
              Total: {data.summary.totalConfirmedRevenueEtb} ETB
            </span>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <span className="text-[11px] font-semibold text-slate-500 block">Confirmed Payments</span>
            <span className="font-mono text-2xl font-black text-[#1D6FEB]">
              {data.summary.confirmedPaymentsCount}
            </span>
            <span className="text-[11px] text-red-600 block mt-1">
              Failed: {data.summary.failedPaymentsCount}
            </span>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <span className="text-[11px] font-semibold text-slate-500 block">Tickets Issued</span>
            <span className="font-mono text-2xl font-black text-[#0A1628]">
              {data.summary.totalTicketsCount}
            </span>
            <span className="text-[11px] text-cyan-700 block mt-1">
              Active Holds: {data.activeHolds.length}
            </span>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <span className="text-[11px] font-semibold text-slate-500 block">Refund Requests</span>
            <span className="font-mono text-2xl font-black text-amber-600">
              {data.summary.pendingRefundsCount}
            </span>
            <span className="text-[11px] text-slate-500 block mt-1">
              Total: {data.summary.totalRefundAmountEtb} ETB
            </span>
          </div>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {(
          [
            ['payments', 'Payments', CreditCard],
            ['tickets', 'Tickets', TicketIcon],
            ['daily', 'Daily Totals', CalendarDays],
            ['refunds', 'Refund Requests', RotateCcw],
          ] as [FinanceTab, string, React.ComponentType<{ className?: string }>][]
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              tab === id
                ? 'bg-[#0A1628] text-cyan-300'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Tables */}
      {data && tab === 'payments' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-bold">Payment Ref</th>
                <th className="px-4 py-3 font-bold">Passenger</th>
                <th className="px-4 py-3 font-bold">Provider</th>
                <th className="px-4 py-3 font-bold">Amount</th>
                <th className="px-4 py-3 font-bold">Status</th>
                <th className="px-4 py-3 font-bold">Ticket</th>
                <th className="px-4 py-3 font-bold">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.payments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No online payments yet.
                  </td>
                </tr>
              ) : (
                data.payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-semibold text-[#0A1628]">{p.paymentRef}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{p.payerName}</div>
                      <div className="font-mono text-[11px] text-slate-500">{p.payerPhone}</div>
                    </td>
                    <td className="px-4 py-3 uppercase font-semibold text-slate-700">
                      {p.provider.replace('_', ' ')} <span className="text-[10px] text-cyan-700">({p.mode})</span>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-[#0A1628]">{p.amountEtb} ETB</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          p.status === 'CONFIRMED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : p.status === 'FAILED'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700">{p.ticketCode || '—'}</td>
                    <td className="px-4 py-3 text-slate-500">{formatDateTimeEAT(p.confirmedAt || p.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {data && tab === 'tickets' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-bold">Ticket No.</th>
                <th className="px-4 py-3 font-bold">Passenger</th>
                <th className="px-4 py-3 font-bold">Route / Plate</th>
                <th className="px-4 py-3 font-bold">Seat(s)</th>
                <th className="px-4 py-3 font-bold">Amount</th>
                <th className="px-4 py-3 font-bold">Payment</th>
                <th className="px-4 py-3 font-bold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.tickets.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No tickets issued yet.
                  </td>
                </tr>
              ) : (
                data.tickets.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-bold text-[#1D6FEB]">{t.ticketCode}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{t.passengerName}</div>
                      <div className="font-mono text-[11px] text-slate-500">{t.passengerPhone}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{t.destination || '—'}</div>
                      <div className="font-mono text-[11px] text-slate-500">{t.vehiclePlate || '—'}</div>
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold">
                      {(t.seatNumbers || [t.seatNumber]).join(', ')}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold">{t.totalAmountEtb ?? t.fareEtb} ETB</td>
                    <td className="px-4 py-3 text-slate-700">{t.paymentStatus}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          t.status === 'Used'
                            ? 'bg-cyan-100 text-cyan-800'
                            : t.status === 'Cancelled'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {t.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {data && tab === 'daily' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs tabular-nums min-w-[760px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-bold">Date</th>
                <th className="px-4 py-3 font-bold">Bookings</th>
                <th className="px-4 py-3 font-bold">Revenue (ETB)</th>
                <th className="px-4 py-3 font-bold">Telebirr</th>
                <th className="px-4 py-3 font-bold">CBE</th>
                <th className="px-4 py-3 font-bold">Tickets / Seats</th>
                <th className="px-4 py-3 font-bold">Waiting</th>
                <th className="px-4 py-3 font-bold">Rejected</th>
                <th className="px-4 py-3 font-bold">Refunds (ETB)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.dailyTotals.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                    No daily totals recorded yet.
                  </td>
                </tr>
              ) : (
                data.dailyTotals.map((d) => (
                  <tr key={d.date} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-bold text-[#0A1628]">{d.date}</td>
                    <td className="px-4 py-3 font-mono font-semibold text-slate-700">{d.bookingsCount ?? d.ticketsSoldCount}</td>
                    <td className="px-4 py-3 font-mono font-bold text-[#1D6FEB]">{d.confirmedRevenueEtb}</td>
                    <td className="px-4 py-3 font-mono">{d.telebirrEtb}</td>
                    <td className="px-4 py-3 font-mono">{d.cbeBirrEtb}</td>
                    <td className="px-4 py-3 font-mono">
                      {d.ticketsSoldCount} / {d.seatsSoldCount}
                    </td>
                    <td className="px-4 py-3 font-mono text-amber-700">{d.waitingReviewCount ?? 0}</td>
                    <td className="px-4 py-3 font-mono text-red-600">{d.rejectedPaymentsCount ?? 0}</td>
                    <td className="px-4 py-3 font-mono text-amber-700">{d.refundRequestedEtb}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {data && tab === 'refunds' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-bold">Refund Code</th>
                <th className="px-4 py-3 font-bold">Ticket / Passenger</th>
                <th className="px-4 py-3 font-bold">Amount</th>
                <th className="px-4 py-3 font-bold">Reason</th>
                <th className="px-4 py-3 font-bold">Status</th>
                <th className="px-4 py-3 font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.refundRequests.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No refund requests recorded.
                  </td>
                </tr>
              ) : (
                data.refundRequests.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-bold text-[#0A1628]">{r.refundCode}</td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-[#1D6FEB] font-semibold">{r.ticketCode}</div>
                      <div className="text-slate-700">
                        {r.passengerName} · {r.passengerPhone}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold">{r.amountEtb} ETB</td>
                    <td className="px-4 py-3 text-slate-600 max-w-[220px]">{r.reason}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          r.status === 'REFUNDED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : r.status === 'APPROVED'
                            ? 'bg-cyan-100 text-cyan-800'
                            : r.status === 'REJECTED'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {r.status === 'REQUESTED' && (
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => updateRefund(r.id, 'APPROVED')}
                            className="px-2.5 py-1 rounded-lg bg-[#1D6FEB] text-white font-bold text-[11px] cursor-pointer"
                          >
                            Approve
                          </button>
                        )}
                        {(r.status === 'REQUESTED' || r.status === 'APPROVED') && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === r.id}
                              onClick={() => updateRefund(r.id, 'REFUNDED')}
                              className="px-2.5 py-1 rounded-lg bg-[#4FB3DA] text-[#0F2342] font-bold text-[11px] cursor-pointer"
                            >
                              Mark Refunded
                            </button>
                            <button
                              type="button"
                              disabled={busyId === r.id}
                              onClick={() => updateRefund(r.id, 'REJECTED')}
                              className="px-2.5 py-1 rounded-lg bg-red-100 text-red-700 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle className="w-3 h-3" /> Reject
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
