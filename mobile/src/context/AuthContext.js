import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, getServerUrl, setServerUrl, initServerUrl } from '../services/api';

const AuthContext = createContext(null);

const STORAGE_KEYS = {
  USER: '@bro_user',
  TOKEN: '@bro_token',
  ROOM: '@bro_room',
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [activeRoomCode, setActiveRoomCode] = useState(null);
  const [serverUrlState, setServerUrlState] = useState(getServerUrl());
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const bootstrap = async () => {
      try {
        const loadedUrl = await initServerUrl();
        setServerUrlState(loadedUrl);

        const [savedUser, savedToken, savedRoom] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.USER),
          AsyncStorage.getItem(STORAGE_KEYS.TOKEN),
          AsyncStorage.getItem(STORAGE_KEYS.ROOM),
        ]);

        if (savedUser && savedToken) {
          const parsedUser = JSON.parse(savedUser);
          setUser(parsedUser);
          setToken(savedToken);
          if (savedRoom) {
            setActiveRoomCode(savedRoom);
          }
        }
      } catch (err) {
        console.warn('Auth bootstrapping error:', err);
      } finally {
        setIsLoading(false);
      }
    };

    bootstrap();
  }, []);

  const login = async (username, password) => {
    const res = await api.login(username, password);
    setUser(res.user);
    setToken(res.token);
    await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(res.user));
    await AsyncStorage.setItem(STORAGE_KEYS.TOKEN, res.token);
    return res;
  };

  const register = async (username, password) => {
    const res = await api.register(username, password);
    setUser(res.user);
    setToken(res.token);
    await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(res.user));
    await AsyncStorage.setItem(STORAGE_KEYS.TOKEN, res.token);
    return res;
  };

  const logout = async () => {
    setUser(null);
    setToken(null);
    setActiveRoomCode(null);
    await Promise.all([
      AsyncStorage.removeItem(STORAGE_KEYS.USER),
      AsyncStorage.removeItem(STORAGE_KEYS.TOKEN),
      AsyncStorage.removeItem(STORAGE_KEYS.ROOM),
    ]);
  };

  const joinRoom = async (roomCode) => {
    const upperCode = roomCode.trim().toUpperCase();
    setActiveRoomCode(upperCode);
    await AsyncStorage.setItem(STORAGE_KEYS.ROOM, upperCode);
  };

  const exitRoom = async () => {
    setActiveRoomCode(null);
    await AsyncStorage.removeItem(STORAGE_KEYS.ROOM);
  };

  const changeServerUrl = async (newUrl) => {
    await setServerUrl(newUrl);
    setServerUrlState(getServerUrl());
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        activeRoomCode,
        serverUrl: serverUrlState,
        isLoading,
        login,
        register,
        logout,
        joinRoom,
        exitRoom,
        changeServerUrl,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

