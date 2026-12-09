import { Preferences } from '@capacitor/preferences';

const SESSION_KEYS = [
  'chat_token',
  'token',
  'refresh_token',
  'chat_isLoggedIn',
  'chat_displayName',
  'chat_userId',
  'chat_uniqueUserId',
  'chat_profilePhoto',
  'chat_profileDesc',
  'chat_auth_provider',
  'chat_needsPassword',
  'chat_email',
  'user',
  'oauth_state'
];

const memoryCache = new Map();

export const getSessionValue = (key) => {
  if (memoryCache.has(key)) {
    return memoryCache.get(key);
  }
  try {
    const val = localStorage.getItem(key);
    if (val !== null) {
      memoryCache.set(key, val);
    }
    return val;
  } catch {
    return null;
  }
};

export const setSessionValue = (key, value) => {
  if (value === undefined || value === null) {
    return removeSessionValue(key);
  }
  const str = String(value);
  memoryCache.set(key, str);
  try {
    localStorage.setItem(key, str);
  } catch {}
  Preferences.set({ key, value: str }).catch(() => {});
};

export const removeSessionValue = (key) => {
  memoryCache.delete(key);
  try {
    localStorage.removeItem(key);
  } catch {}
  Preferences.remove({ key }).catch(() => {});
};

export const hydrateSession = async () => {
  try {
    await Promise.all(
      SESSION_KEYS.map(async (key) => {
        try {
          const { value } = await Preferences.get({ key });
          if (value !== null && value !== undefined) {
            memoryCache.set(key, value);
            try {
              localStorage.setItem(key, value);
            } catch {}
          } else {
            const localVal = localStorage.getItem(key);
            if (localVal !== null) {
              memoryCache.set(key, localVal);
              await Preferences.set({ key, value: localVal }).catch(() => {});
            }
          }
        } catch {}
      })
    );
  } catch {}
};

export const clearPersistedSession = () => {
  SESSION_KEYS.forEach((key) => {
    memoryCache.delete(key);
    try {
      localStorage.removeItem(key);
    } catch {}
    Preferences.remove({ key }).catch(() => {});
  });
};
