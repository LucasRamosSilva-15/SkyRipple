export const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';
export const API_URL = import.meta.env.VITE_API_URL || `${BACKEND_URL}/api`;

export const getAuthToken = () => {
    return localStorage.getItem('chat_token');
};

export const setAuthToken = (token) => {
    localStorage.setItem('chat_token', token);
};

export const removeAuthToken = () => {
    localStorage.removeItem('chat_token');
};

const AUTH_SESSION_KEYS = [
    'chat_token',
    'token',
    'refresh_token',
    'chat_isLoggedIn',
    'chat_auth_provider',
    'chat_displayName',
    'chat_uniqueUserId',
    'chat_profilePhoto',
    'chat_profileDesc',
    'chat_statusMessage',
    'chat_role',
    'chat_email',
    'chat_notifications',
    'chat_needsPassword',
    'chat_joinedRooms',
    'user'
];

const THEME_STORAGE_KEYS = new Set([
    'chat_primaryColor',
    'chat_colorMode',
    'chat_bgColor',
    'theme'
]);

export const clearAuthSession = () => {
    removeAuthToken();
    AUTH_SESSION_KEYS.forEach((key) => localStorage.removeItem(key));
    Object.keys(localStorage).forEach((key) => {
        if (
            !THEME_STORAGE_KEYS.has(key) &&
            (key.startsWith('sb-') || key.includes('skyripple'))
        ) {
            localStorage.removeItem(key);
        }
    });
    if (typeof window !== 'undefined') {
        import('../socket')
            .then(({ socket }) => {
                if (socket?.connected || socket?.disconnect) {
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

        const error = new Error(errorMessage);
        error.status = response.status;
        error.response = { status: response.status };
        throw error;
    }

    return response.json();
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

export const isValidAdminToken = (rawToken) => {
    try {
        const token = rawToken !== undefined ? rawToken : localStorage.getItem('admin_token');
        if (!token || typeof token !== 'string') return false;
        const parts = token.split('.');
        if (parts.length !== 3) return false;
        const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
        const payload = JSON.parse(atob(padded));
        if (!payload || payload.role !== 'admin') return false;
        if (typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) return false;
        return true;
    } catch {
        return false;
    }
};

export const clearAdminSession = () => {
    try {
        localStorage.removeItem('admin_token');
        window.dispatchEvent(new Event('adminSessionChanged'));
    } catch {
    }
};

export const adminApiRequest = async (endpoint, options = {}) => {
    const adminToken = localStorage.getItem('admin_token');
    const headers = {
        'Content-Type': 'application/json',
        ...options.headers,
    };

    if (adminToken) {
        headers['Authorization'] = `Bearer ${adminToken}`;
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
            throw new Error('Tempo limite da requisição administrativa excedido.');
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
        } catch {
            errorMessage = response.statusText || errorMessage;
        }

        if ((response.status === 401 || response.status === 403) && endpoint !== '/admin/auth') {
            clearAdminSession();
        }

        const error = new Error(errorMessage);
        error.status = response.status;
        error.response = { status: response.status };
        throw error;
    }

    const text = await response.text();
    return text ? JSON.parse(text) : {};
};

export const checkBackendHealth = async () => {
    try {
        const response = await fetch(`${API_URL}/health`);
        return response.ok;
    } catch {
        return false;
    }
};
