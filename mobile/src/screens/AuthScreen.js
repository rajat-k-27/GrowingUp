import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar as RNStatusBar,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { COLORS } from '../theme/colors';
import { CyberButton } from '../components/common/CyberButton';
import { ConfirmModal } from '../components/common/ConfirmModal';
import { ServerConfigModal } from '../components/common/ServerConfigModal';
import { useAuth } from '../context/AuthContext';

export const AuthScreen = () => {
  const insets = useSafeAreaInsets();
  const { login, register, serverUrl } = useAuth();
  const [isLoginMode, setIsLoginMode] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showServerModal, setShowServerModal] = useState(false);
  const [alertState, setAlertState] = useState({
    visible: false,
    title: '',
    message: '',
    confirmText: 'OK',
    cancelText: null,
    onConfirm: null,
  });

  const topInset = Platform.OS === 'android'
    ? Math.max(insets.top, RNStatusBar.currentHeight || 0) + 12
    : Math.max(insets.top, 20) + 8;

  const handleTabChange = (loginMode) => {
    try {
      Haptics.selectionAsync();
    } catch {}
    setIsLoginMode(loginMode);
  };

  const handleSubmit = async () => {
    if (!username.trim() || !password.trim()) {
      setAlertState({
        visible: true,
        title: 'FIELDS REQUIRED',
        message: 'Please enter your agent codename and password.',
        confirmText: 'OK',
        cancelText: null,
        onConfirm: null,
      });
      return;
    }

    setLoading(true);
    try {
      if (isLoginMode) {
        await login(username.trim().toUpperCase(), password.trim());
      } else {
        await register(username.trim().toUpperCase(), password.trim());
      }
    } catch (err) {
      setAlertState({
        visible: true,
        title: 'SERVER OFFLINE',
        message: err.message || 'Could not connect to Bro-Net backend.',
        confirmText: 'CONFIGURE IP',
        cancelText: 'DISMISS',
        onConfirm: () => setShowServerModal(true),
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: topInset + 10,
            paddingBottom: Math.max(insets.bottom, 24) + 16,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Web Landing Header */}
        <View style={styles.header}>
          <View style={styles.cpuIconContainer}>
            <Feather name="cpu" size={44} color={COLORS.blue} />
          </View>
          <Text style={styles.brandTitle}>
            BRO_<Text style={{ color: COLORS.blue }}>OS</Text>
          </Text>
          <Text style={styles.brandSubtitle}>
            A PRIVATE KERNEL FOR SECURE PEER-TO-PEER CONNECTIONS
          </Text>
        </View>

        {/* Auth Glass Panel */}
        <View style={styles.glassPanel}>
          <Text style={styles.panelTitle}>BRO-NET AUTH</Text>

          {/* Mode Switcher Tabs */}
          <View style={styles.tabContainer}>
            <TouchableOpacity
              style={[styles.tabBtn, isLoginMode && styles.tabBtnActive]}
              onPress={() => handleTabChange(true)}
              activeOpacity={0.8}
            >
              <Text style={[styles.tabBtnText, isLoginMode && styles.tabBtnTextActive]}>
                LOGIN
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabBtn, !isLoginMode && styles.tabBtnActive]}
              onPress={() => handleTabChange(false)}
              activeOpacity={0.8}
            >
              <Text style={[styles.tabBtnText, !isLoginMode && styles.tabBtnTextActive]}>
                REGISTER
              </Text>
            </TouchableOpacity>
          </View>

          {/* Username Input */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>USERNAME</Text>
            <TextInput
              style={styles.textInput}
              value={username}
              onChangeText={setUsername}
              placeholder="AGENT CODENAME"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="characters"
              autoCorrect={false}
            />
          </View>

          {/* Password Input */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>PASSWORD</Text>
            <TextInput
              style={styles.textInput}
              value={password}
              onChangeText={setPassword}
              placeholder="••••••••"
              placeholderTextColor={COLORS.textMuted}
              secureTextEntry
              autoCapitalize="none"
            />
          </View>

          {/* Submit Action */}
          <CyberButton
            title={isLoginMode ? 'AUTHENTICATE' : 'INITIALIZE AGENT'}
            onPress={handleSubmit}
            variant="blue"
            loading={loading}
            style={{ marginTop: 6 }}
          />
        </View>

        {/* Server Connection Pill */}
        <TouchableOpacity
          style={styles.serverPill}
          onPress={() => setShowServerModal(true)}
          activeOpacity={0.8}
        >
          <Feather name="server" size={13} color={COLORS.blueLight} />
          <Text style={styles.serverText} numberOfLines={1}>
            BACKEND: {serverUrl}
          </Text>
          <Feather name="settings" size={12} color={COLORS.textMuted} />
        </TouchableOpacity>
      </ScrollView>

      {/* Server IP Config Modal */}
      <ServerConfigModal
        visible={showServerModal}
        onClose={() => setShowServerModal(false)}
      />

      {/* In-App Cyber Modal */}
      <ConfirmModal
        visible={alertState.visible}
        title={alertState.title}
        message={alertState.message}
        confirmText={alertState.confirmText}
        cancelText={alertState.cancelText}
        confirmVariant={alertState.confirmText === 'CONFIGURE IP' ? 'blue' : 'green'}
        onConfirm={alertState.onConfirm}
        onClose={() => setAlertState({ visible: false, title: '', message: '', confirmText: 'OK', cancelText: null, onConfirm: null })}
      />
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#050508',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  header: {
    alignItems: 'center',
    marginBottom: 24,
  },
  cpuIconContainer: {
    marginBottom: 12,
  },
  brandTitle: {
    fontSize: 38,
    fontWeight: '900',
    fontFamily: 'monospace',
    color: '#ffffff',
    letterSpacing: 4,
    marginBottom: 6,
  },
  brandSubtitle: {
    fontSize: 10,
    fontFamily: 'monospace',
    color: COLORS.blueLight,
    letterSpacing: 1.5,
    textAlign: 'center',
    lineHeight: 16,
    paddingHorizontal: 16,
  },
  glassPanel: {
    backgroundColor: 'rgba(20, 20, 25, 0.70)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1f2937',
    padding: 22,
    marginBottom: 20,
  },
  panelTitle: {
    fontSize: 18,
    fontWeight: '800',
    fontFamily: 'monospace',
    color: COLORS.blue,
    letterSpacing: 2,
    textAlign: 'center',
    marginBottom: 16,
  },
  tabContainer: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderColor: '#1f2937',
    marginBottom: 20,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderColor: 'transparent',
  },
  tabBtnActive: {
    borderColor: COLORS.blue,
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: 'monospace',
    letterSpacing: 1.5,
    color: COLORS.textMuted,
  },
  tabBtnTextActive: {
    color: COLORS.blueLight,
  },
  inputGroup: {
    marginBottom: 18,
  },
  inputLabel: {
    fontSize: 11,
    fontFamily: 'monospace',
    letterSpacing: 1.5,
    color: COLORS.textMuted,
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: '#000000',
    borderWidth: 1,
    borderColor: '#374151',
    borderRadius: 6,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: '#ffffff',
    fontSize: 14,
    fontFamily: 'monospace',
    letterSpacing: 2,
    textAlign: 'center',
  },
  serverPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(20, 20, 25, 0.50)',
    borderWidth: 1,
    borderColor: '#1f2937',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignSelf: 'center',
  },
  serverText: {
    fontSize: 11,
    fontFamily: 'monospace',
    color: COLORS.textMuted,
    letterSpacing: 1,
  },
});
