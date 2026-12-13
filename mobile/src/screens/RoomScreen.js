import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  Image,
  StyleSheet,
  Alert,
  RefreshControl,
  Modal,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { COLORS } from '../theme/colors';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { DropModal } from '../components/modals/DropModal';
import { PingModal } from '../components/modals/PingModal';
import { ConnectionsModal } from '../components/modals/ConnectionsModal';
import { ConfirmModal } from '../components/common/ConfirmModal';
import { ServerConfigModal } from '../components/common/ServerConfigModal';
import { ImageViewerModal } from '../components/common/ImageViewerModal';
import { AudioPlayer } from '../components/common/AudioPlayer';

// Subsystem App Modals
import { ChatApp } from '../components/apps/ChatApp';
import { DrawApp } from '../components/apps/DrawApp';
import { LedgerApp } from '../components/apps/LedgerApp';
import { SecretApp } from '../components/apps/SecretApp';
import { MemoriesApp } from '../components/apps/MemoriesApp';
import { AchievementsApp } from '../components/apps/AchievementsApp';
import { SyncApp } from '../components/apps/SyncApp';

export function getRelativeTime(dateInput) {
  if (!dateInput) return '';
  const date = new Date(dateInput);
  const now = new Date();
  const seconds = Math.floor((now - date) / 1000);

  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

const ALL_APPLICATIONS = [
  { id: 'DROP', name: 'DROP', icon: 'package', color: '#60a5fa' },
  { id: 'LEDGER', name: 'LEDGER', icon: 'credit-card', color: '#22c55e' },
  { id: 'MEMORIES', name: 'MEMORIES', icon: 'camera', color: '#facc15' },
  { id: 'SYNC', name: 'SYNC', icon: 'play-circle', color: '#38bdf8' },
  { id: 'DRAW', name: 'DRAW', icon: 'edit-3', color: '#c084fc' },
  { id: 'ACHIEVEMENTS', name: 'ACHIEVEMENTS', icon: 'award', color: '#eab308' },
  { id: 'SECRET', name: 'SECRET', icon: 'lock', color: '#94a3b8' },
  { id: 'CHAT', name: 'CHAT', icon: 'message-square', color: '#34d399' },
  { id: 'SERVER', name: 'HOST IP', icon: 'server', color: '#06b6d4' },
];

export const RoomScreen = () => {
  const insets = useSafeAreaInsets();
  const { user, activeRoomCode, exitRoom } = useAuth();
  const { socket, roomUsers, roomMembers, isConnected } = useSocket();

  const [activities, setActivities] = useState([]);
  const [loadingActivities, setLoadingActivities] = useState(false);
  const [activeFilter, setActiveFilter] = useState('ALL'); // 'ALL' | 'DROPS' | 'PINGS'

  // Modals
  const [showDropModal, setShowDropModal] = useState(false);
  const [showPingModal, setShowPingModal] = useState(false);
  const [showAppDrawer, setShowAppDrawer] = useState(false);
  const [showConnectionsModal, setShowConnectionsModal] = useState(false);
  const [showServerModal, setShowServerModal] = useState(false);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [deleteDropId, setDeleteDropId] = useState(null);
  const [copyNoticeVisible, setCopyNoticeVisible] = useState(false);
  const [previewImage, setPreviewImage] = useState(null);
  const [activeApp, setActiveApp] = useState(null);

  const topPadding = Platform.OS === 'android'
    ? Math.max(insets.top, RNStatusBar.currentHeight || 0) + 8
    : Math.max(insets.top, 20) + 6;

  const bottomDockOffset = Math.max(insets.bottom, 12);

  useEffect(() => {
    if (!socket || !activeRoomCode) return;

    const handleActivityHistory = (history) => {
      setActivities(Array.isArray(history) ? history : []);
      setLoadingActivities(false);
    };

    const handleNewDrop = (drop) => {
      setActivities((prev) => [
        {
          ...drop,
          type: 'drop',
          text: `Dropped a ${drop.type ? drop.type.toLowerCase() : 'item'}${drop.content ? `: "${drop.content}"` : ''}`,
        },
        ...prev,
      ]);
    };

    const handleNewPing = (ping) => {
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      } catch (e) {}

      setActivities((prev) => [
        {
          _id: `ping_${Date.now()}`,
          sender: ping.identity,
          type: 'ping',
          text: `Pinged: "${ping.reason}"`,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
        ...prev,
      ]);
    };

    const handleHereUpdate = (data) => {
      setActivities((prev) => [
        {
          _id: `here_${Date.now()}`,
          sender: data.identity,
          type: 'here',
          text: "I'm Here ❤️",
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
        ...prev,
      ]);
    };

    const handleStatusUpdate = (data) => {
      setActivities((prev) => [
        {
          _id: `status_${Date.now()}`,
          sender: data.identity,
          type: 'status',
          text: `Status changed: "${data.status}"`,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
        ...prev,
      ]);
    };

    const handleDropDeleted = (data) => {
      const id = typeof data === 'object' ? data.id : data;
      setActivities((prev) => prev.filter((a) => (a._id || a.id) !== id));
    };

    setLoadingActivities(true);
    socket.emit('getActivityHistory', activeRoomCode);

    socket.on('activityHistory', handleActivityHistory);
    socket.on('newDrop', handleNewDrop);
    socket.on('newPing', handleNewPing);
    socket.on('hereUpdate', handleHereUpdate);
    socket.on('statusUpdate', handleStatusUpdate);
    socket.on('dropDeleted', handleDropDeleted);

    return () => {
      socket.off('activityHistory', handleActivityHistory);
      socket.off('newDrop', handleNewDrop);
      socket.off('newPing', handleNewPing);
      socket.off('hereUpdate', handleHereUpdate);
      socket.off('statusUpdate', handleStatusUpdate);
      socket.off('dropDeleted', handleDropDeleted);
    };
  }, [socket, activeRoomCode]);

  const handleCopyCode = async () => {
    await Clipboard.setStringAsync(activeRoomCode);
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {}
    setCopyNoticeVisible(true);
  };

  const handleDeleteActivity = (id) => {
    setDeleteDropId(id);
  };

  const handleConfirmDeleteDrop = () => {
    if (deleteDropId) {
      socket?.emit('deleteDrop', { id: deleteDropId, roomCode: activeRoomCode });
      setDeleteDropId(null);
    }
  };

  const handleConfirmExit = () => {
    setShowLeaveModal(false);
    socket?.emit('leaveRoom', { roomCode: activeRoomCode, username: user?.username });
    exitRoom();
  };

  const handleOpenApp = (id) => {
    setShowAppDrawer(false);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}

    if (id === 'DROP') {
      setShowDropModal(true);
    } else if (id === 'SERVER') {
      setShowServerModal(true);
    } else {
      setActiveApp(id);
    }
  };

  const filteredActivities = activities.filter((item) => {
    if (activeFilter === 'DROPS') return item.type === 'drop';
    if (activeFilter === 'PINGS') return item.type === 'ping';
    return true;
  });

  const normalizedIdentity = (user?.username || '').trim().toLowerCase();
  const onlinePartners = (roomUsers || []).filter(
    (u) => u && u.trim().toLowerCase() !== normalizedIdentity
  );
  const onlinePartnersCount = Math.max(roomUsers.length, 1);

  return (
    <View style={styles.container}>
      {/* Top Navbar matching web BroNet.js Mobile Navbar */}
      <View style={[styles.navbarContainer, { paddingTop: topPadding }]}>
        <View style={styles.navbarCard}>
          {/* Top Row: Logo & Room Pill & Exit */}
          <View style={styles.navTopRow}>
            <View style={styles.navBrandGroup}>
              <Text style={styles.navLogoText}>BRO_OS</Text>
              <TouchableOpacity
                onPress={handleCopyCode}
                style={styles.roomCodePill}
                activeOpacity={0.8}
              >
                <Text style={styles.roomCodePrefix}>RM:</Text>
                <Text style={styles.roomCodeValue}>{activeRoomCode}</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity onPress={() => setShowLeaveModal(true)} style={styles.exitBtn} activeOpacity={0.8}>
              <Feather name="log-out" size={14} color="#ef4444" />
            </TouchableOpacity>
          </View>

          {/* Bottom Row: Connection Status Pill (Tapping opens ROOM CONNECTIONS modal) */}
          <TouchableOpacity
            style={styles.connectionStatusPill}
            onPress={() => setShowConnectionsModal(true)}
            activeOpacity={0.8}
          >
            <View style={styles.connectionLeftGroup}>
              <View style={styles.dotGreen} />
              <View style={styles.signalTrack}>
                <View style={styles.signalMovingBar} />
              </View>
              <View style={styles.dotBlue} />
            </View>

            <View style={styles.connectionRightText}>
              <Text style={styles.linkActiveText}>
                {isConnected ? 'LINK ACTIVE' : 'CONNECTING...'}
              </Text>
              <Text style={styles.nodesCountText}>
                {onlinePartnersCount} {onlinePartnersCount === 1 ? 'NODE' : 'NODES'}
              </Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>

      {/* Main Feed Content */}
      <FlatList
        data={filteredActivities}
        keyExtractor={(item, index) => item._id || item.id || String(index)}
        refreshControl={
          <RefreshControl
            refreshing={loadingActivities}
            onRefresh={() => socket?.emit('getActivityHistory', activeRoomCode)}
            tintColor={COLORS.blue}
          />
        }
        contentContainerStyle={[
          styles.feedContent,
          { paddingBottom: bottomDockOffset + 75 },
        ]}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.feedHeaderArea}>
            {/* The Huge DROP Button (matching Desktop.js:90-99) */}
            <TouchableOpacity
              style={styles.dropHeroCard}
              onPress={() => setShowDropModal(true)}
              activeOpacity={0.85}
            >
              <Feather name="package" size={38} color="#60a5fa" />
              <Text style={styles.dropHeroText}>DROP SOMETHING</Text>
            </TouchableOpacity>

            {/* Quick Actions Row: PING (matching Desktop.js:103-114) */}
            <TouchableOpacity
              style={styles.pingQuickCard}
              onPress={() => setShowPingModal(true)}
              activeOpacity={0.85}
            >
              <Feather name="alert-triangle" size={18} color="#00f0ff" />
              <Text style={styles.pingQuickText}>PING</Text>
            </TouchableOpacity>

            {/* BRO WALL Header & Filter Pills */}
            <View style={styles.wallHeader}>
              <Text style={styles.wallTitle}>BRO WALL_ACTIVITY</Text>
              <View style={styles.filterRow}>
                {['ALL', 'DROPS', 'PINGS'].map((f) => (
                  <TouchableOpacity
                    key={f}
                    onPress={() => setActiveFilter(f)}
                    style={[
                      styles.filterPill,
                      activeFilter === f && styles.filterPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterText,
                        activeFilter === f && styles.filterTextActive,
                      ]}
                    >
                      {f}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </View>
        }
        renderItem={({ item }) => {
          const isMe = item.sender?.trim().toLowerCase() === user?.username?.trim().toLowerCase();
          const isDrop = item.type === 'drop';
          const isPing = item.type === 'ping';
          const isSystem = item.type === 'system';
          const isAudio =
            item.type === 'VOICE' ||
            item.mediaType === 'audio' ||
            item.mediaType === 'video' ||
            (item.duration && Number(item.duration) > 0) ||
            (item.text && item.text.toLowerCase().includes('voice')) ||
            (item.mediaUrl && (
              item.mediaUrl.includes('/video/upload/') ||
              item.mediaUrl.endsWith('.mp3') ||
              item.mediaUrl.endsWith('.m4a') ||
              item.mediaUrl.endsWith('.wav') ||
              item.mediaUrl.endsWith('.webm') ||
              item.mediaUrl.endsWith('.aac') ||
              item.mediaUrl.startsWith('data:audio')
            ));

          return (
            <View style={styles.activityItem}>
              {/* Avatar Icon */}
              <Text style={styles.avatarEmoji}>
                {item.sender === 'RAJAT' ? '👑' : item.sender === 'BRO' ? '🇯🇵' : '⚙️'}
              </Text>

              {/* Activity Info */}
              <View style={styles.activityBody}>
                <View style={styles.activityTopLine}>
                  <Text style={styles.activitySender}>
                    {item.sender}{' '}
                    <Text style={styles.activityTime}>
                      {item.createdAt ? getRelativeTime(item.createdAt) : item.time || ''}
                    </Text>
                  </Text>

                  {isMe && isDrop && (
                    <TouchableOpacity
                      onPress={() => handleDeleteActivity(item._id || item.id)}
                      style={styles.trashBtn}
                    >
                      <Feather name="trash-2" size={13} color="#ef4444" />
                    </TouchableOpacity>
                  )}
                </View>

                {/* Text Colored by Activity Type */}
                <Text
                  style={[
                    styles.activityText,
                    isDrop && styles.textDrop,
                    isPing && styles.textPing,
                    isSystem && styles.textSystem,
                  ]}
                >
                  {item.text}
                </Text>

                {/* Media Render */}
                {isAudio && <AudioPlayer src={item.mediaUrl} duration={item.duration || 0} />}

                {item.mediaUrl && !isAudio && (
                  <TouchableOpacity
                    onPress={() => setPreviewImage(item.mediaUrl)}
                    style={styles.imageThumbContainer}
                    activeOpacity={0.9}
                  >
                    <Image source={{ uri: item.mediaUrl }} style={styles.imageThumb} />
                  </TouchableOpacity>
                )}
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          !loadingActivities && (
            <View style={styles.emptyFeed}>
              <Text style={styles.emptyFeedText}>No wall activities yet.</Text>
            </View>
          )
        }
      />

      {/* Mobile Bottom Dock (matching Desktop.js:123-143) */}
      <View style={[styles.bottomDock, { paddingBottom: bottomDockOffset }]}>
        <TouchableOpacity
          style={styles.dockItem}
          onPress={() => setShowDropModal(true)}
          activeOpacity={0.75}
        >
          <Feather name="package" size={22} color="#60a5fa" />
          <Text style={styles.dockLabel}>DROP</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.dockItem}
          onPress={() => setActiveApp('CHAT')}
          activeOpacity={0.75}
        >
          <Feather name="message-square" size={22} color="#4ade80" />
          <Text style={styles.dockLabel}>CHAT</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.dockItem}
          onPress={() => setActiveApp('DRAW')}
          activeOpacity={0.75}
        >
          <Feather name="edit-3" size={22} color="#c084fc" />
          <Text style={styles.dockLabel}>DRAW</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.dockItem}
          onPress={() => setShowAppDrawer(true)}
          activeOpacity={0.75}
        >
          <Feather name="grid" size={22} color="#d1d5db" />
          <Text style={styles.dockLabel}>APPS</Text>
        </TouchableOpacity>
      </View>

      {/* Mobile App Drawer Overlay (matching Desktop.js:146-178) */}
      <Modal
        visible={showAppDrawer}
        transparent
        animationType="slide"
        onRequestClose={() => setShowAppDrawer(false)}
      >
        <View style={styles.drawerOverlay}>
          <View
            style={[
              styles.drawerContent,
              { paddingBottom: Math.max(insets.bottom, 20) + 12 },
            ]}
          >
            <View style={styles.drawerHeader}>
              <Text style={styles.drawerTitle}>ALL APPLICATIONS</Text>
              <TouchableOpacity
                onPress={() => setShowAppDrawer(false)}
                style={styles.drawerCloseBtn}
              >
                <Feather name="x" size={20} color="#9ca3af" />
              </TouchableOpacity>
            </View>

            <View style={styles.appsGrid}>
              {ALL_APPLICATIONS.map((app) => (
                <TouchableOpacity
                  key={app.id}
                  style={styles.appCard}
                  onPress={() => handleOpenApp(app.id)}
                  activeOpacity={0.8}
                >
                  <View
                    style={[
                      styles.appIconCircle,
                      {
                        backgroundColor: `${app.color}15`,
                        borderColor: `${app.color}40`,
                      },
                    ]}
                  >
                    <Feather name={app.icon} size={24} color={app.color} />
                  </View>
                  <Text style={styles.appGridName} numberOfLines={1}>
                    {app.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </Modal>

      {/* In-App Confirm Modals */}
      <ConfirmModal
        visible={!!deleteDropId}
        onClose={() => setDeleteDropId(null)}
        onConfirm={handleConfirmDeleteDrop}
        title="DELETE DROP"
        message="Are you sure you want to permanently delete this drop from the room feed?"
        confirmText="DELETE"
        cancelText="CANCEL"
        confirmVariant="red"
        icon="trash-2"
      />

      <ConfirmModal
        visible={showLeaveModal}
        onClose={() => setShowLeaveModal(false)}
        onConfirm={handleConfirmExit}
        title="LEAVE ROOM"
        message={`Disconnect from room ${activeRoomCode} and return to dashboard?`}
        confirmText="LEAVE"
        cancelText="CANCEL"
        confirmVariant="red"
        icon="log-out"
      />

      <ConfirmModal
        visible={copyNoticeVisible}
        onClose={() => setCopyNoticeVisible(false)}
        onConfirm={() => setCopyNoticeVisible(false)}
        title="ROOM CODE COPIED"
        message={`Room code "${activeRoomCode}" has been copied to your clipboard.`}
        confirmText="OK"
        cancelText=""
        confirmVariant="blue"
        icon="copy"
      />

      {/* Subsystem Modals */}
      <ConnectionsModal
        visible={showConnectionsModal}
        onClose={() => setShowConnectionsModal(false)}
        identity={user?.username}
        roomCode={activeRoomCode}
        partners={onlinePartners}
        allMembers={roomMembers}
      />
      <DropModal visible={showDropModal} onClose={() => setShowDropModal(false)} />
      <PingModal visible={showPingModal} onClose={() => setShowPingModal(false)} />
      <ServerConfigModal
        visible={showServerModal}
        onClose={() => setShowServerModal(false)}
      />
      <ImageViewerModal
        visible={!!previewImage}
        imageUrl={previewImage}
        onClose={() => setPreviewImage(null)}
      />

      {/* Web App Sub-Apps */}
      <ChatApp visible={activeApp === 'CHAT'} onClose={() => setActiveApp(null)} />
      <DrawApp visible={activeApp === 'DRAW'} onClose={() => setActiveApp(null)} />
      <LedgerApp visible={activeApp === 'LEDGER'} onClose={() => setActiveApp(null)} />
      <SecretApp visible={activeApp === 'SECRET'} onClose={() => setActiveApp(null)} />
      <MemoriesApp visible={activeApp === 'MEMORIES'} onClose={() => setActiveApp(null)} />
      <AchievementsApp visible={activeApp === 'ACHIEVEMENTS'} onClose={() => setActiveApp(null)} />
      <SyncApp visible={activeApp === 'SYNC'} onClose={() => setActiveApp(null)} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#050508',
  },
  navbarContainer: {
    paddingHorizontal: 12,
    paddingBottom: 6,
    zIndex: 50,
  },
  navbarCard: {
    backgroundColor: 'rgba(10, 10, 15, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 14,
    padding: 10,
    gap: 8,
  },
  navTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  navBrandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  navLogoText: {
    fontSize: 16,
    fontWeight: '900',
    fontFamily: 'monospace',
    color: '#ef4444',
    letterSpacing: 2,
  },
  roomCodePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(20, 20, 30, 0.90)',
    borderWidth: 1,
    borderColor: '#374151',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  roomCodePrefix: {
    fontSize: 9,
    fontFamily: 'monospace',
    color: '#9ca3af',
  },
  roomCodeValue: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'monospace',
    color: '#ffffff',
    letterSpacing: 1,
  },
  exitBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.30)',
  },
  connectionStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  connectionLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dotGreen: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#22c55e',
  },
  signalTrack: {
    width: 60,
    height: 3,
    backgroundColor: '#1f2937',
    borderRadius: 2,
    overflow: 'hidden',
  },
  signalMovingBar: {
    width: '60%',
    height: '100%',
    backgroundColor: '#3b82f6',
    borderRadius: 2,
  },
  dotBlue: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#3b82f6',
  },
  connectionRightText: {
    alignItems: 'flex-end',
  },
  linkActiveText: {
    fontSize: 9,
    fontWeight: '700',
    fontFamily: 'monospace',
    color: '#60a5fa',
    letterSpacing: 1,
  },
  nodesCountText: {
    fontSize: 8,
    fontFamily: 'monospace',
    color: '#9ca3af',
  },
  feedContent: {
    paddingHorizontal: 14,
    paddingTop: 4,
  },
  feedHeaderArea: {
    gap: 12,
    marginBottom: 14,
  },
  dropHeroCard: {
    backgroundColor: 'rgba(20, 20, 25, 0.65)',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.35)',
    borderRadius: 14,
    paddingVertical: 20,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  dropHeroText: {
    fontSize: 16,
    fontWeight: '800',
    fontFamily: 'monospace',
    color: '#dbeafe',
    letterSpacing: 2,
  },
  pingQuickCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(0, 240, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(0, 240, 255, 0.35)',
    borderRadius: 12,
    paddingVertical: 12,
  },
  pingQuickText: {
    fontSize: 15,
    fontWeight: '900',
    fontFamily: 'monospace',
    color: '#cffafe',
    letterSpacing: 3,
  },
  wallHeader: {
    borderBottomWidth: 1,
    borderColor: '#1f2937',
    paddingBottom: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  wallTitle: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'monospace',
    color: COLORS.textMuted,
    letterSpacing: 2,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 6,
  },
  filterPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  filterPillActive: {
    backgroundColor: 'rgba(59, 130, 246, 0.25)',
    borderWidth: 1,
    borderColor: '#3b82f6',
  },
  filterText: {
    fontSize: 9,
    fontFamily: 'monospace',
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  filterTextActive: {
    color: '#60a5fa',
  },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
  },
  avatarEmoji: {
    fontSize: 16,
    marginTop: 2,
  },
  activityBody: {
    flex: 1,
  },
  activityTopLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
  },
  activitySender: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: 'monospace',
    color: '#d1d5db',
  },
  activityTime: {
    fontWeight: '400',
    color: '#6b7280',
    fontSize: 10,
  },
  trashBtn: {
    padding: 2,
  },
  activityText: {
    fontSize: 13,
    fontFamily: 'monospace',
    lineHeight: 18,
    color: '#9ca3af',
  },
  textDrop: {
    color: '#60a5fa',
  },
  textPing: {
    color: '#f87171',
  },
  textSystem: {
    color: '#22c55e',
  },
  imageThumbContainer: {
    marginTop: 8,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#374151',
  },
  imageThumb: {
    width: '100%',
    height: 180,
  },
  emptyFeed: {
    alignItems: 'center',
    paddingVertical: 30,
  },
  emptyFeedText: {
    fontSize: 11,
    fontFamily: 'monospace',
    color: COLORS.textMuted,
  },
  bottomDock: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: 'rgba(5, 5, 8, 0.95)',
    borderTopWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    paddingTop: 8,
  },
  dockItem: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 4,
    paddingHorizontal: 12,
  },
  dockLabel: {
    fontSize: 9,
    fontWeight: '700',
    fontFamily: 'monospace',
    color: '#ffffff',
    letterSpacing: 1.5,
  },
  drawerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'flex-end',
  },
  drawerContent: {
    backgroundColor: '#0a0a0f',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    borderColor: '#1f2937',
    paddingHorizontal: 18,
    paddingTop: 16,
  },
  drawerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderColor: '#1f2937',
    paddingBottom: 12,
    marginBottom: 16,
  },
  drawerTitle: {
    fontSize: 13,
    fontWeight: '800',
    fontFamily: 'monospace',
    color: '#ffffff',
    letterSpacing: 2,
  },
  drawerCloseBtn: {
    padding: 4,
  },
  appsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  appCard: {
    width: '30.5%',
    backgroundColor: 'rgba(17, 24, 39, 0.40)',
    borderWidth: 1,
    borderColor: '#1f2937',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  appIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appGridName: {
    fontSize: 9,
    fontFamily: 'monospace',
    color: '#d1d5db',
    letterSpacing: 0.5,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
});
