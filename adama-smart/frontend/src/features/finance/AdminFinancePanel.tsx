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
  Button,
  Card,
  TabButton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';
import {
  apiRequest,
  formatDateTimeEAT,
  type AdminBookingFinanceResponse,
} from '@/lib/api';
import type { RefundRequestStatus } from '@/types';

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
      <Card className="p-8 text-center text-sm text-slate-500">
        Loading payments, tickets, daily totals &amp; refund requests...
      </Card>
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
          <Card className="p-4">
            <span className="text-[11px] font-semibold text-slate-500 block">Today&apos;s Revenue</span>
            <span className="font-mono text-2xl font-black text-[#0A1628]">
              {data.todayTotals.confirmedRevenueEtb} <span className="text-xs font-bold text-[#1D6FEB]">ETB</span>
            </span>
            <span className="text-[11px] text-slate-500 block mt-1">
              Total: {data.summary.totalConfirmedRevenueEtb} ETB
            </span>
          </Card>
          <Card className="p-4">
            <span className="text-[11px] font-semibold text-slate-500 block">Confirmed Payments</span>
            <span className="font-mono text-2xl font-black text-[#1D6FEB]">
              {data.summary.confirmedPaymentsCount}
            </span>
            <span className="text-[11px] text-red-600 block mt-1">
              Failed: {data.summary.failedPaymentsCount}
            </span>
          </Card>
          <Card className="p-4">
            <span className="text-[11px] font-semibold text-slate-500 block">Tickets Issued</span>
            <span className="font-mono text-2xl font-black text-[#0A1628]">
              {data.summary.totalTicketsCount}
            </span>
            <span className="text-[11px] text-cyan-700 block mt-1">
              Active Holds: {data.activeHolds.length}
            </span>
          </Card>
          <Card className="p-4">
            <span className="text-[11px] font-semibold text-slate-500 block">Refund Requests</span>
            <span className="font-mono text-2xl font-black text-amber-600">
              {data.summary.pendingRefundsCount}
            </span>
            <span className="text-[11px] text-slate-500 block mt-1">
              Total: {data.summary.totalRefundAmountEtb} ETB
            </span>
          </Card>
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
          <TabButton
            active={tab === id}
            key={id}
            type="button"
            onClick={() => setTab(id)}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </TabButton>
        ))}
      </div>

      {/* Tables */}
      {data && tab === 'payments' && (
        <Card className="overflow-x-auto">
          <Table>
            <TableHead>
              <TableRow>
                <TableHeader>Payment Ref</TableHeader>
                <TableHeader>Passenger</TableHeader>
                <TableHeader>Provider</TableHeader>
                <TableHeader>Amount</TableHeader>
                <TableHeader>Status</TableHeader>
                <TableHeader>Ticket</TableHeader>
                <TableHeader>Time</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.payments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-slate-500">
                    No online payments yet.
                  </TableCell>
                </TableRow>
              ) : (
                data.payments.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono font-semibold text-[#0A1628]">{p.paymentRef}</TableCell>
                    <TableCell>
                      <div className="font-semibold text-slate-900">{p.payerName}</div>
                      <div className="font-mono text-[11px] text-slate-500">{p.payerPhone}</div>
                    </TableCell>
                    <TableCell className="uppercase font-semibold text-slate-700">
                      {p.provider.replace('_', ' ')} <span className="text-[10px] text-cyan-700">({p.mode})</span>
                    </TableCell>
                    <TableCell className="font-mono font-bold text-[#0A1628]">{p.amountEtb} ETB</TableCell>
                    <TableCell>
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
                    </TableCell>
                    <TableCell className="font-mono text-slate-700">{p.ticketCode || '—'}</TableCell>
                    <TableCell className="text-slate-500">{formatDateTimeEAT(p.confirmedAt || p.createdAt)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>
      )}

      {data && tab === 'tickets' && (
        <Card className="overflow-x-auto">
          <Table>
            <TableHead>
              <TableRow>
                <TableHeader>Ticket No.</TableHeader>
                <TableHeader>Passenger</TableHeader>
                <TableHeader>Route / Plate</TableHeader>
                <TableHeader>Seat(s)</TableHeader>
                <TableHeader>Amount</TableHeader>
                <TableHeader>Payment</TableHeader>
                <TableHeader>Status</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.tickets.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-slate-500">
                    No tickets issued yet.
                  </TableCell>
                </TableRow>
              ) : (
                data.tickets.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-mono font-bold text-[#1D6FEB]">{t.ticketCode}</TableCell>
                    <TableCell>
                      <div className="font-semibold text-slate-900">{t.passengerName}</div>
                      <div className="font-mono text-[11px] text-slate-500">{t.passengerPhone}</div>
                    </TableCell>
                    <TableCell>
                      <div className="font-semibold text-slate-900">{t.destination || '—'}</div>
                      <div className="font-mono text-[11px] text-slate-500">{t.vehiclePlate || '—'}</div>
                    </TableCell>
                    <TableCell className="font-mono font-semibold">
                      {(t.seatNumbers || [t.seatNumber]).join(', ')}
                    </TableCell>
                    <TableCell className="font-mono font-bold">{t.totalAmountEtb ?? t.fareEtb} ETB</TableCell>
                    <TableCell className="text-slate-700">{t.paymentStatus}</TableCell>
                    <TableCell>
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
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>
      )}

      {data && tab === 'daily' && (
        <Card className="overflow-x-auto">
          <Table className="min-w-[760px]">
            <TableHead>
              <TableRow>
                <TableHeader>Date</TableHeader>
                <TableHeader>Bookings</TableHeader>
                <TableHeader>Revenue (ETB)</TableHeader>
                <TableHeader>Telebirr</TableHeader>
                <TableHeader>CBE</TableHeader>
                <TableHeader>Tickets / Seats</TableHeader>
                <TableHeader>Waiting</TableHeader>
                <TableHeader>Rejected</TableHeader>
                <TableHeader>Refunds (ETB)</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.dailyTotals.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="py-8 text-center text-slate-500">
                    No daily totals recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                data.dailyTotals.map((d) => (
                  <TableRow key={d.date}>
                    <TableCell className="font-mono font-bold text-[#0A1628]">{d.date}</TableCell>
                    <TableCell className="font-mono font-semibold text-slate-700">{d.bookingsCount ?? d.ticketsSoldCount}</TableCell>
                    <TableCell className="font-mono font-bold text-[#1D6FEB]">{d.confirmedRevenueEtb}</TableCell>
                    <TableCell className="font-mono">{d.telebirrEtb}</TableCell>
                    <TableCell className="font-mono">{d.cbeBirrEtb}</TableCell>
                    <TableCell className="font-mono">
                      {d.ticketsSoldCount} / {d.seatsSoldCount}
                    </TableCell>
                    <TableCell className="font-mono text-amber-700">{d.waitingReviewCount ?? 0}</TableCell>
                    <TableCell className="font-mono text-red-600">{d.rejectedPaymentsCount ?? 0}</TableCell>
                    <TableCell className="font-mono text-amber-700">{d.refundRequestedEtb}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>
      )}

      {data && tab === 'refunds' && (
        <Card className="overflow-x-auto">
          <Table>
            <TableHead>
              <TableRow>
                <TableHeader>Refund Code</TableHeader>
                <TableHeader>Ticket / Passenger</TableHeader>
                <TableHeader>Amount</TableHeader>
                <TableHeader>Reason</TableHeader>
                <TableHeader>Status</TableHeader>
                <TableHeader>Actions</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.refundRequests.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-slate-500">
                    No refund requests recorded.
                  </TableCell>
                </TableRow>
              ) : (
                data.refundRequests.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono font-bold text-[#0A1628]">{r.refundCode}</TableCell>
                    <TableCell>
                      <div className="font-mono text-[#1D6FEB] font-semibold">{r.ticketCode}</div>
                      <div className="text-slate-700">
                        {r.passengerName} · {r.passengerPhone}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono font-bold">{r.amountEtb} ETB</TableCell>
                    <TableCell className="text-slate-600 max-w-[220px]">{r.reason}</TableCell>
                    <TableCell>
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
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        {r.status === 'REQUESTED' && (
                          <Button
                            size="sm"
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => updateRefund(r.id, 'APPROVED')}
                          >
                            Approve
                          </Button>
                        )}
                        {(r.status === 'REQUESTED' || r.status === 'APPROVED') && (
                          <>
                            <Button
                              size="sm"
                              type="button"
                              disabled={busyId === r.id}
                              onClick={() => updateRefund(r.id, 'REFUNDED')}
                            >
                              Mark Refunded
                            </Button>
                            <Button
                              variant="dangerOutline"
                              size="sm"
                              type="button"
                              disabled={busyId === r.id}
                              onClick={() => updateRefund(r.id, 'REJECTED')}
                            >
                              <XCircle className="w-3 h-3" /> Reject
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
};
