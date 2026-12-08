import { useState, useMemo } from 'react';
import {
  Download,
  CreditCard,
  CheckCircle2,
  Clock,
  XCircle,
  Search,
  TrendingUp,
} from 'lucide-react';
import { BillingSummary, PaymentTransactionItem } from '../../types/admin';

interface BillingTabProps {
  summary: BillingSummary | null;
  transactions: PaymentTransactionItem[];
}

export default function BillingTab({ summary, transactions }: BillingTabProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [channelFilter, setChannelFilter] = useState('');

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return transactions.filter((t) => {
      const matchesSearch =
        !q ||
        t.patient.fullName.toLowerCase().includes(q) ||
        t.patient.phoneNumber.toLowerCase().includes(q) ||
        t.transactionRef.toLowerCase().includes(q) ||
        (t.hubtelTransactionId || '').toLowerCase().includes(q);
      const matchesStatus = statusFilter ? t.status === statusFilter : true;
      const matchesChannel = channelFilter
        ? (t.channel || '').toLowerCase().includes(channelFilter)
        : true;
      return matchesSearch && matchesStatus && matchesChannel;
    });
  }, [transactions, search, statusFilter, channelFilter]);

  const formatChannel = (ch?: string | null) => {
    const val = (ch || '').toLowerCase();
    if (val.includes('mtn')) return { label: 'MTN MoMo', color: 'bg-amber-50 text-amber-800 border-amber-200' };
    if (val.includes('vodafone') || val.includes('telecel'))
      return { label: 'Telecel Cash', color: 'bg-rose-50 text-rose-700 border-rose-200' };
    if (val.includes('tigo') || val.includes('airtel'))
      return { label: 'AT Money', color: 'bg-sky-50 text-sky-700 border-sky-200' };
    if (val.includes('card')) return { label: 'Visa / Card', color: 'bg-slate-100 text-slate-700 border-slate-200' };
    return { label: ch || 'Mobile Money', color: 'bg-slate-100 text-slate-700 border-slate-200' };
  };

  const handleExportCsv = () => {
    const headers = [
      'Date',
      'Transaction Reference',
      'Hubtel ID',
      'Patient Name',
      'Phone',
      'Channel',
      'Amount (GHS)',
      'Status',
    ];
    const rows = filtered.map((t) => [
      new Date(t.createdAt).toISOString(),
      t.transactionRef,
      t.hubtelTransactionId || '',
      `"${t.patient.fullName.replace(/"/g, '""')}"`,
      t.patient.phoneNumber,
      t.channel || 'MOMO',
      t.amount.toFixed(2),
      t.status,
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `teledoc_ghana_revenue_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const monthly = summary?.monthlyRevenue || [];
  const maxRevenue = Math.max(10, ...monthly.map((m) => m.revenueGhs));

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500">Collected Revenue</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold font-mono text-slate-900">
            GHS {(summary?.totalSuccessfulGhs ?? 0).toFixed(2)}
          </div>
          <div className="text-[11px] text-emerald-600 font-semibold mt-1">
            Verified Hubtel settlements
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500">Successful Txns</span>
            <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold font-mono text-slate-900">
            {summary?.successCount ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 font-medium mt-1">Activated plans</div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500">Pending MoMo Prompts</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold font-mono text-amber-600">
            {summary?.pendingCount ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 font-medium mt-1">Awaiting handset PIN</div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500">Failed Payments</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <XCircle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold font-mono text-rose-600">
            {summary?.failedCount ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 font-medium mt-1">Declined or timed out</div>
        </div>
      </div>

      {/* Monthly Revenue Trend Chart */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-teal-600" />
              Monthly Hubtel MoMo Revenue (Last 6 Months)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">Settled subscription collections in GHS</p>
          </div>
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition shadow-sm"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV ({filtered.length})</span>
          </button>
        </div>

        <div className="grid grid-cols-6 gap-3 items-end h-36 pt-4">
          {monthly.map((m) => {
            const heightPct = Math.max(8, Math.round((m.revenueGhs / maxRevenue) * 100));
            return (
              <div key={m.label} className="flex flex-col items-center h-full justify-end gap-1.5">
                <span className="text-[10px] font-mono font-bold text-slate-600">
                  {m.revenueGhs > 0 ? `₵${m.revenueGhs}` : '₵0'}
                </span>
                <div className="w-full max-w-[44px] flex-1 flex items-end bg-slate-100 rounded-xl overflow-hidden">
                  <div
                    className="w-full rounded-t-xl bg-gradient-to-t from-teal-600 to-emerald-400 transition-all duration-500"
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
                <span className="text-[11px] font-semibold text-slate-500">{m.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
            <input
              type="text"
              placeholder="Search ref, patient, or phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-500 transition"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-700"
            >
              <option value="">All Channels</option>
              <option value="mtn">MTN MoMo</option>
              <option value="vodafone">Telecel Cash</option>
              <option value="tigo">AT Money</option>
              <option value="card">Visa / Card</option>
            </select>

            {['', 'SUCCESS', 'PENDING', 'FAILED'].map((st) => (
              <button
                key={st || 'ALL'}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  statusFilter === st
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st || 'All'}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-6 py-3.5">Date</th>
                <th className="px-6 py-3.5">Reference &amp; Hubtel ID</th>
                <th className="px-6 py-3.5">Patient</th>
                <th className="px-6 py-3.5">Channel</th>
                <th className="px-6 py-3.5">Amount</th>
                <th className="px-6 py-3.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.map((tx) => {
                const ch = formatChannel(tx.channel);
                return (
                  <tr key={tx.id} className="hover:bg-slate-50/80 transition">
                    <td className="px-6 py-4 whitespace-nowrap text-slate-600 font-medium">
                      {new Date(tx.createdAt).toLocaleDateString()}
                      <div className="text-[10px] text-slate-400">
                        {new Date(tx.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-mono font-bold text-slate-800">{tx.transactionRef}</div>
                      {tx.hubtelTransactionId && (
                        <div className="font-mono text-[10px] text-slate-400 mt-0.5">
                          Hubtel: {tx.hubtelTransactionId}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-bold text-slate-900">{tx.patient.fullName}</div>
                      <div className="text-[11px] text-slate-400">{tx.patient.phoneNumber}</div>
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-lg border text-[11px] font-bold ${ch.color}`}
                      >
                        {ch.label}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-mono font-extrabold text-slate-900">
                      GHS {tx.amount.toFixed(2)}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold ${
                          tx.status === 'SUCCESS'
                            ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20'
                            : tx.status === 'PENDING'
                            ? 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20'
                            : 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20'
                        }`}
                      >
                        {tx.status}
                      </span>
                    </td>
                  </tr>
                );
              })}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-xs text-slate-400">
                    No payment transactions match your current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
