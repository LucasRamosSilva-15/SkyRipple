import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import Login from '../pages/Login';
import Register from '../pages/Register';
import { apiRequest, setAuthToken } from '../services/api';
import { socket } from '../socket';
import { supabase } from '../services/supabase';

vi.mock('../services/api', () => ({
  apiRequest: vi.fn(),
  setAuthToken: vi.fn()
}));

vi.mock('../socket', () => ({
  socket: {
    auth: null,
    connect: vi.fn(),
    disconnect: vi.fn()
  }
}));

vi.mock('../services/supabase', () => ({
  supabase: {
    auth: {
      signInWithOAuth: vi.fn().mockResolvedValue({ error: null }),
      signUp: vi.fn().mockResolvedValue({ data: { user: { id: 'user-456' } }, error: null }),
      verifyOtp: vi.fn().mockResolvedValue({ data: { session: { user: { id: 'user-456', email: 'new@test.com' } }, user: { id: 'user-456', user_metadata: { name: 'New User' } } }, error: null }),
      resend: vi.fn().mockResolvedValue({ error: null }),
      onAuthStateChange: vi.fn().mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } }),
      getSession: vi.fn().mockResolvedValue({ data: { session: null } })
    }
  },
  handleGoogleSignIn: vi.fn(),
  syncOAuthUserSession: vi.fn().mockResolvedValue({ token: 'fake-jwt-register', user: { id: 'user-456', displayName: 'New User' } })
}));

const mockedNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockedNavigate
  };
});

