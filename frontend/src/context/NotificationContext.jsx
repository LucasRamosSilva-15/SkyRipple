import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { socket } from '../socket';
import { apiRequest, getAuthToken } from '../services/api';
import { useChatSettings } from './ChatSettingsContext';
import { playNotificationChime } from '../utils/sound';
import { formatNotificationPreview, isRoomOrDirectActive } from '../utils/notificationFormat';

const NotificationContext = createContext();

const LEGACY_STORAGE_KEY = 'chat_notifications';
const TOAST_KEY = 'chat_notifToasts';

const getCurrentUserId = () =>
    localStorage.getItem('chat_userId') || localStorage.getItem('chat_uniqueUserId') || '';

const getStorageKey = (uid = getCurrentUserId()) =>
    uid ? `${LEGACY_STORAGE_KEY}:${uid}` : LEGACY_STORAGE_KEY;

const triggerWebBackgroundNotification = ({ title, content, tag }) => {
    try {
        if (typeof document === 'undefined' || !document.hidden) return;
        if (typeof window === 'undefined' || !('Notification' in window)) return;
        if (window.Notification.permission === 'granted') {
            new window.Notification(title || 'SkyRipple', {
                body: content || '',
                tag: tag || undefined
            });
        }
    } catch {
    }
};

const playChime = playNotificationChime;

const DEFAULT_NOTIFICATIONS = [
    {
        id: 'notif_welcome',
        type: 'system',
        title: 'Boas-vindas ao SkyRipple! 🎉',
        content: 'Explore as salas de conversação públicas e troque ideias em tempo real.',
        time: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
        read: false,
        link: '/rooms'
    },
    {
        id: 'notif_limit_update',
        type: 'info',
        title: 'Novo limitador de mensagens ⚡',
        content: 'As mensagens nas salas agora contam com o limite de 1.000 caracteres e indicador visual.',
        time: new Date(Date.now() - 1000 * 60 * 75).toISOString(),
        read: false,
        link: '/rooms'
    },
    {
        id: 'notif_profile_tip',
        type: 'system',
        title: 'Personalize o seu Perfil ✨',
        content: 'Adicione uma foto e seu recado público na página de personalização.',
        time: new Date(Date.now() - 1000 * 60 * 240).toISOString(),
        read: true,
        link: '/custom'
    }
];

const mapNotification = (item) => ({
    id: item.id,
    type: item.type || 'system',
    title: item.title || 'Nova Notificação',
    content: formatNotificationPreview(item.content || item.message || ''),
    time: item.created_at || item.createdAt || item.time || new Date().toISOString(),
    read: Boolean(item.read),
    link: item.link || null,
    data: item.data || null
});

const loadInitialNotifications = (key = getStorageKey()) => {
    try {
        const saved = localStorage.getItem(key);
        if (saved) return JSON.parse(saved);
    } catch (e) {
        console.error('Erro ao ler notificações do localStorage:', e);
    }
    return DEFAULT_NOTIFICATIONS;
};

