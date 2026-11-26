import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, AlertCircle } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import '../../styles/modal.css';

export default function LogoutConfirmModal() {
  const { isLogoutModalOpen, closeLogoutModal, logout } = useAuth();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState(null);
  const dialogRef = useRef(null);
  const navigate = useNavigate();

  // Synchronize native <dialog> modal state with isLogoutModalOpen
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isLogoutModalOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else {
      if (dialog.open) {
        dialog.close();
      }
    }
  }, [isLogoutModalOpen]);

  const handleCancel = () => {
    if (isLoggingOut) return;
    setLogoutError(null);
    closeLogoutModal();
  };

  const handleConfirm = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    setLogoutError(null);

    try {
      const { error } = await logout();
      if (error) {
        setLogoutError(
          error.message ||
            'A network error occurred while logging out. Please check your connection and try again.'
        );
        setIsLoggingOut(false);
        return;
      }

      // Successful logout
      setIsLoggingOut(false);
      closeLogoutModal();
      navigate('/', { replace: true });
    } catch (err) {
      setLogoutError(
        err?.message ||
          'An unexpected error occurred while logging out. Please try again.'
      );
      setIsLoggingOut(false);
    }
  };

  const handleBackdropClick = (e) => {
    if (e.target === dialogRef.current && !isLoggingOut) {
      handleCancel();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      id="logout-confirm-dialog"
      className="logout-modal-dialog"
      aria-labelledby="logout-confirm-title"
      aria-describedby="logout-confirm-desc"
      onClick={handleBackdropClick}
      onCancel={(e) => {
        e.preventDefault();
        handleCancel();
      }}
    >
      <div className="logout-modal-content">
        <div className="logout-modal-icon-wrap" aria-hidden="true">
          <LogOut size={26} strokeWidth={2.4} />
        </div>

        <h2 id="logout-confirm-title" className="logout-modal-title">
          Confirm Logout
        </h2>

        <p id="logout-confirm-desc" className="logout-modal-desc">
          Are you sure you want to log out of FinTrack?
        </p>

        {logoutError && (
          <div className="logout-modal-error" role="alert">
            <AlertCircle size={16} aria-hidden="true" />
            <span>{logoutError}</span>
          </div>
        )}

        <div className="logout-modal-actions">
          <button
            type="button"
            className="btn-logout-cancel"
            onClick={handleCancel}
            disabled={isLoggingOut}
            autoFocus
          >
            Cancel
          </button>

          <button
            type="button"
            className="btn-logout-confirm"
            onClick={handleConfirm}
            disabled={isLoggingOut}
          >
            {isLoggingOut ? (
              <>
                <span className="btn-inline-spinner" aria-hidden="true" />
                <span>Logging Out...</span>
              </>
            ) : (
              <span>Log Out</span>
            )}
          </button>
        </div>
      </div>
    </dialog>
  );
}
