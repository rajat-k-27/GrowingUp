import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Alert,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { Ionicons, Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { format } from 'date-fns';
import { COLORS, SHADOWS } from '../../theme/colors';
import { CyberButton } from '../common/CyberButton';
import { useSocket } from '../../context/SocketContext';
import { useAuth } from '../../context/AuthContext';
import { ConfirmModal } from '../common/ConfirmModal';

export const SecretApp = ({ visible, onClose }) => {
  const insets = useSafeAreaInsets();
  const { socket } = useSocket();
  const { user, activeRoomCode } = useAuth();

  const topInset = Platform.OS === 'android'
    ? Math.max(insets.top, RNStatusBar.currentHeight || 0) + 10
    : Math.max(insets.top, 20) + 6;

  const [pin, setPin] = useState('');
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [secrets, setSecrets] = useState([]);
  const [newSecretText, setNewSecretText] = useState('');
  const [secretAlert, setSecretAlert] = useState(null);

  useEffect(() => {
    if (!socket || !visible) return;

    const handleSecretHistory = (data) => {
      if (data && data.pin === pin) {
        setSecrets(Array.isArray(data.history) ? data.history : []);
      }
    };

    const handleNewSecretMessage = (msg) => {
      if (msg && msg.pin === pin) {
        setSecrets((prev) => [...prev, msg]);
      }
    };

    socket.on('secretHistory', handleSecretHistory);
    socket.on('newSecretMessage', handleNewSecretMessage);

    return () => {
      socket.off('secretHistory', handleSecretHistory);
      socket.off('newSecretMessage', handleNewSecretMessage);
    };
  }, [socket, visible, pin]);

  const handleUnlock = () => {
    if (pin.length < 4) {
      setSecretAlert({ title: 'PIN REQUIRED', message: 'Please enter a 4-digit PIN to decrypt classified records.' });
      return;
    }

    setIsUnlocked(true);
    socket?.emit('getSecretHistory', { pin, roomCode: activeRoomCode });
  };

  const handleLock = () => {
    setIsUnlocked(false);
    setPin('');
    setSecrets([]);
    setNewSecretText('');
  };

  const handlePostSecret = () => {
    if (!newSecretText.trim()) return;

    const payload = {
      pin,
      text: newSecretText.trim(),
      sender: user.username,
      roomCode: activeRoomCode,
      createdAt: new Date(),
    };

    socket?.emit('secretMessage', payload);
    setNewSecretText('');
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        {/* Modern Cyber Header */}
        <View style={[styles.appBar, { paddingTop: topInset }]}>
          <View style={styles.appBarLeft}>
            <View style={[styles.iconBox, { borderColor: 'rgba(148, 163, 184, 0.40)', backgroundColor: 'rgba(148, 163, 184, 0.15)' }]}>
              <Feather name="lock" size={17} color="#94a3b8" />
            </View>
            <View>
              <Text style={styles.appBarTitle}>SECRET</Text>
              {isUnlocked && (
                <Text style={styles.unlockedTagText}>DECRYPTED (PIN: {pin})</Text>
              )}
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            {isUnlocked && (
              <TouchableOpacity onPress={handleLock} style={styles.lockBtn} activeOpacity={0.8}>
                <Feather name="lock" size={14} color="#94a3b8" />
                <Text style={styles.lockBtnText}>LOCK</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={() => {
                handleLock();
                onClose();
              }}
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={20} color={COLORS.cream} />
            </TouchableOpacity>
          </View>
        </View>

        {!isUnlocked ? (
          /* Lock Screen / PIN Entry */
          <View style={styles.pinContainer}>
            <View style={styles.shieldGlassContainer}>
              <Feather name="shield" size={42} color={COLORS.red} />
            </View>
            <Text style={styles.pinTitle}>ENCRYPTED VAULT</Text>
            <Text style={styles.pinSubtitle}>
              Enter room secret PIN to decrypt classified messages and records.
            </Text>

            <TextInput
              style={styles.pinInput}
              value={pin}
              onChangeText={setPin}
              placeholder="••••"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={6}
            />

            <CyberButton
              title="UNLOCK VAULT"
              onPress={handleUnlock}
              variant="red"
              style={{ width: '80%', marginTop: 8 }}
            />
          </View>
        ) : (
          /* Vault Content */
          <View style={styles.vaultContainer}>
            <FlatList
              data={secrets}
              keyExtractor={(item, index) => item._id || String(index)}
              renderItem={({ item }) => (
                <View style={styles.secretCard}>
                  <Text style={styles.secretText}>{item.text}</Text>
                  <View style={styles.secretFooter}>
                    <Text style={styles.secretSender}>by {item.sender}</Text>
                    <Text style={styles.secretTime}>
                      {item.createdAt ? format(new Date(item.createdAt), 'MMM d, h:mm a') : ''}
                    </Text>
                  </View>
                </View>
              )}
              ListEmptyComponent={
                <View style={styles.emptyVault}>
                  <Feather name="eye-off" size={36} color={COLORS.textMuted} />
                  <Text style={styles.emptyVaultText}>
                    No secret messages found under PIN {pin}.
                  </Text>
                </View>
              }
              contentContainerStyle={styles.listContent}
            />

            {/* Secret Composer */}
            <View style={styles.composer}>
              <TextInput
                style={styles.composerInput}
                value={newSecretText}
                onChangeText={setNewSecretText}
                placeholder="Write encrypted note..."
                placeholderTextColor={COLORS.textMuted}
                multiline
              />
              <CyberButton
                title="SAVE"
                onPress={handlePostSecret}
                variant="red"
                style={{ paddingVertical: 10, paddingHorizontal: 16 }}
              />
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bgDark,
  },
  appBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 52,
    paddingBottom: 14,
    paddingHorizontal: 18,
    backgroundColor: 'rgba(15, 18, 26, 0.90)',
    borderBottomWidth: 1,
    borderColor: COLORS.glassBorder,
    ...SHADOWS.soft,
  },
  appBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  appBarTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.cream,
    letterSpacing: 0.8,
  },
  unlockedTagText: {
    fontSize: 10,
    color: COLORS.red,
    fontWeight: '700',
  },
  lockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  lockBtnText: {
    color: COLORS.red,
    fontSize: 11,
    fontWeight: '800',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.glassBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  shieldGlassContainer: {
    width: 80,
    height: 80,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    ...SHADOWS.glass,
  },
  pinTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: COLORS.cream,
    letterSpacing: 1.5,
    marginBottom: 8,
  },
  pinSubtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 24,
    maxWidth: 290,
  },
  pinInput: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    borderRadius: 16,
    width: '64%',
    paddingVertical: 14,
    fontSize: 26,
    color: COLORS.cream,
    textAlign: 'center',
    letterSpacing: 10,
    marginBottom: 22,
    fontWeight: '700',
  },
  vaultContainer: {
    flex: 1,
  },
  listContent: {
    padding: 18,
    paddingBottom: 24,
  },
  secretCard: {
    backgroundColor: 'rgba(18, 22, 31, 0.78)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    padding: 16,
    marginBottom: 12,
    position: 'relative',
    overflow: 'hidden',
    ...SHADOWS.glass,
  },
  cardTopShimmer: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  secretText: {
    color: COLORS.cream,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 10,
    fontWeight: '500',
  },
  secretFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  secretSender: {
    fontSize: 12,
    color: '#94a3b8',
    fontWeight: '700',
  },
  secretTime: {
    fontSize: 10,
    color: COLORS.textMuted,
  },
  emptyVault: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 44,
    gap: 8,
  },
  emptyVaultText: {
    color: COLORS.textMuted,
    fontSize: 13,
    textAlign: 'center',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    paddingBottom: 28,
    backgroundColor: 'rgba(15, 18, 26, 0.94)',
    borderTopWidth: 1,
    borderColor: COLORS.glassBorder,
    gap: 10,
  },
  composerInput: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    color: COLORS.cream,
    fontSize: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
    maxHeight: 80,
  },
});