export const NotificationProvider = ({ children }) => {
    const [storageKey, setStorageKey] = useState(() => getStorageKey());
    const [notifications, setNotifications] = useState(() => loadInitialNotifications(getStorageKey()));

    const { soundEnabled, setSoundEnabled } = useChatSettings();

    const [toastsEnabled, setToastsEnabled] = useState(() => {
        const saved = localStorage.getItem(TOAST_KEY);
        return saved !== null ? saved === 'true' : true;
    });

    const [toasts, setToasts] = useState([]);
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

    useEffect(() => {
        try {
            localStorage.setItem(storageKey, JSON.stringify(notifications));
        } catch (e) {
            console.error('Erro ao persistir notificações:', e);
        }
    }, [notifications, storageKey]);

    useEffect(() => {
        localStorage.setItem(TOAST_KEY, String(toastsEnabled));
    }, [toastsEnabled]);

    const fetchServerNotifications = useCallback(async () => {
        const token = getAuthToken();
        if (!token) return;
        try {
            const res = await apiRequest('/notifications');
            const list = Array.isArray(res)
                ? res
                : (Array.isArray(res?.notifications) ? res.notifications : null);
            if (list) {
                setNotifications(list.map(mapNotification));
            }
        } catch (e) {
            console.error('Erro ao buscar notificações do servidor:', e);
        }
    }, []);

    useEffect(() => {
        fetchServerNotifications();

        const handleSessionExpired = () => {
            const currentKey = getStorageKey();
            setNotifications([]);
            setToasts([]);
            recentEventIdsRef.current.clear();
            localStorage.removeItem(currentKey);
            localStorage.removeItem(LEGACY_STORAGE_KEY);
        };

        const handleAuthOrProfileChange = () => {
            if (!getAuthToken()) {
                handleSessionExpired();
                return;
            }
            const nextKey = getStorageKey();
            setStorageKey(nextKey);
            setNotifications(loadInitialNotifications(nextKey));
            fetchServerNotifications();
        };

        const handleStorage = (e) => {
            if (e.key === 'chat_token') {
                if (!e.newValue) {
                    handleSessionExpired();
                    return;
                }
                const nextKey = getStorageKey();
                setStorageKey(nextKey);
                setNotifications(loadInitialNotifications(nextKey));
                fetchServerNotifications();
            }
        };

        window.addEventListener('profileUpdated', handleAuthOrProfileChange);
        window.addEventListener('sessionExpired', handleSessionExpired);
        window.addEventListener('storage', handleStorage);

        return () => {
            window.removeEventListener('profileUpdated', handleAuthOrProfileChange);
            window.removeEventListener('sessionExpired', handleSessionExpired);
            window.removeEventListener('storage', handleStorage);
        };
    }, [fetchServerNotifications]);

    const unreadCount = notifications.filter(n => !n.read).length;

    const addNotification = useCallback((item) => {
        const newNotif = {
            id: item.id || ('notif_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6)),
            type: item.type || 'system',
            title: item.title || 'Nova Notificação',
            content: item.content || '',
            time: item.created_at || item.time || new Date().toISOString(),
            read: Boolean(item.read),
            link: item.link || null,
            data: item.data || null
        };

        setNotifications(prev => [newNotif, ...prev.filter(n => n.id !== newNotif.id)].slice(0, 50));

        if (soundEnabled) {
            playChime();
            triggerWebBackgroundNotification({
                title: newNotif.title,
                content: newNotif.content,
                tag: newNotif.id
            });
        }

        if (toastsEnabled) {
            setToasts(prev => [newNotif, ...prev].slice(0, 3));
            setTimeout(() => {
                setToasts(prev => prev.filter(t => t.id !== newNotif.id));
            }, 4500);
        }

        if (getAuthToken() && !item.skipServer) {
            apiRequest('/notifications', {
                method: 'POST',
                body: JSON.stringify({
                    type: newNotif.type,
                    title: newNotif.title,
                    content: newNotif.content,
                    link: newNotif.link,
                    data: newNotif.data
                })
            }).then(res => {
                const rawServerNotif = res?.notification || (res?.id ? res : null);
                if (rawServerNotif) {
                    const serverNotif = mapNotification(rawServerNotif);
                    setNotifications(prev => prev.map(n => n.id === newNotif.id ? serverNotif : n));
                }
            }).catch(() => {});
        }

        return newNotif;
    }, [soundEnabled, toastsEnabled]);

    const markAsRead = useCallback((id) => {
        setNotifications(prev =>
            prev.map(n => n.id === id ? { ...n, read: true } : n)
        );
        if (getAuthToken()) {
            apiRequest(`/notifications/${id}/read`, { method: 'PATCH' }).catch(() => {});
        }
    }, []);

    const markAllAsRead = useCallback(() => {
        setNotifications(prev => prev.map(n => ({ ...n, read: true })));
        if (getAuthToken()) {
            apiRequest('/notifications/read-all', { method: 'PATCH' }).catch(() => {});
        }
    }, []);

    const removeNotification = useCallback((id) => {
        setNotifications(prev => prev.filter(n => n.id !== id));
        setToasts(prev => prev.filter(t => t.id !== id));
        if (getAuthToken()) {
            apiRequest(`/notifications/${id}`, { method: 'DELETE' }).catch(() => {});
        }
    }, []);

    const clearAll = useCallback(() => {
        setNotifications([]);
        setToasts([]);
        if (getAuthToken()) {
            apiRequest('/notifications/all', { method: 'DELETE' }).catch(() => {});
        }
    }, []);

    const dismissToast = useCallback((id) => {
        setToasts(prev => prev.filter(t => t.id !== id));
    }, []);

    const simulateNotification = useCallback(() => {
        const examples = [
            {
                type: 'message',
                title: 'Nova mensagem em #Tecnologia',
                content: 'Marina Silva: "Alguém já testou os novos temas Frutiger Aero?"',
                link: '/rooms'
            },
            {
                type: 'invite',
                title: 'Convite de Sala Privada',
                content: 'Rafael Costa convidou você para a sala "Design & UI".',
                link: '/rooms'
            },
            {
                type: 'reaction',
                title: 'Nova curtida recebida ❤️',
                content: 'Lucas Ramos curtiu a sua mensagem na sala Geral.',
                link: '/rooms'
            },
            {
                type: 'system',
                title: 'Atualização do Sistema SkyRipple',
                content: 'Conexão WebSocket e sincronização em tempo real ativas.',
                link: '/settings'
            }
        ];
        const randomItem = examples[Math.floor(Math.random() * examples.length)];
        return addNotification(randomItem);
    }, [addNotification]);

    useEffect(() => {
        const handleCustomNotify = (e) => {
            if (e.detail) {
                addNotification(e.detail);
            }
        };
        window.addEventListener('skyripple:notification', handleCustomNotify);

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

            const formatted = mapNotification(notif);
            const isActiveContext = isRoomOrDirectActive({
                roomId: targetRoomId,
                conversationId: targetConvId
            });

            if (isActiveContext) return;

            setNotifications(prev => {
                if (prev.some(n => n.id === formatted.id)) return prev;
                return [formatted, ...prev].slice(0, 50);
            });
            if (soundEnabled) {
                playChime();
                triggerWebBackgroundNotification({
                    title: formatted.title,
                    content: formatted.content,
                    tag: formatted.id
                });
            }
            if (toastsEnabled) {
                setToasts(prev => [formatted, ...prev].slice(0, 3));
                setTimeout(() => {
                    setToasts(prev => prev.filter(t => t.id !== formatted.id));
                }, 4500);
            }
        };
        socket.on('new_notification', handleServerNotification);

        const handlePrivateInvite = (invite) => {
            if (!invite || !invite.from) return;
            const inviteKey = `invite:${invite.id || ''}:${invite.room || ''}:${invite.from}`;
            if (markSeenEvent(inviteKey)) return;

            addNotification({
                type: 'invite',
                title: 'Convite para Chat Privado',
                content: `${invite.from} quer conversar com você em privado.`,
                link: `/chat?room=${encodeURIComponent(invite.room || '')}`,
                skipServer: true
            });
        };
        socket.on('private_invite', handlePrivateInvite);
        socket.on('receive_private_invite', handlePrivateInvite);

        const handleReceiveMessage = (msg) => {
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
            const senderName = msg.user_name || msg.sender_name || msg.sender || msg.author || 'Alguém';

            if (convId) {
                addNotification({
                    id: msgId ? `msg_${msgId}` : undefined,
                    type: 'message',
                    title: `Nova mensagem de ${senderName}`,
                    content: preview.length > 65 ? preview.substring(0, 65) + '...' : preview,
                    link: `/directs?conv=${encodeURIComponent(convId)}`,
                    skipServer: true
                });
                return;
            }

            if (!roomId) return;

            addNotification({
                id: msgId ? `msg_${msgId}` : undefined,
                type: 'message',
                title: `Nova mensagem em #${roomId}`,
                content: `${senderName}: ${preview.length > 55 ? preview.substring(0, 55) + '...' : preview}`,
                link: `/chat?room=${encodeURIComponent(roomId)}`,
                skipServer: true
            });
        };
        socket.on('receive_message', handleReceiveMessage);

        return () => {
            window.removeEventListener('skyripple:notification', handleCustomNotify);
            socket.off('new_notification', handleServerNotification);
            socket.off('private_invite', handlePrivateInvite);
            socket.off('receive_private_invite', handlePrivateInvite);
            socket.off('receive_message', handleReceiveMessage);
        };
    }, [addNotification, soundEnabled, toastsEnabled, markSeenEvent]);

    return (
        <NotificationContext.Provider
            value={{
                notifications,
                unreadCount,
                soundEnabled,
                setSoundEnabled,
                toastsEnabled,
                setToastsEnabled,
                toasts,
                fetchServerNotifications,
                addNotification,
                markAsRead,
                markAllAsRead,
                removeNotification,
                clearAll,
                dismissToast,
                simulateNotification
            }}
        >
            {children}
        </NotificationContext.Provider>
    );
};

export const useNotifications = () => {
    const context = useContext(NotificationContext);
    if (!context) {
        throw new Error('useNotifications deve ser utilizado dentro de um NotificationProvider');
    }
    return context;
};
