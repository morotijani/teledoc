import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Linking,
  SafeAreaView,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { apiClient } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useAlert } from '../../context/AlertContext';
import { useDocumentViewer } from '../../context/DocumentViewerContext';
import Avatar from '../../components/Avatar';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../../theme/theme';

type FilterTab = 'TODAY' | 'UPCOMING' | 'COMPLETED' | 'CANCELLED' | 'ALL';

const RESCHEDULE_SLOTS = [
  '08:00', '08:30', '09:00', '09:30', '10:00', '10:30',
  '11:00', '11:30', '12:00', '12:30', '13:00', '13:30',
  '14:00', '14:30', '15:00', '15:30', '16:00', '16:30',
  '17:00', '17:30', '18:00', '18:30', '19:00', '19:30',
];

const isSameCalendarDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

export default function DoctorDashboardScreen({ navigation }: any) {
  const { user, doctorVerification, logout } = useAuth();
  const { showAlert } = useAlert();
  const { openDocument } = useDocumentViewer();

  const [appointments, setAppointments] = useState<any[]>([]);
  const [stats, setStats] = useState({
    todaysVisits: 0,
    completedCount: 0,
    totalPatients: 0,
    consultationFee: 0,
    earningsGhs: 0,
    averageRating: 0,
    reviewCount: 0,
  });
  const [activeFilter, setActiveFilter] = useState<FilterTab>('UPCOMING');
  const hasAutoSelectedFilter = useRef(false);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyApptId, setBusyApptId] = useState<string | null>(null);

  // Patient labs modal
  const [recordsModalVisible, setRecordsModalVisible] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<any>(null);
  const [patientRecords, setPatientRecords] = useState<any[]>([]);
  const [isLoadingRecords, setIsLoadingRecords] = useState(false);

  // Reschedule modal
  const [rescheduleTarget, setRescheduleTarget] = useState<any>(null);
  const [rescheduleDateIdx, setRescheduleDateIdx] = useState(0);
  const [rescheduleTime, setRescheduleTime] = useState<string | null>(null);
  const [isRescheduling, setIsRescheduling] = useState(false);

  const upcomingDays = useMemo(() => {
    const days: Date[] = [];
    const base = new Date();
    base.setHours(0, 0, 0, 0);
    for (let i = 0; i < 14; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      days.push(d);
    }
    return days;
  }, []);

  useEffect(() => {
    fetchDoctorAppointments();
    const unsubscribe = navigation.addListener('focus', () => {
      fetchDoctorAppointments();
    });
    return unsubscribe;
  }, [navigation]);

  const fetchDoctorAppointments = async () => {
    try {
      const res = await apiClient.get('/doctors/my/appointments');
      const list = res.data.appointments || [];
      setAppointments(list);
      if (res.data.stats) {
        setStats(res.data.stats);
      }

      if (!hasAutoSelectedFilter.current) {
        hasAutoSelectedFilter.current = true;
        const hasUpcoming = list.some(
          (a: any) => a.status === 'PENDING' || a.status === 'CONFIRMED' || a.status === 'IN_PROGRESS'
        );
        if (!hasUpcoming && list.length > 0) {
          setActiveFilter('ALL');
        }
      }
    } catch (err) {
      console.error('Failed to load doctor appointments:', err);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  };

  const filterCounts = useMemo(() => {
    const today = new Date();
    let todayCount = 0;
    let upcomingCount = 0;
    let completedCount = 0;
    let cancelledCount = 0;

    appointments.forEach((a) => {
      const start = new Date(a.scheduledStart);
      const isCancelledOrNoShow = a.status === 'CANCELLED' || a.status === 'NO_SHOW';
      if (isSameCalendarDay(start, today) && !isCancelledOrNoShow) {
        todayCount++;
      }
      if (a.status === 'PENDING' || a.status === 'CONFIRMED' || a.status === 'IN_PROGRESS') {
        upcomingCount++;
      }
      if (a.status === 'COMPLETED') {
        completedCount++;
      }
      if (isCancelledOrNoShow) {
        cancelledCount++;
      }
    });

    return {
      TODAY: todayCount,
      UPCOMING: upcomingCount,
      COMPLETED: completedCount,
      CANCELLED: cancelledCount,
      ALL: appointments.length,
    };
  }, [appointments]);

  const filteredAppointments = useMemo(() => {
    const today = new Date();
    const list = appointments.filter((a) => {
      const start = new Date(a.scheduledStart);
      if (activeFilter === 'TODAY') {
        return (
          isSameCalendarDay(start, today) &&
          a.status !== 'CANCELLED' &&
          a.status !== 'NO_SHOW'
        );
      }
      if (activeFilter === 'UPCOMING') {
        return a.status === 'PENDING' || a.status === 'CONFIRMED' || a.status === 'IN_PROGRESS';
      }
      if (activeFilter === 'COMPLETED') {
        return a.status === 'COMPLETED';
      }
      if (activeFilter === 'CANCELLED') {
        return a.status === 'CANCELLED' || a.status === 'NO_SHOW';
      }
      return true;
    });

    if (activeFilter === 'UPCOMING' || activeFilter === 'TODAY') {
      return [...list].sort(
        (a, b) => new Date(a.scheduledStart).getTime() - new Date(b.scheduledStart).getTime()
      );
    }
    return list;
  }, [appointments, activeFilter]);

  const handleOpenPatientRecords = async (patient: any) => {
    setSelectedPatient(patient);
    setRecordsModalVisible(true);
    setIsLoadingRecords(true);
    try {
      const res = await apiClient.get(`/records/patient/${patient.id}`);
      setPatientRecords(res.data.records || []);
    } catch (err: any) {
      showAlert({
        type: 'error',
        title: 'Records Error',
        message: err.response?.data?.message || 'Could not load patient medical records.',
      });
      setPatientRecords([]);
    } finally {
      setIsLoadingRecords(false);
    }
  };

  const handleOpenDocument = (rawUrl: string, title?: string) => {
    if (!rawUrl) return;
    setRecordsModalVisible(false);
    openDocument(rawUrl, title);
  };

  const handleCancelAppointment = (item: any) => {
    showAlert({
      type: 'confirm',
      title: 'Cancel Appointment',
      message: `Cancel ${item.patient.fullName}'s consultation? They will be notified and this 30-minute slot will be freed immediately.`,
      actions: [
        { text: 'Keep Slot', style: 'cancel' },
        {
          text: 'Cancel Visit',
          style: 'destructive',
          onPress: async () => {
            setBusyApptId(item.id);
            try {
              await apiClient.patch(`/appointments/${item.id}/cancel`);
              fetchDoctorAppointments();
            } catch (err: any) {
              showAlert({
                type: 'error',
                title: 'Cancel Failed',
                message: err.response?.data?.message || 'Could not cancel this appointment.',
              });
            } finally {
              setBusyApptId(null);
            }
          },
        },
      ],
    });
  };

  const handleMarkNoShow = (item: any) => {
    showAlert({
      type: 'confirm',
      title: 'Mark Patient No-Show',
      message: `Mark ${item.patient.fullName} as a No-Show? This frees the time slot and notifies the patient that they missed their session.`,
      actions: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark No-Show',
          style: 'destructive',
          onPress: async () => {
            setBusyApptId(item.id);
            try {
              await apiClient.patch(`/appointments/${item.id}/no-show`);
              fetchDoctorAppointments();
            } catch (err: any) {
              showAlert({
                type: 'error',
                title: 'Action Failed',
                message: err.response?.data?.message || 'Could not mark no-show.',
              });
            } finally {
              setBusyApptId(null);
            }
          },
        },
      ],
    });
  };

  const openRescheduleModal = (item: any) => {
    setRescheduleTarget(item);
    setRescheduleDateIdx(0);
    setRescheduleTime(null);
  };

  const handleConfirmReschedule = async () => {
    if (!rescheduleTarget || !rescheduleTime) {
      showAlert({
        type: 'warning',
        title: 'Select Time Slot',
        message: 'Please choose a new date and 30-minute time slot.',
      });
      return;
    }

    const baseDate = new Date(upcomingDays[rescheduleDateIdx]);
    const [hours, minutes] = rescheduleTime.split(':').map(Number);
    const scheduledStart = new Date(baseDate);
    scheduledStart.setHours(hours, minutes, 0, 0);
    const scheduledEnd = new Date(scheduledStart.getTime() + 30 * 60 * 1000);

    if (scheduledStart <= new Date()) {
      showAlert({
        type: 'warning',
        title: 'Past Time Slot',
        message: 'Please choose a time slot in the future.',
      });
      return;
    }

    setIsRescheduling(true);
    try {
      await apiClient.patch(`/appointments/${rescheduleTarget.id}/reschedule`, {
        scheduledStart: scheduledStart.toISOString(),
        scheduledEnd: scheduledEnd.toISOString(),
      });
      const patientName = rescheduleTarget.patient?.fullName || 'Patient';
      setRescheduleTarget(null);
      fetchDoctorAppointments();
      showAlert({
        type: 'success',
        title: 'Appointment Rescheduled',
        message: `${patientName}'s consultation has been moved to ${scheduledStart.toLocaleDateString()} at ${rescheduleTime}.`,
      });
    } catch (err: any) {
      showAlert({
        type: 'error',
        title: 'Reschedule Failed',
        message: err.response?.data?.message || 'Could not reschedule appointment.',
      });
    } finally {
      setIsRescheduling(false);
    }
  };

  const getStatusStyle = (status: string) => {
    if (status === 'CONFIRMED') return { bg: COLORS.successSoft, text: COLORS.success, label: 'CONFIRMED' };
    if (status === 'IN_PROGRESS') return { bg: COLORS.infoSoft, text: COLORS.info, label: 'IN PROGRESS' };
    if (status === 'COMPLETED') return { bg: COLORS.primarySoft, text: COLORS.primaryDark, label: 'COMPLETED' };
    if (status === 'NO_SHOW') return { bg: COLORS.warningSoft, text: COLORS.warning, label: 'NO SHOW' };
    if (status === 'CANCELLED') return { bg: COLORS.dangerSoft, text: COLORS.danger, label: 'CANCELLED' };
    return { bg: COLORS.surfaceMuted, text: COLORS.textSecondary, label: status };
  };

  const renderAppointment = ({ item }: { item: any }) => {
    const isLive =
      item.status === 'CONFIRMED' || item.status === 'IN_PROGRESS' || item.status === 'PENDING';
    const isCompleted = item.status === 'COMPLETED';
    const badge = getStatusStyle(item.status);
    const profile = item.patient?.patientProfile;
    const isBusy = busyApptId === item.id;

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.patientRow}>
            <Avatar uri={item.patient.avatarUrl} name={item.patient.fullName} size={44} borderRadius={14} />
            <View style={{ flex: 1 }}>
              <Text style={styles.patientName}>{item.patient.fullName}</Text>
              <Text style={styles.patientContact}>{item.patient.phoneNumber}</Text>
            </View>
          </View>

          <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
            <Text style={[styles.statusBadgeText, { color: badge.text }]}>{badge.label}</Text>
          </View>
        </View>

        {/* Patient Clinical Context Badges */}
        {(profile?.bloodGroup || profile?.allergies) && (
          <View style={styles.clinicalAlertStrip}>
            {profile?.bloodGroup ? (
              <View style={styles.bloodBadge}>
                <MaterialIcons name="bloodtype" size={13} color={COLORS.info} />
                <Text style={styles.bloodBadgeText}>{profile.bloodGroup}</Text>
              </View>
            ) : null}
            {profile?.allergies ? (
              <View style={styles.allergyBadge}>
                <MaterialIcons name="warning-amber" size={13} color={COLORS.danger} />
                <Text style={styles.allergyBadgeText} numberOfLines={1}>
                  Allergy: {profile.allergies}
                </Text>
              </View>
            ) : null}
          </View>
        )}

        <View style={styles.timeBox}>
          <MaterialIcons name="schedule" size={15} color={COLORS.primary} />
          <Text style={styles.timeText}>
            {new Date(item.scheduledStart).toLocaleDateString(undefined, {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
            })}{' '}
            ·{' '}
            {new Date(item.scheduledStart).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} –{' '}
            {new Date(item.scheduledEnd).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </Text>
        </View>

        {item.symptomsDescription ? (
          <Text style={styles.symptomsText}>
            <Text style={styles.symptomsLabel}>Symptoms: </Text>
            {item.symptomsDescription}
          </Text>
        ) : null}

        <View style={styles.cardActions}>
          {isLive && (
            <TouchableOpacity
              style={styles.launchCallBtn}
              activeOpacity={0.85}
              onPress={() =>
                showAlert({
                  type: 'info',
                  title: `Call ${item.patient.fullName}`,
                  message: 'Choose In-App Live Video Call or dial their phone directly.',
                  actions: [
                    {
                      text: 'In-App Video Call',
                      style: 'primary',
                      onPress: () =>
                        navigation.navigate('ConsultationRoom', {
                          appointmentId: item.id,
                          doctorName: user?.fullName,
                          patientName: item.patient.fullName,
                          channelId: item.meetingChannelId,
                          isDoctor: true,
                        }),
                    },
                    ...(item.patient.phoneNumber
                      ? [
                          {
                            text: `Phone Dial (${item.patient.phoneNumber})`,
                            style: 'primary' as const,
                            onPress: () => Linking.openURL(`tel:${item.patient.phoneNumber}`),
                          },
                        ]
                      : []),
                    { text: 'Cancel', style: 'cancel' },
                  ],
                })
              }
            >
              <MaterialIcons name="videocam" size={18} color={COLORS.white} />
              <Text style={styles.launchCallBtnText}>Start Consultation</Text>
            </TouchableOpacity>
          )}

          <View style={styles.secondaryActionRow}>
            <TouchableOpacity
              style={[styles.notesBtn, { flex: 1 }]}
              onPress={() =>
                navigation.navigate('PostConsultation', {
                  appointment: item,
                })
              }
            >
              <MaterialIcons name="edit-note" size={17} color={COLORS.textSecondary} />
              <Text style={styles.notesBtnText}>
                {isCompleted ? 'Review Notes & Rx' : 'Notes & Rx'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.labFilesBtn}
              onPress={() =>
                navigation.navigate('DirectChat', {
                  appointmentId: item.id,
                  participantName: item.patient.fullName,
                  participantPhone: item.patient.phoneNumber,
                  participantAvatar: item.patient.avatarUrl,
                  channelId: item.meetingChannelId,
                  isDoctor: true,
                })
              }
            >
              <MaterialIcons name="chat-bubble-outline" size={16} color={COLORS.primary} />
              <Text style={[styles.labFilesBtnText, { color: COLORS.primary }]}>Chat</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.labFilesBtn}
              onPress={() => handleOpenPatientRecords(item.patient)}
            >
              <MaterialIcons name="science" size={16} color={COLORS.info} />
              <Text style={styles.labFilesBtnText}>Labs</Text>
            </TouchableOpacity>
          </View>

          {/* Doctor Queue Management Row: Reschedule / No-Show / Cancel */}
          {isLive && (
            <View style={styles.manageRow}>
              <TouchableOpacity
                style={styles.manageChip}
                disabled={isBusy}
                onPress={() => openRescheduleModal(item)}
              >
                <MaterialIcons name="event-repeat" size={14} color={COLORS.info} />
                <Text style={[styles.manageChipText, { color: COLORS.info }]}>Reschedule</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.manageChip, styles.manageChipWarn]}
                disabled={isBusy}
                onPress={() => handleMarkNoShow(item)}
              >
                <MaterialIcons name="person-off" size={14} color={COLORS.warning} />
                <Text style={[styles.manageChipText, { color: COLORS.warning }]}>No-Show</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.manageChip, styles.manageChipDanger]}
                disabled={isBusy}
                onPress={() => handleCancelAppointment(item)}
              >
                <MaterialIcons name="cancel" size={14} color={COLORS.danger} />
                <Text style={[styles.manageChipText, { color: COLORS.danger }]}>Cancel</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    );
  };

  const renderListHeader = () => (
    <View style={styles.dashboardTopWrap}>
      {/* KPI Grid (2x2) */}
      <View style={styles.kpiGrid}>
        <View style={styles.kpiCard}>
          <View style={[styles.kpiIconBox, { backgroundColor: COLORS.primarySoft }]}>
            <MaterialIcons name="today" size={18} color={COLORS.primary} />
          </View>
          <Text style={styles.kpiValue}>{stats.todaysVisits}</Text>
          <Text style={styles.kpiLabel}>Today's Visits</Text>
        </View>

        <View style={styles.kpiCard}>
          <View style={[styles.kpiIconBox, { backgroundColor: COLORS.successSoft }]}>
            <MaterialIcons name="check-circle-outline" size={18} color={COLORS.success} />
          </View>
          <Text style={styles.kpiValue}>{stats.completedCount}</Text>
          <Text style={styles.kpiLabel}>Completed</Text>
        </View>

        <View style={styles.kpiCard}>
          <View style={[styles.kpiIconBox, { backgroundColor: COLORS.infoSoft }]}>
            <MaterialIcons name="people-outline" size={18} color={COLORS.info} />
          </View>
          <Text style={styles.kpiValue}>{stats.totalPatients}</Text>
          <Text style={styles.kpiLabel}>Total Patients</Text>
        </View>

        <View style={styles.kpiCard}>
          <View style={[styles.kpiIconBox, { backgroundColor: COLORS.warningSoft }]}>
            <MaterialIcons name="account-balance-wallet" size={18} color={COLORS.warning} />
          </View>
          <Text style={styles.kpiValue} numberOfLines={1}>
            GHS {stats.earningsGhs.toLocaleString()}
          </Text>
          <Text style={styles.kpiLabel}>
            Earnings {stats.consultationFee > 0 ? `(GHS ${stats.consultationFee}/visit)` : ''}
          </Text>
        </View>
      </View>

      {/* Filter Pills */}
      <View style={styles.filterHeaderRow}>
        <Text style={styles.queueTitle}>Clinical Queue</Text>
        <TouchableOpacity style={styles.refreshBtn} onPress={fetchDoctorAppointments}>
          <MaterialIcons name="refresh" size={15} color={COLORS.primary} />
          <Text style={styles.refreshText}>Refresh</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterPillsRow}
      >
        {(
          [
            { key: 'TODAY', label: 'Today' },
            { key: 'UPCOMING', label: 'Upcoming' },
            { key: 'COMPLETED', label: 'Completed' },
            { key: 'CANCELLED', label: 'Cancelled' },
            { key: 'ALL', label: 'All' },
          ] as { key: FilterTab; label: string }[]
        ).map((tab) => {
          const isActive = activeFilter === tab.key;
          const count = filterCounts[tab.key];
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.filterPill, isActive && styles.filterPillActive]}
              onPress={() => setActiveFilter(tab.key)}
              activeOpacity={0.8}
            >
              <Text style={[styles.filterPillText, isActive && styles.filterPillTextActive]}>
                {tab.label}
              </Text>
              <View style={[styles.filterCountBadge, isActive && styles.filterCountBadgeActive]}>
                <Text style={[styles.filterCountText, isActive && styles.filterCountTextActive]}>
                  {count}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );

  const selectedDayObj = upcomingDays[rescheduleDateIdx];
  const isRescheduleToday = selectedDayObj ? isSameCalendarDay(selectedDayObj, new Date()) : false;

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        {/* Clinical Header */}
        <View style={styles.doctorBanner}>
          <View style={styles.bannerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.bannerOverline}>CLINICAL WORKSPACE</Text>
              <Text style={styles.doctorTitle}>{user?.fullName}</Text>
              <Text style={styles.doctorSpecialty}>
                {doctorVerification?.specialty} · MDC {doctorVerification?.licenseNumber}
              </Text>
            </View>
            <TouchableOpacity onPress={logout} style={styles.logoutBtn}>
              <MaterialIcons name="logout" size={16} color={COLORS.white} />
              <Text style={styles.logoutText}>Sign Out</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.scheduleRow}>
            <View style={styles.verifiedBadge}>
              <MaterialIcons name="verified" size={14} color="#2DD4BF" />
              <Text style={styles.verifiedText}>
                MDC Verified
                {stats.reviewCount > 0 ? ` · ${stats.averageRating} ★ (${stats.reviewCount})` : ''}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.manageScheduleBtn}
              onPress={() => navigation.navigate('DoctorSchedule')}
            >
              <MaterialIcons name="schedule" size={14} color="#CBD5E1" />
              <Text style={styles.manageScheduleText}>Weekly Hours</Text>
            </TouchableOpacity>
          </View>
        </View>

        {isLoading && !refreshing ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>Loading clinical dashboard...</Text>
          </View>
        ) : (
          <FlatList
            data={filteredAppointments}
            keyExtractor={(item) => item.id}
            renderItem={renderAppointment}
            ListHeaderComponent={renderListHeader}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  fetchDoctorAppointments();
                }}
                tintColor={COLORS.primary}
                colors={[COLORS.primary]}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <View style={styles.emptyIconCircle}>
                  <MaterialIcons name="event-note" size={30} color={COLORS.textSubtle} />
                </View>
                <Text style={styles.emptyTitle}>
                  No {activeFilter === 'ALL' ? '' : activeFilter.toLowerCase()} consultations
                </Text>
                <Text style={styles.emptyText}>
                  Switch filter tabs above or pull down to refresh your clinical schedule.
                </Text>
              </View>
            }
          />
        )}

        {/* Reschedule Bottom Sheet Modal */}
        <Modal visible={Boolean(rescheduleTarget)} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>Reschedule Consultation</Text>
                  <Text style={styles.modalSub}>
                    {rescheduleTarget?.patient?.fullName} · 30-min video session
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setRescheduleTarget(null)}>
                  <MaterialIcons name="close" size={22} color={COLORS.textMuted} />
                </TouchableOpacity>
              </View>

              <Text style={styles.sheetSectionLabel}>Select Date</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
              >
                {upcomingDays.map((d, idx) => {
                  const selected = idx === rescheduleDateIdx;
                  return (
                    <TouchableOpacity
                      key={d.toISOString()}
                      style={[styles.dayChip, selected && styles.dayChipActive]}
                      onPress={() => {
                        setRescheduleDateIdx(idx);
                        setRescheduleTime(null);
                      }}
                    >
                      <Text style={[styles.dayChipWeekday, selected && styles.dayChipTextActive]}>
                        {idx === 0
                          ? 'Today'
                          : d.toLocaleDateString(undefined, { weekday: 'short' })}
                      </Text>
                      <Text style={[styles.dayChipNum, selected && styles.dayChipTextActive]}>
                        {d.getDate()} {d.toLocaleDateString(undefined, { month: 'short' })}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.sheetSectionLabel}>Select 30-Min Time Slot</Text>
              <ScrollView style={{ maxHeight: 200 }} showsVerticalScrollIndicator={false}>
                <View style={styles.slotGrid}>
                  {RESCHEDULE_SLOTS.map((slot) => {
                    const [h, m] = slot.split(':').map(Number);
                    const candidate = new Date(selectedDayObj);
                    candidate.setHours(h, m, 0, 0);
                    const isPast = isRescheduleToday && candidate <= new Date();
                    const isSelected = rescheduleTime === slot;

                    return (
                      <TouchableOpacity
                        key={slot}
                        disabled={isPast}
                        style={[
                          styles.slotPill,
                          isSelected && styles.slotPillActive,
                          isPast && styles.slotPillDisabled,
                        ]}
                        onPress={() => setRescheduleTime(slot)}
                      >
                        <Text
                          style={[
                            styles.slotPillText,
                            isSelected && styles.slotPillTextActive,
                            isPast && styles.slotPillTextDisabled,
                          ]}
                        >
                          {slot}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>

              <TouchableOpacity
                style={[styles.confirmRescheduleBtn, isRescheduling && { opacity: 0.6 }]}
                disabled={isRescheduling}
                onPress={handleConfirmReschedule}
              >
                {isRescheduling ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <>
                    <MaterialIcons name="event-available" size={18} color={COLORS.white} />
                    <Text style={styles.confirmRescheduleText}>Confirm New Time</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* Patient Lab Results Modal */}
        <Modal visible={recordsModalVisible} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <View>
                  <Text style={styles.modalTitle}>
                    {selectedPatient?.fullName}'s Medical Files
                  </Text>
                  <Text style={styles.modalSub}>Lab reports, imaging & clinical records</Text>
                </View>
                <TouchableOpacity onPress={() => setRecordsModalVisible(false)}>
                  <MaterialIcons name="close" size={22} color={COLORS.textMuted} />
                </TouchableOpacity>
              </View>

              {isLoadingRecords ? (
                <View style={{ padding: 30, alignItems: 'center' }}>
                  <ActivityIndicator color={COLORS.primary} />
                </View>
              ) : (
                <FlatList
                  data={patientRecords}
                  keyExtractor={(r) => r.id}
                  style={{ maxHeight: 360 }}
                  contentContainerStyle={{ gap: 10, paddingVertical: 8 }}
                  renderItem={({ item: rec }) => (
                    <View style={styles.recordItem}>
                      <View style={styles.recordIconBox}>
                        <MaterialIcons
                          name={rec.fileType === 'LAB_RESULT' ? 'science' : 'description'}
                          size={18}
                          color={COLORS.primary}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.recordTitle}>{rec.title}</Text>
                        <Text style={styles.recordMeta}>
                          {rec.fileType.replace('_', ' ')} · {new Date(rec.createdAt).toLocaleDateString()}
                        </Text>
                        {rec.notes ? <Text style={styles.recordNotes}>Note: {rec.notes}</Text> : null}
                      </View>
                      {rec.fileUrl ? (
                        <TouchableOpacity
                          style={styles.openDocBtn}
                          onPress={() => handleOpenDocument(rec.fileUrl, rec.title)}
                        >
                          <Text style={styles.openDocBtnText}>View</Text>
                          <MaterialIcons name="visibility" size={13} color={COLORS.white} />
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  )}
                  ListEmptyComponent={
                    <View style={{ padding: 24, alignItems: 'center' }}>
                      <Text style={{ color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.medium }}>
                        No lab results uploaded by this patient yet.
                      </Text>
                    </View>
                  }
                />
              )}
            </View>
          </View>
        </Modal>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.navy,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  doctorBanner: {
    backgroundColor: COLORS.navy,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 16,
    gap: 12,
  },
  bannerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  bannerOverline: {
    fontSize: 10,
    fontFamily: FONTS.bold,
    color: '#2DD4BF',
    letterSpacing: 1,
    marginBottom: 2,
  },
  doctorTitle: {
    fontSize: 20,
    fontFamily: FONTS.extraBold,
    color: COLORS.white,
  },
  doctorSpecialty: {
    fontSize: 12,
    fontFamily: FONTS.medium,
    color: '#94A3B8',
    marginTop: 2,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.navyLight,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
  },
  logoutText: {
    color: COLORS.white,
    fontSize: 11,
    fontFamily: FONTS.bold,
  },
  scheduleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.navyLight,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  verifiedText: {
    color: '#2DD4BF',
    fontSize: 12,
    fontFamily: FONTS.semiBold,
  },
  manageScheduleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.navyLight,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
  },
  manageScheduleText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontFamily: FONTS.semiBold,
  },
  dashboardTopWrap: {
    gap: 12,
    marginBottom: 4,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiCard: {
    width: '48.2%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.card,
  },
  kpiIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  kpiValue: {
    fontSize: 18,
    fontFamily: FONTS.extraBold,
    color: COLORS.text,
    letterSpacing: -0.3,
  },
  kpiLabel: {
    fontSize: 11,
    fontFamily: FONTS.medium,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  filterHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  queueTitle: {
    fontSize: 15,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  refreshText: {
    fontSize: 12,
    fontFamily: FONTS.bold,
    color: COLORS.primary,
  },
  filterPillsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
  },
  filterPillActive: {
    backgroundColor: COLORS.navy,
    borderColor: COLORS.navy,
  },
  filterPillText: {
    fontSize: 12,
    fontFamily: FONTS.semiBold,
    color: COLORS.textSecondary,
  },
  filterPillTextActive: {
    color: COLORS.white,
  },
  filterCountBadge: {
    minWidth: 20,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    backgroundColor: COLORS.surfaceMuted,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterCountBadgeActive: {
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  filterCountText: {
    fontSize: 10,
    fontFamily: FONTS.bold,
    color: COLORS.textSecondary,
  },
  filterCountTextActive: {
    color: COLORS.white,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 28,
    paddingTop: 14,
    gap: 14,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.card,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  patientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  patientName: {
    fontSize: 15,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  patientContact: {
    fontSize: 12,
    fontFamily: FONTS.regular,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  statusBadgeText: {
    fontSize: 10,
    fontFamily: FONTS.bold,
    letterSpacing: 0.4,
  },
  clinicalAlertStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  bloodBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.infoSoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  bloodBadgeText: {
    fontSize: 11,
    fontFamily: FONTS.bold,
    color: COLORS.info,
  },
  allergyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.dangerSoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    maxWidth: '75%',
  },
  allergyBadgeText: {
    fontSize: 11,
    fontFamily: FONTS.bold,
    color: COLORS.danger,
  },
  timeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.bg,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: RADIUS.sm,
    marginTop: 12,
  },
  timeText: {
    fontSize: 12,
    fontFamily: FONTS.semiBold,
    color: COLORS.textSecondary,
  },
  symptomsText: {
    fontSize: 12,
    fontFamily: FONTS.regular,
    color: COLORS.textSecondary,
    marginTop: 10,
    lineHeight: 17,
  },
  symptomsLabel: {
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  cardActions: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceMuted,
    gap: 8,
  },
  launchCallBtn: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  launchCallBtnText: {
    color: COLORS.white,
    fontSize: 13,
    fontFamily: FONTS.bold,
  },
  secondaryActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  notesBtn: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.md,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  notesBtnText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontFamily: FONTS.bold,
  },
  labFilesBtn: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: COLORS.infoSoft,
    borderWidth: 1,
    borderColor: COLORS.infoBorder,
    borderRadius: RADIUS.md,
    paddingHorizontal: 13,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  labFilesBtnText: {
    color: COLORS.info,
    fontSize: 12,
    fontFamily: FONTS.bold,
  },
  manageRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  manageChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 34,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.infoSoft,
    borderWidth: 1,
    borderColor: COLORS.infoBorder,
  },
  manageChipWarn: {
    backgroundColor: COLORS.warningSoft,
    borderColor: '#FDE68A',
  },
  manageChipDanger: {
    backgroundColor: COLORS.dangerSoft,
    borderColor: '#FECACA',
  },
  manageChipText: {
    fontSize: 11,
    fontFamily: FONTS.bold,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    color: COLORS.textMuted,
    fontSize: 13,
    fontFamily: FONTS.medium,
  },
  emptyContainer: {
    alignItems: 'center',
    padding: 40,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: COLORS.surfaceMuted,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 16,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  emptyText: {
    fontSize: 13,
    fontFamily: FONTS.regular,
    color: COLORS.textMuted,
    marginTop: 4,
    textAlign: 'center',
    lineHeight: 18,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 22,
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceMuted,
  },
  modalTitle: {
    fontSize: 16,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  modalSub: {
    fontSize: 12,
    fontFamily: FONTS.regular,
    color: COLORS.textMuted,
  },
  sheetSectionLabel: {
    fontSize: 12,
    fontFamily: FONTS.bold,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  dayChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    minWidth: 74,
  },
  dayChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  dayChipWeekday: {
    fontSize: 10,
    fontFamily: FONTS.bold,
    color: COLORS.textMuted,
  },
  dayChipNum: {
    fontSize: 12,
    fontFamily: FONTS.bold,
    color: COLORS.text,
    marginTop: 2,
  },
  dayChipTextActive: {
    color: COLORS.white,
  },
  slotGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 4,
  },
  slotPill: {
    width: '23%',
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  slotPillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  slotPillDisabled: {
    opacity: 0.35,
  },
  slotPillText: {
    fontSize: 12,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  slotPillTextActive: {
    color: COLORS.white,
  },
  slotPillTextDisabled: {
    color: COLORS.textSubtle,
  },
  confirmRescheduleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    height: 48,
    borderRadius: RADIUS.md,
    marginTop: 6,
  },
  confirmRescheduleText: {
    color: COLORS.white,
    fontSize: 14,
    fontFamily: FONTS.bold,
  },
  recordItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  recordIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.primarySoft,
    justifyContent: 'center',
    alignItems: 'center',
  },
  recordTitle: {
    fontSize: 13,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  recordMeta: {
    fontSize: 11,
    fontFamily: FONTS.medium,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  recordNotes: {
    fontSize: 11,
    fontFamily: FONTS.regular,
    color: COLORS.textSecondary,
    marginTop: 3,
  },
  openDocBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
  },
  openDocBtnText: {
    color: COLORS.white,
    fontSize: 11,
    fontFamily: FONTS.bold,
  },
});
