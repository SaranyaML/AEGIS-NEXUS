import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { CURRENT_PHASE } from '../../config/modules.js';

/** Clickable card linking to a module. Shows whether the module is live or still planned. */
export default function ModuleCard({ module }) {
  const { path, label, icon: Icon, summary, phase } = module;
  const ready = phase <= CURRENT_PHASE;
  return (
    <Link to={path} className="module-card glass">
      <div className="module-card-top">
        <span className="module-card-icon" aria-hidden="true">
          <Icon size={22} />
        </span>
        <span className={`badge ${ready ? 'badge-success' : 'badge-muted'}`}>
          {ready ? 'Available' : `Phase ${phase}`}
        </span>
      </div>
      <h3 className="module-card-title">{label}</h3>
      <p className="module-card-summary">{summary}</p>
      <span className="module-card-cta">
        Open <ArrowRight size={16} aria-hidden="true" />
      </span>
    </Link>
  );
}
