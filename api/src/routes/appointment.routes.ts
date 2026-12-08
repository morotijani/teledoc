import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../lib/prisma';
import { UserRole, DoctorStatus, AppointmentStatus } from '@prisma/client';
import { authenticateToken } from '../middleware/auth.middleware';
import { requireActiveSubscription } from '../middleware/subscription.middleware';
import { sendPushNotification } from '../lib/notifications';

const router = Router();

const bookAppointmentSchema = z.object({
  doctorId: z.string().uuid(),
  scheduledStart: z.string().refine((val) => !isNaN(Date.parse(val)), 'Invalid datetime format'),
  scheduledEnd: z.string().refine((val) => !isNaN(Date.parse(val)), 'Invalid datetime format'),
  symptomsDescription: z.string().optional(),
});

/**
 * Patient: Book Appointment with a Doctor
 * Strictly guarded by Subscription Paywall Middleware
 */
router.post(
  '/book',
  authenticateToken,
  requireActiveSubscription,
  async (req: Request, res: Response) => {
    try {
      const data = bookAppointmentSchema.parse(req.body);
      const patientId = req.user!.id;

      // 1. Check if Doctor exists and is approved
      const doctor = await prisma.user.findFirst({
        where: {
          id: data.doctorId,
          role: UserRole.DOCTOR,
          doctorProfile: {
            verificationStatus: DoctorStatus.APPROVED,
          },
        },
        include: { doctorProfile: true },
      });

      if (!doctor) {
        res.status(404).json({
          success: false,
          message: 'The requested doctor is not available or not yet approved.',
        });
        return;
      }

      const scheduledStart = new Date(data.scheduledStart);
      const scheduledEnd = new Date(data.scheduledEnd);

      if (scheduledStart >= scheduledEnd) {
        res.status(400).json({
          success: false,
          message: 'Scheduled start time must be before end time.',
        });
        return;
      }

      if (scheduledStart < new Date()) {
        res.status(400).json({
          success: false,
          message: 'Cannot book appointments in the past.',
        });
        return;
      }

      // 2. Check for slot conflict with doctor OR patient
      const [doctorConflict, patientConflict] = await Promise.all([
        prisma.appointment.findFirst({
          where: {
            doctorId: data.doctorId,
            status: {
              in: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED, AppointmentStatus.IN_PROGRESS],
            },
            scheduledStart: { lt: scheduledEnd },
            scheduledEnd: { gt: scheduledStart },
          },
        }),
        prisma.appointment.findFirst({
          where: {
            patientId,
            status: {
              in: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED, AppointmentStatus.IN_PROGRESS],
            },
            scheduledStart: { lt: scheduledEnd },
            scheduledEnd: { gt: scheduledStart },
          },
        }),
      ]);

      if (doctorConflict) {
        res.status(409).json({
          success: false,
          message: 'This time slot has already been booked by another patient. Please select the next available slot.',
        });
        return;
      }

      if (patientConflict) {
        res.status(409).json({
          success: false,
          message: 'You already have another consultation scheduled at this exact time.',
        });
        return;
      }

      // 3. Create appointment with unique WebRTC Agora Channel ID
      const meetingChannelId = `tele_${uuidv4().replace(/-/g, '').substring(0, 16)}`;

      const appointment = await prisma.appointment.create({
        data: {
          patientId,
          doctorId: data.doctorId,
          scheduledStart,
          scheduledEnd,
          meetingChannelId,
          symptomsDescription: data.symptomsDescription,
          status: AppointmentStatus.CONFIRMED,
        },
        include: {
          doctor: {
            select: { fullName: true, phoneNumber: true, avatarUrl: true, fcmToken: true },
          },
          patient: {
            select: { fullName: true, phoneNumber: true },
          },
        },
      });

      // 4. Send real-time notification to doctor
      if (appointment.doctor.fcmToken) {
        await sendPushNotification(
          appointment.doctor.fcmToken,
          'New Appointment Booked',
          `Patient ${appointment.patient.fullName} has booked a session for ${scheduledStart.toLocaleString()}`
        );
      }

      res.status(201).json({
        success: true,
        message: 'Appointment booked successfully.',
        appointment,
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ success: false, errors: error.errors });
        return;
      }
      console.error('[Book Appointment Error]', error);
      res.status(500).json({ success: false, message: 'Internal server error while booking appointment.' });
    }
  }
);

