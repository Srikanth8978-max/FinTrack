import { Wallet } from 'lucide-react';
import '../../styles/loading.css';

export default function AuthLoadingScreen({
  message = 'Verifying authentication session...',
  subtext = 'Securing your financial workspace',
}) {
  return (
    <div className="app-loading-screen" role="status" aria-live="polite">
      <div className="app-loading-card">
        {/* Brand Logo & Wordmark */}
        <div className="app-loading-brand">
          <div className="app-loading-logo-icon" aria-hidden="true">
            <Wallet size={22} strokeWidth={2.4} />
          </div>
          <span className="app-loading-brand-text">
            Fin<span>Track</span>
          </span>
        </div>

        {/* Lightweight Modern Spinner */}
        <div className="app-loading-spinner-wrap" aria-hidden="true">
          <div className="app-loading-spinner" />
        </div>

        <p className="app-loading-message">{message}</p>
        <span className="app-loading-subtext">{subtext}</span>
      </div>
    </div>
  );
}
