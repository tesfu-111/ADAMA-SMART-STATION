import { Download, RefreshCw, RotateCcw, Wallet } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
<<<<<<< Updated upstream:adama-smart/frontend/src/features/finance/AdminExitFeeManager.tsx
import {
  Button,
  Card,
  Input,
  Select,
  TabButton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';
import { apiRequest, formatDateTimeEAT, apiUrl } from '@/lib/api';
import { getExitFeeStrings } from '@/i18n/exitFeeI18n';
=======
import { apiRequest, formatDateTimeEAT, apiUrl } from '../lib/api';
import { getExitFeeStrings } from '../lib/exitFeeI18n';
import { formatVehicleTypeAndLevel, getVehicleLevelLabel, VEHICLE_LEVEL_OPTIONS } from '../lib/vehicleLevels';
>>>>>>> Stashed changes:adama-smart/frontend/src/components/AdminExitFeeManager.tsx
import type {
  DriverWallet,
  ExitFeeRule,
  ExitTicket,
  LanguageCode,
  StationSettings,
  VehicleLevel,
  WalletTransaction,
} from '@/types';

interface AdminExitFeeManagerProps {
  token: string;
  language?: LanguageCode;
  settings?: Partial<StationSettings>;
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
  settings,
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
  const [ruleVehicleType, setRuleVehicleType] = useState<'Minibus' | 'Bus'>('Minibus');
  const [ruleVehicleLevel, setRuleVehicleLevel] = useState<'' | '1' | '2' | '3'>('');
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
  const [filterVehicleType, setFilterVehicleType] = useState<'all' | 'Minibus' | 'Bus'>('all');
  const [filterVehicleLevel, setFilterVehicleLevel] = useState<'all' | '1' | '2' | '3'>('all');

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
          vehicleType: ruleScope !== 'default' ? (ruleScope === 'vehicle_type' ? ruleVehicleType : ruleVehicleLevel ? ruleVehicleType : undefined) : undefined,
          vehicleLevel: ruleScope !== 'default' && ruleVehicleLevel ? Number(ruleVehicleLevel) : undefined,
          routeId: ruleScope === 'route' ? ruleRouteId : undefined,
          feeEtb: Number(ruleFee),
          active: true,
        },
      });
      setRuleLabel('');
      setRuleVehicleLevel('');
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
    if (filterVehicleType !== 'all') params.set('vehicleType', filterVehicleType);
    if (filterVehicleLevel !== 'all') params.set('vehicleLevel', filterVehicleLevel);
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
        <Button
          variant="secondary"
          size="sm"
          type="button"
          onClick={load}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 tabular-nums">
        <Card className="p-3.5">
          <span className="text-[11px] text-slate-500 block">{s.dailyIncome}</span>
          <strong className="font-mono text-lg text-[#0F2342]">
            {(data?.kpis.dailyIncomeEtb ?? 0).toFixed(2)} ETB
          </strong>
        </Card>
        <Card className="p-3.5">
          <span className="text-[11px] text-slate-500 block">{s.totalWallets}</span>
          <strong className="font-mono text-lg text-slate-900">
            {(data?.kpis.totalWalletBalanceEtb ?? 0).toFixed(2)} ETB
          </strong>
        </Card>
        <Card className="p-3.5">
          <span className="text-[11px] text-slate-500 block">{s.ticketsIssued}</span>
          <strong className="font-mono text-lg text-slate-900">{data?.kpis.ticketsCount ?? 0}</strong>
        </Card>
        <Card className="p-3.5">
          <span className="text-[11px] text-slate-500 block">{s.failedPayments}</span>
          <strong className="font-mono text-lg text-red-700">
            {data?.kpis.failedPaymentsCount ?? 0}
          </strong>
        </Card>
        <Card className="p-3.5">
          <span className="text-[11px] text-slate-500 block">{s.refundsLabel}</span>
          <strong className="font-mono text-lg text-amber-800">
            {data?.kpis.refundsCount ?? 0} ({(data?.kpis.totalRefundedEtb ?? 0).toFixed(0)} ETB)
          </strong>
        </Card>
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
          <TabButton
            active={tab === id}
            key={id}
            type="button"
            onClick={() => setTab(id)}
          >
            {label}
          </TabButton>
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
        <Card className="p-4 sm:p-5 space-y-4">
          {canEditFees && (
<<<<<<< Updated upstream:adama-smart/frontend/src/features/finance/AdminExitFeeManager.tsx
            <form onSubmit={handleSaveRule} className="grid sm:grid-cols-5 gap-2.5 pb-4 border-b border-slate-200">
              <Input
=======
            <form onSubmit={handleSaveRule} className="grid sm:grid-cols-6 gap-2.5 pb-4 border-b border-slate-200">
              <input
>>>>>>> Stashed changes:adama-smart/frontend/src/components/AdminExitFeeManager.tsx
                type="text"
                required
                placeholder="Rule label (e.g. Minibus Level 1 Fee)"
                value={ruleLabel}
                onChange={(e) => setRuleLabel(e.target.value)}
                className="sm:col-span-2"
              />
              <Select
                value={ruleScope}
                onChange={(e) => setRuleScope(e.target.value as 'vehicle_type' | 'route' | 'default')}
              >
                <option value="vehicle_type">By Type &amp; Level</option>
                <option value="route">By Route (+ Type/Level)</option>
                <option value="default">Default</option>
<<<<<<< Updated upstream:adama-smart/frontend/src/features/finance/AdminExitFeeManager.tsx
              </Select>
              {ruleScope === 'vehicle_type' ? (
                <Select
                  value={ruleVehicleType}
                  onChange={(e) => setRuleVehicleType(e.target.value)}
                >
                  <option value="Minibus">Minibus</option>
                  <option value="Midi-Bus">Midi-Bus</option>
                  <option value="Bus">Bus</option>
                </Select>
              ) : ruleScope === 'route' ? (
                <Select
=======
              </select>
              {ruleScope === 'route' ? (
                <select
>>>>>>> Stashed changes:adama-smart/frontend/src/components/AdminExitFeeManager.tsx
                  value={ruleRouteId}
                  onChange={(e) => setRuleRouteId(e.target.value)}
                >
                  {(data?.routes || []).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
<<<<<<< Updated upstream:adama-smart/frontend/src/features/finance/AdminExitFeeManager.tsx
                </Select>
=======
                </select>
              ) : ruleScope === 'vehicle_type' ? (
                <select
                  value={ruleVehicleType}
                  onChange={(e) => setRuleVehicleType(e.target.value as 'Minibus' | 'Bus')}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                >
                  <option value="Minibus">Minibus</option>
                  <option value="Bus">Bus</option>
                </select>
>>>>>>> Stashed changes:adama-smart/frontend/src/components/AdminExitFeeManager.tsx
              ) : (
                <Input disabled value="All vehicles" className="bg-slate-50" />
              )}
              {ruleScope !== 'default' ? (
                <select
                  value={ruleVehicleLevel}
                  onChange={(e) => setRuleVehicleLevel(e.target.value as '' | '1' | '2' | '3')}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                >
                  <option value="">All Levels</option>
                  {VEHICLE_LEVEL_OPTIONS.map((lvl) => (
                    <option key={lvl} value={String(lvl)}>
                      {getVehicleLevelLabel(lvl, settings, language)}
                    </option>
                  ))}
                </select>
              ) : (
                <input disabled value="All levels" className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-slate-50" />
              )}
              <div className="flex gap-2">
                <Input
                  type="number"
                  min={0}
                  max={10000}
                  step="1"
                  value={ruleFee}
                  onChange={(e) => setRuleFee(e.target.value)}
                  className="w-20 font-mono"
                />
                <Button
                  type="submit"
                  className="flex-1"
                >
                  Save
                </Button>
              </div>
              {ruleScope === 'route' && (
                <div className="sm:col-span-6 flex items-center gap-2 text-xs text-slate-600">
                  <span>Optional vehicle type for this route rule:</span>
                  <select
                    value={ruleVehicleType}
                    onChange={(e) => setRuleVehicleType(e.target.value as 'Minibus' | 'Bus')}
                    className="px-2.5 py-1 border border-slate-300 rounded-lg bg-white text-xs"
                  >
                    <option value="Minibus">Minibus</option>
                    <option value="Bus">Bus</option>
                  </select>
                </div>
              )}
            </form>
          )}

          <div className="overflow-x-auto">
<<<<<<< Updated upstream:adama-smart/frontend/src/features/finance/AdminExitFeeManager.tsx
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeader>Rule</TableHeader>
                  <TableHeader>Scope</TableHeader>
                  <TableHeader>Target</TableHeader>
                  <TableHeader>Fee (ETB)</TableHeader>
                  <TableHeader>Updated By</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {(data?.rules || []).map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-semibold text-slate-900">{r.label}</TableCell>
                    <TableCell>{r.scope}</TableCell>
                    <TableCell>{r.routeName || r.vehicleType || 'Default'}</TableCell>
                    <TableCell className="font-mono font-bold text-[#0F2342]">
=======
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Rule</th>
                  <th className="py-2 pr-3">Scope</th>
                  <th className="py-2 pr-3">Target</th>
                  <th className="py-2 pr-3">Type &amp; Level</th>
                  <th className="py-2 pr-3">Fee (ETB)</th>
                  <th className="py-2">Updated By</th>
                </tr>
              </thead>
              <tbody>
                {(data?.rules || []).map((r) => (
                  <tr key={r.id} className="border-b border-slate-100">
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">{r.label}</td>
                    <td className="py-2.5 pr-3">{r.scope}</td>
                    <td className="py-2.5 pr-3">{r.routeName || 'All Routes'}</td>
                    <td className="py-2.5 pr-3">
                      {r.vehicleType
                        ? formatVehicleTypeAndLevel(
                            r.vehicleType,
                            r.vehicleLevel as VehicleLevel | undefined,
                            settings,
                            language
                          )
                        : r.vehicleLevel
                        ? getVehicleLevelLabel(r.vehicleLevel as VehicleLevel, settings, language)
                        : 'All Types'}
                    </td>
                    <td className="py-2.5 pr-3 font-mono font-bold text-[#0F2342]">
>>>>>>> Stashed changes:adama-smart/frontend/src/components/AdminExitFeeManager.tsx
                      {r.feeEtb.toFixed(2)} ETB
                    </TableCell>
                    <TableCell className="text-slate-500">{r.updatedByName}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {tab === 'wallets' && (
        <Card className="p-4 sm:p-5 space-y-4">
          <form onSubmit={handleOfficeTopUp} className="grid sm:grid-cols-4 gap-2.5 pb-4 border-b border-slate-200">
            <Select
              value={topUpDriverId}
              onChange={(e) => setTopUpDriverId(e.target.value)}
            >
              {(data?.wallets || []).map((w) => (
                <option key={w.driverId} value={w.driverId}>
                  {w.driverName} ({w.balanceEtb.toFixed(0)} ETB)
                </option>
              ))}
            </Select>
            <Input
              type="number"
              min={1}
              max={100000}
              value={topUpAmount}
              onChange={(e) => setTopUpAmount(e.target.value)}
              placeholder="Amount ETB"
              className="font-mono"
            />
            <Input
              type="text"
              required
              value={topUpReason}
              onChange={(e) => setTopUpReason(e.target.value)}
              placeholder="Receipt / reason (required)"
            />
            <Button
              type="submit"
            >
              <Wallet className="w-3.5 h-3.5" />
              {s.officeTopUp}
            </Button>
          </form>

          <div className="overflow-x-auto">
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeader>Driver</TableHeader>
                  <TableHeader>Balance</TableHeader>
                  <TableHeader>Topped Up</TableHeader>
                  <TableHeader>Deducted</TableHeader>
                  <TableHeader>Refunded</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {(data?.wallets || []).map((w) => (
                  <TableRow key={w.driverId}>
                    <TableCell className="font-semibold text-slate-900">{w.driverName}</TableCell>
                    <TableCell className="font-mono font-bold text-[#0F2342]">
                      {w.balanceEtb.toFixed(2)} ETB
                    </TableCell>
                    <TableCell className="font-mono">{w.totalToppedUpEtb.toFixed(2)} ETB</TableCell>
                    <TableCell className="font-mono">{w.totalDeductedEtb.toFixed(2)} ETB</TableCell>
                    <TableCell className="font-mono">{w.totalRefundedEtb.toFixed(2)} ETB</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {tab === 'tickets' && (
        <Card className="p-4 sm:p-5 overflow-x-auto">
          {(data?.tickets || []).length === 0 ? (
            <p className="text-xs text-slate-500 py-4">{s.noExitTickets}</p>
          ) : (
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeader>Ticket</TableHeader>
                  <TableHeader>Plate / Driver</TableHeader>
                  <TableHeader>Fee / Method</TableHeader>
                  <TableHeader>Status</TableHeader>
                  <TableHeader>Action</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {(data?.tickets || []).map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-mono font-semibold text-slate-900">
                      {t.ticketNumber}
                      <span className="block text-[10px] text-slate-500">
                        {formatDateTimeEAT(t.issuedAt)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <strong className="font-mono">{t.plate}</strong>
                      <span className="block text-slate-500">{t.driverName}</span>
<<<<<<< Updated upstream:adama-smart/frontend/src/features/finance/AdminExitFeeManager.tsx
                    </TableCell>
                    <TableCell className="font-mono">
=======
                      <span className="block text-[10px] text-[#065F46]">
                        {formatVehicleTypeAndLevel(t.vehicleType, t.vehicleLevel as VehicleLevel | undefined, settings, language)}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono">
>>>>>>> Stashed changes:adama-smart/frontend/src/components/AdminExitFeeManager.tsx
                      {t.feeEtb.toFixed(2)} ETB · {t.paymentMethod}
                    </TableCell>
                    <TableCell className="font-semibold">{t.status.toUpperCase()}</TableCell>
                    <TableCell>
                      {t.status === 'valid' && canEditFees ? (
                        <div className="flex items-center gap-1.5">
                          <Input
                            type="text"
                            placeholder="Reason"
                            value={refundReasons[t.id] || ''}
                            onChange={(e) =>
                              setRefundReasons((prev) => ({ ...prev, [t.id]: e.target.value }))
                            }
                            className="w-28"
                          />
                          <Button
                            size="sm"
                            type="button"
                            onClick={() => handleRefund(t.id)}
                          >
                            <RotateCcw className="w-3 h-3" />
                            {s.refundToWallet}
                          </Button>
                        </div>
                      ) : (
                        <span className="text-slate-400 text-[11px]">
                          {t.refundReason || '—'}
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      )}

      {tab === 'failed' && (
        <Card className="p-4 sm:p-5 overflow-x-auto">
          {(data?.failedPayments || []).length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No failed payments recorded.</p>
          ) : (
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeader>Date</TableHeader>
                  <TableHeader>Driver</TableHeader>
                  <TableHeader>Provider</TableHeader>
                  <TableHeader>Amount</TableHeader>
                  <TableHeader>Reason</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {(data?.failedPayments || []).map((tx) => (
                  <TableRow key={tx.id}>
                    <TableCell className="text-slate-600">{formatDateTimeEAT(tx.createdAt)}</TableCell>
                    <TableCell className="font-semibold">{tx.driverName}</TableCell>
                    <TableCell className="font-mono">{tx.provider}</TableCell>
                    <TableCell className="font-mono text-red-700">{tx.amountEtb.toFixed(2)} ETB</TableCell>
                    <TableCell className="text-slate-600">{tx.failureReason || tx.reason}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      )}

      {tab === 'reports' && (
<<<<<<< Updated upstream:adama-smart/frontend/src/features/finance/AdminExitFeeManager.tsx
        <Card className="p-4 sm:p-5 space-y-3">
          <div className="grid sm:grid-cols-4 gap-3">
            <Input
=======
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <input
>>>>>>> Stashed changes:adama-smart/frontend/src/components/AdminExitFeeManager.tsx
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
            <Input
              type="text"
              placeholder="Filter plate (e.g. OR-3)"
              value={filterPlate}
              onChange={(e) => setFilterPlate(e.target.value)}
              className="font-mono"
            />
            <Input
              type="text"
              placeholder="Filter company name"
              value={filterCompany}
              onChange={(e) => setFilterCompany(e.target.value)}
            />
            <select
              value={filterVehicleType}
              onChange={(e) => setFilterVehicleType(e.target.value as 'all' | 'Minibus' | 'Bus')}
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
            >
              <option value="all">All Types</option>
              <option value="Minibus">Minibus</option>
              <option value="Bus">Bus</option>
            </select>
            <select
              value={filterVehicleLevel}
              onChange={(e) => setFilterVehicleLevel(e.target.value as 'all' | '1' | '2' | '3')}
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
            >
              <option value="all">All Levels</option>
              {VEHICLE_LEVEL_OPTIONS.map((lvl) => (
                <option key={lvl} value={String(lvl)}>
                  {getVehicleLevelLabel(lvl, settings, language)}
                </option>
              ))}
            </select>
          </div>
          <Button
            type="button"
            onClick={handleExportCsv}
          >
            <Download className="w-4 h-4" />
            {s.exportCsv}
          </Button>
        </Card>
      )}
    </div>
  );
};
