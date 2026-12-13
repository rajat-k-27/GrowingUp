import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { COLORS } from '../../theme/colors';
import { useSocket } from '../../context/SocketContext';
import { useAuth } from '../../context/AuthContext';

export const PingModal = ({ visible, onClose }) => {
  const { socket } = useSocket();
  const { user, activeRoomCode } = useAuth();

  const pingReasons = [
    'BRO',
    'LOOK AT THIS',
    "I'M BORED",
    'CALL ME LATER',
    'EMERGENCY',
    'NO REASON',
    '🗿',
    'WAKE UP',
  ];

  const handlePing = (reason) => {
    try {
      if (reason === 'EMERGENCY') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      } else {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }
    } catch {}

    if (socket && socket.connected) {
      socket.emit('pingBro', {
        identity: user?.username,
        reason,
        roomCode: activeRoomCode,
      });
    }

    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <View style={styles.alertIconRing}>
                <Feather name="alert-triangle" size={18} color="#00f0ff" />
              </View>
              <Text style={styles.headerTitle}>INITIATE PING</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Feather name="x" size={18} color="#9ca3af" />
            </TouchableOpacity>
          </View>

          {/* Body */}
          <View style={styles.body}>
            <Text style={styles.subtitle}>SELECT PROTOCOL</Text>

            <View style={styles.grid}>
              {pingReasons.map((r, idx) => {
                const isEmergency = r === 'EMERGENCY';
                return (
                  <TouchableOpacity
                    key={idx}
                    style={[
                      styles.reasonBtn,
                      isEmergency && styles.emergencyBtn,
                    ]}
                    onPress={() => handlePing(r)}
                    activeOpacity={0.75}
                  >
                    <Text
                      style={[
                        styles.reasonText,
                        isEmergency && styles.emergencyText,
                      ]}
                    >
                      {r}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity onPress={onClose} style={styles.cancelBtn}>
              <Text style={styles.cancelText}>CANCEL</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: 'rgba(10, 12, 18, 0.96)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(0, 240, 255, 0.35)',
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderColor: 'rgba(0, 240, 255, 0.20)',
    backgroundColor: 'rgba(0, 240, 255, 0.05)',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  alertIconRing: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(0, 240, 255, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(0, 240, 255, 0.30)',
  },
  headerTitle: {
    fontSize: 14,
    fontWeight: '800',
    fontFamily: 'monospace',
    color: '#00f0ff',
    letterSpacing: 2,
  },
  closeBtn: {
    padding: 4,
  },
  body: {
    padding: 20,
  },
  subtitle: {
    fontSize: 11,
    fontFamily: 'monospace',
    color: COLORS.textMuted,
    textAlign: 'center',
    letterSpacing: 2,
    marginBottom: 16,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  reasonBtn: {
    width: '48%',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    borderRadius: 10,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reasonText: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'monospace',
    color: '#ededed',
    letterSpacing: 1,
    textAlign: 'center',
  },
  emergencyBtn: {
    width: '100%',
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderColor: 'rgba(239, 68, 68, 0.40)',
  },
  emergencyText: {
    color: '#f87171',
    fontWeight: '800',
  },
  cancelBtn: {
    marginTop: 18,
    alignItems: 'center',
  },
  cancelText: {
    fontSize: 11,
    fontFamily: 'monospace',
    fontWeight: '700',
    color: COLORS.textMuted,
    letterSpacing: 1.5,
  },
});
