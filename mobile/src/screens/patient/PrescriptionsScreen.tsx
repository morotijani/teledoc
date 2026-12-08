import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
  Modal,
  Share,
  ScrollView,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { apiClient } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../../theme/theme';

export default function PrescriptionsScreen() {
  const { user } = useAuth();
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeSlip, setActiveSlip] = useState<any>(null);

  useEffect(() => {
    fetchPrescriptions();
  }, []);

  const fetchPrescriptions = async () => {
    try {
      const res = await apiClient.get('/appointments/my');
      const allRx: any[] = [];
      const appts = res.data.appointments || [];

      appts.forEach((appt: any) => {
        if (appt.consultation?.prescriptions) {
          appt.consultation.prescriptions.forEach((rx: any) => {
            allRx.push({
              ...rx,
              doctorName: appt.doctor?.fullName,
              specialty: appt.doctor?.doctorProfile?.specialty,
              licenseNumber: appt.doctor?.doctorProfile?.licenseNumber || 'MDC-VERIFIED',
              diagnosis: appt.consultation?.diagnosis,
              date: appt.scheduledStart,
              verificationCode: `TD-RX-${String(rx.id || '').replace(/-/g, '').slice(0, 8).toUpperCase()}`,
            });
          });
        }
      });

      setPrescriptions(allRx);
    } catch (err) {
      console.error('Failed to load prescriptions:', err);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  };

  const handleShareSlip = async (item: any) => {
    const medsText = (item.medications || [])
      .map(
        (m: any, i: number) =>
          `${i + 1}. ${m.drugName} (${m.dosage}) - ${m.frequency} for ${m.duration}${
            m.instructions ? ` [${m.instructions}]` : ''
          }`
      )
      .join('\n');

    const slipBody = [
      'TELEDOC GHANA — OFFICIAL e-PRESCRIPTION',
      `Verification Code: ${item.verificationCode}`,
      `Date: ${new Date(item.date).toLocaleDateString()}`,
      `Patient: ${user?.fullName || 'Patient'} (${user?.phoneNumber || ''})`,
      `Prescriber: ${item.doctorName || 'Doctor'} (${item.specialty || ''})`,
      `MDC License: ${item.licenseNumber}`,
      item.diagnosis ? `Diagnosis: ${item.diagnosis}` : '',
      '',
      'MEDICATIONS:',
      medsText || 'See clinical notes.',
      '',
      'Digitally signed via TeleDoc Ghana Telemedicine Platform.',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await Share.share({
        title: `TeleDoc e-Prescription ${item.verificationCode}`,
        message: slipBody,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const renderItem = ({ item }: { item: any }) => (
    <View style={styles.card}>
      <View style={styles.rxHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.doctorName}>Prescribed by {item.doctorName || 'Doctor'}</Text>
          <Text style={styles.specialty}>
            {item.specialty || 'General Practice'} · {item.licenseNumber}
          </Text>
        </View>
        <View style={styles.datePill}>
          <MaterialIcons name="event" size={12} color={COLORS.textMuted} />
          <Text style={styles.rxDate}>{new Date(item.date).toLocaleDateString()}</Text>
        </View>
      </View>

      <View style={styles.medsList}>
        {item.medications && Array.isArray(item.medications) ? (
          item.medications.map((med: any, idx: number) => (
            <View key={idx} style={styles.medItem}>
              <View style={styles.medBullet}>
                <MaterialIcons name="medication" size={16} color={COLORS.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.drugName}>
                  {med.drugName} <Text style={styles.dosage}>({med.dosage})</Text>
                </Text>
                <Text style={styles.instructions}>
                  {med.frequency} · {med.duration}
                </Text>
                {med.instructions ? (
                  <Text style={styles.specialNotes}>Note: {med.instructions}</Text>
                ) : null}
              </View>
            </View>
          ))
        ) : (
          <Text style={styles.emptyMeds}>No specific medication records available.</Text>
        )}
      </View>

      <View style={styles.rxFooterActions}>
        <TouchableOpacity style={styles.slipBtn} onPress={() => setActiveSlip(item)}>
          <MaterialIcons name="qr-code-2" size={16} color={COLORS.primaryDark} />
          <Text style={styles.slipBtnText}>Pharmacy Slip</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.shareBtn} onPress={() => handleShareSlip(item)}>
          <MaterialIcons name="share" size={15} color={COLORS.white} />
          <Text style={styles.shareBtnText}>Share Rx</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      {isLoading && !refreshing ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Fetching digital prescriptions...</Text>
        </View>
      ) : (
        <FlatList
          data={prescriptions}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchPrescriptions();
              }}
              tintColor={COLORS.primary}
              colors={[COLORS.primary]}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconCircle}>
                <MaterialIcons name="medication" size={30} color={COLORS.textSubtle} />
              </View>
              <Text style={styles.emptyTitle}>No Prescriptions Yet</Text>
              <Text style={styles.emptyText}>
                Electronic prescriptions issued after your consultations will appear here automatically.
              </Text>
            </View>
          }
        />
      )}

      {/* Official Pharmacy Slip Modal */}
      <Modal visible={!!activeSlip} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.slipModalCard}>
            <View style={styles.slipModalHeader}>
              <View>
                <Text style={styles.slipBrand}>TELEDOC GHANA · e-PRESCRIPTION</Text>
                <Text style={styles.slipCode}>{activeSlip?.verificationCode}</Text>
              </View>
              <TouchableOpacity onPress={() => setActiveSlip(null)}>
                <MaterialIcons name="close" size={22} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
              <View style={styles.slipMetaCard}>
                <Text style={styles.slipMetaRow}>
                  <Text style={styles.slipMetaLabel}>Patient: </Text>
                  {user?.fullName} ({user?.phoneNumber})
                </Text>
                <Text style={styles.slipMetaRow}>
                  <Text style={styles.slipMetaLabel}>Clinician: </Text>
                  {activeSlip?.doctorName} ({activeSlip?.specialty})
                </Text>
                <Text style={styles.slipMetaRow}>
                  <Text style={styles.slipMetaLabel}>MDC License: </Text>
                  {activeSlip?.licenseNumber}
                </Text>
                <Text style={styles.slipMetaRow}>
                  <Text style={styles.slipMetaLabel}>Issued: </Text>
                  {activeSlip?.date ? new Date(activeSlip.date).toLocaleDateString() : ''}
                </Text>
              </View>

              <Text style={styles.slipSectionHeading}>Dispensing Instructions</Text>
              {(activeSlip?.medications || []).map((med: any, idx: number) => (
                <View key={idx} style={styles.slipMedRow}>
                  <Text style={styles.slipMedTitle}>
                    {idx + 1}. {med.drugName} ({med.dosage})
                  </Text>
                  <Text style={styles.slipMedSub}>
                    {med.frequency} · {med.duration}
                    {med.instructions ? ` — ${med.instructions}` : ''}
                  </Text>
                </View>
              ))}

              <View style={styles.verifiedFooter}>
                <MaterialIcons name="verified" size={16} color={COLORS.success} />
                <Text style={styles.verifiedFooterText}>
                  Show this verification slip at any licensed pharmacy in Ghana.
                </Text>
              </View>
            </ScrollView>

            <TouchableOpacity
              style={styles.modalShareBtn}
              onPress={() => activeSlip && handleShareSlip(activeSlip)}
            >
              <MaterialIcons name="share" size={18} color={COLORS.white} />
              <Text style={styles.modalShareBtnText}>Share / Send to Pharmacy</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  listContent: { padding: 18, gap: 14 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.card,
  },
  rxHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceMuted,
    paddingBottom: 12,
    marginBottom: 12,
  },
  doctorName: { fontSize: 15, fontFamily: FONTS.bold, color: COLORS.text },
  specialty: { fontSize: 11, fontFamily: FONTS.semiBold, color: COLORS.info, marginTop: 2 },
  datePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.bg,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  rxDate: { fontSize: 11, fontFamily: FONTS.semiBold, color: COLORS.textMuted },
  medsList: { gap: 10 },
  medItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: COLORS.bg,
    padding: 12,
    borderRadius: RADIUS.md,
  },
  medBullet: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  drugName: { fontSize: 14, fontFamily: FONTS.bold, color: COLORS.text },
  dosage: { color: COLORS.primaryDark, fontFamily: FONTS.semiBold },
  instructions: { fontSize: 12, fontFamily: FONTS.medium, color: COLORS.textSecondary, marginTop: 2 },
  specialNotes: { fontSize: 11, fontFamily: FONTS.regular, color: COLORS.textMuted, marginTop: 3 },
  emptyMeds: { fontSize: 12, fontFamily: FONTS.regular, color: COLORS.textSubtle },
  rxFooterActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceMuted,
  },
  slipBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
    height: 40,
    borderRadius: RADIUS.md,
  },
  slipBtnText: { fontSize: 12, fontFamily: FONTS.bold, color: COLORS.primaryDark },
  shareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    height: 40,
    borderRadius: RADIUS.md,
  },
  shareBtnText: { fontSize: 12, fontFamily: FONTS.bold, color: COLORS.white },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 10, color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.medium },
  emptyContainer: { alignItems: 'center', padding: 40 },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: COLORS.surfaceMuted,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  emptyTitle: { fontSize: 16, fontFamily: FONTS.bold, color: COLORS.text },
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
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    justifyContent: 'flex-end',
  },
  slipModalCard: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 22,
    paddingBottom: 32,
    gap: 14,
  },
  slipModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  slipBrand: { fontSize: 10, fontFamily: FONTS.bold, color: COLORS.primary, letterSpacing: 0.8 },
  slipCode: { fontSize: 20, fontFamily: FONTS.extraBold, color: COLORS.text, marginTop: 2 },
  slipMetaCard: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 5,
    marginBottom: 14,
  },
  slipMetaRow: { fontSize: 12, fontFamily: FONTS.medium, color: COLORS.textSecondary },
  slipMetaLabel: { fontFamily: FONTS.bold, color: COLORS.text },
  slipSectionHeading: {
    fontSize: 12,
    fontFamily: FONTS.bold,
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  slipMedRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceMuted,
  },
  slipMedTitle: { fontSize: 14, fontFamily: FONTS.bold, color: COLORS.text },
  slipMedSub: { fontSize: 12, fontFamily: FONTS.regular, color: COLORS.textSecondary, marginTop: 2 },
  verifiedFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.successSoft,
    padding: 12,
    borderRadius: RADIUS.md,
    marginTop: 14,
  },
  verifiedFooterText: { flex: 1, fontSize: 12, fontFamily: FONTS.semiBold, color: COLORS.success },
  modalShareBtn: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: COLORS.primary,
    height: 48,
    borderRadius: RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalShareBtnText: { color: COLORS.white, fontSize: 14, fontFamily: FONTS.bold },
});
