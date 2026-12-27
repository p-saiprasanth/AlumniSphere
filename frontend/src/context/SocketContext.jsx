import { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { SocketContext, useAuth } from './contexts';

export const SocketProvider = ({ children }) => {
  const { token, isAuthenticated } = useAuth();
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState([]);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      return undefined;
    }

    // Infer socket URL from VITE_SOCKET_URL or VITE_API_URL (fallback only in local dev)
    let socketUrl = import.meta.env.VITE_SOCKET_URL;
    if (!socketUrl) {
      const apiUrl = import.meta.env.VITE_API_URL;
      if (apiUrl && apiUrl.startsWith('http')) {
        socketUrl = apiUrl.replace(/\/api\/?$/, '');
      } else {
        socketUrl = 'http://localhost:5000';
      }
    }

    const newSocket = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
    });

    const handleConnect = () => {
      setSocket(newSocket);
      setIsConnected(true);
      setReconnecting(false);
    };

    const handleDisconnect = () => {
      setIsConnected(false);
    };

    const handleReconnectAttempt = () => {
      setReconnecting(true);
    };

    const handleReconnect = () => {
      setSocket(newSocket);
      setIsConnected(true);
      setReconnecting(false);
    };

    const handleOnlineUsers = (users) => {
      setOnlineUsers(Array.isArray(users) ? users : []);
    };

    const handleConnectError = (err) => {
      setIsConnected(false);
      setReconnecting(true);
      console.warn('Socket connection info:', err.message);
    };

    // Proactively attempt reconnect when the browser regains connectivity
    const handleBrowserOnline = () => {
      if (!newSocket.connected) {
        setReconnecting(true);
        newSocket.connect();
      }
    };

    const handleBrowserOffline = () => {
      setIsConnected(false);
    };

    newSocket.on('connect', handleConnect);
    newSocket.on('disconnect', handleDisconnect);
    newSocket.on('onlineUsers', handleOnlineUsers);
    newSocket.on('connect_error', handleConnectError);
    newSocket.io.on('reconnect_attempt', handleReconnectAttempt);
    newSocket.io.on('reconnect', handleReconnect);
    window.addEventListener('online', handleBrowserOnline);
    window.addEventListener('offline', handleBrowserOffline);

    return () => {
      window.removeEventListener('online', handleBrowserOnline);
      window.removeEventListener('offline', handleBrowserOffline);
      newSocket.io.off('reconnect_attempt', handleReconnectAttempt);
      newSocket.io.off('reconnect', handleReconnect);
      newSocket.off('connect', handleConnect);
      newSocket.off('disconnect', handleDisconnect);
      newSocket.off('onlineUsers', handleOnlineUsers);
      newSocket.off('connect_error', handleConnectError);
      newSocket.disconnect();
      setSocket(null);
      setIsConnected(false);
      setReconnecting(false);
      setOnlineUsers([]);
    };
  }, [isAuthenticated, token]);

  const activeSocket = isAuthenticated && token ? socket : null;
  const activeConnected = isAuthenticated && token ? isConnected : false;
  const activeReconnecting = isAuthenticated && token ? reconnecting : false;
  const activeOnlineUsers = isAuthenticated && token ? onlineUsers : [];

  return (
    <SocketContext.Provider
      value={{
        socket: activeSocket,
        isConnected: activeConnected,
        reconnecting: activeReconnecting,
        onlineUsers: activeOnlineUsers,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
};
