import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

export const SocketProvider = ({ children }) => {
  const { user, token, activeRoomCode, serverUrl } = useAuth();
  const socketRef = useRef(null);
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [roomUsers, setRoomUsers] = useState([]);
  const [roomMembers, setRoomMembers] = useState([]);

  useEffect(() => {
    // If not logged in or no serverUrl, disconnect any existing socket
    if (!token || !serverUrl) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
        setSocket(null);
        setIsConnected(false);
      }
      return;
    }

    console.log(`[Socket] Connecting to ${serverUrl} with token...`);

    const socketInstance = io(serverUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 30000,
    });

    socketInstance.on('connect', () => {
      console.log('[Socket] Connected, ID:', socketInstance.id);
      setIsConnected(true);

      // If already in a room, re-join
      if (activeRoomCode && user?.username) {
        socketInstance.emit('joinRoom', {
          username: user.username,
          roomCode: activeRoomCode,
        });
      }
    });

    socketInstance.on('disconnect', (reason) => {
      console.log('[Socket] Disconnected:', reason);
      setIsConnected(false);
    });

    socketInstance.on('connect_error', (err) => {
      console.warn('[Socket] Connect error:', err.message);
      setIsConnected(false);
    });

    socketInstance.on('roomUsers', (users) => {
      setRoomUsers(Array.isArray(users) ? users : []);
    });

    socketInstance.on('roomMembers', (members) => {
      setRoomMembers(Array.isArray(members) ? members : []);
    });

    socketInstance.on('userLeft', (data) => {
      if (data && data.username) {
        const leftUser = data.username.trim().toLowerCase();
        setRoomUsers((prev) => prev.filter((u) => u && u.trim().toLowerCase() !== leftUser));
      }
    });

    socketRef.current = socketInstance;
    setSocket(socketInstance);

    return () => {
      socketInstance.disconnect();
      socketRef.current = null;
    };
  }, [token, serverUrl]);

  // Handle activeRoomCode changes
  useEffect(() => {
    if (!socket || !isConnected || !user?.username) return;

    if (activeRoomCode) {
      console.log(`[Socket] Joining room: ${activeRoomCode}`);
      socket.emit('joinRoom', {
        username: user.username,
        roomCode: activeRoomCode,
      });
      socket.emit('getRoomUsers', activeRoomCode);
      socket.emit('getRoomMembers', activeRoomCode);
    } else {
      socket.emit('leaveRoom', { username: user?.username });
      setRoomUsers([]);
      setRoomMembers([]);
    }
  }, [socket, isConnected, activeRoomCode, user?.username]);

  return (
    <SocketContext.Provider
      value={{
        socket,
        isConnected,
        roomUsers,
        roomMembers,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};

