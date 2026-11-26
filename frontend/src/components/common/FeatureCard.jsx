import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export default function FeatureCard({ icon: Icon, title, description }) {
  return (
    <article className="feature-card">
      <div className="feature-icon-wrap" aria-hidden="true">
        <Icon size={24} strokeWidth={2.2} />
      </div>
      <h3 className="feature-title">{title}</h3>
      <p className="feature-desc">{description}</p>
      <Link to="/register" className="feature-link" aria-label={`Get started with ${title}`}>
        <span>Get started</span>
        <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </article>
  );
}
