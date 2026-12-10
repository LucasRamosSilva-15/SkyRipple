import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

import AdminRoute from '../components/AdminRoute';
import AdminLogin from '../pages/AdminLogin';
import Admin from '../pages/Admin';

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

describe('Admin Authentication & Route Guard (Etapa 2)', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();
    });

    it('AdminRoute bloqueia e limpa token expirado ou com role !== admin', () => {
        const expiredToken = makeJwt({
            id: 'admin-system',
            role: 'admin',
            exp: Math.floor(Date.now() / 1000) - 60,
        });
        localStorage.setItem('admin_token', expiredToken);

        const { unmount } = render(
            <MemoryRouter initialEntries={['/admin']}>
                <Routes>
                    <Route path="/admin-login" element={<div>Login Admin Screen</div>} />
                    <Route
                        path="/admin"
                        element={
                            <AdminRoute>
                                <div>Protected Admin Content</div>
                            </AdminRoute>
                        }
                    />
                </Routes>
            </MemoryRouter>
        );

        expect(screen.getByText('Login Admin Screen')).toBeInTheDocument();
        expect(screen.queryByText('Protected Admin Content')).not.toBeInTheDocument();
        expect(localStorage.getItem('admin_token')).toBeNull();
        unmount();

        const userRoleToken = makeJwt({
            id: 'user-1',
            role: 'user',
            exp: Math.floor(Date.now() / 1000) + 3600,
        });
        localStorage.setItem('admin_token', userRoleToken);

        render(
            <MemoryRouter initialEntries={['/admin']}>
                <Routes>
                    <Route path="/admin-login" element={<div>Login Admin Screen</div>} />
                    <Route
                        path="/admin"
                        element={
                            <AdminRoute>
                                <div>Protected Admin Content</div>
                            </AdminRoute>
                        }
                    />
                </Routes>
            </MemoryRouter>
        );

        expect(screen.getByText('Login Admin Screen')).toBeInTheDocument();
        expect(localStorage.getItem('admin_token')).toBeNull();
    });

    it('AdminRoute libera acesso com admin_token válido (role=admin e não expirado)', () => {
        const validAdminToken = makeJwt({
            id: 'admin-system',
            role: 'admin',
            exp: Math.floor(Date.now() / 1000) + 3600,
        });
        localStorage.setItem('admin_token', validAdminToken);

        render(
            <MemoryRouter initialEntries={['/admin']}>
                <Routes>
                    <Route path="/admin-login" element={<div>Login Admin Screen</div>} />
                    <Route
                        path="/admin"
                        element={
                            <AdminRoute>
                                <div>Protected Admin Content</div>
                            </AdminRoute>
                        }
                    />
                </Routes>
            </MemoryRouter>
        );

        expect(screen.getByText('Protected Admin Content')).toBeInTheDocument();
    });

    it('AdminLogin usa autoComplete=current-password e exibe role=alert no erro', async () => {
        const fetchMock = vi.fn().mockResolvedValue({
            ok: false,
            status: 401,
            statusText: 'Unauthorized',
            text: async () => JSON.stringify({ error: 'Senha de administrador incorreta' }),
            json: async () => ({ error: 'Senha de administrador incorreta' }),
        });
        vi.stubGlobal('fetch', fetchMock);

        render(
            <MemoryRouter initialEntries={['/admin-login']}>
                <Routes>
                    <Route path="/admin-login" element={<AdminLogin />} />
                    <Route path="/admin" element={<div>Admin Panel</div>} />
                </Routes>
            </MemoryRouter>
        );

        const pwdInput = screen.getByLabelText(/Senha Mestra/i);
        expect(pwdInput).toHaveAttribute('autocomplete', 'current-password');

        fireEvent.change(pwdInput, { target: { value: 'wrong-pass' } });
        fireEvent.click(screen.getByRole('button', { name: /Acessar Painel/i }));

        const alertEl = await screen.findByRole('alert');
        expect(alertEl).toHaveTextContent(/Senha de administrador incorreta/i);
        expect(alertEl).toHaveAttribute('aria-live', 'polite');

        vi.unstubAllGlobals();
    });

    it('Sair do Painel em Admin.jsx chama POST /admin/logout, remove admin_token e preserva chat_token', async () => {
        const validAdminToken = makeJwt({
            id: 'admin-system',
            role: 'admin',
            exp: Math.floor(Date.now() / 1000) + 3600,
        });
        localStorage.setItem('admin_token', validAdminToken);
        localStorage.setItem('chat_token', 'user-session-token');

        const fetchMock = vi.fn().mockImplementation(async (url, opts) => {
            if (String(url).endsWith('/admin/logout')) {
                return {
                    ok: true,
                    status: 200,
                    text: async () => JSON.stringify({ success: true }),
                };
            }
            if (String(url).endsWith('/stats')) {
                return {
                    ok: true,
                    status: 200,
                    text: async () => JSON.stringify({ total_users: 10, active_rooms: 3, pending_reports: 1, active_bans: 0 }),
                };
            }
            return {
                ok: true,
                status: 200,
                text: async () => JSON.stringify([]),
            };
        });
        vi.stubGlobal('fetch', fetchMock);

        render(
            <MemoryRouter initialEntries={['/admin']}>
                <Routes>
                    <Route path="/admin" element={<Admin />} />
                    <Route path="/admin-login" element={<div>Admin Login Redirected</div>} />
                </Routes>
            </MemoryRouter>
        );

        const logoutBtn = await screen.findByRole('button', { name: /Sair do Painel/i });
        fireEvent.click(logoutBtn);

        await waitFor(() => {
            expect(screen.getByText('Admin Login Redirected')).toBeInTheDocument();
        });

        const logoutCalls = fetchMock.mock.calls.filter(
            ([url, opts]) => String(url).endsWith('/admin/logout') && opts?.method === 'POST'
        );
        expect(logoutCalls).toHaveLength(1);
        expect(logoutCalls[0][1].headers.Authorization).toBe(`Bearer ${validAdminToken}`);
        expect(localStorage.getItem('admin_token')).toBeNull();
        expect(localStorage.getItem('chat_token')).toBe('user-session-token');

        vi.unstubAllGlobals();
    });
});
