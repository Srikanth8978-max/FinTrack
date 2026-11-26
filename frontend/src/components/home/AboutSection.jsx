import { Shield, Sparkles, Smartphone } from 'lucide-react';

export default function AboutSection() {
  const pillars = [
    {
      title: 'Clear & Reliable Math',
      desc: 'Transparent interest and EMI estimations without hidden fees or complex formulas.',
      icon: Sparkles,
    },
    {
      title: 'Transparent Records',
      desc: 'Accurately keep track of peer balances, dates, and repayments without awkwardness.',
      icon: Shield,
    },
    {
      title: 'Cross-Device Convenience',
      desc: 'Access your records cleanly whether on desktop, tablet, or your mobile phone.',
      icon: Smartphone,
    },
  ];

  return (
    <section id="about" className="section about-section" aria-labelledby="about-heading">
      <div className="container">
        <div className="about-card">
          <div className="about-grid">
            <div className="about-content">
              <div className="section-tag section-tag-mint">About FinTrack</div>
              <h2 id="about-heading" className="about-heading">
                Take control of your personal loan records.
              </h2>
              <p className="about-desc">
                FinTrack is designed to make interest calculations and personal loan tracking easier to understand. Whether you borrow money, lend money, or plan loan repayments, FinTrack helps you keep the important details organized.
              </p>
            </div>

            <div className="about-pillars">
              {pillars.map((pillar, idx) => {
                const Icon = pillar.icon;
                return (
                  <div key={idx} className="pillar-item">
                    <div className="pillar-icon-wrap" aria-hidden="true">
                      <Icon size={18} strokeWidth={2.2} />
                    </div>
                    <div>
                      <h3 className="pillar-title">{pillar.title}</h3>
                      <p className="pillar-desc">{pillar.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
