import React, { useState, useEffect, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  Image,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { Ionicons, Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { readAsStringAsync } from '../../utils/fileSystemHelper';
import * as Haptics from 'expo-haptics';
import { format } from 'date-fns';
import { COLORS } from '../../theme/colors';
import { useSocket } from '../../context/SocketContext';
import { useAuth } from '../../context/AuthContext';
import { ImageViewerModal } from '../common/ImageViewerModal';
import { AudioPlayer } from '../common/AudioPlayer';
import { ConfirmModal } from '../common/ConfirmModal';
import {
  useAudioRecorder,
  RecordingPresets,
  AudioModule,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
} from '../../utils/safeAudio';

export const ChatApp = ({ visible, onClose }) => {
  const insets = useSafeAreaInsets();
  const { socket } = useSocket();
  const { user, activeRoomCode } = useAuth();

  const topInset = Platform.OS === 'android'
    ? Math.max(insets.top, RNStatusBar.currentHeight || 0) + 10
    : Math.max(insets.top, 20) + 6;

  const bottomInset = Math.max(insets.bottom, 12);

  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [selectedImage, setSelectedImage] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [alertModal, setAlertModal] = useState({ visible: false, title: '', message: '' });

  const flatListRef = useRef(null);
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

  useEffect(() => {
    if (!socket || !visible) return;

    const handleNewMessage = (msg) => {
      setMessages((prev) => [...prev, msg]);
    };

    const handleChatHistory = (history) => {
      setMessages(Array.isArray(history) ? history : []);
    };

    socket.on('newChatMessage', handleNewMessage);
    socket.on('chatHistory', handleChatHistory);

    socket.emit('getChatHistory', activeRoomCode);

    return () => {
      socket.off('newChatMessage', handleNewMessage);
      socket.off('chatHistory', handleChatHistory);
    };
  }, [socket, visible, activeRoomCode]);

  const handlePickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.6,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets[0]) {
        setSelectedImage(`data:image/jpeg;base64,${result.assets[0].base64}`);
      }
    } catch (e) {
      console.warn('Pick image error:', e);
    }
  };

  const handleStartVoiceRecording = async () => {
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
          title: 'MICROPHONE ACCESS',
          message: 'Microphone permission is required to record voice messages.',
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
      console.warn('Voice recording start error:', e);
      setIsRecording(true);
    }
  };

  const handleCancelVoiceRecording = async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    setIsRecording(false);
    try {
      if (audioRecorder) {
        await audioRecorder.stop();
      }
    } catch {}
  };

  const handleSendVoiceMessage = async () => {
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {}

    setIsRecording(false);

    let audioBase64 = null;
    try {
      if (audioRecorder) {
        await audioRecorder.stop();
        const recordedUri = audioRecorder.uri;
        if (recordedUri) {
          const b64 = await readAsStringAsync(recordedUri, {
            encoding: 'base64',
          });
          if (b64 && b64.length > 50) {
            audioBase64 = `data:audio/m4a;base64,${b64}`;
          }
        }
      }
    } catch (e) {
      console.warn('Audio capture error:', e);
    }

    if (!audioBase64) {
      setAlertModal({
        visible: true,
        title: 'RECORDING ERROR',
        message: 'Could not capture audio from microphone. Please try again.',
      });
      return;
    }

    if (!socket || !socket.connected) {
      setAlertModal({
        visible: true,
        title: 'OFFLINE',
        message: 'Cannot send voice message while disconnected.',
      });
      return;
    }

    const recordedDuration = recordingSeconds > 0 ? recordingSeconds : 1;
    const payload = {
      text: '',
      sender: user.username,
      roomCode: activeRoomCode,
      mediaBase64: audioBase64,
      duration: recordedDuration,
      mediaType: 'audio',
    };

    socket.emit('chatMessage', payload);
  };

  const handleSendMessage = () => {
    if (!inputText.trim() && !selectedImage) return;

    if (!socket || !socket.connected) {
      setAlertModal({
        visible: true,
        title: 'OFFLINE',
        message: 'Cannot send message while disconnected.',
      });
      return;
    }

    const payload = {
      text: inputText.trim(),
      sender: user.username,
      roomCode: activeRoomCode,
      mediaBase64: selectedImage,
    };

    socket.emit('chatMessage', payload);

    setInputText('');
    setSelectedImage(null);
  };

  const formatTimer = (sec) => {
    const mins = Math.floor(sec / 60);
    const s = sec % 60;
    return `${mins}:${s < 10 ? '0' : ''}${s}`;
  };

  const renderMessageItem = ({ item }) => {
    const isMe = item.sender === user?.username;
    const isSystem = item.sender === 'SYSTEM';

    if (isSystem) {
      return (
        <View style={styles.systemBubble}>
          <Text style={styles.systemText}>{item.text}</Text>
        </View>
      );
    }

    let timeString = '';
    try {
      timeString = item.createdAt ? format(new Date(item.createdAt), 'h:mm a') : item.time || '';
    } catch (e) {
      timeString = item.time || '';
    }

    const isAudio =
      item.mediaType === 'audio' ||
      item.mediaType === 'video' ||
      (item.duration && Number(item.duration) > 0) ||
      (item.mediaUrl && (
        item.mediaUrl.includes('/video/upload/') ||
        item.mediaUrl.endsWith('.mp3') ||
        item.mediaUrl.endsWith('.m4a') ||
        item.mediaUrl.endsWith('.wav') ||
        item.mediaUrl.endsWith('.webm') ||
        item.mediaUrl.endsWith('.aac') ||
        item.mediaUrl.endsWith('.ogg') ||
        item.mediaUrl.startsWith('data:audio')
      ));

    return (
      <View style={[styles.messageRow, isMe ? styles.myRow : styles.otherRow]}>
        {!isMe && <Text style={styles.senderLabel}>{item.sender}</Text>}
        <View style={[styles.messageBubble, isMe ? styles.myBubble : styles.otherBubble]}>
          {item.mediaUrl &&
            (isAudio ? (
              <AudioPlayer src={item.mediaUrl} duration={item.duration || 0} />
            ) : (
              <TouchableOpacity onPress={() => setPreviewImage(item.mediaUrl)} activeOpacity={0.9}>
                <Image source={{ uri: item.mediaUrl }} style={styles.bubbleImage} resizeMode="cover" />
              </TouchableOpacity>
            ))}
          {item.text ? <Text style={styles.messageText}>{item.text}</Text> : null}
          <Text style={styles.timeText}>{timeString}</Text>
        </View>
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Modern Cyber Header */}
        <View style={[styles.appBar, { paddingTop: topInset }]}>
          <View style={styles.appBarLeft}>
            <View style={styles.iconBox}>
              <Feather name="message-square" size={17} color="#4ade80" />
            </View>
            <View>
              <Text style={styles.appBarTitle}>CHAT</Text>
              <Text style={styles.roomTagText}>ROOM {activeRoomCode}</Text>
            </View>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={20} color={COLORS.cream} />
          </TouchableOpacity>
        </View>

        {/* Message Feed */}
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item, index) => item._id || item.id || String(index)}
          renderItem={renderMessageItem}
          contentContainerStyle={styles.listContent}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
        />

        {/* Image Attachment Preview Badge */}
        {selectedImage && (
          <View style={styles.attachPreview}>
            <Feather name="image" size={15} color="#4ade80" />
            <Text style={styles.attachText}>Image attached</Text>
            <TouchableOpacity onPress={() => setSelectedImage(null)}>
              <Ionicons name="close-circle" size={18} color="#ef4444" />
            </TouchableOpacity>
          </View>
        )}

        {/* Cyber Bottom Input Bar */}
        <View style={[styles.inputBar, { paddingBottom: bottomInset + 8 }]}>
          {isRecording ? (
            /* Voice Recording Active Bar */
            <View style={styles.recordingRow}>
              <TouchableOpacity
                onPress={handleCancelVoiceRecording}
                style={styles.cancelRecordBtn}
                activeOpacity={0.75}
              >
                <Feather name="trash-2" size={18} color="#ef4444" />
              </TouchableOpacity>

              <View style={styles.recordingInfo}>
                <View style={styles.recDot} />
                <Text style={styles.recordingTimer}>{formatTimer(recordingSeconds)}</Text>
                <View style={styles.recordingWaves}>
                  <View style={[styles.waveBar, { height: 8 }]} />
                  <View style={[styles.waveBar, { height: 16 }]} />
                  <View style={[styles.waveBar, { height: 22 }]} />
                  <View style={[styles.waveBar, { height: 14 }]} />
                  <View style={[styles.waveBar, { height: 10 }]} />
                </View>
              </View>

              <TouchableOpacity
                onPress={handleSendVoiceMessage}
                style={styles.sendRecordBtn}
                activeOpacity={0.8}
              >
                <Feather name="arrow-up" size={18} color="#ffffff" />
              </TouchableOpacity>
            </View>
          ) : (
            /* Standard Input Bar with Mic */
            <View style={styles.inputInnerRow}>
              <TouchableOpacity
                onPress={handlePickImage}
                style={styles.attachBtn}
                activeOpacity={0.75}
              >
                <Feather name="paperclip" size={20} color="#4ade80" />
              </TouchableOpacity>

              <TextInput
                style={styles.textInput}
                value={inputText}
                onChangeText={setInputText}
                placeholder="Type a message..."
                placeholderTextColor={COLORS.textMuted}
                multiline
              />

              {inputText.trim() || selectedImage ? (
                <TouchableOpacity
                  onPress={handleSendMessage}
                  style={styles.sendBtn}
                  activeOpacity={0.8}
                >
                  <Feather name="send" size={16} color="#ffffff" />
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  onPress={handleStartVoiceRecording}
                  style={styles.micBtn}
                  activeOpacity={0.8}
                >
                  <Feather name="mic" size={18} color="#4ade80" />
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>

        {/* Fullscreen Image Preview */}
        <ImageViewerModal
          visible={!!previewImage}
          imageUrl={previewImage}
          onClose={() => setPreviewImage(null)}
        />

        {/* In-App Alert Modal */}
        <ConfirmModal
          visible={alertModal.visible}
          title={alertModal.title}
          message={alertModal.message}
          confirmText="OK"
          cancelText={null}
          confirmVariant="green"
          onClose={() => setAlertModal({ visible: false, title: '', message: '' })}
        />
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#050508',
  },
  appBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderColor: '#1f2937',
    backgroundColor: 'rgba(10, 10, 15, 0.90)',
  },
  appBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBox: {
    padding: 7,
    borderRadius: 8,
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.30)',
  },
  appBarTitle: {
    fontSize: 14,
    fontWeight: '800',
    fontFamily: 'monospace',
    color: '#ededed',
    letterSpacing: 2,
  },
  roomTagText: {
    fontSize: 10,
    fontFamily: 'monospace',
    color: '#9ca3af',
    letterSpacing: 1,
    marginTop: 1,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  listContent: {
    paddingHorizontal: 14,
    paddingVertical: 16,
  },
  messageRow: {
    marginBottom: 14,
  },
  myRow: {
    alignItems: 'flex-end',
  },
  otherRow: {
    alignItems: 'flex-start',
  },
  senderLabel: {
    fontSize: 11,
    fontFamily: 'monospace',
    fontWeight: '700',
    color: '#9ca3af',
    marginBottom: 4,
    marginLeft: 6,
    letterSpacing: 1,
  },
  messageBubble: {
    maxWidth: '82%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
  },
  myBubble: {
    backgroundColor: 'rgba(34, 197, 94, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.40)',
    borderBottomRightRadius: 3,
  },
  otherBubble: {
    backgroundColor: 'rgba(31, 41, 55, 0.60)',
    borderWidth: 1,
    borderColor: 'rgba(75, 85, 99, 0.40)',
    borderBottomLeftRadius: 3,
  },
  messageText: {
    fontSize: 14,
    color: '#ededed',
    lineHeight: 20,
  },
  timeText: {
    fontSize: 9,
    fontFamily: 'monospace',
    color: '#9ca3af',
    alignSelf: 'flex-end',
    marginTop: 4,
  },
  systemBubble: {
    alignSelf: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    marginVertical: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
  },
  systemText: {
    fontSize: 11,
    fontFamily: 'monospace',
    color: '#9ca3af',
  },
  bubbleImage: {
    width: 220,
    height: 160,
    borderRadius: 8,
    marginBottom: 6,
  },
  attachPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: 'rgba(34, 197, 94, 0.10)',
    borderTopWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.25)',
  },
  attachText: {
    fontSize: 12,
    fontFamily: 'monospace',
    color: '#4ade80',
    flex: 1,
    marginLeft: 8,
  },
  inputBar: {
    borderTopWidth: 1,
    borderColor: '#1f2937',
    backgroundColor: 'rgba(10, 10, 15, 0.95)',
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  inputInnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  attachBtn: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  micBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textInput: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.80)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#374151',
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: '#ffffff',
    maxHeight: 100,
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#22c55e',
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.30)',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  cancelRecordBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(239, 68, 68, 0.20)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordingInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  recDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ef4444',
  },
  recordingTimer: {
    fontSize: 14,
    fontFamily: 'monospace',
    fontWeight: '700',
    color: '#ededed',
  },
  recordingWaves: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 24,
  },
  waveBar: {
    width: 3,
    backgroundColor: '#ef4444',
    borderRadius: 2,
  },
  sendRecordBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#22c55e',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
