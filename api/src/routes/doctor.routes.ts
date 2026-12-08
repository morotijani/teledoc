import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { UserRole, DoctorStatus, AppointmentStatus } from '@prisma/client';
import { authenticateToken } from '../middleware/auth.middleware';
import { requireRole } from '../middleware/rbac.middleware';
import { z } from 'zod';

const router = Router();

/**
 * Public: List Active Medical Specialties (Managed by Super Admin)
 */
router.get('/specialties', async (_req: Request, res: Response) => {
  try {
    const specialties = await prisma.specialty.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });

    res.json({
      success: true,
      count: specialties.length,
      specialties,
    });
  } catch (error) {
    console.error('[Specialties List Error]', error);
    res.status(500).json({ success: false, message: 'Failed to load specialties.' });
  }
});

/**
 * Public Doctor Discovery: Search & Filter by name or specialty
 * (Hospital affiliation is kept private and only visible to Admins and the Doctor themselves)
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const { search, specialty, sort } = req.query;

    const whereClause: any = {
      verificationStatus: DoctorStatus.APPROVED,
    };

    if (specialty) {
      whereClause.specialty = { contains: String(specialty), mode: 'insensitive' };
    }

    if (search) {
      whereClause.OR = [
        { specialty: { contains: String(search), mode: 'insensitive' } },
        { user: { fullName: { contains: String(search), mode: 'insensitive' } } },
      ];
    }

    const [doctors, reviewAggs] = await Promise.all([
      prisma.doctorProfile.findMany({
        where: whereClause,
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              avatarUrl: true,
              email: true,
              phoneNumber: true,
            },
          },
        },
        orderBy: { yearsOfExperience: 'desc' },
      }),
      prisma.doctorReview.groupBy({
        by: ['doctorId'],
        _avg: { rating: true },
        _count: { id: true },
      }),
    ]);

    const ratingMap = new Map<string, { averageRating: number; reviewCount: number }>();
    reviewAggs.forEach((r) => {
      ratingMap.set(r.doctorId, {
        averageRating: Number((r._avg.rating || 0).toFixed(1)),
        reviewCount: r._count.id,
      });
    });

    let publicDoctors = doctors.map(({ hospitalAffiliation: _hidden, ...rest }) => {
      const ratingStats = ratingMap.get(rest.userId) || { averageRating: 0, reviewCount: 0 };
      return {
        ...rest,
        averageRating: ratingStats.averageRating,
        reviewCount: ratingStats.reviewCount,
      };
    });

    if (sort === 'top_rated') {
      publicDoctors = publicDoctors.sort((a, b) => {
        if (b.averageRating !== a.averageRating) return b.averageRating - a.averageRating;
        return b.reviewCount - a.reviewCount;
      });
    }

    res.json({
      success: true,
      count: publicDoctors.length,
      doctors: publicDoctors,
    });
  } catch (error) {
    console.error('[Doctor Search Error]', error);
    res.status(500).json({ success: false, message: 'Failed to search doctors.' });
  }
});

/**
 * Patient: Submit Verified Consultation Rating & Review (1-5 Stars)
 */
router.post('/reviews', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { appointmentId, rating, comment } = req.body;
    const numericRating = Number(rating);

    if (!appointmentId || !Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      res.status(400).json({ success: false, message: 'Valid appointmentId and rating (1-5) are required.' });
      return;
    }

    const appointment = await prisma.appointment.findUnique({
      where: { id: String(appointmentId) },
    });

    if (!appointment || appointment.patientId !== req.user!.id) {
      res.status(403).json({ success: false, message: 'Unauthorized or appointment not found.' });
      return;
    }

    if (appointment.status !== AppointmentStatus.COMPLETED) {
      res.status(400).json({ success: false, message: 'You can only rate completed consultations.' });
      return;
    }

    const review = await prisma.doctorReview.upsert({
      where: { appointmentId: appointment.id },
      create: {
        appointmentId: appointment.id,
        patientId: req.user!.id,
        doctorId: appointment.doctorId,
        rating: numericRating,
        comment: comment ? String(comment).trim() : null,
      },
      update: {
        rating: numericRating,
        comment: comment ? String(comment).trim() : null,
      },
    });

    res.status(201).json({
      success: true,
      message: 'Thank you for rating your consultation!',
      review,
    });
  } catch (error) {
    console.error('[Doctor Review Error]', error);
    res.status(500).json({ success: false, message: 'Failed to submit review.' });
  }
});

