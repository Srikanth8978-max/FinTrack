import { Link } from 'react-router-dom';
import { ArrowLeft, Clock, Sparkles } from 'lucide-react';
import Navbar from '../../components/layout/Navbar';
import Footer from '../../components/layout/Footer';
import '../../styles/dashboard.css';

export default function CalculatorPlaceholder({ title, description, icon: Icon, formulaSummary }) {
  return (
    <>
      <Navbar />
      <main className="dashboard-page">
        <div className="container">
          <div className="calculator-page-header">
            <Link to="/dashboard" className="calc-back-link">
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back to Dashboard</span>
            </Link>
          </div>

          <div className="calculator-placeholder-card">
            <div className="calc-placeholder-icon-wrap" aria-hidden="true">
              {Icon && <Icon size={32} />}
            </div>

            <div className="calc-status-badge">
              <Clock size={14} aria-hidden="true" />
              <span>Module In Development</span>
            </div>

            <h1 className="calc-placeholder-title">{title}</h1>
            <p className="calc-placeholder-desc">{description}</p>

            <div className="calc-preview-box">
              <div className="calc-preview-header">
                <Sparkles size={16} color="var(--color-primary)" aria-hidden="true" />
                <strong>Upcoming Calculation Features</strong>
              </div>
              <p className="calc-preview-text">{formulaSummary}</p>
              <ul className="calc-feature-list">
                <li>Instant real-time interest & total repayment estimates</li>
                <li>Customizable payment frequencies and tenure schedules</li>
                <li>Direct option to save results to your FinTrack records</li>
              </ul>
            </div>

            <div className="calc-actions">
              <Link to="/dashboard" className="btn-calc-return">
                Return to Dashboard
              </Link>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
