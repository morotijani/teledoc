export interface DoctorProfile {
  id: string;
  userId: string;
  specialty: string;
  subSpecialty?: string;
  licenseNumber: string;
  hospitalAffiliation?: string;
  yearsOfExperience: number;
  bio?: string;
  consultationFee: number;
  verificationStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
  rejectionReason?: string;
  documentUrls: string[];
  user: {
    id: string;
    fullName: string;
    email: string;
    phoneNumber: string;
    avatarUrl?: string;
    createdAt: string;
  };
}

export interface SpecialtyItem {
  id: string;
  name: string;
  description?: string | null;
  isActive: boolean;
}

export interface PatientRecord {
  id: string;
  fullName: string;
  email: string | null;
  phoneNumber: string;
  avatarUrl?: string | null;
  createdAt: string;
  consultationsCount: number;
  labRecordsCount: number;
  prescriptionsCount: number;
  totalPaidGhs: number;
  subscription: {
    status: 'TRIAL' | 'ACTIVE' | 'EXPIRED' | 'GRACE_PERIOD';
    trialEndsAt: string;
    nextBillingDue?: string | null;
    trialDaysRemaining: number;
  } | null;
}

export interface AdminAppointment {
  id: string;
  scheduledStart: string;
  scheduledEnd: string;
  status: 'PENDING' | 'CONFIRMED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  meetingChannelId: string;
  symptomsDescription?: string | null;
  patient: { id: string; fullName: string; phoneNumber: string };
  doctor: {
    id: string;
    fullName: string;
    phoneNumber: string;
    doctorProfile?: { specialty: string; licenseNumber: string } | null;
  };
  consultation?: { id: string; diagnosis?: string | null; createdAt: string } | null;
  _count?: { chatMessages: number };
}

export interface PaymentTransactionItem {
  id: string;
  transactionRef: string;
  hubtelTransactionId?: string | null;
  amount: number;
  channel?: string | null;
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED';
  createdAt: string;
  patient: {
    id: string;
    fullName: string;
    phoneNumber: string;
    email?: string | null;
  };
}

export interface BillingSummary {
  totalSuccessfulGhs: number;
  successCount: number;
  pendingCount: number;
  failedCount: number;
  monthlyRevenue: { label: string; revenueGhs: number; count: number }[];
}

export interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  audience: 'ALL' | 'PATIENTS' | 'DOCTORS';
  priority: 'INFO' | 'WARNING' | 'URGENT';
  isActive: boolean;
  createdAt: string;
  createdBy: { id: string; fullName: string; email?: string | null };
}

export interface AuditLogItem {
  id: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  targetLabel?: string | null;
  details?: string | null;
  createdAt: string;
  actor: { id: string; fullName: string; email?: string | null };
}

export interface AdminStats {
  totalPatients: number;
  activeDoctors: number;
  pendingDoctorVerifications: number;
  totalConsultations: number;
  completedConsultations: number;
  cancelledConsultations: number;
  cancellationRate: number;
  activePaidSubscriptions: number;
  monthlySubscriptionRateGhs: number;
  totalRevenueGhs: number;
  weeklyVolume: { label: string; date: string; count: number }[];
  topDoctors: {
    doctorId: string;
    fullName: string;
    specialty: string;
    totalBookings: number;
    completed: number;
  }[];
}
