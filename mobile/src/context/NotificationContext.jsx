import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { socket } from '../services/socket';
import { apiRequest, getAuthToken } from '../services/api';
import { getSessionValue } from '../services/sessionStorage';
import { formatNotificationPreview, isRoomOrDirectActive } from '../utils/notificationFormat';

const NotificationContext = createContext();

const LEGACY_STORAGE_KEY = 'skyripple_mobile_notifs';

const getCurrentUserId = () =>
  getSessionValue('chat_userId') || getSessionValue('chat_uniqueUserId') || '';

const getStorageKey = (uid = getCurrentUserId()) =>
  uid ? `${LEGACY_STORAGE_KEY}:${uid}` : LEGACY_STORAGE_KEY;

const loadStoredNotifications = (key = getStorageKey()) => {
  try {
    const saved = localStorage.getItem(key);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
  }
  return [];
};

const formatRelativeTime = (rawTime) => {
  if (!rawTime || rawTime === 'Agora') return 'Agora';
  try {
    const date = new Date(rawTime);
    if (Number.isNaN(date.getTime())) return String(rawTime);
    const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
    if (diffSec < 60) return 'Agora';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m`;
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `${diffHours}h`;
    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  } catch {
    return 'Agora';
  }
};

const mapServerNotification = (item) => ({
  id: item.id,
  type: item.type || 'system',
  title: item.title || 'Nova Notificação',
  desc: formatNotificationPreview(item.content || item.desc || item.message || ''),
  time: formatRelativeTime(item.created_at || item.createdAt || item.time),
  read: Boolean(item.read),
  link: item.link || '/rooms'
});

const triggerHaptic = () => {
  try {
    if (window.Capacitor?.isPluginAvailable?.('Haptics')) {
      window.Capacitor.Plugins.Haptics.impact({ style: 'light' });
    } else if (navigator.vibrate) {
      navigator.vibrate(40);
    }
  } catch {
  }
};

const triggerMobileBackgroundNotification = ({ title, body, id }) => {
  try {
    if (typeof document === 'undefined' || !document.hidden) return;
    if (
      window.Capacitor?.isPluginAvailable?.('LocalNotifications') &&
      window.Capacitor?.Plugins?.LocalNotifications?.schedule
    ) {
      const numericId = Math.abs(
        String(id || Date.now())
          .split('')
          .reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 0)
      ) || 1;
      window.Capacitor.Plugins.LocalNotifications.schedule({
        notifications: [
          {
            id: numericId,
            title: title || 'SkyRipple',
            body: body || '',
            schedule: { at: new Date(Date.now() + 100) }
          }
        ]
      }).catch(() => {});
    }
  } catch {
  }
};

export function NotificationProvider({ children }) {
  const [storageKey, setStorageKey] = useState(() => getStorageKey());
  const [notifications, setNotifications] = useState(() => loadStoredNotifications(getStorageKey()));
  const recentEventIdsRef = useRef(new Set());
  const audioCtxRef = useRef(null);

  const unreadCount = notifications.filter(n => !n.read).length;

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(notifications));
    } catch {
    }
  }, [notifications, storageKey]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current && typeof audioCtxRef.current.close === 'function') {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  const playChime = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        ctx.resume().catch(() => {});
      }

      const now = ctx.currentTime;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(587.33, now);
      osc1.frequency.exponentialRampToValueAtTime(880, now + 0.10);

      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(880, now + 0.10);
      osc2.frequency.exponentialRampToValueAtTime(1174.66, now + 0.25);

      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(now);
      osc1.stop(now + 0.10);
      osc2.start(now + 0.10);
      osc2.stop(now + 0.30);
    } catch {
    }
  }, []);

  const markSeenEvent = useCallback((key) => {
    if (!key) return false;
    const set = recentEventIdsRef.current;
    if (set.has(key)) return true;
    set.add(key);
    if (set.size > 200) {
      const oldest = set.values().next().value;
      set.delete(oldest);
    }
    return false;
  }, []);

  const fetchServerNotifications = useCallback(async () => {
    const token = getAuthToken();
    if (!token) return;
    try {
      const res = await apiRequest('/notifications?limit=50');
      const list = Array.isArray(res)
        ? res
        : (Array.isArray(res?.notifications) ? res.notifications : null);
      if (list) {
        setNotifications(list.map(mapServerNotification));
      }
    } catch {
    }
  }, []);

  const addNotification = useCallback((notif) => {
    const rawDesc = notif.desc || notif.content || '';
    const desc = formatNotificationPreview(rawDesc);
    const item = {
      id: notif.id || 'notif_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      title: notif.title || 'Nova Notificação',
      desc,
      time: notif.time || 'Agora',
      read: Boolean(notif.read),
      link: notif.link || '/rooms'
    };

    setNotifications(prev => [item, ...prev.filter(n => n.id !== item.id)].slice(0, 50));

    const soundEnabled = localStorage.getItem('chat_soundEnabled') !== 'false';
    if (soundEnabled) {
      playChime();
    }
    triggerHaptic();
    triggerMobileBackgroundNotification({ title: item.title, body: item.desc, id: item.id });
  }, [playChime]);

  const markAsRead = useCallback((id) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
    if (getAuthToken() && id && !String(id).startsWith('notif_') && !String(id).startsWith('msg_')) {
      apiRequest(`/notifications/${id}/read`, { method: 'PATCH' }).catch(() => {});
    }
  }, []);

  const markAllAsRead = useCallback(() => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    triggerHaptic();
    if (getAuthToken()) {
      apiRequest('/notifications/read-all', { method: 'PATCH' }).catch(() => {});
    }
  }, []);

  const clearAll = useCallback(() => {
    setNotifications([]);
    if (getAuthToken()) {
      apiRequest('/notifications/all', { method: 'DELETE' }).catch(() => {});
    }
  }, []);

  useEffect(() => {
    fetchServerNotifications();

    const resetNotifications = () => {
      const currentKey = getStorageKey();
      setNotifications([]);
      recentEventIdsRef.current.clear();
      try {
        localStorage.removeItem(currentKey);
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      } catch {}
    };

    const handleProfileUpdated = () => {
      if (!getAuthToken()) {
        resetNotifications();
        return;
      }
      const nextKey = getStorageKey();
      setStorageKey(nextKey);
      setNotifications(loadStoredNotifications(nextKey));
      fetchServerNotifications();
    };

    window.addEventListener('sessionExpired', resetNotifications);
    window.addEventListener('profileUpdated', handleProfileUpdated);
    return () => {
      window.removeEventListener('sessionExpired', resetNotifications);
      window.removeEventListener('profileUpdated', handleProfileUpdated);
    };
  }, [fetchServerNotifications]);

  useEffect(() => {
    const handleServerNotification = (notif) => {
      if (!notif) return;
      if (notif.id && markSeenEvent(`notif:${notif.id}`)) return;

      let targetRoomId = null;
      let targetConvId = null;
      if (notif.link) {
        try {
          const parsedUrl = new URL(notif.link, window.location.origin);
          if (parsedUrl.pathname.startsWith('/chat')) {
            targetRoomId = parsedUrl.searchParams.get('room');
          } else if (parsedUrl.pathname.startsWith('/directs')) {
            targetConvId = parsedUrl.searchParams.get('conv');
          }
        } catch {
        }
      }

      if (isRoomOrDirectActive({ roomId: targetRoomId, conversationId: targetConvId })) return;

      const mapped = mapServerNotification(notif);
      setNotifications(prev => [mapped, ...prev.filter(n => n.id !== mapped.id)].slice(0, 50));

      const soundEnabled = localStorage.getItem('chat_soundEnabled') !== 'false';
      if (soundEnabled) {
        playChime();
      }
      triggerHaptic();
      triggerMobileBackgroundNotification({ title: mapped.title, body: mapped.desc, id: mapped.id });
    };

    const handleNewMessage = (msg) => {
      if (!msg) return;
      const currentUserId = getCurrentUserId();
      const senderId = msg.user_id || msg.sender_id || msg.senderId || msg.userId;
      if (senderId && currentUserId && String(senderId) === String(currentUserId)) return;

      const msgId = msg.id || msg.messageId || msg.tempId;
      if (msgId && markSeenEvent(`msg:${msgId}`)) return;

      const convId = msg.conversationId || msg.conversation_id || (msg.isDirect ? msg.room : null);
      const roomId = convId ? null : (msg.room_id || msg.roomId || msg.room);

      if (isRoomOrDirectActive({ roomId, conversationId: convId, senderId })) return;

      const rawContent = msg.content ?? msg.text ?? '';
      const sanitized = formatNotificationPreview(rawContent);
      const preview = sanitized
        ? sanitized
        : (msg.attachment ? 'Enviou um anexo' : 'Enviou uma mídia');
      const senderName = msg.user_name || msg.sender_name || msg.sender || msg.author || 'Usuário';

      if (convId) {
        addNotification({
          id: msgId ? `msg_${msgId}` : undefined,
          title: `Nova mensagem de ${senderName}`,
          desc: preview.slice(0, 65),
          time: 'Agora',
          link: `/directs?conv=${encodeURIComponent(convId)}`
        });
        return;
      }

      const targetRoom = roomId || 'Geral';
      addNotification({
        id: msgId ? `msg_${msgId}` : undefined,
        title: `Nova mensagem em #${targetRoom}`,
        desc: `${senderName}: ${preview.slice(0, 50)}`,
        time: 'Agora',
        link: `/chat?room=${encodeURIComponent(targetRoom)}`
      });
    };

    socket.on('new_notification', handleServerNotification);
    socket.on('receive_message', handleNewMessage);
    socket.on('chat_message', handleNewMessage);

    return () => {
      socket.off('new_notification', handleServerNotification);
      socket.off('receive_message', handleNewMessage);
      socket.off('chat_message', handleNewMessage);
    };
  }, [addNotification, markSeenEvent, playChime]);

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        fetchServerNotifications,
        addNotification,
        markAsRead,
        markAllAsRead,
        clearAll,
        playChime,
        triggerHaptic
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    return {
      notifications: [],
      unreadCount: 0,
      fetchServerNotifications: async () => {},
      addNotification: () => {},
      markAsRead: () => {},
      markAllAsRead: () => {},
      clearAll: () => {},
      playChime: () => {},
      triggerHaptic: () => {}
    };
  }
  return context;
};
