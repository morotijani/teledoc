import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import {
  ShieldCheck,
  LayoutDashboard,
  Clock,
  Stethoscope,
  Tags,
  Users,
  CreditCard,
  LogOut,
  Search,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  FileText,
  Plus,
  Trash2,
  Pencil,
  Building2,
  Phone,
  Mail,
  Award,
  Eye,
  EyeOff,
  Menu,
  X,
  ChevronRight,
  Activity,
  Ban,
  RotateCcw,
  Lock,
  Calendar,
  Megaphone,
  BarChart3,
  Trophy,
} from 'lucide-react';
import {
  DoctorProfile,
  SpecialtyItem,
  PatientRecord,
  AdminAppointment,
  PaymentTransactionItem,
  BillingSummary,
  AnnouncementItem,
  AuditLogItem,
  AdminStats,
} from './types/admin';
import PatientsTab from './components/admin/PatientsTab';
import AppointmentsTab from './components/admin/AppointmentsTab';
import BillingTab from './components/admin/BillingTab';
import BroadcastAuditTab from './components/admin/BroadcastAuditTab';

const API_BASE = (import.meta as any).env?.VITE_API_URL || 'http://localhost:5000/api/v1';

interface ToastState {
  type: 'success' | 'error';
  message: string;
}

type NavTab =
  | 'overview'
  | 'pending'
  | 'doctors'
  | 'patients'
  | 'appointments'
  | 'billing'
  | 'comms'
  | 'specialties';

