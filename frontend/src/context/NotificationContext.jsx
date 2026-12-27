import { useState, useEffect, useCallback } from 'react';
import {
  getNotifications as fetchNotificationsApi,
  markAsRead as markAsReadApi,
  markAllRead as markAllReadApi,
} from '../services/notificationService';
import { NotificationContext, useAuth } from './contexts';

export const NotificationProvider = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const userId = user?.id || user?._id || null;

  const refreshNotifications = useCallback(async ({ showLoading = false } = {}) => {
    if (!isAuthenticated || !userId) return;
    if (showLoading) setLoading(true);
    try {
      const { data } = await fetchNotificationsApi();
      const list = Array.isArray(data.notifications) ? data.notifications : [];
      setNotifications(list);
      setUnreadCount(typeof data.unreadCount === 'number' ? data.unreadCount : list.filter((n) => !n.read).length);
    } catch (err) {
      console.error('Failed to fetch notifications:', err);
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [isAuthenticated, userId]);

  useEffect(() => {
    if (!isAuthenticated || !userId) return undefined;

    let cancelled = false;
    const loadInitial = async () => {
      try {
        const { data } = await fetchNotificationsApi();
        if (cancelled) return;
        const list = Array.isArray(data.notifications) ? data.notifications : [];
        setNotifications(list);
        setUnreadCount(typeof data.unreadCount === 'number' ? data.unreadCount : list.filter((n) => !n.read).length);
      } catch (err) {
        console.error('Failed to fetch notifications:', err);
      }
    };

    loadInitial();
    const interval = setInterval(() => {
      if (!document.hidden) {
        refreshNotifications();
      }
    }, 30000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [isAuthenticated, userId, refreshNotifications]);

  const markAsRead = useCallback(async (id) => {
    const target = notifications.find((n) => n._id === id);
    if (!target || target.read) return;

    // Optimistic update so Navbar badge and page update immediately
    setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)));
    setUnreadCount((prev) => Math.max(0, prev - 1));

    try {
      await markAsReadApi(id);
    } catch (err) {
      // Revert on failure
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, read: false } : n)));
      setUnreadCount((prev) => prev + 1);
      throw err;
    }
  }, [notifications]);

  const markAllAsRead = useCallback(async () => {
    const prevList = notifications;
    const prevCount = unreadCount;

    // Optimistic update
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);

    try {
      await markAllReadApi();
    } catch (err) {
      // Revert on failure
      setNotifications(prevList);
      setUnreadCount(prevCount);
      throw err;
    }
  }, [notifications, unreadCount]);

  const activeNotifications = isAuthenticated && userId ? notifications : [];
  const activeUnreadCount = isAuthenticated && userId ? unreadCount : 0;

  return (
    <NotificationContext.Provider
      value={{
        notifications: activeNotifications,
        unreadCount: activeUnreadCount,
        loading,
        refreshNotifications,
        markAsRead,
        markAllAsRead,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};
