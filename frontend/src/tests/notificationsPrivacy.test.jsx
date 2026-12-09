import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { socketListeners, mockSocket, mockApiRequest } = vi.hoisted(() => {
    const listeners = new Map();
    const socket = {
        connected: true,
        on: vi.fn((event, handler) => {
            if (!listeners.has(event)) listeners.set(event, new Set());
            listeners.get(event).add(handler);
        }),
        off: vi.fn((event, handler) => {
            if (!listeners.has(event)) return;
            if (typeof handler === 'function') {
                listeners.get(event).delete(handler);
            } else {
                listeners.delete(event);
            }
        }),
        emit: vi.fn(),
    };
    return {
        socketListeners: listeners,
        mockSocket: socket,
        mockApiRequest: vi.fn(async () => []),
    };
});

vi.mock('../socket', () => ({
    default: mockSocket,
    socket: mockSocket,
}));

vi.mock('../services/api', () => ({
    apiRequest: (...args) => mockApiRequest(...args),
    getAuthToken: () => localStorage.getItem('chat_token'),
}));

import { NotificationProvider, useNotifications } from '../context/NotificationContext';
import { ChatSettingsProvider } from '../context/ChatSettingsContext';

function triggerSocket(event, payload) {
    const handlers = socketListeners.get(event);
    if (!handlers) return;
    for (const h of [...handlers]) {
        h(payload);
    }
}

function NotificationProbe() {
    const { notifications } = useNotifications();
    return (
        <ul data-testid="notif-list">
            {notifications.map((n) => (
                <li key={n.id} data-link={n.link || ''}>
                    <span>{n.title}</span>
                    <span>{n.content}</span>
                </li>
            ))}
        </ul>
    );
}

describe('Notifications Privacy E2EE, Deduplication & Context Suppression', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        socketListeners.clear();
        localStorage.clear();
        sessionStorage.clear();
        localStorage.setItem('chat_token', 'tok-123');
        localStorage.setItem('chat_userId', 'me-1');
        localStorage.setItem('chat_notifications', JSON.stringify([]));
        window.history.pushState({}, '', '/rooms');
    });

    it('mascara e2ee:v1: em Directs sem vazar ciphertext e sem disparar POST /notifications redundante', async () => {
        render(
            <MemoryRouter>
                <ChatSettingsProvider>
                    <NotificationProvider>
                        <NotificationProbe />
                    </NotificationProvider>
                </ChatSettingsProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(mockSocket.on).toHaveBeenCalledWith('receive_message', expect.any(Function));
        });

        act(() => {
            triggerSocket('receive_message', {
                id: 'dm-100',
                conversationId: 'conv-42',
                user_id: 'peer-2',
                user_name: 'Maria',
                content: 'e2ee:v1:eyJjaXBoZXJ0ZXh0IjoiU2VjcmV0In0=',
            });
        });

        expect(await screen.findByText('Nova mensagem de Maria')).toBeInTheDocument();
        expect(screen.getByText('🔒 Nova mensagem criptografada')).toBeInTheDocument();
        expect(screen.queryByText(/e2ee:v1:/i)).not.toBeInTheDocument();

        const item = screen.getByText('Nova mensagem de Maria').closest('li');
        expect(item).toHaveAttribute('data-link', '/directs?conv=conv-42');

        const postCalls = mockApiRequest.mock.calls.filter(
            ([path, opts]) => path === '/notifications' && opts?.method === 'POST'
        );
        expect(postCalls).toHaveLength(0);
    });

    it('deduplica eventos repetidos de receive_message e new_notification por id', async () => {
        render(
            <MemoryRouter>
                <ChatSettingsProvider>
                    <NotificationProvider>
                        <NotificationProbe />
                    </NotificationProvider>
                </ChatSettingsProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(mockSocket.on).toHaveBeenCalledWith('new_notification', expect.any(Function));
        });

        act(() => {
            triggerSocket('receive_message', {
                id: 'msg-dup-1',
                room_id: 'geral',
                user_id: 'other-1',
                user_name: 'João',
                content: 'Olá sala',
            });
            triggerSocket('receive_message', {
                id: 'msg-dup-1',
                room_id: 'geral',
                user_id: 'other-1',
                user_name: 'João',
                content: 'Olá sala',
            });
            triggerSocket('new_notification', {
                id: 'srv-1',
                type: 'message',
                title: 'Aviso Servidor',
                content: 'Conteúdo único',
            });
            triggerSocket('new_notification', {
                id: 'srv-1',
                type: 'message',
                title: 'Aviso Servidor',
                content: 'Conteúdo único',
            });
        });

        expect(await screen.findAllByText('Nova mensagem em #geral')).toHaveLength(1);
        expect(screen.getAllByText('Aviso Servidor')).toHaveLength(1);
    });

    it('suprime notificação quando a sala ou conversa direta ativa já está aberta', async () => {
        window.history.pushState({}, '', '/chat?room=geral');

        render(
            <MemoryRouter>
                <ChatSettingsProvider>
                    <NotificationProvider>
                        <NotificationProbe />
                    </NotificationProvider>
                </ChatSettingsProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(mockSocket.on).toHaveBeenCalledWith('receive_message', expect.any(Function));
        });

        act(() => {
            triggerSocket('receive_message', {
                id: 'msg-active-room',
                room_id: 'geral',
                user_id: 'other-1',
                user_name: 'João',
                content: 'Não deve notificar',
            });
        });

        expect(screen.queryByText('Nova mensagem em #geral')).not.toBeInTheDocument();

        window.history.pushState({}, '', '/directs');
        sessionStorage.setItem('skyripple_active_direct_conv', 'conv-99');

        act(() => {
            triggerSocket('receive_message', {
                id: 'dm-active',
                conversationId: 'conv-99',
                user_id: 'peer-9',
                user_name: 'Lucas',
                content: 'Mensagem na conversa aberta',
            });
        });

        expect(screen.queryByText('Nova mensagem de Lucas')).not.toBeInTheDocument();
    });

    it('dispara notificação global ao receber receive_private_invite e deduplica contra private_invite', async () => {
        render(
            <MemoryRouter>
                <ChatSettingsProvider>
                    <NotificationProvider>
                        <NotificationProbe />
                    </NotificationProvider>
                </ChatSettingsProvider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(mockSocket.on).toHaveBeenCalledWith('receive_private_invite', expect.any(Function));
        });

        act(() => {
            triggerSocket('receive_private_invite', {
                id: 'inv-1',
                from: 'Ana',
                room: 'sala-vip',
            });
            triggerSocket('private_invite', {
                id: 'inv-1',
                from: 'Ana',
                room: 'sala-vip',
            });
        });

        const invites = await screen.findAllByText('Convite para Chat Privado');
        expect(invites).toHaveLength(1);
        expect(invites[0].closest('li')).toHaveAttribute('data-link', '/chat?room=sala-vip');
    });
});
