/** Consistent page title block. `actions` renders on the right. */
export default function PageHeader({ icon: Icon, eyebrow, title, description, actions }) {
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
          <h1 className="page-title">{title}</h1>
          {description && <p className="page-description">{description}</p>}
        </div>
      </div>
      {actions && <div className="page-header-actions">{actions}</div>}
    </header>
  );
}
