import React, { useState, useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { getAuthToken } from '../services/api';
import { getSessionValue } from '../services/sessionStorage';

export default function PrivateRoute({ children }) {
  const location = useLocation();
  const [token, setToken] = useState(() => getAuthToken());
  const [needsPassword, setNeedsPassword] = useState(() => getSessionValue('chat_needsPassword') === 'true');

  useEffect(() => {
    const syncAuth = () => {
      setToken(getAuthToken());
      setNeedsPassword(getSessionValue('chat_needsPassword') === 'true');
    };

    window.addEventListener('sessionExpired', syncAuth);
    window.addEventListener('profileUpdated', syncAuth);
    window.addEventListener('storage', syncAuth);

    return () => {
      window.removeEventListener('sessionExpired', syncAuth);
      window.removeEventListener('profileUpdated', syncAuth);
      window.removeEventListener('storage', syncAuth);
    };
  }, []);

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  if (needsPassword && location.pathname !== '/set-password') {
    return <Navigate to="/set-password" replace />;
  }

  return children ? children : <Outlet />;
}
