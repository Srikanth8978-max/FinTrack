import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  TrendingUp,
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
  Repeat,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { calculateCompoundInterest } from '../../services/calculationService';
import {
  saveCompoundBorrowedRecord,
  fetchCompoundBorrowedRecords,
  markCompoundBorrowedRecordRepaid,
  deleteCompoundBorrowedRecord,
} from '../../services/compoundInterestService';
import Navbar from '../../components/layout/Navbar';
import Footer from '../../components/layout/Footer';
import '../../styles/calculator.css';

/**
 * Format number to Indian Currency format with commas (e.g., ₹2,24,000.00).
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

/**
 * Human-readable compounding frequency label helper.
 */
function getFrequencyLabel(frequency) {
  switch (frequency?.toLowerCase()) {
    case 'monthly':
      return 'Monthly (12x/yr)';
    case 'quarterly':
      return 'Quarterly (4x/yr)';
    case 'half-yearly':
      return 'Half-Yearly (2x/yr)';
    case 'yearly':
      return 'Yearly (1x/yr)';
    default:
      return frequency || 'Monthly';
  }
}

export default function CompoundInterestPage() {
  const { user, session } = useAuth();
  const token = session?.access_token;

  // Extract authenticated user display name
  const userName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    (user?.email ? user.email.split('@')[0] : 'User');

  // Form inputs state
  const [formData, setFormData] = useState({
    lenderName: '',
    principal: '',
    rate: '',
    compoundingFrequency: 'monthly',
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

  // Compound Borrowed records state
  const [recordsSummary, setRecordsSummary] = useState({
    total_outstanding: '0.00',
    active_count: 0,
    repaid_count: 0,
    records: [],
  });
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [recordActionError, setRecordActionError] = useState(null);
  const [actionSuccessMsg, setActionSuccessMsg] = useState(null);

  // Modal Dialog states
  const [repayModalRecord, setRepayModalRecord] = useState(null);
  const [isRepaying, setIsRepaying] = useState(false);

  const [deleteModalRecord, setDeleteModalRecord] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Active filter tab: 'active' | 'repaid' | 'all'
  const [recordsFilter, setRecordsFilter] = useState('active');

  // Load user compound records from backend
  const loadRecords = useCallback(async () => {
    if (!token) return;
    setLoadingRecords(true);
    setRecordActionError(null);
    try {
      const data = await fetchCompoundBorrowedRecords(token);
      setRecordsSummary(data);
    } catch (err) {
      console.error('[Fetch Compound Borrowed Records Error]', err);
      setRecordActionError(err.message || 'Failed to fetch your saved compound records.');
    } finally {
      setLoadingRecords(false);
    }
  }, [token]);

  // Initial load on mount or when token changes
  useEffect(() => {
    let ignore = false;
    if (!token) return;

    fetchCompoundBorrowedRecords(token)
      .then((data) => {
        if (!ignore) {
          setRecordsSummary(data);
          setLoadingRecords(false);
        }
      })
      .catch((err) => {
        if (!ignore) {
          console.error('[Fetch Compound Records Error]', err);
          setRecordActionError(err.message || 'Failed to fetch your saved compound records.');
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
      case 'lenderName':
        if (!value.trim()) {
          return "Lender's name is required.";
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
        if (!value || String(value).trim() === '') {
          return 'Annual interest rate is required.';
        }
        const rNum = Number(value);
        if (isNaN(rNum) || !isFinite(rNum)) {
          return 'Please enter a valid interest rate.';
        }
        if (rNum < 0) {
          return 'Interest rate cannot be negative.';
        }
        if (rNum > 1000) {
          return 'Interest rate must be a realistic percentage (up to 1000%).';
        }
        return '';
      }

      case 'durationMonths': {
        if (!value || String(value).trim() === '') {
          return 'Duration in months is required.';
        }
        const dNum = Number(value);
        if (isNaN(dNum) || !Number.isInteger(dNum)) {
          return 'Duration must be a whole number of months.';
        }
        if (dNum <= 0) {
          return 'Duration must be at least 1 month.';
        }
        if (dNum > 1200) {
          return 'Duration cannot exceed 1200 months (100 years).';
        }
        return '';
      }

      default:
        return '';
    }
  };

  const validateAll = () => {
    const newErrors = {};
    const lenderErr = validateField('lenderName', formData.lenderName);
    const principalErr = validateField('principal', formData.principal);
    const rateErr = validateField('rate', formData.rate);
    const durationErr = validateField('durationMonths', formData.durationMonths);

    if (lenderErr) newErrors.lenderName = lenderErr;
    if (principalErr) newErrors.principal = principalErr;
    if (rateErr) newErrors.rate = rateErr;
    if (durationErr) newErrors.durationMonths = durationErr;

    return newErrors;
  };

  // Input change handler
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));

    // Invalidate stale calculation result on edit
    if (calculationResult) {
      setCalculationResult(null);
      setIsRecordSaved(false);
      setSaveSuccessMsg(null);
    }
    if (apiError) {
      setApiError(null);
    }

    if (touched[name]) {
      const err = validateField(name, value);
      setErrors((prev) => ({ ...prev, [name]: err }));
    }
  };

  const handleBlur = (e) => {
    const { name, value } = e.target;
    setTouched((prev) => ({ ...prev, [name]: true }));
    const err = validateField(name, value);
    setErrors((prev) => ({ ...prev, [name]: err }));
  };

  // Reset form handler
  const handleReset = () => {
    setFormData({
      lenderName: '',
      principal: '',
      rate: '',
      compoundingFrequency: 'monthly',
      durationMonths: '',
    });
    setErrors({});
    setTouched({});
    setApiError(null);
    setCalculationResult(null);
    setIsRecordSaved(false);
    setSaveSuccessMsg(null);
  };

  // Submit calculation to FastAPI backend
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (isSubmitting) return;

    setTouched({
      lenderName: true,
      principal: true,
      rate: true,
      compoundingFrequency: true,
      durationMonths: true,
    });

    const validationErrors = validateAll();
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    setApiError(null);
    setIsRecordSaved(false);
    setSaveSuccessMsg(null);

    try {
      const result = await calculateCompoundInterest({
        principal: formData.principal,
        rate: formData.rate,
        compoundingFrequency: formData.compoundingFrequency,
        durationMonths: formData.durationMonths,
      });

      setCalculationResult({
        ...result,
        lenderName: formData.lenderName.trim(),
      });
    } catch (err) {
      console.error('[Compound Calculation API Error]', err);
      setApiError(err.message || 'Calculation request failed. Please verify your connection.');
      setCalculationResult(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Save the calculated compound borrowed record to PostgreSQL
  const handleSaveRecord = async () => {
    if (!token) {
      setApiError('Authentication session not found. Please log in again.');
      return;
    }
    if (!calculationResult || isSaving || isRecordSaved) return;

    setIsSaving(true);
    setApiError(null);
    try {
      await saveCompoundBorrowedRecord(
        {
          lenderName: calculationResult.lenderName,
          principal: calculationResult.principal,
          rate: calculationResult.rate,
          compoundingFrequency: calculationResult.compounding_frequency,
          durationMonths: calculationResult.duration_months,
        },
        token
      );

      setIsRecordSaved(true);
      setSaveSuccessMsg(
        `Compound borrowed record for ${calculationResult.lenderName} saved permanently!`
      );
      // Reload records to update list and outstanding total immediately
      await loadRecords();
    } catch (err) {
      console.error('[Save Compound Record Error]', err);
      setApiError(err.message || 'Failed to save compound record to database.');
    } finally {
      setIsSaving(false);
    }
  };

  // Execute loan repayment confirmation
  const handleConfirmRepay = async () => {
    if (!repayModalRecord || isRepaying || !token) return;

    setIsRepaying(true);
    setRecordActionError(null);
    try {
      await markCompoundBorrowedRecordRepaid(repayModalRecord.id, token);
      setActionSuccessMsg(
        `Compound loan to ${repayModalRecord.lender_name} has been marked as fully repaid!`
      );
      setRepayModalRecord(null);
      await loadRecords();
    } catch (err) {
      console.error('[Repay Compound Loan Error]', err);
      setRecordActionError(err.message || 'Failed to mark loan as repaid.');
    } finally {
      setIsRepaying(false);
    }
  };

  // Execute permanent record deletion
  const handleConfirmDelete = async () => {
    if (!deleteModalRecord || isDeleting || !token) return;

    setIsDeleting(true);
    setRecordActionError(null);
    try {
      await deleteCompoundBorrowedRecord(deleteModalRecord.id, token);
      setActionSuccessMsg(
        `Compound record for ${deleteModalRecord.lender_name} has been permanently deleted.`
      );
      setDeleteModalRecord(null);
      await loadRecords();
    } catch (err) {
      console.error('[Delete Compound Record Error]', err);
      setRecordActionError(err.message || 'Failed to delete record.');
      setDeleteModalRecord(null);
    } finally {
      setIsDeleting(false);
    }
  };

  // Filter records for display
  const displayedRecords = (recordsSummary.records || []).filter((r) => {
    if (recordsFilter === 'active') return r.status === 'active';
    if (recordsFilter === 'repaid') return r.status === 'repaid';
    return true;
  });

  return (
    <>
      <Navbar />
      <main className="calculator-page">
        <div className="container">
          {/* Breadcrumb Navigation - Direct to Dashboard */}
          <div className="calc-breadcrumbs">
            <Link to="/dashboard" className="calc-breadcrumb-link">
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back to Dashboard</span>
            </Link>
          </div>

          {/* Page Hero Header */}
          <div className="calculator-hero-banner">
            <div className="calc-hero-icon-wrap" aria-hidden="true">
              <TrendingUp size={26} />
            </div>
            <h1 className="calc-hero-title">Compound Interest — Borrow Money</h1>
            <p className="calc-hero-desc">
              Calculate accumulated interest on borrowed money with compounding frequencies and permanently track debt liabilities.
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
              <h2 className="calc-card-title">Compound Interest Calculator</h2>
              <p className="calc-card-subtitle">
                Borrowing Flow: Enter loan amount, annual rate, and compounding terms below.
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
                {/* 1. Lender's Name */}
                <div className="form-group">
                  <label htmlFor="borrow-lender-name" className="form-label">
                    Who did you borrow money from? <span className="required-mark" aria-hidden="true">*</span>
                  </label>
                  <div className="input-wrapper">
                    <span className="input-icon" aria-hidden="true">
                      <User size={18} />
                    </span>
                    <input
                      id="borrow-lender-name"
                      name="lenderName"
                      type="text"
                      className={`form-input ${touched.lenderName && errors.lenderName ? 'input-error' : ''}`}
                      placeholder="e.g., Ramesh"
                      value={formData.lenderName}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      disabled={isSubmitting}
                      required
                      autoComplete="off"
                      aria-invalid={touched.lenderName && !!errors.lenderName}
                      aria-describedby={
                        touched.lenderName && errors.lenderName ? 'borrow-lender-error' : undefined
                      }
                    />
                  </div>
                  {touched.lenderName && errors.lenderName && (
                    <p id="borrow-lender-error" className="field-error" role="alert">
                      <AlertCircle size={14} aria-hidden="true" />
                      <span>{errors.lenderName}</span>
                    </p>
                  )}
                  <span className="field-hint">Enter the name of the person or entity you borrowed from.</span>
                </div>

                {/* 2. Principal Amount */}
                <div className="form-group">
                  <label htmlFor="borrow-principal" className="form-label">
                    How much money did you borrow? (₹) <span className="required-mark" aria-hidden="true">*</span>
                  </label>
                  <div className="input-wrapper">
                    <span className="input-prefix" aria-hidden="true">
                      ₹
                    </span>
                    <input
                      id="borrow-principal"
                      name="principal"
                      type="number"
                      step="any"
                      min="1"
                      className={`form-input has-prefix ${
                        touched.principal && errors.principal ? 'input-error' : ''
                      }`}
                      placeholder="e.g., 50000"
                      value={formData.principal}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      disabled={isSubmitting}
                      required
                      aria-invalid={touched.principal && !!errors.principal}
                      aria-describedby={
                        touched.principal && errors.principal ? 'borrow-principal-error' : undefined
                      }
                    />
                  </div>
                  {touched.principal && errors.principal && (
                    <p id="borrow-principal-error" className="field-error" role="alert">
                      <AlertCircle size={14} aria-hidden="true" />
                      <span>{errors.principal}</span>
                    </p>
                  )}
                  <span className="field-hint">The initial principal sum borrowed.</span>
                </div>

                {/* 3 & 4. Annual Interest Rate & Compounding Frequency */}
                <div className="form-row-two-col">
                  {/* Annual Interest Rate (%) */}
                  <div className="form-group">
                    <label htmlFor="borrow-rate" className="form-label">
                      Annual Interest Rate (%) <span className="required-mark" aria-hidden="true">*</span>
                    </label>
                    <div className="input-wrapper">
                      <span className="input-icon" aria-hidden="true">
                        <Percent size={18} />
                      </span>
                      <input
                        id="borrow-rate"
                        name="rate"
                        type="number"
                        step="any"
                        min="0"
                        className={`form-input ${touched.rate && errors.rate ? 'input-error' : ''}`}
                        placeholder="e.g., 10"
                        value={formData.rate}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        disabled={isSubmitting}
                        required
                        aria-invalid={touched.rate && !!errors.rate}
                        aria-describedby={
                          touched.rate && errors.rate ? 'borrow-rate-error' : undefined
                        }
                      />
                    </div>
                    {touched.rate && errors.rate && (
                      <p id="borrow-rate-error" className="field-error" role="alert">
                        <AlertCircle size={14} aria-hidden="true" />
                        <span>{errors.rate}</span>
                      </p>
                    )}
                    <span className="field-hint">Nominal annual interest rate (e.g. 10.5).</span>
                  </div>

                  {/* Compounding Frequency */}
                  <div className="form-group">
                    <label htmlFor="borrow-compounding-freq" className="form-label">
                      Compounding Frequency <span className="required-mark" aria-hidden="true">*</span>
                    </label>
                    <div className="input-wrapper">
                      <span className="input-icon" aria-hidden="true">
                        <Repeat size={18} />
                      </span>
                      <select
                        id="borrow-compounding-freq"
                        name="compoundingFrequency"
                        className="form-select"
                        value={formData.compoundingFrequency}
                        onChange={handleChange}
                        disabled={isSubmitting}
                        style={{ paddingLeft: '2.5rem' }}
                      >
                        <option value="monthly">Monthly (12 times/year)</option>
                        <option value="quarterly">Quarterly (4 times/year)</option>
                        <option value="half-yearly">Half-Yearly (2 times/year)</option>
                        <option value="yearly">Yearly (1 time/year)</option>
                      </select>
                    </div>
                    <span className="field-hint">How frequently interest compounds.</span>
                  </div>
                </div>

                {/* 5. Loan Duration in Months */}
                <div className="form-group">
                  <label htmlFor="borrow-duration" className="form-label">
                    Duration in Months <span className="required-mark" aria-hidden="true">*</span>
                  </label>
                  <div className="input-wrapper">
                    <span className="input-icon" aria-hidden="true">
                      <Calendar size={18} />
                    </span>
                    <input
                      id="borrow-duration"
                      name="durationMonths"
                      type="number"
                      step="1"
                      min="1"
                      className={`form-input ${
                        touched.durationMonths && errors.durationMonths ? 'input-error' : ''
                      }`}
                      placeholder="e.g., 12"
                      value={formData.durationMonths}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      disabled={isSubmitting}
                      required
                      aria-invalid={touched.durationMonths && !!errors.durationMonths}
                      aria-describedby={
                        touched.durationMonths && errors.durationMonths
                          ? 'borrow-duration-error'
                          : undefined
                      }
                    />
                    <span className="input-suffix">Months</span>
                  </div>
                  {touched.durationMonths && errors.durationMonths && (
                    <p id="borrow-duration-error" className="field-error" role="alert">
                      <AlertCircle size={14} aria-hidden="true" />
                      <span>{errors.durationMonths}</span>
                    </p>
                  )}
                  <span className="field-hint">Total loan period in months (e.g. 12 for 1 year).</span>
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
                        <TrendingUp size={18} aria-hidden="true" />
                        <span>Calculate Compound Interest</span>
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
                  <h2 className="calc-result-title">Compound Interest Summary</h2>
                </div>

                {/* Personalized Summary Callout */}
                <div className="calc-personalized-callout">
                  <Sparkles size={20} color="var(--color-primary)" style={{ flexShrink: 0 }} aria-hidden="true" />
                  <p className="personalized-message">
                    <strong>{userName}</strong>, you need to repay{' '}
                    <span className="highlight-amount">
                      {formatIndianCurrency(calculationResult.total_repayment)}
                    </span>{' '}
                    to <strong>{calculationResult.lenderName}</strong> after{' '}
                    <strong>{calculationResult.duration_months} months</strong> with{' '}
                    <strong>{getFrequencyLabel(calculationResult.compounding_frequency)}</strong> compounding.
                  </p>
                </div>

                {/* Results Breakdown Grid */}
                <div className="calc-breakdown-grid">
                  <div className="breakdown-item">
                    <span className="breakdown-label">Lender's Name</span>
                    <span className="breakdown-value">{calculationResult.lenderName}</span>
                  </div>

                  <div className="breakdown-item">
                    <span className="breakdown-label">Principal Amount</span>
                    <span className="breakdown-value">
                      {formatIndianCurrency(calculationResult.principal)}
                    </span>
                  </div>

                  <div className="breakdown-item">
                    <span className="breakdown-label">Annual Interest Rate</span>
                    <span className="breakdown-value">{calculationResult.rate}% p.a.</span>
                  </div>

                  <div className="breakdown-item">
                    <span className="breakdown-label">Compounding Frequency</span>
                    <span className="breakdown-value">
                      {getFrequencyLabel(calculationResult.compounding_frequency)}
                    </span>
                  </div>

                  <div className="breakdown-item">
                    <span className="breakdown-label">Duration</span>
                    <span className="breakdown-value">
                      {calculationResult.duration_months}{' '}
                      {calculationResult.duration_months === 1 ? 'Month' : 'Months'}
                    </span>
                  </div>

                  <div className="breakdown-item highlight-interest">
                    <span className="breakdown-label">Compound Interest</span>
                    <span className="breakdown-value text-accent-interest">
                      {formatIndianCurrency(calculationResult.interest)}
                    </span>
                  </div>

                  <div className="breakdown-item highlight-total">
                    <span className="breakdown-label">Total Repayment</span>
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
                    aria-label="Save this compound borrowed record permanently"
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
                        <span>Save Borrowed Record</span>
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
                      document.getElementById('borrow-principal')?.focus();
                    }}
                  >
                    <span>Calculate Again</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ==============================================================================
             MY COMPOUND BORROWED RECORDS MANAGEMENT SECTION
             ============================================================================== */}
          <section className="borrowed-records-section" aria-labelledby="my-records-heading">
            <div className="records-section-header">
              <div>
                <h2 id="my-records-heading" className="records-section-title">
                  My Borrowed Records
                </h2>
                <p className="records-section-desc">
                  Track all your compound interest peer loans permanently stored in PostgreSQL.
                </p>
              </div>

              <button
                type="button"
                className="btn-records-refresh"
                onClick={loadRecords}
                disabled={loadingRecords}
                aria-label="Refresh compound borrowed records list"
              >
                <RotateCcw size={15} className={loadingRecords ? 'spin-icon' : ''} aria-hidden="true" />
                <span>{loadingRecords ? 'Refreshing...' : 'Refresh'}</span>
              </button>
            </div>

            {/* Total Outstanding Metric Banner */}
            <div className="outstanding-metric-card">
              <div className="outstanding-left">
                <span className="outstanding-label">Total Outstanding Amount</span>
                <div className="outstanding-amount">
                  {formatIndianCurrency(recordsSummary.total_outstanding)}
                </div>
                <p className="outstanding-subtext">
                  Sum of total repayment for active compound loans only. Repaid loans are excluded.
                </p>
              </div>

              <div className="outstanding-stats">
                <div className="stat-pill active-stat">
                  <span className="stat-dot active-dot" aria-hidden="true" />
                  <span>{recordsSummary.active_count} Active Loans</span>
                </div>
                <div className="stat-pill repaid-stat">
                  <span className="stat-dot repaid-dot" aria-hidden="true" />
                  <span>{recordsSummary.repaid_count} Repaid Loans</span>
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
                aria-selected={recordsFilter === 'repaid'}
                className={`filter-tab ${recordsFilter === 'repaid' ? 'tab-selected' : ''}`}
                onClick={() => setRecordsFilter('repaid')}
              >
                Repaid ({recordsSummary.repaid_count})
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

            {/* Records List / Cards */}
            {loadingRecords && (recordsSummary.records || []).length === 0 ? (
              <div className="records-loading-card">
                <span className="btn-inline-spinner dark-spinner" aria-hidden="true" />
                <span>Loading your compound borrowed records from PostgreSQL...</span>
              </div>
            ) : displayedRecords.length === 0 ? (
              <div className="records-empty-card">
                <div className="empty-state-icon-wrap" aria-hidden="true">
                  <Clock size={32} />
                </div>
                <h3 className="empty-state-title">
                  {recordsFilter === 'active'
                    ? 'No active compound borrowed loans'
                    : recordsFilter === 'repaid'
                    ? 'No repaid compound loans recorded yet'
                    : 'No compound borrowed records found'}
                </h3>
                <p className="empty-state-desc">
                  {recordsFilter === 'active'
                    ? 'When you calculate a loan above and click "Save Borrowed Record", your active debt and settlement milestones will appear here.'
                    : 'When you mark an active loan as repaid, it will be safely moved into your repayment history.'}
                </p>
              </div>
            ) : (
              <div className="records-card-list">
                {displayedRecords.map((record) => {
                  const isRepaid = record.status === 'repaid';

                  return (
                    <article
                      key={record.id}
                      className={`borrowed-record-card ${isRepaid ? 'record-repaid' : 'record-active'}`}
                    >
                      <header className="record-card-top">
                        <div className="record-lender-info">
                          <h3 className="record-lender-name">{record.lender_name}</h3>
                          <span className="record-created-date">
                            Borrowed on {formatDate(record.created_at)}
                          </span>
                        </div>

                        {/* Status Badges */}
                        <div className="record-status-wrap">
                          {isRepaid ? (
                            <span className="badge-status-repaid">
                              <CheckCircle2 size={13} aria-hidden="true" />
                              <span>Repaid on {formatDate(record.repaid_at)}</span>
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
                          <span className="metric-tag">Principal</span>
                          <span className="metric-num">
                            {formatIndianCurrency(record.principal)}
                          </span>
                        </div>

                        <div className="record-metric">
                          <span className="metric-tag">Annual Rate</span>
                          <span className="metric-num">{record.interest_rate}% p.a.</span>
                        </div>

                        <div className="record-metric">
                          <span className="metric-tag">Frequency</span>
                          <span className="metric-num">
                            {getFrequencyLabel(record.compounding_frequency)}
                          </span>
                        </div>

                        <div className="record-metric">
                          <span className="metric-tag">Duration</span>
                          <span className="metric-num">
                            {record.duration_months} {record.duration_months === 1 ? 'Month' : 'Months'}
                          </span>
                        </div>

                        <div className="record-metric">
                          <span className="metric-tag">Compound Interest</span>
                          <span className="metric-num text-interest">
                            {formatIndianCurrency(record.interest_amount)}
                          </span>
                        </div>

                        <div className="record-metric">
                          <span className="metric-tag">Total Repayment</span>
                          <span className="metric-num text-total">
                            {formatIndianCurrency(record.total_repayment)}
                          </span>
                        </div>
                      </div>

                      {/* Card Actions Footer */}
                      <footer className="record-card-actions">
                        {!isRepaid ? (
                          <button
                            type="button"
                            className="btn-action-repay"
                            onClick={() => setRepayModalRecord(record)}
                            aria-label={`Mark loan to ${record.lender_name} as repaid`}
                          >
                            <Check size={16} aria-hidden="true" />
                            <span>Mark as Repaid</span>
                          </button>
                        ) : (
                          <span className="text-repaid-note">
                            <ShieldCheck size={16} color="var(--color-mint)" aria-hidden="true" />
                            <span>Fully settled in loan history</span>
                          </span>
                        )}

                        <button
                          type="button"
                          className="btn-action-delete"
                          onClick={() => setDeleteModalRecord(record)}
                          aria-label={`Permanently delete loan record for ${record.lender_name}`}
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
         CONFIRMATION MODAL: MARK AS REPAID
         ============================================================================== */}
      {repayModalRecord && (
        <div
          className="modal-backdrop"
          onClick={() => !isRepaying && setRepayModalRecord(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="repay-modal-title"
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-icon-wrap modal-icon-repay" aria-hidden="true">
              <CheckCircle2 size={30} />
            </div>

            <h3 id="repay-modal-title" className="modal-title">
              Confirm Loan Repayment
            </h3>

            <p className="modal-question">
              Have you fully repaid{' '}
              <strong>{formatIndianCurrency(repayModalRecord.total_repayment)}</strong> to{' '}
              <strong>{repayModalRecord.lender_name}</strong>?
            </p>

            <p className="modal-subtext">
              This will update the loan status to <strong>Repaid</strong> and remove{' '}
              {formatIndianCurrency(repayModalRecord.total_repayment)} from your Total Outstanding balance. It will be permanently kept in your repayment history.
            </p>

            <div className="modal-actions">
              <button
                type="button"
                className="btn-modal-cancel"
                onClick={() => setRepayModalRecord(null)}
                disabled={isRepaying}
              >
                Cancel
              </button>

              <button
                type="button"
                className="btn-modal-confirm-repay"
                onClick={handleConfirmRepay}
                disabled={isRepaying}
              >
                {isRepaying ? (
                  <>
                    <span className="btn-inline-spinner" aria-hidden="true" />
                    <span>Confirming...</span>
                  </>
                ) : (
                  <span>Confirm Repayment</span>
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
              Delete Borrowed Record
            </h3>

            <p className="modal-question">
              Are you sure you want to permanently delete this borrowed record for{' '}
              <strong>{deleteModalRecord.lender_name}</strong>? This action cannot be undone.
            </p>

            <div className="delete-summary-box">
              <div className="delete-row">
                <span>Lender Name:</span>
                <strong>{deleteModalRecord.lender_name}</strong>
              </div>
              <div className="delete-row">
                <span>Total Repayment:</span>
                <strong>{formatIndianCurrency(deleteModalRecord.total_repayment)}</strong>
              </div>
              <div className="delete-row">
                <span>Compounding:</span>
                <strong>{getFrequencyLabel(deleteModalRecord.compounding_frequency)}</strong>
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
