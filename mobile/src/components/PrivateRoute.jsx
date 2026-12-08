import React, { useState, useEffect } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { getAuthToken } from '../services/api';

export default function PrivateRoute({ children }) {
  const [token, setToken] = useState(() => getAuthToken());

  useEffect(() => {
    const syncAuth = () => {
      setToken(getAuthToken());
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

  return children ? children : <Outlet />;
}
