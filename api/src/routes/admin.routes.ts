import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import {
  UserRole,
  DoctorStatus,
  AppointmentStatus,
  SubscriptionStatus,
  PaymentStatus,
} from '@prisma/client';
import { authenticateToken } from '../middleware/auth.middleware';
import { requireRole } from '../middleware/rbac.middleware';
import { sendPushNotification } from '../lib/notifications';

const router = Router();

// Guard all admin routes with authentication and ADMIN role check
router.use(authenticateToken, requireRole([UserRole.ADMIN]));

/**
 * Helper: Record immutable audit log entry for every sensitive admin action
 */
async function logAdminAction(
  actorId: string,
  action: string,
  targetType: string,
  targetId?: string,
  targetLabel?: string,
  details?: string
) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId,
        action,
        targetType,
        targetId: targetId || null,
        targetLabel: targetLabel || null,
        details: details || null,
      },
    });
  } catch (err) {
    console.error('[AuditLog Write Error]', err);
  }
}

/**
 * List doctors pending verification
 */
router.get('/doctors/pending', async (_req: Request, res: Response) => {
  try {
    const pendingDoctors = await prisma.doctorProfile.findMany({
      where: { verificationStatus: DoctorStatus.PENDING },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phoneNumber: true,
            avatarUrl: true,
            createdAt: true,
          },
        },
      },
      orderBy: { user: { createdAt: 'desc' } },
    });

    res.json({
      success: true,
      count: pendingDoctors.length,
      doctors: pendingDoctors,
    });
  } catch (error) {
    console.error('[Admin Pending Doctors Error]', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve pending doctors.' });
  }
});

/**
 * List all doctors with optional status filter
 */
router.get('/doctors', async (req: Request, res: Response) => {
  try {
    const { status, specialty } = req.query;

    const doctors = await prisma.doctorProfile.findMany({
      where: {
        ...(status ? { verificationStatus: status as DoctorStatus } : {}),
        ...(specialty ? { specialty: { contains: String(specialty), mode: 'insensitive' } } : {}),
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phoneNumber: true,
            avatarUrl: true,
            createdAt: true,
          },
        },
        verifiedBy: {
          select: { fullName: true, email: true },
        },
      },
      orderBy: { user: { createdAt: 'desc' } },
    });

    res.json({
      success: true,
      count: doctors.length,
      doctors,
    });
  } catch (error) {
    console.error('[Admin All Doctors Error]', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve doctors.' });
  }
});

/**
 * Approve Doctor Credentials
 */
router.post('/doctors/:id/approve', async (req: Request, res: Response) => {
  try {
    const doctorProfileId = String(req.params.id);

    const doctorProfile = await prisma.doctorProfile.findUnique({
      where: { id: doctorProfileId },
      include: { user: true },
    });

    if (!doctorProfile) {
      res.status(404).json({ success: false, message: 'Doctor profile not found.' });
      return;
    }

    const updatedProfile = await prisma.doctorProfile.update({
      where: { id: doctorProfileId },
      data: {
        verificationStatus: DoctorStatus.APPROVED,
        verifiedAt: new Date(),
        verifiedById: req.user!.id,
        rejectionReason: null,
      },
    });

    await logAdminAction(
      req.user!.id,
      doctorProfile.verificationStatus === DoctorStatus.SUSPENDED
        ? 'REACTIVATE_DOCTOR'
        : 'APPROVE_DOCTOR',
      'DOCTOR',
      doctorProfile.id,
      doctorProfile.user.fullName,
      `MDC ${doctorProfile.licenseNumber} (${doctorProfile.specialty}) verified and approved.`
    );

    if (doctorProfile.user.fcmToken) {
      await sendPushNotification(
        doctorProfile.user.fcmToken,
        'Credentials Approved!',
        'Your medical credentials have been verified. You can now access your doctor clinical workspace.'
      );
    }

    res.json({
      success: true,
      message: `${doctorProfile.user.fullName} has been approved successfully.`,
      doctor: { ...updatedProfile, user: doctorProfile.user },
    });
  } catch (error) {
    console.error('[Admin Approve Doctor Error]', error);
    res.status(500).json({ success: false, message: 'Failed to approve doctor.' });
  }
});

