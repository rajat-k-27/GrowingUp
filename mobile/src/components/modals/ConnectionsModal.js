import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
} from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { COLORS } from '../../theme/colors';

export const ConnectionsModal = ({
  visible,
  onClose,
  identity,
  roomCode,
  partners = [],
  allMembers = [],
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopyCode = async () => {
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {}

    if (roomCode) {
      await Clipboard.setStringAsync(roomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Find offline members and remove any duplicates (matching web ConnectionsModal.js)
  const normalizedIdentity = (identity || '').trim().toLowerCase();
  const activeMembersSet = new Set(
    [...(partners || []), identity]
      .filter(Boolean)
      .map((u) => u.trim().toLowerCase())
  );

  const offlineMembers = Array.from(
    new Set(
      (allMembers || []).filter(
        (m) => m && !activeMembersSet.has(m.trim().toLowerCase())
      )
    )
  );

  const totalOnline = (partners?.length || 0) + 1;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.modalCard}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <Feather name="users" size={18} color="#60a5fa" />
              <Text style={styles.headerTitle}>ROOM CONNECTIONS</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
              <Feather name="x" size={20} color="#94a3b8" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
            {/* Room Code Card */}
            {!!roomCode && (
              <View style={styles.codeCard}>
                <View>
                  <Text style={styles.codeLabel}>ROOM CODE</Text>
                  <Text style={styles.codeValue}>{roomCode}</Text>
                </View>
                <TouchableOpacity
                  onPress={handleCopyCode}
                  style={styles.copyBtn}
                  activeOpacity={0.7}
                >
                  <Feather
                    name={copied ? 'check' : 'copy'}
                    size={18}
                    color="#60a5fa"
                  />
                </TouchableOpacity>
              </View>
            )}

            {/* Network Status Bar */}
            <View style={styles.statusBar}>
              <Text style={styles.statusLabel}>NETWORK STATUS</Text>
              <View style={styles.onlineBadge}>
                <View style={styles.pulseDotGreen} />
                <Text style={styles.onlineText}>{totalOnline} ONLINE</Text>
              </View>
            </View>

            {/* Members List */}
            <View style={styles.membersList}>
              {/* Current User (YOU) */}
              <View style={styles.memberCard}>
                <View style={styles.memberLeft}>
                  <View style={styles.pulseDotGreen} />
                  <Text style={styles.memberName}>{identity || 'ANONYMOUS'}</Text>
                </View>
                <View style={styles.badgeYou}>
                  <Text style={styles.badgeYouText}>YOU</Text>
                </View>
              </View>

              {/* Active Online Partners */}
              {partners.map((p, idx) => (
                <View key={`partner_${idx}`} style={styles.memberCard}>
                  <View style={styles.memberLeft}>
                    <View style={styles.pulseDotBlue} />
                    <Text style={styles.memberName}>{p}</Text>
                  </View>
                  <View style={styles.badgeActive}>
                    <Text style={styles.badgeActiveText}>ACTIVE</Text>
                  </View>
                </View>
              ))}

              {/* Offline Members */}
              {offlineMembers.map((p, idx) => (
                <View
                  key={`offline_${idx}`}
                  style={[styles.memberCard, styles.memberCardOffline]}
                >
                  <View style={styles.memberLeft}>
                    <View style={styles.dotGray} />
                    <Text style={[styles.memberName, styles.memberNameOffline]}>
                      {p}
                    </Text>
                  </View>
                  <View style={styles.badgeInactive}>
                    <Feather name="clock" size={10} color="#64748b" />
                    <Text style={styles.badgeInactiveText}>INACTIVE</Text>
                  </View>
                </View>
              ))}

              {/* Empty State */}
              {partners.length === 0 && offlineMembers.length === 0 && (
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyText}>
                    No other peers have joined this room yet.
                  </Text>
                </View>
              )}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#0a0a0f',
    borderWidth: 1,
    borderColor: '#1f2937',
    borderRadius: 16,
    overflow: 'hidden',
    maxHeight: '75%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1f2937',
    backgroundColor: 'rgba(17, 24, 39, 0.5)',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 13,
    fontFamily: 'monospace',
    fontWeight: '700',
    color: '#60a5fa',
    letterSpacing: 2,
  },
  closeBtn: {
    padding: 4,
  },
  content: {
    padding: 16,
  },
  codeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(59, 130, 246, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.25)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  codeLabel: {
    fontSize: 9,
    fontFamily: 'monospace',
    fontWeight: '700',
    color: '#60a5fa',
    letterSpacing: 1.5,
    marginBottom: 2,
  },
  codeValue: {
    fontSize: 20,
    fontFamily: 'monospace',
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 3,
  },
  copyBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: 'rgba(59, 130, 246, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#1f2937',
    marginBottom: 12,
  },
  statusLabel: {
    fontSize: 10,
    fontFamily: 'monospace',
    color: '#6b7280',
    letterSpacing: 1.5,
    fontWeight: '600',
  },
  onlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pulseDotGreen: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#22c55e',
    shadowColor: '#22c55e',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 6,
    elevation: 3,
  },
  pulseDotBlue: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#3b82f6',
    shadowColor: '#3b82f6',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 6,
    elevation: 3,
  },
  dotGray: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#4b5563',
  },
  onlineText: {
    fontSize: 10,
    fontFamily: 'monospace',
    fontWeight: '700',
    color: '#22c55e',
    letterSpacing: 1,
  },
  membersList: {
    gap: 8,
    paddingBottom: 16,
  },
  memberCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#050508',
    borderWidth: 1,
    borderColor: '#1f2937',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  memberCardOffline: {
    opacity: 0.6,
    borderColor: '#1e293b55',
  },
  memberLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  memberName: {
    fontSize: 13,
    fontFamily: 'monospace',
    fontWeight: '700',
    color: '#e5e7eb',
    letterSpacing: 0.5,
  },
  memberNameOffline: {
    color: '#94a3b8',
  },
  badgeYou: {
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.3)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeYouText: {
    fontSize: 9,
    fontFamily: 'monospace',
    fontWeight: '800',
    color: '#22c55e',
    letterSpacing: 1,
  },
  badgeActive: {
    backgroundColor: 'rgba(59, 130, 246, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.3)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeActiveText: {
    fontSize: 9,
    fontFamily: 'monospace',
    fontWeight: '800',
    color: '#60a5fa',
    letterSpacing: 1,
  },
  badgeInactive: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(30, 41, 59, 0.4)',
    borderWidth: 1,
    borderColor: '#1f2937',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeInactiveText: {
    fontSize: 9,
    fontFamily: 'monospace',
    fontWeight: '700',
    color: '#64748b',
    letterSpacing: 1,
  },
  emptyContainer: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 11,
    fontFamily: 'monospace',
    color: '#6b7280',
    fontStyle: 'italic',
    textAlign: 'center',
  },
});

