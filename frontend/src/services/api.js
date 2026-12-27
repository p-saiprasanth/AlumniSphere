import axios from 'axios';

let inMemoryAccessToken = null;
let inMemoryCsrfToken = null;
let refreshPromise = null;
let onAuthUpdated = null;
let onAuthCleared = null;

export const setAccessToken = (token) => {
  inMemoryAccessToken = token || null;
};

export const getAccessToken = () => inMemoryAccessToken;

export const setCsrfToken = (token) => {
  inMemoryCsrfToken = token || null;
};

export const clearLegacyStoredTokens = () => {
  try {
    localStorage.removeItem('token');
    sessionStorage.removeItem('token');
  } catch {
    // Ignore storage errors in restricted environments
  }
};

export const registerAuthCallbacks = ({ onUpdated, onCleared }) => {
  onAuthUpdated = onUpdated || null;
  onAuthCleared = onCleared || null;
};

const readCookie = (name) => {
  try {
    const match = document.cookie
      .split('; ')
      .find((row) => row.startsWith(`${name}=`));
    return match ? decodeURIComponent(match.split('=').slice(1).join('=')) : null;
  } catch {
    return null;
  }
};

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'AlumniSphere',
  },
  withCredentials: true,
});

// Attach in-memory access token & CSRF header (never reads JWTs from localStorage/sessionStorage)
api.interceptors.request.use(
  (config) => {
    if (inMemoryAccessToken) {
      config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
    }
    const csrf = inMemoryCsrfToken || readCookie('as_csrf');
    if (csrf) {
      config.headers['X-CSRF-Token'] = csrf;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

const AUTH_NO_REFRESH_PATHS = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const doRefreshRequest = async (attempt = 0) => {
  try {
    const response = await api.post('/auth/refresh', {});
    return response;
  } catch (err) {
    // Handle concurrent multi-tab refresh race gracefully with one short jittered retry
    if (
      attempt === 0 &&
      err.response?.status === 409 &&
      err.response?.data?.code === 'REFRESH_RACE'
    ) {
      await sleep(150 + Math.floor(Math.random() * 150));
      return doRefreshRequest(1);
    }
    throw err;
  }
};

export const refreshSession = async () => {
  if (!refreshPromise) {
    refreshPromise = doRefreshRequest(0)
      .then((response) => {
        const { accessToken, token, csrfToken, user } = response.data || {};
        const nextToken = accessToken || token || null;
        setAccessToken(nextToken);
        if (csrfToken) setCsrfToken(csrfToken);
        if (nextToken && onAuthUpdated) {
          onAuthUpdated({ token: nextToken, user });
        }
        return response.data;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
};

// Single-flight refresh interceptor for expired short-lived access tokens
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config || {};
    const status = error.response?.status;
    const reqUrl = String(originalRequest.url || '');
    const skipRefresh = AUTH_NO_REFRESH_PATHS.some((p) => reqUrl.includes(p));

    if (status === 401 && !skipRefresh && !originalRequest._retry && inMemoryAccessToken) {
      originalRequest._retry = true;
      try {
        const refreshed = await refreshSession();
        const nextToken = refreshed?.accessToken || refreshed?.token;
        if (nextToken) {
          originalRequest.headers = originalRequest.headers || {};
          originalRequest.headers.Authorization = `Bearer ${nextToken}`;
          return api(originalRequest);
        }
      } catch {
        setAccessToken(null);
        setCsrfToken(null);
        clearLegacyStoredTokens();
        if (onAuthCleared) onAuthCleared();
        const publicPaths = ['/login', '/', '/register'];
        if (!publicPaths.includes(window.location.pathname)) {
          window.location.href = '/login';
        }
      }
    }

    const message = error.response?.data?.message || 'Something went wrong';
    return Promise.reject({ ...error, message });
  }
);

export default api;