/**
 * Reject Doctor Credentials
 */
router.post('/doctors/:id/reject', async (req: Request, res: Response) => {
  try {
    const doctorProfileId = String(req.params.id);
    const { reason } = req.body;

    if (!reason || !reason.trim()) {
      res.status(400).json({ success: false, message: 'A rejection reason is required.' });
      return;
    }

    const doctorProfile = await prisma.doctorProfile.findUnique({
      where: { id: doctorProfileId },
      include: { user: true },
    });

    if (!doctorProfile) {
      res.status(404).json({ success: false, message: 'Doctor profile not found.' });
      return;
    }

    const updatedProfile = await prisma.doctorProfile.update({
      where: { id: doctorProfileId },
      data: {
        verificationStatus: DoctorStatus.REJECTED,
        rejectionReason: reason.trim(),
        verifiedById: req.user!.id,
      },
    });

    await logAdminAction(
      req.user!.id,
      'REJECT_DOCTOR',
      'DOCTOR',
      doctorProfile.id,
      doctorProfile.user.fullName,
      `Reason: ${reason.trim()}`
    );

    if (doctorProfile.user.fcmToken) {
      await sendPushNotification(
        doctorProfile.user.fcmToken,
        'Registration Status Update',
        `Your doctor application could not be approved: ${reason.trim()}`
      );
    }

    res.json({
      success: true,
      message: `${doctorProfile.user.fullName} has been rejected.`,
      doctor: { ...updatedProfile, user: doctorProfile.user },
    });
  } catch (error) {
    console.error('[Admin Reject Doctor Error]', error);
    res.status(500).json({ success: false, message: 'Failed to reject doctor.' });
  }
});

/**
 * Suspend Doctor Credentials
 */
router.post('/doctors/:id/suspend', async (req: Request, res: Response) => {
  try {
    const doctorProfileId = String(req.params.id);
    const { reason } = req.body;

    const doctorProfile = await prisma.doctorProfile.findUnique({
      where: { id: doctorProfileId },
      include: { user: true },
    });

    if (!doctorProfile) {
      res.status(404).json({ success: false, message: 'Doctor profile not found.' });
      return;
    }

    const cleanReason = reason?.trim() || 'Suspended by Super Administrator.';
    const updatedProfile = await prisma.doctorProfile.update({
      where: { id: doctorProfileId },
      data: {
        verificationStatus: DoctorStatus.SUSPENDED,
        rejectionReason: cleanReason,
        verifiedById: req.user!.id,
      },
    });

    await logAdminAction(
      req.user!.id,
      'SUSPEND_DOCTOR',
      'DOCTOR',
      doctorProfile.id,
      doctorProfile.user.fullName,
      cleanReason
    );

    res.json({
      success: true,
      message: `${doctorProfile.user.fullName} has been suspended.`,
      doctor: { ...updatedProfile, user: doctorProfile.user },
    });
  } catch (error) {
    console.error('[Admin Suspend Doctor Error]', error);
    res.status(500).json({ success: false, message: 'Failed to suspend doctor.' });
  }
});

/**
 * ================= PATIENTS DIRECTORY & SUBSCRIPTION CONTROLS =================
 */
