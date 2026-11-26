import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Lock, Mail, Eye, EyeOff, ArrowLeft, AlertCircle } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import '../styles/auth.css';

export default function Login() {
  const { login, isConfigured } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });

  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authError, setAuthError] = useState(null);

  // Email format regex pattern
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  // Validate fields
  const validateField = (name, value) => {
    switch (name) {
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
        return '';
      default:
        return '';
    }
  };

  const validateAll = () => {
    const newErrors = {};
    const emailErr = validateField('email', formData.email);
    const passwordErr = validateField('password', formData.password);

    if (emailErr) newErrors.email = emailErr;
    if (passwordErr) newErrors.password = passwordErr;

    return newErrors;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));

    // Real-time validation after interaction
    if (touched[name]) {
      const fieldError = validateField(name, value);
      setErrors((prev) => ({ ...prev, [name]: fieldError }));
    }
  };

  const handleBlur = (e) => {
    const { name, value } = e.target;
    setTouched((prev) => ({ ...prev, [name]: true }));
    const fieldError = validateField(name, value);
    setErrors((prev) => ({ ...prev, [name]: fieldError }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Prevent duplicate submissions while request is in flight
    if (isSubmitting) return;

    // Mark all fields touched
    setTouched({ email: true, password: true });

    const validationErrors = validateAll();
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    if (!isConfigured) {
      setAuthError('Supabase credentials are not configured yet. Please check frontend/.env.');
      return;
    }

    setIsSubmitting(true);
    setAuthError(null);

    try {
      const { data, error } = await login({
        email: formData.email,
        password: formData.password,
      });

      if (error) {
        const lowerMessage = error.message?.toLowerCase() || '';
        if (
          lowerMessage.includes('invalid login credentials') ||
          lowerMessage.includes('invalid credentials')
        ) {
          setAuthError('Invalid email or password. Please verify your credentials and try again.');
        } else if (lowerMessage.includes('email not confirmed')) {
          setAuthError(
            'Your email address has not been confirmed yet. Please check your inbox for the verification link.'
          );
        } else if (lowerMessage.includes('fetch') || lowerMessage.includes('network')) {
          setAuthError('Network error: Unable to connect to Supabase. Please check your internet connection.');
        } else {
          setAuthError(error.message || 'Login failed. Please check your credentials and try again.');
        }
        setIsSubmitting(false);
        return;
      }

      // Check whether session exists before navigating to dashboard
      if (data?.session) {
        const destination = location.state?.from?.pathname || '/dashboard';
        navigate(destination, { replace: true });
      } else {
        setAuthError('Session could not be established. Please try logging in again.');
      }
    } catch (err) {
      console.error('[Login Exception]', err);
      setAuthError('An unexpected error occurred during login. Please try again.');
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
              <Lock size={26} strokeWidth={2.2} />
            </div>
            <h1 className="auth-title">Welcome Back</h1>
            <p className="auth-subtitle">
              Log in to access your saved loans, calculations, and tracking records.
            </p>
          </header>

          {/* Authentication Error Banner */}
          {authError && (
            <div className="auth-alert-error" role="alert">
              <AlertCircle size={20} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
              <div>
                <strong>Authentication Error</strong>
                <span>{authError}</span>
              </div>
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {/* Email Address */}
            <div className="form-group">
              <label htmlFor="login-email" className="form-label">
                Email Address <span className="required-mark" aria-hidden="true">*</span>
              </label>
              <div className="input-wrapper">
                <span className="input-icon" aria-hidden="true">
                  <Mail size={18} />
                </span>
                <input
                  id="login-email"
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
                  aria-describedby={touched.email && errors.email ? 'login-email-error' : undefined}
                />
              </div>
              {touched.email && errors.email && (
                <p id="login-email-error" className="field-error" role="alert">
                  <AlertCircle size={14} aria-hidden="true" />
                  <span>{errors.email}</span>
                </p>
              )}
            </div>

            {/* Password */}
            <div className="form-group">
              <label htmlFor="login-password" className="form-label">
                Password <span className="required-mark" aria-hidden="true">*</span>
              </label>
              <div className="input-wrapper">
                <span className="input-icon" aria-hidden="true">
                  <Lock size={18} />
                </span>
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  className={`form-input has-toggle ${
                    touched.password && errors.password ? 'input-error' : ''
                  }`}
                  placeholder="Enter your password"
                  value={formData.password}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  disabled={isSubmitting}
                  required
                  autoComplete="current-password"
                  aria-invalid={touched.password && !!errors.password}
                  aria-describedby={
                    touched.password && errors.password ? 'login-password-error' : undefined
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
              {touched.password && errors.password && (
                <p id="login-password-error" className="field-error" role="alert">
                  <AlertCircle size={14} aria-hidden="true" />
                  <span>{errors.password}</span>
                </p>
              )}
            </div>

            {/* Submit Button */}
            <button type="submit" className="btn-auth-submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <span className="btn-inline-spinner" aria-hidden="true" />
                  <span>Logging in...</span>
                </>
              ) : (
                <span>Log In</span>
              )}
            </button>
          </form>

          {/* Footer Navigation Links */}
          <footer className="auth-footer">
            <p className="auth-switch-text">
              Don't have an account?{' '}
              <Link to="/register" className="auth-switch-link">
                Sign Up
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
