import { Navigate } from 'react-router-dom';
import { isValidAdminToken, clearAdminSession } from '../services/api';

const AdminRoute = ({ children }) => {
  if (!isValidAdminToken()) {
    clearAdminSession();
    return <Navigate to="/admin-login" replace />;
  }

  return children;
};

export default AdminRoute;
