import { useState, useEffect, useCallback } from 'react';
import api, {
  setAccessToken,
  setCsrfToken,
  clearLegacyStoredTokens,
  registerAuthCallbacks,
  refreshSession,
} from '../services/api';
import toast from 'react-hot-toast';
import { AuthContext } from './contexts';

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearSessionState = useCallback(() => {
    setAccessToken(null);
    setCsrfToken(null);
    clearLegacyStoredTokens();
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    registerAuthCallbacks({
      onUpdated: ({ token: nextToken, user: nextUser }) => {
        if (nextToken) setToken(nextToken);
        if (nextUser) setUser(nextUser);
      },
      onCleared: clearSessionState,
    });
    return () => registerAuthCallbacks({ onUpdated: null, onCleared: null });
  }, [clearSessionState]);

  // On boot, remove any legacy localStorage/sessionStorage tokens and hydrate from HttpOnly refresh cookie
  useEffect(() => {
    let cancelled = false;
    clearLegacyStoredTokens();

    (async () => {
      try {
        const data = await refreshSession();
        if (cancelled) return;
        const nextToken = data?.accessToken || data?.token || null;
        if (nextToken && data?.user) {
          setAccessToken(nextToken);
          if (data.csrfToken) setCsrfToken(data.csrfToken);
          setToken(nextToken);
          setUser(data.user);
        } else {
          clearSessionState();
        }
      } catch {
        if (!cancelled) clearSessionState();
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [clearSessionState]);

  const login = async (email, password, rememberMe = true, turnstileToken = '') => {
    const payload = { email, password, rememberMe };
    if (turnstileToken) payload.turnstileToken = turnstileToken;
    const { data } = await api.post('/auth/login', payload);
    const nextToken = data.accessToken || data.token;
    clearLegacyStoredTokens();
    setAccessToken(nextToken);
    if (data.csrfToken) setCsrfToken(data.csrfToken);
    setToken(nextToken);
    setUser(data.user);
    toast.success(`Welcome back, ${data.user.name}!`);
    return data;
  };

  const register = async (userData) => {
    const { data } = await api.post('/auth/register', userData);
    const nextToken = data.accessToken || data.token;
    clearLegacyStoredTokens();
    setAccessToken(nextToken);
    if (data.csrfToken) setCsrfToken(data.csrfToken);
    setToken(nextToken);
    setUser(data.user);
    toast.success('Account created successfully!');
    return data;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout', {});
    } catch {
      // Clear local state regardless of network failure
    } finally {
      clearSessionState();
    }
  };

  const logoutAll = async () => {
    try {
      await api.post('/auth/logout-all', {});
      toast.success('Signed out from all devices.');
    } finally {
      clearSessionState();
    }
  };

  const changePassword = async (currentPassword, newPassword) => {
    const { data } = await api.put('/auth/change-password', { currentPassword, newPassword });
    const nextToken = data.accessToken || data.token;
    if (nextToken) {
      setAccessToken(nextToken);
      setToken(nextToken);
    }
    if (data.csrfToken) setCsrfToken(data.csrfToken);
    toast.success(data.message || 'Password updated successfully!');
    return data;
  };

  const updateUser = (updatedUser) => {
    setUser((prev) => ({ ...prev, ...updatedUser }));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        login,
        register,
        logout,
        logoutAll,
        changePassword,
        updateUser,
        isAuthenticated: !!user,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
