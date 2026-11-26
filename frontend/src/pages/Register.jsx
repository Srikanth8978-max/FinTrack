import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus, User, Mail, Lock, Eye, EyeOff, ArrowLeft, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import '../styles/auth.css';

export default function Register() {
  const { signUp, isConfigured } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
  });

  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [verificationNotice, setVerificationNotice] = useState(false);

  // Email format validation regex
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  // Validate a single field
  const validateField = (name, value, allData = formData) => {
    switch (name) {
      case 'fullName':
        if (!value.trim()) {
          return 'Full name cannot be empty.';
        }
        return '';

      case 'email':
        if (!value.trim()) {
          return 'Email address is required.';
        }
        if (!emailRegex.test(value.trim())) {
          return 'Please enter a valid email address (e.g., name@example.com).';
        }
        return '';

      case 'password':
        if (!value) {
          return 'Password is required.';
        }
        if (value.length < 8) {
          return 'Password must contain at least 8 characters.';
        }
        return '';

      case 'confirmPassword':
        if (!value) {
          return 'Please confirm your password.';
        }
        if (value !== allData.password) {
          return 'Confirm Password must match Password.';
        }
        return '';

      default:
        return '';
    }
  };

  const validateAll = () => {
    const newErrors = {};
    const nameErr = validateField('fullName', formData.fullName, formData);
    const emailErr = validateField('email', formData.email, formData);
    const passErr = validateField('password', formData.password, formData);
    const confirmErr = validateField('confirmPassword', formData.confirmPassword, formData);

    if (nameErr) newErrors.fullName = nameErr;
    if (emailErr) newErrors.email = emailErr;
    if (passErr) newErrors.password = passErr;
    if (confirmErr) newErrors.confirmPassword = confirmErr;

    return newErrors;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    const updatedData = { ...formData, [name]: value };
    setFormData(updatedData);

    // If already touched, validate in real time
    if (touched[name]) {
      const fieldError = validateField(name, value, updatedData);
      setErrors((prev) => ({ ...prev, [name]: fieldError }));
    }

    // Re-check confirm password if password changes
    if (name === 'password' && touched.confirmPassword) {
      const confirmErr = validateField('confirmPassword', formData.confirmPassword, updatedData);
      setErrors((prev) => ({ ...prev, confirmPassword: confirmErr }));
    }
  };

  const handleBlur = (e) => {
    const { name, value } = e.target;
    setTouched((prev) => ({ ...prev, [name]: true }));
    const fieldError = validateField(name, value, formData);
    setErrors((prev) => ({ ...prev, [name]: fieldError }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Prevent duplicate submissions while request is in flight
    if (isSubmitting) return;

    // Mark all fields touched
    setTouched({
      fullName: true,
      email: true,
      password: true,
      confirmPassword: true,
    });

    const validationErrors = validateAll();
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    if (!isConfigured) {
      setAuthError('Supabase is not configured yet. Please ensure your credentials are set in frontend/.env.');
      return;
    }

    setIsSubmitting(true);
    setAuthError(null);
    setVerificationNotice(false);

    try {
      const { data, error } = await signUp({
        email: formData.email,
        password: formData.password,
        fullName: formData.fullName,
      });

      if (error) {
        // Handle duplicate account or rate limits cleanly without leaking account existence
        const lowerMessage = error.message?.toLowerCase() || '';
        if (
          lowerMessage.includes('already registered') ||
          lowerMessage.includes('already exists') ||
          error.status === 422
        ) {
          setAuthError(
            'An account with this email may already exist. Please try logging in or resetting your password.'
          );
        } else if (lowerMessage.includes('fetch') || lowerMessage.includes('network')) {
          setAuthError('Network error: Unable to connect to Supabase. Please check your internet connection.');
        } else {
          setAuthError(error.message || 'Registration failed. Please check your details and try again.');
        }
        setIsSubmitting(false);
        return;
      }

      // Check whether session exists or email confirmation is required
      if (data?.session) {
        // Direct session returned (email confirmation disabled in Supabase project)
        navigate('/dashboard', { replace: true });
      } else {
        // Registration request accepted without an immediate session.
        // To prevent account enumeration and avoid false promises of email delivery for existing accounts,
        // display a neutral security-conscious message with a direct link to login.
        setVerificationNotice(true);
        // Clear sensitive password fields
        setFormData((prev) => ({ ...prev, password: '', confirmPassword: '' }));
      }
    } catch (err) {
      console.error('[Registration Exception]', err);
      setAuthError('An unexpected error occurred during registration. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Navbar />
      <main className="auth-page">
        <div className="auth-card">
          <header className="auth-header">
            <div className="auth-icon-wrap" aria-hidden="true">
              <UserPlus size={26} strokeWidth={2.2} />
            </div>
            <h1 className="auth-title">Create Your FinTrack Account</h1>
            <p className="auth-subtitle">
              Start tracking interest calculations, EMIs, and personal loan records.
            </p>
          </header>

          {/* Neutral Registration Confirmation Banner */}
          {verificationNotice && (
            <div className="auth-alert-info" role="status" aria-live="polite">
              <CheckCircle2 size={20} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
              <div>
                <strong>Registration Request Submitted</strong>
                <span>
                  If this email is eligible for registration, you'll receive a verification link. Already have an account?{' '}
                  <Link to="/login" className="auth-alert-link">
                    Log in
                  </Link>{' '}
                  or reset your password.
                </span>
              </div>
            </div>
          )}

          {/* Authentication Error Banner */}
          {authError && (
            <div className="auth-alert-error" role="alert">
              <AlertCircle size={20} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
              <div>
                <strong>Registration Error</strong>
                <span>{authError}</span>
              </div>
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {/* Full Name */}
            <div className="form-group">
              <label htmlFor="register-fullname" className="form-label">
                Full Name <span className="required-mark" aria-hidden="true">*</span>
              </label>
              <div className="input-wrapper">
                <span className="input-icon" aria-hidden="true">
                  <User size={18} />
                </span>
                <input
                  id="register-fullname"
                  name="fullName"
                  type="text"
                  className={`form-input ${touched.fullName && errors.fullName ? 'input-error' : ''}`}
                  placeholder="e.g., Ramesh Sharma"
                  value={formData.fullName}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  disabled={isSubmitting}
                  required
                  autoComplete="name"
                  aria-invalid={touched.fullName && !!errors.fullName}
                  aria-describedby={
                    touched.fullName && errors.fullName ? 'register-fullname-error' : undefined
                  }
                />
              </div>
              {touched.fullName && errors.fullName && (
                <p id="register-fullname-error" className="field-error" role="alert">
                  <AlertCircle size={14} aria-hidden="true" />
                  <span>{errors.fullName}</span>
                </p>
              )}
            </div>

            {/* Email Address */}
            <div className="form-group">
              <label htmlFor="register-email" className="form-label">
                Email Address <span className="required-mark" aria-hidden="true">*</span>
              </label>
              <div className="input-wrapper">
                <span className="input-icon" aria-hidden="true">
                  <Mail size={18} />
                </span>
                <input
                  id="register-email"
                  name="email"
                  type="email"
                  className={`form-input ${touched.email && errors.email ? 'input-error' : ''}`}
                  placeholder="name@example.com"
                  value={formData.email}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  disabled={isSubmitting}
                  required
                  autoComplete="username"
                  spellCheck="false"
                  aria-invalid={touched.email && !!errors.email}
                  aria-describedby={touched.email && errors.email ? 'register-email-error' : undefined}
                />
              </div>
              {touched.email && errors.email && (
                <p id="register-email-error" className="field-error" role="alert">
                  <AlertCircle size={14} aria-hidden="true" />
                  <span>{errors.email}</span>
                </p>
              )}
            </div>

            {/* Password */}
            <div className="form-group">
              <label htmlFor="register-password" className="form-label">
                Password <span className="required-mark" aria-hidden="true">*</span>
              </label>
              <div className="input-wrapper">
                <span className="input-icon" aria-hidden="true">
                  <Lock size={18} />
                </span>
                <input
                  id="register-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  className={`form-input has-toggle ${
                    touched.password && errors.password ? 'input-error' : ''
                  }`}
                  placeholder="At least 8 characters"
                  value={formData.password}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  disabled={isSubmitting}
                  required
                  autoComplete="new-password"
                  aria-invalid={touched.password && !!errors.password}
                  aria-describedby={
                    touched.password && errors.password
                      ? 'register-password-error'
                      : 'register-password-hint'
                  }
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  disabled={isSubmitting}
                >
                  {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </div>
              {touched.password && errors.password ? (
                <p id="register-password-error" className="field-error" role="alert">
                  <AlertCircle size={14} aria-hidden="true" />
                  <span>{errors.password}</span>
                </p>
              ) : (
                <p id="register-password-hint" className="field-hint">
                  Password must be at least 8 characters long.
                </p>
              )}
            </div>

            {/* Confirm Password */}
            <div className="form-group">
              <label htmlFor="register-confirm-password" className="form-label">
                Confirm Password <span className="required-mark" aria-hidden="true">*</span>
              </label>
              <div className="input-wrapper">
                <span className="input-icon" aria-hidden="true">
                  <Lock size={18} />
                </span>
                <input
                  id="register-confirm-password"
                  name="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  className={`form-input has-toggle ${
                    touched.confirmPassword && errors.confirmPassword ? 'input-error' : ''
                  }`}
                  placeholder="Re-enter your password"
                  value={formData.confirmPassword}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  disabled={isSubmitting}
                  required
                  autoComplete="new-password"
                  aria-invalid={touched.confirmPassword && !!errors.confirmPassword}
                  aria-describedby={
                    touched.confirmPassword && errors.confirmPassword
                      ? 'register-confirm-password-error'
                      : undefined
                  }
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? 'Hide confirmed password' : 'Show confirmed password'}
                  disabled={isSubmitting}
                >
                  {showConfirmPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </div>
              {touched.confirmPassword && errors.confirmPassword && (
                <p id="register-confirm-password-error" className="field-error" role="alert">
                  <AlertCircle size={14} aria-hidden="true" />
                  <span>{errors.confirmPassword}</span>
                </p>
              )}
            </div>

            {/* Submit Button */}
            <button type="submit" className="btn-auth-submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <span className="btn-inline-spinner" aria-hidden="true" />
                  <span>Creating Account...</span>
                </>
              ) : (
                <span>Create Account</span>
              )}
            </button>
          </form>

          {/* Footer Navigation Links */}
          <footer className="auth-footer">
            <p className="auth-switch-text">
              Already have an account?{' '}
              <Link to="/login" className="auth-switch-link">
                Log In
              </Link>
            </p>
            <div>
              <Link to="/" className="auth-back-home">
                <ArrowLeft size={16} aria-hidden="true" />
                <span>Back to Homepage</span>
              </Link>
            </div>
          </footer>
        </div>
      </main>
      <Footer />
    </>
  );
}
