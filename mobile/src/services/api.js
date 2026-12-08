export const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'https://webchat-9vqr.onrender.com';
export const API_URL = import.meta.env.VITE_API_URL || 'https://webchat-9vqr.onrender.com/api';

export const getAuthToken = () => {
  return localStorage.getItem('chat_token');
};

export const setAuthToken = (token) => {
  localStorage.setItem('chat_token', token);
};

export const removeAuthToken = () => {
  localStorage.removeItem('chat_token');
};

export const clearAuthSession = () => {
  removeAuthToken();
  localStorage.removeItem('chat_isLoggedIn');
  localStorage.removeItem('chat_displayName');
  localStorage.removeItem('chat_uniqueUserId');
  localStorage.removeItem('chat_profilePhoto');
  localStorage.removeItem('chat_profileDesc');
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
      const isAuthEndpoint = endpoint.startsWith('/auth/') || endpoint.startsWith('/admin/login') || endpoint === '/login';
      if (!isAuthEndpoint && (token || errorMessage.toLowerCase().includes('token') || errorMessage.toLowerCase().includes('acesso negado'))) {
        clearAuthSession();
      }
    }

    throw new Error(errorMessage);
  }

  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    return await response.json();
  }
  return await response.text();
};
