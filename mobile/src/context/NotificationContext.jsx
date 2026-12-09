import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { socket } from '../services/socket';
import { getAuthToken } from '../services/api';
import { formatNotificationPreview, isRoomOrDirectActive } from '../utils/notificationFormat';

const NotificationContext = createContext();

const STORAGE_KEY = 'skyripple_mobile_notifs';

const playChime = () => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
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
};

const triggerHaptic = () => {
  try {
    if (window.Capacitor?.isPluginAvailable('Haptics')) {
      window.Capacitor.Plugins.Haptics.impact({ style: 'light' });
    } else if (navigator.vibrate) {
      navigator.vibrate(40);
    }
  } catch {
  }
};

export function NotificationProvider({ children }) {
  const [notifications, setNotifications] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
    }
    return [];
  });

  const unreadCount = notifications.filter(n => !n.read).length;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(notifications));
    } catch {
    }
  }, [notifications]);

  const recentEventIdsRef = useRef(new Set());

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

  const addNotification = useCallback((notif) => {
    const rawDesc = notif.desc || notif.content || '';
    const item = {
      id: notif.id || 'notif_' + Date.now(),
      title: notif.title || 'Nova Notificação',
      desc: formatNotificationPreview(rawDesc),
      time: notif.time || 'Agora',
      read: false,
      link: notif.link || '/rooms'
    };

    setNotifications(prev => [item, ...prev.filter(n => n.id !== item.id)].slice(0, 50));

    const soundEnabled = localStorage.getItem('chat_soundEnabled') !== 'false';
    if (soundEnabled) {
      playChime();
    }
    triggerHaptic();
  }, []);

  const markAsRead = useCallback((id) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  }, []);

  const markAllAsRead = useCallback(() => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    triggerHaptic();
  }, []);

  useEffect(() => {
    const handleNewMessage = (msg) => {
      if (!msg) return;
      const currentUserId = localStorage.getItem('chat_userId') || localStorage.getItem('chat_uniqueUserId');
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

    socket.on('receive_message', handleNewMessage);
    socket.on('chat_message', handleNewMessage);

    return () => {
      socket.off('receive_message', handleNewMessage);
      socket.off('chat_message', handleNewMessage);
    };
  }, [addNotification, markSeenEvent]);

  useEffect(() => {
    const resetNotifications = () => {
      setNotifications([]);
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {}
    };

    const handleProfileUpdated = () => {
      if (!getAuthToken()) {
        resetNotifications();
      }
    };

    window.addEventListener('sessionExpired', resetNotifications);
    window.addEventListener('profileUpdated', handleProfileUpdated);
    return () => {
      window.removeEventListener('sessionExpired', resetNotifications);
      window.removeEventListener('profileUpdated', handleProfileUpdated);
    };
  }, []);

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        addNotification,
        markAsRead,
        markAllAsRead,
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
      addNotification: () => {},
      markAsRead: () => {},
      markAllAsRead: () => {},
      playChime: () => {},
      triggerHaptic: () => {}
    };
  }
  return context;
};
