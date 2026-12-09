import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ChatSettingsProvider } from '../context/ChatSettingsContext';
import { NotificationProvider } from '../context/NotificationContext';
import ChatQuickSettings from '../components/ChatQuickSettings';
import Settings from '../pages/Settings';
import Chat from '../pages/Chat';
import { socket } from '../socket';
import { apiRequest } from '../services/api';

vi.mock('../socket', () => ({
  socket: {
    connected: true,
    on: vi.fn(),
    off: vi.fn(),
    emit: vi.fn(),
    connect: vi.fn(),
    disconnect: vi.fn(),
    auth: {}
  }
}));

vi.mock('../services/api', () => ({
  BACKEND_URL: 'http://localhost:3001',
  API_URL: 'http://localhost:3001/api',
  getAuthToken: () => 'fake-token',
  apiRequest: vi.fn()
}));

describe('ChatSettingsProvider & Ajustes Rápidos', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    localStorage.setItem('chat_uniqueUserId', 'user-1');
    localStorage.setItem('chat_displayName', 'Lucas');
  });

  it('1. Sincroniza alternância entre ChatQuickSettings e Settings em tempo real', () => {
    localStorage.setItem('chat_notifSound', 'false');

    render(
      <MemoryRouter>
        <ChatSettingsProvider>
          <NotificationProvider>
            <ChatQuickSettings />
            <Settings />
          </NotificationProvider>
        </ChatSettingsProvider>
      </MemoryRouter>
    );

    expect(localStorage.getItem('chat_soundEnabled')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: /^Notificações$/i }));

    const enterQuickBtn = screen.getByRole('button', { name: /alternar enter para enviar/i });
    const enterSettingsBtn = screen.getByRole('button', { name: /enter envia mensagens/i });
    expect(enterSettingsBtn.className).toContain('bg-sky-500');

    fireEvent.click(enterQuickBtn);
    expect(localStorage.getItem('chat_enterToSend')).toBe('false');
    expect(enterSettingsBtn.className).toContain('bg-slate-300');

    const timeSettingsBtn = screen.getByRole('button', { name: /exibir horários nas mensagens/i });
    fireEvent.click(timeSettingsBtn);
    expect(localStorage.getItem('chat_showTimestamps')).toBe('false');
  });

  it('2. Respeita Enter vs Shift+Enter vs Ctrl+Enter e oculta horários no Chat', async () => {
    localStorage.setItem('chat_joinedRooms', JSON.stringify(['geral']));
    apiRequest.mockImplementation((url) => {
      if (String(url).includes('/messages')) {
        return Promise.resolve({
          messages: [
            {
              id: 'm1',
              content: 'Olá sala',
              user_id: 'user-2',
              sender_name: 'Maria',
              created_at: '2026-12-09T10:30:00.000Z'
            }
          ]
        });
      }
      if (String(url).includes('/rooms/')) {
        return Promise.resolve({ id: 'geral', name: 'Geral', messages: [] });
      }
      return Promise.resolve([]);
    });

    render(
      <MemoryRouter initialEntries={['/chat?room=geral']}>
        <ChatSettingsProvider>
          <NotificationProvider>
            <ChatQuickSettings />
            <Chat />
          </NotificationProvider>
        </ChatSettingsProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Olá sala')).toBeInTheDocument();
    });

    const expectedTime = new Date('2026-12-09T10:30:00.000Z').toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit'
    });
    expect(screen.getByText(expectedTime)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /alternar exibição de horários/i })[0]);
    expect(screen.queryByText(expectedTime)).not.toBeInTheDocument();

    const textarea = screen.getByPlaceholderText('Digite uma mensagem...');
    fireEvent.change(textarea, { target: { value: 'Msg com Enter' } });
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: true });
    expect(socket.emit).not.toHaveBeenCalledWith('send_message', expect.anything());

    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: false });
    expect(socket.emit).toHaveBeenCalledWith(
      'send_message',
      expect.objectContaining({ content: 'Msg com Enter' })
    );

    socket.emit.mockClear();
    fireEvent.click(screen.getAllByRole('button', { name: /alternar enter para enviar/i })[0]);
    fireEvent.change(textarea, { target: { value: 'Msg com Ctrl+Enter' } });

    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: false });
    expect(socket.emit).not.toHaveBeenCalledWith('send_message', expect.anything());

    fireEvent.keyDown(textarea, { key: 'Enter', ctrlKey: true });
    expect(socket.emit).toHaveBeenCalledWith(
      'send_message',
      expect.objectContaining({ content: 'Msg com Ctrl+Enter' })
    );
  });
});
