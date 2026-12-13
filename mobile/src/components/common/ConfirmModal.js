import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Pressable,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

export const ConfirmModal = ({
  visible,
  onClose,
  onConfirm,
  title = 'CONFIRM ACTION',
  message = 'Are you sure you want to proceed?',
  confirmText = 'CONFIRM',
  cancelText = 'CANCEL',
  confirmVariant = 'red', // 'red' | 'blue' | 'green' | 'purple'
  icon = 'alert-triangle',
}) => {
  if (!visible) return null;

  const handleConfirm = () => {
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {}
    if (onConfirm) onConfirm();
    if (onClose) onClose();
  };

  const handleCancel = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    if (onClose) onClose();
  };

  const isDestructive = confirmVariant === 'red';
  const accentColor =
    confirmVariant === 'green'
      ? '#22c55e'
      : confirmVariant === 'blue'
      ? '#3b82f6'
      : confirmVariant === 'purple'
      ? '#c084fc'
      : '#ef4444';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={handleCancel}>
        <Pressable
          style={[
            styles.modalCard,
            { borderColor: isDestructive ? 'rgba(239, 68, 68, 0.45)' : 'rgba(59, 130, 246, 0.45)' },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <View
            style={[
              styles.header,
              {
                backgroundColor: isDestructive
                  ? 'rgba(239, 68, 68, 0.08)'
                  : 'rgba(59, 130, 246, 0.08)',
                borderBottomColor: isDestructive
                  ? 'rgba(239, 68, 68, 0.25)'
                  : 'rgba(59, 130, 246, 0.25)',
              },
            ]}
          >
            <View style={styles.headerTitleRow}>
              <Feather name={icon} size={18} color={accentColor} />
              <Text style={[styles.headerTitle, { color: accentColor }]}>
                {title}
              </Text>
            </View>
            <TouchableOpacity onPress={handleCancel} style={styles.closeBtn} activeOpacity={0.7}>
              <Feather name="x" size={18} color="#94a3b8" />
            </TouchableOpacity>
          </View>

          {/* Body */}
          <View style={styles.body}>
            <Text style={styles.messageText}>{message}</Text>

            {/* Actions */}
            <View style={styles.buttonRow}>
              {cancelText ? (
                <TouchableOpacity
                  onPress={handleCancel}
                  style={styles.cancelBtn}
                  activeOpacity={0.8}
                >
                  <Text style={styles.cancelBtnText}>{cancelText}</Text>
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity
                onPress={handleConfirm}
                style={[
                  styles.confirmBtn,
                  {
                    backgroundColor: accentColor,
                    shadowColor: accentColor,
                  },
                ]}
                activeOpacity={0.85}
              >
                <Text style={styles.confirmBtnText}>{confirmText}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#0a0a0f',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.6,
    shadowRadius: 20,
    elevation: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 12,
    fontFamily: 'monospace',
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  closeBtn: {
    padding: 2,
  },
  body: {
    padding: 18,
  },
  messageText: {
    fontSize: 13,
    fontFamily: 'monospace',
    color: '#cbd5e1',
    lineHeight: 20,
    marginBottom: 20,
  },
  buttonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 11,
    fontFamily: 'monospace',
    fontWeight: '700',
    color: '#94a3b8',
    letterSpacing: 1.2,
  },
  confirmBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 4,
  },
  confirmBtnText: {
    fontSize: 11,
    fontFamily: 'monospace',
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: 1.2,
  },
});

