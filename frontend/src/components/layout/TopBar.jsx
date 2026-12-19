import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Bell, Bot, Menu, Moon, Search, Sun } from 'lucide-react';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import StatusPill from '../ui/StatusPill.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';
import { useIntelligence } from '../../context/IntelligenceContext.jsx';
import { useJarvis } from '../../context/JarvisContext.jsx';

const PILL_LINKS = [
  { to: '/', label: 'Command', end: true },
  { to: '/earth', label: 'Earth' },
  { to: '/risk', label: 'Risk' },
  { to: '/travel', label: 'Travel' },
];

/**
 * Header adapted from the Alpha Project: transparent bar, frosted link pill (active link filled
 * white), a compact status cluster, and Alpha's white "Menu" pill + round button pair — here the
 * JARVIS launcher. Rises in when the intro starts (CSS on .app.intro-started).
 */
export default function TopBar({ onOpenMobileNav, health }) {
  const { theme, toggleTheme } = usePreferences();
  const navigate = useNavigate();
  const { logActivity } = useWorkspace();
  const { unreadCount } = useIntelligence();
  const { open: jarvisOpen, setOpen: setJarvisOpen } = useJarvis();
  const [query, setQuery] = useState('');

  const onSearch = (e) => {
    e.preventDefault();
    const q = query.trim().slice(0, 120);
    if (!q) return;
    const path = `/earth?q=${encodeURIComponent(q)}`;
    logActivity('search', `Searched “${q}”`, path);
    navigate(path);
  };

  return (
    <header className="topbar alpha-header">
      <button className="icon-btn topbar-menu" onClick={onOpenMobileNav} aria-label="Open navigation" aria-controls="app-sidebar">
        <Menu size={22} />
      </button>

      <form className="topbar-search" role="search" onSubmit={onSearch}>
        <Search size={17} className="topbar-search-icon" aria-hidden="true" />
        <label htmlFor="global-search" className="sr-only">
          Search a location
        </label>
        <input
          id="global-search"
          className="field"
          type="search"
          placeholder="Search a place — Guntur, Andhra Pradesh, India"
          value={query}
          maxLength={120}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
        />
      </form>

      <div className="topbar-actions">
        <nav className="alpha-pill" aria-label="Quick">
          {PILL_LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => `alpha-pill-link ${isActive ? 'is-active' : ''}`}>
              {l.label}
            </NavLink>
          ))}
        </nav>

        <div className="alpha-icons">
          <Link to="/system" className="topbar-status" aria-label="Backend status — open System Monitor">
            <StatusPill state={health.state} label="API" />
          </Link>
          <Link
            to="/alerts"
            className="alpha-icon bell"
            aria-label={unreadCount ? `Open Alert Centre, ${unreadCount} unread alerts` : 'Open Alert Centre'}
          >
            <Bell size={18} />
            {unreadCount > 0 && <span className="bell-count">{unreadCount > 9 ? '9+' : unreadCount}</span>}
          </Link>
          <button className="alpha-icon" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>

        <div className="alpha-menu-pair">
          <button
            className="alpha-menu-label"
            onClick={() => setJarvisOpen(!jarvisOpen)}
            aria-expanded={jarvisOpen}
            aria-keyshortcuts="Control+J"
            data-cursor-label="Ask"
          >
            JARVIS
          </button>
          <button
            className="alpha-menu-round"
            onClick={() => setJarvisOpen(!jarvisOpen)}
            aria-label="Open NEXUS JARVIS (Ctrl+J)"
            aria-expanded={jarvisOpen}
          >
            <Bot size={16} />
          </button>
        </div>
      </div>
    </header>
  );
}
