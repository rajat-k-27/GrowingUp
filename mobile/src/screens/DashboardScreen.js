import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  TextInput,
  RefreshControl,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { COLORS } from '../theme/colors';
import { CyberButton } from '../components/common/CyberButton';
import { ConfirmModal } from '../components/common/ConfirmModal';
import { ServerConfigModal } from '../components/common/ServerConfigModal';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';

export const DashboardScreen = () => {
  const insets = useSafeAreaInsets();
  const { user, logout, joinRoom, serverUrl } = useAuth();
  const { socket } = useSocket();

  // Active view tab: 'CONNECTIONS' | 'JOIN' | 'CREATE'
  const [activeTab, setActiveTab] = useState('CONNECTIONS');

  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showServerModal, setShowServerModal] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);

  // Forms
  const [joinCode, setJoinCode] = useState('');
  const [createName, setCreateName] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const topPadding = Platform.OS === 'android'
    ? Math.max(insets.top, RNStatusBar.currentHeight || 0) + 12
    : Math.max(insets.top, 20) + 8;

  const fetchRooms = async () => {
    if (!user?.username) return;
    setLoading(true);
    try {
      const data = await api.getUserRooms(user.username);
      setRooms(Array.isArray(data) ? data : []);
    } catch (err) {
      console.warn('Failed to load rooms via HTTP:', err.message);
    } finally {
      setLoading(false);
    }

    if (socket && socket.connected) {
      socket.emit('getUserRooms', user.username);
    }
  };

  useEffect(() => {
    fetchRooms();

    if (!socket) return;

    const handleRoomsList = (roomList) => {
      if (Array.isArray(roomList)) {
        setRooms(roomList);
      }
    };

    socket.on('userRoomsList', handleRoomsList);
    socket.emit('getUserRooms', user.username);

    return () => {
      socket.off('userRoomsList', handleRoomsList);
    };
  }, [socket, user?.username]);

  const handleSelectRoom = (code) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}
    joinRoom(code);
  };

  const handleJoin = (e) => {
    if (!joinCode.trim()) return;
    const code = joinCode.trim().toUpperCase();

    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {}

    if (socket && socket.connected) {
      socket.emit('addRoom', {
        username: user.username,
        roomCode: code,
        roomName: `ROOM ${code}`,
      });
    }

    joinRoom(code);
  };

  const handleCreate = (e) => {
    if (!createName.trim()) return;
    const code = Math.random().toString(36).substring(2, 8).toUpperCase();

    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {}

    if (socket && socket.connected) {
      socket.emit('addRoom', {
        username: user.username,
        roomCode: code,
        roomName: createName.trim(),
      });
    }

    joinRoom(code);
  };

  const handleLogout = () => {
    setShowLogoutModal(true);
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Top Header */}
      <View style={[styles.header, { paddingTop: topPadding }]}>
        <View style={styles.userInfo}>
          <Text style={styles.userLabel}>LOGGED IN AS:</Text>
          <Text style={styles.userName}>{user?.username || 'AGENT'}</Text>
        </View>

        <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn} activeOpacity={0.8}>
          <Feather name="log-out" size={14} color={COLORS.redLight} />
          <Text style={styles.logoutText}>LOGOUT</Text>
        </TouchableOpacity>
      </View>

      {/* Cyber Section Tabs */}
      <View style={styles.tabsRow}>
        <TouchableOpacity
          style={[styles.tabPill, activeTab === 'CONNECTIONS' && styles.tabPillGreen]}
          onPress={() => setActiveTab('CONNECTIONS')}
          activeOpacity={0.8}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === 'CONNECTIONS' && styles.tabTextGreen,
            ]}
          >
            CONNECTIONS ({rooms.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabPill, activeTab === 'JOIN' && styles.tabPillBlue]}
          onPress={() => setActiveTab('JOIN')}
          activeOpacity={0.8}
        >
          <Text style={[styles.tabText, activeTab === 'JOIN' && styles.tabTextBlue]}>
            JOIN
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabPill, activeTab === 'CREATE' && styles.tabPillPurple]}
          onPress={() => setActiveTab('CREATE')}
          activeOpacity={0.8}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === 'CREATE' && styles.tabTextPurple,
            ]}
          >
            CREATE
          </Text>
        </TouchableOpacity>
      </View>

      {/* TAB: CONNECTIONS (Matching web Left Col: Your Connections) */}
      {activeTab === 'CONNECTIONS' && (
        <View style={styles.panelContainer}>
          <View style={styles.panelHeader}>
            <Text style={styles.connectionsTitle}>YOUR CONNECTIONS ({rooms.length})</Text>
            <TouchableOpacity onPress={fetchRooms} style={styles.refreshBtn}>
              <Feather name="refresh-cw" size={13} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>

          <FlatList
            data={rooms}
            keyExtractor={(item, index) => item.code || String(index)}
            refreshControl={
              <RefreshControl
                refreshing={loading}
                onRefresh={fetchRooms}
                tintColor={COLORS.green}
              />
            }
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.roomItem}
                onPress={() => handleSelectRoom(item.code)}
                activeOpacity={0.8}
              >
                <View style={styles.roomItemLeft}>
                  <Text style={styles.roomItemName} numberOfLines={1}>
                    {item.name || `ROOM ${item.code}`}
                  </Text>
                  <View style={styles.roomCodeRow}>
                    <Feather name="users" size={11} color={COLORS.textMuted} />
                    <Text style={styles.roomCodeText}>CODE: {item.code}</Text>
                  </View>
                </View>
                <Feather name="log-in" size={18} color={COLORS.green} />
              </TouchableOpacity>
            )}
            ListEmptyComponent={
              !loading && (
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyText}>
                    No active connections found. Create or join a room above.
                  </Text>
                </View>
              )
            }
            contentContainerStyle={styles.listContent}
          />
        </View>
      )}

      {/* TAB: JOIN NETWORK (Matching web Join Form) */}
      {activeTab === 'JOIN' && (
        <ScrollView
          contentContainerStyle={styles.formScrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.joinCard}>
            <View style={styles.cardHeader}>
              <View style={[styles.pulseDot, { backgroundColor: COLORS.blue }]} />
              <Text style={styles.joinTitle}>JOIN NETWORK</Text>
            </View>

            <Text style={styles.inputLabel}>ENTER ROOM CODE</Text>
            <TextInput
              style={styles.cyberInput}
              value={joinCode}
              onChangeText={setJoinCode}
              placeholder="XXXXXX"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={10}
            />

            <CyberButton
              title="ESTABLISH LINK"
              onPress={handleJoin}
              variant="blue"
              disabled={!joinCode.trim()}
              style={{ marginTop: 12 }}
            />
          </View>
        </ScrollView>
      )}

      {/* TAB: CREATE NETWORK (Matching web Create Form) */}
      {activeTab === 'CREATE' && (
        <ScrollView
          contentContainerStyle={styles.formScrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.createCard}>
            <View style={styles.cardHeader}>
              <View style={[styles.pulseDot, { backgroundColor: COLORS.purple }]} />
              <Text style={styles.createTitle}>CREATE NETWORK</Text>
            </View>

            <Text style={styles.inputLabel}>NETWORK ALIAS</Text>
            <TextInput
              style={styles.cyberInput}
              value={createName}
              onChangeText={setCreateName}
              placeholder="MY SQUAD"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="characters"
              autoCorrect={false}
            />

            <CyberButton
              title="GENERATE & ENTER"
              onPress={handleCreate}
              variant="purple"
              disabled={!createName.trim()}
              style={{ marginTop: 12 }}
            />
          </View>
        </ScrollView>
      )}

      {/* Bottom Host IP Pill */}
      <TouchableOpacity
        style={[styles.serverPill, { marginBottom: Math.max(insets.bottom, 12) + 6 }]}
        onPress={() => setShowServerModal(true)}
        activeOpacity={0.8}
      >
        <Feather name="server" size={11} color={COLORS.blueLight} />
        <Text style={styles.serverPillText} numberOfLines={1}>
          BACKEND: {serverUrl}
        </Text>
      </TouchableOpacity>

      <ServerConfigModal
        visible={showServerModal}
        onClose={() => setShowServerModal(false)}
      />

      {/* Cyber Logout Modal */}
      <ConfirmModal
        visible={showLogoutModal}
        title="SYSTEM LOGOUT"
        message="Are you sure you want to log out completely from Bro OS?"
        confirmText="LOGOUT"
        cancelText="CANCEL"
        confirmVariant="red"
        icon="log-out"
        onConfirm={logout}
        onClose={() => setShowLogoutModal(false)}
      />
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#050508',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderColor: '#1f2937',
  },
  userInfo: {
    flexDirection: 'column',
  },
  userLabel: {
    fontSize: 10,
    fontFamily: 'monospace',
    color: COLORS.textMuted,
    letterSpacing: 1.5,
  },
  userName: {
    fontSize: 18,
    fontWeight: '800',
    fontFamily: 'monospace',
    color: '#ffffff',
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#374151',
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 6,
  },
  logoutText: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'monospace',
    color: COLORS.redLight,
    letterSpacing: 1,
  },
  tabsRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    minHeight: 42,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#1f2937',
    backgroundColor: 'rgba(20, 20, 25, 0.60)',
  },
  tabPillGreen: {
    borderColor: COLORS.green,
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
  },
  tabPillBlue: {
    borderColor: COLORS.blue,
    backgroundColor: 'rgba(59, 130, 246, 0.15)',
  },
  tabPillPurple: {
    borderColor: COLORS.purple,
    backgroundColor: 'rgba(168, 85, 247, 0.15)',
  },
  tabText: {
    fontSize: 10.5,
    fontWeight: '700',
    fontFamily: 'monospace',
    letterSpacing: 0.5,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  tabTextGreen: {
    color: COLORS.greenLight,
  },
  tabTextBlue: {
    color: COLORS.blueLight,
  },
  tabTextPurple: {
    color: COLORS.purpleLight,
  },
  panelContainer: {
    flex: 1,
    marginHorizontal: 16,
    marginBottom: 8,
    backgroundColor: 'rgba(20, 20, 25, 0.65)',
    borderWidth: 1,
    borderColor: '#1f2937',
    borderRadius: 12,
    padding: 16,
  },
  panelHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderColor: '#1f2937',
    paddingBottom: 10,
    marginBottom: 12,
  },
  connectionsTitle: {
    fontSize: 14,
    fontWeight: '800',
    fontFamily: 'monospace',
    color: COLORS.green,
    letterSpacing: 2,
  },
  refreshBtn: {
    padding: 4,
  },
  listContent: {
    paddingBottom: 16,
    gap: 10,
  },
  roomItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#374151',
    borderRadius: 8,
    padding: 14,
  },
  roomItemLeft: {
    flex: 1,
    marginRight: 10,
  },
  roomItemName: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'monospace',
    color: '#ffffff',
    letterSpacing: 1,
    marginBottom: 4,
  },
  roomCodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  roomCodeText: {
    fontSize: 11,
    fontFamily: 'monospace',
    color: COLORS.textMuted,
    letterSpacing: 1,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 36,
  },
  emptyText: {
    fontSize: 12,
    fontFamily: 'monospace',
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 20,
  },
  formScrollContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  joinCard: {
    backgroundColor: 'rgba(20, 20, 25, 0.65)',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.30)',
    borderRadius: 14,
    padding: 20,
    marginBottom: 16,
  },
  createCard: {
    backgroundColor: 'rgba(20, 20, 25, 0.65)',
    borderWidth: 1,
    borderColor: 'rgba(168, 85, 247, 0.30)',
    borderRadius: 14,
    padding: 20,
    marginBottom: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  pulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  joinTitle: {
    fontSize: 14,
    fontWeight: '800',
    fontFamily: 'monospace',
    color: COLORS.blue,
    letterSpacing: 2,
  },
  createTitle: {
    fontSize: 14,
    fontWeight: '800',
    fontFamily: 'monospace',
    color: COLORS.purple,
    letterSpacing: 2,
  },
  inputLabel: {
    fontSize: 10,
    fontWeight: '700',
    fontFamily: 'monospace',
    color: COLORS.textMuted,
    letterSpacing: 1.5,
    marginBottom: 8,
  },
  cyberInput: {
    backgroundColor: '#000000',
    borderWidth: 1,
    borderColor: '#1f2937',
    borderRadius: 8,
    padding: 14,
    fontSize: 15,
    fontWeight: '700',
    fontFamily: 'monospace',
    color: '#ffffff',
    textAlign: 'center',
    letterSpacing: 3,
    marginBottom: 8,
  },
  serverPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: 'rgba(20, 20, 25, 0.50)',
    borderWidth: 1,
    borderColor: '#1f2937',
  },
  serverPillText: {
    fontSize: 10,
    fontFamily: 'monospace',
    color: COLORS.textMuted,
    letterSpacing: 0.5,
  },
});
