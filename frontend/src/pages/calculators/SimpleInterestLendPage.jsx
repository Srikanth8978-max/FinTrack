import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Calculator,
  User,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  Calendar,
  Percent,
  Sparkles,
  BookmarkPlus,
  Trash2,
  Check,
  Clock,
  ShieldCheck,
  AlertTriangle,
  X,
  Coins,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { calculateSimpleInterest } from '../../services/calculationService';
import {
  saveLentRecord,
  fetchLentRecords,
  markLentRecordReceived,
  deleteLentRecord,
} from '../../services/lentRecordsService';
import Navbar from '../../components/layout/Navbar';
import Footer from '../../components/layout/Footer';
import '../../styles/calculator.css';

/**
 * Format number to Indian Currency format with commas (e.g., ₹1,12,000.00).
 */
function formatIndianCurrency(amount) {
  const num = Number(amount);
  if (isNaN(num)) return `₹${amount}`;

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

/**
 * Format ISO date string into readable local format.
 */
function formatDate(dateStr) {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

export default function SimpleInterestLendPage() {
  const { user, session } = useAuth();
  const token = session?.access_token;

  // Extract authenticated user display name
  const userName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    (user?.email ? user.email.split('@')[0] : 'User');

  // Form inputs state
  const [formData, setFormData] = useState({
    borrowerName: '',
    principal: '',
    rate: '',
    ratePeriod: 'monthly',
    durationMonths: '',
  });

  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apiError, setApiError] = useState(null);
  const [calculationResult, setCalculationResult] = useState(null);

  // Record saving state
  const [isSaving, setIsSaving] = useState(false);
  const [isRecordSaved, setIsRecordSaved] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState(null);

  // Lent records management state
  const [recordsSummary, setRecordsSummary] = useState({
    total_receivable: '0.00',
    total_principal: '0.00',
    total_interest: '0.00',
    active_count: 0,
    received_count: 0,
    records: [],
  });
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [recordActionError, setRecordActionError] = useState(null);
  const [actionSuccessMsg, setActionSuccessMsg] = useState(null);

  // Modal Dialog states
  const [receiveModalRecord, setReceiveModalRecord] = useState(null);
  const [isReceiving, setIsReceiving] = useState(false);

  const [deleteModalRecord, setDeleteModalRecord] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Active filter tab: 'active' | 'received' | 'all'
  const [recordsFilter, setRecordsFilter] = useState('active');

  // Load user records from backend
  const loadRecords = useCallback(async () => {
    if (!token) return;
    setLoadingRecords(true);
    setRecordActionError(null);
    try {
      const data = await fetchLentRecords(token);
      setRecordsSummary(data);
    } catch (err) {
      console.error('[Fetch Lent Records Error]', err);
      setRecordActionError(err.message || 'Failed to fetch your saved lent records.');
    } finally {
      setLoadingRecords(false);
    }
  }, [token]);

  // Initial load on mount or when token changes (async promise avoids oxlint set-state-in-effect)
  useEffect(() => {
    let ignore = false;
    if (!token) return;

    fetchLentRecords(token)
      .then((data) => {
        if (!ignore) {
          setRecordsSummary(data);
          setLoadingRecords(false);
        }
      })
      .catch((err) => {
        if (!ignore) {
          console.error('[Fetch Lent Records Error]', err);
          setRecordActionError(err.message || 'Failed to fetch your saved lent records.');
          setLoadingRecords(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [token]);

  // Field validation logic
  const validateField = (name, value) => {
    switch (name) {
      case 'borrowerName':
        if (!value.trim()) {
          return "Borrower's name is required.";
        }
        return '';

      case 'principal': {
        if (!value || String(value).trim() === '') {
          return 'Principal amount is required.';
        }
        const pNum = Number(value);
        if (isNaN(pNum) || !isFinite(pNum)) {
          return 'Please enter a valid numeric amount.';
        }
        if (pNum <= 0) {
          return 'Principal amount must be greater than zero.';
        }
        if (pNum > 1000000000000) {
          return 'Principal amount exceeds maximum allowed limit.';
        }
        return '';
      }

      case 'rate': {
        if (value === '' || value === null || value === undefined) {
          return 'Interest rate is required.';
        }
        const rNum = Number(value);
        if (isNaN(rNum) || !isFinite(rNum)) {
          return 'Please enter a valid numeric rate.';
        }
        if (rNum < 0) {
          return 'Interest rate cannot be negative.';
        }
        if (rNum > 10000) {
          return 'Interest rate exceeds maximum allowed percentage.';
        }
        return '';
      }

      case 'durationMonths': {
        if (!value || String(value).trim() === '') {
          return 'Duration in months is required.';
        }
        const dNum = Number(value);
        if (isNaN(dNum) || !Number.isInteger(dNum)) {
          return 'Duration must be a whole integer number of months.';
        }
        if (dNum <= 0) {
          return 'Duration must be greater than zero months.';
        }
        if (dNum > 1200) {
          return 'Duration cannot exceed 1,200 months (100 years).';
        }
        return '';
      }

      default:
        return '';
    }
  };

  // Validate entire form
  const validateForm = (data) => {
    const newErrors = {};
    const bErr = validateField('borrowerName', data.borrowerName);
    if (bErr) newErrors.borrowerName = bErr;

    const pErr = validateField('principal', data.principal);
    if (pErr) newErrors.principal = pErr;

    const rErr = validateField('rate', data.rate);
    if (rErr) newErrors.rate = rErr;

    const dErr = validateField('durationMonths', data.durationMonths);
    if (dErr) newErrors.durationMonths = dErr;

    return newErrors;
  };

  // Input change handler
  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));

    if (errors[name]) {
      setErrors((prev) => ({
        ...prev,
        [name]: '',
      }));
    }

    // Reset stale calculation results on form modification
    if (calculationResult) {
      setCalculationResult(null);
      setIsRecordSaved(false);
      setSaveSuccessMsg(null);
    }
    if (apiError) {
      setApiError(null);
    }
  };

  // Input blur handler
  const handleBlur = (e) => {
    const { name, value } = e.target;
    setTouched((prev) => ({ ...prev, [name]: true }));
    const fieldError = validateField(name, value);
    if (fieldError) {
      setErrors((prev) => ({ ...prev, [name]: fieldError }));
    }
  };

  // Reset form handler
  const handleReset = () => {
    setFormData({
      borrowerName: '',
      principal: '',
      rate: '',
      ratePeriod: 'monthly',
      durationMonths: '',
    });
    setErrors({});
    setTouched({});
    setApiError(null);
    setCalculationResult(null);
    setIsRecordSaved(false);
    setSaveSuccessMsg(null);
  };

  // Submit calculation form
  const handleSubmit = async (e) => {
    e.preventDefault();

    setTouched({
      borrowerName: true,
      principal: true,
      rate: true,
      durationMonths: true,
    });

    const formErrors = validateForm(formData);
    if (Object.keys(formErrors).length > 0) {
      setErrors(formErrors);
      return;
    }

    setIsSubmitting(true);
    setApiError(null);
    setCalculationResult(null);
    setIsRecordSaved(false);
    setSaveSuccessMsg(null);

    try {
      const result = await calculateSimpleInterest({
        principal: Number(formData.principal),
        rate: Number(formData.rate),
        ratePeriod: formData.ratePeriod,
        durationMonths: parseInt(formData.durationMonths, 10),
      });

      setCalculationResult({
        ...result,
        borrowerName: formData.borrowerName.trim(),
      });
    } catch (err) {
      console.error('[Calculation API Error]', err);
      setApiError(err.message || 'Calculation request failed. Please verify your connection.');
      setCalculationResult(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Save the calculated lent record to PostgreSQL
  const handleSaveRecord = async () => {
    if (!token) {
      setApiError('Authentication session not found. Please log in again.');
      return;
    }
    if (!calculationResult || isSaving || isRecordSaved) return;

    setIsSaving(true);
    setApiError(null);
    try {
      await saveLentRecord(
        {
          borrowerName: calculationResult.borrowerName,
          principal: calculationResult.principal,
          rate: calculationResult.rate,
          ratePeriod: calculationResult.rate_period,
          durationMonths: calculationResult.duration_months,
        },
        token
      );

      setIsRecordSaved(true);
      setSaveSuccessMsg(
        `Lent record for ${calculationResult.borrowerName} saved permanently!`
      );
      // Reload records to update list and receivable total immediately
      await loadRecords();
    } catch (err) {
      console.error('[Save Record Error]', err);
      setApiError(err.message || 'Failed to save record to database.');
    } finally {
      setIsSaving(false);
    }
  };

  // Execute loan received confirmation
  const handleConfirmReceived = async () => {
    if (!receiveModalRecord || isReceiving || !token) return;

    setIsReceiving(true);
    setRecordActionError(null);
    try {
      await markLentRecordReceived(receiveModalRecord.id, token);
      setActionSuccessMsg(
        `Lent record for ${receiveModalRecord.borrower_name} has been marked as fully received!`
      );
      setReceiveModalRecord(null);
      await loadRecords();
    } catch (err) {
      console.error('[Receive Loan Error]', err);
      setRecordActionError(err.message || 'Failed to mark loan as received.');
    } finally {
      setIsReceiving(false);
    }
  };

  // Execute permanent record deletion
  const handleConfirmDelete = async () => {
    if (!deleteModalRecord || isDeleting || !token) return;

    setIsDeleting(true);
    setRecordActionError(null);
    try {
      await deleteLentRecord(deleteModalRecord.id, token);
      setActionSuccessMsg(
        `Lent record for ${deleteModalRecord.borrower_name} has been permanently deleted.`
      );
      setDeleteModalRecord(null);
      await loadRecords();
    } catch (err) {
      console.error('[Delete Record Error]', err);
      setRecordActionError(err.message || 'Failed to delete record.');
      setDeleteModalRecord(null);
    } finally {
      setIsDeleting(false);
    }
  };

  // Filter records for display
  const displayedRecords = (recordsSummary.records || []).filter((r) => {
    if (recordsFilter === 'active') return r.status === 'active';
    if (recordsFilter === 'received') return r.status === 'received';
    return true;
  });

  return (
    <>
      <Navbar />
      <main className="calculator-page">
        <div className="container">
          {/* Breadcrumb Navigation */}
          <div className="calc-breadcrumbs">
            <Link to="/calculators/simple-interest" className="calc-breadcrumb-link">
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back to Simple Interest</span>
            </Link>
            <span className="calc-breadcrumb-sep">/</span>
            <Link to="/dashboard" className="calc-breadcrumb-link">
              <span>Dashboard</span>
            </Link>
          </div>

          {/* Page Hero Header */}
          <div className="calculator-hero-banner">
            <div className="calc-hero-icon-wrap" aria-hidden="true">
              <Coins size={26} />
            </div>
            <h1 className="calc-hero-title">Simple Interest — Lend Money</h1>
            <p className="calc-hero-desc">
              Calculate returns on money given to peers and track receivable loan balances in PostgreSQL.
            </p>
          </div>

          {/* Action Success Alert Notification */}
          {actionSuccessMsg && (
            <div className="calc-alert-success" role="status">
              <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
              <span>{actionSuccessMsg}</span>
              <button
                type="button"
                className="alert-close-btn"
                onClick={() => setActionSuccessMsg(null)}
                aria-label="Dismiss notification"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {/* Record Action Error Alert Notification */}
          {recordActionError && (
            <div className="calc-alert-error" role="alert">
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
              <div>
                <strong>Action Failed</strong>
                <span>{recordActionError}</span>
              </div>
              <button
                type="button"
                className="alert-close-btn"
                onClick={() => setRecordActionError(null)}
                aria-label="Dismiss alert"
              >
                <X size={16} />
              </button>
            </div>
          )}

          <div className="calc-layout-container">
            {/* Calculation Form Card */}
            <div className="calc-form-card">
              <h2 className="calc-card-title">Calculate Lent Money</h2>
              <p className="calc-card-subtitle">
                Enter your loan details and agreed interest terms below.
              </p>

              {/* API / Network Error Banner */}
              {apiError && (
                <div className="calc-alert-error" role="alert">
                  <AlertCircle size={20} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
                  <div>
                    <strong>Calculation Error</strong>
                    <span>{apiError}</span>
                  </div>
                </div>
              )}

              <form className="calc-form" onSubmit={handleSubmit} noValidate>
                {/* 1. Borrower's Name */}
                <div className="form-group">
                  <label htmlFor="lend-borrower-name" className="form-label">
                    Who did you lend money to? <span className="required-mark" aria-hidden="true">*</span>
                  </label>
                  <div className="input-wrapper">
                    <span className="input-icon" aria-hidden="true">
                      <User size={18} />
                    </span>
                    <input
                      id="lend-borrower-name"
                      name="borrowerName"
                      type="text"
                      className={`form-input ${touched.borrowerName && errors.borrowerName ? 'input-error' : ''}`}
                      placeholder="e.g., Ramesh"
                      value={formData.borrowerName}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      disabled={isSubmitting}
                      required
                      autoComplete="off"
                      aria-invalid={touched.borrowerName && !!errors.borrowerName}
                      aria-describedby={
                        touched.borrowerName && errors.borrowerName ? 'lend-borrower-error' : undefined
                      }
                    />
                  </div>
                  {touched.borrowerName && errors.borrowerName && (
                    <p id="lend-borrower-error" className="field-error" role="alert">
                      <AlertCircle size={14} aria-hidden="true" />
                      <span>{errors.borrowerName}</span>
                    </p>
                  )}
                </div>

                {/* 2. Principal Amount Lent */}
                <div className="form-group">
                  <label htmlFor="lend-principal" className="form-label">
                    How much money did you lend? (₹) <span className="required-mark" aria-hidden="true">*</span>
                  </label>
                  <div className="input-wrapper">
                    <span className="input-prefix" aria-hidden="true">
                      ₹
                    </span>
                    <input
                      id="lend-principal"
                      name="principal"
                      type="number"
                      step="any"
                      min="1"
                      className={`form-input has-prefix ${
                        touched.principal && errors.principal ? 'input-error' : ''
                      }`}
                      placeholder="e.g., 100000"
                      value={formData.principal}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      disabled={isSubmitting}
                      required
                      aria-invalid={touched.principal && !!errors.principal}
                      aria-describedby={
                        touched.principal && errors.principal ? 'lend-principal-error' : undefined
                      }
                    />
                  </div>
                  {touched.principal && errors.principal && (
                    <p id="lend-principal-error" className="field-error" role="alert">
                      <AlertCircle size={14} aria-hidden="true" />
                      <span>{errors.principal}</span>
                    </p>
                  )}
                </div>

                {/* 3 & 4. Interest Rate & Rate Period */}
                <div className="form-row-two-col">
                  {/* Interest Rate (%) */}
                  <div className="form-group">
                    <label htmlFor="lend-rate" className="form-label">
                      Interest Rate (%) <span className="required-mark" aria-hidden="true">*</span>
                    </label>
                    <div className="input-wrapper">
                      <span className="input-icon" aria-hidden="true">
                        <Percent size={18} />
                      </span>
                      <input
                        id="lend-rate"
                        name="rate"
                        type="number"
                        step="any"
                        min="0"
                        className={`form-input ${touched.rate && errors.rate ? 'input-error' : ''}`}
                        placeholder="e.g., 2"
                        value={formData.rate}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        disabled={isSubmitting}
                        required
                        aria-invalid={touched.rate && !!errors.rate}
                        aria-describedby={
                          touched.rate && errors.rate ? 'lend-rate-error' : undefined
                        }
                      />
                    </div>
                    {touched.rate && errors.rate && (
                      <p id="lend-rate-error" className="field-error" role="alert">
                        <AlertCircle size={14} aria-hidden="true" />
                        <span>{errors.rate}</span>
                      </p>
                    )}
                  </div>

                  {/* Rate Period */}
                  <div className="form-group">
                    <label htmlFor="lend-rate-period" className="form-label">
                      Rate Period <span className="required-mark" aria-hidden="true">*</span>
                    </label>
                    <select
                      id="lend-rate-period"
                      name="ratePeriod"
                      className="form-select"
                      value={formData.ratePeriod}
                      onChange={handleChange}
                      disabled={isSubmitting}
                    >
                      <option value="monthly">Per Month</option>
                      <option value="annual">Per Year</option>
                    </select>
                  </div>
                </div>

                {/* 5. Loan Duration */}
                <div className="form-group">
                  <label htmlFor="lend-duration" className="form-label">
                    How long did you lend the money for? (Months) <span className="required-mark" aria-hidden="true">*</span>
                  </label>
                  <div className="input-wrapper">
                    <span className="input-icon" aria-hidden="true">
                      <Calendar size={18} />
                    </span>
                    <input
                      id="lend-duration"
                      name="durationMonths"
                      type="number"
                      step="1"
                      min="1"
                      className={`form-input ${
                        touched.durationMonths && errors.durationMonths ? 'input-error' : ''
                      }`}
                      placeholder="e.g., 6"
                      value={formData.durationMonths}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      disabled={isSubmitting}
                      required
                      aria-invalid={touched.durationMonths && !!errors.durationMonths}
                      aria-describedby={
                        touched.durationMonths && errors.durationMonths
                          ? 'lend-duration-error'
                          : undefined
                      }
                    />
                    <span className="input-suffix">Months</span>
                  </div>
                  {touched.durationMonths && errors.durationMonths && (
                    <p id="lend-duration-error" className="field-error" role="alert">
                      <AlertCircle size={14} aria-hidden="true" />
                      <span>{errors.durationMonths}</span>
                    </p>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="calc-form-actions">
                  <button
                    type="submit"
                    className="btn-calc-submit"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? (
                      <>
                        <span className="btn-inline-spinner" aria-hidden="true" />
                        <span>Calculating via FastAPI...</span>
                      </>
                    ) : (
                      <>
                        <Calculator size={18} aria-hidden="true" />
                        <span>Calculate Interest</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    className="btn-calc-reset"
                    onClick={handleReset}
                    disabled={isSubmitting}
                  >
                    <RotateCcw size={16} aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Results UI Card with Permanent Save Action */}
            {calculationResult && (
              <div className="calc-result-card" role="region" aria-live="polite">
                <div className="calc-result-header">
                  <div className="calc-result-badge">
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <span>FastAPI Authoritative Result</span>
                  </div>
                  <h2 className="calc-result-title">Calculation Summary</h2>
                </div>

                {/* Personalized Summary Callout */}
                <div className="calc-personalized-callout">
                  <Sparkles size={20} color="var(--color-primary)" style={{ flexShrink: 0 }} aria-hidden="true" />
                  <p className="personalized-message">
                    <strong>{userName}</strong>, you need to receive{' '}
                    <span className="highlight-amount">
                      {formatIndianCurrency(calculationResult.total_repayment)}
                    </span>{' '}
                    from <strong>{calculationResult.borrowerName}</strong> after{' '}
                    <strong>{calculationResult.duration_months} months</strong>.
                  </p>
                </div>

                {/* Results Breakdown Grid */}
                <div className="calc-breakdown-grid">
                  <div className="breakdown-item">
                    <span className="breakdown-label">Borrower's Name</span>
                    <span className="breakdown-value">{calculationResult.borrowerName}</span>
                  </div>

                  <div className="breakdown-item">
                    <span className="breakdown-label">Principal Amount Lent</span>
                    <span className="breakdown-value">
                      {formatIndianCurrency(calculationResult.principal)}
                    </span>
                  </div>

                  <div className="breakdown-item">
                    <span className="breakdown-label">Interest Rate & Period</span>
                    <span className="breakdown-value">
                      {calculationResult.rate}%{' '}
                      {calculationResult.rate_period === 'monthly' ? 'per month' : 'per year'}
                    </span>
                  </div>

                  <div className="breakdown-item">
                    <span className="breakdown-label">Duration</span>
                    <span className="breakdown-value">
                      {calculationResult.duration_months} {calculationResult.duration_months === 1 ? 'Month' : 'Months'}
                    </span>
                  </div>

                  <div className="breakdown-item highlight-interest">
                    <span className="breakdown-label">Total Interest</span>
                    <span className="breakdown-value text-accent-interest">
                      {formatIndianCurrency(calculationResult.interest)}
                    </span>
                  </div>

                  <div className="breakdown-item highlight-total">
                    <span className="breakdown-label">Total Amount Receivable</span>
                    <span className="breakdown-value text-accent-total">
                      {formatIndianCurrency(calculationResult.total_repayment)}
                    </span>
                  </div>
                </div>

                {/* Save Success Notice */}
                {saveSuccessMsg && (
                  <div className="calc-alert-success" role="status" style={{ marginBottom: '1.25rem' }}>
                    <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
                    <span>{saveSuccessMsg}</span>
                  </div>
                )}

                {/* Result Card Footer Actions */}
                <div className="calc-result-footer-actions">
                  <button
                    type="button"
                    className={`btn-save-record ${isRecordSaved ? 'btn-saved-success' : ''}`}
                    onClick={handleSaveRecord}
                    disabled={isSaving || isRecordSaved}
                    aria-label="Save this lent loan record permanently"
                  >
                    {isSaving ? (
                      <>
                        <span className="btn-inline-spinner" aria-hidden="true" />
                        <span>Saving to PostgreSQL...</span>
                      </>
                    ) : isRecordSaved ? (
                      <>
                        <Check size={18} aria-hidden="true" />
                        <span>Record Saved</span>
                      </>
                    ) : (
                      <>
                        <BookmarkPlus size={18} aria-hidden="true" />
                        <span>Save Lent Record</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    className="btn-calc-again"
                    onClick={() => {
                      setCalculationResult(null);
                      setIsRecordSaved(false);
                      setSaveSuccessMsg(null);
                      document.getElementById('lend-principal')?.focus();
                    }}
                  >
                    <span>Calculate Again</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ==============================================================================
             MY LENT MONEY RECORDS MANAGEMENT SECTION
             ============================================================================== */}
          <section className="borrowed-records-section" aria-labelledby="my-lent-records-heading">
            <div className="records-section-header">
              <div>
                <h2 id="my-lent-records-heading" className="records-section-title">
                  My Lent Money Records
                </h2>
                <p className="records-section-desc">
                  Track all your active and received peer loans permanently stored in PostgreSQL.
                </p>
              </div>

              <button
                type="button"
                className="btn-records-refresh"
                onClick={loadRecords}
                disabled={loadingRecords}
                aria-label="Refresh lent records list"
              >
                <RotateCcw size={15} className={loadingRecords ? 'spin-icon' : ''} aria-hidden="true" />
                <span>{loadingRecords ? 'Refreshing...' : 'Refresh'}</span>
              </button>
            </div>

            {/* Total Receivable Metric Banner */}
            <div className="outstanding-metric-card">
              <div className="outstanding-left">
                <span className="outstanding-label">Total Amount Receivable</span>
                <div className="outstanding-amount">
                  {formatIndianCurrency(recordsSummary.total_receivable)}
                </div>
                <p className="outstanding-subtext">
                  Sum of total receivable for active lent records only. Received loans are excluded.
                </p>
              </div>

              <div className="outstanding-stats">
                <div className="stat-pill active-stat">
                  <span className="stat-dot active-dot" aria-hidden="true" />
                  <span>{recordsSummary.active_count} Active Loans</span>
                </div>
                <div className="stat-pill repaid-stat">
                  <span className="stat-dot repaid-dot" aria-hidden="true" />
                  <span>{recordsSummary.received_count} Received Loans</span>
                </div>
              </div>
            </div>

            {/* Filter Tabs */}
            <div className="records-filter-tabs" role="tablist" aria-label="Filter records">
              <button
                type="button"
                role="tab"
                aria-selected={recordsFilter === 'active'}
                className={`filter-tab ${recordsFilter === 'active' ? 'tab-selected' : ''}`}
                onClick={() => setRecordsFilter('active')}
              >
                Active ({recordsSummary.active_count})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={recordsFilter === 'received'}
                className={`filter-tab ${recordsFilter === 'received' ? 'tab-selected' : ''}`}
                onClick={() => setRecordsFilter('received')}
              >
                Received ({recordsSummary.received_count})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={recordsFilter === 'all'}
                className={`filter-tab ${recordsFilter === 'all' ? 'tab-selected' : ''}`}
                onClick={() => setRecordsFilter('all')}
              >
                All Records ({(recordsSummary.records || []).length})
              </button>
            </div>

            {/* Records List Container */}
            {loadingRecords && !recordsSummary.records?.length ? (
              <div className="records-loading-card">
                <span className="btn-inline-spinner" aria-hidden="true" />
                <p>Loading your saved lent records from PostgreSQL...</p>
              </div>
            ) : displayedRecords.length === 0 ? (
              <div className="records-empty-card">
                <div className="empty-state-icon" aria-hidden="true">
                  <Coins size={36} />
                </div>
                <h3 className="empty-state-title">
                  {recordsFilter === 'active'
                    ? 'No Active Lent Records'
                    : recordsFilter === 'received'
                    ? 'No Received Records in History'
                    : 'No Lent Records Found'}
                </h3>
                <p className="empty-state-desc">
                  {recordsFilter === 'active'
                    ? 'When you calculate a loan above and click "Save Lent Record", your active receivable loans will appear here.'
                    : 'When you mark an active lent loan as received, it will be safely moved into your received history.'}
                </p>
              </div>
            ) : (
              <div className="records-card-list">
                {displayedRecords.map((record) => {
                  const isReceived = record.status === 'received';

                  return (
                    <article
                      key={record.id}
                      className={`borrowed-record-card ${isReceived ? 'record-repaid' : 'record-active'}`}
                    >
                      <header className="record-card-top">
                        <div className="record-lender-info">
                          <h3 className="record-lender-name">{record.borrower_name}</h3>
                          <span className="record-created-date">
                            Lent on {formatDate(record.created_at)}
                          </span>
                        </div>

                        {/* Status Badges */}
                        <div className="record-status-wrap">
                          {isReceived ? (
                            <span className="badge-status-repaid">
                              <CheckCircle2 size={13} aria-hidden="true" />
                              <span>Received on {formatDate(record.received_at)}</span>
                            </span>
                          ) : (
                            <span className="badge-status-active">
                              <Clock size={13} aria-hidden="true" />
                              <span>Active Loan</span>
                            </span>
                          )}
                        </div>
                      </header>

                      {/* Financial Detail Grid */}
                      <div className="record-metrics-row">
                        <div className="record-metric">
                          <span className="metric-tag">Principal Lent</span>
                          <span className="metric-num">
                            {formatIndianCurrency(record.principal)}
                          </span>
                        </div>

                        <div className="record-metric">
                          <span className="metric-tag">Interest Rate</span>
                          <span className="metric-num">
                            {record.interest_rate}% {record.rate_period === 'monthly' ? '/ mo' : '/ yr'}
                          </span>
                        </div>

                        <div className="record-metric">
                          <span className="metric-tag">Duration</span>
                          <span className="metric-num">
                            {record.duration_months} {record.duration_months === 1 ? 'Month' : 'Months'}
                          </span>
                        </div>

                        <div className="record-metric">
                          <span className="metric-tag">Total Interest</span>
                          <span className="metric-num text-interest">
                            {formatIndianCurrency(record.interest_amount)}
                          </span>
                        </div>

                        <div className="record-metric">
                          <span className="metric-tag">Total Receivable</span>
                          <span className="metric-num text-total">
                            {formatIndianCurrency(record.total_receivable)}
                          </span>
                        </div>
                      </div>

                      {/* Card Actions Footer */}
                      <footer className="record-card-actions">
                        {!isReceived ? (
                          <button
                            type="button"
                            className="btn-action-repay"
                            onClick={() => setReceiveModalRecord(record)}
                            aria-label={`Mark loan to ${record.borrower_name} as received`}
                          >
                            <Check size={16} aria-hidden="true" />
                            <span>Mark as Received</span>
                          </button>
                        ) : (
                          <span className="text-repaid-note">
                            <ShieldCheck size={16} color="var(--color-mint)" aria-hidden="true" />
                            <span>Fully received in loan history</span>
                          </span>
                        )}

                        <button
                          type="button"
                          className="btn-action-delete"
                          onClick={() => setDeleteModalRecord(record)}
                          aria-label={`Permanently delete loan record for ${record.borrower_name}`}
                        >
                          <Trash2 size={16} aria-hidden="true" />
                          <span>Delete Record</span>
                        </button>
                      </footer>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>

      {/* ==============================================================================
         CONFIRMATION MODAL: MARK AS RECEIVED
         ============================================================================== */}
      {receiveModalRecord && (
        <div
          className="modal-backdrop"
          onClick={() => !isReceiving && setReceiveModalRecord(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="receive-modal-title"
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-icon-wrap modal-icon-repay" aria-hidden="true">
              <CheckCircle2 size={30} />
            </div>

            <h3 id="receive-modal-title" className="modal-title">
              Confirm Full Repayment Received
            </h3>

            <p className="modal-question">
              Have you received the full{' '}
              <strong>{formatIndianCurrency(receiveModalRecord.total_receivable)}</strong> from{' '}
              <strong>{receiveModalRecord.borrower_name}</strong>?
            </p>

            <p className="modal-subtext">
              This will update the loan status to <strong>Received</strong> and remove{' '}
              {formatIndianCurrency(receiveModalRecord.total_receivable)} from your Total Amount Receivable balance. It will be permanently kept in your history.
            </p>

            <div className="modal-actions">
              <button
                type="button"
                className="btn-modal-cancel"
                onClick={() => setReceiveModalRecord(null)}
                disabled={isReceiving}
              >
                Cancel
              </button>

              <button
                type="button"
                className="btn-modal-confirm-repay"
                onClick={handleConfirmReceived}
                disabled={isReceiving}
              >
                {isReceiving ? (
                  <>
                    <span className="btn-inline-spinner" aria-hidden="true" />
                    <span>Confirming...</span>
                  </>
                ) : (
                  <span>Confirm Received</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================================
         CONFIRMATION MODAL: PERMANENT RECORD DELETION
         ============================================================================== */}
      {deleteModalRecord && (
        <div
          className="modal-backdrop"
          onClick={() => !isDeleting && setDeleteModalRecord(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-icon-wrap modal-icon-delete" aria-hidden="true">
              <AlertTriangle size={30} />
            </div>

            <h3 id="delete-modal-title" className="modal-title text-danger">
              Delete Lent Record
            </h3>

            <p className="modal-question">
              Are you sure you want to permanently delete this lent record for{' '}
              <strong>{deleteModalRecord.borrower_name}</strong>? This action cannot be undone.
            </p>

            <div className="delete-summary-box">
              <div className="delete-row">
                <span>Borrower Name:</span>
                <strong>{deleteModalRecord.borrower_name}</strong>
              </div>
              <div className="delete-row">
                <span>Total Receivable:</span>
                <strong>{formatIndianCurrency(deleteModalRecord.total_receivable)}</strong>
              </div>
              <p className="delete-warning-text">
                This record will be permanently deleted from PostgreSQL and will no longer appear in your active or history balances.
              </p>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn-modal-cancel"
                onClick={() => setDeleteModalRecord(null)}
                disabled={isDeleting}
              >
                Cancel
              </button>

              <button
                type="button"
                className="btn-modal-confirm-delete"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
              >
                {isDeleting ? (
                  <>
                    <span className="btn-inline-spinner" aria-hidden="true" />
                    <span>Deleting Permanently...</span>
                  </>
                ) : (
                  <span>Delete Permanently</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </>
  );
}
