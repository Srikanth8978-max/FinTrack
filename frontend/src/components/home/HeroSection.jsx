import { Link } from 'react-router-dom';
import { Calculator, Calendar, Users, ArrowRight } from 'lucide-react';
import DashboardPreview from '../common/DashboardPreview';

export default function HeroSection() {
  const scrollToHowItWorks = () => {
    const el = document.getElementById('how-it-works');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <section id="home" className="hero-section" aria-labelledby="hero-heading">
      <div className="container">
        <div className="hero-grid">
          {/* Left Column: Heading, Description, CTAs, Highlights */}
          <div className="hero-left">
            <div className="hero-badge">
              <span className="hero-badge-dot" aria-hidden="true"></span>
              Smart Personal Finance & Loan Tracking
            </div>

            <h1 id="hero-heading" className="hero-heading">
              Your money, clearly tracked.
            </h1>

            <p className="hero-desc">
              FinTrack helps you calculate interest, manage EMIs, and track money borrowed or lent — all in one simple and secure place.
            </p>

            <div className="hero-buttons">
              <Link to="/register" className="btn-hero-primary">
                <span>Start Tracking Free</span>
                <ArrowRight size={18} aria-hidden="true" />
              </Link>

              <button
                type="button"
                className="btn-hero-secondary"
                onClick={scrollToHowItWorks}
              >
                See How It Works
              </button>
            </div>

            {/* Three Feature Highlights */}
            <div className="hero-highlights">
              <div className="highlight-item">
                <div className="highlight-icon-wrap" aria-hidden="true">
                  <Calculator size={16} />
                </div>
                <span>Interest Calculators</span>
              </div>

              <div className="highlight-item">
                <div className="highlight-icon-wrap" aria-hidden="true">
                  <Calendar size={16} />
                </div>
                <span>Loan & EMI Management</span>
              </div>

              <div className="highlight-item">
                <div className="highlight-icon-wrap" aria-hidden="true">
                  <Users size={16} />
                </div>
                <span>Borrow & Lend Tracking</span>
              </div>
            </div>
          </div>

          {/* Right Column: Financial Dashboard Preview Card */}
          <div className="hero-right">
            <DashboardPreview />
          </div>
        </div>
      </div>
    </section>
  );
}
