import { Link } from 'react-router-dom';
import { Construction } from 'lucide-react';
import PageHeader from './PageHeader.jsx';
import EmptyState from './EmptyState.jsx';
import { getModule } from '../../config/modules.js';

/**
 * Page shown for a module that is not built yet.
 * Lists what the module will do, without fake numbers.
 */
export default function ModulePlaceholder({ moduleId, planned = [], children }) {
  const m = getModule(moduleId);
  return (
    <div className="page">
      <PageHeader icon={m.icon} eyebrow={`Module · Phase ${m.phase}`} title={m.label} description={m.summary} />
      {children}
      <section className="glass panel">
        <EmptyState
          icon={Construction}
          title="This module is not connected yet"
          action={
            <Link to="/" className="btn">
              Back to Command Centre
            </Link>
          }
        >
          <p>
            It is scheduled for Phase {m.phase}. No data is shown here, because AEGIS NEXUS only displays
            real, historical or clearly labelled demo data.
          </p>
          {planned.length > 0 && (
            <ul className="planned-list">
              {planned.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </EmptyState>
      </section>
    </div>
  );
}
