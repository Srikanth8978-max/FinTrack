import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Wallet, Menu, X } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import '../../styles/navbar.css';

const NAV_ITEMS = [
  { id: 'home', label: 'Home' },
  { id: 'how-it-works', label: 'How It Works' },
  { id: 'features', label: 'Features' },
  { id: 'about', label: 'About' },
];

export default function Navbar() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { user, openLogoutModal } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const isHome = location.pathname === '/';

  const getInitialSection = () => {
    if (typeof window === 'undefined') return 'home';
    const hash = window.location.hash.replace('#', '');
    if (['how-it-works', 'features', 'about'].includes(hash)) {
      return hash;
    }
    return 'home';
  };

  const [activeSection, setActiveSection] = useState(getInitialSection);
  const isClickScrollingRef = useRef(false);
  const clickTimeoutRef = useRef(null);

  const handleLogoutClick = () => {
    setIsMobileMenuOpen(false);
    openLogoutModal();
  };

  // Synchronize active section on browser Back/Forward (popstate)
  useEffect(() => {
    const handlePopState = () => {
      const hash = window.location.hash.replace('#', '');
      if (['how-it-works', 'features', 'about'].includes(hash)) {
        setActiveSection(hash);
      } else {
        setActiveSection('home');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Handle scroll detection for subtle shadow elevation and manual scrollspy
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 15);

      if (isClickScrollingRef.current || !isHome) {
        return;
      }

      const scrollY = window.scrollY;
      if (scrollY < 80) {
        setActiveSection('home');
        return;
      }

      if (
        window.innerHeight + Math.ceil(scrollY) >=
        document.documentElement.scrollHeight - 60
      ) {
        setActiveSection('about');
        return;
      }

      const headerOffset = 120;
      for (const id of ['about', 'features', 'how-it-works', 'home']) {
        const el = document.getElementById(id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= headerOffset) {
            setActiveSection(id);
            break;
          }
        }
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isHome]);

  // IntersectionObserver for tracking section visibility with sticky header offset
  useEffect(() => {
    if (!isHome) return;

    const sectionIds = ['home', 'how-it-works', 'features', 'about'];
    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter(Boolean);

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (isClickScrollingRef.current) return;

        const visibleEntries = entries.filter((e) => e.isIntersecting);
        if (visibleEntries.length > 0) {
          visibleEntries.sort(
            (a, b) =>
              Math.abs(a.boundingClientRect.top - 80) -
              Math.abs(b.boundingClientRect.top - 80)
          );
          const nearest = visibleEntries[0];
          if (nearest?.target?.id) {
            setActiveSection(nearest.target.id);
          }
        }
      },
      {
        rootMargin: '-80px 0px -50% 0px',
        threshold: [0, 0.2, 0.5],
      }
    );

    elements.forEach((el) => observer.observe(el));

    return () => {
      observer.disconnect();
      if (clickTimeoutRef.current) clearTimeout(clickTimeoutRef.current);
    };
  }, [isHome]);

  // Close mobile menu on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isMobileMenuOpen) {
        setIsMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileMenuOpen]);

  // Handle navigation click immediately and smoothly scroll to target
  const handleNavClick = (sectionId) => {
    setIsMobileMenuOpen(false);
    setActiveSection(sectionId);

    // Suppress scroll-triggered section switching during programmatic smooth scrolling
    isClickScrollingRef.current = true;
    if (clickTimeoutRef.current) clearTimeout(clickTimeoutRef.current);
    clickTimeoutRef.current = setTimeout(() => {
      isClickScrollingRef.current = false;
    }, 1000);

    if (sectionId === 'home') {
      if (!isHome || location.hash) {
        navigate('/');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      if (!isHome || location.hash !== `#${sectionId}`) {
        navigate(`/#${sectionId}`);
      }
      const element = document.getElementById(sectionId);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth' });
      }
    }
  };

  return (
    <header className={`site-header ${isScrolled ? 'scrolled' : ''}`}>
      <div className="container">
        <div className="navbar-inner">
          {/* Brand Logo */}
          <Link
            to="/"
            className="nav-brand"
            onClick={() => handleNavClick('home')}
            aria-label="FinTrack Home"
          >
            <div className="nav-brand-icon">
              <Wallet size={20} strokeWidth={2.4} aria-hidden="true" />
            </div>
            <div className="nav-brand-text">
              Fin<span>Track</span>
            </div>
          </Link>

          {/* Desktop Center Navigation */}
          <nav className="site-nav" aria-label="Primary Navigation">
            <ul className="nav-center">
              {NAV_ITEMS.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="nav-link"
                    onClick={() => handleNavClick(item.id)}
                    aria-current={isHome && activeSection === item.id ? 'page' : undefined}
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          {/* Desktop Auth Navigation Actions */}
          <div className="nav-actions">
            {user ? (
              <>
                <Link to="/dashboard" className="btn-nav-signup">
                  Dashboard
                </Link>
                <button
                  type="button"
                  onClick={handleLogoutClick}
                  className="btn-nav-login"
                  style={{ cursor: 'pointer' }}
                >
                  Log Out
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn-nav-login">
                  Log In
                </Link>
                <Link to="/register" className="btn-nav-signup">
                  Sign Up
                </Link>
              </>
            )}
          </div>

          {/* Mobile Hamburger Toggle */}
          <button
            type="button"
            className="mobile-menu-toggle"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-expanded={isMobileMenuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Backdrop */}
      <div
        className={`mobile-nav-backdrop ${isMobileMenuOpen ? 'open' : ''}`}
        onClick={() => setIsMobileMenuOpen(false)}
        aria-hidden="true"
      />

      {/* Mobile Drawer Menu */}
      <div
        id="mobile-nav-drawer"
        className={`mobile-nav-drawer ${isMobileMenuOpen ? 'open' : ''}`}
        aria-label="Mobile Navigation"
        aria-hidden={!isMobileMenuOpen}
      >
        <ul className="mobile-nav-list">
          {NAV_ITEMS.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className="mobile-nav-link"
                onClick={() => handleNavClick(item.id)}
                aria-current={isHome && activeSection === item.id ? 'page' : undefined}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>

        <div className="mobile-nav-actions">
          {user ? (
            <>
              <Link
                to="/dashboard"
                className="btn-nav-signup"
                onClick={() => setIsMobileMenuOpen(false)}
              >
                Dashboard
              </Link>
              <button
                type="button"
                className="btn-nav-login"
                onClick={handleLogoutClick}
                style={{ cursor: 'pointer' }}
              >
                Log Out
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="btn-nav-login"
                onClick={() => setIsMobileMenuOpen(false)}
              >
                Log In
              </Link>
              <Link
                to="/register"
                className="btn-nav-signup"
                onClick={() => setIsMobileMenuOpen(false)}
              >
                Sign Up
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
