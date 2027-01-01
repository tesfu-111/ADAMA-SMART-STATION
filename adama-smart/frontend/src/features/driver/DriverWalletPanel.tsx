import { AlertCircle, CheckCircle2, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Button,
  Card,
  Checkbox,
  Input,
  Label,
  Select,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';
import { apiRequest, formatDateTimeEAT } from '@/lib/api';
import { getExitFeeStrings } from '@/i18n/exitFeeI18n';
import type {
  DriverWallet,
  ExitFeeRule,
  ExitTicket,
  LanguageCode,
  WalletPaymentProvider,
  WalletTransaction,
} from '@/types';
import { ExitTicketCard } from './ExitTicketCard';

interface DriverWalletPanelProps {
  token: string;
  language?: LanguageCode;
}

interface WalletBundle {
  wallet: DriverWallet;
  transactions: WalletTransaction[];
  tickets: ExitTicket[];
  rules: ExitFeeRule[];
}

export const DriverWalletPanel: React.FC<DriverWalletPanelProps> = ({ token, language = 'en' }) => {
  const s = getExitFeeStrings(language);
  const [bundle, setBundle] = useState<WalletBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState('200');
  const [provider, setProvider] = useState<WalletPaymentProvider>('telebirr');
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadWallet = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<WalletBundle>('/api/driver/wallet', { token });
      setBundle(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load wallet.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  const handleTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      setError('Enter a valid amount in ETB.');
      return;
    }
    setSubmitting(true);
    try {
      const idempotencyKey = `drv-topup-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await apiRequest<{
        wallet: DriverWallet;
        transaction: WalletTransaction;
        failed: boolean;
      }>('/api/driver/wallet/top-up', {
        method: 'POST',
        token,
        body: {
          amountEtb: num,
          provider,
          simulateFailure,
          idempotencyKey,
        },
      });
      setNotice(
        `${s.paymentSuccessful}: +${res.transaction.amountEtb.toFixed(2)} ETB (${res.transaction.paymentRef})`
      );
      await loadWallet();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Top-up failed.');
      await loadWallet();
    } finally {
      setSubmitting(false);
    }
  };

  const handleReprint = async (ticket: ExitTicket) => {
    try {
      await apiRequest(`/api/gate/exit-tickets/${ticket.id}/reprint`, {
        method: 'POST',
        token,
      });
      await loadWallet();
    } catch {
      // Digital copy remains available
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Balance Summary */}
      <Card className="p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#4FB3DA] text-[#0F2342] flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {s.driverWalletTitle}
              </h3>
              <p className="text-xs text-slate-600">{s.testModeNote}</p>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            type="button"
            onClick={loadWallet}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <span className="text-[11px] font-medium text-slate-500 block">{s.walletBalance}</span>
            <span className="font-mono text-2xl font-bold text-[#0F2342]">
              {(bundle?.wallet.balanceEtb ?? 0).toFixed(2)} <span className="text-xs">ETB</span>
            </span>
          </div>
          <div className="rounded-xl border border-slate-200 p-3.5">
            <span className="text-[11px] text-slate-500 block">Total Topped Up</span>
            <span className="font-mono text-lg font-bold text-slate-900">
              {(bundle?.wallet.totalToppedUpEtb ?? 0).toFixed(2)} ETB
            </span>
          </div>
          <div className="rounded-xl border border-slate-200 p-3.5">
            <span className="text-[11px] text-slate-500 block">Exit Fees Paid</span>
            <span className="font-mono text-lg font-bold text-slate-900">
              {(bundle?.wallet.totalDeductedEtb ?? 0).toFixed(2)} ETB
            </span>
          </div>
          <div className="rounded-xl border border-slate-200 p-3.5">
            <span className="text-[11px] text-slate-500 block">{s.refundsLabel}</span>
            <span className="font-mono text-lg font-bold text-slate-900">
              {(bundle?.wallet.totalRefundedEtb ?? 0).toFixed(2)} ETB
            </span>
          </div>
        </div>

        {/* Top-Up Form (Test Mode — No PIN or Bank Details) */}
        <form onSubmit={handleTopUp} className="pt-4 border-t border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0F2342]" />
            <span className="text-sm font-bold text-slate-900">{s.topUpWallet}</span>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <Label className="block mb-1">
                {s.amountEtb}
              </Label>
              <Input
                type="number"
                min={1}
                max={100000}
                step="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full font-mono"
              />
            </div>

            <div>
              <Label className="block mb-1">
                {s.paymentMethod}
              </Label>
              <Select
                value={provider}
                onChange={(e) => setProvider(e.target.value as WalletPaymentProvider)}
                className="w-full"
              >
                <option value="telebirr">Telebirr (Test Mode)</option>
                <option value="cbe_birr">CBE Birr (Test Mode)</option>
                <option value="chapa">Chapa (Test Mode)</option>
              </Select>
            </div>

            <div className="flex items-end">
              <Button
                type="submit"
                disabled={submitting}
                className="w-full"
              >
                {submitting ? s.scanning : s.topUpWallet}
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            {[50, 100, 200, 500].map((preset) => (
              <Button
                variant="secondary"
                size="sm"
                key={preset}
                type="button"
                onClick={() => setAmount(String(preset))}
              >
                +{preset} ETB
              </Button>
            ))}
            <Label className="inline-flex items-center gap-1.5 ml-auto cursor-pointer font-normal">
              <Checkbox
                checked={simulateFailure}
                onChange={(e) => setSimulateFailure(e.target.checked)}
              />
              <span>{s.simulateFailureLabel}</span>
            </Label>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}
        </form>
      </Card>

      {/* Digital Exit Tickets */}
      <Card className="p-4 sm:p-6 space-y-3">
        <h4 className="text-sm sm:text-base font-bold text-slate-900">{s.exitTicketsTitle}</h4>
        {!bundle || bundle.tickets.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">{s.noExitTickets}</p>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {bundle.tickets.map((tk) => (
              <ExitTicketCard
                key={tk.id}
                ticket={tk}
                language={language}
                onReprint={handleReprint}
                compact
              />
            ))}
          </div>
        )}
      </Card>

      {/* Payment & Fee History */}
      <Card className="p-4 sm:p-6 space-y-3">
        <h4 className="text-sm sm:text-base font-bold text-slate-900">{s.paymentHistory}</h4>
        {!bundle || bundle.transactions.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">{s.noTransactions}</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeader>Date</TableHeader>
                  <TableHeader>Type</TableHeader>
                  <TableHeader>Method / Ref</TableHeader>
                  <TableHeader>Amount</TableHeader>
                  <TableHeader>Balance After</TableHeader>
                  <TableHeader>Status</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {bundle.transactions.map((tx) => (
                  <TableRow key={tx.id}>
                    <TableCell className="whitespace-nowrap text-slate-600">
                      {formatDateTimeEAT(tx.createdAt)}
                    </TableCell>
                    <TableCell className="font-semibold text-slate-900">{tx.type}</TableCell>
                    <TableCell className="text-slate-600 font-mono">
                      {tx.provider} · {tx.paymentRef}
                    </TableCell>
                    <TableCell
                      className={`py-2.5 pr-3 font-mono font-bold ${
                        tx.type === 'EXIT_FEE_DEBIT' ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {tx.type === 'EXIT_FEE_DEBIT' ? '-' : '+'}
                      {tx.amountEtb.toFixed(2)} ETB
                    </TableCell>
                    <TableCell className="font-mono text-slate-900">
                      {tx.balanceAfterEtb.toFixed(2)} ETB
                    </TableCell>
                    <TableCell>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          tx.status === 'completed'
                            ? 'bg-emerald-50 text-emerald-800'
                            : tx.status === 'failed'
                            ? 'bg-red-50 text-red-700'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {tx.status}
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>
    </div>
  );
};
