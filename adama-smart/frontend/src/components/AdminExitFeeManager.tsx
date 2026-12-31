import { Download, RefreshCw, RotateCcw, Wallet } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest, formatDateTimeEAT, apiUrl } from '../lib/api';
import { getExitFeeStrings } from '../lib/exitFeeI18n';
import type {
  DriverWallet,
  ExitFeeRule,
  ExitTicket,
  LanguageCode,
  WalletTransaction,
} from '../types';

interface AdminExitFeeManagerProps {
  token: string;
  language?: LanguageCode;
  canEditFees?: boolean;
}

interface OverviewBundle {
  kpis: {
    dailyIncomeEtb: number;
    totalWalletBalanceEtb: number;
    ticketsCount: number;
    failedPaymentsCount: number;
    refundsCount: number;
    totalRefundedEtb: number;
  };
  rules: ExitFeeRule[];
  wallets: DriverWallet[];
  tickets: ExitTicket[];
  failedPayments: WalletTransaction[];
  refunds: WalletTransaction[];
  routes: { id: string; name: string }[];
  companies: { id: string; name: string }[];
}

export const AdminExitFeeManager: React.FC<AdminExitFeeManagerProps> = ({
  token,
  language = 'en',
  canEditFees = true,
}) => {
  const s = getExitFeeStrings(language);
  const [tab, setTab] = useState<'rules' | 'wallets' | 'tickets' | 'failed' | 'reports'>('rules');
  const [data, setData] = useState<OverviewBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Fee rule form
  const [ruleLabel, setRuleLabel] = useState('');
  const [ruleScope, setRuleScope] = useState<'vehicle_type' | 'route' | 'default'>('vehicle_type');
  const [ruleVehicleType, setRuleVehicleType] = useState('Minibus');
  const [ruleRouteId, setRuleRouteId] = useState('');
  const [ruleFee, setRuleFee] = useState('60');

  // Office top-up form
  const [topUpDriverId, setTopUpDriverId] = useState('');
  const [topUpAmount, setTopUpAmount] = useState('200');
  const [topUpReason, setTopUpReason] = useState('');

  // Refund reason
  const [refundReasons, setRefundReasons] = useState<Record<string, string>>({});

  // Report filters
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [filterPlate, setFilterPlate] = useState('');
  const [filterCompany, setFilterCompany] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<OverviewBundle>('/api/admin/exit-fees/overview', { token });
      setData(res);
      if (!ruleRouteId && res.routes[0]) setRuleRouteId(res.routes[0].id);
      if (!topUpDriverId && res.wallets[0]) setTopUpDriverId(res.wallets[0].driverId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load exit-fee data.');
    } finally {
      setLoading(false);
    }
  }, [token, ruleRouteId, topUpDriverId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/api/admin/exit-fees/rules', {
        method: 'POST',
        token,
        body: {
          label: ruleLabel.trim(),
          scope: ruleScope,
          vehicleType: ruleScope === 'vehicle_type' ? ruleVehicleType : undefined,
          routeId: ruleScope === 'route' ? ruleRouteId : undefined,
          feeEtb: Number(ruleFee),
          active: true,
        },
      });
      setRuleLabel('');
      setNotice('Exit fee rule saved and recorded in audit log.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save fee rule.');
    }
  };

  const handleOfficeTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/api/admin/exit-fees/wallets/office-top-up', {
        method: 'POST',
        token,
        body: {
          driverId: topUpDriverId,
          amountEtb: Number(topUpAmount),
          reason: topUpReason.trim(),
        },
      });
      setTopUpReason('');
      setNotice('Station office top-up recorded.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to top up wallet.');
    }
  };

  const handleRefund = async (ticketId: string) => {
    const reason = (refundReasons[ticketId] || '').trim();
    if (!reason) {
      setError('Enter a refund reason before refunding.');
      return;
    }
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/admin/exit-tickets/${ticketId}/refund`, {
        method: 'POST',
        token,
        body: { reason },
      });
      setNotice('Refund credited back to driver wallet.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refund failed.');
    }
  };

  const handleExportCsv = async () => {
    const params = new URLSearchParams();
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);
    if (filterPlate) params.set('plate', filterPlate);
    if (filterCompany) params.set('company', filterCompany);
    const res = await fetch(apiUrl(`/api/admin/exit-fees/report.csv?${params.toString()}`), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      setError('Failed to export CSV report.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'adama-exit-fee-report.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900">{s.adminTabTitle}</h3>
          <p className="text-xs text-slate-600">
            Official server-controlled exit fees, prepaid driver wallets, signed tickets, and audited refunds.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 tabular-nums">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <span className="text-[11px] text-slate-500 block">{s.dailyIncome}</span>
          <strong className="font-mono text-lg text-[#0F2342]">
            {(data?.kpis.dailyIncomeEtb ?? 0).toFixed(2)} ETB
          </strong>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <span className="text-[11px] text-slate-500 block">{s.totalWallets}</span>
          <strong className="font-mono text-lg text-slate-900">
            {(data?.kpis.totalWalletBalanceEtb ?? 0).toFixed(2)} ETB
          </strong>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <span className="text-[11px] text-slate-500 block">{s.ticketsIssued}</span>
          <strong className="font-mono text-lg text-slate-900">{data?.kpis.ticketsCount ?? 0}</strong>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <span className="text-[11px] text-slate-500 block">{s.failedPayments}</span>
          <strong className="font-mono text-lg text-red-700">
            {data?.kpis.failedPaymentsCount ?? 0}
          </strong>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <span className="text-[11px] text-slate-500 block">{s.refundsLabel}</span>
          <strong className="font-mono text-lg text-amber-800">
            {data?.kpis.refundsCount ?? 0} ({(data?.kpis.totalRefundedEtb ?? 0).toFixed(0)} ETB)
          </strong>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1 rounded-xl">
        {(
          [
            ['rules', s.feeRulesTab],
            ['wallets', s.walletsTab],
            ['tickets', s.ticketsTab],
            ['failed', s.failedTab],
            ['reports', s.reportsTab],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === id
                ? 'bg-[#4FB3DA] text-[#0F2342]'
                : 'text-slate-600 hover:bg-white hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
          {notice}
        </div>
      )}

      {tab === 'rules' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
          {canEditFees && (
            <form onSubmit={handleSaveRule} className="grid sm:grid-cols-5 gap-2.5 pb-4 border-b border-slate-200">
              <input
                type="text"
                required
                placeholder="Rule label (e.g. Minibus Fee)"
                value={ruleLabel}
                onChange={(e) => setRuleLabel(e.target.value)}
                className="sm:col-span-2 px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
              <select
                value={ruleScope}
                onChange={(e) => setRuleScope(e.target.value as 'vehicle_type' | 'route' | 'default')}
                className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
              >
                <option value="vehicle_type">By Vehicle Type</option>
                <option value="route">By Route</option>
                <option value="default">Default</option>
              </select>
              {ruleScope === 'vehicle_type' ? (
                <select
                  value={ruleVehicleType}
                  onChange={(e) => setRuleVehicleType(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                >
                  <option value="Minibus">Minibus</option>
                  <option value="Midi-Bus">Midi-Bus</option>
                  <option value="Bus">Bus</option>
                </select>
              ) : ruleScope === 'route' ? (
                <select
                  value={ruleRouteId}
                  onChange={(e) => setRuleRouteId(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                >
                  {(data?.routes || []).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input disabled value="All vehicles" className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-slate-50" />
              )}
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  max={10000}
                  step="1"
                  value={ruleFee}
                  onChange={(e) => setRuleFee(e.target.value)}
                  className="w-20 px-2.5 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                />
                <button
                  type="submit"
                  className="flex-1 px-3 py-2 rounded-lg bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Rule</th>
                  <th className="py-2 pr-3">Scope</th>
                  <th className="py-2 pr-3">Target</th>
                  <th className="py-2 pr-3">Fee (ETB)</th>
                  <th className="py-2">Updated By</th>
                </tr>
              </thead>
              <tbody>
                {(data?.rules || []).map((r) => (
                  <tr key={r.id} className="border-b border-slate-100">
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">{r.label}</td>
                    <td className="py-2.5 pr-3">{r.scope}</td>
                    <td className="py-2.5 pr-3">{r.routeName || r.vehicleType || 'Default'}</td>
                    <td className="py-2.5 pr-3 font-mono font-bold text-[#0F2342]">
                      {r.feeEtb.toFixed(2)} ETB
                    </td>
                    <td className="py-2.5 text-slate-500">{r.updatedByName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'wallets' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <form onSubmit={handleOfficeTopUp} className="grid sm:grid-cols-4 gap-2.5 pb-4 border-b border-slate-200">
            <select
              value={topUpDriverId}
              onChange={(e) => setTopUpDriverId(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
            >
              {(data?.wallets || []).map((w) => (
                <option key={w.driverId} value={w.driverId}>
                  {w.driverName} ({w.balanceEtb.toFixed(0)} ETB)
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={100000}
              value={topUpAmount}
              onChange={(e) => setTopUpAmount(e.target.value)}
              placeholder="Amount ETB"
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
            />
            <input
              type="text"
              required
              value={topUpReason}
              onChange={(e) => setTopUpReason(e.target.value)}
              placeholder="Receipt / reason (required)"
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5" />
              {s.officeTopUp}
            </button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Driver</th>
                  <th className="py-2 pr-3">Balance</th>
                  <th className="py-2 pr-3">Topped Up</th>
                  <th className="py-2 pr-3">Deducted</th>
                  <th className="py-2">Refunded</th>
                </tr>
              </thead>
              <tbody>
                {(data?.wallets || []).map((w) => (
                  <tr key={w.driverId} className="border-b border-slate-100">
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">{w.driverName}</td>
                    <td className="py-2.5 pr-3 font-mono font-bold text-[#0F2342]">
                      {w.balanceEtb.toFixed(2)} ETB
                    </td>
                    <td className="py-2.5 pr-3 font-mono">{w.totalToppedUpEtb.toFixed(2)} ETB</td>
                    <td className="py-2.5 pr-3 font-mono">{w.totalDeductedEtb.toFixed(2)} ETB</td>
                    <td className="py-2.5 font-mono">{w.totalRefundedEtb.toFixed(2)} ETB</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'tickets' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 overflow-x-auto">
          {(data?.tickets || []).length === 0 ? (
            <p className="text-xs text-slate-500 py-4">{s.noExitTickets}</p>
          ) : (
            <table className="w-full text-xs text-left tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Ticket</th>
                  <th className="py-2 pr-3">Plate / Driver</th>
                  <th className="py-2 pr-3">Fee / Method</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {(data?.tickets || []).map((t) => (
                  <tr key={t.id} className="border-b border-slate-100">
                    <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900">
                      {t.ticketNumber}
                      <span className="block text-[10px] text-slate-500">
                        {formatDateTimeEAT(t.issuedAt)}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <strong className="font-mono">{t.plate}</strong>
                      <span className="block text-slate-500">{t.driverName}</span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono">
                      {t.feeEtb.toFixed(2)} ETB · {t.paymentMethod}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold">{t.status.toUpperCase()}</td>
                    <td className="py-2.5">
                      {t.status === 'valid' && canEditFees ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            placeholder="Reason"
                            value={refundReasons[t.id] || ''}
                            onChange={(e) =>
                              setRefundReasons((prev) => ({ ...prev, [t.id]: e.target.value }))
                            }
                            className="w-28 px-2 py-1 border border-slate-300 rounded text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={() => handleRefund(t.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                          >
                            <RotateCcw className="w-3 h-3" />
                            {s.refundToWallet}
                          </button>
                        </div>
                      ) : (
                        <span className="text-slate-400 text-[11px]">
                          {t.refundReason || '—'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'failed' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 overflow-x-auto">
          {(data?.failedPayments || []).length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No failed payments recorded.</p>
          ) : (
            <table className="w-full text-xs text-left tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Driver</th>
                  <th className="py-2 pr-3">Provider</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2">Reason</th>
                </tr>
              </thead>
              <tbody>
                {(data?.failedPayments || []).map((tx) => (
                  <tr key={tx.id} className="border-b border-slate-100">
                    <td className="py-2.5 pr-3 text-slate-600">{formatDateTimeEAT(tx.createdAt)}</td>
                    <td className="py-2.5 pr-3 font-semibold">{tx.driverName}</td>
                    <td className="py-2.5 pr-3 font-mono">{tx.provider}</td>
                    <td className="py-2.5 pr-3 font-mono text-red-700">{tx.amountEtb.toFixed(2)} ETB</td>
                    <td className="py-2.5 text-slate-600">{tx.failureReason || tx.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'reports' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="grid sm:grid-cols-4 gap-3">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
            <input
              type="text"
              placeholder="Filter plate (e.g. OR-3)"
              value={filterPlate}
              onChange={(e) => setFilterPlate(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
            />
            <input
              type="text"
              placeholder="Filter company name"
              value={filterCompany}
              onChange={(e) => setFilterCompany(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {s.exportCsv}
          </button>
        </div>
      )}
    </div>
  );
};