export default function App() {
  const [token, setToken] = useState<string | null>(localStorage.getItem('teledoc_admin_token'));
  const [adminUser, setAdminUser] = useState<any>(null);

  // Login Form State
  const [identifier, setIdentifier] = useState('admin@teledoc.gh');
  const [password, setPassword] = useState('Password123!');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Dashboard Navigation & UI State
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Data State
  const [pendingDoctors, setPendingDoctors] = useState<DoctorProfile[]>([]);
  const [allDoctors, setAllDoctors] = useState<DoctorProfile[]>([]);
  const [specialties, setSpecialties] = useState<SpecialtyItem[]>([]);
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [appointments, setAppointments] = useState<AdminAppointment[]>([]);
  const [billingSummary, setBillingSummary] = useState<BillingSummary | null>(null);
  const [transactions, setTransactions] = useState<PaymentTransactionItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [isSendingBroadcast, setIsSendingBroadcast] = useState(false);
  const [stats, setStats] = useState<AdminStats | null>(null);

  // Filters & Actions
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Modals & Slide-Over Inspector
  const [inspectingDoctor, setInspectingDoctor] = useState<DoctorProfile | null>(null);
  const [rejectingDoctor, setRejectingDoctor] = useState<DoctorProfile | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [deletingSpecialty, setDeletingSpecialty] = useState<SpecialtyItem | null>(null);
  const [editingSpecialty, setEditingSpecialty] = useState<SpecialtyItem | null>(null);
  const [editSpecName, setEditSpecName] = useState('');
  const [editSpecDesc, setEditSpecDesc] = useState('');
  const [editSpecActive, setEditSpecActive] = useState(true);
  const [isUpdatingSpecialty, setIsUpdatingSpecialty] = useState(false);

  // Specialties Form
  const [newSpecialtyName, setNewSpecialtyName] = useState('');
  const [newSpecialtyDesc, setNewSpecialtyDesc] = useState('');
  const [isAddingSpecialty, setIsAddingSpecialty] = useState(false);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3800);
  };

  useEffect(() => {
    if (token) {
      fetchAdminData();
    }
  }, [token]);

  const fetchAdminData = async () => {
    setIsRefreshing(true);
    try {
      const config = { headers: { Authorization: `Bearer ${token}` } };

      const [
        pendingRes,
        allRes,
        statsRes,
        meRes,
        specRes,
        patientsRes,
        apptsRes,
        txRes,
        annRes,
        logsRes,
      ] = await Promise.all([
        axios.get(`${API_BASE}/admin/doctors/pending`, config),
        axios.get(`${API_BASE}/admin/doctors`, config),
        axios.get(`${API_BASE}/admin/stats`, config),
        axios.get(`${API_BASE}/auth/me`, config),
        axios.get(`${API_BASE}/admin/specialties`, config).catch(() => ({ data: { specialties: [] } })),
        axios.get(`${API_BASE}/admin/patients`, config).catch(() => ({ data: { patients: [] } })),
        axios.get(`${API_BASE}/admin/appointments`, config).catch(() => ({ data: { appointments: [] } })),
        axios
          .get(`${API_BASE}/admin/transactions`, config)
          .catch(() => ({ data: { summary: null, transactions: [] } })),
        axios
          .get(`${API_BASE}/admin/announcements`, config)
          .catch(() => ({ data: { announcements: [] } })),
        axios.get(`${API_BASE}/admin/audit-logs`, config).catch(() => ({ data: { logs: [] } })),
      ]);

      setPendingDoctors(pendingRes.data.doctors || []);
      setAllDoctors(allRes.data.doctors || []);
      setStats(statsRes.data.stats || null);
      setAdminUser(meRes.data.user);
      setSpecialties(specRes.data.specialties || []);
      setPatients(patientsRes.data.patients || []);
      setAppointments(apptsRes.data.appointments || []);
      setBillingSummary(txRes.data.summary || null);
      setTransactions(txRes.data.transactions || []);
      setAnnouncements(annRes.data.announcements || []);
      setAuditLogs(logsRes.data.logs || []);
    } catch (err: any) {
      console.error('Failed to load admin data:', err);
      if (err.response?.status === 401 || err.response?.status === 403) {
        handleLogout();
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoggingIn(true);
    setLoginError('');

    try {
      const res = await axios.post(`${API_BASE}/auth/login`, {
        identifier,
        password,
      });

      if (res.data.user.role !== 'ADMIN') {
        setLoginError('Access denied. This console is restricted to Super Administrators.');
        setIsLoggingIn(false);
        return;
      }

      localStorage.setItem('teledoc_admin_token', res.data.token);
      setToken(res.data.token);
      setAdminUser(res.data.user);
    } catch (err: any) {
      setLoginError(err.response?.data?.message || 'Login failed. Please verify credentials.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('teledoc_admin_token');
    setToken(null);
    setAdminUser(null);
    setInspectingDoctor(null);
  };

  const handleApprove = async (doctor: DoctorProfile) => {
    setActionLoadingId(doctor.id);
    try {
      await axios.post(
        `${API_BASE}/admin/doctors/${doctor.id}/approve`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      await fetchAdminData();
      if (inspectingDoctor?.id === doctor.id) {
        setInspectingDoctor({ ...doctor, verificationStatus: 'APPROVED', rejectionReason: undefined });
      }
      showToast('success', `${doctor.user.fullName} has been verified and approved.`);
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Approval failed.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleSuspend = async (doctor: DoctorProfile) => {
    setActionLoadingId(doctor.id);
    try {
      await axios.post(
        `${API_BASE}/admin/doctors/${doctor.id}/suspend`,
        { reason: 'Suspended via Super Admin Registry' },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      await fetchAdminData();
      if (inspectingDoctor?.id === doctor.id) {
        setInspectingDoctor({ ...doctor, verificationStatus: 'SUSPENDED' });
      }
      showToast('success', `${doctor.user.fullName} has been suspended.`);
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Suspension failed.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRejectConfirm = async () => {
    if (!rejectingDoctor || !rejectReason.trim()) return;

    setActionLoadingId(rejectingDoctor.id);
    try {
      await axios.post(
        `${API_BASE}/admin/doctors/${rejectingDoctor.id}/reject`,
        { reason: rejectReason.trim() },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const name = rejectingDoctor.user.fullName;
      setRejectingDoctor(null);
      setRejectReason('');
      setInspectingDoctor(null);
      await fetchAdminData();
      showToast('success', `Application for ${name} was rejected.`);
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Rejection failed.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleAddSpecialty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSpecialtyName.trim()) return;
    setIsAddingSpecialty(true);
    try {
      const addedName = newSpecialtyName.trim();
      await axios.post(
        `${API_BASE}/admin/specialties`,
        {
          name: addedName,
          description: newSpecialtyDesc.trim() || undefined,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setNewSpecialtyName('');
      setNewSpecialtyDesc('');
      await fetchAdminData();
      showToast('success', `Specialty "${addedName}" added and synced to mobile apps.`);
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to add specialty.');
    } finally {
      setIsAddingSpecialty(false);
    }
  };

  const openEditSpecialty = (spec: SpecialtyItem) => {
    setEditingSpecialty(spec);
    setEditSpecName(spec.name);
    setEditSpecDesc(spec.description || '');
    setEditSpecActive(spec.isActive);
  };

  const handleUpdateSpecialty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSpecialty || !editSpecName.trim()) return;
    setIsUpdatingSpecialty(true);
    try {
      const updatedName = editSpecName.trim();
      await axios.put(
        `${API_BASE}/admin/specialties/${editingSpecialty.id}`,
        {
          name: updatedName,
          description: editSpecDesc.trim(),
          isActive: editSpecActive,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setEditingSpecialty(null);
      await fetchAdminData();
      showToast('success', `Specialty "${updatedName}" updated successfully.`);
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to update specialty.');
    } finally {
      setIsUpdatingSpecialty(false);
    }
  };

  const handleDeleteSpecialtyConfirm = async () => {
    if (!deletingSpecialty) return;
    try {
      const removedName = deletingSpecialty.name;
      await axios.delete(`${API_BASE}/admin/specialties/${deletingSpecialty.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setDeletingSpecialty(null);
      await fetchAdminData();
      showToast('success', `Specialty "${removedName}" removed.`);
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to delete specialty.');
    }
  };

  const handlePatientSubscription = async (
    patient: PatientRecord,
    action: 'EXTEND_TRIAL' | 'GRANT_ACCESS' | 'REVOKE_ACCESS',
    days = 30
  ) => {
    setActionLoadingId(patient.id);
    try {
      const res = await axios.post(
        `${API_BASE}/admin/patients/${patient.id}/subscription`,
        { action, days },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      await fetchAdminData();
      showToast('success', `${patient.fullName}: ${res.data.message}`);
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to update patient subscription.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleUpdateAppointmentStatus = async (
    appointment: AdminAppointment,
    status: 'COMPLETED' | 'CANCELLED' | 'CONFIRMED'
  ) => {
    setActionLoadingId(appointment.id);
    try {
      await axios.patch(
        `${API_BASE}/admin/appointments/${appointment.id}/status`,
        { status },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      await fetchAdminData();
      showToast('success', `Session marked as ${status}.`);
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to update appointment.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handlePublishAnnouncement = async (payload: {
    title: string;
    message: string;
    audience: 'ALL' | 'PATIENTS' | 'DOCTORS';
    priority: 'INFO' | 'WARNING' | 'URGENT';
  }) => {
    setIsSendingBroadcast(true);
    try {
      const res = await axios.post(`${API_BASE}/admin/announcements`, payload, {
        headers: { Authorization: `Bearer ${token}` },
      });
      await fetchAdminData();
      showToast(
        'success',
        `Broadcast published to ${payload.audience} (${res.data.notifiedCount ?? 0} push recipients).`
      );
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to publish announcement.');
    } finally {
      setIsSendingBroadcast(false);
    }
  };

  const handleToggleAnnouncement = async (id: string) => {
    try {
      await axios.patch(
        `${API_BASE}/admin/announcements/${id}/toggle`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      await fetchAdminData();
      showToast('success', 'Announcement status updated.');
    } catch {
      showToast('error', 'Failed to update announcement.');
    }
  };

  const filteredDoctors = useMemo(() => {
    return allDoctors.filter((doc) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        !q ||
        doc.user.fullName.toLowerCase().includes(q) ||
        doc.specialty.toLowerCase().includes(q) ||
        (doc.hospitalAffiliation || '').toLowerCase().includes(q) ||
        doc.licenseNumber.toLowerCase().includes(q);
      const matchesStatus = statusFilter ? doc.verificationStatus === statusFilter : true;
      return matchesSearch && matchesStatus;
    });
  }, [allDoctors, searchQuery, statusFilter]);

  const specialtyCounts = useMemo(() => {
    const map: Record<string, number> = {};
    allDoctors.forEach((doc) => {
      map[doc.specialty] = (map[doc.specialty] || 0) + 1;
    });
    return Object.entries(map)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [allDoctors]);

  const getStatusBadge = (status: DoctorProfile['verificationStatus']) => {
    switch (status) {
      case 'APPROVED':
        return {
          wrap: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
          dot: 'bg-emerald-500',
          label: 'Approved',
        };
      case 'PENDING':
        return {
          wrap: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
          dot: 'bg-amber-500',
          label: 'Pending',
        };
      case 'SUSPENDED':
        return {
          wrap: 'bg-orange-50 text-orange-700 ring-1 ring-inset ring-orange-600/20',
          dot: 'bg-orange-500',
          label: 'Suspended',
        };
      default:
        return {
          wrap: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20',
          dot: 'bg-rose-500',
          label: 'Rejected',
        };
    }
  };

  const getInitials = (name: string) =>
    name
      .replace(/^Dr\.\s*/i, '')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0].toUpperCase())
      .join('');

  // ======================== SPLIT-SCREEN LOGIN ========================
  if (!token) {
    return (
      <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-white">
        {/* Left Clinical Brand Panel */}
        <div className="hidden lg:flex lg:col-span-5 bg-[#0B1120] text-white p-12 flex-col justify-between relative overflow-hidden">
          <div className="absolute -top-24 -right-24 w-80 h-80 rounded-full bg-teal-500/10 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />

          <div className="relative z-10 flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-600 flex items-center justify-center shadow-lg shadow-teal-500/25">
              <ShieldCheck className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight">TeleDoc Ghana</h1>
              <p className="text-[11px] font-semibold text-teal-400 uppercase tracking-widest">
                Super Admin Console
              </p>
            </div>
          </div>

          <div className="relative z-10 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-medium text-teal-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Ghana Telemedicine Governance
            </div>
            <h2 className="text-3xl font-extrabold leading-tight tracking-tight">
              Clinical accreditation, specialties & patient care in one console.
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed max-w-md">
              Verify Medical &amp; Dental Council (MDC) licenses, manage hospital affiliations privately,
              configure active specialties, and monitor platform health across Ghana.
            </p>

            <div className="grid grid-cols-2 gap-3 pt-4">
              <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10">
                <Stethoscope className="w-5 h-5 text-teal-400 mb-2" />
                <div className="text-sm font-bold">MDC Accreditation</div>
                <div className="text-xs text-slate-400 mt-0.5">Strict credential gating</div>
              </div>
              <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10">
                <Lock className="w-5 h-5 text-emerald-400 mb-2" />
                <div className="text-sm font-bold">Privacy Controls</div>
                <div className="text-xs text-slate-400 mt-0.5">Admin-only hospital records</div>
              </div>
            </div>
          </div>

          <div className="relative z-10 text-xs text-slate-500">
            © {new Date().getFullYear()} TeleDoc Ghana · Accredited Digital Healthcare
          </div>
        </div>

        {/* Right Sign-In Form */}
        <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-12 bg-[#F6F8FA]">
          <div className="w-full max-w-md bg-white rounded-3xl p-8 sm:p-10 border border-slate-200/80 shadow-xl shadow-slate-900/5">
            <div className="flex items-center gap-3 mb-7 lg:hidden">
              <div className="w-10 h-10 rounded-xl bg-teal-600 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold text-slate-900">TeleDoc Ghana</h1>
                <p className="text-[11px] font-bold text-teal-600 uppercase tracking-wider">
                  Super Admin
                </p>
              </div>
            </div>

            <div className="mb-7">
              <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                Sign in to console
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Enter your Super Administrator credentials to continue.
              </p>
            </div>

            {loginError && (
              <div className="mb-5 p-3.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-semibold flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Admin Email or Phone
                </label>
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  required
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500 transition"
                  placeholder="admin@teledoc.gh"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="w-full pl-4 pr-11 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-medium text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500 transition"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoggingIn}
                className="w-full py-3.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold text-sm shadow-lg shadow-teal-600/20 transition flex items-center justify-center gap-2 disabled:opacity-60 mt-2"
              >
                <span>{isLoggingIn ? 'Signing in...' : 'Access Admin Dashboard'}</span>
                {!isLoggingIn && <ChevronRight className="w-4 h-4" />}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-100 text-center text-xs text-slate-400">
              Demo credentials prefilled ·{' '}
              <span className="font-mono text-slate-600">admin@teledoc.gh</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ======================== MAIN ADMIN SHELL ========================
  const navItems: {
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    section: 'MAIN' | 'FINANCE' | 'CONFIG';
  }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard, section: 'MAIN' },
    {
      id: 'pending',
      label: 'Pending Approvals',
      icon: Clock,
      badge: pendingDoctors.length,
      section: 'MAIN',
    },
    { id: 'doctors', label: 'Doctor Registry', icon: Stethoscope, section: 'MAIN' },
    { id: 'patients', label: 'Patients', icon: Users, section: 'MAIN' },
    { id: 'appointments', label: 'Appointments', icon: Calendar, section: 'MAIN' },
    { id: 'billing', label: 'Billing & MoMo', icon: CreditCard, section: 'FINANCE' },
    { id: 'comms', label: 'Broadcast & Audit', icon: Megaphone, section: 'FINANCE' },
    { id: 'specialties', label: 'Medical Specialties', icon: Tags, section: 'CONFIG' },
  ];

  const pageMeta: Record<NavTab, { title: string; subtitle: string }> = {
    overview: {
      title: 'Platform Overview',
      subtitle: 'Real-time clinical operations, clinician verification queue, weekly volume, and top doctors.',
    },
    pending: {
      title: 'Pending Approvals',
      subtitle: 'Inspect MDC medical licenses, hospital affiliations, and certificates before approving.',
    },
    doctors: {
      title: 'Doctor Registry',
      subtitle: 'Search, inspect, suspend, or reactivate clinicians across all regions of Ghana.',
    },
    patients: {
      title: 'Patients & Subscriptions',
      subtitle: 'Monitor registered patients, 90-day free trial countdowns, and override subscription access.',
    },
    appointments: {
      title: 'Appointments Monitor',
      subtitle: 'Track live teleconsultation sessions, filter by date/status, and resolve stuck or disputed bookings.',
    },
    billing: {
      title: 'Hubtel Billing & Revenue',
      subtitle: 'Track MTN MoMo, Telecel Cash, AT Money, and card settlements with one-click CSV accounting export.',
    },
    comms: {
      title: 'Broadcast & Audit Trail',
      subtitle: 'Send platform-wide announcements and review the immutable log of all Super Admin actions.',
    },
    specialties: {
      title: 'Medical Specialties',
      subtitle: 'Manage specialties synced live to mobile clinician sign-ups and patient discovery filters.',
    },
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-[#0B1120] text-slate-300">
      {/* Brand Header */}
      <div className="px-6 py-6 flex items-center justify-between border-b border-white/[0.07]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 flex items-center justify-center shadow-md shadow-teal-500/20">
            <ShieldCheck className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="text-sm font-extrabold text-white tracking-tight">TeleDoc Ghana</div>
            <div className="text-[10px] font-bold text-teal-400 uppercase tracking-widest">
              Admin Console
            </div>
          </div>
        </div>
        <button
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-lg"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <div className="flex-1 px-4 py-6 space-y-6 overflow-y-auto">
        <div>
          <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">
            Operations
          </div>
          <div className="space-y-1">
            {navItems
              .filter((i) => i.section === 'MAIN')
              .map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13px] font-semibold transition ${
                      active
                        ? 'bg-teal-500/15 text-teal-300 border border-teal-500/25'
                        : 'text-slate-400 hover:text-white hover:bg-white/[0.04] border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className={`w-4 h-4 ${active ? 'text-teal-400' : 'text-slate-500'}`} />
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="px-2 py-0.5 text-[10px] font-extrabold rounded-full bg-amber-500 text-slate-950">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
          </div>
        </div>

        <div>
          <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">
            Finance &amp; Governance
          </div>
          <div className="space-y-1">
            {navItems
              .filter((i) => i.section === 'FINANCE')
              .map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13px] font-semibold transition ${
                      active
                        ? 'bg-teal-500/15 text-teal-300 border border-teal-500/25'
                        : 'text-slate-400 hover:text-white hover:bg-white/[0.04] border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className={`w-4 h-4 ${active ? 'text-teal-400' : 'text-slate-500'}`} />
                      <span>{item.label}</span>
                    </span>
                  </button>
                );
              })}
          </div>
        </div>

        <div>
          <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">
            Configuration
          </div>
          <div className="space-y-1">
            {navItems
              .filter((i) => i.section === 'CONFIG')
              .map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13px] font-semibold transition ${
                      active
                        ? 'bg-teal-500/15 text-teal-300 border border-teal-500/25'
                        : 'text-slate-400 hover:text-white hover:bg-white/[0.04] border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className={`w-4 h-4 ${active ? 'text-teal-400' : 'text-slate-500'}`} />
                      <span>{item.label}</span>
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">{specialties.length}</span>
                  </button>
                );
              })}
          </div>
        </div>
      </div>

      {/* Admin Footer Profile */}
      <div className="p-4 border-t border-white/[0.07]">
        <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-teal-600/25 text-teal-300 font-extrabold text-xs flex items-center justify-center flex-shrink-0">
            {getInitials(adminUser?.fullName || 'SA')}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-bold text-white truncate">
              {adminUser?.fullName || 'Super Admin'}
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {adminUser?.email || 'admin@teledoc.gh'}
            </div>
          </div>
          <button
            onClick={handleLogout}
            title="Sign Out"
            className="p-2 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F6F8FA]">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-[264px] flex-shrink-0 fixed inset-y-0 left-0 z-30">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-full z-10">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-[264px] flex flex-col min-h-screen">
        {/* Sticky Topbar */}
        <header className="sticky top-0 z-20 bg-white/85 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-base font-extrabold text-slate-900 tracking-tight">
                {pageMeta[activeTab].title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center relative w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeTab !== 'doctors' && e.target.value.trim()) {
                    setActiveTab('doctors');
                  }
                }}
                placeholder="Quick search clinicians..."
                className="w-full pl-9 pr-3 py-1.5 bg-slate-100/80 border border-slate-200/80 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-500 transition"
              />
            </div>

            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/70 text-[11px] font-bold text-emerald-700">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              API Online
            </div>

            <button
              onClick={fetchAdminData}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 transition shadow-sm"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-teal-600' : ''}`} />
              <span className="hidden sm:inline">Sync</span>
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* Page Intro Subtitle */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              {pageMeta[activeTab].subtitle}
            </p>
            {activeTab === 'overview' && pendingDoctors.length > 0 && (
              <button
                onClick={() => setActiveTab('pending')}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-3 py-1.5 rounded-xl transition w-fit"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{pendingDoctors.length} pending verification</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* ================= TAB 1: OVERVIEW ================= */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Executive KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md transition">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold text-slate-500">Verified Clinicians</span>
                    <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
                      <Stethoscope className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-3xl font-extrabold text-slate-900 tabular-nums tracking-tight">
                    {stats?.activeDoctors ?? 0}
                  </div>
                  <div className="text-xs text-emerald-600 font-semibold mt-1.5 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Active in patient directory</span>
                  </div>
                </div>

                <button
                  onClick={() => setActiveTab('pending')}
                  className="text-left bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md hover:border-amber-300 transition"
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold text-slate-500">Pending Review</span>
                    <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                      <Clock className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-3xl font-extrabold text-amber-600 tabular-nums tracking-tight">
                    {stats?.pendingDoctorVerifications ?? pendingDoctors.length}
                  </div>
                  <div className="text-xs text-slate-500 font-medium mt-1.5 flex items-center gap-1">
                    <span>Click to review credentials</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </div>
                </button>

                <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md transition">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold text-slate-500">Registered Patients</span>
                    <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
                      <Users className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-3xl font-extrabold text-slate-900 tabular-nums tracking-tight">
                    {stats?.totalPatients ?? 0}
                  </div>
                  <div className="text-xs text-slate-500 font-medium mt-1.5 flex items-center gap-1">
                    <Activity className="w-3.5 h-3.5 text-sky-500" />
                    <span>{stats?.totalConsultations ?? 0} total consultations</span>
                  </div>
                </div>

                <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md transition">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold text-slate-500">Hubtel Revenue</span>
                    <div className="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center">
                      <CreditCard className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-3xl font-extrabold text-slate-900 tabular-nums tracking-tight">
                    GHS {(stats?.totalRevenueGhs ?? 0).toFixed(0)}
                  </div>
                  <div className="text-xs text-slate-500 font-medium mt-1.5 flex items-center justify-between">
                    <span>{stats?.activePaidSubscriptions ?? 0} active paid plans</span>
                    <span className="font-mono font-bold text-rose-600">
                      {stats?.cancellationRate ?? 0}% cancel
                    </span>
                  </div>
                </div>
              </div>

              {/* Weekly Consultation Volume + Top-Booked Clinicians */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Weekly Volume Chart */}
                <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
                  <div className="flex items-center justify-between mb-5">
                    <div>
                      <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                        <BarChart3 className="w-4 h-4 text-teal-600" />
                        Weekly Consultation Volume
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Scheduled sessions across the last 7 days · {stats?.completedConsultations ?? 0}{' '}
                        completed overall
                      </p>
                    </div>
                    <button
                      onClick={() => setActiveTab('appointments')}
                      className="text-xs font-bold text-teal-600 hover:text-teal-700"
                    >
                      Monitor live
                    </button>
                  </div>

                  {(() => {
                    const vol = stats?.weeklyVolume || [];
                    const maxCount = Math.max(1, ...vol.map((v) => v.count));
                    return (
                      <div className="grid grid-cols-7 gap-3 items-end h-36 pt-3">
                        {vol.map((day) => {
                          const pct = day.count > 0 ? Math.max(14, Math.round((day.count / maxCount) * 100)) : 6;
                          return (
                            <div
                              key={day.date}
                              className="flex flex-col items-center h-full justify-end gap-1.5"
                            >
                              <span className="text-[11px] font-mono font-bold text-slate-700">
                                {day.count}
                              </span>
                              <div className="w-full max-w-[38px] flex-1 flex items-end bg-slate-100 rounded-xl overflow-hidden">
                                <div
                                  className={`w-full rounded-t-xl transition-all duration-500 ${
                                    day.count > 0
                                      ? 'bg-gradient-to-t from-teal-600 to-teal-400'
                                      : 'bg-slate-200'
                                  }`}
                                  style={{ height: `${pct}%` }}
                                />
                              </div>
                              <span className="text-[11px] font-semibold text-slate-500">
                                {day.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>

                {/* Top-Booked Clinicians */}
                <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                        <Trophy className="w-4 h-4 text-amber-500" />
                        Top-Booked Clinicians
                      </h2>
                      <p className="text-xs text-slate-500">Highest consultation activity</p>
                    </div>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {(stats?.topDoctors || []).map((doc, idx) => (
                      <div
                        key={doc.doctorId}
                        className="px-6 py-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-6 h-6 rounded-lg bg-slate-100 text-slate-700 font-mono text-[11px] font-extrabold flex items-center justify-center flex-shrink-0">
                            #{idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate">
                              {doc.fullName}
                            </div>
                            <div className="text-[11px] text-teal-600 font-semibold truncate">
                              {doc.specialty}
                            </div>
                          </div>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <div className="text-xs font-mono font-extrabold text-slate-900">
                            {doc.totalBookings} visits
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {doc.completed} completed
                          </div>
                        </div>
                      </div>
                    ))}
                    {(!stats?.topDoctors || stats.topDoctors.length === 0) && (
                      <div className="p-8 text-center text-xs text-slate-400">
                        Consultation rankings will appear as patients book visits.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Lower Analytics Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Pending Approvals Quick Panel */}
                <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col">
                  <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-extrabold text-slate-900">
                        Verification Queue
                      </h2>
                      <p className="text-xs text-slate-500">
                        Clinicians awaiting MDC license approval
                      </p>
                    </div>
                    <button
                      onClick={() => setActiveTab('pending')}
                      className="text-xs font-bold text-teal-600 hover:text-teal-700"
                    >
                      View all
                    </button>
                  </div>

                  {pendingDoctors.length === 0 ? (
                    <div className="p-10 text-center flex-1 flex flex-col items-center justify-center">
                      <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3">
                        <CheckCircle2 className="w-6 h-6" />
                      </div>
                      <div className="text-sm font-bold text-slate-900">All caught up</div>
                      <p className="text-xs text-slate-500 mt-1">
                        Zero pending clinician applications right now.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {pendingDoctors.slice(0, 4).map((doc) => (
                        <div
                          key={doc.id}
                          className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 font-extrabold text-xs flex items-center justify-center flex-shrink-0">
                              {getInitials(doc.user.fullName)}
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-slate-900 truncate">
                                {doc.user.fullName}
                              </div>
                              <div className="text-xs text-slate-500 truncate">
                                {doc.specialty} ·{' '}
                                <span className="font-mono text-slate-600">{doc.licenseNumber}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 flex-shrink-0">
                            <button
                              onClick={() => setInspectingDoctor(doc)}
                              className="px-3 py-1.5 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition"
                            >
                              Inspect
                            </button>
                            <button
                              onClick={() => handleApprove(doc)}
                              disabled={actionLoadingId === doc.id}
                              className="px-3 py-1.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition disabled:opacity-50"
                            >
                              {actionLoadingId === doc.id ? '...' : 'Approve'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Specialty Distribution */}
                <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-extrabold text-slate-900">
                        Specialty Coverage
                      </h2>
                      <p className="text-xs text-slate-500">
                        {specialties.length} active specialties configured
                      </p>
                    </div>
                    <button
                      onClick={() => setActiveTab('specialties')}
                      className="text-xs font-bold text-teal-600 hover:text-teal-700"
                    >
                      Manage
                    </button>
                  </div>

                  <div className="p-6 space-y-4">
                    {specialtyCounts.slice(0, 6).map((item) => {
                      const pct = Math.max(
                        12,
                        Math.round((item.count / Math.max(1, allDoctors.length)) * 100)
                      );
                      return (
                        <div key={item.name}>
                          <div className="flex items-center justify-between text-xs mb-1.5">
                            <span className="font-bold text-slate-700">{item.name}</span>
                            <span className="font-mono font-bold text-slate-500">
                              {item.count} {item.count === 1 ? 'doctor' : 'doctors'}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                    {specialtyCounts.length === 0 && (
                      <div className="text-xs text-slate-400 text-center py-6">
                        No clinicians registered yet.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 2: PENDING APPROVALS ================= */}
          {activeTab === 'pending' && (
            <div>
              {pendingDoctors.length === 0 ? (
                <div className="bg-white rounded-2xl p-14 text-center border border-slate-200/80 shadow-sm">
                  <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-4">
                    <CheckCircle2 className="w-7 h-7" />
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Verification Queue is Clear
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                    All submitted clinician credentials have been reviewed. New doctor applications
                    will appear here automatically.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {pendingDoctors.map((doctor) => (
                    <div
                      key={doctor.id}
                      className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 flex flex-col justify-between hover:shadow-md transition"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3.5">
                            <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-700 font-extrabold text-sm flex items-center justify-center">
                              {getInitials(doctor.user.fullName)}
                            </div>
                            <div>
                              <h3 className="text-base font-extrabold text-slate-900">
                                {doctor.user.fullName}
                              </h3>
                              <p className="text-xs font-bold text-teal-600">{doctor.specialty}</p>
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                            Pending
                          </span>
                        </div>

                        <div className="mt-5 grid grid-cols-2 gap-3 bg-slate-50 rounded-xl p-3.5 border border-slate-100">
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              MDC License
                            </div>
                            <div className="font-mono text-xs font-bold text-slate-900 mt-0.5">
                              {doctor.licenseNumber}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Experience
                            </div>
                            <div className="text-xs font-bold text-slate-900 mt-0.5">
                              {doctor.yearsOfExperience} years
                            </div>
                          </div>
                          <div className="col-span-2 pt-2 border-t border-slate-200/70">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                Hospital Affiliation
                              </span>
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500">
                                <Lock className="w-2.5 h-2.5" /> Private from patients
                              </span>
                            </div>
                            <div className="text-xs font-bold text-slate-800 mt-0.5 flex items-center gap-1.5">
                              <Building2 className="w-3.5 h-3.5 text-slate-400" />
                              {doctor.hospitalAffiliation || 'Not provided'}
                            </div>
                          </div>
                        </div>

                        {doctor.bio && (
                          <p className="mt-4 text-xs text-slate-600 leading-relaxed line-clamp-2">
                            {doctor.bio}
                          </p>
                        )}

                        {doctor.documentUrls?.length > 0 && (
                          <div className="mt-4 flex flex-wrap gap-2">
                            {doctor.documentUrls.map((url, idx) => (
                              <a
                                key={idx}
                                href={url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
                              >
                                <FileText className="w-3.5 h-3.5 text-teal-600" />
                                <span>Certificate #{idx + 1}</span>
                              </a>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-6 pt-4 border-t border-slate-100 flex items-center gap-2.5">
                        <button
                          onClick={() => handleApprove(doctor)}
                          disabled={actionLoadingId === doctor.id}
                          className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold text-xs shadow-sm transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{actionLoadingId === doctor.id ? 'Approving...' : 'Approve Clinician'}</span>
                        </button>
                        <button
                          onClick={() => {
                            setRejectingDoctor(doctor);
                            setRejectReason('');
                          }}
                          disabled={actionLoadingId === doctor.id}
                          className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl font-bold text-xs transition flex items-center gap-1.5"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ================= TAB 3: DOCTOR REGISTRY ================= */}
          {activeTab === 'doctors' && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
              {/* Filter Bar */}
              <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search clinician, specialty, hospital, or MDC license..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-500 transition"
                  />
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    { value: '', label: 'All' },
                    { value: 'APPROVED', label: 'Approved' },
                    { value: 'PENDING', label: 'Pending' },
                    { value: 'SUSPENDED', label: 'Suspended' },
                    { value: 'REJECTED', label: 'Rejected' },
                  ].map((pill) => {
                    const active = statusFilter === pill.value;
                    return (
                      <button
                        key={pill.label}
                        onClick={() => setStatusFilter(pill.value)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                          active
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {pill.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Clean Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-6 py-3.5">Clinician</th>
                      <th className="px-6 py-3.5">Specialty</th>
                      <th className="px-6 py-3.5">MDC License</th>
                      <th className="px-6 py-3.5">
                        <span className="inline-flex items-center gap-1">
                          Hospital <Lock className="w-3 h-3 text-slate-400" />
                        </span>
                      </th>
                      <th className="px-6 py-3.5">Status</th>
                      <th className="px-6 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredDoctors.map((doc) => {
                      const badge = getStatusBadge(doc.verificationStatus);
                      return (
                        <tr
                          key={doc.id}
                          onClick={() => setInspectingDoctor(doc)}
                          className="hover:bg-slate-50/90 transition cursor-pointer"
                        >
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 font-extrabold text-xs flex items-center justify-center flex-shrink-0">
                                {getInitials(doc.user.fullName)}
                              </div>
                              <div>
                                <div className="font-bold text-slate-900">{doc.user.fullName}</div>
                                <div className="text-[11px] text-slate-400">{doc.user.phoneNumber}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <span className="inline-flex px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold">
                              {doc.specialty}
                            </span>
                          </td>
                          <td className="px-6 py-4 font-mono font-semibold text-slate-700">
                            {doc.licenseNumber}
                          </td>
                          <td className="px-6 py-4 text-slate-600 max-w-[200px] truncate">
                            {doc.hospitalAffiliation || 'Private Practice'}
                          </td>
                          <td className="px-6 py-4">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${badge.wrap}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                              {badge.label}
                            </span>
                          </td>
                          <td
                            className="px-6 py-4 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => setInspectingDoctor(doc)}
                                className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
                              >
                                Details
                              </button>
                              {doc.verificationStatus === 'APPROVED' ? (
                                <button
                                  onClick={() => handleSuspend(doc)}
                                  disabled={actionLoadingId === doc.id}
                                  className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 transition disabled:opacity-50"
                                >
                                  {actionLoadingId === doc.id ? '...' : 'Suspend'}
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleApprove(doc)}
                                  disabled={actionLoadingId === doc.id}
                                  className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-teal-700 bg-teal-50 hover:bg-teal-100 transition disabled:opacity-50"
                                >
                                  {actionLoadingId === doc.id
                                    ? '...'
                                    : doc.verificationStatus === 'PENDING'
                                    ? 'Approve'
                                    : 'Reactivate'}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredDoctors.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-6 py-12 text-center text-xs text-slate-400">
                          No clinicians match your current search or filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= TAB: PATIENTS ================= */}
          {activeTab === 'patients' && (
            <PatientsTab
              patients={patients}
              actionLoadingId={actionLoadingId}
              onSubscriptionAction={handlePatientSubscription}
            />
          )}

          {/* ================= TAB: APPOINTMENTS ================= */}
          {activeTab === 'appointments' && (
            <AppointmentsTab
              appointments={appointments}
              actionLoadingId={actionLoadingId}
              onUpdateStatus={handleUpdateAppointmentStatus}
            />
          )}

          {/* ================= TAB: BILLING & MOMO ================= */}
          {activeTab === 'billing' && (
            <BillingTab summary={billingSummary} transactions={transactions} />
          )}

          {/* ================= TAB: BROADCAST & AUDIT ================= */}
          {activeTab === 'comms' && (
            <BroadcastAuditTab
              announcements={announcements}
              auditLogs={auditLogs}
              isSendingBroadcast={isSendingBroadcast}
              onPublishAnnouncement={handlePublishAnnouncement}
              onToggleAnnouncement={handleToggleAnnouncement}
            />
          )}

          {/* ================= TAB 4: SPECIALTIES ================= */}
          {activeTab === 'specialties' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Create Form */}
              <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 h-fit">
                <div className="flex items-center gap-2.5 mb-2">
                  <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
                    <Plus className="w-4 h-4" />
                  </div>
                  <h2 className="text-sm font-extrabold text-slate-900">New Medical Specialty</h2>
                </div>
                <p className="text-xs text-slate-500 mb-5 leading-relaxed">
                  Added specialties appear immediately in the mobile Clinician Application wizard and
                  Patient Doctor Discovery filters.
                </p>

                <form onSubmit={handleAddSpecialty} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Specialty Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={newSpecialtyName}
                      onChange={(e) => setNewSpecialtyName(e.target.value)}
                      placeholder="e.g. Neurology, ENT, Urology"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-500 transition"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Description (Optional)
                    </label>
                    <textarea
                      rows={3}
                      value={newSpecialtyDesc}
                      onChange={(e) => setNewSpecialtyDesc(e.target.value)}
                      placeholder="Brief clinical scope for patients and applicants..."
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-500 transition"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isAddingSpecialty}
                    className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold text-xs shadow-sm transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isAddingSpecialty ? 'Adding...' : 'Add Specialty'}</span>
                  </button>
                </form>
              </div>

              {/* Active Specialties List */}
              <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900">
                      Active Specialties ({specialties.length})
                    </h2>
                    <p className="text-xs text-slate-500">Live directory synced to mobile clients</p>
                  </div>
                </div>

                <div className="divide-y divide-slate-100">
                  {specialties.map((spec) => {
                    const count = allDoctors.filter((d) => d.specialty === spec.name).length;
                    return (
                      <div
                        key={spec.id}
                        className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-slate-50/80 transition"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="text-sm font-bold text-slate-900">{spec.name}</span>
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-mono font-bold text-slate-600">
                              {count} {count === 1 ? 'clinician' : 'clinicians'}
                            </span>
                            {!spec.isActive && (
                              <span className="px-2 py-0.5 rounded-full bg-slate-200 text-[10px] font-bold text-slate-600">
                                Hidden
                              </span>
                            )}
                          </div>
                          {spec.description && (
                            <p className="text-xs text-slate-500 mt-0.5">{spec.description}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1 flex-shrink-0">
                          <button
                            onClick={() => openEditSpecialty(spec)}
                            className="p-2 text-slate-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition"
                            title="Edit specialty"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setDeletingSpecialty(spec)}
                            className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                            title="Remove specialty"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {specialties.length === 0 && (
                    <div className="p-12 text-center text-xs text-slate-400">
                      No specialties configured yet.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ================= DOCTOR INSPECTOR SLIDE-OVER DRAWER ================= */}
      {inspectingDoctor && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm"
            onClick={() => setInspectingDoctor(null)}
          />
          <div className="relative w-full max-w-md bg-white h-full shadow-2xl flex flex-col z-10 overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">Clinician Profile Inspector</h3>
              <button
                onClick={() => setInspectingDoctor(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-teal-50 text-teal-700 font-extrabold text-lg flex items-center justify-center">
                  {getInitials(inspectingDoctor.user.fullName)}
                </div>
                <div>
                  <h4 className="text-base font-extrabold text-slate-900">
                    {inspectingDoctor.user.fullName}
                  </h4>
                  <p className="text-xs font-bold text-teal-600">{inspectingDoctor.specialty}</p>
                  <div className="mt-1.5">
                    {(() => {
                      const b = getStatusBadge(inspectingDoctor.verificationStatus);
                      return (
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${b.wrap}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${b.dot}`} />
                          {b.label}
                        </span>
                      );
                    })()}
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200/70 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-slate-400" /> MDC License
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {inspectingDoctor.licenseNumber}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-slate-400" /> Hospital (Private)
                  </span>
                  <span className="font-bold text-slate-900 text-right max-w-[200px]">
                    {inspectingDoctor.hospitalAffiliation || 'Not set'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400" /> Phone
                  </span>
                  <span className="font-semibold text-slate-800">
                    {inspectingDoctor.user.phoneNumber}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-slate-400" /> Email
                  </span>
                  <span className="font-semibold text-slate-800">{inspectingDoctor.user.email}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Experience</span>
                  <span className="font-bold text-slate-900">
                    {inspectingDoctor.yearsOfExperience} years
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Consultation Fee</span>
                  <span className="font-bold text-slate-900">
                    {Number(inspectingDoctor.consultationFee) === 0
                      ? 'Included in Plan'
                      : `GHS ${inspectingDoctor.consultationFee}`}
                  </span>
                </div>
              </div>

              {inspectingDoctor.bio && (
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Clinical Bio
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                    {inspectingDoctor.bio}
                  </p>
                </div>
              )}

              {inspectingDoctor.documentUrls?.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Uploaded Certificates
                  </div>
                  <div className="space-y-2">
                    {inspectingDoctor.documentUrls.map((url, idx) => (
                      <a
                        key={idx}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
                      >
                        <span className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-teal-600" />
                          Credential Document #{idx + 1}
                        </span>
                        <span className="text-teal-600 font-bold">Open</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="p-5 border-t border-slate-200 bg-slate-50 flex items-center gap-2.5">
              {inspectingDoctor.verificationStatus === 'APPROVED' ? (
                <button
                  onClick={() => handleSuspend(inspectingDoctor)}
                  disabled={actionLoadingId === inspectingDoctor.id}
                  className="w-full py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition"
                >
                  <Ban className="w-4 h-4" />
                  <span>Suspend Clinician</span>
                </button>
              ) : (
                <>
                  <button
                    onClick={() => handleApprove(inspectingDoctor)}
                    disabled={actionLoadingId === inspectingDoctor.id}
                    className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>
                      {inspectingDoctor.verificationStatus === 'PENDING'
                        ? 'Approve Clinician'
                        : 'Reactivate Clinician'}
                    </span>
                  </button>
                  {inspectingDoctor.verificationStatus === 'PENDING' && (
                    <button
                      onClick={() => {
                        setRejectingDoctor(inspectingDoctor);
                        setRejectReason('');
                      }}
                      className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl font-bold text-xs transition"
                    >
                      Reject
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= REJECT REASON MODAL ================= */}
      {rejectingDoctor && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Reject Application</h3>
                <p className="text-xs text-slate-500 mt-0.5">{rejectingDoctor.user.fullName}</p>
              </div>
              <button
                onClick={() => setRejectingDoctor(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="State why this application cannot be approved (e.g. MDC license could not be verified)..."
              className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-500"
            />

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setRejectingDoctor(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                onClick={handleRejectConfirm}
                disabled={!rejectReason.trim() || actionLoadingId === rejectingDoctor.id}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl disabled:opacity-50"
              >
                {actionLoadingId === rejectingDoctor.id ? 'Rejecting...' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= EDIT SPECIALTY MODAL ================= */}
      {editingSpecialty && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Edit Specialty</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Renaming automatically updates existing doctors under this specialty.
                </p>
              </div>
              <button
                onClick={() => setEditingSpecialty(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateSpecialty} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Specialty Name *
                </label>
                <input
                  type="text"
                  required
                  value={editSpecName}
                  onChange={(e) => setEditSpecName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-500 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={editSpecDesc}
                  onChange={(e) => setEditSpecDesc(e.target.value)}
                  placeholder="Brief clinical focus..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-500 transition"
                />
              </div>

              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <div>
                  <div className="text-xs font-bold text-slate-800">Visible on Mobile App</div>
                  <div className="text-[11px] text-slate-500">
                    Show in patient discovery filters &amp; clinician sign-up
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={editSpecActive}
                  onChange={(e) => setEditSpecActive(e.target.checked)}
                  className="w-4 h-4 accent-teal-600 rounded"
                />
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingSpecialty(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingSpecialty || !editSpecName.trim()}
                  className="px-4 py-2 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-xl disabled:opacity-50"
                >
                  {isUpdatingSpecialty ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= DELETE SPECIALTY MODAL ================= */}
      {deletingSpecialty && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <h3 className="text-base font-extrabold text-slate-900">Remove Specialty</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Are you sure you want to remove{' '}
              <span className="font-bold text-slate-800">{deletingSpecialty.name}</span> from active
              specialties? Existing doctors will keep their profile label, but new applicants will no
              longer see it in the picker.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setDeletingSpecialty(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteSpecialtyConfirm}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= FLOATING TOAST NOTIFICATION ================= */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50">
          <div
            className={`flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-xl border text-xs font-bold ${
              toast.type === 'success'
                ? 'bg-slate-900 text-white border-slate-800'
                : 'bg-rose-600 text-white border-rose-500'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-teal-400 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-white flex-shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
}
