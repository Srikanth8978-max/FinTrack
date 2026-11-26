import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export default function CTASection() {
  return (
    <section className="cta-section" aria-labelledby="cta-heading">
      <div className="container">
        <div className="cta-banner">
          <div className="cta-banner-content">
            <h2 id="cta-heading" className="cta-heading">
              Build better financial habits with FinTrack.
            </h2>
            <p className="cta-desc">
              Calculate, track, and stay in control of your loans and repayments.
            </p>
            <Link to="/register" className="btn-cta-action">
              <span>Get Started Free</span>
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
