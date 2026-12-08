import React, { useState } from 'react';
import { Megaphone, Send, History, ShieldAlert, Archive } from 'lucide-react';
import { AnnouncementItem, AuditLogItem } from '../../types/admin';

interface BroadcastAuditTabProps {
  announcements: AnnouncementItem[];
  auditLogs: AuditLogItem[];
  isSendingBroadcast: boolean;
  onPublishAnnouncement: (payload: {
    title: string;
    message: string;
    audience: 'ALL' | 'PATIENTS' | 'DOCTORS';
    priority: 'INFO' | 'WARNING' | 'URGENT';
  }) => Promise<void>;
  onToggleAnnouncement: (id: string) => void;
}

export default function BroadcastAuditTab({
  announcements,
  auditLogs,
  isSendingBroadcast,
  onPublishAnnouncement,
  onToggleAnnouncement,
}: BroadcastAuditTabProps) {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState<'ALL' | 'PATIENTS' | 'DOCTORS'>('ALL');
  const [priority, setPriority] = useState<'INFO' | 'WARNING' | 'URGENT'>('INFO');
  const [actionFilter, setActionFilter] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    await onPublishAnnouncement({
      title: title.trim(),
      message: message.trim(),
      audience,
      priority,
    });
    setTitle('');
    setMessage('');
  };

  const filteredLogs = auditLogs.filter((l) =>
    actionFilter ? l.targetType === actionFilter : true
  );

  const getActionBadge = (action: string) => {
    if (action.includes('APPROVE') || action.includes('GRANT') || action.includes('CREATE')) {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
    if (action.includes('REJECT') || action.includes('REVOKE') || action.includes('DELETE') || action.includes('CANCEL')) {
      return 'bg-rose-50 text-rose-700 border-rose-200';
    }
    if (action.includes('SUSPEND')) {
      return 'bg-amber-50 text-amber-800 border-amber-200';
    }
    return 'bg-sky-50 text-sky-700 border-sky-200';
  };

  return (
    <div className="space-y-6">
      {/* Broadcast Composer + Active Announcements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Composer */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 h-fit">
          <div className="flex items-center gap-2.5 mb-2">
            <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
              <Megaphone className="w-4 h-4" />
            </div>
            <h2 className="text-sm font-extrabold text-slate-900">Platform Broadcast</h2>
          </div>
          <p className="text-xs text-slate-500 mb-5">
            Publish system-wide notices and dispatch push notifications to target users.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Notice Headline *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Holiday Teleconsultation Hours"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Audience</label>
                <select
                  value={audience}
                  onChange={(e) => setAudience(e.target.value as any)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700"
                >
                  <option value="ALL">All Users</option>
                  <option value="PATIENTS">Patients Only</option>
                  <option value="DOCTORS">Doctors Only</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as any)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700"
                >
                  <option value="INFO">Info</option>
                  <option value="WARNING">Warning</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Message *</label>
              <textarea
                rows={3}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write the announcement body..."
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-500"
              />
            </div>

            <button
              type="submit"
              disabled={isSendingBroadcast}
              className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold text-xs shadow-sm transition flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSendingBroadcast ? 'Publishing...' : 'Publish Broadcast'}</span>
            </button>
          </form>
        </div>

        {/* Recent Announcements */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100">
            <h3 className="text-sm font-extrabold text-slate-900">
              Published Announcements ({announcements.length})
            </h3>
            <p className="text-xs text-slate-500">Active and archived platform broadcasts</p>
          </div>
          <div className="divide-y divide-slate-100 max-h-[360px] overflow-y-auto">
            {announcements.map((a) => (
              <div key={a.id} className="px-6 py-4 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-slate-900">{a.title}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        a.priority === 'URGENT'
                          ? 'bg-rose-50 text-rose-700'
                          : a.priority === 'WARNING'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-sky-50 text-sky-700'
                      }`}
                    >
                      {a.priority}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-bold text-slate-600">
                      {a.audience}
                    </span>
                    {!a.isActive && (
                      <span className="px-2 py-0.5 rounded-full bg-slate-200 text-[10px] font-bold text-slate-500">
                        Archived
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{a.message}</p>
                  <div className="text-[11px] text-slate-400 mt-1.5">
                    By {a.createdBy.fullName} · {new Date(a.createdAt).toLocaleString()}
                  </div>
                </div>
                <button
                  onClick={() => onToggleAnnouncement(a.id)}
                  className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg flex-shrink-0"
                  title={a.isActive ? 'Archive notice' : 'Restore notice'}
                >
                  <Archive className="w-4 h-4" />
                </button>
              </div>
            ))}
            {announcements.length === 0 && (
              <div className="p-10 text-center text-xs text-slate-400">
                No announcements published yet.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Immutable Audit Trail */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-teal-400 flex items-center justify-center">
              <History className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Immutable Admin Audit Trail ({filteredLogs.length})
              </h3>
              <p className="text-xs text-slate-500">
                Permanent record of doctor approvals, suspensions, subscription overrides, and broadcasts
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {['', 'DOCTOR', 'PATIENT', 'APPOINTMENT', 'SPECIALTY', 'BROADCAST'].map((type) => (
              <button
                key={type || 'ALL'}
                onClick={() => setActionFilter(type)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                  actionFilter === type
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {type || 'All'}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-6 py-3.5">Timestamp</th>
                <th className="px-6 py-3.5">Administrator</th>
                <th className="px-6 py-3.5">Action</th>
                <th className="px-6 py-3.5">Target</th>
                <th className="px-6 py-3.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/70 transition">
                  <td className="px-6 py-3.5 whitespace-nowrap font-mono text-[11px] text-slate-500">
                    {new Date(log.createdAt).toLocaleDateString()}{' '}
                    {new Date(log.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="px-6 py-3.5 font-bold text-slate-900 whitespace-nowrap">
                    {log.actor.fullName}
                  </td>
                  <td className="px-6 py-3.5 whitespace-nowrap">
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-md border text-[10px] font-mono font-bold ${getActionBadge(
                        log.action
                      )}`}
                    >
                      {log.action}
                    </span>
                  </td>
                  <td className="px-6 py-3.5 font-semibold text-slate-800 whitespace-nowrap">
                    {log.targetLabel || log.targetType}
                  </td>
                  <td className="px-6 py-3.5 text-slate-600 max-w-md">{log.details || '—'}</td>
                </tr>
              ))}
              {filteredLogs.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-xs text-slate-400">
                    <ShieldAlert className="w-5 h-5 mx-auto mb-1 text-slate-300" />
                    No audit entries recorded for this filter.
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
