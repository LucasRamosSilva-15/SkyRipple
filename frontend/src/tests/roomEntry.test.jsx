import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { socketListeners, mockSocket, mockApiRequest } = vi.hoisted(() => {
    const listeners = new Map();
    const socket = {
        connected: true,
        on: vi.fn((event, handler) => {
            if (!listeners.has(event)) {
                listeners.set(event, new Set());
            }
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
        connect: vi.fn(),
        disconnect: vi.fn(),
    };
    return {
        socketListeners: listeners,
        mockSocket: socket,
        mockApiRequest: vi.fn(),
    };
});

vi.mock('../socket', () => ({
    default: mockSocket,
    socket: mockSocket,
}));

vi.mock('../services/api', () => ({
    apiRequest: (...args) => mockApiRequest(...args),
    getApiBaseUrl: () => 'http://localhost:3001',
    getAuthToken: () => localStorage.getItem('chat_token'),
    clearAuthSession: vi.fn(),
}));

import Chat from '../pages/Chat';
import { ChatSettingsProvider } from '../context/ChatSettingsContext';
import { NotificationProvider } from '../context/NotificationContext';

function triggerSocketEvent(event, payload) {
    const handlers = socketListeners.get(event);
    if (!handlers) return;
    for (const handler of [...handlers]) {
        handler(payload);
    }
}

function renderChat(initialEntry = '/chat?room=room-1', { withNotifications = false } = {}) {
    const tree = withNotifications ? (
        <MemoryRouter initialEntries={[initialEntry]}>
            <ChatSettingsProvider>
                <NotificationProvider>
                    <Chat />
                </NotificationProvider>
            </ChatSettingsProvider>
        </MemoryRouter>
    ) : (
        <MemoryRouter initialEntries={[initialEntry]}>
            <ChatSettingsProvider>
                <Chat />
            </ChatSettingsProvider>
        </MemoryRouter>
    );

    return render(tree);
}

describe('Room Entry & Socket Lifecycle (Etapa 2)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        socketListeners.clear();
        localStorage.clear();
        localStorage.setItem('chat_token', 'test-token');
        localStorage.setItem('chat_userId', 'user-1');
        localStorage.setItem('chat_username', 'Tester');
        localStorage.setItem('chat_isLoggedIn', 'true');
        Element.prototype.scrollIntoView = vi.fn();
    });

    it('preserva listeners globais do NotificationContext ao desmontar Chat (socket.off com callback)', async () => {
        localStorage.setItem('chat_joinedRooms', JSON.stringify(['room-1']));

        mockApiRequest.mockImplementation(async (path) => {
            if (path === '/rooms/room-1') {
                return { id: 'room-1', name: 'Sala Geral', description: 'Teste' };
            }
            if (path === '/rooms/room-1/members') {
                return { members: [] };
            }
            if (path.startsWith('/rooms/room-1/messages')) {
                return { messages: [] };
            }
            if (path === '/notifications' || path.startsWith('/notifications')) {
                return { notifications: [] };
            }
            return {};
        });

        const { unmount } = renderChat('/chat?room=room-1', { withNotifications: true });

        await waitFor(() => {
            expect(mockSocket.emit).toHaveBeenCalledWith('joinRoom', expect.objectContaining({ roomId: 'room-1' }));
        });

        const listenersBeforeUnmount = socketListeners.get('receive_message');
        expect(listenersBeforeUnmount?.size).toBeGreaterThanOrEqual(2);

        unmount();

        const offReceiveMessageCalls = mockSocket.off.mock.calls.filter(
            ([event]) => event === 'receive_message'
        );
        expect(offReceiveMessageCalls.length).toBeGreaterThan(0);
        for (const [, handler] of offReceiveMessageCalls) {
            expect(typeof handler).toBe('function');
        }
    });

    it('nao carrega mensagens nem emite joinRoom antes de confirmar entrada na sala', async () => {
        localStorage.setItem('chat_joinedRooms', JSON.stringify([]));

        mockApiRequest.mockImplementation(async (path, options) => {
            if (path === '/rooms/room-2' && (!options || options.method === 'GET')) {
                return { id: 'room-2', name: 'Sala Privada', description: 'Confirmar entrada' };
            }
            if (path === '/rooms/room-2/join' && options?.method === 'POST') {
                return { joined: true };
            }
            if (path === '/rooms/room-2/members') {
                return { members: [] };
            }
            if (path.startsWith('/rooms/room-2/messages')) {
                return { messages: [{ id: 'm-1', content: 'Bem-vindo', user_id: 'user-2', sender: 'Ana', created_at: new Date().toISOString() }] };
            }
            return {};
        });

        renderChat('/chat?room=room-2');

        const joinButton = await screen.findByRole('button', { name: /Entrar na Sala/i });
        expect(joinButton).toBeInTheDocument();

        expect(mockApiRequest.mock.calls.some(([p]) => p.startsWith('/rooms/room-2/messages'))).toBe(false);
        expect(mockSocket.emit).not.toHaveBeenCalledWith('joinRoom', expect.objectContaining({ roomId: 'room-2' }));

        fireEvent.click(joinButton);

        await waitFor(() => {
            expect(mockApiRequest).toHaveBeenCalledWith('/rooms/room-2/join', { method: 'POST' });
        });

        await waitFor(() => {
            expect(mockApiRequest.mock.calls.some(([p]) => p.startsWith('/rooms/room-2/messages'))).toBe(true);
            expect(mockSocket.emit).toHaveBeenCalledWith('joinRoom', expect.objectContaining({ roomId: 'room-2' }));
        });

        const joined = JSON.parse(localStorage.getItem('chat_joinedRooms') || '[]');
        expect(joined).toContain('room-2');
        expect(await screen.findByText('Bem-vindo')).toBeInTheDocument();
    });

    it('remove sala de chat_joinedRooms e exibe Acesso Negado ao receber kicked_from_room', async () => {
        localStorage.setItem('chat_joinedRooms', JSON.stringify(['room-3', 'other-room']));

        mockApiRequest.mockImplementation(async (path) => {
            if (path === '/rooms/room-3') {
                return { id: 'room-3', name: 'Sala Moderada', description: 'Teste' };
            }
            if (path === '/rooms/room-3/members') {
                return { members: [] };
            }
            if (path.startsWith('/rooms/room-3/messages')) {
                return { messages: [] };
            }
            return {};
        });

        renderChat('/chat?room=room-3');

        await waitFor(() => {
            expect(mockSocket.emit).toHaveBeenCalledWith('joinRoom', expect.objectContaining({ roomId: 'room-3' }));
        });

        act(() => {
            triggerSocketEvent('kicked_from_room', {
                roomId: 'room-3',
                reason: 'Violacao das regras da sala',
            });
        });

        expect(await screen.findByText(/Acesso Negado/i)).toBeInTheDocument();
        expect(screen.getByText(/Violacao das regras da sala/i)).toBeInTheDocument();

        const joined = JSON.parse(localStorage.getItem('chat_joinedRooms') || '[]');
        expect(joined).not.toContain('room-3');
        expect(joined).toContain('other-room');
    });

    it('renderiza tela de Sala nao encontrada quando GET /rooms/:id retorna 404', async () => {
        localStorage.setItem('chat_joinedRooms', JSON.stringify(['missing-room']));

        mockApiRequest.mockImplementation(async (path) => {
            if (path === '/rooms/missing-room') {
                const err = new Error('Sala não encontrada');
                err.status = 404;
                throw err;
            }
            return {};
        });

        renderChat('/chat?room=missing-room');

        expect(await screen.findByText(/Sala não encontrada/i)).toBeInTheDocument();
        expect(mockApiRequest.mock.calls.some(([p]) => p.startsWith('/rooms/missing-room/messages'))).toBe(false);
    });
});
