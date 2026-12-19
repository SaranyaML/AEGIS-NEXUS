import WordReveal from '../alpha/WordReveal.jsx';
import { useIntro } from '../../context/IntroContext.jsx';

/**
 * Page title block. The title reveals word by word and the description follows
 * (Alpha Project M3), replaying on every page visit as part of the page transition.
 */
export default function PageHeader({ icon: Icon, eyebrow, title, description, actions }) {
  const { phase } = useIntro();
  // Right after the preloader, wait for the header to rise; on later navigations start almost at once.
  const delay = phase === 'ready' ? 0.8 : 0.12;
  return (
    <header className="page-header">
      <div className="page-header-main">
        {Icon && (
          <span className="page-header-icon" aria-hidden="true">
            <Icon size={22} />
          </span>
        )}
        <div>
          {eyebrow && <p className="page-eyebrow">{eyebrow}</p>}
          <WordReveal as="h1" className="page-title" line1={String(title)} delay={delay} />
          {description && (
            <p className="page-description alpha-detail" style={{ '--detail-delay': `${delay + 0.55}s` }}>
              {description}
            </p>
          )}
        </div>
      </div>
      {actions && <div className="page-header-actions">{actions}</div>}
    </header>
  );
}
