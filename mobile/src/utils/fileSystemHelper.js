// FileSystem compatibility helper for Expo SDK 54-58+
// Uses 'expo-file-system/legacy' to bypass deprecation runtime warnings/errors on getInfoAsync/readAsStringAsync

let LegacyFS = null;
try {
  LegacyFS = require('expo-file-system/legacy');
} catch (e) {
  try {
    LegacyFS = require('expo-file-system');
  } catch {}
}

export const FileSystem = LegacyFS || {};
export const cacheDirectory = LegacyFS?.cacheDirectory || '';
export const documentDirectory = LegacyFS?.documentDirectory || '';

export const getInfoAsync = async (fileUri, options) => {
  if (LegacyFS?.getInfoAsync) {
    return LegacyFS.getInfoAsync(fileUri, options);
  }
  return { exists: false, isDirectory: false };
};

export const readAsStringAsync = async (fileUri, options) => {
  if (LegacyFS?.readAsStringAsync) {
    return LegacyFS.readAsStringAsync(fileUri, options);
  }
  return '';
};

export const writeAsStringAsync = async (fileUri, contents, options) => {
  if (LegacyFS?.writeAsStringAsync) {
    return LegacyFS.writeAsStringAsync(fileUri, contents, options);
  }
};

export const deleteAsync = async (fileUri, options) => {
  if (LegacyFS?.deleteAsync) {
    return LegacyFS.deleteAsync(fileUri, options);
  }
};

