import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { COLORS } from '../../theme/colors';
import { CyberButton } from './CyberButton';
import { useAuth } from '../../context/AuthContext';

export const ServerConfigModal = ({ visible, onClose }) => {
  const { serverUrl, changeServerUrl } = useAuth();
  const [inputUrl, setInputUrl] = useState(serverUrl);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  useEffect(() => {
    setInputUrl(serverUrl);
    setTestResult(null);
  }, [serverUrl, visible]);

  const handleTest = async () => {
    if (!inputUrl) return;
    setIsTesting(true);
    setTestResult(null);

    const clean = inputUrl.trim().replace(/\/+$/, '');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
      const res = await fetch(`${clean}/api/me`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      // Status 401 proves the server is reachable and running Express!
      if (res.status === 401 || res.status === 200 || res.status === 404) {
        setTestResult({ success: true, message: 'Connected successfully to backend!' });
      } else {
        setTestResult({ success: false, message: `Server replied with status ${res.status}` });
      }
    } catch (err) {
      clearTimeout(timeout);
      setTestResult({
        success: false,
        message: err.name === 'AbortError' ? 'Connection timed out' : err.message || 'Cannot reach IP',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = async () => {
    if (!inputUrl) return;
    const clean = inputUrl.trim().replace(/\/+$/, '');
    await changeServerUrl(clean);
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {}
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.container}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Ionicons name="server-outline" size={20} color={COLORS.cyan} />
              <Text style={styles.title}>SERVER CONFIG</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <Text style={styles.subtitle}>
            Your phone and computer must be on the same Wi-Fi network. Select your computer's local IP below or enter a custom backend URL.
          </Text>

          {/* Quick presets */}
          <View style={styles.presets}>
            <TouchableOpacity
              style={[styles.presetChip, styles.presetChipHighlight]}
              onPress={() => setInputUrl('http://192.168.1.39:5000')}
            >
              <Text style={[styles.presetText, styles.presetTextHighlight]}>
                Wi-Fi LAN (192.168.1.39)
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.presetChip}
              onPress={() => setInputUrl('http://10.0.2.2:5000')}
            >
              <Text style={styles.presetText}>Android Emu (10.0.2.2)</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.presetChip}
              onPress={() => setInputUrl('http://localhost:5000')}
            >
              <Text style={styles.presetText}>iOS Sim (localhost)</Text>
            </TouchableOpacity>
          </View>

          {/* Input field */}
          <View style={styles.inputWrapper}>
            <Ionicons name="globe-outline" size={18} color={COLORS.cyan} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              value={inputUrl}
              onChangeText={setInputUrl}
              placeholder="e.g. http://192.168.1.39:5000"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          {/* Test connection feedback */}
          {testResult && (
            <View
              style={[
                styles.resultBox,
                testResult.success ? styles.resultSuccess : styles.resultError,
              ]}
            >
              <Ionicons
                name={testResult.success ? 'checkmark-circle' : 'alert-circle'}
                size={18}
                color={testResult.success ? COLORS.green : COLORS.red}
              />
              <Text
                style={[
                  styles.resultText,
                  { color: testResult.success ? COLORS.green : COLORS.red },
                ]}
              >
                {testResult.message}
              </Text>
            </View>
          )}

          {/* Actions */}
          <View style={styles.actions}>
            <CyberButton
              title={isTesting ? 'Testing...' : 'Test Ping'}
              onPress={handleTest}
              variant="outline"
              loading={isTesting}
              style={{ flex: 1, marginRight: 8 }}
            />
            <CyberButton
              title="Save & Apply"
              onPress={handleSave}
              variant="cyan"
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: COLORS.bgOverlay,
    justifyContent: 'center',
    padding: 20,
  },
  container: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(0, 240, 255, 0.3)',
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.cyan,
    letterSpacing: 1.5,
  },
  closeBtn: {
    padding: 4,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginBottom: 16,
    lineHeight: 18,
  },
  presets: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
    flexWrap: 'wrap',
  },
  presetChip: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  presetChipHighlight: {
    backgroundColor: 'rgba(0, 240, 255, 0.15)',
    borderColor: COLORS.cyan,
  },
  presetText: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontFamily: 'monospace',
  },
  presetTextHighlight: {
    color: COLORS.cyan,
    fontWeight: '700',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgInput,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 12,
    marginBottom: 16,
  },
  inputIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    color: '#FFF',
    fontSize: 14,
    paddingVertical: 12,
    fontFamily: 'monospace',
  },
  resultBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    marginBottom: 16,
  },
  resultSuccess: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  resultError: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  resultText: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
});
