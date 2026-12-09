import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

export const ENTER_TO_SEND_KEY = 'chat_enterToSend';
export const SOUND_ENABLED_KEY = 'chat_soundEnabled';
export const LEGACY_SOUND_KEY = 'chat_notifSound';
export const SHOW_TIMESTAMPS_KEY = 'chat_showTimestamps';

const ChatSettingsContext = createContext(null);

const readBool = (key, fallback = true) => {
  try {
    const val = localStorage.getItem(key);
    if (val !== null) return val !== 'false';
  } catch {}
  return fallback;
};

const readInitialSound = () => {
  try {
    const canonical = localStorage.getItem(SOUND_ENABLED_KEY);
    if (canonical !== null) return canonical !== 'false';
    const legacy = localStorage.getItem(LEGACY_SOUND_KEY);
    if (legacy !== null) {
      const parsed = legacy !== 'false';
      localStorage.setItem(SOUND_ENABLED_KEY, String(parsed));
      return parsed;
    }
  } catch {}
  return true;
};

export function ChatSettingsProvider({ children }) {
  const [enterToSend, setEnterToSendState] = useState(() => readBool(ENTER_TO_SEND_KEY, true));
  const [soundEnabled, setSoundEnabledState] = useState(() => readInitialSound());
  const [showTimestamps, setShowTimestampsState] = useState(() => readBool(SHOW_TIMESTAMPS_KEY, true));

  const persistAndNotify = useCallback((key, value, mirrorKey = null) => {
    try {
      localStorage.setItem(key, String(value));
      if (mirrorKey) {
        localStorage.setItem(mirrorKey, String(value));
      }
    } catch {}
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('chatSettingsUpdated'));
    }
  }, []);

  const setEnterToSend = useCallback((nextOrUpdater) => {
    setEnterToSendState((prev) => {
      const next = typeof nextOrUpdater === 'function' ? nextOrUpdater(prev) : Boolean(nextOrUpdater);
      persistAndNotify(ENTER_TO_SEND_KEY, next);
      return next;
    });
  }, [persistAndNotify]);

  const setSoundEnabled = useCallback((nextOrUpdater) => {
    setSoundEnabledState((prev) => {
      const next = typeof nextOrUpdater === 'function' ? nextOrUpdater(prev) : Boolean(nextOrUpdater);
      persistAndNotify(SOUND_ENABLED_KEY, next, LEGACY_SOUND_KEY);
      return next;
    });
  }, [persistAndNotify]);

  const setShowTimestamps = useCallback((nextOrUpdater) => {
    setShowTimestampsState((prev) => {
      const next = typeof nextOrUpdater === 'function' ? nextOrUpdater(prev) : Boolean(nextOrUpdater);
      persistAndNotify(SHOW_TIMESTAMPS_KEY, next);
      return next;
    });
  }, [persistAndNotify]);

  const toggleSetting = useCallback((key) => {
    if (key === 'enterToSend') {
      setEnterToSend((prev) => !prev);
    } else if (key === 'soundEnabled') {
      setSoundEnabled((prev) => !prev);
    } else if (key === 'showTimestamps') {
      setShowTimestamps((prev) => !prev);
    }
  }, [setEnterToSend, setSoundEnabled, setShowTimestamps]);

  useEffect(() => {
    const syncFromStorage = () => {
      setEnterToSendState(readBool(ENTER_TO_SEND_KEY, true));
      setSoundEnabledState(readInitialSound());
      setShowTimestampsState(readBool(SHOW_TIMESTAMPS_KEY, true));
    };

    const handleStorage = (e) => {
      if (
        !e.key ||
        [ENTER_TO_SEND_KEY, SOUND_ENABLED_KEY, LEGACY_SOUND_KEY, SHOW_TIMESTAMPS_KEY].includes(e.key)
      ) {
        syncFromStorage();
      }
    };

    window.addEventListener('chatSettingsUpdated', syncFromStorage);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('chatSettingsUpdated', syncFromStorage);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  return (
    <ChatSettingsContext.Provider
      value={{
        enterToSend,
        setEnterToSend,
        soundEnabled,
        setSoundEnabled,
        showTimestamps,
        setShowTimestamps,
        toggleSetting
      }}
    >
      {children}
    </ChatSettingsContext.Provider>
  );
}

export const useChatSettings = () => {
  const ctx = useContext(ChatSettingsContext);
  if (ctx) return ctx;

  return {
    enterToSend: readBool(ENTER_TO_SEND_KEY, true),
    setEnterToSend: (val) => {
      const next = Boolean(val);
      try { localStorage.setItem(ENTER_TO_SEND_KEY, String(next)); } catch {}
      window.dispatchEvent(new Event('chatSettingsUpdated'));
    },
    soundEnabled: readInitialSound(),
    setSoundEnabled: (val) => {
      const next = Boolean(val);
      try {
        localStorage.setItem(SOUND_ENABLED_KEY, String(next));
        localStorage.setItem(LEGACY_SOUND_KEY, String(next));
      } catch {}
      window.dispatchEvent(new Event('chatSettingsUpdated'));
    },
    showTimestamps: readBool(SHOW_TIMESTAMPS_KEY, true),
    setShowTimestamps: (val) => {
      const next = Boolean(val);
      try { localStorage.setItem(SHOW_TIMESTAMPS_KEY, String(next)); } catch {}
      window.dispatchEvent(new Event('chatSettingsUpdated'));
    },
    toggleSetting: (key) => {
      if (key === 'enterToSend') {
        const next = !readBool(ENTER_TO_SEND_KEY, true);
        try { localStorage.setItem(ENTER_TO_SEND_KEY, String(next)); } catch {}
      } else if (key === 'soundEnabled') {
        const next = !readInitialSound();
        try {
          localStorage.setItem(SOUND_ENABLED_KEY, String(next));
          localStorage.setItem(LEGACY_SOUND_KEY, String(next));
        } catch {}
      } else if (key === 'showTimestamps') {
        const next = !readBool(SHOW_TIMESTAMPS_KEY, true);
        try { localStorage.setItem(SHOW_TIMESTAMPS_KEY, String(next)); } catch {}
      }
      window.dispatchEvent(new Event('chatSettingsUpdated'));
    }
  };
};
