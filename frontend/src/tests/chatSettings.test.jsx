import React from 'react';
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

  it('1. Sincroniza alternância entre ChatQuickSettings e Settings em tempo real (inclusive em StrictMode)', () => {
    localStorage.setItem('chat_notifSound', 'false');

    render(
      <React.StrictMode>
        <MemoryRouter>
          <ChatSettingsProvider>
            <NotificationProvider>
              <ChatQuickSettings />
              <Settings />
            </NotificationProvider>
          </ChatSettingsProvider>
        </MemoryRouter>
      </React.StrictMode>
    );

    expect(localStorage.getItem('chat_soundEnabled')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: /^Notificações$/i }));

    const enterQuickBtn = screen.getByRole('switch', { name: /alternar enter para enviar/i });
    const enterSettingsBtn = screen.getByRole('switch', { name: /enter envia mensagens/i });
    expect(enterQuickBtn).toHaveAttribute('aria-checked', 'true');
    expect(enterSettingsBtn).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(enterQuickBtn);
    expect(enterQuickBtn).toHaveAttribute('aria-checked', 'false');
    expect(enterSettingsBtn).toHaveAttribute('aria-checked', 'false');
    expect(localStorage.getItem('chat_enterToSend')).toBe('false');

    fireEvent.click(enterQuickBtn);
    expect(enterQuickBtn).toHaveAttribute('aria-checked', 'true');
    expect(enterSettingsBtn).toHaveAttribute('aria-checked', 'true');
    expect(localStorage.getItem('chat_enterToSend')).toBe('true');

    const soundQuickBtn = screen.getByRole('switch', { name: /alternar sons de notificações/i });
    const soundSettingsBtn = screen.getByRole('switch', { name: /sons de notificação/i });
    expect(soundQuickBtn).toHaveAttribute('aria-checked', 'false');
    expect(soundSettingsBtn).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(soundQuickBtn);
    expect(soundQuickBtn).toHaveAttribute('aria-checked', 'true');
    expect(soundSettingsBtn).toHaveAttribute('aria-checked', 'true');
    expect(localStorage.getItem('chat_soundEnabled')).toBe('true');

    fireEvent.click(soundQuickBtn);
    expect(soundQuickBtn).toHaveAttribute('aria-checked', 'false');
    expect(soundSettingsBtn).toHaveAttribute('aria-checked', 'false');
    expect(localStorage.getItem('chat_soundEnabled')).toBe('false');

    const timeQuickBtn = screen.getByRole('switch', { name: /alternar exibição de horários/i });
    const timeSettingsBtn = screen.getByRole('switch', { name: /exibir horários nas mensagens/i });
    expect(timeQuickBtn).toHaveAttribute('aria-checked', 'true');
    expect(timeSettingsBtn).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(timeQuickBtn);
    expect(timeQuickBtn).toHaveAttribute('aria-checked', 'false');
    expect(timeSettingsBtn).toHaveAttribute('aria-checked', 'false');
    expect(localStorage.getItem('chat_showTimestamps')).toBe('false');

    fireEvent.click(timeSettingsBtn);
    expect(timeQuickBtn).toHaveAttribute('aria-checked', 'true');
    expect(timeSettingsBtn).toHaveAttribute('aria-checked', 'true');
    expect(localStorage.getItem('chat_showTimestamps')).toBe('true');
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
    expect(screen.getByText(new RegExp(expectedTime))).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('switch', { name: /alternar exibição de horários/i })[0]);
    expect(screen.queryByText(new RegExp(expectedTime))).not.toBeInTheDocument();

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
    fireEvent.click(screen.getAllByRole('switch', { name: /alternar enter para enviar/i })[0]);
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
