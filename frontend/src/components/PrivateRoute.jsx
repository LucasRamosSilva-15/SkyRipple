import { Navigate, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { socket } from '../socket';
import { clearAuthSession, getAuthToken, isValidAuthToken } from '../services/api';

const hasValidSession = () => {
    if (localStorage.getItem('chat_isLoggedIn') !== 'true') return false;
    const token = getAuthToken();
    return isValidAuthToken(token);
};

const PrivateRoute = ({ children }) => {
    const location = useLocation();
    const [isLoggedIn, setIsLoggedIn] = useState(() => hasValidSession());

    useEffect(() => {
        if (!hasValidSession() && (getAuthToken() || localStorage.getItem('chat_isLoggedIn') === 'true')) {
            clearAuthSession();
            setIsLoggedIn(false);
        }

        const handleAuthChange = () => {
            const valid = hasValidSession();
            if (!valid && getAuthToken()) {
                clearAuthSession();
            }
            setIsLoggedIn(valid);
        };

        const handleStorage = (e) => {
            if (e.key === null || e.key === 'chat_token' || e.key === 'chat_isLoggedIn') {
                handleAuthChange();
            }
        };

        window.addEventListener('profileUpdated', handleAuthChange);
        window.addEventListener('sessionExpired', handleAuthChange);
        window.addEventListener('storage', handleStorage);

        return () => {
            window.removeEventListener('profileUpdated', handleAuthChange);
            window.removeEventListener('sessionExpired', handleAuthChange);
            window.removeEventListener('storage', handleStorage);
        };
    }, []);

    useEffect(() => {
        if (isLoggedIn && !socket.connected) {
            socket.connect();
        }
    }, [isLoggedIn]);

    if (!isLoggedIn || !hasValidSession()) {
        return <Navigate to="/login" state={{ from: location, sessionExpired: true }} replace />;
    }

    if (localStorage.getItem('chat_needsPassword') === 'true' && location.pathname !== '/set-password') {
        return <Navigate to="/set-password" replace />;
    }

    return children;
};

export default PrivateRoute;
