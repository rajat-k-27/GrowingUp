import React, { useState, useEffect, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Platform,
  StatusBar as RNStatusBar,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import * as Haptics from 'expo-haptics';
import { COLORS } from '../../theme/colors';
import { useSocket } from '../../context/SocketContext';
import { useAuth } from '../../context/AuthContext';
import { ConfirmModal } from '../common/ConfirmModal';

const extractYouTubeId = (url) => {
  if (!url) return null;
  const match = url.match(
    /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([\w-]{11})/
  );
  return match ? match[1] : null;
};

const formatTime = (seconds) => {
  if (isNaN(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

export const SyncApp = ({ visible, onClose }) => {
  const insets = useSafeAreaInsets();
  const { socket } = useSocket();
  const { activeRoomCode } = useAuth();

  const topInset =
    Platform.OS === 'android'
      ? Math.max(insets.top, RNStatusBar.currentHeight || 0) + 12
      : Math.max(insets.top, 20) + 6;

  const [url, setUrl] = useState('');
  const [inputUrl, setInputUrl] = useState('');
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isLoadingVideo, setIsLoadingVideo] = useState(false);
  const [syncNotice, setSyncNotice] = useState(false);

  const webViewRef = useRef(null);
  const isSeeking = useRef(false);
  const lastProgressTime = useRef(0);

  const urlRef = useRef(url);
  const playingRef = useRef(playing);
  const currentTimeRef = useRef(currentTime);

  useEffect(() => {
    urlRef.current = url;
  }, [url]);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);

  // 1. Listen for room sync state from server
  useEffect(() => {
    if (!socket || !visible) return;

    const handleSyncState = (data) => {
      if (!data) return;

      if (data.url && data.url !== urlRef.current) {
        urlRef.current = data.url;
        setUrl(data.url);
        setInputUrl(data.url);
        setIsLoadingVideo(true);
        setCurrentTime(0);
        currentTimeRef.current = 0;
      }

      if (data.playing !== undefined && data.playing !== playingRef.current) {
        playingRef.current = data.playing;
        setPlaying(data.playing);
        if (data.playing) {
          executeCommand('play');
        } else {
          executeCommand('pause');
        }
      }

      const incomingTime = data.playedSeconds !== undefined ? data.playedSeconds : data.currentTime;
      if (incomingTime !== undefined && !isSeeking.current) {
        if (Math.abs(currentTimeRef.current - incomingTime) > 3) {
          executeCommand('seek', incomingTime);
          currentTimeRef.current = incomingTime;
          setCurrentTime(incomingTime);
          lastProgressTime.current = incomingTime;
        }
      }
    };

    socket.on('sync_state', handleSyncState);
    socket.emit('get_sync_state', activeRoomCode);

    return () => {
      socket.off('sync_state', handleSyncState);
    };
  }, [socket, visible, activeRoomCode]);

  const executeCommand = (action, val = 0) => {
    if (!webViewRef.current) return;
    if (action === 'play') {
      webViewRef.current.injectJavaScript(`
        try {
          var v = document.querySelector('video');
          if (v) v.play();
          var btn = document.querySelector('.ytp-play-button');
          if (btn && btn.getAttribute('aria-label') && btn.getAttribute('aria-label').includes('Play')) btn.click();
        } catch(e) {}
        true;
      `);
    } else if (action === 'pause') {
      webViewRef.current.injectJavaScript(`
        try {
          var v = document.querySelector('video');
          if (v) v.pause();
          var btn = document.querySelector('.ytp-play-button');
          if (btn && btn.getAttribute('aria-label') && btn.getAttribute('aria-label').includes('Pause')) btn.click();
        } catch(e) {}
        true;
      `);
    } else if (action === 'seek') {
      webViewRef.current.injectJavaScript(`
        try {
          var v = document.querySelector('video');
          if (v) v.currentTime = ${val};
        } catch(e) {}
        true;
      `);
    }
  };

  const handleLoadUrl = () => {
    if (!inputUrl.trim()) return;

    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}

    let finalUrl = inputUrl.trim();
    if (finalUrl.includes('youtu.be/')) {
      try {
        const videoId = finalUrl.split('youtu.be/')[1].split('?')[0];
        finalUrl = `https://www.youtube.com/watch?v=${videoId}`;
      } catch {}
    } else if (finalUrl.includes('youtube.com/shorts/')) {
      try {
        const videoId = finalUrl.split('youtube.com/shorts/')[1].split('?')[0];
        finalUrl = `https://www.youtube.com/watch?v=${videoId}`;
      } catch {}
    }

    setUrl(finalUrl);
    urlRef.current = finalUrl;
    setPlaying(false);
    playingRef.current = false;
    setCurrentTime(0);
    currentTimeRef.current = 0;
    setIsLoadingVideo(true);

    if (socket) {
      socket.emit('sync_update', {
        url: finalUrl,
        playing: false,
        playedSeconds: 0,
        roomCode: activeRoomCode,
      });
    }

    setSyncNotice(true);
  };

  const handleTogglePlay = () => {
    try {
      Haptics.selectionAsync();
    } catch {}

    const nextPlaying = !playing;
    setPlaying(nextPlaying);
    playingRef.current = nextPlaying;

    if (nextPlaying) {
      executeCommand('play');
    } else {
      executeCommand('pause');
    }

    if (socket) {
      socket.emit('sync_update', {
        url,
        playing: nextPlaying,
        playedSeconds: currentTimeRef.current,
        roomCode: activeRoomCode,
      });
    }
  };

  const handleSeekPress = (percentage) => {
    if (!duration || duration <= 0) return;
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}

    const targetSec = Math.max(0, Math.min(percentage * duration, duration));
    isSeeking.current = true;
    setCurrentTime(targetSec);
    currentTimeRef.current = targetSec;
    executeCommand('seek', targetSec);

    if (socket) {
      socket.emit('sync_update', {
        url,
        playing: playingRef.current,
        playedSeconds: targetSec,
        roomCode: activeRoomCode,
      });
    }

    setTimeout(() => {
      isSeeking.current = false;
    }, 1500);
  };

  const handleUnloadVideo = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    setUrl('');
    setInputUrl('');
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);

    if (socket) {
      socket.emit('sync_update', {
        url: '',
        playing: false,
        playedSeconds: 0,
        roomCode: activeRoomCode,
      });
    }
  };

  const ytId = extractYouTubeId(url);

  const directVideoHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body, html { width: 100%; height: 100%; background: #000; overflow: hidden; display: flex; align-items: center; justify-content: center; }
        video { width: 100%; height: 100%; object-fit: contain; }
      </style>
    </head>
    <body>
      <video id="nativeVideo" src="${url}" playsinline controls></video>
    </body>
    </html>
  `;

  // Standard Chrome Mobile User-Agent to bypass YouTube Error 152 / in-app blocks
  const customUserAgent =
    Platform.OS === 'ios'
      ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
      : 'Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

  const injectedJS = `
    (function() {
      function setupVideoBridge() {
        var v = document.querySelector('video');
        if (v) {
          v.addEventListener('timeupdate', function() {
            if (window.ReactNativeWebView) {
              window.ReactNativeWebView.postMessage(JSON.stringify({
                type: 'time',
                currentTime: v.currentTime,
                duration: v.duration || 0
              }));
            }
          });
          v.addEventListener('play', function() {
            if (window.ReactNativeWebView) {
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'play' }));
            }
          });
          v.addEventListener('pause', function() {
            if (window.ReactNativeWebView) {
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'pause' }));
            }
          });
          if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'ready',
              duration: v.duration || 0
            }));
          }
        } else {
          setTimeout(setupVideoBridge, 600);
        }
      }
      setupVideoBridge();
    })();
    true;
  `;

  const webViewSource = ytId
    ? {
        uri: `https://www.youtube-nocookie.com/embed/${ytId}?playsinline=1&enablejsapi=1&rel=0&modestbranding=1&autoplay=${playing ? 1 : 0}&origin=https://www.youtube-nocookie.com`,
        headers: {
          Referer: 'https://www.youtube-nocookie.com',
        },
      }
    : {
        html: directVideoHtml,
      };

  const handleWebViewMessage = (event) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'ready') {
        setIsLoadingVideo(false);
        if (data.duration && data.duration > 0) {
          setDuration(data.duration);
        }
      } else if (data.type === 'time') {
        if (!isSeeking.current && data.currentTime !== undefined) {
          currentTimeRef.current = data.currentTime;
          setCurrentTime(data.currentTime);
          if (data.duration && data.duration > 0) {
            setDuration(data.duration);
          }
        }
      } else if (data.type === 'play') {
        if (!playingRef.current) {
          setPlaying(true);
          playingRef.current = true;
          if (socket) {
            socket.emit('sync_update', {
              url: urlRef.current,
              playing: true,
              playedSeconds: currentTimeRef.current,
              roomCode: activeRoomCode,
            });
          }
        }
      } else if (data.type === 'pause') {
        if (playingRef.current) {
          setPlaying(false);
          playingRef.current = false;
          if (socket) {
            socket.emit('sync_update', {
              url: urlRef.current,
              playing: false,
              playedSeconds: currentTimeRef.current,
              roomCode: activeRoomCode,
            });
          }
        }
      }
    } catch {}
  };

  const progressPercent = duration > 0 ? Math.min(Math.max(currentTime / duration, 0), 1) : 0;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        {/* Ambient Top Glow */}
        <View style={styles.ambientGlow} pointerEvents="none" />

        {/* Cyber App Bar */}
        <View style={[styles.appBar, { paddingTop: topInset }]}>
          <View style={styles.appBarLeft}>
            <View style={styles.iconCircle}>
              <Ionicons name="play-circle" size={20} color="#38bdf8" />
            </View>
            <View>
              <Text style={styles.appBarTitle}>SYNC</Text>
              <Text style={styles.appBarSubtitle}>WATCH TOGETHER IN REAL-TIME</Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={onClose}
            style={styles.closeBtn}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Ionicons name="close" size={22} color={COLORS.textSecondary} />
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Main Video Screen Area */}
          {url ? (
            <View style={styles.videoPlayerCard}>
              <View style={styles.videoFrame}>
                <WebView
                  ref={webViewRef}
                  originWhitelist={['*']}
                  source={webViewSource}
                  style={styles.webView}
                  userAgent={customUserAgent}
                  allowsInlineMediaPlayback={true}
                  mediaPlaybackRequiresUserAction={false}
                  javaScriptEnabled={true}
                  domStorageEnabled={true}
                  mixedContentMode="compatibility"
                  allowsFullscreenVideo={true}
                  injectedJavaScript={injectedJS}
                  onMessage={handleWebViewMessage}
                  onLoadEnd={() => setIsLoadingVideo(false)}
                />
                {isLoadingVideo && (
                  <View style={styles.videoLoaderOverlay}>
                    <ActivityIndicator size="large" color="#3b82f6" />
                    <Text style={styles.videoLoaderText}>SYNCHRONIZING STREAM...</Text>
                  </View>
                )}
              </View>

              {/* In-Sync Controls Row */}
              <View style={styles.controlsContainer}>
                {/* Scrub Timeline Bar */}
                <TouchableOpacity
                  activeOpacity={0.9}
                  onPress={(e) => {
                    const width = 300;
                    const clickX = e.nativeEvent.locationX;
                    const pct = Math.max(0, Math.min(clickX / width, 1));
                    handleSeekPress(pct);
                  }}
                  style={styles.progressBarTrack}
                >
                  <View style={[styles.progressBarFill, { width: `${progressPercent * 100}%` }]} />
                  <View
                    style={[
                      styles.progressBarThumb,
                      { left: `${Math.max(0, Math.min(progressPercent * 100 - 2, 98))}%` },
                    ]}
                  />
                </TouchableOpacity>

                {/* Status & Control Bar */}
                <View style={styles.mediaControlBar}>
                  <TouchableOpacity
                    onPress={handleTogglePlay}
                    style={styles.playToggleBtn}
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name={playing ? 'pause' : 'play'}
                      size={20}
                      color="#FFFFFF"
                      style={!playing ? { marginLeft: 2 } : null}
                    />
                  </TouchableOpacity>

                  <View style={styles.timeInfo}>
                    <Text style={styles.timeText}>
                      {formatTime(currentTime)} <Text style={styles.timeMuted}>/ {formatTime(duration)}</Text>
                    </Text>
                  </View>

                  {/* Sync Live Badge */}
                  <View style={styles.liveBadge}>
                    <View style={[styles.liveDot, playing && styles.liveDotActive]} />
                    <Text style={styles.liveText}>SYNCED</Text>
                  </View>

                  <TouchableOpacity
                    onPress={handleUnloadVideo}
                    style={styles.unloadBtn}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="trash-outline" size={16} color="#ef4444" />
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ) : (
            /* Empty Screen Placeholder */
            <View style={styles.emptyScreen}>
              <View style={styles.emptyIconRing}>
                <Ionicons name="film-outline" size={42} color={COLORS.blue} />
              </View>
              <Text style={styles.emptyTitle}>NO MEDIA LOADED</Text>
              <Text style={styles.emptySubtitle}>
                Paste a YouTube or video URL below to stream and watch synchronously with everyone in this room.
              </Text>
            </View>
          )}

          {/* URL Input Form */}
          <View style={styles.inputCard}>
            <Text style={styles.inputLabel}>
              {url ? 'CHANGE VIDEO STREAM' : 'LOAD VIDEO STREAM'}
            </Text>
            <View style={styles.inputContainer}>
              <Ionicons
                name="logo-youtube"
                size={18}
                color={COLORS.blue}
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.urlInput}
                value={inputUrl}
                onChangeText={setInputUrl}
                placeholder="https://youtube.com/watch?v=... or direct MP4"
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
              />
              {inputUrl.length > 0 && (
                <TouchableOpacity onPress={() => setInputUrl('')} style={styles.clearBtn}>
                  <Ionicons name="close-circle" size={16} color={COLORS.textMuted} />
                </TouchableOpacity>
              )}
            </View>

            <TouchableOpacity
              onPress={handleLoadUrl}
              disabled={!inputUrl.trim()}
              style={[styles.loadBtn, !inputUrl.trim() && styles.loadBtnDisabled]}
              activeOpacity={0.8}
            >
              <LinearGradient
                colors={inputUrl.trim() ? ['#3b82f6', '#1d4ed8'] : ['#1e293b', '#0f172a']}
                style={styles.loadBtnGradient}
              >
                <Ionicons name="cloud-upload-outline" size={18} color="#FFFFFF" />
                <Text style={styles.loadBtnText}>LOAD STREAM</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>

          {/* Quick Helper Note */}
          <View style={styles.hintBox}>
            <Ionicons name="information-circle-outline" size={16} color={COLORS.textMuted} />
            <Text style={styles.hintText}>
              Play, pause, and scrubber positions automatically reflect across all room members in real-time.
            </Text>
          </View>
        </ScrollView>

        <ConfirmModal
          visible={syncNotice}
          onClose={() => setSyncNotice(false)}
          onConfirm={() => setSyncNotice(false)}
          title="STREAM SYNCHRONIZED"
          message="Video URL broadcasted. Playback will sync across all active browsers and phones."
          confirmText="OK"
          cancelText=""
          confirmVariant="blue"
          icon="play-circle"
        />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#030712',
  },
  ambientGlow: {
    position: 'absolute',
    top: -80,
    right: -80,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(59, 130, 246, 0.12)',
  },
  appBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 54,
    paddingBottom: 16,
    paddingHorizontal: 20,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderBottomWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  appBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  appBarTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#f8fafc',
    letterSpacing: 1.2,
  },
  appBarSubtitle: {
    fontSize: 10,
    color: '#64748b',
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 40,
  },
  videoPlayerCard: {
    backgroundColor: '#0a0d14',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.35)',
    overflow: 'hidden',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 8,
  },
  videoFrame: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#000000',
    position: 'relative',
  },
  webView: {
    flex: 1,
    backgroundColor: '#000000',
  },
  videoLoaderOverlay: {
    position: 'absolute',
    inset: 0,
    backgroundColor: 'rgba(0,0,0,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  videoLoaderText: {
    fontSize: 11,
    fontFamily: 'monospace',
    fontWeight: '700',
    color: '#38bdf8',
    letterSpacing: 1,
  },
  controlsContainer: {
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  progressBarTrack: {
    height: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 3,
    position: 'relative',
    marginBottom: 14,
    justifyContent: 'center',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#3b82f6',
    borderRadius: 3,
  },
  progressBarThumb: {
    position: 'absolute',
    top: -4,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#ffffff',
    shadowColor: '#3b82f6',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
  },
  mediaControlBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  playToggleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#3b82f6',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#3b82f6',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 3,
  },
  timeInfo: {
    flex: 1,
    marginLeft: 14,
  },
  timeText: {
    fontSize: 13,
    fontFamily: 'monospace',
    fontWeight: '700',
    color: '#f8fafc',
  },
  timeMuted: {
    color: '#64748b',
    fontWeight: 'normal',
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: 'rgba(34, 197, 94, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.3)',
    marginRight: 10,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#64748b',
  },
  liveDotActive: {
    backgroundColor: '#22c55e',
  },
  liveText: {
    fontSize: 10,
    fontFamily: 'monospace',
    fontWeight: '700',
    color: '#22c55e',
    letterSpacing: 0.8,
  },
  unloadBtn: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.25)',
  },
  emptyScreen: {
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 44,
    paddingHorizontal: 24,
    marginBottom: 20,
  },
  emptyIconRing: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(59, 130, 246, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#f8fafc',
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 12,
    color: '#94a3b8',
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 280,
  },
  inputCard: {
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    padding: 16,
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 11,
    fontFamily: 'monospace',
    fontWeight: '700',
    color: '#94a3b8',
    letterSpacing: 0.8,
    marginBottom: 12,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(3, 7, 18, 0.8)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  inputIcon: {
    marginRight: 8,
  },
  urlInput: {
    flex: 1,
    height: 44,
    color: '#f8fafc',
    fontSize: 13,
    fontFamily: 'monospace',
  },
  clearBtn: {
    padding: 4,
  },
  loadBtn: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  loadBtnDisabled: {
    opacity: 0.5,
  },
  loadBtnGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
  },
  loadBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: 1,
  },
  hintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 6,
  },
  hintText: {
    fontSize: 12,
    color: '#64748b',
    flex: 1,
    lineHeight: 16,
  },
});
