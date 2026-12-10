import {
  getSessionValue,
  setSessionValue,
  removeSessionValue,
  clearPersistedSession
} from './sessionStorage';

export const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'https://webchat-9vqr.onrender.com';
export const API_URL = import.meta.env.VITE_API_URL || 'https://webchat-9vqr.onrender.com/api';

export const getAuthToken = () => {
  return getSessionValue('chat_token');
};

export const setAuthToken = (token) => {
  setSessionValue('chat_token', token);
};

export const removeAuthToken = () => {
  removeSessionValue('chat_token');
};

export const isValidAuthToken = (rawToken) => {
  try {
    const token = rawToken !== undefined ? rawToken : getAuthToken();
    if (!token || typeof token !== 'string') return false;
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(atob(padded));
    if (!payload || typeof payload !== 'object') return false;
    if (typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()) return false;
    return true;
  } catch {
    return false;
  }
};

export const logoutAuthSession = async () => {
  try {
    if (getAuthToken()) {
      await apiRequest('/auth/logout', { method: 'POST', timeout: 3000 });
    }
  } catch {
  } finally {
    clearAuthSession();
  }
};

export const clearAuthSession = () => {
  clearPersistedSession();
  try {
    localStorage.removeItem('skyripple_mobile_notifs');
    localStorage.removeItem('chat_joinedRooms');
  } catch {}
  import('./socket')
    .then(({ socket }) => {
      if (socket?.disconnect) {
        socket.disconnect();
      }
    })
    .catch(() => {});
  import('./directCrypto')
    .then(({ clearCryptoCache }) => {
      if (typeof clearCryptoCache === 'function') {
        clearCryptoCache();
      }
    })
    .catch(() => {});
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('profileUpdated'));
    window.dispatchEvent(new CustomEvent('sessionExpired'));
  }
};

export const apiRequest = async (endpoint, options = {}) => {
  const token = getAuthToken();

  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timeoutMs = options.timeout ?? 15000;
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers,
      signal: options.signal || controller.signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('Tempo limite da requisição excedido. Verifique sua conexão e tente novamente.');
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }

  if (!response.ok) {
    let errorMessage = 'Ocorreu um erro inesperado.';
    try {
      const errorData = await response.json();
      errorMessage = errorData.error || errorMessage;
    } catch (e) {
      errorMessage = response.statusText;
    }

    if (response.status === 401) {
      const isAuthEndpoint = endpoint.startsWith('/auth/') || endpoint.startsWith('/admin/auth') || endpoint === '/login';
      if (!isAuthEndpoint && (token || errorMessage.toLowerCase().includes('token') || errorMessage.toLowerCase().includes('acesso negado'))) {
        clearAuthSession();
      }
    }

    const err = new Error(errorMessage);
    err.status = response.status;
    err.response = { status: response.status };
    throw err;
  }

  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    return await response.json();
  }
  return await response.text();
};
