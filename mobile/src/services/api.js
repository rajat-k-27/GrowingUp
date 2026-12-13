import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

const STORAGE_KEY_SERVER_URL = '@bro_server_url';

// Smart auto-detection of host machine IP
export const getDefaultServerUrl = () => {
  // 1. In Expo Go / dev clients, hostUri gives "<Computer-LAN-IP>:<Metro-Port>" (e.g. "192.168.1.39:8081")
  const hostUri =
    Constants.expoConfig?.hostUri ||
    Constants.manifest?.debuggerHost ||
    Constants.manifest2?.extra?.expoGo?.debuggerHost;

  if (hostUri && typeof hostUri === 'string') {
    const ip = hostUri.split(':')[0];
    if (ip && ip !== 'localhost' && ip !== '127.0.0.1') {
      return `http://${ip}:5000`;
    }
  }

  // 2. If running inside Android Emulator
  if (Platform.OS === 'android' && !Constants.isDevice) {
    return 'http://10.0.2.2:5000';
  }

  // 3. Fallback to detected LAN IP
  return 'http://192.168.1.39:5000';
};

let currentServerUrl = getDefaultServerUrl();

// Initialize server URL from storage
export const initServerUrl = async () => {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY_SERVER_URL);
    if (saved) {
      currentServerUrl = saved.trim().replace(/\/+$/, '');
    } else {
      currentServerUrl = getDefaultServerUrl();
    }
  } catch (e) {
    console.warn('Failed to load server URL from storage', e);
  }
  return currentServerUrl;
};

export const getServerUrl = () => currentServerUrl;

export const setServerUrl = async (url) => {
  if (!url) return;
  const cleanUrl = url.trim().replace(/\/+$/, '');
  currentServerUrl = cleanUrl;
  await AsyncStorage.setItem(STORAGE_KEY_SERVER_URL, cleanUrl);
};

// Generic fetch wrapper with timeout
const request = async (endpoint, options = {}) => {
  const url = `${currentServerUrl}${endpoint}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 20000); // 20-second timeout

  try {
    const response = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || `Server returned error (${response.status})`);
    }
    return data;
  } catch (error) {
    clearTimeout(timeoutId);
    if (error.name === 'AbortError' || error.message?.includes('aborted') || error.message?.includes('cancelled')) {
      throw new Error(
        `Connection timed out (${currentServerUrl}). Tap the SERVER banner at the top to verify your IP.`
      );
    }
    if (error.message?.includes('Network request failed')) {
      throw new Error(
        `Cannot reach backend at ${currentServerUrl}. Make sure your phone and computer are on the same Wi-Fi!`
      );
    }
    throw error;
  }
};

export const api = {
  login: (username, password) =>
    request('/api/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  register: (username, password) =>
    request('/api/register', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  getMe: (token) =>
    request('/api/me', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    }),

  getUserRooms: (username) => request(`/api/users/${encodeURIComponent(username)}/rooms`),

  addRoom: (username, roomCode, roomName) =>
    request(`/api/users/${encodeURIComponent(username)}/rooms`, {
      method: 'POST',
      body: JSON.stringify({ roomCode, roomName }),
    }),

  getActivities: (roomCode) => request(`/api/rooms/${encodeURIComponent(roomCode)}/activities`),

  getChats: (roomCode) => request(`/api/rooms/${encodeURIComponent(roomCode)}/chats`),

  getSecrets: (roomCode, pin) =>
    request(`/api/rooms/${encodeURIComponent(roomCode)}/secrets?pin=${encodeURIComponent(pin)}`),

  getAchievements: (roomCode) => request(`/api/rooms/${encodeURIComponent(roomCode)}/achievements`),

  getMemories: (roomCode) => request(`/api/rooms/${encodeURIComponent(roomCode)}/memories`),
};
