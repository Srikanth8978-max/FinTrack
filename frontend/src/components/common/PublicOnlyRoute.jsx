import { Navigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import AuthLoadingScreen from './AuthLoadingScreen';

export default function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <AuthLoadingScreen message="Checking authentication session..." />;
  }

  if (user) {
    // If user is already authenticated, redirect away from Login / Register to Dashboard
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}
