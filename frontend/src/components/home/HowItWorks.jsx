import { Calculator, ArrowLeftRight, CheckCircle2 } from 'lucide-react';

export default function HowItWorks() {
  const steps = [
    {
      number: '01',
      title: 'Calculate',
      description: 'Calculate simple interest, compound interest, or EMI using easy-to-understand tools.',
      icon: Calculator,
    },
    {
      number: '02',
      title: 'Track',
      description: 'Record money you have borrowed or lent and keep your loan details organized.',
      icon: ArrowLeftRight,
    },
    {
      number: '03',
      title: 'Stay Organized',
      description: 'Review repayment amounts, saved calculations, and loan history in one place.',
      icon: CheckCircle2,
    },
  ];

  return (
    <section id="how-it-works" className="section how-it-works-section" aria-labelledby="how-it-works-heading">
      <div className="container">
        <div className="section-header">
          <div className="section-tag section-tag-mint">Simple Process</div>
          <h2 id="how-it-works-heading" className="section-title">
            Simple tools for smarter decisions
          </h2>
          <p className="section-subtitle">
            Manage your loans, calculations, and repayments in three easy steps.
          </p>
        </div>

        <div className="steps-grid">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <div key={step.number} className="step-card">
                <div className="step-top">
                  <span className="step-number">{step.number}</span>
                  <div className="step-icon-wrap" aria-hidden="true">
                    <Icon size={24} strokeWidth={2.2} />
                  </div>
                </div>
                <h3 className="step-title">{step.title}</h3>
                <p className="step-desc">{step.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
