import '../../styles/loading.css';

export default function DashboardSkeleton() {
  return (
    <div className="dashboard-skeleton" aria-label="Loading dashboard content">
      {/* Loading Status Indicator with User Message */}
      <div className="dashboard-loading-status" role="status" aria-live="polite">
        <div className="loading-status-icon-wrap" aria-hidden="true">
          <div className="status-pulsing-dot" />
        </div>
        <div className="loading-status-text-wrap">
          <span className="loading-status-title">Loading your financial dashboard...</span>
          <span className="loading-status-subtitle">
            Fetching your loans, interest summaries, and repayment schedules
          </span>
        </div>
      </div>

      {/* Section 1: Financial Calculators Quick Access Skeleton */}
      <section className="skeleton-section" aria-hidden="true">
        <div className="skeleton-section-header">
          <div className="skeleton-section-title skeleton-shimmer" />
          <div className="skeleton-section-desc skeleton-shimmer" />
        </div>
        <div className="skeleton-calculators-grid">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton-calc-card">
              <div className="skeleton-calc-icon skeleton-shimmer" />
              <div className="skeleton-calc-title skeleton-shimmer" />
              <div className="skeleton-calc-desc skeleton-shimmer" />
            </div>
          ))}
        </div>
      </section>

      {/* Section 2: Financial Overview Metrics Skeleton */}
      <section className="skeleton-section" aria-hidden="true">
        <div className="skeleton-section-header">
          <div className="skeleton-section-title skeleton-shimmer" />
          <div className="skeleton-section-desc skeleton-shimmer" />
        </div>
        <div className="skeleton-overview-grid">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton-metric-card">
              <div className="skeleton-metric-header">
                <div className="skeleton-icon-box skeleton-shimmer" />
                <div className="skeleton-pill-small skeleton-shimmer" />
              </div>
              <div className="skeleton-label-line skeleton-shimmer" />
              <div className="skeleton-value-line skeleton-shimmer" />
              <div className="skeleton-footer-line skeleton-shimmer" />
            </div>
          ))}
        </div>
      </section>

      {/* Section 3: Borrowing Distribution & Upcoming Payments Skeleton */}
      <section className="skeleton-section" aria-hidden="true">
        <div className="skeleton-mid-grid">
          {/* Distribution Chart Card */}
          <div className="skeleton-panel-card">
            <div className="skeleton-label-line skeleton-shimmer" style={{ width: '40%' }} />
            <div className="skeleton-chart-box">
              <div className="skeleton-circle skeleton-shimmer" />
            </div>
          </div>

          {/* Upcoming EMI Payments Card */}
          <div className="skeleton-panel-card">
            <div className="skeleton-label-line skeleton-shimmer" style={{ width: '50%' }} />
            <div className="skeleton-list-rows">
              {[1, 2, 3].map((i) => (
                <div key={i} className="skeleton-list-item skeleton-shimmer" />
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
