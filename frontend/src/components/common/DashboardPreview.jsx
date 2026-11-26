import { TrendingUp, ArrowDownLeft, ArrowUpRight, Clock, AlertCircle } from 'lucide-react';

export default function DashboardPreview() {
  return (
    <div className="dashboard-preview-card" aria-label="Demo Financial Dashboard Preview">
      {/* Top Header with Demo Tag */}
      <div className="preview-top-bar">
        <div className="preview-user-info">
          <div className="preview-avatar" aria-hidden="true">
            RS
          </div>
          <div className="preview-greeting">
            <h4>Ramesh's Dashboard</h4>
            <p>Financial Overview & Active Loans</p>
          </div>
        </div>
        <div className="preview-demo-badge">
          <span className="preview-demo-dot" aria-hidden="true"></span>
          Demo Preview
        </div>
      </div>

      {/* Metrics Row: Total Lent & Total Borrowed */}
      <div className="preview-stats-grid">
        <div className="preview-stat-box lent">
          <div className="preview-stat-label">
            <span>Total Lent</span>
            <ArrowUpRight size={15} color="var(--color-mint)" aria-hidden="true" />
          </div>
          <div className="preview-stat-value">₹1,25,000</div>
          <div className="preview-stat-sub">3 Active Borrowers</div>
        </div>

        <div className="preview-stat-box borrowed">
          <div className="preview-stat-label">
            <span>Total Borrowed</span>
            <ArrowDownLeft size={15} color="var(--color-primary)" aria-hidden="true" />
          </div>
          <div className="preview-stat-value">₹56,000</div>
          <div className="preview-stat-sub">Due in 12 days</div>
        </div>
      </div>

      {/* Active EMI Repayment Progress */}
      <div className="preview-progress-section">
        <div className="progress-header">
          <span>Car Loan Repayment (EMI)</span>
          <span>8 of 24 Paid (33%)</span>
        </div>
        <div className="progress-track" role="progressbar" aria-valuenow={33} aria-valuemin={0} aria-valuemax={100}>
          <div className="progress-fill" style={{ width: '33%' }}></div>
        </div>
      </div>

      {/* Recent Peer Tracking Activity */}
      <div className="preview-transactions-section">
        <div className="preview-tx-header">Recent Records</div>

        <div className="preview-tx-item">
          <div className="preview-tx-info">
            <div className="preview-tx-icon repay" aria-hidden="true">
              <TrendingUp size={14} />
            </div>
            <div>
              <div className="preview-tx-name">Rahul Sharma</div>
              <div className="preview-tx-type">Repayment received</div>
            </div>
          </div>
          <div className="preview-tx-amount positive">+₹12,000</div>
        </div>

        <div className="preview-tx-item">
          <div className="preview-tx-info">
            <div className="preview-tx-icon lend" aria-hidden="true">
              <Clock size={14} />
            </div>
            <div>
              <div className="preview-tx-name">Priya Patel</div>
              <div className="preview-tx-type">Lent (Interest 9%)</div>
            </div>
          </div>
          <div className="preview-tx-amount outgoing">₹25,000</div>
        </div>
      </div>

      {/* Real-world Peer Reminder Alert Example */}
      <div className="preview-alert-pill">
        <AlertCircle size={15} style={{ flexShrink: 0 }} aria-hidden="true" />
        <span>Ramesh, you need to repay ₹56,000 to Suresh.</span>
      </div>
    </div>
  );
}
