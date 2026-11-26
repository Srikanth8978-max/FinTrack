import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Layers,
  Calculator,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  Calendar,
  Percent,
  Sparkles,
  BookmarkPlus,
  Clock,
  ShieldCheck,
  X,
  ChevronDown,
  ChevronUp,
  Undo2,
  Info,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { calculateEmi } from '../../services/calculationService';
import {
  saveEmiLoan,
  fetchEmiLoans,
  fetchEmiLoanById,
  markEmiInstallmentPaid,
  undoEmiInstallmentPayment,
} from '../../services/emiService';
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
 * Format ISO date string into readable DD-MM-YYYY format for Indian standard display.
 */
function formatDate(dateStr) {
  if (!dateStr) return '';
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      // YYYY-MM-DD to DD-MM-YYYY
      return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

const PRESET_PURPOSES = [
  'Car Loan',
  'Bike Loan',
  'Home Loan',
  'Personal Loan',
  'Education Loan',
  'Other',
];

export default function EmiCalculatorPage() {
  const { session } = useAuth();
  const token = session?.access_token;

  // Form Inputs State
  const [purposePreset, setPurposePreset] = useState('Car Loan');
  const [customPurpose, setCustomPurpose] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [principal, setPrincipal] = useState('');
  const [interestRate, setInterestRate] = useState('');
  const [ratePeriod, setRatePeriod] = useState('annual');

  // Form Validation & Interaction
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apiError, setApiError] = useState(null);

  // Calculation Result & Schedule Preview
  const [calcResult, setCalcResult] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState(null);

  // Saved Loans Portfolio State
  const [loansSummary, setLoansSummary] = useState({
    active_loans_count: 0,
    completed_loans_count: 0,
    total_remaining_scheduled_payments: '0.00',
    total_estimated_outstanding_principal: '0.00',
    next_upcoming_emi_date: null,
    loans: [],
  });
  const [loadingLoans, setLoadingLoans] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [actionSuccessMsg, setActionSuccessMsg] = useState(null);

  // Expanded loan details state (map loanId -> loan object with full instalments)
  const [expandedLoanDetails, setExpandedLoanDetails] = useState({});
  const [loadingLoanDetailId, setLoadingLoanDetailId] = useState(null);

  // Modals
  const [payModalItem, setPayModalItem] = useState(null); // { loan, installment }
  const [isPaying, setIsPaying] = useState(false);

  const [undoModalItem, setUndoModalItem] = useState(null); // { loan, installment }
  const [isUndoing, setIsUndoing] = useState(false);

  // Load user loans from backend
  const loadLoans = useCallback(async () => {
    if (!token) return;
    setLoadingLoans(true);
    setActionError(null);
    try {
      const data = await fetchEmiLoans(token);
      setLoansSummary(data);
    } catch (err) {
      console.error('[Fetch EMI Loans Error]', err);
      setActionError(err.message || 'Failed to fetch saved EMI loans.');
    } finally {
      setLoadingLoans(false);
    }
  }, [token]);

  // Initial load
  useEffect(() => {
    let ignore = false;
    if (!token) return;

    fetchEmiLoans(token)
      .then((data) => {
        if (!ignore) {
          setLoansSummary(data);
          setLoadingLoans(false);
        }
      })
      .catch((err) => {
        if (!ignore) {
          console.error('[Fetch EMI Loans Error]', err);
          setActionError(err.message || 'Failed to fetch saved EMI loans.');
          setLoadingLoans(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [token]);

  const resolvedPurpose = purposePreset === 'Other' ? customPurpose.trim() : purposePreset;

  // Validation
  const validate = () => {
    const newErrors = {};

    if (purposePreset === 'Other' && !customPurpose.trim()) {
      newErrors.purpose = 'Please specify the loan purpose.';
    }

    if (!startDate) {
      newErrors.startDate = 'Loan start date is required.';
    }

    if (!endDate) {
      newErrors.endDate = 'Loan end date is required.';
    } else if (startDate && endDate <= startDate) {
      newErrors.endDate = 'End date must be later than the start date.';
    }

    if (!principal || String(principal).trim() === '') {
      newErrors.principal = 'Loan amount is required.';
    } else {
      const pNum = Number(principal);
      if (isNaN(pNum) || pNum <= 0) {
        newErrors.principal = 'Loan amount must be greater than zero.';
      }
    }

    if (!interestRate || String(interestRate).trim() === '') {
      newErrors.interestRate = 'Interest rate is required.';
    } else {
      const rNum = Number(interestRate);
      if (isNaN(rNum) || rNum < 0) {
        newErrors.interestRate = 'Interest rate cannot be negative.';
      } else if (rNum > 1000) {
        newErrors.interestRate = 'Interest rate must not exceed 1000%.';
      }
    }

    return newErrors;
  };

  const handleReset = () => {
    setPurposePreset('Car Loan');
    setCustomPurpose('');
    setStartDate('');
    setEndDate('');
    setPrincipal('');
    setInterestRate('');
    setRatePeriod('annual');
    setErrors({});
    setTouched({});
    setApiError(null);
    setCalcResult(null);
    setSaveSuccessMsg(null);
  };

  const handleCalculate = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    setTouched({
      purpose: true,
      startDate: true,
      endDate: true,
      principal: true,
      interestRate: true,
    });

    const validationErrors = validate();
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    setApiError(null);
    setSaveSuccessMsg(null);

    try {
      const result = await calculateEmi({
        loanPurpose: resolvedPurpose,
        startDate,
        endDate,
        principal,
        interestRate,
        ratePeriod,
      });

      setCalcResult(result);
    } catch (err) {
      console.error('[Calculate EMI Error]', err);
      setApiError(err.message || 'Calculation request failed. Please verify dates and inputs.');
      setCalcResult(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Save calculated EMI loan permanently to PostgreSQL
  const handleSaveLoan = async () => {
    if (!token) {
      setApiError('Authentication session not found. Please log in again.');
      return;
    }
    if (!calcResult || isSaving) return;

    setIsSaving(true);
    setApiError(null);
    try {
      await saveEmiLoan(
        {
          loanPurpose: calcResult.loan_purpose,
          startDate: calcResult.start_date,
          endDate: calcResult.end_date,
          principal: calcResult.principal,
          interestRate: calcResult.interest_rate,
          ratePeriod: calcResult.rate_period,
        },
        token
      );

      setSaveSuccessMsg(
        `EMI loan for "${calcResult.loan_purpose}" and all ${calcResult.duration_months} instalments saved successfully!`
      );
      // Reload loans to show in portfolio immediately
      await loadLoans();
    } catch (err) {
      console.error('[Save EMI Loan Error]', err);
      setApiError(err.message || 'Failed to save loan to database.');
    } finally {
      setIsSaving(false);
    }
  };

  // Toggle detailed schedule for a saved loan
  const toggleSchedule = async (loanId) => {
    if (expandedLoanDetails[loanId]) {
      // Collapse
      setExpandedLoanDetails((prev) => {
        const copy = { ...prev };
        delete copy[loanId];
        return copy;
      });
      return;
    }

    if (!token) return;
    setLoadingLoanDetailId(loanId);
    try {
      const detail = await fetchEmiLoanById(loanId, token);
      setExpandedLoanDetails((prev) => ({ ...prev, [loanId]: detail }));
    } catch (err) {
      console.error('[Fetch Loan Detail Error]', err);
      setActionError(err.message || 'Failed to load detailed payment schedule.');
    } finally {
      setLoadingLoanDetailId(null);
    }
  };

  // Confirm Mark Instalment Paid
  const handleConfirmPay = async () => {
    if (!payModalItem || isPaying || !token) return;

    const { loan, installment } = payModalItem;
    setIsPaying(true);
    setActionError(null);

    try {
      const updatedLoan = await markEmiInstallmentPaid(loan.id, installment.id, token);
      setActionSuccessMsg(
        `Instalment #${installment.instalment_number} for "${loan.loan_purpose}" marked as paid!`
      );
      setPayModalItem(null);
      // Update expanded detail
      setExpandedLoanDetails((prev) => ({ ...prev, [loan.id]: updatedLoan }));
      // Reload summary
      await loadLoans();
    } catch (err) {
      console.error('[Pay Instalment Error]', err);
      setActionError(err.message || 'Failed to mark instalment as paid.');
    } finally {
      setIsPaying(false);
    }
  };

  // Confirm Undo Payment
  const handleConfirmUndo = async () => {
    if (!undoModalItem || isUndoing || !token) return;

    const { loan, installment } = undoModalItem;
    setIsUndoing(true);
    setActionError(null);

    try {
      const updatedLoan = await undoEmiInstallmentPayment(loan.id, installment.id, token);
      setActionSuccessMsg(
        `Payment for Instalment #${installment.instalment_number} has been undone.`
      );
      setUndoModalItem(null);
      // Update expanded detail
      setExpandedLoanDetails((prev) => ({ ...prev, [loan.id]: updatedLoan }));
      // Reload summary
      await loadLoans();
    } catch (err) {
      console.error('[Undo Payment Error]', err);
      setActionError(err.message || 'Failed to undo payment.');
    } finally {
      setIsUndoing(false);
    }
  };

  return (
    <>
      <Navbar />
      <main className="calculator-page">
        <div className="container">
          {/* Breadcrumb Navigation */}
          <div className="calc-breadcrumbs">
            <Link to="/dashboard" className="calc-breadcrumb-link">
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back to Dashboard</span>
            </Link>
          </div>

          {/* Hero Banner */}
          <div className="calculator-hero-banner">
            <div className="calc-hero-icon-wrap" aria-hidden="true">
              <Layers size={26} />
            </div>
            <h1 className="calc-hero-title">EMI Calculator & Loan Management</h1>
            <p className="calc-hero-desc">
              Calculate reducing-balance equated monthly instalments, review month-by-month schedules, and track payment milestones.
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

          {/* Action Error Alert Notification */}
          {actionError && (
            <div className="calc-alert-error" role="alert">
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
              <div>
                <strong>Action Failed</strong>
                <span>{actionError}</span>
              </div>
              <button
                type="button"
                className="alert-close-btn"
                onClick={() => setActionError(null)}
                aria-label="Dismiss alert"
              >
                <X size={16} />
              </button>
            </div>
          )}

          <div className="calc-layout-container">
            {/* Calculation Form Card */}
            <div className="calc-form-card">
              <h2 className="calc-card-title">EMI Calculator</h2>
              <p className="calc-card-subtitle">
                Enter your loan amount, calendar dates, and interest terms below.
              </p>

              {apiError && (
                <div className="calc-alert-error" role="alert">
                  <AlertCircle size={20} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
                  <div>
                    <strong>Calculation Error</strong>
                    <span>{apiError}</span>
                  </div>
                </div>
              )}

              <form className="calc-form" onSubmit={handleCalculate} noValidate>
                {/* 1. Purpose of Loan */}
                <div className="form-group">
                  <label htmlFor="emi-purpose-select" className="form-label">
                    What is the purpose of your loan? <span className="required-mark" aria-hidden="true">*</span>
                  </label>
                  <select
                    id="emi-purpose-select"
                    className="form-select"
                    value={purposePreset}
                    onChange={(e) => {
                      setPurposePreset(e.target.value);
                      if (calcResult) setCalcResult(null);
                    }}
                    disabled={isSubmitting}
                  >
                    {PRESET_PURPOSES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>

                  {purposePreset === 'Other' && (
                    <div style={{ marginTop: '0.6rem' }}>
                      <input
                        id="emi-custom-purpose"
                        type="text"
                        className={`form-input ${touched.purpose && errors.purpose ? 'input-error' : ''}`}
                        placeholder="e.g., Medical Emergency, Wedding Loan"
                        value={customPurpose}
                        onChange={(e) => {
                          setCustomPurpose(e.target.value);
                          if (calcResult) setCalcResult(null);
                        }}
                        disabled={isSubmitting}
                        required
                        aria-label="Custom loan purpose"
                      />
                      {touched.purpose && errors.purpose && (
                        <p className="field-error" role="alert">
                          <AlertCircle size={14} aria-hidden="true" />
                          <span>{errors.purpose}</span>
                        </p>
                      )}
                    </div>
                  )}
                  <span className="field-hint">Identify this loan in your personal portfolio.</span>
                </div>

                {/* 2 & 3. Calendar Start and End Dates */}
                <div className="form-row-two-col">
                  <div className="form-group">
                    <label htmlFor="emi-start-date" className="form-label">
                      Loan Start Date <span className="required-mark" aria-hidden="true">*</span>
                    </label>
                    <div className="input-wrapper">
                      <span className="input-icon" aria-hidden="true">
                        <Calendar size={18} />
                      </span>
                      <input
                        id="emi-start-date"
                        type="date"
                        className={`form-input ${touched.startDate && errors.startDate ? 'input-error' : ''}`}
                        value={startDate}
                        onChange={(e) => {
                          setStartDate(e.target.value);
                          if (calcResult) setCalcResult(null);
                        }}
                        disabled={isSubmitting}
                        required
                      />
                    </div>
                    {startDate && (
                      <span className="field-hint">Display: {formatDate(startDate)}</span>
                    )}
                    {touched.startDate && errors.startDate && (
                      <p className="field-error" role="alert">
                        <AlertCircle size={14} aria-hidden="true" />
                        <span>{errors.startDate}</span>
                      </p>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="emi-end-date" className="form-label">
                      Loan End Date <span className="required-mark" aria-hidden="true">*</span>
                    </label>
                    <div className="input-wrapper">
                      <span className="input-icon" aria-hidden="true">
                        <Calendar size={18} />
                      </span>
                      <input
                        id="emi-end-date"
                        type="date"
                        className={`form-input ${touched.endDate && errors.endDate ? 'input-error' : ''}`}
                        value={endDate}
                        onChange={(e) => {
                          setEndDate(e.target.value);
                          if (calcResult) setCalcResult(null);
                        }}
                        disabled={isSubmitting}
                        required
                      />
                    </div>
                    {endDate && (
                      <span className="field-hint">Display: {formatDate(endDate)}</span>
                    )}
                    {touched.endDate && errors.endDate && (
                      <p className="field-error" role="alert">
                        <AlertCircle size={14} aria-hidden="true" />
                        <span>{errors.endDate}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* 4. Actual Loan Amount */}
                <div className="form-group">
                  <label htmlFor="emi-principal" className="form-label">
                    How much money did you borrow? (₹) <span className="required-mark" aria-hidden="true">*</span>
                  </label>
                  <div className="input-wrapper">
                    <span className="input-prefix" aria-hidden="true">
                      ₹
                    </span>
                    <input
                      id="emi-principal"
                      type="number"
                      step="any"
                      min="1"
                      className={`form-input has-prefix ${
                        touched.principal && errors.principal ? 'input-error' : ''
                      }`}
                      placeholder="e.g., 500000"
                      value={principal}
                      onChange={(e) => {
                        setPrincipal(e.target.value);
                        if (calcResult) setCalcResult(null);
                      }}
                      disabled={isSubmitting}
                      required
                    />
                  </div>
                  {touched.principal && errors.principal && (
                    <p className="field-error" role="alert">
                      <AlertCircle size={14} aria-hidden="true" />
                      <span>{errors.principal}</span>
                    </p>
                  )}
                  <span className="field-hint">The borrowed principal amount in INR.</span>
                </div>

                {/* 5 & 6. Interest Rate and Period */}
                <div className="form-row-two-col">
                  <div className="form-group">
                    <label htmlFor="emi-rate" className="form-label">
                      Interest Rate (%) <span className="required-mark" aria-hidden="true">*</span>
                    </label>
                    <div className="input-wrapper">
                      <span className="input-icon" aria-hidden="true">
                        <Percent size={18} />
                      </span>
                      <input
                        id="emi-rate"
                        type="number"
                        step="any"
                        min="0"
                        className={`form-input ${
                          touched.interestRate && errors.interestRate ? 'input-error' : ''
                        }`}
                        placeholder="e.g., 12"
                        value={interestRate}
                        onChange={(e) => {
                          setInterestRate(e.target.value);
                          if (calcResult) setCalcResult(null);
                        }}
                        disabled={isSubmitting}
                        required
                      />
                    </div>
                    {touched.interestRate && errors.interestRate && (
                      <p className="field-error" role="alert">
                        <AlertCircle size={14} aria-hidden="true" />
                        <span>{errors.interestRate}</span>
                      </p>
                    )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="emi-rate-period" className="form-label">
                      Interest Rate Period <span className="required-mark" aria-hidden="true">*</span>
                    </label>
                    <select
                      id="emi-rate-period"
                      className="form-select"
                      value={ratePeriod}
                      onChange={(e) => {
                        setRatePeriod(e.target.value);
                        if (calcResult) setCalcResult(null);
                      }}
                      disabled={isSubmitting}
                    >
                      <option value="annual">Per Year (Annual %)</option>
                      <option value="monthly">Per Month (Monthly %)</option>
                    </select>
                  </div>
                </div>

                {/* 7. Loan Interest Method */}
                <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                  <label className="form-label">Loan Interest Method</label>
                  <div>
                    <span className="emi-method-badge">
                      <ShieldCheck size={14} aria-hidden="true" />
                      Reducing Balance EMI (Standard Amortization)
                    </span>
                  </div>
                  <span className="field-hint">
                    Monthly interest calculates on unpaid opening balance. Flat-rate method is not used.
                  </span>
                </div>

                {/* Actions */}
                <div className="calc-form-actions">
                  <button type="submit" className="btn-calc-submit" disabled={isSubmitting}>
                    {isSubmitting ? (
                      <>
                        <span className="btn-inline-spinner" aria-hidden="true" />
                        <span>Calculating EMI...</span>
                      </>
                    ) : (
                      <>
                        <Calculator size={18} aria-hidden="true" />
                        <span>Calculate EMI</span>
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

            {/* Calculation Results Card */}
            {calcResult && (
              <div className="calc-result-card" role="region" aria-live="polite">
                <div className="calc-result-header">
                  <div className="calc-result-badge">
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <span>FastAPI Authoritative Amortization</span>
                  </div>
                  <h2 className="calc-result-title">Calculation Summary</h2>
                </div>

                {/* Personalized Explanation */}
                <div className="calc-personalized-callout">
                  <Sparkles size={20} color="var(--color-primary)" style={{ flexShrink: 0 }} aria-hidden="true" />
                  <p className="personalized-message">
                    Your <strong>{calcResult.loan_purpose}</strong> has{' '}
                    <strong>{calcResult.duration_months} monthly instalments</strong>. Your first EMI is due on{' '}
                    <strong>{formatDate(calcResult.payment_schedule[0]?.due_date)}</strong>, and your final EMI is due on{' '}
                    <strong>
                      {formatDate(calcResult.payment_schedule[calcResult.payment_schedule.length - 1]?.due_date)}
                    </strong>
                    .
                  </p>
                </div>

                {/* Breakdown Grid */}
                <div className="calc-breakdown-grid">
                  <div className="breakdown-item">
                    <span className="breakdown-label">Loan Purpose</span>
                    <span className="breakdown-value">{calcResult.loan_purpose}</span>
                  </div>

                  <div className="breakdown-item">
                    <span className="breakdown-label">Loan Amount</span>
                    <span className="breakdown-value">
                      {formatIndianCurrency(calcResult.principal)}
                    </span>
                  </div>

                  <div className="breakdown-item">
                    <span className="breakdown-label">Interest Rate</span>
                    <span className="breakdown-value">
                      {calcResult.interest_rate}% {calcResult.rate_period === 'monthly' ? 'Monthly' : 'Yearly'}
                    </span>
                  </div>

                  <div className="breakdown-item">
                    <span className="breakdown-label">Duration</span>
                    <span className="breakdown-value">{calcResult.duration_months} Months</span>
                  </div>

                  <div className="breakdown-item highlight-total">
                    <span className="breakdown-label">Monthly EMI</span>
                    <span className="breakdown-value text-accent-total">
                      {formatIndianCurrency(calcResult.monthly_emi)}
                    </span>
                  </div>

                  <div className="breakdown-item highlight-interest">
                    <span className="breakdown-label">Total Interest</span>
                    <span className="breakdown-value text-accent-interest">
                      {formatIndianCurrency(calcResult.total_interest)}
                    </span>
                  </div>

                  <div className="breakdown-item highlight-total">
                    <span className="breakdown-label">Total Repayment</span>
                    <span className="breakdown-value text-accent-total">
                      {formatIndianCurrency(calcResult.total_repayment)}
                    </span>
                  </div>
                </div>

                {saveSuccessMsg && (
                  <div className="calc-alert-success" role="status" style={{ marginBottom: '1.25rem' }}>
                    <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
                    <span>{saveSuccessMsg}</span>
                  </div>
                )}

                {/* Save Button */}
                <div className="calc-result-footer-actions">
                  <button
                    type="button"
                    className="btn-save-record"
                    onClick={handleSaveLoan}
                    disabled={isSaving || !!saveSuccessMsg}
                  >
                    {isSaving ? (
                      <>
                        <span className="btn-inline-spinner" aria-hidden="true" />
                        <span>Saving Loan & Schedule...</span>
                      </>
                    ) : saveSuccessMsg ? (
                      <>
                        <ShieldCheck size={18} aria-hidden="true" />
                        <span>Loan Saved</span>
                      </>
                    ) : (
                      <>
                        <BookmarkPlus size={18} aria-hidden="true" />
                        <span>Save EMI Loan</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    className="btn-calc-again"
                    onClick={() => {
                      setCalcResult(null);
                      setSaveSuccessMsg(null);
                    }}
                  >
                    <span>Calculate Again</span>
                  </button>
                </div>

                {/* Unsaved Preview Schedule Notice */}
                <div style={{ marginTop: '1.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                    <Info size={16} color="var(--color-primary)" />
                    <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--color-navy)' }}>
                      Month-by-Month Amortization Preview ({calcResult.payment_schedule.length} Instalments)
                    </span>
                  </div>

                  <div className="schedule-table-wrap" style={{ maxHeight: '280px', overflowY: 'auto' }}>
                    <table className="schedule-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Due Date</th>
                          <th>Opening Principal</th>
                          <th>EMI Amount</th>
                          <th>Interest</th>
                          <th>Principal Paid</th>
                          <th>Closing Principal</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {calcResult.payment_schedule.map((row) => (
                          <tr key={row.instalment_number}>
                            <td><strong>{row.instalment_number}</strong></td>
                            <td>{formatDate(row.due_date)}</td>
                            <td>{formatIndianCurrency(row.opening_principal)}</td>
                            <td><strong>{formatIndianCurrency(row.emi_amount)}</strong></td>
                            <td>{formatIndianCurrency(row.interest_component)}</td>
                            <td>{formatIndianCurrency(row.principal_component)}</td>
                            <td>{formatIndianCurrency(row.closing_principal)}</td>
                            <td>
                              <span className="badge-inst-status pending">Pending</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <span className="field-hint" style={{ marginTop: '0.4rem', display: 'block' }}>
                    * Payment tracking is enabled after saving the loan into your personal portfolio.
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* ==============================================================================
             MY EMI LOANS PORTFOLIO SECTION
             ============================================================================== */}
          <section className="borrowed-records-section" aria-labelledby="my-emi-loans-heading">
            <div className="records-section-header">
              <div>
                <h2 id="my-emi-loans-heading" className="records-section-title">
                  My EMI Loans
                </h2>
                <p className="records-section-desc">
                  Track active and completed loans, monthly instalments, and remaining debt in PostgreSQL.
                </p>
              </div>

              <button
                type="button"
                className="btn-records-refresh"
                onClick={loadLoans}
                disabled={loadingLoans}
                aria-label="Refresh EMI loans list"
              >
                <RotateCcw size={15} className={loadingLoans ? 'spin-icon' : ''} aria-hidden="true" />
                <span>{loadingLoans ? 'Refreshing...' : 'Refresh'}</span>
              </button>
            </div>

            {/* Outstanding Portfolio Summary Banner */}
            <div className="outstanding-metric-card">
              <div className="outstanding-left">
                <span className="outstanding-label">Portfolio Outstanding Overview</span>
                <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap', marginTop: '0.35rem' }}>
                  <div>
                    <span style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.75)', display: 'block' }}>
                      Remaining Scheduled Payments
                    </span>
                    <div className="outstanding-amount" style={{ fontSize: '1.45rem' }}>
                      {formatIndianCurrency(loansSummary.total_remaining_scheduled_payments)}
                    </div>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.75)', display: 'block' }}>
                      Estimated Outstanding Principal
                    </span>
                    <div className="outstanding-amount" style={{ fontSize: '1.45rem', color: '#6EE7B7' }}>
                      {formatIndianCurrency(loansSummary.total_estimated_outstanding_principal)}
                    </div>
                  </div>
                </div>
                <p className="outstanding-subtext" style={{ marginTop: '0.6rem' }}>
                  Remaining scheduled payments includes unpaid future interest. Outstanding principal measures pure reducing loan debt.
                </p>
              </div>

              <div className="outstanding-stats">
                <div className="stat-pill active-stat">
                  <span className="stat-dot active-dot" aria-hidden="true" />
                  <span>{loansSummary.active_loans_count} Active Loans</span>
                </div>
                <div className="stat-pill repaid-stat">
                  <span className="stat-dot repaid-dot" aria-hidden="true" />
                  <span>{loansSummary.completed_loans_count} Completed</span>
                </div>
                {loansSummary.next_upcoming_emi_date && (
                  <div className="stat-pill" style={{ backgroundColor: '#FEF3C7', color: '#92400E' }}>
                    <Clock size={13} aria-hidden="true" />
                    <span>Next Due: {formatDate(loansSummary.next_upcoming_emi_date)}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Loans List */}
            {loadingLoans && (loansSummary.loans || []).length === 0 ? (
              <div className="records-loading-card">
                <span className="btn-inline-spinner dark-spinner" aria-hidden="true" />
                <span>Loading your EMI loans from PostgreSQL...</span>
              </div>
            ) : (loansSummary.loans || []).length === 0 ? (
              <div className="records-empty-card">
                <div className="empty-state-icon-wrap" aria-hidden="true">
                  <Clock size={32} />
                </div>
                <h3 className="empty-state-title">No saved EMI loans found</h3>
                <p className="empty-state-desc">
                  Calculate a loan above and click "Save EMI Loan" to track your monthly instalments, due dates, and amortization progress.
                </p>
              </div>
            ) : (
              <div>
                {(loansSummary.loans || []).map((loan) => {
                  const isExpanded = !!expandedLoanDetails[loan.id];
                  const detail = expandedLoanDetails[loan.id];
                  const isCompleted = loan.status === 'completed';

                  return (
                    <article key={loan.id} className="emi-loan-card">
                      <header className="emi-loan-header">
                        <div>
                          <h3 className="emi-loan-purpose">{loan.loan_purpose}</h3>
                          <div className="emi-loan-dates">
                            <span>Term: {formatDate(loan.start_date)} to {formatDate(loan.end_date)} ({loan.duration_months} Months)</span>
                          </div>
                        </div>

                        <div>
                          {isCompleted ? (
                            <span className="badge-status-repaid">
                              <CheckCircle2 size={13} aria-hidden="true" />
                              <span>Completed</span>
                            </span>
                          ) : (
                            <span className="badge-status-active">
                              <Clock size={13} aria-hidden="true" />
                              <span>Active Loan</span>
                            </span>
                          )}
                        </div>
                      </header>

                      {/* Progress Bar */}
                      <div className="loan-progress-wrap">
                        <div className="loan-progress-meta">
                          <span>
                            {loan.paid_instalments} of {loan.total_instalments} Instalments Paid ({loan.progress_percentage}%)
                          </span>
                          <span>
                            {loan.pending_instalments} Pending
                          </span>
                        </div>
                        <div className="loan-progress-bar-track" role="progressbar" aria-valuenow={loan.progress_percentage} aria-valuemin="0" aria-valuemax="100">
                          <div
                            className="loan-progress-bar-fill"
                            style={{ width: `${loan.progress_percentage}%` }}
                          />
                        </div>
                      </div>

                      {/* Financial Metrics Grid */}
                      <div className="emi-metrics-grid">
                        <div className="emi-metric-box">
                          <span className="label">Original Loan</span>
                          <span className="value">{formatIndianCurrency(loan.principal)}</span>
                        </div>

                        <div className="emi-metric-box">
                          <span className="label">Monthly EMI</span>
                          <span className="value">{formatIndianCurrency(loan.monthly_emi)}</span>
                        </div>

                        <div className="emi-metric-box">
                          <span className="label">Remaining Scheduled</span>
                          <span className="value highlight-scheduled">
                            {formatIndianCurrency(loan.remaining_scheduled_payments)}
                          </span>
                        </div>

                        <div className="emi-metric-box">
                          <span className="label">Outstanding Principal</span>
                          <span className={`value ${isCompleted ? 'highlight-completed' : 'highlight-principal'}`}>
                            {formatIndianCurrency(loan.estimated_outstanding_principal)}
                          </span>
                        </div>
                      </div>

                      {/* Toggle Schedule Button */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                        <div>
                          {!isCompleted && loan.next_unpaid_due_date && (
                            <span style={{ fontSize: '0.825rem', color: '#B45309', fontWeight: 600 }}>
                              Next EMI Due: {formatDate(loan.next_unpaid_due_date)}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          className="btn-toggle-schedule"
                          onClick={() => toggleSchedule(loan.id)}
                          disabled={loadingLoanDetailId === loan.id}
                        >
                          {loadingLoanDetailId === loan.id ? (
                            <>
                              <span className="btn-inline-spinner" aria-hidden="true" />
                              <span>Loading Schedule...</span>
                            </>
                          ) : isExpanded ? (
                            <>
                              <ChevronUp size={16} aria-hidden="true" />
                              <span>Hide Payment Schedule</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown size={16} aria-hidden="true" />
                              <span>View Payment Schedule</span>
                            </>
                          )}
                        </button>
                      </div>

                      {/* Expandable Schedule Tracker */}
                      {isExpanded && detail && detail.installments && (
                        <div className="schedule-table-wrap">
                          <table className="schedule-table">
                            <thead>
                              <tr>
                                <th>#</th>
                                <th>Due Date</th>
                                <th>EMI Amount</th>
                                <th>Principal</th>
                                <th>Interest</th>
                                <th>Closing Principal</th>
                                <th>Status</th>
                                <th>Action</th>
                              </tr>
                            </thead>
                            <tbody>
                              {detail.installments.map((inst, index) => {
                                const isPaid = inst.is_paid;
                                // Earliest unpaid is candidate for Pay
                                const isFirstUnpaid = !isPaid && (index === 0 || detail.installments[index - 1].is_paid);
                                // Most recently paid is candidate for Undo
                                const isLastPaid = isPaid && (index === detail.installments.length - 1 || !detail.installments[index + 1].is_paid);

                                let rowClass = '';
                                if (isPaid) rowClass = 'schedule-row-paid';
                                else if (isFirstUnpaid) rowClass = 'schedule-row-next-due';

                                return (
                                  <tr key={inst.id} className={rowClass}>
                                    <td><strong>{inst.instalment_number}</strong></td>
                                    <td>{formatDate(inst.due_date)}</td>
                                    <td><strong>{formatIndianCurrency(inst.emi_amount)}</strong></td>
                                    <td>{formatIndianCurrency(inst.principal_component)}</td>
                                    <td>{formatIndianCurrency(inst.interest_component)}</td>
                                    <td>{formatIndianCurrency(inst.closing_principal)}</td>
                                    <td>
                                      {isPaid ? (
                                        <span className="badge-inst-status paid">
                                          <CheckCircle2 size={12} aria-hidden="true" />
                                          <span>Paid {inst.paid_at ? `(${formatDate(inst.paid_at)})` : ''}</span>
                                        </span>
                                      ) : isFirstUnpaid ? (
                                        <span className="badge-inst-status next">
                                          <Clock size={12} aria-hidden="true" />
                                          <span>Next Due</span>
                                        </span>
                                      ) : (
                                        <span className="badge-inst-status pending">Pending</span>
                                      )}
                                    </td>
                                    <td>
                                      {isFirstUnpaid && (
                                        <button
                                          type="button"
                                          className="btn-inst-pay"
                                          onClick={() => setPayModalItem({ loan, installment: inst })}
                                          aria-label={`Mark instalment ${inst.instalment_number} as paid`}
                                        >
                                          Mark as Paid
                                        </button>
                                      )}

                                      {isLastPaid && (
                                        <button
                                          type="button"
                                          className="btn-inst-undo"
                                          onClick={() => setUndoModalItem({ loan, installment: inst })}
                                          aria-label={`Undo payment for instalment ${inst.instalment_number}`}
                                        >
                                          <Undo2 size={12} aria-hidden="true" />
                                          <span>Undo</span>
                                        </button>
                                      )}

                                      {!isFirstUnpaid && !isLastPaid && (
                                        <span style={{ fontSize: '0.75rem', color: '#94A3B8' }}>—</span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>

      {/* ==============================================================================
         MODAL: MARK INSTALMENT PAID
         ============================================================================== */}
      {payModalItem && (
        <div
          className="modal-backdrop"
          onClick={() => !isPaying && setPayModalItem(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="pay-modal-title"
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-icon-wrap modal-icon-repay" aria-hidden="true">
              <CheckCircle2 size={30} />
            </div>

            <h3 id="pay-modal-title" className="modal-title">
              Confirm EMI Payment
            </h3>

            <p className="modal-question">
              Confirm payment of{' '}
              <strong>{formatIndianCurrency(payModalItem.installment.emi_amount)}</strong> for{' '}
              <strong>Instalment #{payModalItem.installment.instalment_number}</strong>?
            </p>

            <div className="delete-summary-box">
              <div className="delete-row">
                <span>Loan Purpose:</span>
                <strong>{payModalItem.loan.loan_purpose}</strong>
              </div>
              <div className="delete-row">
                <span>Due Date:</span>
                <strong>{formatDate(payModalItem.installment.due_date)}</strong>
              </div>
              <div className="delete-row">
                <span>Principal Reduction:</span>
                <strong>{formatIndianCurrency(payModalItem.installment.principal_component)}</strong>
              </div>
              <div className="delete-row">
                <span>Interest Component:</span>
                <strong>{formatIndianCurrency(payModalItem.installment.interest_component)}</strong>
              </div>
            </div>

            <p className="modal-subtext" style={{ marginTop: '0.75rem' }}>
              This will record payment in PostgreSQL, update your completed instalment count, and reduce your estimated outstanding principal.
            </p>

            <div className="modal-actions">
              <button
                type="button"
                className="btn-modal-cancel"
                onClick={() => setPayModalItem(null)}
                disabled={isPaying}
              >
                Cancel
              </button>

              <button
                type="button"
                className="btn-modal-confirm-repay"
                onClick={handleConfirmPay}
                disabled={isPaying}
              >
                {isPaying ? (
                  <>
                    <span className="btn-inline-spinner" aria-hidden="true" />
                    <span>Confirming...</span>
                  </>
                ) : (
                  <span>Confirm Payment</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================================
         MODAL: UNDO INSTALMENT PAYMENT
         ============================================================================== */}
      {undoModalItem && (
        <div
          className="modal-backdrop"
          onClick={() => !isUndoing && setUndoModalItem(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="undo-modal-title"
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-icon-wrap modal-icon-delete" aria-hidden="true">
              <Undo2 size={30} />
            </div>

            <h3 id="undo-modal-title" className="modal-title">
              Undo EMI Payment
            </h3>

            <p className="modal-question">
              Are you sure you want to revert payment for{' '}
              <strong>Instalment #{undoModalItem.installment.instalment_number}</strong> ({formatIndianCurrency(undoModalItem.installment.emi_amount)})?
            </p>

            <p className="modal-subtext">
              This will reset the instalment status back to <strong>Pending</strong>, restore the scheduled balance, and increase your outstanding principal.
            </p>

            <div className="modal-actions">
              <button
                type="button"
                className="btn-modal-cancel"
                onClick={() => setUndoModalItem(null)}
                disabled={isUndoing}
              >
                Cancel
              </button>

              <button
                type="button"
                className="btn-modal-confirm-repay"
                onClick={handleConfirmUndo}
                disabled={isUndoing}
              >
                {isUndoing ? (
                  <>
                    <span className="btn-inline-spinner" aria-hidden="true" />
                    <span>Reverting...</span>
                  </>
                ) : (
                  <span>Confirm Undo</span>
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
