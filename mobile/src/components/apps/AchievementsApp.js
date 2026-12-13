import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  TextInput,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { Ionicons, Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { COLORS, SHADOWS } from '../../theme/colors';
import { CyberButton } from '../common/CyberButton';
import { ConfirmModal } from '../common/ConfirmModal';
import { useSocket } from '../../context/SocketContext';
import { useAuth } from '../../context/AuthContext';

export const AchievementsApp = ({ visible, onClose }) => {
  const insets = useSafeAreaInsets();
  const { socket } = useSocket();
  const { user, activeRoomCode } = useAuth();

  const topInset = Platform.OS === 'android'
    ? Math.max(insets.top, RNStatusBar.currentHeight || 0) + 10
    : Math.max(insets.top, 20) + 6;

  const [achievements, setAchievements] = useState([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');

  // Edit State
  const [showEditModal, setShowEditModal] = useState(false);
  const [editId, setEditId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');

  // Delete State
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);

  useEffect(() => {
    if (!socket || !visible) return;

    const handleAchievementsList = (list) => {
      setAchievements(Array.isArray(list) ? list : []);
    };

    const handleNewAchievement = (ach) => {
      setAchievements((prev) =>
        prev.map((item) => (item.id === ach.id ? { ...item, ...ach } : item))
      );
    };

    const handleNewCreated = (ach) => {
      setAchievements((prev) => {
        if (prev.find((a) => a.id === ach.id)) return prev;
        return [...prev, ach];
      });
    };

    const handleAchievementUpdated = (updated) => {
      setAchievements((prev) =>
        prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
      );
    };

    const handleAchievementDeleted = (id) => {
      setAchievements((prev) => prev.filter((item) => item.id !== id));
    };

    socket.on('achievementsList', handleAchievementsList);
    socket.on('newAchievement', handleNewAchievement);
    socket.on('newAchievementCreated', handleNewCreated);
    socket.on('achievementUpdated', handleAchievementUpdated);
    socket.on('achievementDeleted', handleAchievementDeleted);

    socket.emit('getAchievements', activeRoomCode);

    return () => {
      socket.off('achievementsList', handleAchievementsList);
      socket.off('newAchievement', handleNewAchievement);
      socket.off('newAchievementCreated', handleNewCreated);
      socket.off('achievementUpdated', handleAchievementUpdated);
      socket.off('achievementDeleted', handleAchievementDeleted);
    };
  }, [socket, visible, activeRoomCode]);

  const handleToggleUnlock = (ach) => {
    const nextState = !ach.unlocked;
    try {
      if (nextState) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (e) {}

    const payload = {
      id: ach.id,
      unlocked: nextState,
      unlockedBy: nextState ? user.username : null,
      roomCode: activeRoomCode,
    };

    socket?.emit('unlockAchievement', payload);
  };

  const handleCreateCustom = () => {
    if (!newTitle.trim()) return;

    const payload = {
      id: `custom_${Date.now()}`,
      title: newTitle.trim().toUpperCase(),
      description: newDesc.trim() || 'Custom room achievement',
      desc: newDesc.trim() || 'Custom room achievement',
      icon: 'award',
      unlocked: false,
      roomCode: activeRoomCode,
    };

    socket?.emit('createAchievement', payload);
    setNewTitle('');
    setNewDesc('');
    setShowCreateModal(false);
  };

  const handleStartEdit = (item) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    setEditId(item.id);
    setEditTitle(item.title || '');
    setEditDesc(item.description || item.desc || '');
    setShowEditModal(true);
  };

  const handleSaveEdit = () => {
    if (!editId || !editTitle.trim()) return;

    const updated = {
      id: editId,
      title: editTitle.trim().toUpperCase(),
      description: editDesc.trim(),
      desc: editDesc.trim(),
      roomCode: activeRoomCode,
    };

    socket?.emit('updateAchievement', updated);
    setAchievements((prev) =>
      prev.map((item) => (item.id === editId ? { ...item, ...updated } : item))
    );

    setShowEditModal(false);
    setEditId(null);
  };

  const handleConfirmDelete = () => {
    if (!deleteConfirmId) return;

    socket?.emit('deleteAchievement', { id: deleteConfirmId, roomCode: activeRoomCode });
    setAchievements((prev) => prev.filter((item) => item.id !== deleteConfirmId));
    setDeleteConfirmId(null);
  };

  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        {/* Modern Cyber Header */}
        <View style={[styles.appBar, { paddingTop: topInset }]}>
          <View style={styles.appBarLeft}>
            <View style={[styles.iconBox, { borderColor: 'rgba(234, 179, 8, 0.40)', backgroundColor: 'rgba(234, 179, 8, 0.15)' }]}>
              <Feather name="award" size={17} color="#eab308" />
            </View>
            <View>
              <Text style={styles.appBarTitle}>ACHIEVEMENTS</Text>
              <Text style={styles.appBarBadge}>UNLOCKED: {unlockedCount}/{achievements.length}</Text>
            </View>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={20} color={COLORS.cream} />
          </TouchableOpacity>
        </View>

        <FlatList
          data={achievements}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom, 24) + 16 },
          ]}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconBox}>
                <Feather name="award" size={32} color="rgba(234, 179, 8, 0.4)" />
              </View>
              <Text style={styles.emptyTitle}>NO TROPHIES REGISTERED</Text>
              <Text style={styles.emptySubtitle}>Tap "+ CREATE MILESTONE" below to add achievements for your room.</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={[styles.achCard, item.unlocked && styles.achCardUnlocked]}>
              <TouchableOpacity
                style={styles.achCardClickable}
                onPress={() => handleToggleUnlock(item)}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.iconContainer,
                    item.unlocked ? styles.iconContainerUnlocked : styles.iconContainerLocked,
                  ]}
                >
                  <Feather
                    name={item.icon || 'award'}
                    size={20}
                    color={item.unlocked ? COLORS.yellow : COLORS.textMuted}
                  />
                </View>

                <View style={styles.achInfo}>
                  <Text style={[styles.achTitle, item.unlocked && styles.achTitleUnlocked]}>
                    {item.title}
                  </Text>
                  <Text style={styles.achDesc}>{item.description || item.desc}</Text>
                  {item.unlocked && (
                    <Text style={styles.unlockedBy}>Unlocked by {item.unlockedBy || 'team'}</Text>
                  )}
                </View>
              </TouchableOpacity>

              {/* Action Buttons: Check, Edit, Delete */}
              <View style={styles.cardActionsRow}>
                <TouchableOpacity
                  onPress={() => handleToggleUnlock(item)}
                  style={styles.actionBtn}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                >
                  <Ionicons
                    name={item.unlocked ? 'checkmark-circle' : 'ellipse-outline'}
                    size={20}
                    color={item.unlocked ? COLORS.yellow : COLORS.textMuted}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => handleStartEdit(item)}
                  style={styles.actionBtn}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                >
                  <Feather name="edit-2" size={15} color="#facc15" />
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setDeleteConfirmId(item.id)}
                  style={styles.actionBtn}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                >
                  <Feather name="trash-2" size={15} color="#ef4444" />
                </TouchableOpacity>
              </View>
            </View>
          )}
        />

        {/* Footer Add */}
        <View style={styles.bottomBar}>
          <CyberButton
            title="+ CREATE MILESTONE"
            onPress={() => setShowCreateModal(true)}
            variant="yellow"
          />
        </View>

        {/* Create Milestone Modal */}
        <Modal visible={showCreateModal} transparent animationType="slide" onRequestClose={() => setShowCreateModal(false)}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>CREATE MILESTONE</Text>
                <TouchableOpacity onPress={() => setShowCreateModal(false)} style={styles.modalCloseBtn}>
                  <Ionicons name="close" size={20} color={COLORS.cream} />
                </TouchableOpacity>
              </View>

              <View style={styles.inputWrapper}>
                <Feather name="award" size={16} color={COLORS.yellow} style={{ marginRight: 10 }} />
                <TextInput
                  style={styles.input}
                  value={newTitle}
                  onChangeText={setNewTitle}
                  placeholder="Achievement title..."
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>

              <View style={styles.inputWrapper}>
                <Feather name="align-left" size={16} color={COLORS.yellow} style={{ marginRight: 10 }} />
                <TextInput
                  style={styles.input}
                  value={newDesc}
                  onChangeText={setNewDesc}
                  placeholder="Criteria / description..."
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>

              <CyberButton
                title="SAVE MILESTONE"
                onPress={handleCreateCustom}
                variant="yellow"
                style={{ marginTop: 14 }}
              />
            </View>
          </View>
        </Modal>

        {/* Edit Milestone Modal */}
        <Modal visible={showEditModal} transparent animationType="slide" onRequestClose={() => setShowEditModal(false)}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>EDIT MILESTONE</Text>
                <TouchableOpacity onPress={() => setShowEditModal(false)} style={styles.modalCloseBtn}>
                  <Ionicons name="close" size={20} color={COLORS.cream} />
                </TouchableOpacity>
              </View>

              <View style={styles.inputWrapper}>
                <Feather name="award" size={16} color={COLORS.yellow} style={{ marginRight: 10 }} />
                <TextInput
                  style={styles.input}
                  value={editTitle}
                  onChangeText={setEditTitle}
                  placeholder="Achievement title..."
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>

              <View style={styles.inputWrapper}>
                <Feather name="align-left" size={16} color={COLORS.yellow} style={{ marginRight: 10 }} />
                <TextInput
                  style={styles.input}
                  value={editDesc}
                  onChangeText={setEditDesc}
                  placeholder="Criteria / description..."
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>

              <CyberButton
                title="UPDATE MILESTONE"
                onPress={handleSaveEdit}
                variant="yellow"
                style={{ marginTop: 14 }}
              />
            </View>
          </View>
        </Modal>

        {/* In-App Delete Confirm Modal */}
        <ConfirmModal
          visible={!!deleteConfirmId}
          title="DELETE MILESTONE"
          message="Are you sure you want to delete this milestone? It will be removed for everyone in the room."
          confirmText="DELETE"
          cancelText="CANCEL"
          confirmVariant="red"
          icon="trash-2"
          onConfirm={handleConfirmDelete}
          onClose={() => setDeleteConfirmId(null)}
        />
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
    backgroundColor: 'rgba(234, 179, 8, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(234, 179, 8, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  appBarTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.cream,
    letterSpacing: 0.8,
  },
  appBarBadge: {
    fontSize: 10,
    fontFamily: 'monospace',
    color: '#eab308',
    letterSpacing: 1,
    marginTop: 1,
    fontWeight: '700',
  },
  appBarSubtitle: {
    fontSize: 10,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.glassBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    padding: 18,
    paddingBottom: 100,
  },
  achCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(18, 22, 31, 0.78)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    padding: 14,
    marginBottom: 12,
    position: 'relative',
    overflow: 'hidden',
    ...SHADOWS.glass,
  },
  achCardClickable: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: 8,
  },
  actionBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  cardTopShimmer: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  achCardUnlocked: {
    borderColor: 'rgba(234, 179, 8, 0.45)',
    backgroundColor: 'rgba(234, 179, 8, 0.08)',
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconContainerLocked: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
  },
  iconContainerUnlocked: {
    backgroundColor: 'rgba(234, 179, 8, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(234, 179, 8, 0.40)',
  },
  achInfo: {
    flex: 1,
  },
  achTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginBottom: 2,
  },
  achTitleUnlocked: {
    color: COLORS.cream,
  },
  achDesc: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  unlockedBy: {
    fontSize: 10,
    color: COLORS.yellow,
    marginTop: 4,
    fontWeight: '700',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 50,
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: '#1f2937',
    borderStyle: 'dashed',
    borderRadius: 16,
    marginVertical: 20,
  },
  emptyIconBox: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(234, 179, 8, 0.10)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 13,
    fontFamily: 'monospace',
    fontWeight: '800',
    color: '#eab308',
    letterSpacing: 1.5,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 11,
    fontFamily: 'monospace',
    color: '#9ca3af',
    textAlign: 'center',
    lineHeight: 16,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 24,
    left: 20,
    right: 20,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: COLORS.bgOverlay,
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: 'rgba(18, 22, 31, 0.96)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    padding: 24,
    position: 'relative',
    overflow: 'hidden',
    ...SHADOWS.glass,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.cream,
    letterSpacing: 1,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.glassBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  input: {
    flex: 1,
    color: COLORS.cream,
    fontSize: 14,
    paddingVertical: 12,
    fontWeight: '500',
  },
});