/**
 * Get Patient's Appointments
 */
router.get('/my', authenticateToken, async (req: Request, res: Response) => {
  try {
    const appointments = await prisma.appointment.findMany({
      where: { patientId: req.user!.id },
      include: {
        doctor: {
          select: {
            id: true,
            fullName: true,
            phoneNumber: true,
            avatarUrl: true,
            doctorProfile: {
              select: {
                id: true,
                specialty: true,
                licenseNumber: true,
                yearsOfExperience: true,
                consultationFee: true,
              },
            },
          },
        },
        review: true,
        consultation: {
          select: {
            id: true,
            appointmentId: true,
            patientSummary: true,
            diagnosis: true,
            createdAt: true,
            updatedAt: true,
            prescriptions: true,
          },
        },
      },
      orderBy: { scheduledStart: 'desc' },
    });

    res.json({
      success: true,
      count: appointments.length,
      appointments,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch appointments.' });
  }
});

/**
 * Get Specific Appointment Details
 */
router.get('/:id', authenticateToken, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);

    const appointment = await prisma.appointment.findUnique({
      where: { id },
      include: {
        patient: {
          select: {
            id: true,
            fullName: true,
            phoneNumber: true,
            email: true,
            avatarUrl: true,
            medicalRecords: true,
          },
        },
        doctor: {
          select: {
            id: true,
            fullName: true,
            phoneNumber: true,
            avatarUrl: true,
            doctorProfile: true,
          },
        },
        consultation: {
          include: { prescriptions: true },
        },
      },
    });

    if (!appointment) {
      res.status(404).json({ success: false, message: 'Appointment not found.' });
      return;
    }

    // Access check: User must be doctor, patient, or admin
    if (
      req.user!.role !== UserRole.ADMIN &&
      appointment.patientId !== req.user!.id &&
      appointment.doctorId !== req.user!.id
    ) {
      res.status(403).json({ success: false, message: 'Unauthorized to view this appointment.' });
      return;
    }

    // Strip confidential doctorNotes and doctor's hospitalAffiliation if requested by a patient
    const sanitizedAppointment =
      req.user!.role === UserRole.PATIENT
        ? {
            ...appointment,
            doctor: appointment.doctor
              ? {
                  ...appointment.doctor,
                  doctorProfile: appointment.doctor.doctorProfile
                    ? {
                        ...appointment.doctor.doctorProfile,
                        hospitalAffiliation: undefined,
                      }
                    : null,
                }
              : appointment.doctor,
            consultation: appointment.consultation
              ? {
                  ...appointment.consultation,
                  doctorNotes: undefined,
                }
              : appointment.consultation,
          }
        : appointment;

    res.json({
      success: true,
      appointment: sanitizedAppointment,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch appointment.' });
  }
});

/**
 * Patient: List All Doctor Chat Threads (Messages Inbox with Unread Badges)
 */
router.get('/my/chats', authenticateToken, async (req: Request, res: Response) => {
  try {
    const patientId = req.user!.id;

    const appointments = await prisma.appointment.findMany({
      where: { patientId },
      include: {
        doctor: {
          select: {
            id: true,
            fullName: true,
            phoneNumber: true,
            avatarUrl: true,
            doctorProfile: { select: { specialty: true } },
          },
        },
        chatMessages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: {
            sender: { select: { id: true, fullName: true, role: true } },
          },
        },
        _count: {
          select: { chatMessages: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const unreadGroups = await prisma.chatMessage.groupBy({
      by: ['appointmentId'],
      where: {
        appointment: { patientId },
        senderId: { not: patientId },
        readAt: null,
      },
      _count: { id: true },
    });

    const unreadMap = new Map<string, number>();
    unreadGroups.forEach((g) => unreadMap.set(g.appointmentId, g._count.id));

    const seenDoctors = new Set<string>();
    const threads = [];
    for (const appt of appointments) {
      if (seenDoctors.has(appt.doctorId)) continue;
      seenDoctors.add(appt.doctorId);
      threads.push({
        appointmentId: appt.id,
        channelId: appt.meetingChannelId,
        status: appt.status,
        scheduledStart: appt.scheduledStart,
        doctor: appt.doctor,
        lastMessage: appt.chatMessages[0] || null,
        messageCount: appt._count.chatMessages,
        unreadCount: unreadMap.get(appt.id) || 0,
      });
    }

    threads.sort((a, b) => {
      const timeA = a.lastMessage
        ? new Date(a.lastMessage.createdAt).getTime()
        : new Date(a.scheduledStart).getTime();
      const timeB = b.lastMessage
        ? new Date(b.lastMessage.createdAt).getTime()
        : new Date(b.scheduledStart).getTime();
      return timeB - timeA;
    });

    const totalUnread = threads.reduce((sum, t) => sum + t.unreadCount, 0);

    res.json({
      success: true,
      count: threads.length,
      totalUnread,
      threads,
    });
  } catch (error) {
    console.error('[Patient Chats Error]', error);
    res.status(500).json({ success: false, message: 'Failed to load messages.' });
  }
});

/**
 * Reschedule Appointment (Checks Doctor & Patient Conflicts)
 */
router.patch('/:id/reschedule', authenticateToken, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { scheduledStart: startStr, scheduledEnd: endStr } = req.body;

    if (!startStr || !endStr || isNaN(Date.parse(startStr)) || isNaN(Date.parse(endStr))) {
      res.status(400).json({ success: false, message: 'Valid new scheduledStart and scheduledEnd are required.' });
      return;
    }

    const appointment = await prisma.appointment.findUnique({
      where: { id },
      include: {
        patient: { select: { fullName: true, fcmToken: true } },
        doctor: { select: { fullName: true, fcmToken: true } },
      },
    });
    if (!appointment) {
      res.status(404).json({ success: false, message: 'Appointment not found.' });
      return;
    }

    if (appointment.patientId !== req.user!.id && appointment.doctorId !== req.user!.id) {
      res.status(403).json({ success: false, message: 'Unauthorized to reschedule this appointment.' });
      return;
    }

    const scheduledStart = new Date(startStr);
    const scheduledEnd = new Date(endStr);

    if (scheduledStart >= scheduledEnd || scheduledStart < new Date()) {
      res.status(400).json({ success: false, message: 'Please choose a valid future time slot.' });
      return;
    }

    const [doctorConflict, patientConflict] = await Promise.all([
      prisma.appointment.findFirst({
        where: {
          id: { not: id },
          doctorId: appointment.doctorId,
          status: { in: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED, AppointmentStatus.IN_PROGRESS] },
          scheduledStart: { lt: scheduledEnd },
          scheduledEnd: { gt: scheduledStart },
        },
      }),
      prisma.appointment.findFirst({
        where: {
          id: { not: id },
          patientId: appointment.patientId,
          status: { in: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED, AppointmentStatus.IN_PROGRESS] },
          scheduledStart: { lt: scheduledEnd },
          scheduledEnd: { gt: scheduledStart },
        },
      }),
    ]);

    if (doctorConflict) {
      res.status(409).json({
        success: false,
        message: 'That time slot was just booked by another patient. Please select the next open slot.',
      });
      return;
    }

    if (patientConflict) {
      res.status(409).json({
        success: false,
        message: 'You already have another appointment scheduled at that exact time.',
      });
      return;
    }

    const updated = await prisma.appointment.update({
      where: { id },
      data: {
        scheduledStart,
        scheduledEnd,
        status: AppointmentStatus.CONFIRMED,
      },
    });

    const isDoctorActor = req.user!.id === appointment.doctorId;
    const recipientToken = isDoctorActor ? appointment.patient.fcmToken : appointment.doctor.fcmToken;
    if (recipientToken) {
      await sendPushNotification(
        recipientToken,
        'Appointment Rescheduled',
        `${req.user!.fullName} moved your consultation to ${scheduledStart.toLocaleString()}.`,
        { appointmentId: id }
      );
    }

    res.json({
      success: true,
      message: 'Appointment rescheduled successfully.',
      appointment: updated,
    });
  } catch (error) {
    console.error('[Reschedule Appointment Error]', error);
    res.status(500).json({ success: false, message: 'Failed to reschedule appointment.' });
  }
});

/**
 * Doctor: Mark Appointment as No-Show (Frees time slot & notifies patient)
 */
router.patch('/:id/no-show', authenticateToken, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);

    const appointment = await prisma.appointment.findUnique({
      where: { id },
      include: {
        patient: { select: { fullName: true, fcmToken: true } },
        doctor: { select: { fullName: true } },
      },
    });

    if (!appointment) {
      res.status(404).json({ success: false, message: 'Appointment not found.' });
      return;
    }

    if (appointment.doctorId !== req.user!.id && req.user!.role !== UserRole.ADMIN) {
      res.status(403).json({ success: false, message: 'Only the assigned doctor can mark a no-show.' });
      return;
    }

    const updated = await prisma.appointment.update({
      where: { id },
      data: { status: AppointmentStatus.NO_SHOW },
    });

    if (appointment.patient.fcmToken) {
      await sendPushNotification(
        appointment.patient.fcmToken,
        'Missed Consultation (No-Show)',
        `${appointment.doctor.fullName} marked your scheduled visit as a no-show. You can book a new slot anytime.`,
        { appointmentId: id }
      );
    }

    res.json({
      success: true,
      message: 'Appointment marked as no-show and time slot released.',
      appointment: updated,
    });
  } catch (error) {
    console.error('[No-Show Appointment Error]', error);
    res.status(500).json({ success: false, message: 'Failed to mark appointment as no-show.' });
  }
});

