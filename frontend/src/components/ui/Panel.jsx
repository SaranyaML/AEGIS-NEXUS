import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

/**
 * Dashboard panel: glass card with a header (icon, title, optional badge)
 * and an optional "open" link to the module that owns the data.
 */
export default function Panel({ icon: Icon, title, badge, to, linkLabel = 'Open', actions, className = '', children }) {
  const headingId = `panel-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return (
    <section className={`panel-card glass ${className}`} aria-labelledby={headingId}>
      <header className="panel-card-head">
        <div className="panel-card-title">
          {Icon && (
            <span className="panel-card-icon" aria-hidden="true">
              <Icon size={18} />
            </span>
          )}
          <h2 id={headingId}>{title}</h2>
          {badge}
        </div>
        <div className="panel-card-actions">
          {actions}
          {to && (
            <Link to={to} className="panel-card-link" aria-label={`${linkLabel}: ${title}`}>
              {linkLabel} <ArrowRight size={14} aria-hidden="true" />
            </Link>
          )}
        </div>
      </header>
      <div className="panel-card-body">{children}</div>
    </section>
  );
}
