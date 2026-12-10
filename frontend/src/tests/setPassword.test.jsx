import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import SetPassword from '../pages/SetPassword';
import PrivateRoute from '../components/PrivateRoute';
import { apiRequest } from '../services/api';

vi.mock('../services/api', () => ({
  apiRequest: vi.fn(),
  getAuthToken: () => localStorage.getItem('chat_token'),
  isValidAuthToken: (t) => Boolean(t),
  clearAuthSession: vi.fn()
}));

vi.mock('../socket', () => ({
  socket: {
    connected: true,
    auth: null,
    connect: vi.fn(),
    disconnect: vi.fn()
  }
}));

const mockedNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockedNavigate
  };
});

describe('SetPassword Page & OAuth Guard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('1. Renderiza tela compacta, exibe força da senha e salva via /auth/set-password', async () => {
    localStorage.setItem('chat_needsPassword', 'true');
    localStorage.setItem('chat_email', 'google@example.com');
    localStorage.setItem('chat_displayName', 'Lucas Google');
    apiRequest.mockResolvedValueOnce({ email: 'google@example.com', hasPassword: false });
    apiRequest.mockResolvedValueOnce({ message: 'Senha definida com sucesso.', user: { hasPassword: true } });

    render(
      <MemoryRouter initialEntries={['/set-password']}>
        <SetPassword />
      </MemoryRouter>
    );

    expect(screen.getByText('Defina sua senha')).toBeInTheDocument();
    expect(screen.getByText('Lucas Google')).toBeInTheDocument();
    expect(screen.getByText('google@example.com')).toBeInTheDocument();

    const input = screen.getByPlaceholderText('Senha');
    fireEvent.change(input, { target: { value: '123' } });
    expect(screen.getByText('Fraca')).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'SenhaForte#2026' } });
    expect(screen.getByText('Forte')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /salvar senha e continuar/i }));

    await waitFor(() => {
      expect(apiRequest).toHaveBeenCalledWith('/auth/set-password', {
        method: 'POST',
        body: JSON.stringify({ password: 'SenhaForte#2026' })
      });
    });

    expect(localStorage.getItem('chat_needsPassword')).toBeNull();
    expect(mockedNavigate).toHaveBeenCalledWith('/rooms', { replace: true });
  });

  it('2. PrivateRoute redireciona /rooms para /set-password enquanto chat_needsPassword for true', () => {
    localStorage.setItem('chat_isLoggedIn', 'true');
    localStorage.setItem('chat_token', 'jwt-oauth');
    localStorage.setItem('chat_needsPassword', 'true');

    render(
      <MemoryRouter initialEntries={['/rooms']}>
        <Routes>
          <Route path="/rooms" element={<PrivateRoute><div>Salas</div></PrivateRoute>} />
          <Route path="/set-password" element={<div>Tela Definir Senha</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Tela Definir Senha')).toBeInTheDocument();
    expect(screen.queryByText('Salas')).not.toBeInTheDocument();
  });
});
