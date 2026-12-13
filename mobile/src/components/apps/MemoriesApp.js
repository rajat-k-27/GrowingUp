import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  Image,
  StyleSheet,
  Alert,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { Ionicons, Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { COLORS, SHADOWS } from '../../theme/colors';
import { CyberButton } from '../common/CyberButton';
import { useSocket } from '../../context/SocketContext';
import { useAuth } from '../../context/AuthContext';
import { ImageViewerModal } from '../common/ImageViewerModal';
import { ConfirmModal } from '../common/ConfirmModal';

export const MemoriesApp = ({ visible, onClose }) => {
  const insets = useSafeAreaInsets();
  const { socket } = useSocket();
  const { user, activeRoomCode } = useAuth();

  const topInset = Platform.OS === 'android'
    ? Math.max(insets.top, RNStatusBar.currentHeight || 0) + 10
    : Math.max(insets.top, 20) + 6;

  const [memories, setMemories] = useState([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [imageUri, setImageUri] = useState(null);
  const [imageBase64, setImageBase64] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);
  const [deleteMemId, setDeleteMemId] = useState(null);
  const [memoryAlert, setMemoryAlert] = useState(null);

  // Edit State
  const [showEditModal, setShowEditModal] = useState(false);
  const [editMemId, setEditMemId] = useState(null);
  const [editMemTitle, setEditMemTitle] = useState('');
  const [editMemDesc, setEditMemDesc] = useState('');

  useEffect(() => {
    if (!socket || !visible) return;

    const handleMemoriesList = (list) => {
      setMemories(Array.isArray(list) ? list : []);
    };

    const handleNewMemory = (mem) => {
      setMemories((prev) => [mem, ...prev]);
    };

    const handleMemoryDeleted = (id) => {
      setMemories((prev) => prev.filter((m) => m.id !== id && m._id !== id));
    };

    const handleMemoryUpdated = (updated) => {
      setMemories((prev) =>
        prev.map((m) =>
          m.id === updated.id || m._id === updated.id
            ? { ...m, ...updated, description: updated.caption || updated.description }
            : m
        )
      );
    };

    socket.on('memoriesList', handleMemoriesList);
    socket.on('newMemory', handleNewMemory);
    socket.on('memoryDeleted', handleMemoryDeleted);
    socket.on('memoryUpdated', handleMemoryUpdated);

    socket.emit('getMemories', activeRoomCode);

    return () => {
      socket.off('memoriesList', handleMemoriesList);
      socket.off('newMemory', handleNewMemory);
      socket.off('memoryDeleted', handleMemoryDeleted);
      socket.off('memoryUpdated', handleMemoryUpdated);
    };
  }, [socket, visible, activeRoomCode]);

  const handlePickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.6,
      base64: true,
    });

    if (!result.canceled && result.assets && result.assets[0]) {
      setImageUri(result.assets[0].uri);
      setImageBase64(`data:image/jpeg;base64,${result.assets[0].base64}`);
    }
  };

  const handleCreateMemory = () => {
    if (!title.trim()) {
      setMemoryAlert({ title: 'TITLE REQUIRED', message: 'Please enter a title for this memory.' });
      return;
    }

    const payload = {
      id: `mem_${Date.now()}`,
      title: title.trim(),
      description: description.trim(),
      date,
      image: imageBase64,
      identity: user.username,
      roomCode: activeRoomCode,
    };

    socket?.emit('createMemory', payload);

    setTitle('');
    setDescription('');
    setImageUri(null);
    setImageBase64(null);
    setShowAddModal(false);
  };

  const handleStartEdit = (item) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    setEditMemId(item.id || item._id);
    setEditMemTitle(item.title || '');
    setEditMemDesc(item.description || item.caption || '');
    setShowEditModal(true);
  };

  const handleSaveEdit = () => {
    if (!editMemId) return;

    const payload = {
      id: editMemId,
      title: editMemTitle.trim(),
      caption: editMemDesc.trim(),
      description: editMemDesc.trim(),
      roomCode: activeRoomCode,
    };

    socket?.emit('updateMemory', payload);

    setMemories((prev) =>
      prev.map((m) =>
        m.id === editMemId || m._id === editMemId
          ? { ...m, title: editMemTitle.trim(), description: editMemDesc.trim() }
          : m
      )
    );

    setShowEditModal(false);
    setEditMemId(null);
  };

  const handleDeleteMemory = (id) => {
    setDeleteMemId(id);
  };

  const handleConfirmDeleteMemory = () => {
    if (deleteMemId) {
      socket?.emit('deleteMemory', { id: deleteMemId, roomCode: activeRoomCode });
      setDeleteMemId(null);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        {/* Modern Cyber Header */}
        <View style={[styles.appBar, { paddingTop: topInset }]}>
          <View style={styles.appBarLeft}>
            <View style={[styles.iconBox, { borderColor: 'rgba(250, 204, 21, 0.40)', backgroundColor: 'rgba(250, 204, 21, 0.15)' }]}>
              <Feather name="camera" size={17} color="#facc15" />
            </View>
            <Text style={styles.appBarTitle}>MEMORIES</Text>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={20} color={COLORS.cream} />
          </TouchableOpacity>
        </View>

        {/* Memories Grid */}
        <FlatList
          data={memories}
          keyExtractor={(item) => item._id || item.id}
          numColumns={2}
          columnWrapperStyle={styles.columnWrapper}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom, 24) + 16 },
          ]}
          renderItem={({ item }) => (
            <View style={styles.memoryCard}>
              {item.image ? (
                <TouchableOpacity onPress={() => setPreviewImage(item.image)} activeOpacity={0.9}>
                  <Image source={{ uri: item.image }} style={styles.memoryImg} />
                </TouchableOpacity>
              ) : (
                <View style={styles.placeholderImg}>
                  <Feather name="image" size={28} color={COLORS.textMuted} />
                </View>
              )}

              <View style={styles.memoryInfo}>
                <Text style={styles.memoryTitle} numberOfLines={1}>
                  {item.title}
                </Text>
                {item.description ? (
                  <Text style={styles.memoryDesc} numberOfLines={2}>
                    {item.description}
                  </Text>
                ) : null}
                <View style={styles.memoryFooter}>
                  <Text style={styles.memoryDate}>{item.date || 'Moment'}</Text>
                  <View style={styles.cardActionsRow}>
                    <TouchableOpacity
                      onPress={() => handleStartEdit(item)}
                      style={styles.actionBtn}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    >
                      <Feather name="edit-2" size={13} color="#facc15" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleDeleteMemory(item.id || item._id)}
                      style={styles.actionBtn}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    >
                      <Feather name="trash-2" size={13} color={COLORS.red} />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Feather name="camera" size={38} color={COLORS.textMuted} />
              <Text style={styles.emptyText}>No moments added yet.</Text>
            </View>
          }
        />

        {/* Add Memory Button */}
        <View style={styles.bottomBar}>
          <CyberButton
            title="+ ADD MEMORY"
            onPress={() => setShowAddModal(true)}
            variant="yellow"
          />
        </View>

        {/* Add Memory Modal */}
        <Modal visible={showAddModal} transparent animationType="slide" onRequestClose={() => setShowAddModal(false)}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>

              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>NEW MEMORY</Text>
                <TouchableOpacity onPress={() => setShowAddModal(false)} style={styles.modalCloseBtn}>
                  <Ionicons name="close" size={20} color={COLORS.cream} />
                </TouchableOpacity>
              </View>

              <View style={styles.inputWrapper}>
                <Feather name="type" size={16} color={COLORS.yellow} style={{ marginRight: 10 }} />
                <TextInput
                  style={styles.input}
                  value={title}
                  onChangeText={setTitle}
                  placeholder="Title (e.g. Space Launch Event)"
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>

              <View style={styles.inputWrapper}>
                <Feather name="align-left" size={16} color={COLORS.yellow} style={{ marginRight: 10 }} />
                <TextInput
                  style={[styles.input, { minHeight: 50 }]}
                  value={description}
                  onChangeText={setDescription}
                  placeholder="Notes or description..."
                  placeholderTextColor={COLORS.textMuted}
                  multiline
                />
              </View>

              <View style={styles.inputWrapper}>
                <Feather name="calendar" size={16} color={COLORS.yellow} style={{ marginRight: 10 }} />
                <TextInput
                  style={styles.input}
                  value={date}
                  onChangeText={setDate}
                  placeholder="Date (YYYY-MM-DD)"
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>

              {imageUri ? (
                <View style={styles.previewContainer}>
                  <Image source={{ uri: imageUri }} style={styles.previewThumbnail} />
                  <TouchableOpacity
                    style={styles.removePicBtn}
                    onPress={() => {
                      setImageUri(null);
                      setImageBase64(null);
                    }}
                  >
                    <Ionicons name="close" size={16} color="#FFF" />
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity style={styles.pickPhotoBtn} onPress={handlePickPhoto} activeOpacity={0.8}>
                  <Feather name="image" size={18} color={COLORS.yellow} />
                  <Text style={styles.pickPhotoText}>Attach Photo</Text>
                </TouchableOpacity>
              )}

              <CyberButton
                title="SAVE MEMORY"
                onPress={handleCreateMemory}
                variant="yellow"
                style={{ marginTop: 14 }}
              />
            </View>
          </View>
        </Modal>

        {/* Image Preview Modal */}
        <ImageViewerModal
          visible={!!previewImage}
          imageUrl={previewImage}
          onClose={() => setPreviewImage(null)}
        />

        {/* Edit Memory Modal */}
        <Modal visible={showEditModal} transparent animationType="slide" onRequestClose={() => setShowEditModal(false)}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>EDIT MEMORY</Text>
                <TouchableOpacity onPress={() => setShowEditModal(false)} style={styles.modalCloseBtn}>
                  <Ionicons name="close" size={20} color={COLORS.cream} />
                </TouchableOpacity>
              </View>

              <View style={styles.inputWrapper}>
                <Feather name="type" size={16} color={COLORS.yellow} style={{ marginRight: 10 }} />
                <TextInput
                  style={styles.input}
                  value={editMemTitle}
                  onChangeText={setEditMemTitle}
                  placeholder="Title"
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>

              <View style={styles.inputWrapper}>
                <Feather name="align-left" size={16} color={COLORS.yellow} style={{ marginRight: 10 }} />
                <TextInput
                  style={styles.input}
                  value={editMemDesc}
                  onChangeText={setEditMemDesc}
                  placeholder="Description..."
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>

              <CyberButton
                title="UPDATE MEMORY"
                onPress={handleSaveEdit}
                variant="yellow"
                style={{ marginTop: 14 }}
              />
            </View>
          </View>
        </Modal>

        {/* Delete Memory Confirm Modal */}
        <ConfirmModal
          visible={!!deleteMemId}
          onClose={() => setDeleteMemId(null)}
          onConfirm={handleConfirmDeleteMemory}
          title="DELETE MEMORY"
          message="Are you sure you want to permanently delete this memory from the shared gallery?"
          confirmText="DELETE"
          cancelText="CANCEL"
          confirmVariant="red"
          icon="trash-2"
        />

        {/* Validation Notice Modal */}
        <ConfirmModal
          visible={!!memoryAlert}
          onClose={() => setMemoryAlert(null)}
          onConfirm={() => setMemoryAlert(null)}
          title={memoryAlert?.title || 'NOTICE'}
          message={memoryAlert?.message || ''}
          confirmText="OK"
          cancelText=""
          confirmVariant="yellow"
          icon="alert-circle"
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
    padding: 16,
    paddingBottom: 100,
  },
  columnWrapper: {
    justifyContent: 'space-between',
  },
  memoryCard: {
    width: '48%',
    backgroundColor: 'rgba(18, 22, 31, 0.78)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    marginBottom: 14,
    overflow: 'hidden',
    position: 'relative',
    ...SHADOWS.glass,
  },
  cardTopShimmer: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    zIndex: 2,
  },
  memoryImg: {
    width: '100%',
    height: 125,
    backgroundColor: '#000',
  },
  placeholderImg: {
    width: '100%',
    height: 110,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  memoryInfo: {
    padding: 12,
  },
  memoryTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.cream,
    marginBottom: 2,
  },
  memoryDesc: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginBottom: 6,
  },
  memoryFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionBtn: {
    padding: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  memoryDate: {
    fontSize: 10,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  deleteBtn: {
    padding: 2,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 50,
    gap: 8,
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: 13,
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
  pickPhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(234, 179, 8, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(234, 179, 8, 0.35)',
    borderRadius: 14,
    paddingVertical: 13,
    marginBottom: 12,
  },
  pickPhotoText: {
    color: COLORS.yellow,
    fontSize: 13,
    fontWeight: '700',
  },
  previewContainer: {
    position: 'relative',
    height: 110,
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: 12,
  },
  previewThumbnail: {
    width: '100%',
    height: '100%',
  },
  removePicBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    borderRadius: 12,
    padding: 4,
  },
});
