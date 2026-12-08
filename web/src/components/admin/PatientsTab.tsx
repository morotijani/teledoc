import { useState, useMemo } from 'react';
import { Search, Gift, ShieldCheck, ShieldOff, Calendar, FileText } from 'lucide-react';
import { PatientRecord } from '../../types/admin';

interface PatientsTabProps {
  patients: PatientRecord[];
  actionLoadingId: string | null;
  onSubscriptionAction: (
    patient: PatientRecord,
    action: 'EXTEND_TRIAL' | 'GRANT_ACCESS' | 'REVOKE_ACCESS',
    days?: number
  ) => void;
}

export default function PatientsTab({
  patients,
  actionLoadingId,
  onSubscriptionAction,
}: PatientsTabProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return patients.filter((p) => {
      const matchesSearch =
        !q ||
        p.fullName.toLowerCase().includes(q) ||
        p.phoneNumber.toLowerCase().includes(q) ||
        (p.email || '').toLowerCase().includes(q);
      const matchesStatus = statusFilter ? p.subscription?.status === statusFilter : true;
      return matchesSearch && matchesStatus;
    });
  }, [patients, search, statusFilter]);

  const getSubBadge = (sub: PatientRecord['subscription']) => {
    const status = sub?.status || 'EXPIRED';
    switch (status) {
      case 'ACTIVE':
        return {
          wrap: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
          dot: 'bg-emerald-500',
          label: 'Active Plan',
        };
      case 'TRIAL':
        return {
          wrap: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/20',
          dot: 'bg-sky-500',
          label: `Trial (${sub?.trialDaysRemaining ?? 0}d left)`,
        };
      default:
        return {
          wrap: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20',
          dot: 'bg-rose-500',
          label: status,
        };
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
          <input
            type="text"
            placeholder="Search patient by name, phone, or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-500 transition"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            { value: '', label: 'All Patients' },
            { value: 'TRIAL', label: '90-Day Trial' },
            { value: 'ACTIVE', label: 'Paid Active' },
            { value: 'EXPIRED', label: 'Expired' },
          ].map((pill) => (
            <button
              key={pill.label}
              onClick={() => setStatusFilter(pill.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                statusFilter === pill.value
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Patients Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <th className="px-6 py-3.5">Patient</th>
              <th className="px-6 py-3.5">Subscription &amp; Trial</th>
              <th className="px-6 py-3.5">Clinical Activity</th>
              <th className="px-6 py-3.5">Total Paid</th>
              <th className="px-6 py-3.5 text-right">Subscription Controls</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {filtered.map((patient) => {
              const badge = getSubBadge(patient.subscription);
              const busy = actionLoadingId === patient.id;
              return (
                <tr key={patient.id} className="hover:bg-slate-50/80 transition">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 font-extrabold text-xs flex items-center justify-center flex-shrink-0">
                        {patient.fullName.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-bold text-slate-900">{patient.fullName}</div>
                        <div className="text-[11px] text-slate-400">
                          {patient.phoneNumber}
                          {patient.email ? ` · ${patient.email}` : ''}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${badge.wrap}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                      {badge.label}
                    </span>
                    <div className="text-[11px] text-slate-400 mt-1">
                      Joined {new Date(patient.createdAt).toLocaleDateString()}
                    </div>
                  </td>

                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3 text-slate-600 font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-teal-600" />
                        {patient.consultationsCount} visits
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <FileText className="w-3.5 h-3.5 text-slate-400" />
                        {patient.labRecordsCount} labs
                      </span>
                    </div>
                  </td>

                  <td className="px-6 py-4 font-mono font-bold text-slate-800">
                    GHS {patient.totalPaidGhs.toFixed(2)}
                  </td>

                  <td className="px-6 py-4 text-right">
                    <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                      <button
                        disabled={busy}
                        onClick={() => onSubscriptionAction(patient, 'EXTEND_TRIAL', 30)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 font-bold text-[11px] transition disabled:opacity-50"
                        title="Add +30 days to patient free trial"
                      >
                        <Gift className="w-3.5 h-3.5" />
                        <span>+30d Trial</span>
                      </button>

                      <button
                        disabled={busy}
                        onClick={() => onSubscriptionAction(patient, 'GRANT_ACCESS', 30)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-[11px] transition disabled:opacity-50"
                        title="Grant 30 days complimentary active access"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Grant 30d</span>
                      </button>

                      {patient.subscription?.status !== 'EXPIRED' && (
                        <button
                          disabled={busy}
                          onClick={() => onSubscriptionAction(patient, 'REVOKE_ACCESS')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] transition disabled:opacity-50"
                          title="Revoke access immediately"
                        >
                          <ShieldOff className="w-3.5 h-3.5" />
                          <span>Revoke</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}

            {filtered.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center text-xs text-slate-400">
                  No registered patients match your filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
