import { Navigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';

export default function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="auth-loading-screen" role="status" aria-live="polite">
        <div className="auth-loading-spinner" aria-hidden="true" />
        <p className="auth-loading-text">Loading...</p>
      </div>
    );
  }

  if (user) {
    // If user is already authenticated, redirect away from Login / Register to Dashboard
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}
