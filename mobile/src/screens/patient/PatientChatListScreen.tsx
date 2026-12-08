import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  SafeAreaView,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { apiClient } from '../../api/client';
import Avatar from '../../components/Avatar';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../../theme/theme';

export default function PatientChatListScreen({ navigation }: any) {
  const [threads, setThreads] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchThreads();
    const unsubscribe = navigation.addListener('focus', () => {
      fetchThreads();
    });
    return unsubscribe;
  }, [navigation]);

  const fetchThreads = async () => {
    try {
      const res = await apiClient.get('/appointments/my/chats');
      setThreads(res.data.threads || []);
    } catch (err) {
      console.error('Failed to load patient messages:', err);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  };

  const filtered = threads.filter((t) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      t.doctor.fullName.toLowerCase().includes(q) ||
      (t.doctor.doctorProfile?.specialty || '').toLowerCase().includes(q)
    );
  });

  const formatTimestamp = (iso: string) => {
    const date = new Date(iso);
    const now = new Date();
    if (date.toDateString() === now.toDateString()) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };

  const renderThread = ({ item }: { item: any }) => {
    const lastMsg = item.lastMessage;
    return (
      <TouchableOpacity
        style={styles.threadCard}
        activeOpacity={0.85}
        onPress={() =>
          navigation.navigate('DirectChat', {
            appointmentId: item.appointmentId,
            participantName: item.doctor.fullName,
            participantPhone: item.doctor.phoneNumber,
            participantAvatar: item.doctor.avatarUrl,
            channelId: item.channelId,
            isDoctor: false,
          })
        }
      >
        <Avatar uri={item.doctor.avatarUrl} name={item.doctor.fullName} size={48} borderRadius={16} />

        <View style={styles.threadBody}>
          <View style={styles.threadTopRow}>
            <Text style={styles.doctorName} numberOfLines={1}>
              {item.doctor.fullName}
            </Text>
            <Text style={styles.timeLabel}>
              {formatTimestamp(lastMsg ? lastMsg.createdAt : item.scheduledStart)}
            </Text>
          </View>

          <Text style={styles.specialtyLabel}>
            {item.doctor.doctorProfile?.specialty || 'Clinician'}
          </Text>

          <View style={styles.previewRow}>
            <Text style={[styles.previewText, item.unreadCount > 0 && styles.previewUnread]} numberOfLines={1}>
              {lastMsg
                ? `${lastMsg.sender?.role === 'PATIENT' ? 'You: ' : ''}${lastMsg.message}`
                : 'Tap to message your doctor'}
            </Text>
            {item.unreadCount > 0 && (
              <View style={styles.unreadBadge}>
                <Text style={styles.unreadBadgeText}>{item.unreadCount}</Text>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <View style={styles.topHeader}>
          <Text style={styles.screenTitle}>Messages</Text>
          <Text style={styles.screenSub}>
            Direct encrypted chats with your consulting physicians.
          </Text>

          <View style={styles.searchBar}>
            <MaterialIcons name="search" size={19} color={COLORS.textSubtle} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search doctors or specialties..."
              placeholderTextColor={COLORS.textSubtle}
              value={search}
              onChangeText={setSearch}
            />
          </View>
        </View>

        {isLoading && !refreshing ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>Loading conversations...</Text>
          </View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={(item) => item.appointmentId}
            renderItem={renderThread}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  fetchThreads();
                }}
                tintColor={COLORS.primary}
                colors={[COLORS.primary]}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <View style={styles.emptyIconCircle}>
                  <MaterialIcons name="forum" size={30} color={COLORS.textSubtle} />
                </View>
                <Text style={styles.emptyTitle}>No Messages Yet</Text>
                <Text style={styles.emptyText}>
                  Book a consultation with any verified doctor to start chatting directly here.
                </Text>
              </View>
            }
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.surface },
  container: { flex: 1, backgroundColor: COLORS.bg },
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
  listContent: { padding: 18, gap: 12 },
  threadCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.card,
  },
  threadBody: { flex: 1 },
  threadTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  doctorName: {
    fontSize: 15,
    fontFamily: FONTS.bold,
    color: COLORS.text,
    flex: 1,
  },
  specialtyLabel: {
    fontSize: 11,
    fontFamily: FONTS.semiBold,
    color: COLORS.info,
    marginTop: 1,
  },
  timeLabel: {
    fontSize: 11,
    fontFamily: FONTS.medium,
    color: COLORS.textSubtle,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  previewText: {
    flex: 1,
    fontSize: 13,
    fontFamily: FONTS.regular,
    color: COLORS.textMuted,
  },
  previewUnread: {
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  unreadBadgeText: {
    color: COLORS.white,
    fontSize: 10,
    fontFamily: FONTS.bold,
  },
  loadingBox: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 10, fontSize: 13, fontFamily: FONTS.medium, color: COLORS.textMuted },
  emptyBox: { alignItems: 'center', padding: 40 },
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
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 19,
  },
});
