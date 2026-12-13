// Safe Audio wrapper for Expo Go & Native clients
// Gracefully handles cases where native audio modules are unavailable

let ExpoAudio = null;
try {
  ExpoAudio = require('expo-audio');
} catch (error) {
  console.warn('[SafeAudio] Native audio not available in this runtime:', error?.message);
}

export const isNativeAudioAvailable = !!(
  ExpoAudio &&
  ExpoAudio.AudioModule &&
  ExpoAudio.useAudioPlayer
);

export const requestRecordingPermissionsAsync =
  ExpoAudio?.requestRecordingPermissionsAsync ||
  ExpoAudio?.AudioModule?.requestRecordingPermissionsAsync ||
  (async () => ({ status: 'granted', granted: true }));

export const AudioModule = ExpoAudio?.AudioModule || {
  requestRecordingPermissionsAsync,
};

export const RecordingPresets = ExpoAudio?.RecordingPresets || {
  HIGH_QUALITY: {},
  LOW_QUALITY: {},
};

export const setAudioModeAsync =
  ExpoAudio?.setAudioModeAsync ||
  ExpoAudio?.AudioModule?.setAudioModeAsync ||
  (async () => {});

export const createAudioPlayer =
  ExpoAudio?.createAudioPlayer ||
  (() => null);

export const useAudioPlayer = isNativeAudioAvailable
  ? ExpoAudio.useAudioPlayer
  : () => null;

export const useAudioPlayerStatus = isNativeAudioAvailable
  ? ExpoAudio.useAudioPlayerStatus
  : () => null;

export const useAudioRecorder = isNativeAudioAvailable
  ? ExpoAudio.useAudioRecorder
  : () => null;

