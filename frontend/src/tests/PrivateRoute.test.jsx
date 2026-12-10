import { render, screen, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import PrivateRoute from '../components/PrivateRoute';
import { socket } from '../socket';
import { logoutAuthSession } from '../services/api';

vi.mock('../socket', () => ({
  socket: {
    connected: false,
    auth: null,
    connect: vi.fn()
  }
}));

function makeJwt(payload) {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const body = btoa(JSON.stringify(payload))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${header}.${body}.signature`;
}

const MockChild = () => <div>Acesso Permitido</div>;
const MockLogin = () => <div>Página de Login</div>;

describe('PrivateRoute Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    socket.connected = false;
  });

  it('1. Redireciona para /login se o usuário NÃO estiver logado', () => {
    render(
      <MemoryRouter initialEntries={['/protected']}>
        <Routes>
          <Route path="/login" element={<MockLogin />} />
          <Route path="/protected" element={<PrivateRoute><MockChild /></PrivateRoute>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Página de Login')).toBeInTheDocument();
    expect(screen.queryByText('Acesso Permitido')).not.toBeInTheDocument();
    expect(socket.connect).not.toHaveBeenCalled();
  });

  it('2. Renderiza o conteúdo se o usuário ESTIVER logado com JWT válido e conecta o socket dinamicamente', () => {
    const validToken = makeJwt({ id: 'u1', exp: Math.floor(Date.now() / 1000) + 3600 });
    localStorage.setItem('chat_isLoggedIn', 'true');
    localStorage.setItem('chat_token', validToken);

    render(
      <MemoryRouter initialEntries={['/protected']}>
        <Routes>
          <Route path="/login" element={<MockLogin />} />
          <Route path="/protected" element={<PrivateRoute><MockChild /></PrivateRoute>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Acesso Permitido')).toBeInTheDocument();
    expect(screen.queryByText('Página de Login')).not.toBeInTheDocument();
    expect(socket.auth).toBeNull();
    expect(socket.connect).toHaveBeenCalled();
  });

  it('3. Renderiza o conteúdo sem reconectar o socket caso ele já esteja conectado', () => {
    const validToken = makeJwt({ id: 'u1', exp: Math.floor(Date.now() / 1000) + 3600 });
    localStorage.setItem('chat_isLoggedIn', 'true');
    localStorage.setItem('chat_token', validToken);
    socket.connected = true;

    render(
      <MemoryRouter initialEntries={['/protected']}>
        <Routes>
          <Route path="/protected" element={<PrivateRoute><MockChild /></PrivateRoute>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Acesso Permitido')).toBeInTheDocument();
    expect(socket.connect).not.toHaveBeenCalled();
  });

  it('4. Redireciona para /login se chat_token estiver ausente mesmo com socket.connected = true', () => {
    localStorage.setItem('chat_isLoggedIn', 'true');
    socket.connected = true;

    render(
      <MemoryRouter initialEntries={['/protected']}>
        <Routes>
          <Route path="/login" element={<MockLogin />} />
          <Route path="/protected" element={<PrivateRoute><MockChild /></PrivateRoute>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Página de Login')).toBeInTheDocument();
    expect(screen.queryByText('Acesso Permitido')).not.toBeInTheDocument();
  });

  it('5. Bloqueia e limpa chat_token expirado sem renderizar filhos protegidos', () => {
    const expiredToken = makeJwt({ id: 'u1', exp: Math.floor(Date.now() / 1000) - 120 });
    localStorage.setItem('chat_isLoggedIn', 'true');
    localStorage.setItem('chat_token', expiredToken);

    render(
      <MemoryRouter initialEntries={['/protected']}>
        <Routes>
          <Route path="/login" element={<MockLogin />} />
          <Route path="/protected" element={<PrivateRoute><MockChild /></PrivateRoute>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Página de Login')).toBeInTheDocument();
    expect(screen.queryByText('Acesso Permitido')).not.toBeInTheDocument();
    expect(localStorage.getItem('chat_token')).toBeNull();
    expect(localStorage.getItem('chat_isLoggedIn')).toBeNull();
  });

  it('6. Redireciona para /login quando chat_token é removido em outra aba (evento storage)', () => {
    const validToken = makeJwt({ id: 'u1', exp: Math.floor(Date.now() / 1000) + 3600 });
    localStorage.setItem('chat_isLoggedIn', 'true');
    localStorage.setItem('chat_token', validToken);

    render(
      <MemoryRouter initialEntries={['/protected']}>
        <Routes>
          <Route path="/login" element={<MockLogin />} />
          <Route path="/protected" element={<PrivateRoute><MockChild /></PrivateRoute>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Acesso Permitido')).toBeInTheDocument();

    act(() => {
      localStorage.removeItem('chat_token');
      window.dispatchEvent(new StorageEvent('storage', { key: 'chat_token', newValue: null }));
    });

    expect(screen.getByText('Página de Login')).toBeInTheDocument();
    expect(screen.queryByText('Acesso Permitido')).not.toBeInTheDocument();
  });

  it('7. logoutAuthSession chama POST /api/auth/logout antes de limpar a sessão local', async () => {
    const validToken = makeJwt({ id: 'u1', exp: Math.floor(Date.now() / 1000) + 3600 });
    localStorage.setItem('chat_token', validToken);
    localStorage.setItem('chat_isLoggedIn', 'true');

    const callOrder = [];
    const fetchMock = vi.fn().mockImplementation(async (url, opts) => {
      callOrder.push({ url: String(url), method: opts?.method, tokenAtCall: localStorage.getItem('chat_token') });
      return {
        ok: true,
        status: 200,
        json: async () => ({ success: true }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    await logoutAuthSession();

    expect(callOrder).toHaveLength(1);
    expect(callOrder[0].url).toMatch(/\/auth\/logout$/);
    expect(callOrder[0].method).toBe('POST');
    expect(callOrder[0].tokenAtCall).toBe(validToken);
    expect(localStorage.getItem('chat_token')).toBeNull();
    expect(localStorage.getItem('chat_isLoggedIn')).toBeNull();

    vi.unstubAllGlobals();
  });
});
