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
    'chat_isLoggedIn',
    'chat_displayName',
    'chat_uniqueUserId',
    'chat_profilePhoto',
    'chat_profileDesc',
    'chat_statusMessage',
    'chat_role',
    'chat_email',
    'chat_notifications',
    'chat_needsPassword',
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

    const response = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        headers,
    });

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

        const error = new Error(errorMessage);
        error.status = response.status;
        error.response = { status: response.status };
        throw error;
    }

    return response.json();
};

export const checkBackendHealth = async () => {
    try {
        const response = await fetch(`${API_URL}/health`);
        return response.ok;
    } catch {
        return false;
    }
};
