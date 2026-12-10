import React, { useState, useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { clearAuthSession, getAuthToken, isValidAuthToken } from '../services/api';
import { getSessionValue } from '../services/sessionStorage';

export default function PrivateRoute({ children }) {
  const location = useLocation();
  const [hasValidToken, setHasValidToken] = useState(() => isValidAuthToken(getAuthToken()));
  const [needsPassword, setNeedsPassword] = useState(() => getSessionValue('chat_needsPassword') === 'true');

  useEffect(() => {
    if (!isValidAuthToken(getAuthToken()) && getAuthToken()) {
      clearAuthSession();
      setHasValidToken(false);
    }

    const syncAuth = () => {
      const token = getAuthToken();
      const valid = isValidAuthToken(token);
      if (!valid && token) {
        clearAuthSession();
      }
      setHasValidToken(valid);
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

  if (!hasValidToken || !isValidAuthToken(getAuthToken())) {
    return <Navigate to="/login" replace />;
  }

  if (needsPassword && location.pathname !== '/set-password') {
    return <Navigate to="/set-password" replace />;
  }

  return children ? children : <Outlet />;
}
