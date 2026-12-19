import { NavLink } from 'react-router-dom';
import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import Logo from '../ui/Logo.jsx';
import { MODULES } from '../../config/modules.js';

/**
 * Primary navigation.
 * Desktop: fixed rail that can collapse to icons.
 * Mobile (< 900px): off-canvas drawer controlled by `mobileOpen`.
 */
export default function Sidebar({ collapsed, onToggleCollapsed, mobileOpen, onCloseMobile }) {
  return (
    <>
      <div
        className={`sidebar-scrim ${mobileOpen ? 'is-open' : ''}`}
        onClick={onCloseMobile}
        aria-hidden="true"
      />
      <aside
        id="app-sidebar"
        className={`sidebar ${collapsed ? 'is-collapsed' : ''} ${mobileOpen ? 'is-mobile-open' : ''}`}
        aria-label="Main navigation"
      >
        <div className="sidebar-head">
          <NavLink to="/" className="sidebar-brand" aria-label="AEGIS NEXUS home">
            <Logo size={30} />
          </NavLink>
          <button className="icon-btn sidebar-close" onClick={onCloseMobile} aria-label="Close navigation">
            <X size={20} />
          </button>
        </div>

        <nav className="sidebar-nav">
          <ul>
            {MODULES.map(({ id, path, label, icon: Icon }) => (
              <li key={id}>
                <NavLink
                  to={path}
                  end={path === '/'}
                  className={({ isActive }) => `nav-item ${isActive ? 'is-active' : ''}`}
                  title={collapsed ? label : undefined}
                >
                  <Icon size={20} aria-hidden="true" />
                  <span className="nav-label">{label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="sidebar-foot">
          <button
            className="nav-item collapse-toggle"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            aria-controls="app-sidebar"
          >
            {collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
            <span className="nav-label">Collapse</span>
          </button>
        </div>
      </aside>
    </>
  );
}
