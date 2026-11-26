import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  LogOut,
  ShieldCheck,
  Calculator,
  TrendingUp,
  Layers,
  ArrowDownLeft,
  ArrowUpRight,
  Coins,
  ArrowRight,
  History,
  AlertCircle,
  RefreshCw,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Calendar,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { fetchDashboardSummary } from '../services/dashboardService';
import BorrowingDistributionChart from '../components/dashboard/BorrowingDistributionChart';
import DashboardSkeleton from '../components/dashboard/DashboardSkeleton';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import '../styles/dashboard.css';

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
 * Format ISO date string into readable DD-MM-YYYY format.
 */
function formatDate(dateStr) {
  if (!dateStr) return '';
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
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

/**
 * Format full timestamp into friendly readable date and time.
 */
function formatTimestamp(timestampStr) {
  if (!timestampStr) return '';
  try {
    const d = new Date(timestampStr);
    return d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return timestampStr;
  }
}

export default function Dashboard() {
  const { user, session, openLogoutModal } = useAuth();
  const token = session?.access_token;

  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Load consolidated dashboard metrics from backend (used by Retry buttons)
  const loadDashboard = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDashboardSummary(token);
      setSummary(data);
    } catch (err) {
      console.error('[Dashboard Summary Fetch Error]', err);
      setError(err.message || 'Unable to load your financial overview. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    let ignore = false;
    if (token) {
      fetchDashboardSummary(token)
        .then((data) => {
          if (!ignore) {
            setSummary(data);
            setLoading(false);
          }
        })
        .catch((err) => {
          if (!ignore) {
            console.error('[Dashboard Summary Fetch Error]', err);
            setError(err.message || 'Unable to load your financial overview. Please check your connection and try again.');
            setLoading(false);
          }
        });
    }

    return () => {
      ignore = true;
    };
  }, [token]);

  // Extract display name from authenticated user metadata
  const fullName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    (user?.email ? user.email.split('@')[0] : '');

  const welcomeMessage = fullName ? `Welcome, ${fullName}!` : 'Welcome!';

  // User initials for avatar circle
  const initials = fullName
    ? fullName
        .split(' ')
        .filter(Boolean)
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : 'U';

  const handleLogoutClick = () => {
    openLogoutModal();
  };

  return (
    <>
      <Navbar />
      <main className="dashboard-page">
        <div className="container">
          {/* Header Card with User Greeting & Profile Meta */}
          <header className="dashboard-header-card">
            <div className="dashboard-welcome-left">
              <div className="dashboard-avatar" aria-hidden="true">
                {initials}
              </div>
              <div>
                <h1 className="dashboard-title">{welcomeMessage}</h1>
                <div className="dashboard-user-meta">
                  <span className="dashboard-email">{user?.email}</span>
                  <span className="dashboard-badge-auth">
                    <ShieldCheck size={14} aria-hidden="true" />
                    Supabase Authenticated
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              className="btn-dashboard-logout"
              onClick={handleLogoutClick}
              aria-label="Log out of FinTrack"
            >
              <LogOut size={16} aria-hidden="true" />
              <span>Log Out</span>
            </button>
          </header>

          {/* Error State: Primary card if initial load fails and no summary data exists */}
          {error && !summary ? (
            <div className="dashboard-error-card" role="alert">
              <div className="error-icon-wrap" aria-hidden="true">
                <AlertCircle size={32} />
              </div>
              <h2 className="error-card-title">Unable to Load Dashboard</h2>
              <p className="error-card-message">
                {error}
              </p>
              <button
                type="button"
                className="btn-retry-primary"
                onClick={loadDashboard}
                disabled={loading}
                aria-label="Retry loading dashboard"
              >
                <RefreshCw size={16} className={loading ? 'spinning' : ''} aria-hidden="true" />
                <span>{loading ? 'Retrying...' : 'Try Again'}</span>
              </button>
            </div>
          ) : loading && !summary ? (
            <DashboardSkeleton />
          ) : (
            <>
              {/* Background refresh error banner (if existing summary is preserved) */}
              {error && (
                <div className="dashboard-error-banner" role="alert">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <AlertCircle size={20} aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                  <button
                    type="button"
                    className="btn-retry"
                    onClick={loadDashboard}
                    disabled={loading}
                    aria-label="Retry loading dashboard"
                  >
                    <RefreshCw size={14} className={loading ? 'spinning' : ''} aria-hidden="true" />
                    <span>{loading ? 'Retrying...' : 'Retry'}</span>
                  </button>
                </div>
              )}
              {/* ================================================================
                  Section 1: Financial Calculators Quick Access
                  ================================================================ */}
              <section className="dashboard-section" aria-labelledby="calculators-heading">
                <div className="section-header-row">
                  <div>
                    <h2 id="calculators-heading" className="dashboard-section-title">
                      Financial Calculators
                    </h2>
                    <p className="dashboard-section-desc">
                      Interactive tools to calculate interest terms, compound accrual, and repayment schedules.
                    </p>
                  </div>
                </div>

                <div className="calculators-grid">
                  {/* Simple Interest Calculator */}
                  <div className="calc-nav-card">
                    <div className="calc-nav-icon-wrap" aria-hidden="true">
                      <Calculator size={22} />
                    </div>
                    <h3 className="calc-nav-title">Simple Interest Calculator</h3>
                    <p className="calc-nav-desc">
                      Calculate interest using principal, rate, and duration for peer loans.
                    </p>
                    <div className="calc-nav-footer">
                      <Link
                        to="/calculators/simple-interest"
                        className="btn-calc-nav"
                        aria-label="Open Simple Interest Calculator"
                      >
                        <span>Open Calculator</span>
                        <ArrowRight size={16} aria-hidden="true" />
                      </Link>
                    </div>
                  </div>

                  {/* Compound Interest Calculator */}
                  <div className="calc-nav-card">
                    <div className="calc-nav-icon-wrap" aria-hidden="true">
                      <TrendingUp size={22} />
                    </div>
                    <h3 className="calc-nav-title">Compound Interest Calculator</h3>
                    <p className="calc-nav-desc">
                      Calculate compound interest across monthly, quarterly, and annual intervals.
                    </p>
                    <div className="calc-nav-footer">
                      <Link
                        to="/calculators/compound-interest"
                        className="btn-calc-nav"
                        aria-label="Open Compound Interest Calculator"
                      >
                        <span>Open Calculator</span>
                        <ArrowRight size={16} aria-hidden="true" />
                      </Link>
                    </div>
                  </div>

                  {/* EMI Calculator */}
                  <div className="calc-nav-card">
                    <div className="calc-nav-icon-wrap" aria-hidden="true">
                      <Layers size={22} />
                    </div>
                    <h3 className="calc-nav-title">EMI Calculator</h3>
                    <p className="calc-nav-desc">
                      Calculate reducing balance EMI and generate complete month-by-month schedules.
                    </p>
                    <div className="calc-nav-footer">
                      <Link
                        to="/calculators/emi"
                        className="btn-calc-nav"
                        aria-label="Open EMI Calculator"
                      >
                        <span>Open Calculator</span>
                        <ArrowRight size={16} aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </div>
              </section>

              {/* ================================================================
                  Section 2: 6 Financial Summary Overview Cards
                  ================================================================ */}
              <section className="dashboard-section" aria-labelledby="overview-heading">
                <div className="section-header-row">
                  <div>
                    <h2 id="overview-heading" className="dashboard-section-title">
                      Financial Overview
                    </h2>
                    <p className="dashboard-section-desc">
                      Real-time consolidated snapshot of personal borrowings, lendings, and reducing balance EMI obligations.
                    </p>
                  </div>
                  {summary?.active_loans_count > 0 ? (
                    <div className="overview-status-tag active-tag" role="status">
                      <ShieldCheck size={14} aria-hidden="true" />
                      <span>
                        {summary.active_loans_count} Active Borrowing
                        {summary.active_loans_count === 1 ? '' : 's'}
                      </span>
                    </div>
                  ) : (
                    <div className="overview-status-tag" role="status">
                      <CheckCircle2 size={14} aria-hidden="true" />
                      <span>No Active Borrowings</span>
                    </div>
                  )}
                </div>

                <div className="dashboard-grid-6">
                  {/* Card 1 — Total Borrowed Principal */}
                  <div className="metric-card">
                    <div className="metric-header">
                      <span className="metric-label">Total Borrowed Principal</span>
                      <div className="metric-icon-wrap metric-icon-borrowed" aria-hidden="true">
                        <ArrowDownLeft size={18} />
                      </div>
                    </div>
                    <div className="metric-value">
                      {formatIndianCurrency(summary?.total_borrowed_principal || '0.00')}
                    </div>
                    <div className="metric-subtext">
                      Historical total borrowed principal, including completed loans
                    </div>
                  </div>

                  {/* Card 2 — Total Lent Principal */}
                  <div className="metric-card">
                    <div className="metric-header">
                      <span className="metric-label">Total Lent Principal</span>
                      <div className="metric-icon-wrap metric-icon-lent" aria-hidden="true">
                        <ArrowUpRight size={18} />
                      </div>
                    </div>
                    <div className="metric-value">
                      {formatIndianCurrency(summary?.total_lent_principal || '0.00')}
                    </div>
                    <div className="metric-subtext">
                      Historical principal given to peers, including completed records
                    </div>
                  </div>

                  {/* Card 3 — Outstanding Borrowed Principal */}
                  <div className="metric-card">
                    <div className="metric-header">
                      <span className="metric-label">Outstanding Borrowed Principal</span>
                      <div className="metric-icon-wrap metric-icon-payable" aria-hidden="true">
                        <Coins size={18} />
                      </div>
                    </div>
                    <div className="metric-value" style={{ color: '#DC2626' }}>
                      {formatIndianCurrency(summary?.outstanding_borrowed_principal || '0.00')}
                    </div>
                    <div className="metric-subtext">
                      Estimated outstanding principal on active borrowings
                    </div>
                  </div>

                  {/* Card 4 — Outstanding Lent Principal */}
                  <div className="metric-card">
                    <div className="metric-header">
                      <span className="metric-label">Outstanding Lent Principal</span>
                      <div className="metric-icon-wrap metric-icon-receivable" aria-hidden="true">
                        <Coins size={18} />
                      </div>
                    </div>
                    <div className="metric-value" style={{ color: '#059669' }}>
                      {formatIndianCurrency(summary?.outstanding_lent_principal || '0.00')}
                    </div>
                    <div className="metric-subtext">
                      Principal still expected to be received from active peers
                    </div>
                  </div>

                  {/* Card 5 — Active Loans */}
                  <div className="metric-card">
                    <div className="metric-header">
                      <span className="metric-label">Active Loans</span>
                      <div className="metric-icon-wrap metric-icon-borrowed" aria-hidden="true">
                        <Layers size={18} />
                      </div>
                    </div>
                    <div className="metric-value">
                      {summary?.active_loans_count || 0}
                    </div>
                    <div className="metric-subtext">
                      {summary
                        ? `${summary.si_active_count} SI • ${summary.ci_active_count} CI • ${summary.emi_active_count} EMI active`
                        : 'Active borrowing records across calculators'}
                    </div>
                  </div>

                  {/* Card 6 — Next EMI Payment */}
                  <div className="metric-card metric-card-next-emi">
                    <div>
                      <div className="metric-header">
                        <span className="metric-label">Next EMI Payment</span>
                        {summary?.next_emi_payment ? (
                          <span
                            className={`metric-badge-wrap ${
                              summary.next_emi_payment.status === 'overdue'
                                ? 'badge-overdue'
                                : summary.next_emi_payment.status === 'due_today'
                                ? 'badge-today'
                                : 'badge-upcoming'
                            }`}
                          >
                            {summary.next_emi_payment.status === 'overdue' && (
                              <AlertTriangle size={12} aria-hidden="true" />
                            )}
                            {summary.next_emi_payment.status === 'due_today' && (
                              <Clock size={12} aria-hidden="true" />
                            )}
                            {summary.next_emi_payment.status === 'upcoming' && (
                              <Calendar size={12} aria-hidden="true" />
                            )}
                            <span>
                              {summary.next_emi_payment.status === 'overdue'
                                ? 'Overdue'
                                : summary.next_emi_payment.status === 'due_today'
                                ? 'Due Today'
                                : 'Upcoming'}
                            </span>
                          </span>
                        ) : (
                          <div className="metric-icon-wrap metric-icon-receivable" aria-hidden="true">
                            <CheckCircle2 size={18} />
                          </div>
                        )}
                      </div>

                      <div className="metric-value" style={{ fontSize: '1.4rem' }}>
                        {summary?.next_emi_payment
                          ? formatIndianCurrency(summary.next_emi_payment.emi_amount)
                          : 'All Clear'}
                      </div>
                    </div>

                    <div className="metric-subtext">
                      {summary?.next_emi_payment ? (
                        <>
                          <strong>{summary.next_emi_payment.loan_purpose}</strong> • Inst #
                          {summary.next_emi_payment.instalment_number} • Due{' '}
                          {formatDate(summary.next_emi_payment.due_date)}
                        </>
                      ) : (
                        'No upcoming or overdue EMI payments pending'
                      )}
                    </div>
                  </div>
                </div>
              </section>

              {/* ================================================================
                  Section 3: Two-Column Layout: Chart & Upcoming EMI Payments
                  ================================================================ */}
              <div className="dashboard-two-col-layout">
                {/* 1. Borrowing Distribution Donut Chart */}
                <BorrowingDistributionChart
                  distribution={summary?.borrowing_distribution || []}
                  totalBorrowed={summary?.total_borrowed_principal || '0.00'}
                />

                {/* 2. Upcoming EMI Payments Section */}
                <div className="upcoming-emi-card">
                  <div className="section-header-row" style={{ marginBottom: '0.75rem' }}>
                    <div>
                      <h3 className="chart-title">Upcoming EMI Payments</h3>
                      <span className="chart-subtitle">
                        Scheduled instalments across all EMI loans ordered chronologically
                      </span>
                    </div>
                    <Link
                      to="/calculators/emi"
                      className="btn-calc-nav"
                      style={{ fontSize: '0.8rem', padding: '0.4rem 0.85rem' }}
                      aria-label="Open EMI Manager to record payment"
                    >
                      <span>EMI Manager</span>
                      <ArrowRight size={13} aria-hidden="true" />
                    </Link>
                  </div>

                  {summary?.upcoming_emi_payments && summary.upcoming_emi_payments.length > 0 ? (
                    <div className="upcoming-emi-table-wrap">
                      <table className="upcoming-emi-table">
                        <thead>
                          <tr>
                            <th>Loan Purpose</th>
                            <th>Instalment</th>
                            <th>EMI Amount</th>
                            <th>Due Date</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {summary.upcoming_emi_payments.map((inst) => (
                            <tr key={`${inst.loan_id}-${inst.instalment_number}`}>
                              <td className="loan-purpose-cell">
                                <span>{inst.loan_purpose}</span>
                              </td>
                              <td>#{inst.instalment_number}</td>
                              <td className="emi-amount-cell">
                                {formatIndianCurrency(inst.emi_amount)}
                              </td>
                              <td>{formatDate(inst.due_date)}</td>
                              <td>
                                <span
                                  className={`metric-badge-wrap ${
                                    inst.status === 'overdue'
                                      ? 'badge-overdue'
                                      : inst.status === 'due_today'
                                      ? 'badge-today'
                                      : 'badge-upcoming'
                                  }`}
                                >
                                  {inst.status === 'overdue'
                                    ? 'Overdue'
                                    : inst.status === 'due_today'
                                    ? 'Due Today'
                                    : 'Upcoming'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="chart-empty-state" style={{ marginTop: 'auto', marginBottom: 'auto' }}>
                      <CheckCircle2 size={38} color="var(--color-mint)" aria-hidden="true" />
                      <p className="chart-empty-desc">
                        No pending EMI instalments due. All scheduled instalments have been paid or no active EMI loans exist.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* ================================================================
                  Section 4: EMI Repayment Progress
                  ================================================================ */}
              <section className="dashboard-section" aria-labelledby="emi-progress-heading">
                <div className="section-header-row">
                  <div>
                    <h2 id="emi-progress-heading" className="dashboard-section-title">
                      EMI Repayment Progress
                    </h2>
                    <p className="dashboard-section-desc">
                      Track instalment completion percentages and estimated remaining principal for active EMI loans.
                    </p>
                  </div>
                  <Link
                    to="/calculators/emi"
                    className="btn-calc-nav"
                    style={{ fontSize: '0.85rem', padding: '0.45rem 1rem' }}
                  >
                    <span>View All EMI Loans</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>

                {summary?.emi_repayment_progress && summary.emi_repayment_progress.length > 0 ? (
                  <div className="emi-progress-grid">
                    {summary.emi_repayment_progress.map((loan) => (
                      <div key={loan.loan_id} className="emi-progress-card">
                        <div className="progress-card-header">
                          <div>
                            <h3 className="progress-card-title">{loan.loan_purpose}</h3>
                            <span className="progress-card-subtitle">
                              Principal: {formatIndianCurrency(loan.principal)} • Monthly EMI:{' '}
                              {formatIndianCurrency(loan.monthly_emi)}
                            </span>
                          </div>
                          <span
                            className="metric-badge-wrap badge-upcoming"
                            style={{ fontSize: '0.8rem' }}
                          >
                            {loan.progress_percentage}%
                          </span>
                        </div>

                        <div className="progress-bar-container">
                          <div className="progress-bar-labels">
                            <span style={{ color: 'var(--color-text-secondary)' }}>
                              Instalment Completion Progress
                            </span>
                            <span style={{ color: 'var(--color-navy)' }}>
                              {loan.paid_instalments} of {loan.total_instalments} paid
                            </span>
                          </div>
                          <div className="progress-bar-track" role="progressbar" aria-valuenow={loan.progress_percentage} aria-valuemin="0" aria-valuemax="100">
                            <div
                              className="progress-bar-fill"
                              style={{ width: `${loan.progress_percentage}%` }}
                            />
                          </div>
                        </div>

                        <div className="progress-card-metrics">
                          <div className="progress-mini-metric">
                            <span className="mini-metric-label">Remaining Principal</span>
                            <span className="mini-metric-value" style={{ color: '#DC2626' }}>
                              {formatIndianCurrency(loan.estimated_outstanding_principal)}
                            </span>
                          </div>
                          <div className="progress-mini-metric" style={{ textAlign: 'right' }}>
                            <span className="mini-metric-label">Remaining EMIs</span>
                            <span className="mini-metric-value">
                              {loan.remaining_instalments} month
                              {loan.remaining_instalments === 1 ? '' : 's'}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="dashboard-empty-card" role="region" aria-label="EMI Progress Status">
                    <div className="empty-state-icon-wrap" aria-hidden="true">
                      <Layers size={32} />
                    </div>
                    <h3 className="empty-state-title">No Active EMI Loans</h3>
                    <p className="empty-state-desc">
                      Create an EMI loan using the reducing-balance calculator to track your month-by-month repayment schedule and progress here.
                    </p>
                    <Link
                      to="/calculators/emi"
                      className="btn-tracking-link"
                      style={{ marginTop: '1rem', alignSelf: 'center' }}
                    >
                      <Layers size={16} aria-hidden="true" />
                      <span>Create New EMI Loan</span>
                    </Link>
                  </div>
                )}
              </section>

              {/* ================================================================
                  Section 5: Recent Financial Activity
                  ================================================================ */}
              <section className="dashboard-section" aria-labelledby="activity-heading">
                <div className="section-header-row">
                  <div>
                    <h2 id="activity-heading" className="dashboard-section-title">
                      Recent Activity
                    </h2>
                    <p className="dashboard-section-desc">
                      Latest loan registrations, instalment payments, and debt settlements.
                    </p>
                  </div>
                </div>

                {summary?.recent_activities && summary.recent_activities.length > 0 ? (
                  <div className="recent-activity-card">
                    <div className="recent-activity-list">
                      {summary.recent_activities.map((act) => {
                        let iconClass = 'activity-icon-borrow';
                        let IconComp = ArrowDownLeft;

                        if (act.category.includes('Lend')) {
                          iconClass = 'activity-icon-lend';
                          IconComp = ArrowUpRight;
                        } else if (act.category.includes('Compound')) {
                          iconClass = 'activity-icon-compound';
                          IconComp = TrendingUp;
                        } else if (act.category.includes('EMI')) {
                          iconClass = 'activity-icon-emi';
                          IconComp = Layers;
                        }

                        return (
                          <div key={act.id} className="recent-activity-item">
                            <div className="activity-left">
                              <div className={`activity-icon-wrap ${iconClass}`} aria-hidden="true">
                                <IconComp size={18} />
                              </div>
                              <div className="activity-meta">
                                <span className="activity-title">{act.title}</span>
                                <div className="activity-subtitle">
                                  <span className="activity-cat-tag">{act.category}</span>
                                  <span>•</span>
                                  <span>{formatTimestamp(act.timestamp)}</span>
                                </div>
                              </div>
                            </div>
                            <div className="activity-right">
                              <span className="activity-amount">
                                {formatIndianCurrency(act.amount)}
                              </span>
                              {act.status && (
                                <span className={`activity-status-pill status-pill-${act.status}`}>
                                  {act.status}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="dashboard-empty-card" role="region" aria-label="Recent Activity Log">
                    <div className="empty-state-icon-wrap" aria-hidden="true">
                      <History size={32} />
                    </div>
                    <h3 className="empty-state-title">No transactions recorded yet</h3>
                    <p className="empty-state-desc">
                      When you create loan records, mark repayments, or pay EMI instalments, your activities will appear here in chronological order.
                    </p>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