/**
 * Get Specific Doctor Profile & Available Slots
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);

    const doctorProfile = await prisma.doctorProfile.findFirst({
      where: {
        OR: [{ id }, { userId: id }],
        verificationStatus: DoctorStatus.APPROVED,
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            avatarUrl: true,
            email: true,
            phoneNumber: true,
            availabilities: {
              where: { isActive: true },
              orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
            },
          },
        },
      },
    });

    if (!doctorProfile) {
      res.status(404).json({ success: false, message: 'Doctor not found or not approved.' });
      return;
    }

    const { hospitalAffiliation: _hidden, ...publicDoctorProfile } = doctorProfile;

    res.json({
      success: true,
      doctor: publicDoctorProfile,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch doctor profile.' });
  }
});

/**
 * Get Booked Time Windows for a Doctor on a Specific Date (Privacy-Safe)
 */
router.get('/:id/booked-slots', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const dateParam = req.query.date ? String(req.query.date) : null;

    // Resolve doctor's userId whether caller passed DoctorProfile.id or User.id
    const doctorProfile = await prisma.doctorProfile.findFirst({
      where: { OR: [{ id }, { userId: id }] },
      select: { userId: true },
    });

    if (!doctorProfile) {
      res.status(404).json({ success: false, message: 'Doctor not found.' });
      return;
    }

    const whereClause: any = {
      doctorId: doctorProfile.userId,
      status: {
        in: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED, AppointmentStatus.IN_PROGRESS],
      },
    };

    if (dateParam && !isNaN(Date.parse(dateParam))) {
      const target = new Date(dateParam);
      // Use +/- 1 day buffer around target date to safely handle any client timezone offset
      const rangeStart = new Date(target);
      rangeStart.setDate(rangeStart.getDate() - 1);
      rangeStart.setHours(0, 0, 0, 0);

      const rangeEnd = new Date(target);
      rangeEnd.setDate(rangeEnd.getDate() + 2);
      rangeEnd.setHours(0, 0, 0, 0);

      whereClause.scheduledStart = { gte: rangeStart, lt: rangeEnd };
    } else {
      whereClause.scheduledEnd = { gte: new Date() };
    }

    const appointments = await prisma.appointment.findMany({
      where: whereClause,
      select: {
        scheduledStart: true,
        scheduledEnd: true,
      },
      orderBy: { scheduledStart: 'asc' },
    });

    res.json({
      success: true,
      bookedSlots: appointments,
    });
  } catch (error) {
    console.error('[Booked Slots Error]', error);
    res.status(500).json({ success: false, message: 'Failed to fetch booked slots.' });
  }
});

const availabilitySchema = z.object({
  slots: z.array(
    z.object({
      dayOfWeek: z.number().min(0).max(6),
      startTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Format must be HH:mm'),
      endTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Format must be HH:mm'),
      slotDurationMinutes: z.number().min(10).max(120).default(30),
      isActive: z.boolean().default(true),
    })
  ),
});

/**
 * Doctor: Get My Weekly Availability Slots
 */
router.get(
  '/my/availabilities',
  authenticateToken,
  requireRole([UserRole.DOCTOR]),
  async (req: Request, res: Response) => {
    try {
      const availabilities = await prisma.doctorAvailability.findMany({
        where: { doctorId: req.user!.id },
        orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
      });

      res.json({
        success: true,
        availabilities,
      });
    } catch (error) {
      res.status(500).json({ success: false, message: 'Failed to fetch availabilities.' });
    }
  }
);