/**
 * Cancel Appointment (Frees time slot & notifies the other participant)
 */
router.patch('/:id/cancel', authenticateToken, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);

    const appointment = await prisma.appointment.findUnique({
      where: { id },
      include: {
        patient: { select: { fullName: true, fcmToken: true } },
        doctor: { select: { fullName: true, fcmToken: true } },
      },
    });

    if (!appointment) {
      res.status(404).json({ success: false, message: 'Appointment not found.' });
      return;
    }

    if (appointment.patientId !== req.user!.id && appointment.doctorId !== req.user!.id) {
      res.status(403).json({ success: false, message: 'Unauthorized to cancel this appointment.' });
      return;
    }

    const updated = await prisma.appointment.update({
      where: { id },
      data: { status: AppointmentStatus.CANCELLED },
    });

    const isDoctorActor = req.user!.id === appointment.doctorId;
    const recipientToken = isDoctorActor ? appointment.patient.fcmToken : appointment.doctor.fcmToken;
    if (recipientToken) {
      await sendPushNotification(
        recipientToken,
        'Appointment Cancelled',
        `${req.user!.fullName} cancelled the consultation scheduled for ${new Date(
          appointment.scheduledStart
        ).toLocaleString()}.`,
        { appointmentId: id }
      );
    }

    res.json({
      success: true,
      message: 'Appointment cancelled and time slot freed.',
      appointment: updated,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to cancel appointment.' });
  }
});

export default router;
