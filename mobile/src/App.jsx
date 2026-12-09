import React, { useState, useEffect, useRef } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import MobileBottomNav from './components/mobile/MobileBottomNav';
import MobileSheet from './components/mobile/MobileSheet';
import MobileRooms from './pages/Rooms';
import MobileChat from './pages/Chat';
import MobileDirects from './pages/Directs';
import MobileProfile from './pages/Profile';
import MobileSettings from './pages/Settings';
import MobileFavorites from './pages/Favorites';
import MobileFeedback from './pages/Feedback';
import MobileSuporte from './pages/Suporte';
import MobileLogin from './pages/Login';
import MobileRegister from './pages/Register';
import MobileForgotPassword from './pages/ForgotPassword';
import MobileSetPassword from './pages/SetPassword';
import PrivateRoute from './components/PrivateRoute';
import { NotificationProvider, useNotifications } from './context/NotificationContext';
import { supabase, syncOAuthUserSession } from './services/supabase';
import { apiRequest, clearAuthSession, getAuthToken, setAuthToken } from './services/api';
import {
  hydrateSession,
  getSessionValue,
  setSessionValue,
  removeSessionValue
} from './services/sessionStorage';
import { socket } from './services/socket';
import { initIdentity, clearCryptoCache } from './services/directCrypto';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Keyboard, KeyboardResize } from '@capacitor/keyboard';
import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';