/**
 * Doctor: Update Weekly Availability Slots
 */
router.post(
  '/my/availabilities',
  authenticateToken,
  requireRole([UserRole.DOCTOR]),
  async (req: Request, res: Response) => {
    try {
      const { slots } = availabilitySchema.parse(req.body);
      const doctorId = req.user!.id;

      // Replace existing availability slots atomically
      await prisma.$transaction(async (tx) => {
        await tx.doctorAvailability.deleteMany({
          where: { doctorId },
        });

        await tx.doctorAvailability.createMany({
          data: slots.map((s) => ({
            doctorId,
            dayOfWeek: s.dayOfWeek,
            startTime: s.startTime,
            endTime: s.endTime,
            slotDurationMinutes: s.slotDurationMinutes,
            isActive: s.isActive,
          })),
        });
      });

      const updated = await prisma.doctorAvailability.findMany({
        where: { doctorId },
        orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
      });

      res.json({
        success: true,
        message: 'Availability schedule updated successfully.',
        availabilities: updated,
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ success: false, errors: error.errors });
        return;
      }
      res.status(500).json({ success: false, message: 'Failed to update availabilities.' });
    }
  }
);

/**
 * Doctor: Appointment Dashboard (Upcoming, Ongoing, Past) + KPIs
 */
router.get(
  '/my/appointments',
  authenticateToken,
  requireRole([UserRole.DOCTOR]),
  async (req: Request, res: Response) => {
    try {
      const doctorId = req.user!.id;
      const { status } = req.query;

      const [appointments, allAppointments, doctorProfile, reviewAgg] = await Promise.all([
        prisma.appointment.findMany({
          where: {
            doctorId,
            ...(status ? { status: status as AppointmentStatus } : {}),
          },
          include: {
            patient: {
              select: {
                id: true,
                fullName: true,
                phoneNumber: true,
                email: true,
                avatarUrl: true,
                patientProfile: true,
              },
            },
            consultation: {
              include: {
                prescriptions: true,
              },
            },
          },
          orderBy: { scheduledStart: 'desc' },
        }),
        prisma.appointment.findMany({
          where: { doctorId },
          select: {
            id: true,
            patientId: true,
            status: true,
            scheduledStart: true,
          },
        }),
        prisma.doctorProfile.findUnique({
          where: { userId: doctorId },
          select: { consultationFee: true },
        }),
        prisma.doctorReview.aggregate({
          where: { doctorId },
          _avg: { rating: true },
          _count: { id: true },
        }),
      ]);

      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayEnd = new Date(todayStart);
      todayEnd.setDate(todayEnd.getDate() + 1);

      const todaysVisits = allAppointments.filter((a) => {
        const start = new Date(a.scheduledStart);
        return (
          start >= todayStart &&
          start < todayEnd &&
          a.status !== AppointmentStatus.CANCELLED &&
          a.status !== AppointmentStatus.NO_SHOW
        );
      }).length;

      const completedCount = allAppointments.filter(
        (a) => a.status === AppointmentStatus.COMPLETED
      ).length;

      const totalPatients = new Set(allAppointments.map((a) => a.patientId)).size;
      const consultationFee = Number(doctorProfile?.consultationFee || 0);
      const earningsGhs = Number((completedCount * consultationFee).toFixed(2));

      res.json({
        success: true,
        count: appointments.length,
        appointments,
        stats: {
          todaysVisits,
          completedCount,
          totalPatients,
          consultationFee,
          earningsGhs,
          averageRating: Number((reviewAgg._avg.rating || 0).toFixed(1)),
          reviewCount: reviewAgg._count.id,
        },
      });
    } catch (error) {
      console.error('[Doctor Appointments Error]', error);
      res.status(500).json({ success: false, message: 'Failed to fetch appointments.' });
    }
  }
);

