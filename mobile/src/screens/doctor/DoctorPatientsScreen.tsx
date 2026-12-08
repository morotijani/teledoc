import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Linking,
  SafeAreaView,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { apiClient } from '../../api/client';
import { useAlert } from '../../context/AlertContext';
import { useDocumentViewer } from '../../context/DocumentViewerContext';
import Avatar from '../../components/Avatar';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../../theme/theme';

type EhrTab = 'TIMELINE' | 'NOTES' | 'RX' | 'LABS';

export default function DoctorPatientsScreen({ navigation }: any) {
  const { showAlert } = useAlert();
  const { openDocument } = useDocumentViewer();
  const [patients, setPatients] = useState<any[]>([]);
  const [chatMap, setChatMap] = useState<Record<string, { appointmentId: string; channelId: string }>>({});
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Unified Clinical EHR Modal state
  const [ehrModalVisible, setEhrModalVisible] = useState(false);
  const [ehrTab, setEhrTab] = useState<EhrTab>('TIMELINE');
  const [ehrData, setEhrData] = useState<any>(null);
  const [ehrLoading, setEhrLoading] = useState(false);
  const [selectedPatientStub, setSelectedPatientStub] = useState<any>(null);

  useEffect(() => {
    fetchPatients();
    const unsubscribe = navigation.addListener('focus', () => {
      fetchPatients();
    });
    return unsubscribe;
  }, [navigation]);

  const fetchPatients = async () => {
    try {
      const [patRes, chatsRes] = await Promise.all([
        apiClient.get('/doctors/my/patients'),
        apiClient.get('/doctors/my/chats'),
      ]);
      setPatients(patRes.data.patients || []);

      const map: Record<string, { appointmentId: string; channelId: string }> = {};
      (chatsRes.data.threads || []).forEach((t: any) => {
        map[t.patient.id] = {
          appointmentId: t.appointmentId,
          channelId: t.channelId,
        };
      });
      setChatMap(map);
    } catch (err) {
      console.error('Failed to load patients:', err);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  };

  const handleOpenPatientEhr = async (patient: any, initialTab: EhrTab = 'TIMELINE') => {
    setSelectedPatientStub(patient);
    setEhrTab(initialTab);
    setEhrData(null);
    setEhrModalVisible(true);
    setEhrLoading(true);
    try {
      const res = await apiClient.get(`/doctors/my/patients/${patient.id}/ehr`);
      setEhrData(res.data.ehr);
    } catch (err: any) {
      showAlert({
        type: 'error',
        title: 'EHR Load Error',
        message: err.response?.data?.message || 'Could not load unified clinical timeline.',
      });
    } finally {
      setEhrLoading(false);
    }
  };

  const handleOpenDocument = (rawUrl: string, title?: string) => {
    if (!rawUrl) return;
    setEhrModalVisible(false);
    openDocument(rawUrl, title);
  };

  const filteredPatients = patients.filter((p) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      p.fullName.toLowerCase().includes(q) ||
      (p.phoneNumber || '').toLowerCase().includes(q) ||
      (p.email || '').toLowerCase().includes(q) ||
      (p.patientProfile?.bloodGroup || '').toLowerCase().includes(q)
    );
  });

  // Build unified chronological clinical timeline
  const timelineEvents = useMemo(() => {
    if (!ehrData) return [];
    const events: any[] = [];

    (ehrData.appointments || []).forEach((appt: any) => {
      events.push({
        id: `appt-${appt.id}`,
        type: 'VISIT',
        date: new Date(appt.scheduledStart),
        title: appt.consultation?.diagnosis || `Teleconsultation (${appt.status})`,
        subtitle: appt.symptomsDescription ? `Symptoms: ${appt.symptomsDescription}` : `Status: ${appt.status}`,
        summary: appt.consultation?.patientSummary || null,
        privateNote: appt.consultation?.doctorNotes || null,
        raw: appt,
      });
    });

    (ehrData.prescriptions || []).forEach((rx: any) => {
      const meds = Array.isArray(rx.medications) ? rx.medications : [];
      events.push({
        id: `rx-${rx.id}`,
        type: 'RX',
        date: new Date(rx.createdAt),
        title: `e-Prescription (${meds.length} ${meds.length === 1 ? 'drug' : 'drugs'})`,
        subtitle: meds.map((m: any) => `${m.drugName} ${m.dosage}`).join(' · '),
        doctorName: rx.doctor?.fullName,
        raw: rx,
      });
    });

    (ehrData.medicalRecords || []).forEach((rec: any) => {
      events.push({
        id: `rec-${rec.id}`,
        type: 'LAB',
        date: new Date(rec.createdAt),
        title: rec.title,
        subtitle: `${(rec.fileType || 'LAB_RESULT').replace('_', ' ')}${rec.notes ? ` · ${rec.notes}` : ''}`,
        fileUrl: rec.fileUrl,
        raw: rec,
      });
    });

    return events.sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [ehrData]);

  const renderPatient = ({ item }: { item: any }) => {
    const recordsCount = item.medicalRecords?.length || 0;
    const rxCount = item.patientPrescriptions?.length || 0;
    const visitCount = item.visitCount || 1;
    const profile = item.patientProfile;
    const threadInfo = chatMap[item.id];

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.9}
        onPress={() => handleOpenPatientEhr(item, 'TIMELINE')}
      >
        <View style={styles.cardHeader}>
          <Avatar uri={item.avatarUrl} name={item.fullName} size={46} borderRadius={15} />
          <View style={{ flex: 1 }}>
            <Text style={styles.patientName}>{item.fullName}</Text>
            <Text style={styles.patientMeta}>{item.phoneNumber}</Text>
            {item.email ? <Text style={styles.patientSubMeta}>{item.email}</Text> : null}
          </View>
          <View style={styles.ehrChevronPill}>
            <Text style={styles.ehrChevronText}>EHR</Text>
            <MaterialIcons name="chevron-right" size={16} color={COLORS.primary} />
          </View>
        </View>

        {/* Quick Clinical Alert Tags */}
        {(profile?.bloodGroup || profile?.allergies || profile?.chronicConditions) && (
          <View style={styles.alertStrip}>
            {profile?.bloodGroup ? (
              <View style={styles.bloodChip}>
                <MaterialIcons name="bloodtype" size={13} color={COLORS.info} />
                <Text style={styles.bloodChipText}>{profile.bloodGroup}</Text>
              </View>
            ) : null}
            {profile?.allergies ? (
              <View style={styles.allergyChip}>
                <MaterialIcons name="warning-amber" size={13} color={COLORS.danger} />
                <Text style={styles.allergyChipText} numberOfLines={1}>
                  Allergy: {profile.allergies}
                </Text>
              </View>
            ) : null}
            {profile?.chronicConditions ? (
              <View style={styles.chronicChip}>
                <MaterialIcons name="monitor-heart" size={13} color={COLORS.warning} />
                <Text style={styles.chronicChipText} numberOfLines={1}>
                  {profile.chronicConditions}
                </Text>
              </View>
            ) : null}
          </View>
        )}

        <View style={styles.statsStrip}>
          <View style={styles.statBadge}>
            <MaterialIcons name="event-available" size={14} color={COLORS.textSecondary} />
            <Text style={styles.statBadgeText}>
              {visitCount} {visitCount === 1 ? 'Visit' : 'Visits'}
            </Text>
          </View>
          <View style={styles.statBadge}>
            <MaterialIcons name="science" size={14} color={COLORS.primary} />
            <Text style={styles.statBadgeText}>
              {recordsCount} {recordsCount === 1 ? 'Lab' : 'Labs'}
            </Text>
          </View>
          <View style={styles.statBadge}>
            <MaterialIcons name="medication" size={14} color={COLORS.info} />
            <Text style={styles.statBadgeText}>
              {rxCount} {rxCount === 1 ? 'Rx' : 'Rx'}
            </Text>
          </View>
        </View>

        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={styles.ehrBtn}
            onPress={() => handleOpenPatientEhr(item, 'TIMELINE')}
          >
            <MaterialIcons name="folder-shared" size={16} color={COLORS.white} />
            <Text style={styles.ehrBtnText}>Clinical EHR</Text>
          </TouchableOpacity>

          {threadInfo && (
            <TouchableOpacity
              style={styles.chatSmallBtn}
              onPress={() =>
                navigation.navigate('DirectChat', {
                  appointmentId: threadInfo.appointmentId,
                  participantName: item.fullName,
                  participantPhone: item.phoneNumber,
                  participantAvatar: item.avatarUrl,
                  channelId: threadInfo.channelId,
                  isDoctor: true,
                })
              }
            >
              <MaterialIcons name="chat-bubble-outline" size={16} color={COLORS.primary} />
              <Text style={styles.chatSmallBtnText}>Chat</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.callSmallBtn}
            onPress={() =>
              showAlert({
                type: 'info',
                title: `Call ${item.fullName}`,
                message: 'Choose In-App Video Call or dial their phone directly.',
                actions: [
                  ...(threadInfo
                    ? [
                        {
                          text: 'In-App Video Call',
                          style: 'primary' as const,
                          onPress: () =>
                            navigation.navigate('ConsultationRoom', {
                              appointmentId: threadInfo.appointmentId,
                              patientName: item.fullName,
                              channelId: threadInfo.channelId,
                              isDoctor: true,
                            }),
                        },
                      ]
                    : []),
                  ...(item.phoneNumber
                    ? [
                        {
                          text: `Phone Dial (${item.phoneNumber})`,
                          style: 'primary' as const,
                          onPress: () => Linking.openURL(`tel:${item.phoneNumber}`),
                        },
                      ]
                    : []),
                  { text: 'Cancel', style: 'cancel' },
                ],
              })
            }
          >
            <MaterialIcons name="call" size={16} color={COLORS.info} />
            <Text style={styles.callSmallBtnText}>Call</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  const ehrPatient = ehrData?.patient || selectedPatientStub;
  const ehrProfile = ehrPatient?.patientProfile;
  const consultationsWithNotes = (ehrData?.appointments || []).filter((a: any) => a.consultation);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <View style={styles.topHeader}>
          <Text style={styles.screenTitle}>My Patients ({patients.length})</Text>
          <Text style={styles.screenSub}>
            Tap any patient to open their unified Clinical EHR timeline, allergies, notes, Rx & labs.
          </Text>

          <View style={styles.searchBar}>
            <MaterialIcons name="search" size={19} color={COLORS.textSubtle} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search patients by name, phone, or blood group..."
              placeholderTextColor={COLORS.textSubtle}
              value={search}
              onChangeText={setSearch}
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch('')}>
                <MaterialIcons name="close" size={18} color={COLORS.textSubtle} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {isLoading && !refreshing ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>Loading your patient roster...</Text>
          </View>
        ) : (
          <FlatList
            data={filteredPatients}
            keyExtractor={(item) => item.id}
            renderItem={renderPatient}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  fetchPatients();
                }}
                tintColor={COLORS.primary}
                colors={[COLORS.primary]}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <View style={styles.emptyIconCircle}>
                  <MaterialIcons name="people-outline" size={30} color={COLORS.textSubtle} />
                </View>
                <Text style={styles.emptyTitle}>No Patients Yet</Text>
                <Text style={styles.emptyText}>
                  Patients who book consultations with you will appear here with their full clinical history.
                </Text>
              </View>
            }
          />
        )}

        {/* Unified Patient Clinical EHR Modal */}
        <Modal visible={ehrModalVisible} animationType="slide" presentationStyle="pageSheet">
          <SafeAreaView style={styles.ehrSafe}>
            {/* Dark Clinical Top Bar */}
            <View style={styles.ehrTopBar}>
              <View style={styles.ehrPatientHeader}>
                <Avatar
                  uri={ehrPatient?.avatarUrl}
                  name={ehrPatient?.fullName || 'Patient'}
                  size={48}
                  borderRadius={16}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.ehrOverline}>UNIFIED CLINICAL RECORD (EHR)</Text>
                  <Text style={styles.ehrPatientName} numberOfLines={1}>
                    {ehrPatient?.fullName}
                  </Text>
                  <Text style={styles.ehrPatientSub}>
                    {ehrPatient?.phoneNumber}
                    {ehrProfile?.gender ? ` · ${ehrProfile.gender}` : ''}
                    {ehrProfile?.dateOfBirth ? ` · DOB ${ehrProfile.dateOfBirth}` : ''}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.ehrCloseBtn}
                  onPress={() => setEhrModalVisible(false)}
                >
                  <MaterialIcons name="close" size={20} color={COLORS.white} />
                </TouchableOpacity>
              </View>

              {/* Segmented EHR Tabs */}
              <View style={styles.ehrTabsRow}>
                {(
                  [
                    { key: 'TIMELINE', label: 'Timeline' },
                    { key: 'NOTES', label: `Notes (${consultationsWithNotes.length})` },
                    { key: 'RX', label: `Rx (${ehrData?.prescriptions?.length || 0})` },
                    { key: 'LABS', label: `Labs (${ehrData?.medicalRecords?.length || 0})` },
                  ] as { key: EhrTab; label: string }[]
                ).map((t) => (
                  <TouchableOpacity
                    key={t.key}
                    style={[styles.ehrTabPill, ehrTab === t.key && styles.ehrTabPillActive]}
                    onPress={() => setEhrTab(t.key)}
                  >
                    <Text
                      style={[styles.ehrTabText, ehrTab === t.key && styles.ehrTabTextActive]}
                    >
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {ehrLoading ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="large" color={COLORS.primary} />
                <Text style={styles.loadingText}>Loading unified clinical timeline...</Text>
              </View>
            ) : (
              <ScrollView
                style={styles.ehrBody}
                contentContainerStyle={styles.ehrBodyContent}
                showsVerticalScrollIndicator={false}
              >
                {/* Vital Medical Context Summary Card */}
                <View style={styles.vitalCard}>
                  <View style={styles.vitalHeaderRow}>
                    <View style={styles.vitalTitleWrap}>
                      <MaterialIcons name="medical-information" size={18} color={COLORS.primary} />
                      <Text style={styles.vitalTitle}>Patient Medical Profile</Text>
                    </View>
                    <View style={styles.bloodPillLg}>
                      <MaterialIcons name="bloodtype" size={14} color={COLORS.info} />
                      <Text style={styles.bloodPillLgText}>
                        {ehrProfile?.bloodGroup || 'Unknown Blood Group'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.vitalAlertGrid}>
                    <View style={[styles.vitalAlertBox, styles.vitalAllergyBox]}>
                      <Text style={styles.vitalAlertLabelDanger}>ALLERGIES</Text>
                      <Text style={styles.vitalAlertValue}>
                        {ehrProfile?.allergies || 'No known allergies recorded'}
                      </Text>
                    </View>
                    <View style={[styles.vitalAlertBox, styles.vitalChronicBox]}>
                      <Text style={styles.vitalAlertLabelWarn}>CHRONIC CONDITIONS</Text>
                      <Text style={styles.vitalAlertValue}>
                        {ehrProfile?.chronicConditions || 'None recorded'}
                      </Text>
                    </View>
                  </View>

                  {(ehrProfile?.emergencyContactName || ehrProfile?.emergencyContactPhone) && (
                    <View style={styles.emergencyRow}>
                      <MaterialIcons name="contact-emergency" size={15} color={COLORS.textMuted} />
                      <Text style={styles.emergencyText}>
                        Emergency: {ehrProfile.emergencyContactName || 'Contact'}{' '}
                        {ehrProfile.emergencyContactPhone ? `(${ehrProfile.emergencyContactPhone})` : ''}
                      </Text>
                    </View>
                  )}
                </View>

                {/* TAB 1: COMBINED TIMELINE */}
                {ehrTab === 'TIMELINE' && (
                  <View style={{ gap: 10 }}>
                    <Text style={styles.sectionHeading}>
                      Chronological Clinical Timeline ({timelineEvents.length})
                    </Text>
                    {timelineEvents.length === 0 ? (
                      <Text style={styles.emptySectionText}>
                        No clinical timeline events recorded for this patient yet.
                      </Text>
                    ) : (
                      timelineEvents.map((ev) => {
                        const iconName: keyof typeof MaterialIcons.glyphMap =
                          ev.type === 'VISIT'
                            ? 'medical-services'
                            : ev.type === 'RX'
                            ? 'medication'
                            : 'science';
                        const tint =
                          ev.type === 'VISIT'
                            ? COLORS.primary
                            : ev.type === 'RX'
                            ? COLORS.info
                            : '#7C3AED';
                        const softBg =
                          ev.type === 'VISIT'
                            ? COLORS.primarySoft
                            : ev.type === 'RX'
                            ? COLORS.infoSoft
                            : '#F3E8FF';

                        return (
                          <View key={ev.id} style={styles.timelineCard}>
                            <View style={[styles.timelineIcon, { backgroundColor: softBg }]}>
                              <MaterialIcons name={iconName} size={18} color={tint} />
                            </View>
                            <View style={{ flex: 1 }}>
                              <View style={styles.timelineTopRow}>
                                <Text style={styles.timelineTitle} numberOfLines={2}>
                                  {ev.title}
                                </Text>
                                <Text style={styles.timelineDate}>
                                  {ev.date.toLocaleDateString(undefined, {
                                    month: 'short',
                                    day: 'numeric',
                                    year: '2-digit',
                                  })}
                                </Text>
                              </View>
                              {ev.subtitle ? (
                                <Text style={styles.timelineSub}>{ev.subtitle}</Text>
                              ) : null}
                              {ev.summary ? (
                                <Text style={styles.timelineSummary}>Summary: {ev.summary}</Text>
                              ) : null}
                              {ev.privateNote ? (
                                <View style={styles.privateNoteInline}>
                                  <Text style={styles.privateNoteTag}>PRIVATE DOCTOR NOTE</Text>
                                  <Text style={styles.privateNoteText}>{ev.privateNote}</Text>
                                </View>
                              ) : null}
                              {ev.fileUrl ? (
                                <TouchableOpacity
                                  style={styles.inlineViewBtn}
                                  onPress={() => handleOpenDocument(ev.fileUrl, ev.title)}
                                >
                                  <MaterialIcons name="visibility" size={14} color={COLORS.primary} />
                                  <Text style={styles.inlineViewBtnText}>Open Attachment In-App</Text>
                                </TouchableOpacity>
                              ) : null}
                            </View>
                          </View>
                        );
                      })
                    )}
                  </View>
                )}

                {/* TAB 2: DIAGNOSES & PRIVATE NOTES */}
                {ehrTab === 'NOTES' && (
                  <View style={{ gap: 12 }}>
                    <Text style={styles.sectionHeading}>
                      Past Diagnoses & Private Clinician Notes ({consultationsWithNotes.length})
                    </Text>
                    {consultationsWithNotes.length === 0 ? (
                      <Text style={styles.emptySectionText}>
                        No clinical notes or diagnoses saved yet for this patient.
                      </Text>
                    ) : (
                      consultationsWithNotes.map((appt: any) => (
                        <View key={appt.id} style={styles.ehrDetailCard}>
                          <View style={styles.ehrDetailHeader}>
                            <Text style={styles.ehrDetailTitle}>
                              {appt.consultation?.diagnosis || 'Consultation Record'}
                            </Text>
                            <Text style={styles.timelineDate}>
                              {new Date(appt.scheduledStart).toLocaleDateString()}
                            </Text>
                          </View>
                          {appt.consultation?.patientSummary ? (
                            <Text style={styles.ehrDetailBody}>
                              <Text style={{ fontFamily: FONTS.bold }}>Patient Summary: </Text>
                              {appt.consultation.patientSummary}
                            </Text>
                          ) : null}
                          {appt.consultation?.doctorNotes ? (
                            <View style={styles.privateNoteInline}>
                              <Text style={styles.privateNoteTag}>PRIVATE CLINICIAN NOTE</Text>
                              <Text style={styles.privateNoteText}>
                                {appt.consultation.doctorNotes}
                              </Text>
                            </View>
                          ) : (
                            <Text style={styles.mutedHint}>No private clinician note recorded.</Text>
                          )}
                        </View>
                      ))
                    )}
                  </View>
                )}

                {/* TAB 3: PRESCRIPTIONS */}
                {ehrTab === 'RX' && (
                  <View style={{ gap: 12 }}>
                    <Text style={styles.sectionHeading}>
                      Previous e-Prescriptions ({ehrData?.prescriptions?.length || 0})
                    </Text>
                    {(ehrData?.prescriptions || []).length === 0 ? (
                      <Text style={styles.emptySectionText}>
                        No prescriptions issued for this patient yet.
                      </Text>
                    ) : (
                      (ehrData?.prescriptions || []).map((rx: any) => {
                        const meds = Array.isArray(rx.medications) ? rx.medications : [];
                        return (
                          <View key={rx.id} style={styles.ehrDetailCard}>
                            <View style={styles.ehrDetailHeader}>
                              <Text style={styles.ehrDetailTitle}>
                                Prescribed by {rx.doctor?.fullName || 'Clinician'}
                              </Text>
                              <Text style={styles.timelineDate}>
                                {new Date(rx.createdAt).toLocaleDateString()}
                              </Text>
                            </View>
                            {meds.map((m: any, i: number) => (
                              <View key={i} style={styles.rxMedRow}>
                                <MaterialIcons name="medication" size={16} color={COLORS.primary} />
                                <View style={{ flex: 1 }}>
                                  <Text style={styles.rxDrugName}>
                                    {m.drugName} · {m.dosage}
                                  </Text>
                                  <Text style={styles.rxDrugMeta}>
                                    {m.frequency} for {m.duration}
                                    {m.instructions ? ` — ${m.instructions}` : ''}
                                  </Text>
                                </View>
                              </View>
                            ))}
                          </View>
                        );
                      })
                    )}
                  </View>
                )}

                {/* TAB 4: LAB FILES */}
                {ehrTab === 'LABS' && (
                  <View style={{ gap: 10 }}>
                    <Text style={styles.sectionHeading}>
                      Uploaded Lab Files & Imaging ({ehrData?.medicalRecords?.length || 0})
                    </Text>
                    {(ehrData?.medicalRecords || []).length === 0 ? (
                      <Text style={styles.emptySectionText}>
                        No lab results uploaded by this patient yet.
                      </Text>
                    ) : (
                      (ehrData?.medicalRecords || []).map((rec: any) => (
                        <View key={rec.id} style={styles.recordItem}>
                          <View style={styles.recordIcon}>
                            <MaterialIcons
                              name={rec.fileType === 'LAB_RESULT' ? 'science' : 'description'}
                              size={18}
                              color={COLORS.primary}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.recordTitle}>{rec.title}</Text>
                            <Text style={styles.recordMeta}>
                              {rec.fileType.replace('_', ' ')} ·{' '}
                              {new Date(rec.createdAt).toLocaleDateString()}
                            </Text>
                            {rec.notes ? <Text style={styles.recordNotes}>{rec.notes}</Text> : null}
                          </View>
                          {rec.fileUrl ? (
                            <TouchableOpacity
                              style={styles.openBtn}
                              onPress={() => handleOpenDocument(rec.fileUrl, rec.title)}
                            >
                              <Text style={styles.openBtnText}>View</Text>
                              <MaterialIcons name="visibility" size={12} color={COLORS.white} />
                            </TouchableOpacity>
                          ) : null}
                        </View>
                      ))
                    )}
                  </View>
                )}
              </ScrollView>
            )}
          </SafeAreaView>
        </Modal>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  topHeader: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  screenTitle: {
    fontSize: 21,
    fontFamily: FONTS.extraBold,
    color: COLORS.text,
    letterSpacing: -0.4,
  },
  screenSub: {
    fontSize: 12,
    fontFamily: FONTS.regular,
    color: COLORS.textMuted,
    marginTop: 2,
    marginBottom: 14,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    height: 44,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    fontFamily: FONTS.medium,
    color: COLORS.text,
  },
  listContent: {
    padding: 18,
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
    alignItems: 'center',
    gap: 12,
  },
  patientName: {
    fontSize: 15,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  patientMeta: {
    fontSize: 12,
    fontFamily: FONTS.medium,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  patientSubMeta: {
    fontSize: 11,
    fontFamily: FONTS.regular,
    color: COLORS.textMuted,
  },
  ehrChevronPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  ehrChevronText: {
    fontSize: 10,
    fontFamily: FONTS.bold,
    color: COLORS.primaryDark,
  },
  alertStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  bloodChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.infoSoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  bloodChipText: {
    fontSize: 11,
    fontFamily: FONTS.bold,
    color: COLORS.info,
  },
  allergyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.dangerSoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    maxWidth: '72%',
  },
  allergyChipText: {
    fontSize: 11,
    fontFamily: FONTS.bold,
    color: COLORS.danger,
  },
  chronicChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.warningSoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    maxWidth: '75%',
  },
  chronicChipText: {
    fontSize: 11,
    fontFamily: FONTS.bold,
    color: COLORS.warning,
  },
  statsStrip: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  statBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.bg,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  statBadgeText: {
    fontSize: 11,
    fontFamily: FONTS.semiBold,
    color: COLORS.textSecondary,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceMuted,
  },
  ehrBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    backgroundColor: COLORS.primary,
    height: 40,
    borderRadius: RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ehrBtnText: {
    color: COLORS.white,
    fontSize: 12,
    fontFamily: FONTS.bold,
  },
  chatSmallBtn: {
    flexDirection: 'row',
    gap: 5,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
    paddingHorizontal: 13,
    height: 40,
    borderRadius: RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chatSmallBtnText: {
    color: COLORS.primaryDark,
    fontSize: 12,
    fontFamily: FONTS.bold,
  },
  callSmallBtn: {
    flexDirection: 'row',
    gap: 5,
    backgroundColor: COLORS.infoSoft,
    borderWidth: 1,
    borderColor: COLORS.infoBorder,
    paddingHorizontal: 13,
    height: 40,
    borderRadius: RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  callSmallBtnText: {
    color: COLORS.info,
    fontSize: 12,
    fontFamily: FONTS.bold,
  },
  loadingBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 13,
    fontFamily: FONTS.medium,
    color: COLORS.textMuted,
  },
  emptyBox: {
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
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 19,
  },
  // Unified Clinical EHR Modal styles
  ehrSafe: {
    flex: 1,
    backgroundColor: COLORS.navy,
  },
  ehrTopBar: {
    backgroundColor: COLORS.navy,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 14,
    gap: 14,
  },
  ehrPatientHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  ehrOverline: {
    fontSize: 10,
    fontFamily: FONTS.bold,
    color: '#2DD4BF',
    letterSpacing: 0.9,
  },
  ehrPatientName: {
    fontSize: 18,
    fontFamily: FONTS.extraBold,
    color: COLORS.white,
    marginTop: 1,
  },
  ehrPatientSub: {
    fontSize: 12,
    fontFamily: FONTS.medium,
    color: '#94A3B8',
    marginTop: 2,
  },
  ehrCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: COLORS.navyLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ehrTabsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  ehrTabPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.navyLight,
    alignItems: 'center',
  },
  ehrTabPillActive: {
    backgroundColor: COLORS.primary,
  },
  ehrTabText: {
    fontSize: 11,
    fontFamily: FONTS.bold,
    color: '#CBD5E1',
  },
  ehrTabTextActive: {
    color: COLORS.white,
  },
  ehrBody: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  ehrBodyContent: {
    padding: 16,
    gap: 16,
    paddingBottom: 32,
  },
  vitalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 12,
    ...SHADOWS.card,
  },
  vitalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  vitalTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  vitalTitle: {
    fontSize: 14,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  bloodPillLg: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.infoSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  bloodPillLgText: {
    fontSize: 11,
    fontFamily: FONTS.bold,
    color: COLORS.info,
  },
  vitalAlertGrid: {
    gap: 8,
  },
  vitalAlertBox: {
    borderRadius: RADIUS.md,
    padding: 11,
    borderWidth: 1,
  },
  vitalAllergyBox: {
    backgroundColor: COLORS.dangerSoft,
    borderColor: '#FECACA',
  },
  vitalChronicBox: {
    backgroundColor: COLORS.warningSoft,
    borderColor: '#FDE68A',
  },
  vitalAlertLabelDanger: {
    fontSize: 10,
    fontFamily: FONTS.bold,
    color: COLORS.danger,
    letterSpacing: 0.6,
  },
  vitalAlertLabelWarn: {
    fontSize: 10,
    fontFamily: FONTS.bold,
    color: COLORS.warning,
    letterSpacing: 0.6,
  },
  vitalAlertValue: {
    fontSize: 13,
    fontFamily: FONTS.semiBold,
    color: COLORS.text,
    marginTop: 2,
  },
  emergencyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceMuted,
  },
  emergencyText: {
    fontSize: 12,
    fontFamily: FONTS.medium,
    color: COLORS.textSecondary,
  },
  sectionHeading: {
    fontSize: 13,
    fontFamily: FONTS.bold,
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  emptySectionText: {
    fontSize: 13,
    fontFamily: FONTS.medium,
    color: COLORS.textMuted,
    backgroundColor: COLORS.surface,
    padding: 20,
    borderRadius: RADIUS.lg,
    textAlign: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  timelineCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  timelineIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  timelineTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  timelineTitle: {
    flex: 1,
    fontSize: 14,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  timelineDate: {
    fontSize: 11,
    fontFamily: FONTS.semiBold,
    color: COLORS.textSubtle,
  },
  timelineSub: {
    fontSize: 12,
    fontFamily: FONTS.medium,
    color: COLORS.textSecondary,
    marginTop: 3,
    lineHeight: 17,
  },
  timelineSummary: {
    fontSize: 12,
    fontFamily: FONTS.regular,
    color: COLORS.textMuted,
    marginTop: 4,
    lineHeight: 17,
  },
  privateNoteInline: {
    marginTop: 8,
    backgroundColor: '#FFFBEB',
    borderLeftWidth: 3,
    borderLeftColor: COLORS.warning,
    borderRadius: RADIUS.sm,
    padding: 9,
  },
  privateNoteTag: {
    fontSize: 9,
    fontFamily: FONTS.extraBold,
    color: COLORS.warning,
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  privateNoteText: {
    fontSize: 12,
    fontFamily: FONTS.medium,
    color: COLORS.text,
    lineHeight: 17,
  },
  inlineViewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 8,
    alignSelf: 'flex-start',
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  inlineViewBtnText: {
    fontSize: 11,
    fontFamily: FONTS.bold,
    color: COLORS.primaryDark,
  },
  ehrDetailCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  ehrDetailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  ehrDetailTitle: {
    flex: 1,
    fontSize: 14,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  ehrDetailBody: {
    fontSize: 13,
    fontFamily: FONTS.regular,
    color: COLORS.textSecondary,
    lineHeight: 19,
  },
  mutedHint: {
    fontSize: 12,
    fontFamily: FONTS.medium,
    color: COLORS.textSubtle,
  },
  rxMedRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.bg,
    padding: 10,
    borderRadius: RADIUS.md,
  },
  rxDrugName: {
    fontSize: 13,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  rxDrugMeta: {
    fontSize: 11,
    fontFamily: FONTS.medium,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  recordItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  recordIcon: {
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
  },
  recordNotes: {
    fontSize: 11,
    fontFamily: FONTS.regular,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  openBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
  },
  openBtnText: {
    color: COLORS.white,
    fontSize: 11,
    fontFamily: FONTS.bold,
  },
});
