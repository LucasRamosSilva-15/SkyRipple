import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';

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

  const stateRef = useRef({ enterToSend, soundEnabled, showTimestamps });
  stateRef.current = { enterToSend, soundEnabled, showTimestamps };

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
    const current = stateRef.current.enterToSend;
    const next = typeof nextOrUpdater === 'function' ? Boolean(nextOrUpdater(current)) : Boolean(nextOrUpdater);
    stateRef.current.enterToSend = next;
    setEnterToSendState(next);
    persistAndNotify(ENTER_TO_SEND_KEY, next);
  }, [persistAndNotify]);

  const setSoundEnabled = useCallback((nextOrUpdater) => {
    const current = stateRef.current.soundEnabled;
    const next = typeof nextOrUpdater === 'function' ? Boolean(nextOrUpdater(current)) : Boolean(nextOrUpdater);
    stateRef.current.soundEnabled = next;
    setSoundEnabledState(next);
    persistAndNotify(SOUND_ENABLED_KEY, next, LEGACY_SOUND_KEY);
  }, [persistAndNotify]);

  const setShowTimestamps = useCallback((nextOrUpdater) => {
    const current = stateRef.current.showTimestamps;
    const next = typeof nextOrUpdater === 'function' ? Boolean(nextOrUpdater(current)) : Boolean(nextOrUpdater);
    stateRef.current.showTimestamps = next;
    setShowTimestampsState(next);
    persistAndNotify(SHOW_TIMESTAMPS_KEY, next);
  }, [persistAndNotify]);

  const toggleSetting = useCallback((key) => {
    if (key === 'enterToSend') {
      setEnterToSend(!stateRef.current.enterToSend);
    } else if (key === 'soundEnabled') {
      setSoundEnabled(!stateRef.current.soundEnabled);
    } else if (key === 'showTimestamps') {
      setShowTimestamps(!stateRef.current.showTimestamps);
    }
  }, [setEnterToSend, setSoundEnabled, setShowTimestamps]);

  useEffect(() => {
    const syncFromStorage = () => {
      const nextEnter = readBool(ENTER_TO_SEND_KEY, true);
      const nextSound = readInitialSound();
      const nextTime = readBool(SHOW_TIMESTAMPS_KEY, true);

      if (nextEnter !== stateRef.current.enterToSend) {
        stateRef.current.enterToSend = nextEnter;
        setEnterToSendState(nextEnter);
      }
      if (nextSound !== stateRef.current.soundEnabled) {
        stateRef.current.soundEnabled = nextSound;
        setSoundEnabledState(nextSound);
      }
      if (nextTime !== stateRef.current.showTimestamps) {
        stateRef.current.showTimestamps = nextTime;
        setShowTimestampsState(nextTime);
      }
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
