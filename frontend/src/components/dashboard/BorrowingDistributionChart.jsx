import { useMemo } from 'react';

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

const CATEGORY_COLORS = {
  'Simple Interest': '#155EEF', // Vibrant Brand Blue
  'Compound Interest': '#7C3AED', // Regal Violet
  'EMI Loans': '#10B981', // Emerald Mint
};

export default function BorrowingDistributionChart({ distribution = [], totalBorrowed = '0.00' }) {
  const totalNum = Number(totalBorrowed) || 0;

  // Compute SVG circle stroke dashes for donut segments
  const { segments, hasData } = useMemo(() => {
    if (!distribution || distribution.length === 0 || totalNum <= 0) {
      return { segments: [], hasData: false };
    }

    const radius = 38;
    const circumference = 2 * Math.PI * radius; // ~238.76
    let runningOffset = 0;
    const segs = [];

    for (const item of distribution) {
      if (Number(item.total_principal) > 0) {
        const pct = item.percentage || 0;
        const strokeLength = (pct / 100) * circumference;
        segs.push({
          ...item,
          color: CATEGORY_COLORS[item.category] || '#64748B',
          strokeDasharray: `${strokeLength.toFixed(2)} ${(circumference - strokeLength).toFixed(2)}`,
          strokeDashoffset: -runningOffset,
        });
        runningOffset += strokeLength;
      }
    }

    return { segments: segs, hasData: segs.length > 0 };
  }, [distribution, totalNum]);

  return (
    <div className="borrowing-distribution-card">
      <div className="chart-header">
        <h3 className="chart-title">Borrowing Distribution</h3>
        <span className="chart-subtitle">
          Principal allocation across loan types
        </span>
      </div>

      {hasData ? (
        <div className="chart-content-layout">
          {/* SVG Donut Visual */}
          <div className="donut-wrapper" aria-label="Borrowing distribution donut chart" role="img">
            <svg
              viewBox="0 0 100 100"
              className="donut-svg"
              width="180"
              height="180"
            >
              {/* Background Ring */}
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="transparent"
                stroke="#F1F5F9"
                strokeWidth="11"
              />
              {/* Segments */}
              {segments.map((seg) => (
                <circle
                  key={seg.category}
                  cx="50"
                  cy="50"
                  r="38"
                  fill="transparent"
                  stroke={seg.color}
                  strokeWidth="11"
                  strokeDasharray={seg.strokeDasharray}
                  strokeDashoffset={seg.strokeDashoffset}
                  transform="rotate(-90 50 50)"
                  style={{ transition: 'stroke-dasharray 0.5s ease' }}
                />
              ))}
            </svg>
            <div className="donut-center-label">
              <span className="donut-center-title">Total</span>
              <span className="donut-center-amount">
                {formatIndianCurrency(totalBorrowed)}
              </span>
            </div>
          </div>

          {/* Interactive Category Legend */}
          <div className="chart-legend-list">
            {distribution.map((item) => {
              const color = CATEGORY_COLORS[item.category] || '#64748B';
              const amt = Number(item.total_principal) || 0;
              const pct = item.percentage || 0;

              return (
                <div key={item.category} className="chart-legend-item">
                  <div className="legend-row-top">
                    <div className="legend-name-group">
                      <span
                        className="legend-color-dot"
                        style={{ backgroundColor: color }}
                        aria-hidden="true"
                      />
                      <span className="legend-cat-name">{item.category}</span>
                    </div>
                    <span className="legend-pct-pill" style={{ color: color, borderColor: `${color}40`, backgroundColor: `${color}10` }}>
                      {pct}%
                    </span>
                  </div>
                  <div className="legend-row-bottom">
                    <span className="legend-amount">{formatIndianCurrency(amt)}</span>
                    <div className="legend-bar-track">
                      <div
                        className="legend-bar-fill"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: color,
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="chart-empty-state">
          <div className="donut-wrapper empty-donut" aria-hidden="true">
            <svg viewBox="0 0 100 100" className="donut-svg" width="140" height="140">
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="transparent"
                stroke="#E2E8F0"
                strokeWidth="9"
                strokeDasharray="4 4"
              />
            </svg>
            <div className="donut-center-label">
              <span className="donut-center-title">No Records</span>
              <span className="donut-center-amount">₹0.00</span>
            </div>
          </div>
          <p className="chart-empty-desc">
            No active or historical borrowed loans found. Once you record borrowing transactions, your distribution breakdown will appear here.
          </p>
        </div>
      )}
    </div>
  );
}
