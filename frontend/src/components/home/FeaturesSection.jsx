import { Calculator, TrendingUp, Calendar, Users } from 'lucide-react';
import FeatureCard from '../common/FeatureCard';

export default function FeaturesSection() {
  const features = [
    {
      id: 'simple-interest',
      title: 'Simple Interest Calculator',
      description: 'Calculate interest on your principal amount using monthly or yearly interest rates.',
      icon: Calculator,
    },
    {
      id: 'compound-interest',
      title: 'Compound Interest Calculator',
      description: 'Understand how interest accumulates over time with different compounding periods.',
      icon: TrendingUp,
    },
    {
      id: 'emi-calculator',
      title: 'EMI Calculator',
      description: 'Estimate monthly loan installments, total interest, and overall repayment.',
      icon: Calendar,
    },
    {
      id: 'borrow-lend-tracking',
      title: 'Borrow & Lend Tracking',
      description: 'Keep organized records of money borrowed from or lent to other people.',
      icon: Users,
    },
  ];

  return (
    <section id="features" className="section features-section" aria-labelledby="features-heading">
      <div className="container">
        <div className="section-header">
          <div className="section-tag">Powerful Features</div>
          <h2 id="features-heading" className="section-title">
            Everything you need to manage personal loans
          </h2>
          <p className="section-subtitle">
            Purpose-built financial tools designed for clarity, accuracy, and peace of mind.
          </p>
        </div>

        <div className="features-grid">
          {features.map((feature) => (
            <FeatureCard
              key={feature.id}
              icon={feature.icon}
              title={feature.title}
              description={feature.description}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
