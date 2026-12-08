import { useState, useMemo } from 'react';
import { Search, CheckCircle2, XCircle, MessageSquare, Calendar } from 'lucide-react';
import { AdminAppointment } from '../../types/admin';

interface AppointmentsTabProps {
  appointments: AdminAppointment[];
  actionLoadingId: string | null;
  onUpdateStatus: (
    appointment: AdminAppointment,
    status: 'COMPLETED' | 'CANCELLED' | 'CONFIRMED'
  ) => void;
}

export default function AppointmentsTab({
  appointments,
  actionLoadingId,
  onUpdateStatus,
}: AppointmentsTabProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return appointments.filter((a) => {
      const matchesSearch =
        !q ||
        a.patient.fullName.toLowerCase().includes(q) ||
        a.doctor.fullName.toLowerCase().includes(q) ||
        (a.doctor.doctorProfile?.specialty || '').toLowerCase().includes(q) ||
        a.meetingChannelId.toLowerCase().includes(q);
      const matchesStatus = statusFilter ? a.status === statusFilter : true;
      const matchesDate = dateFilter
        ? new Date(a.scheduledStart).toISOString().split('T')[0] === dateFilter
        : true;
      return matchesSearch && matchesStatus && matchesDate;
    });
  }, [appointments, search, statusFilter, dateFilter]);

  const getBadge = (status: AdminAppointment['status']) => {
    switch (status) {
      case 'CONFIRMED':
        return {
          wrap: 'bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-600/20',
          dot: 'bg-teal-500',
        };
      case 'IN_PROGRESS':
        return {
          wrap: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/20',
          dot: 'bg-sky-500 animate-pulse',
        };
      case 'COMPLETED':
        return {
          wrap: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
          dot: 'bg-emerald-500',
        };
      case 'CANCELLED':
        return {
          wrap: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20',
          dot: 'bg-rose-500',
        };
      default:
        return {
          wrap: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
          dot: 'bg-amber-500',
        };
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
            <input
              type="text"
              placeholder="Search patient, doctor, specialty, channel..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-500 transition"
            />
          </div>

          <div className="relative">
            <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:bg-white focus:outline-none focus:border-teal-500"
            />
          </div>
          {dateFilter && (
            <button
              onClick={() => setDateFilter('')}
              className="text-xs font-bold text-slate-500 hover:text-slate-800 px-2"
            >
              Clear date
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {['', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].map((st) => (
            <button
              key={st || 'ALL'}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                statusFilter === st
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st ? st.replace('_', ' ') : 'All'}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <th className="px-6 py-3.5">Scheduled Slot</th>
              <th className="px-6 py-3.5">Patient</th>
              <th className="px-6 py-3.5">Clinician</th>
              <th className="px-6 py-3.5">Session Details</th>
              <th className="px-6 py-3.5">Status</th>
              <th className="px-6 py-3.5 text-right">Resolution</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {filtered.map((appt) => {
              const badge = getBadge(appt.status);
              const busy = actionLoadingId === appt.id;
              const start = new Date(appt.scheduledStart);
              const end = new Date(appt.scheduledEnd);
              return (
                <tr key={appt.id} className="hover:bg-slate-50/80 transition">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="font-bold text-slate-900">{start.toLocaleDateString()}</div>
                    <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                      {start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} –{' '}
                      {end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </td>

                  <td className="px-6 py-4">
                    <div className="font-bold text-slate-900">{appt.patient.fullName}</div>
                    <div className="text-[11px] text-slate-400">{appt.patient.phoneNumber}</div>
                  </td>

                  <td className="px-6 py-4">
                    <div className="font-bold text-slate-900">{appt.doctor.fullName}</div>
                    <div className="text-[11px] text-teal-600 font-semibold">
                      {appt.doctor.doctorProfile?.specialty || 'General Practice'}
                    </div>
                  </td>

                  <td className="px-6 py-4 max-w-[240px]">
                    <div className="font-mono text-[10px] text-slate-400 truncate">
                      {appt.meetingChannelId}
                    </div>
                    {appt.consultation?.diagnosis ? (
                      <div className="text-[11px] font-semibold text-emerald-700 truncate mt-0.5">
                        Dx: {appt.consultation.diagnosis}
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {appt.symptomsDescription || 'General consultation'}
                      </div>
                    )}
                    <div className="inline-flex items-center gap-1 text-[10px] text-slate-400 mt-1">
                      <MessageSquare className="w-3 h-3" />
                      {appt._count?.chatMessages ?? 0} chat msgs
                    </div>
                  </td>

                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${badge.wrap}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                      {appt.status.replace('_', ' ')}
                    </span>
                  </td>

                  <td className="px-6 py-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {(appt.status === 'CONFIRMED' || appt.status === 'IN_PROGRESS') && (
                        <>
                          <button
                            disabled={busy}
                            onClick={() => onUpdateStatus(appt, 'COMPLETED')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-[11px] transition disabled:opacity-50"
                            title="Force-complete stuck session"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Complete</span>
                          </button>
                          <button
                            disabled={busy}
                            onClick={() => onUpdateStatus(appt, 'CANCELLED')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] transition disabled:opacity-50"
                            title="Cancel appointment & free time slot"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Cancel</span>
                          </button>
                        </>
                      )}
                      {appt.status === 'CANCELLED' && (
                        <button
                          disabled={busy}
                          onClick={() => onUpdateStatus(appt, 'CONFIRMED')}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] transition disabled:opacity-50"
                        >
                          Restore
                        </button>
                      )}
                      {appt.status === 'COMPLETED' && (
                        <span className="text-[11px] text-slate-400 font-semibold">Resolved</span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}

            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-6 py-12 text-center text-xs text-slate-400">
                  No appointments match your current filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