/**
 * Doctor: List Assigned/Booked Patients with Medical Profiles
 */
router.get(
  '/my/patients',
  authenticateToken,
  requireRole([UserRole.DOCTOR]),
  async (req: Request, res: Response) => {
    try {
      const doctorId = req.user!.id;

      // Find distinct patients who have had appointments with this doctor
      const appointments = await prisma.appointment.findMany({
        where: { doctorId },
        select: {
          patient: {
            select: {
              id: true,
              fullName: true,
              phoneNumber: true,
              email: true,
              avatarUrl: true,
              patientProfile: true,
              medicalRecords: {
                orderBy: { createdAt: 'desc' },
                take: 5,
              },
              patientPrescriptions: {
                where: { doctorId },
                orderBy: { createdAt: 'desc' },
                take: 5,
              },
              _count: {
                select: {
                  patientAppointments: { where: { doctorId } },
                },
              },
            },
          },
        },
        distinct: ['patientId'],
      });

      const patients = appointments.map((a) => ({
        ...a.patient,
        visitCount: a.patient._count?.patientAppointments || 1,
      }));

      res.json({
        success: true,
        count: patients.length,
        patients,
      });
    } catch (error) {
      console.error('[Doctor Patients Error]', error);
      res.status(500).json({ success: false, message: 'Failed to fetch doctor patients.' });
    }
  }
);

/**
 * Doctor: Unified Patient Clinical Timeline (EHR View)
 */