describe('Authentication Flow Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  describe('Login Component', () => {
    it('1. Renderiza o formulário de login corretamente', () => {
      render(
        <MemoryRouter>
          <Login />
        </MemoryRouter>
      );
      expect(screen.getByPlaceholderText(/e-mail/i)).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/senha|password/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^continuar$/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /continuar com a google/i })).toBeInTheDocument();
    });

    it('2. Mostra mensagem de erro ao falhar na API', async () => {
      apiRequest.mockRejectedValue(new Error('Credenciais inválidas.'));

      render(
        <MemoryRouter>
          <Login />
        </MemoryRouter>
      );

      fireEvent.change(screen.getByPlaceholderText(/e-mail/i), { target: { value: 'teste@email.com' } });
      fireEvent.change(screen.getByPlaceholderText(/senha|password/i), { target: { value: 'senha123' } });
      fireEvent.click(screen.getByRole('button', { name: /^continuar$/i }));

      await waitFor(() => {
        expect(screen.getByText('Credenciais inválidas.')).toBeInTheDocument();
      });
    });

    it('3. Realiza o login com sucesso, atualiza localStorage, reconecta o socket e redireciona', async () => {
      apiRequest.mockResolvedValue({
        token: 'fake-jwt-token',
        user: { id: 'user-123', name: 'User Test' }
      });

      render(
        <MemoryRouter>
          <Login />
        </MemoryRouter>
      );

      fireEvent.change(screen.getByPlaceholderText(/e-mail/i), { target: { value: 'teste@email.com' } });
      fireEvent.change(screen.getByPlaceholderText(/senha|password/i), { target: { value: 'senha123' } });
      fireEvent.click(screen.getByRole('button', { name: /^continuar$/i }));

      await waitFor(() => {
        expect(apiRequest).toHaveBeenCalledWith('/auth/login', expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ email: 'teste@email.com', password: 'senha123' })
        }));
      });

      expect(setAuthToken).toHaveBeenCalledWith('fake-jwt-token');
      expect(localStorage.getItem('chat_isLoggedIn')).toBe('true');
      expect(localStorage.getItem('chat_displayName')).toBe('User Test');
      expect(localStorage.getItem('chat_uniqueUserId')).toBe('user-123');

      expect(socket.auth).toEqual({ token: 'fake-jwt-token' });
      expect(socket.disconnect).toHaveBeenCalled();
      expect(socket.connect).toHaveBeenCalled();

      expect(mockedNavigate).toHaveBeenCalledWith('/rooms');
    });

    it('4. Renderiza o botão "Continuar com a Google" e dispara o signInWithOAuth', async () => {
      render(
        <MemoryRouter>
          <Login />
        </MemoryRouter>
      );

      const googleBtn = screen.getByRole('button', { name: /continuar com a google/i });
      expect(googleBtn).toBeInTheDocument();

      fireEvent.click(googleBtn);

      expect(supabase.auth.signInWithOAuth).toHaveBeenCalledWith({
        provider: 'google',
        options: {
          redirectTo: expect.stringMatching(/\/auth\/callback$/),
        },
      });
    });
  });

  describe('Register Component', () => {
    it('1. Renderiza o formulário de cadastro', () => {
      render(
        <MemoryRouter>
          <Register />
        </MemoryRouter>
      );
      expect(screen.getByPlaceholderText(/nome de usuário/i)).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/e-mail/i)).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/senha/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^cadastrar$/i })).toBeInTheDocument();
    });

    it('2. Botão cadastrar fica desabilitado se não aceitar os termos', async () => {
      render(
        <MemoryRouter>
          <Register />
        </MemoryRouter>
      );

      fireEvent.change(screen.getByPlaceholderText(/nome de usuário/i), { target: { value: 'User' } });
      fireEvent.change(screen.getByPlaceholderText(/e-mail/i), { target: { value: 'test@test.com' } });
      fireEvent.change(screen.getByPlaceholderText(/senha/i), { target: { value: 'senha123' } });

      const submitBtn = screen.getByRole('button', { name: /^cadastrar$/i });
      expect(submitBtn).toBeDisabled();

      const checkboxes = screen.getAllByRole('checkbox');
      fireEvent.click(checkboxes[0]);
      expect(submitBtn).toBeDisabled();

      fireEvent.click(checkboxes[1]);
      expect(submitBtn).not.toBeDisabled();
    });

    it('3. Realiza cadastro com sucesso através do fluxo de 2 etapas (signUp e verifyOtp)', async () => {
      supabase.auth.signUp.mockResolvedValue({
        data: { user: { id: 'user-456' } },
        error: null
      });
      supabase.auth.verifyOtp.mockResolvedValue({
        data: {
          session: { user: { id: 'user-456', email: 'new@test.com' } },
          user: { id: 'user-456', user_metadata: { name: 'New User' } }
        },
        error: null
      });

      render(
        <MemoryRouter>
          <Register />
        </MemoryRouter>
      );

      fireEvent.change(screen.getByPlaceholderText(/nome de usuário/i), { target: { value: 'New User' } });
      fireEvent.change(screen.getByPlaceholderText(/e-mail/i), { target: { value: 'new@test.com' } });
      fireEvent.change(screen.getByPlaceholderText(/senha/i), { target: { value: 'senha123' } });

      const checkboxes = screen.getAllByRole('checkbox');
      fireEvent.click(checkboxes[0]);
      fireEvent.click(checkboxes[1]);

      fireEvent.click(screen.getByRole('button', { name: /^cadastrar$/i }));

      await waitFor(() => {
        expect(supabase.auth.signUp).toHaveBeenCalledWith({
          email: 'new@test.com',
          password: 'senha123',
          options: {
            data: {
              name: 'New User',
              full_name: 'New User'
            }
          }
        });
      });

      expect(await screen.findByText(/verificação de e-mail/i)).toBeInTheDocument();
      expect(screen.getByText(/new@test\.com/i)).toBeInTheDocument();

      const otpInputs = screen.getAllByRole('textbox');
      expect(otpInputs.length).toBe(6);
      ['1', '2', '3', '4', '5', '6'].forEach((digit, i) => {
        fireEvent.change(otpInputs[i], { target: { value: digit } });
      });

      await waitFor(() => {
        expect(supabase.auth.verifyOtp).toHaveBeenCalledWith({
          email: 'new@test.com',
          token: '123456',
          type: 'signup'
        });
      });

      expect(localStorage.getItem('chat_isLoggedIn')).toBe('true');
      expect(mockedNavigate).toHaveBeenCalledWith('/rooms');
    });

    it('4. Renderiza o botão "Continuar com a Google" e dispara o signInWithOAuth', async () => {
      render(
        <MemoryRouter>
          <Register />
        </MemoryRouter>
      );

      const googleBtn = screen.getByRole('button', { name: /continuar com a google/i });
      expect(googleBtn).toBeInTheDocument();

      fireEvent.click(googleBtn);

      expect(supabase.auth.signInWithOAuth).toHaveBeenCalledWith({
        provider: 'google',
        options: {
          redirectTo: expect.stringMatching(/\/auth\/callback$/),
        },
      });
    });
  });
});
