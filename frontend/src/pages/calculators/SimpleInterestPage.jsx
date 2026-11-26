import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowDownLeft, ArrowUpRight, ArrowRight, Calculator } from 'lucide-react';
import Navbar from '../../components/layout/Navbar';
import Footer from '../../components/layout/Footer';
import '../../styles/calculator.css';

export default function SimpleInterestPage() {
  return (
    <>
      <Navbar />
      <main className="calculator-page">
        <div className="container">
          {/* Breadcrumb Navigation */}
          <div className="calculator-page-header">
            <Link to="/dashboard" className="calc-back-link">
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back to Dashboard</span>
            </Link>
          </div>

          {/* Page Title & Context */}
          <div className="calculator-hero-banner">
            <div className="calc-hero-icon-wrap" aria-hidden="true">
              <Calculator size={28} />
            </div>
            <h1 className="calc-hero-title">What would you like to calculate?</h1>
            <p className="calc-hero-desc">
              Select whether you are borrowing money from a peer or lending money to someone to calculate simple interest and repayment totals.
            </p>
          </div>

          {/* Two Selection Cards */}
          <div className="calc-selection-grid">
            {/* Option 1: Borrow Money (Active) */}
            <div className="calc-selection-card active-card">
              <div className="selection-card-header">
                <div className="selection-icon-wrap icon-borrowed" aria-hidden="true">
                  <ArrowDownLeft size={24} />
                </div>
                <span className="selection-active-badge">Active Flow</span>
              </div>
              <h2 className="selection-card-title">Borrow Money</h2>
              <p className="selection-card-desc">
                Calculate how much you need to repay to someone you borrowed money from.
              </p>
              <div className="selection-card-footer">
                <Link
                  to="/calculators/simple-interest/borrow"
                  className="btn-selection-primary"
                  aria-label="Start Borrow Money Simple Interest Calculation"
                >
                  <span>I Borrowed Money</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>

            {/* Option 2: Lend Money (Active) */}
            <div className="calc-selection-card active-card">
              <div className="selection-card-header">
                <div className="selection-icon-wrap icon-lent" aria-hidden="true">
                  <ArrowUpRight size={24} />
                </div>
                <span className="selection-active-badge">Active Flow</span>
              </div>
              <h2 className="selection-card-title">Lend Money</h2>
              <p className="selection-card-desc">
                Calculate how much someone needs to repay you and track lent money.
              </p>
              <div className="selection-card-footer">
                <Link
                  to="/calculators/simple-interest/lend"
                  className="btn-selection-primary"
                  aria-label="Start Lend Money Simple Interest Calculation"
                >
                  <span>I Lent Money</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