router.get('/patients', async (req: Request, res: Response) => {
  try {
    const { search, status } = req.query;

    const patients = await prisma.user.findMany({
      where: {
        role: UserRole.PATIENT,
        ...(search
          ? {
              OR: [
                { fullName: { contains: String(search), mode: 'insensitive' } },
                { phoneNumber: { contains: String(search), mode: 'insensitive' } },
                { email: { contains: String(search), mode: 'insensitive' } },
              ],
            }
          : {}),
        ...(status ? { subscription: { status: status as SubscriptionStatus } } : {}),
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phoneNumber: true,
        avatarUrl: true,
        createdAt: true,
        subscription: true,
        _count: {
          select: {
            patientAppointments: true,
            medicalRecords: true,
            patientPrescriptions: true,
          },
        },
        payments: {
          where: { status: PaymentStatus.SUCCESS },
          select: { amount: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const now = new Date();
    const formatted = patients.map((p) => {
      const sub = p.subscription;
      const isTrial = sub?.status === SubscriptionStatus.TRIAL;
      const trialDaysRemaining = sub
        ? Math.max(0, Math.ceil((sub.trialEndsAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)))
        : 0;
      const totalPaidGhs = p.payments.reduce((sum, tx) => sum + Number(tx.amount), 0);

      return {
        id: p.id,
        fullName: p.fullName,
        email: p.email,
        phoneNumber: p.phoneNumber,
        avatarUrl: p.avatarUrl,
        createdAt: p.createdAt,
        consultationsCount: p._count.patientAppointments,
        labRecordsCount: p._count.medicalRecords,
        prescriptionsCount: p._count.patientPrescriptions,
        totalPaidGhs,
        subscription: sub
          ? {
              status: sub.status,
              trialEndsAt: sub.trialEndsAt,
              nextBillingDue: sub.nextBillingDue,
              trialDaysRemaining: isTrial ? trialDaysRemaining : 0,
            }
          : null,
      };
    });

    res.json({
      success: true,
      count: formatted.length,
      patients: formatted,
    });
  } catch (error) {
    console.error('[Admin Patients Error]', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve patients.' });
  }
});

router.post('/patients/:id/subscription', async (req: Request, res: Response) => {
  try {
    const patientId = String(req.params.id);
    const { action, days = 30 } = req.body;

    const patient = await prisma.user.findFirst({
      where: { id: patientId, role: UserRole.PATIENT },
      include: { subscription: true },
    });

    if (!patient) {
      res.status(404).json({ success: false, message: 'Patient not found.' });
      return;
    }

    const now = new Date();
    const durationDays = Math.max(1, Math.min(365, Number(days) || 30));
    const msToAdd = durationDays * 24 * 60 * 60 * 1000;
    let updatedSub;
    let auditDetail = '';

    if (action === 'EXTEND_TRIAL') {
      const baseDate =
        patient.subscription && patient.subscription.trialEndsAt > now
          ? patient.subscription.trialEndsAt
          : now;
      const newTrialEnd = new Date(baseDate.getTime() + msToAdd);

      updatedSub = await prisma.subscription.upsert({
        where: { patientId },
        create: {
          patientId,
          status: SubscriptionStatus.TRIAL,
          trialStartsAt: now,
          trialEndsAt: newTrialEnd,
          amountGhs: 10.0,
        },
        update: {
          status: SubscriptionStatus.TRIAL,
          trialEndsAt: newTrialEnd,
        },
      });
      auditDetail = `Extended trial by +${durationDays} days (until ${newTrialEnd.toDateString()}).`;
    } else if (action === 'GRANT_ACCESS') {
      const nextDue = new Date(now.getTime() + msToAdd);
      updatedSub = await prisma.subscription.upsert({
        where: { patientId },
        create: {
          patientId,
          status: SubscriptionStatus.ACTIVE,
          trialStartsAt: now,
          trialEndsAt: now,
          lastBilledAt: now,
          nextBillingDue: nextDue,
          amountGhs: 10.0,
        },
        update: {
          status: SubscriptionStatus.ACTIVE,
          lastBilledAt: now,
          nextBillingDue: nextDue,
        },
      });
      auditDetail = `Granted active subscription access for ${durationDays} days.`;
    } else if (action === 'REVOKE_ACCESS') {
      const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      updatedSub = await prisma.subscription.upsert({
        where: { patientId },
        create: {
          patientId,
          status: SubscriptionStatus.EXPIRED,
          trialStartsAt: yesterday,
          trialEndsAt: yesterday,
          nextBillingDue: yesterday,
          amountGhs: 10.0,
        },
        update: {
          status: SubscriptionStatus.EXPIRED,
          trialEndsAt: yesterday,
          nextBillingDue: yesterday,
        },
      });
      auditDetail = 'Revoked active trial/subscription access (marked EXPIRED).';
    } else {
      res.status(400).json({ success: false, message: 'Invalid subscription action.' });
      return;
    }

    await logAdminAction(
      req.user!.id,
      action,
      'PATIENT',
      patient.id,
      patient.fullName,
      auditDetail
    );

    res.json({
      success: true,
      message: auditDetail,
      subscription: updatedSub,
    });
  } catch (error) {
    console.error('[Admin Patient Subscription Error]', error);
    res.status(500).json({ success: false, message: 'Failed to update patient subscription.' });
  }
});

/**
 * ================= LIVE APPOINTMENTS & CONSULTATIONS MONITOR =================
 */
router.get('/appointments', async (req: Request, res: Response) => {
  try {
    const { status, dateFrom, dateTo } = req.query;

    const whereClause: any = {};
    if (status) {
      whereClause.status = status as AppointmentStatus;
    }
    if (dateFrom || dateTo) {
      whereClause.scheduledStart = {
        ...(dateFrom ? { gte: new Date(String(dateFrom)) } : {}),
        ...(dateTo ? { lte: new Date(String(dateTo) + 'T23:59:59.999Z') } : {}),
      };
    }

    const appointments = await prisma.appointment.findMany({
      where: whereClause,
      include: {
        patient: {
          select: { id: true, fullName: true, phoneNumber: true },
        },
        doctor: {
          select: {
            id: true,
            fullName: true,
            phoneNumber: true,
            doctorProfile: { select: { specialty: true, licenseNumber: true } },
          },
        },
        consultation: {
          select: { id: true, diagnosis: true, createdAt: true },
        },
        _count: {
          select: { chatMessages: true },
        },
      },
      orderBy: { scheduledStart: 'desc' },
      take: 150,
    });

    res.json({
      success: true,
      count: appointments.length,
      appointments,
    });
  } catch (error) {
    console.error('[Admin Appointments Error]', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve appointments.' });
  }
});

router.patch('/appointments/:id/status', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { status, reason } = req.body;

    if (!['CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].includes(status)) {
      res.status(400).json({ success: false, message: 'Invalid appointment status.' });
      return;
    }

    const existing = await prisma.appointment.findUnique({
      where: { id },
      include: {
        patient: { select: { fullName: true } },
        doctor: { select: { fullName: true } },
      },
    });

    if (!existing) {
      res.status(404).json({ success: false, message: 'Appointment not found.' });
      return;
    }

    const updated = await prisma.appointment.update({
      where: { id },
      data: { status: status as AppointmentStatus },
    });

    await logAdminAction(
      req.user!.id,
      status === 'CANCELLED' ? 'CANCEL_APPOINTMENT' : 'UPDATE_APPOINTMENT',
      'APPOINTMENT',
      id,
      `${existing.patient.fullName} ↔ ${existing.doctor.fullName}`,
      `Status changed ${existing.status} → ${status}${reason ? ` (${reason})` : ''}`
    );

    res.json({
      success: true,
      message: `Appointment status updated to ${status}.`,
      appointment: updated,
    });
  } catch (error) {
    console.error('[Admin Update Appointment Error]', error);
    res.status(500).json({ success: false, message: 'Failed to update appointment status.' });
  }
});

/**
 * ================= PAYMENTS & HUBTEL REVENUE LEDGER =================
 */
router.get('/transactions', async (req: Request, res: Response) => {
  try {
    const { status, channel } = req.query;

    const transactions = await prisma.paymentTransaction.findMany({
      where: {
        ...(status ? { status: status as PaymentStatus } : {}),
        ...(channel ? { channel: { contains: String(channel), mode: 'insensitive' } } : {}),
      },
      include: {
        patient: {
          select: { id: true, fullName: true, phoneNumber: true, email: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    const allTx = await prisma.paymentTransaction.findMany({
      select: { amount: true, status: true, createdAt: true },
    });

    let totalSuccessfulGhs = 0;
    let successCount = 0;
    let pendingCount = 0;
    let failedCount = 0;

    // Build last 6 months revenue buckets
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const now = new Date();
    const monthlyMap = new Map<string, { label: string; revenueGhs: number; count: number }>();

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      monthlyMap.set(key, {
        label: `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`,
        revenueGhs: 0,
        count: 0,
      });
    }

    allTx.forEach((tx) => {
      if (tx.status === PaymentStatus.SUCCESS) {
        const amt = Number(tx.amount);
        totalSuccessfulGhs += amt;
        successCount++;
        const dt = new Date(tx.createdAt);
        const key = `${dt.getFullYear()}-${dt.getMonth()}`;
        const bucket = monthlyMap.get(key);
        if (bucket) {
          bucket.revenueGhs += amt;
          bucket.count += 1;
        }
      } else if (tx.status === PaymentStatus.PENDING) {
        pendingCount++;
      } else if (tx.status === PaymentStatus.FAILED) {
        failedCount++;
      }
    });

    res.json({
      success: true,
      summary: {
        totalSuccessfulGhs,
        successCount,
        pendingCount,
        failedCount,
        monthlyRevenue: Array.from(monthlyMap.values()),
      },
      transactions: transactions.map((t) => ({
        ...t,
        amount: Number(t.amount),
      })),
    });
  } catch (error) {
    console.error('[Admin Transactions Error]', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve payment ledger.' });
  }
});

/**
 * ================= SPECIALTIES MANAGEMENT =================
 */
router.get('/specialties', async (_req: Request, res: Response) => {
  try {
    const specialties = await prisma.specialty.findMany({
      orderBy: { name: 'asc' },
    });

    res.json({
      success: true,
      count: specialties.length,
      specialties,
    });
  } catch (error) {
    console.error('[Admin Specialties Error]', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve specialties.' });
  }
});

router.post('/specialties', async (req: Request, res: Response) => {
  try {
    const { name, description } = req.body;

    if (!name || !String(name).trim()) {
      res.status(400).json({ success: false, message: 'Specialty name is required.' });
      return;
    }

    const cleanName = String(name).trim();
    const existing = await prisma.specialty.findFirst({
      where: { name: { equals: cleanName, mode: 'insensitive' } },
    });

    if (existing) {
      res.status(409).json({ success: false, message: 'This specialty already exists.' });
      return;
    }

    const specialty = await prisma.specialty.create({
      data: {
        name: cleanName,
        description: description ? String(description).trim() : null,
        isActive: true,
      },
    });

    await logAdminAction(
      req.user!.id,
      'CREATE_SPECIALTY',
      'SPECIALTY',
      specialty.id,
      specialty.name,
      specialty.description || 'Added new medical specialty.'
    );

    res.status(201).json({
      success: true,
      message: `Specialty "${specialty.name}" added successfully.`,
      specialty,
    });
  } catch (error) {
    console.error('[Admin Create Specialty Error]', error);
    res.status(500).json({ success: false, message: 'Failed to create specialty.' });
  }
});

router.put('/specialties/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { name, description, isActive } = req.body;

    const existingSpecialty = await prisma.specialty.findUnique({ where: { id } });
    if (!existingSpecialty) {
      res.status(404).json({ success: false, message: 'Specialty not found.' });
      return;
    }

    const cleanName = name !== undefined ? String(name).trim() : existingSpecialty.name;
    if (!cleanName) {
      res.status(400).json({ success: false, message: 'Specialty name cannot be empty.' });
      return;
    }

    if (cleanName.toLowerCase() !== existingSpecialty.name.toLowerCase()) {
      const duplicate = await prisma.specialty.findFirst({
        where: {
          id: { not: id },
          name: { equals: cleanName, mode: 'insensitive' },
        },
      });
      if (duplicate) {
        res.status(409).json({ success: false, message: 'Another specialty with this name already exists.' });
        return;
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const spec = await tx.specialty.update({
        where: { id },
        data: {
          name: cleanName,
          ...(description !== undefined
            ? { description: String(description).trim() || null }
            : {}),
          ...(typeof isActive === 'boolean' ? { isActive } : {}),
        },
      });

      if (cleanName !== existingSpecialty.name) {
        await tx.doctorProfile.updateMany({
          where: { specialty: existingSpecialty.name },
          data: { specialty: cleanName },
        });
      }

      return spec;
    });

    await logAdminAction(
      req.user!.id,
      'UPDATE_SPECIALTY',
      'SPECIALTY',
      updated.id,
      updated.name,
      `Updated specialty${cleanName !== existingSpecialty.name ? ` (renamed from "${existingSpecialty.name}")` : ''}.`
    );

    res.json({
      success: true,
      message: `Specialty "${updated.name}" updated successfully.`,
      specialty: updated,
    });
  } catch (error) {
    console.error('[Admin Update Specialty Error]', error);
    res.status(500).json({ success: false, message: 'Failed to update specialty.' });
  }
});

router.delete('/specialties/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.specialty.findUnique({ where: { id } });
    await prisma.specialty.delete({ where: { id } });

    if (existing) {
      await logAdminAction(
        req.user!.id,
        'DELETE_SPECIALTY',
        'SPECIALTY',
        id,
        existing.name,
        'Removed specialty from active catalog.'
      );
    }

    res.json({ success: true, message: 'Specialty removed.' });
  } catch (error) {
    console.error('[Admin Delete Specialty Error]', error);
    res.status(500).json({ success: false, message: 'Failed to remove specialty.' });
  }
});

/**
 * ================= BROADCAST ANNOUNCEMENTS & IMMUTABLE AUDIT LOG =================
 */
router.get('/announcements', async (_req: Request, res: Response) => {
  try {
    const announcements = await prisma.announcement.findMany({
      include: {
        createdBy: { select: { id: true, fullName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    res.json({
      success: true,
      count: announcements.length,
      announcements,
    });
  } catch (error) {
    console.error('[Admin Announcements Error]', error);
    res.status(500).json({ success: false, message: 'Failed to load announcements.' });
  }
});

router.post('/announcements', async (req: Request, res: Response) => {
  try {
    const { title, message, audience = 'ALL', priority = 'INFO' } = req.body;

    if (!title?.trim() || !message?.trim()) {
      res.status(400).json({ success: false, message: 'Announcement title and message are required.' });
      return;
    }

    const announcement = await prisma.announcement.create({
      data: {
        title: title.trim(),
        message: message.trim(),
        audience: ['ALL', 'PATIENTS', 'DOCTORS'].includes(audience) ? audience : 'ALL',
        priority: ['INFO', 'WARNING', 'URGENT'].includes(priority) ? priority : 'INFO',
        createdById: req.user!.id,
      },
      include: {
        createdBy: { select: { id: true, fullName: true, email: true } },
      },
    });

    // Dispatch push notifications to target audience users who have push tokens
    const roleFilter =
      announcement.audience === 'PATIENTS'
        ? { role: UserRole.PATIENT }
        : announcement.audience === 'DOCTORS'
        ? { role: UserRole.DOCTOR }
        : { role: { in: [UserRole.PATIENT, UserRole.DOCTOR] } };

    const recipients = await prisma.user.findMany({
      where: { ...roleFilter, fcmToken: { not: null } },
      select: { fcmToken: true },
    });

    await Promise.allSettled(
      recipients.map((r) =>
        sendPushNotification(r.fcmToken, announcement.title, announcement.message, {
          type: 'ANNOUNCEMENT',
          announcementId: announcement.id,
        })
      )
    );

    await logAdminAction(
      req.user!.id,
      'SEND_BROADCAST',
      'BROADCAST',
      announcement.id,
      announcement.title,
      `Audience: ${announcement.audience} | Priority: ${announcement.priority} | Push recipients: ${recipients.length}`
    );

    res.status(201).json({
      success: true,
      message: `Broadcast published to ${announcement.audience}.`,
      announcement,
      notifiedCount: recipients.length,
    });
  } catch (error) {
    console.error('[Admin Create Announcement Error]', error);
    res.status(500).json({ success: false, message: 'Failed to publish announcement.' });
  }
});

router.patch('/announcements/:id/toggle', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.announcement.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Announcement not found.' });
      return;
    }

    const updated = await prisma.announcement.update({
      where: { id },
      data: { isActive: !existing.isActive },
    });

    res.json({ success: true, announcement: updated });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to toggle announcement.' });
  }
});

router.get('/audit-logs', async (_req: Request, res: Response) => {
  try {
    const logs = await prisma.auditLog.findMany({
      include: {
        actor: { select: { id: true, fullName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 150,
    });

    res.json({
      success: true,
      count: logs.length,
      logs,
    });
  } catch (error) {
    console.error('[Admin Audit Logs Error]', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve audit logs.' });
  }
});

/**
 * ================= ENHANCED ADMIN METRICS & ANALYTICS OVERVIEW =================
 */
router.get('/stats', async (_req: Request, res: Response) => {
  try {
    const [
      totalPatients,
      totalDoctors,
      pendingDoctors,
      allAppointments,
      activeSubscriptions,
      successfulPayments,
    ] = await Promise.all([
      prisma.user.count({ where: { role: UserRole.PATIENT } }),
      prisma.doctorProfile.count({ where: { verificationStatus: DoctorStatus.APPROVED } }),
      prisma.doctorProfile.count({ where: { verificationStatus: DoctorStatus.PENDING } }),
      prisma.appointment.findMany({
        select: {
          id: true,
          status: true,
          scheduledStart: true,
          doctorId: true,
          doctor: {
            select: {
              fullName: true,
              doctorProfile: { select: { specialty: true } },
            },
          },
        },
      }),
      prisma.subscription.count({ where: { status: SubscriptionStatus.ACTIVE } }),
      prisma.paymentTransaction.aggregate({
        where: { status: PaymentStatus.SUCCESS },
        _sum: { amount: true },
      }),
    ]);

    const totalAppointments = allAppointments.length;
    const cancelledAppointments = allAppointments.filter(
      (a) => a.status === AppointmentStatus.CANCELLED
    ).length;
    const completedAppointments = allAppointments.filter(
      (a) => a.status === AppointmentStatus.COMPLETED
    ).length;
    const cancellationRate =
      totalAppointments > 0 ? Math.round((cancelledAppointments / totalAppointments) * 100) : 0;

    // Weekly Consultation Volume (last 7 days)
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const now = new Date();
    const weeklyVolume: { label: string; date: string; count: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const isoDay = d.toISOString().split('T')[0];
      const count = allAppointments.filter(
        (a) => new Date(a.scheduledStart).toISOString().split('T')[0] === isoDay
      ).length;
      weeklyVolume.push({
        label: dayNames[d.getDay()],
        date: isoDay,
        count,
      });
    }

    // Top-Booked Clinicians Leaderboard
    const doctorStatsMap = new Map<
      string,
      { doctorId: string; fullName: string; specialty: string; totalBookings: number; completed: number }
    >();
    allAppointments.forEach((a) => {
      const current = doctorStatsMap.get(a.doctorId) || {
        doctorId: a.doctorId,
        fullName: a.doctor.fullName,
        specialty: a.doctor.doctorProfile?.specialty || 'General Practice',
        totalBookings: 0,
        completed: 0,
      };
      current.totalBookings += 1;
      if (a.status === AppointmentStatus.COMPLETED) current.completed += 1;
      doctorStatsMap.set(a.doctorId, current);
    });

    const topDoctors = Array.from(doctorStatsMap.values())
      .sort((a, b) => b.totalBookings - a.totalBookings)
      .slice(0, 5);

    res.json({
      success: true,
      stats: {
        totalPatients,
        activeDoctors: totalDoctors,
        pendingDoctorVerifications: pendingDoctors,
        totalConsultations: totalAppointments,
        completedConsultations: completedAppointments,
        cancelledConsultations: cancelledAppointments,
        cancellationRate,
        activePaidSubscriptions: activeSubscriptions,
        monthlySubscriptionRateGhs: 10.0,
        totalRevenueGhs: Number(successfulPayments._sum.amount || 0),
        weeklyVolume,
        topDoctors,
      },
    });
  } catch (error) {
    console.error('[Admin Stats Error]', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve stats.' });
  }
});

export default router;
