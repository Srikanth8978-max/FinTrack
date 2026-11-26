import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Wallet } from 'lucide-react';

const CURRENT_YEAR = new Date().getFullYear();

export default function Footer() {
  const location = useLocation();
  const navigate = useNavigate();

  const scrollToSection = (sectionId) => {
    if (location.pathname !== '/') {
      navigate(`/#${sectionId}`);
    } else {
      const element = document.getElementById(sectionId);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth' });
      }
    }
  };

  const scrollToTop = () => {
    if (location.pathname !== '/') {
      navigate('/');
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-top">
          {/* Brand & Tagline */}
          <div className="footer-brand">
            <Link to="/" className="nav-brand" onClick={scrollToTop} aria-label="FinTrack Home">
              <div className="nav-brand-icon">
                <Wallet size={18} strokeWidth={2.4} aria-hidden="true" />
              </div>
              <div className="nav-brand-text">
                Fin<span>Track</span>
              </div>
            </Link>
            <p className="footer-tagline">Track Smarter. Manage Better.</p>
          </div>

          {/* Footer Navigation */}
          <nav aria-label="Footer Navigation">
            <ul className="footer-nav">
              <li>
                <button type="button" onClick={scrollToTop}>
                  Home
                </button>
              </li>
              <li>
                <button type="button" onClick={() => scrollToSection('how-it-works')}>
                  How It Works
                </button>
              </li>
              <li>
                <button type="button" onClick={() => scrollToSection('features')}>
                  Features
                </button>
              </li>
              <li>
                <button type="button" onClick={() => scrollToSection('about')}>
                  About
                </button>
              </li>
            </ul>
          </nav>
        </div>

        <div className="footer-bottom">
          <p>© {CURRENT_YEAR} FinTrack. All rights reserved.</p>
          <p>Personal Finance & Loan Tracking System</p>
        </div>
      </div>
    </footer>
  );
}