router.get(
  '/my/patients/:patientId/ehr',
  authenticateToken,
  requireRole([UserRole.DOCTOR]),
  async (req: Request, res: Response) => {
    try {
      const doctorId = req.user!.id;
      const patientId = String(req.params.patientId);

      // Verify doctor has a care relationship with this patient
      const hasRelationship = await prisma.appointment.findFirst({
        where: { doctorId, patientId },
        select: { id: true },
      });

      if (!hasRelationship) {
        res.status(403).json({
          success: false,
          message: 'You can only access EHR timelines for your own patients.',
        });
        return;
      }

      const [patient, appointments, prescriptions, medicalRecords] = await Promise.all([
        prisma.user.findUnique({
          where: { id: patientId },
          select: {
            id: true,
            fullName: true,
            phoneNumber: true,
            email: true,
            avatarUrl: true,
            createdAt: true,
            patientProfile: true,
          },
        }),
        prisma.appointment.findMany({
          where: { patientId, doctorId },
          include: {
            consultation: {
              include: {
                prescriptions: true,
              },
            },
          },
          orderBy: { scheduledStart: 'desc' },
        }),
        prisma.prescription.findMany({
          where: { patientId },
          include: {
            doctor: {
              select: {
                id: true,
                fullName: true,
                doctorProfile: { select: { specialty: true, licenseNumber: true } },
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.medicalRecord.findMany({
          where: { patientId },
          include: {
            uploadedBy: { select: { id: true, fullName: true, role: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
      ]);

      if (!patient) {
        res.status(404).json({ success: false, message: 'Patient not found.' });
        return;
      }

      res.json({
        success: true,
        ehr: {
          patient,
          appointments,
          prescriptions,
          medicalRecords,
        },
      });
    } catch (error) {
      console.error('[Patient EHR Error]', error);
      res.status(500).json({ success: false, message: 'Failed to load patient clinical timeline.' });
    }
  }
);

/**
 * Doctor: List All Patient Chat Threads (Inbox with Unread Badges)
 */
router.get(
  '/my/chats',
  authenticateToken,
  requireRole([UserRole.DOCTOR]),
  async (req: Request, res: Response) => {
    try {
      const doctorId = req.user!.id;

      const [appointments, unreadGroups] = await Promise.all([
        prisma.appointment.findMany({
          where: { doctorId },
          include: {
            patient: {
              select: {
                id: true,
                fullName: true,
                phoneNumber: true,
                avatarUrl: true,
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
        }),
        prisma.chatMessage.groupBy({
          by: ['appointmentId'],
          where: {
            appointment: { doctorId },
            senderId: { not: doctorId },
            readAt: null,
          },
          _count: { id: true },
        }),
      ]);

      const unreadMap = new Map<string, number>();
      unreadGroups.forEach((g) => unreadMap.set(g.appointmentId, g._count.id));

      // Deduplicate by patientId, keeping the most recent appointment/thread per patient
      const seenPatients = new Set<string>();
      const threads = [];
      for (const appt of appointments) {
        if (seenPatients.has(appt.patientId)) continue;
        seenPatients.add(appt.patientId);
        threads.push({
          appointmentId: appt.id,
          channelId: appt.meetingChannelId,
          status: appt.status,
          scheduledStart: appt.scheduledStart,
          patient: appt.patient,
          lastMessage: appt.chatMessages[0] || null,
          messageCount: appt._count.chatMessages,
          unreadCount: unreadMap.get(appt.id) || 0,
        });
      }

      // Sort threads: most recent message first, then most recent appointment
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
      console.error('[Doctor Chats Error]', error);
      res.status(500).json({ success: false, message: 'Failed to load chat threads.' });
    }
  }
);

const updateDoctorProfileSchema = z.object({
  fullName: z.string().min(2).optional(),
  phoneNumber: z.string().min(9).optional(),
  email: z.string().email().optional().or(z.literal('')),
  specialty: z.string().min(2).optional(),
  subSpecialty: z.string().optional(),
  hospitalAffiliation: z.string().optional(),
  yearsOfExperience: z.number().nonnegative().optional(),
  consultationFee: z.number().nonnegative().optional(),
  bio: z.string().optional(),
});

/**
 * Doctor: Update Personal & Clinical Profile Details
 */
router.put(
  '/my/profile',
  authenticateToken,
  requireRole([UserRole.DOCTOR]),
  async (req: Request, res: Response) => {
    try {
      const data = updateDoctorProfileSchema.parse(req.body);
      const doctorId = req.user!.id;

      const updatedUser = await prisma.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id: doctorId },
          data: {
            ...(data.fullName ? { fullName: data.fullName } : {}),
            ...(data.phoneNumber ? { phoneNumber: data.phoneNumber } : {}),
            ...(data.email !== undefined ? { email: data.email || null } : {}),
          },
        });

        const profile = await tx.doctorProfile.update({
          where: { userId: doctorId },
          data: {
            ...(data.specialty ? { specialty: data.specialty } : {}),
            ...(data.subSpecialty !== undefined ? { subSpecialty: data.subSpecialty || null } : {}),
            ...(data.hospitalAffiliation !== undefined
              ? { hospitalAffiliation: data.hospitalAffiliation || null }
              : {}),
            ...(data.yearsOfExperience !== undefined
              ? { yearsOfExperience: data.yearsOfExperience }
              : {}),
            ...(data.consultationFee !== undefined ? { consultationFee: data.consultationFee } : {}),
            ...(data.bio !== undefined ? { bio: data.bio || null } : {}),
          },
        });

        return { user, profile };
      });

      res.json({
        success: true,
        message: 'Doctor profile updated successfully.',
        user: {
          id: updatedUser.user.id,
          role: updatedUser.user.role,
          fullName: updatedUser.user.fullName,
          phoneNumber: updatedUser.user.phoneNumber,
          email: updatedUser.user.email,
          avatarUrl: updatedUser.user.avatarUrl,
        },
        doctorProfile: updatedUser.profile,
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ success: false, errors: error.errors });
        return;
      }
      console.error('[Update Doctor Profile Error]', error);
      res.status(500).json({ success: false, message: 'Failed to update doctor profile.' });
    }
  }
);

export default router;