function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const syncedSessionRef = useRef(null);
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isDirectChatOpen, setIsDirectChatOpen] = useState(false);
  const isChatScreen = location.pathname.startsWith('/chat');
  const isAuthScreen = ['/login', '/register', '/forgot-password', '/set-password'].includes(location.pathname);
  const isInsideChat = isChatScreen || (location.pathname === '/directs' && isDirectChatOpen);
  const showBottomNav = !isInsideChat && !isAuthScreen;

  useEffect(() => {
    const setupDeepLinkListener = async () => {
      try {
        const handle = await CapApp.addListener('appUrlOpen', async (event) => {
          try {
            const rawUrl = event?.url;
            if (!rawUrl) return;

            const formattedUrl = rawUrl.replace('#', '?');
            let urlObj;
            try {
              urlObj = new URL(formattedUrl);
            } catch (parseErr) {
              const queryPart = formattedUrl.includes('?') ? formattedUrl.substring(formattedUrl.indexOf('?')) : '';
              urlObj = new URL('https://auth' + queryPart);
            }

            const isAuthCallback =
              urlObj.host === 'auth' ||
              urlObj.pathname.includes('callback') ||
              rawUrl.startsWith('skyripple://') ||
              rawUrl.startsWith('com.skyripple.app://');

            if (isAuthCallback) {
              await Browser.close().catch(() => {});

              const code = urlObj.searchParams.get('code');
              const state = urlObj.searchParams.get('state');
              const expectedState = getSessionValue('oauth_state');

              if (expectedState && state !== expectedState) {
                console.warn('[DeepLink] Estado OAuth inválido ou divergente.');
                removeSessionValue('oauth_state');
                return;
              }
              removeSessionValue('oauth_state');

              if (code) {
                const exchanged = await apiRequest('/auth/oauth-exchange', {
                  method: 'POST',
                  body: JSON.stringify({ code })
                });

                if (exchanged?.token) {
                  setAuthToken(exchanged.token);
                  setSessionValue('chat_isLoggedIn', 'true');
                  setSessionValue('chat_auth_provider', 'supabase');

                  const parsedUser = exchanged.user;
                  if (parsedUser) {
                    const primaryId = parsedUser.id || parsedUser.userId || '';
                    const realName =
                      parsedUser.displayName ||
                      parsedUser.name ||
                      (parsedUser.email ? parsedUser.email.split('@')[0] : 'Usuário');
                    const usernameHandle =
                      parsedUser.username ||
                      (parsedUser.email ? parsedUser.email.split('@')[0] : 'usuario');

                    const normalizedUser = {
                      ...parsedUser,
                      id: primaryId,
                      userId: primaryId,
                      displayName: realName,
                      name: realName,
                      username: usernameHandle,
                      handle: usernameHandle
                    };

                    setSessionValue('user', JSON.stringify(normalizedUser));
                    setSessionValue('chat_displayName', realName);
                    if (parsedUser.email) {
                      setSessionValue('chat_email', parsedUser.email);
                    }
                    if (parsedUser.hasPassword === false) {
                      setSessionValue('chat_needsPassword', 'true');
                    } else {
                      removeSessionValue('chat_needsPassword');
                    }
                    if (primaryId) {
                      setSessionValue('chat_uniqueUserId', primaryId);
                    }
                    if (parsedUser.profilePhoto) {
                      setSessionValue('chat_profilePhoto', parsedUser.profilePhoto);
                    }
                  }

                  if (exchanged.supabaseAccessToken && exchanged.supabaseRefreshToken) {
                    try {
                      await supabase.auth.setSession({
                        access_token: exchanged.supabaseAccessToken,
                        refresh_token: exchanged.supabaseRefreshToken
                      });
                    } catch (supabaseErr) {
                      console.warn('[DeepLink] Erro ao sincronizar sessão Supabase:', supabaseErr);
                    }
                  }

                  if (socket) {
                    socket.auth = (cb) => cb({ token: getAuthToken() });
                    socket.disconnect();
                    socket.connect();
                  }

                  window.dispatchEvent(new Event('profileUpdated'));
                  navigate(parsedUser?.hasPassword === false ? '/set-password' : '/rooms', { replace: true });
                }
              }
            }
          } catch (err) {
            console.error('[DeepLink] Erro ao processar URL de autenticação:', err);
          }
        });

        return handle;
      } catch (e) {
        console.warn('[DeepLink] Falha ao registrar listener CapApp:', e);
        return null;
      }
    };

    const listenerPromise = setupDeepLinkListener();
    let backgroundDisconnectTimer = null;
    const stateListenerPromise = CapApp.addListener('appStateChange', ({ isActive }) => {
      try {
        if (!isActive) {
          if (backgroundDisconnectTimer) {
            clearTimeout(backgroundDisconnectTimer);
          }
          backgroundDisconnectTimer = setTimeout(() => {
            if (socket?.connected) {
              socket.disconnect();
            }
            backgroundDisconnectTimer = null;
          }, 9000);
        } else {
          if (backgroundDisconnectTimer) {
            clearTimeout(backgroundDisconnectTimer);
            backgroundDisconnectTimer = null;
          }
          const token = localStorage.getItem('chat_token');
          if (token && socket) {
            socket.auth = (cb) => cb({ token: localStorage.getItem('chat_token') });
            if (!socket.connected) {
              socket.connect();
            } else {
              socket.emit('request_online_users');
            }
          }
        }
      } catch {}
    }).catch(() => null);

    return () => {
      if (backgroundDisconnectTimer) {
        clearTimeout(backgroundDisconnectTimer);
      }
      listenerPromise.then((handle) => handle?.remove?.()).catch(() => {});
      stateListenerPromise.then((handle) => handle?.remove?.()).catch(() => {});
    };
  }, [navigate]);

  useEffect(() => {
    const publishKey = () => {
      const id = localStorage.getItem('chat_uniqueUserId');
      if (id && localStorage.getItem('chat_token')) {
        initIdentity(id);
      }
    };
    publishKey();
    window.addEventListener('profileUpdated', publishKey);
    return () => window.removeEventListener('profileUpdated', publishKey);
  }, []);

  useEffect(() => {
    if (location.pathname !== '/directs') {
      setIsDirectChatOpen(false);
    }
  }, [location.pathname]);

  useEffect(() => {
    const backListenerPromise = CapApp.addListener('backButton', ({ canGoBack }) => {
      if (isNotificationsOpen) {
        setIsNotificationsOpen(false);
        return;
      }

      const evt = new CustomEvent('androidBackButton', { cancelable: true });
      const notCancelled = window.dispatchEvent(evt);
      if (!notCancelled) {
        return;
      }

      const rootPaths = ['/rooms', '/login', '/set-password'];
      if (rootPaths.includes(location.pathname) || !canGoBack) {
        if (typeof CapApp.minimizeApp === 'function') {
          CapApp.minimizeApp().catch(() => CapApp.exitApp?.().catch(() => {}));
        } else {
          CapApp.exitApp?.().catch(() => {});
        }
        return;
      }

      navigate(-1);
    }).catch(() => null);

    return () => {
      backListenerPromise.then((handle) => handle?.remove?.()).catch(() => {});
    };
  }, [isNotificationsOpen, location.pathname, navigate]);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      const currentPath = location.pathname || window.location.pathname;

      if (event === 'PASSWORD_RECOVERY' || currentPath === '/forgot-password') {
        return;
      }

      if (event === 'SIGNED_OUT' || (!session && event !== 'INITIAL_SESSION')) {
        const authProvider = getSessionValue('chat_auth_provider');
        const hasLocalToken = Boolean(getAuthToken());
        if (authProvider === 'local' || (authProvider !== 'supabase' && hasLocalToken)) {
          return;
        }
        syncedSessionRef.current = null;
        Object.keys(localStorage).forEach((key) => {
          if (
            key.startsWith('sb-') ||
            key.includes('token') ||
            key.includes('user') ||
            key.includes('auth') ||
            key.includes('skyripple')
          ) {
            localStorage.removeItem(key);
          }
        });
        sessionStorage.clear();
        clearCryptoCache();
        clearAuthSession();
        return;
      }

      if (session?.access_token && syncedSessionRef.current !== session.access_token) {
        syncedSessionRef.current = session.access_token;

        const existingToken = localStorage.getItem('chat_token');
        if (!existingToken) {
          try {
            const synced = await syncOAuthUserSession(session);
            if (synced?.token) {
              if (window.location.hash) {
                window.history.replaceState(null, '', window.location.pathname);
              }
              navigate('/rooms', { replace: true });
            }
          } catch (err) {
            console.warn('Sincronização OAuth adiada ou limitada:', err.message);
          }
        } else if (['/login', '/register', '/'].includes(currentPath)) {
          if (window.location.hash) {
            window.history.replaceState(null, '', window.location.pathname);
          }
          navigate('/rooms', { replace: true });
        }
      }
    });

    return () => subscription?.unsubscribe();
  }, [navigate, location.pathname]);

  return (
    <div className="h-full min-h-screen max-h-[100dvh] bg-slate-200/60 dark:bg-slate-950 flex justify-center font-sans select-none overflow-hidden">
      <div className="w-full max-w-md h-full min-h-0 bg-slate-100 dark:bg-slate-900 flex flex-col relative shadow-2xl overflow-hidden">
        <Routes>
          <Route path="/login" element={<MobileLogin />} />
          <Route path="/register" element={<MobileRegister />} />
          <Route path="/forgot-password" element={<MobileForgotPassword />} />
          <Route path="/" element={<Navigate to="/rooms" replace />} />

          <Route element={<PrivateRoute />}>
            <Route path="/set-password" element={<MobileSetPassword />} />
            <Route path="/rooms" element={<MobileRooms onOpenNotifications={() => setIsNotificationsOpen(true)} unreadCount={unreadCount} />} />
            <Route path="/chat" element={<MobileChat />} />
            <Route path="/chat/:roomId" element={<MobileChat />} />
            <Route path="/directs" element={<MobileDirects onOpenNotifications={() => setIsNotificationsOpen(true)} unreadCount={unreadCount} onChatOpenChange={setIsDirectChatOpen} />} />
            <Route path="/profile" element={<MobileProfile onOpenNotifications={() => setIsNotificationsOpen(true)} unreadCount={unreadCount} />} />
            <Route path="/settings" element={<MobileSettings onOpenNotifications={() => setIsNotificationsOpen(true)} unreadCount={unreadCount} />} />
            <Route path="/favorites" element={<MobileFavorites />} />
            <Route path="/feedback" element={<MobileFeedback />} />
            <Route path="/support" element={<MobileSuporte />} />
            <Route path="/suporte" element={<MobileSuporte />} />
          </Route>

          <Route path="*" element={<Navigate to="/rooms" replace />} />
        </Routes>

        {showBottomNav && (
          <MobileBottomNav
            unreadCount={unreadCount}
            onOpenNotifications={() => setIsNotificationsOpen(true)}
          />
        )}

        <MobileSheet
          isOpen={isNotificationsOpen}
          onClose={() => setIsNotificationsOpen(false)}
          title="Avisos e Notificações"
        >
          <div className="anim-stagger-children space-y-2.5" aria-live="polite">
            {notifications.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                Nenhuma notificação no momento.
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    markAsRead(n.id);
                    setIsNotificationsOpen(false);
                    if (n.link) {
                      navigate(n.link);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      markAsRead(n.id);
                      setIsNotificationsOpen(false);
                      if (n.link) {
                        navigate(n.link);
                      }
                    }
                  }}
                  className={`p-3 rounded-2xl skeuo-well flex flex-col gap-1 cursor-pointer active:scale-[0.99] transition-transform ${
                    !n.read ? 'border border-sky-400/40 bg-sky-500/5' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {!n.read && <span className="w-2 h-2 rounded-full bg-sky-500 shrink-0" />}
                      <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{n.title}</h4>
                    </div>
                    <span className="text-[10px] text-slate-400 shrink-0">{n.time}</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-300">{n.desc}</p>
                </div>
              ))
            )}

            {notifications.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  markAllAsRead();
                  setIsNotificationsOpen(false);
                }}
                className="skeuo-btn-primary w-full min-h-[44px] text-xs font-bold text-white rounded-xl mt-3"
              >
                Marcar Todas como Lidas
              </button>
            )}
          </div>
        </MobileSheet>
      </div>
    </div>
  );
}

export default function App() {
  const [isSessionHydrated, setIsSessionHydrated] = useState(false);

  useEffect(() => {
    hydrateSession().finally(() => {
      setIsSessionHydrated(true);
    });

    const savedTheme = localStorage.getItem('theme');
    const isDark = savedTheme === 'dark' || (!savedTheme && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }

    const configureNativeApp = async () => {
      try {
        await StatusBar.setOverlaysWebView({ overlay: true });
        await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
        await Keyboard.setResizeMode({ mode: KeyboardResize.Native });
      } catch (e) { }
    };

    configureNativeApp();
  }, []);

  if (!isSessionHydrated) {
    return (
      <div className="h-[100dvh] w-full bg-slate-100 dark:bg-slate-950 flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-sky-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <NotificationProvider>
      <Router>
        <AppLayout />
      </Router>
    </NotificationProvider>
  );
}
