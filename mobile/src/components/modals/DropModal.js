import React, { useState, useEffect, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  Image,
  ScrollView,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { readAsStringAsync } from '../../utils/fileSystemHelper';
import * as Haptics from 'expo-haptics';
import {
  useAudioRecorder,
  RecordingPresets,
  AudioModule,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
} from '../../utils/safeAudio';
import { COLORS } from '../../theme/colors';
import { AudioPlayer } from '../common/AudioPlayer';
import { ConfirmModal } from '../common/ConfirmModal';
import { useSocket } from '../../context/SocketContext';
import { useAuth } from '../../context/AuthContext';

export const DropModal = ({ visible, onClose }) => {
  const insets = useSafeAreaInsets();
  const { socket } = useSocket();
  const { user, activeRoomCode } = useAuth();

  const [selectedType, setSelectedType] = useState(null);
  const [text, setText] = useState('');
  const [mediaBase64, setMediaBase64] = useState(null);
  const [imageUri, setImageUri] = useState(null);
  const [audioUri, setAudioUri] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [alertModal, setAlertModal] = useState({ visible: false, title: '', message: '' });

  const timerRef = useRef(null);

  let audioRecorder = null;
  try {
    audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  } catch (err) {}

  useEffect(() => {
    if (isRecording) {
      setRecordingSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRecording]);

  const dropTypes = [
    { id: 'PHOTO', icon: 'camera', color: '#60a5fa', label: 'PHOTO' },
    { id: 'THOUGHT', icon: 'type', color: '#4ade80', label: 'THOUGHT' },
    { id: 'VOICE', icon: 'mic', color: '#c084fc', label: 'VOICE' },
    { id: 'MEME', icon: 'image', color: '#facc15', label: 'MEME' },
    { id: 'BRAINROT', icon: 'zap', color: '#fb923c', label: 'BRAINROT' },
  ];

  const handlePickFromGallery = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        setAlertModal({
          visible: true,
          title: 'PERMISSION DENIED',
          message: 'Camera roll permissions are needed to select photos.',
        });
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.6,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets[0]) {
        setImageUri(result.assets[0].uri);
        setMediaBase64(`data:image/jpeg;base64,${result.assets[0].base64}`);
      }
    } catch (e) {
      console.warn('Image picker error:', e);
    }
  };

  const handleTakePhoto = async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        setAlertModal({
          visible: true,
          title: 'PERMISSION DENIED',
          message: 'Camera permissions are needed to take photos.',
        });
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        quality: 0.6,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets[0]) {
        setImageUri(result.assets[0].uri);
        setMediaBase64(`data:image/jpeg;base64,${result.assets[0].base64}`);
      }
    } catch (e) {
      console.warn('Camera error:', e);
    }
  };

  const handleStartRecording = async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}

    try {
      let granted = false;
      const permRes = await requestRecordingPermissionsAsync();
      granted = permRes?.granted || permRes?.status === 'granted';

      if (!granted) {
        setAlertModal({
          visible: true,
          title: 'PERMISSION DENIED',
          message: 'Microphone permission is needed to record audio.',
        });
        return;
      }

      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });

      if (audioRecorder) {
        if (audioRecorder.prepareToRecordAsync) {
          await audioRecorder.prepareToRecordAsync();
        }
        audioRecorder.record();
      }
      setIsRecording(true);
    } catch (e) {
      console.warn('Drop voice record start error:', e);
      setIsRecording(true);
    }
  };

  const handleStopRecording = async () => {
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {}

    setIsRecording(false);

    try {
      if (audioRecorder) {
        await audioRecorder.stop();
        const recordedUri = audioRecorder.uri;
        if (recordedUri) {
          setAudioUri(recordedUri);
          const b64 = await readAsStringAsync(recordedUri, {
            encoding: 'base64',
          });
          if (b64 && b64.length > 50) {
            setMediaBase64(`data:audio/m4a;base64,${b64}`);
            return;
          }
        }
      }
    } catch (e) {
      console.warn('Drop audio stop error:', e);
    }

    setAlertModal({
      visible: true,
      title: 'RECORDING ERROR',
      message: 'Failed to record audio. Please check microphone permissions and try again.',
    });
  };

  const handleSend = () => {
    if (!socket) return;
    if (!text.trim() && !mediaBase64) {
      setAlertModal({
        visible: true,
        title: 'EMPTY DROP',
        message: 'Please enter a message or attach media before broadcasting.',
      });
      return;
    }

    setIsUploading(true);
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {}

    socket.emit('sendDrop', {
      identity: user.username,
      type: selectedType || 'THOUGHT',
      content: text.trim(),
      mediaBase64,
      duration: recordingSeconds || 0,
      roomCode: activeRoomCode,
    });

    // Reset and close
    setSelectedType(null);
    setText('');
    setMediaBase64(null);
    setImageUri(null);
    setAudioUri(null);
    setIsUploading(false);
    onClose();
  };

  const resetSelection = () => {
    setSelectedType(null);
    setMediaBase64(null);
    setImageUri(null);
    setAudioUri(null);
  };

  const formatSeconds = (secs) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.modalCard}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>NEW DROP</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Feather name="x" size={18} color="#9ca3af" />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {/* Step 1: Select Drop Type */}
            {!selectedType ? (
              <View style={styles.typesGrid}>
                {dropTypes.map((t) => (
                  <TouchableOpacity
                    key={t.id}
                    style={styles.typeBtn}
                    onPress={() => setSelectedType(t.id)}
                    activeOpacity={0.8}
                  >
                    <Feather name={t.icon} size={28} color={t.color} />
                    <Text style={[styles.typeLabel, { color: t.color }]}>{t.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              /* Step 2: Content Form */
              <View style={styles.formContainer}>
                {/* Media Attachment section */}
                {(selectedType === 'PHOTO' || selectedType === 'MEME') && !mediaBase64 && (
                  <View style={styles.uploadPromptContainer}>
                    <Text style={styles.uploadPromptText}>Tap to attach image</Text>
                    <View style={styles.mediaButtonsRow}>
                      <TouchableOpacity
                        style={styles.mediaActionButton}
                        onPress={handleTakePhoto}
                        activeOpacity={0.8}
                      >
                        <Feather name="camera" size={16} color="#60a5fa" />
                        <Text style={styles.mediaActionText}>CAMERA</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.mediaActionButton}
                        onPress={handlePickFromGallery}
                        activeOpacity={0.8}
                      >
                        <Feather name="image" size={16} color="#60a5fa" />
                        <Text style={styles.mediaActionText}>GALLERY</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

                {/* Voice Section */}
                {selectedType === 'VOICE' && !mediaBase64 && (
                  <View style={styles.voiceRecordCard}>
                    {isRecording ? (
                      <View style={styles.recordingCenter}>
                        <View style={styles.recordingRedDot} />
                        <Text style={styles.recordingTimer}>{formatSeconds(recordingSeconds)}</Text>
                        <TouchableOpacity
                          style={styles.stopRecordBtn}
                          onPress={handleStopRecording}
                          activeOpacity={0.8}
                        >
                          <Feather name="square" size={14} color="#ffffff" />
                          <Text style={styles.stopRecordText}>STOP RECORDING</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={styles.recordStartBtn}
                        onPress={handleStartRecording}
                        activeOpacity={0.85}
                      >
                        <Feather name="mic" size={24} color="#c084fc" />
                        <Text style={styles.recordStartText}>TAP TO RECORD VOICE</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}

                {/* Image Preview */}
                {imageUri && (
                  <View style={styles.previewContainer}>
                    <Image source={{ uri: imageUri }} style={styles.previewImg} />
                    <TouchableOpacity
                      style={styles.removeMedia}
                      onPress={() => {
                        setImageUri(null);
                        setMediaBase64(null);
                      }}
                    >
                      <Feather name="x" size={14} color="#ffffff" />
                    </TouchableOpacity>
                  </View>
                )}

                {/* Audio Preview */}
                {audioUri && (
                  <View style={styles.audioPreviewContainer}>
                    <View style={styles.audioStatusRow}>
                      <Text style={styles.audioAttachedText}>Audio Attached ✓</Text>
                      <TouchableOpacity
                        onPress={() => {
                          setAudioUri(null);
                          setMediaBase64(null);
                        }}
                      >
                        <Text style={styles.audioResetText}>[RESET]</Text>
                      </TouchableOpacity>
                    </View>
                    <AudioPlayer src={audioUri} duration={recordingSeconds || 10} />
                  </View>
                )}

                {/* Textarea */}
                <TextInput
                  style={styles.textarea}
                  value={text}
                  onChangeText={setText}
                  placeholder={
                    selectedType === 'THOUGHT'
                      ? 'Drop a thought...'
                      : 'Add a caption (optional)...'
                  }
                  placeholderTextColor={COLORS.textMuted}
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                />

                {/* Action Buttons */}
                <View style={styles.actionsRow}>
                  <TouchableOpacity
                    onPress={resetSelection}
                    style={styles.backBtn}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.backBtnText}>BACK</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={handleSend}
                    style={styles.sendBtn}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.sendBtnText}>SEND DROP</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </ScrollView>
        </View>
      </View>

      {/* Cyber In-App Alert Modal */}
      <ConfirmModal
        visible={alertModal.visible}
        title={alertModal.title}
        message={alertModal.message}
        confirmText="OK"
        cancelText={null}
        confirmVariant="blue"
        onClose={() => setAlertModal({ visible: false, title: '', message: '' })}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: 'rgba(15, 17, 26, 0.95)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.30)',
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: 'rgba(30, 58, 138, 0.20)',
    borderBottomWidth: 1,
    borderColor: '#1f2937',
  },
  headerTitle: {
    fontSize: 13,
    fontWeight: '800',
    fontFamily: 'monospace',
    color: '#60a5fa',
    letterSpacing: 2,
  },
  closeBtn: {
    padding: 4,
  },
  body: {
    padding: 16,
  },
  typesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  typeBtn: {
    width: '47%',
    backgroundColor: 'rgba(0, 0, 0, 0.50)',
    borderWidth: 1,
    borderColor: '#1f2937',
    borderRadius: 12,
    paddingVertical: 20,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  typeLabel: {
    fontSize: 11,
    fontWeight: '800',
    fontFamily: 'monospace',
    letterSpacing: 1.5,
  },
  formContainer: {
    gap: 12,
  },
  uploadPromptContainer: {
    backgroundColor: 'rgba(0, 0, 0, 0.50)',
    borderWidth: 1,
    borderColor: '#374151',
    borderStyle: 'dashed',
    borderRadius: 10,
    padding: 14,
    alignItems: 'center',
    gap: 8,
  },
  uploadPromptText: {
    fontSize: 12,
    fontFamily: 'monospace',
    color: COLORS.textMuted,
  },
  mediaButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  mediaActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#1f2937',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
  mediaActionText: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'monospace',
    color: '#60a5fa',
    letterSpacing: 1,
  },
  voiceRecordCard: {
    backgroundColor: 'rgba(0, 0, 0, 0.50)',
    borderWidth: 1,
    borderColor: '#374151',
    borderRadius: 10,
    padding: 16,
    alignItems: 'center',
  },
  recordStartBtn: {
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  recordStartText: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'monospace',
    color: '#c084fc',
    letterSpacing: 1,
  },
  recordingCenter: {
    alignItems: 'center',
    gap: 8,
  },
  recordingRedDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#ef4444',
  },
  recordingTimer: {
    fontSize: 22,
    fontWeight: '800',
    fontFamily: 'monospace',
    color: '#ffffff',
  },
  stopRecordBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ef4444',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 6,
  },
  stopRecordText: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'monospace',
    color: '#ffffff',
    letterSpacing: 1,
  },
  previewContainer: {
    position: 'relative',
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#374151',
  },
  previewImg: {
    width: '100%',
    height: 140,
  },
  removeMedia: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.70)',
    borderRadius: 12,
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  audioPreviewContainer: {
    backgroundColor: 'rgba(0, 0, 0, 0.50)',
    borderWidth: 1,
    borderColor: '#374151',
    borderRadius: 10,
    padding: 12,
  },
  audioStatusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  audioAttachedText: {
    fontSize: 11,
    fontFamily: 'monospace',
    color: '#4ade80',
    fontWeight: '700',
  },
  audioResetText: {
    fontSize: 10,
    fontFamily: 'monospace',
    color: '#ef4444',
  },
  textarea: {
    backgroundColor: 'rgba(0, 0, 0, 0.50)',
    borderWidth: 1,
    borderColor: '#374151',
    borderRadius: 8,
    padding: 12,
    color: '#ffffff',
    fontSize: 13,
    fontFamily: 'monospace',
    minHeight: 80,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 12,
    marginTop: 6,
  },
  backBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  backBtnText: {
    fontSize: 12,
    fontFamily: 'monospace',
    color: '#9ca3af',
    letterSpacing: 1,
  },
  sendBtn: {
    backgroundColor: '#2563eb',
    borderRadius: 6,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  sendBtnText: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: 'monospace',
    color: '#ffffff',
    letterSpacing: 1,
  },
});
