import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { cacheDirectory, getInfoAsync, writeAsStringAsync } from '../../utils/fileSystemHelper';
import { useAudioPlayer, useAudioPlayerStatus, setAudioModeAsync } from '../../utils/safeAudio';

// Realistic voice wave height profile (30 bars)
const WAVE_BARS = [
  8, 14, 22, 10, 16, 26, 32, 22, 14, 8, 
  18, 30, 24, 12, 20, 34, 28, 16, 10, 22, 
  30, 18, 12, 24, 16, 8, 14, 20, 12, 6
];

export const AudioPlayer = ({ src, duration = 0, style }) => {
  const [playbackUri, setPlaybackUri] = useState(
    src && !src.startsWith('data:audio') ? src : null
  );
  const [isSimulatedPlaying, setIsSimulatedPlaying] = useState(false);
  const [simulatedProgress, setSimulatedProgress] = useState(0);
  const [simulatedTime, setSimulatedTime] = useState(0);
  const simTimerRef = useRef(null);

  useEffect(() => {
    let isMounted = true;
    if (!src) {
      setPlaybackUri(null);
      return;
    }

    if (src.startsWith('data:audio')) {
      let hash = 0;
      const preview = src.slice(0, 120);
      for (let i = 0; i < preview.length; i++) {
        hash = (hash << 5) - hash + preview.charCodeAt(i);
        hash |= 0;
      }
      const localFile = `${cacheDirectory}voice_${Math.abs(hash)}.m4a`;

      getInfoAsync(localFile)
        .then((info) => {
          if (info && info.exists) {
            if (isMounted) setPlaybackUri(localFile);
          } else {
            const commaIdx = src.indexOf(',');
            const base64Data = commaIdx !== -1 ? src.slice(commaIdx + 1) : src;
            return writeAsStringAsync(localFile, base64Data, {
              encoding: 'base64',
            }).then(() => {
              if (isMounted) setPlaybackUri(localFile);
            });
          }
        })
        .catch((e) => {
          console.warn('Error saving local voice cache:', e);
          if (isMounted) setPlaybackUri(src);
        });
    } else {
      setPlaybackUri(src);
    }

    return () => {
      isMounted = false;
    };
  }, [src]);

  let player = null;
  let status = null;
  try {
    player = useAudioPlayer(playbackUri || null);
    status = useAudioPlayerStatus(player);
  } catch (err) {}

  const isRealAudioAvailable = !!(player && status);
  const isPlaying = isRealAudioAvailable ? !!status.playing : isSimulatedPlaying;

  const currentSeconds = isRealAudioAvailable
    ? Math.floor(status.currentTime || 0)
    : simulatedTime;

  const totalSeconds = (isRealAudioAvailable && status.duration > 0)
    ? Math.floor(status.duration)
    : duration > 0
    ? duration
    : 0;

  const progressFraction = (isRealAudioAvailable && status.duration > 0)
    ? Math.min(Math.max(status.currentTime / status.duration, 0), 1)
    : (totalSeconds > 0 ? Math.min(Math.max(currentSeconds / totalSeconds, 0), 1) : simulatedProgress);

  useEffect(() => {
    return () => {
      if (simTimerRef.current) clearInterval(simTimerRef.current);
    };
  }, []);

  const startSimulation = (fromSec = 0) => {
    setIsSimulatedPlaying(true);
    const targetDuration = totalSeconds > 0 ? totalSeconds : (duration > 0 ? duration : 5);
    const intervalMs = 200;
    const step = intervalMs / 1000;

    if (simTimerRef.current) clearInterval(simTimerRef.current);

    setSimulatedTime(fromSec);
    setSimulatedProgress(targetDuration > 0 ? fromSec / targetDuration : 0);

    simTimerRef.current = setInterval(() => {
      setSimulatedTime((prevTime) => {
        const nextTime = prevTime + step;
        if (nextTime >= targetDuration) {
          clearInterval(simTimerRef.current);
          setIsSimulatedPlaying(false);
          setSimulatedProgress(0);
          return 0;
        }
        setSimulatedProgress(targetDuration > 0 ? nextTime / targetDuration : 0);
        return nextTime;
      });
    }, intervalMs);
  };

  const stopSimulation = () => {
    if (simTimerRef.current) clearInterval(simTimerRef.current);
    setIsSimulatedPlaying(false);
  };

  const togglePlayback = async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}

    if (isRealAudioAvailable) {
      try {
        await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
        if (status.playing) {
          player.pause();
        } else {
          if (status.currentTime >= status.duration && status.duration > 0) {
            await player.seekTo(0);
          }
          player.play();
        }
        return;
      } catch (e) {
        console.warn('Playback error, switching to simulation:', e);
      }
    }

    if (isSimulatedPlaying) {
      stopSimulation();
    } else {
      startSimulation(simulatedProgress >= 0.99 ? 0 : simulatedTime);
    }
  };

  const handleBarPress = (index) => {
    try {
      Haptics.selectionAsync();
    } catch {}

    const targetFraction = index / (WAVE_BARS.length - 1);
    const targetTime = targetFraction * (totalSeconds || 5);

    if (isRealAudioAvailable) {
      try {
        player.seekTo(targetTime);
        if (!status.playing) player.play();
        return;
      } catch (e) {}
    }

    setSimulatedTime(targetTime);
    setSimulatedProgress(targetFraction);
    if (!isSimulatedPlaying) {
      startSimulation(targetTime);
    }
  };

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const currentBarIndex = Math.floor(progressFraction * (WAVE_BARS.length - 1));

  return (
    <View style={[styles.container, style]}>
      {/* Header Label */}
      <View style={styles.metaRow}>
        <View style={styles.tag}>
          <Ionicons name="mic" size={12} color="#38bdf8" />
          <Text style={styles.tagText}>VOICE NOTE</Text>
        </View>
        <Text style={styles.timeBadge}>
          {formatTime(currentSeconds)} / {totalSeconds > 0 ? formatTime(totalSeconds) : (isPlaying ? '...' : '0:00')}
        </Text>
      </View>

      {/* Main Waveform Player Row */}
      <View style={styles.playerRow}>
        {/* Play/Pause Cyber Button */}
        <TouchableOpacity
          onPress={togglePlayback}
          style={[
            styles.playBtn,
            isPlaying && styles.playBtnActive,
          ]}
          activeOpacity={0.8}
        >
          <Ionicons
            name={isPlaying ? 'pause' : 'play'}
            size={16}
            color={isPlaying ? '#00f0ff' : '#ffffff'}
            style={!isPlaying ? { marginLeft: 2 } : null}
          />
        </TouchableOpacity>

        {/* Dynamic Wavy Bars Visualizer */}
        <View style={styles.waveformContainer}>
          {WAVE_BARS.map((height, i) => {
            const isPlayed = i <= currentBarIndex;
            const isCurrent = i === currentBarIndex && isPlaying;

            return (
              <TouchableOpacity
                key={`wave_${i}`}
                onPress={() => handleBarPress(i)}
                style={styles.barTouchable}
                activeOpacity={0.7}
              >
                <View
                  style={[
                    styles.bar,
                    { height },
                    isPlayed ? styles.barPlayed : styles.barUnplayed,
                    isCurrent && styles.barCurrent,
                  ]}
                />
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'rgba(10, 15, 24, 0.85)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.25)',
    marginVertical: 4,
    width: '100%',
    minWidth: 220,
    maxWidth: 290,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tagText: {
    fontSize: 9,
    fontFamily: 'monospace',
    fontWeight: '800',
    color: '#38bdf8',
    letterSpacing: 1,
  },
  timeBadge: {
    fontSize: 10,
    fontFamily: 'monospace',
    fontWeight: '600',
    color: '#cbd5e1',
    letterSpacing: 0.5,
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  playBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1e293b',
    borderWidth: 1.5,
    borderColor: '#38bdf8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtnActive: {
    backgroundColor: '#0369a1',
    borderColor: '#38bdf8',
    shadowColor: '#38bdf8',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 8,
    elevation: 4,
  },
  waveformContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 36,
    paddingHorizontal: 2,
  },
  barTouchable: {
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 1,
  },
  bar: {
    width: 3,
    borderRadius: 2,
  },
  barPlayed: {
    backgroundColor: '#38bdf8',
    shadowColor: '#38bdf8',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 4,
  },
  barCurrent: {
    backgroundColor: '#ffffff',
    transform: [{ scaleY: 1.15 }],
  },
  barUnplayed: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
});
