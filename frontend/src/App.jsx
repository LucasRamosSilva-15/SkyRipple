import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import CookieBanner from './components/CookieBanner';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import Rooms from './pages/Rooms';
import Chat from './pages/Chat';
import About from './pages/About';
import Custom from './pages/Custom';
import Feedback from './pages/Feedback';
import NotFound from './pages/NotFound';
import PrivateRoute from './components/PrivateRoute';
import SkyBackground from './components/SkyBackground';


import Admin from './pages/Admin';
import AdminLogin from './pages/AdminLogin';
import AdminRoute from './components/AdminRoute';
import Suporte from './pages/Suporte';
import Settings from './pages/Settings';
import ButtonsTest from './pages/ButtonsTest';
import Favorites from './pages/Favorites';
import Directs from './pages/Directs';
import AuthCallback from './pages/AuthCallback';
import SetPassword from './pages/SetPassword';
import { NotificationProvider } from './context/NotificationContext';
import NotificationToastContainer from './components/NotificationToastContainer';


import { useEffect, useRef } from 'react';
import { supabase, syncOAuthUserSession } from './services/supabase';
import { clearAuthSession } from './services/api';
import { socket } from './socket';
import { initIdentity } from './services/directCrypto';

function App() {
  const hadSupabaseSessionRef = useRef(
    Object.keys(localStorage).some((key) => key.startsWith('sb-'))
  );

  // Publica a chave pública E2EE assim que há sessão (login, cadastro ou reabertura do site),
  // para que os outros usuários já enxerguem este usuário como "com criptografia" nos Directs.
  useEffect(() => {
    const publishKey = () => {
      const id = localStorage.getItem('chat_uniqueUserId');
      if (id && localStorage.getItem('chat_token')) initIdentity(id);
    };
    publishKey();
    window.addEventListener('profileUpdated', publishKey);
    return () => window.removeEventListener('profileUpdated', publishKey);
  }, []);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (session) {
        hadSupabaseSessionRef.current = true;
      }

      if (event === 'SIGNED_OUT' || (!session && event !== 'INITIAL_SESSION')) {
        const hasSupabaseKeys = Object.keys(localStorage).some((key) => key.startsWith('sb-'));
        if (!hadSupabaseSessionRef.current && !hasSupabaseKeys) {
          return;
        }
        hadSupabaseSessionRef.current = false;
        sessionStorage.clear();
        if (typeof socket !== 'undefined' && socket?.disconnect) {
          socket.disconnect();
        }
        clearAuthSession();
        return;
      }

      if (session && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) {
        const urlParams = new URLSearchParams(window.location.search);
        const hashParams = new URLSearchParams(window.location.hash.substring(1));
        const isMobile =
          urlParams.get('source') === 'mobile' ||
          localStorage.getItem('auth_source') === 'mobile';

        const hasToken = localStorage.getItem('chat_token');
        let synced = null;
        if (!hasToken) {
          try {
            synced = await syncOAuthUserSession(session);
            if (
              !isMobile &&
              synced?.token &&
              synced.user?.hasPassword === false &&
              window.location.pathname !== '/set-password'
            ) {
              window.location.replace('/set-password');
              return;
            }
          } catch (err) {
            console.error('Falha ao sincronizar OAuth com o backend:', err);
          }
        }

        if (isMobile) {
          localStorage.removeItem('auth_source');
          const tokenToSend = synced?.token || localStorage.getItem('chat_token') || session.access_token;
          const rawUser = synced?.user || session.user;
          const realName =
            rawUser?.user_metadata?.full_name ||
            rawUser?.user_metadata?.name ||
            rawUser?.displayName ||
            rawUser?.name ||
            (rawUser?.email ? rawUser.email.split('@')[0] : 'Usuário');

          const usernameHandle =
            rawUser?.user_metadata?.user_name ||
            rawUser?.username ||
            (rawUser?.email ? rawUser.email.split('@')[0] : 'usuario');

          const userToSend = {
            ...(rawUser || {}),
            displayName: realName,
            name: realName,
            username: usernameHandle,
            handle: usernameHandle
          };

          const deepLink = `skyripple://auth/callback?token=${encodeURIComponent(tokenToSend)}&user=${encodeURIComponent(JSON.stringify(userToSend))}${session.refresh_token ? `&refresh_token=${encodeURIComponent(session.refresh_token)}` : ''}`;
          window.location.href = deepLink;
        }
      }
    });

    return () => {
      subscription?.unsubscribe();
    };
  }, []);
  return (
    <NotificationProvider>
      <Router>
        <div className="min-h-screen flex flex-col relative overflow-x-hidden">
          <SkyBackground />
          <Navbar />
          <NotificationToastContainer />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/set-password" element={<PrivateRoute><SetPassword /></PrivateRoute>} />
          <Route path="/about" element={<About />} />
          <Route path="/rooms" element={<PrivateRoute><Rooms /></PrivateRoute>} />
          <Route path="/chat" element={<PrivateRoute><Chat /></PrivateRoute>} />
          <Route path="/directs" element={<PrivateRoute><Directs /></PrivateRoute>} />
          <Route path="/direct" element={<PrivateRoute><Directs /></PrivateRoute>} />
          <Route path="/favorites" element={<PrivateRoute><Favorites /></PrivateRoute>} />
          <Route path="/custom" element={<PrivateRoute><Custom /></PrivateRoute>} />
          <Route path="/feedback" element={<PrivateRoute><Feedback /></PrivateRoute>} />
          <Route path="/admin-login" element={<AdminLogin />} />
          <Route path="/admin" element={<AdminRoute><Admin /></AdminRoute>} />
          <Route path="/settings" element={<PrivateRoute><Settings /></PrivateRoute>} />
          <Route path="/suporte" element={<PrivateRoute><Suporte /></PrivateRoute>} />
          <Route path="/buttons" element={<ButtonsTest />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        <CookieBanner />
        <Footer />
      </div>
    </Router>
  </NotificationProvider>
  );
}

export default App;
