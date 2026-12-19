import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Bot, Menu, Moon, Search, Sun } from 'lucide-react';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import StatusPill from '../ui/StatusPill.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';
import { useIntelligence } from '../../context/IntelligenceContext.jsx';
import { useJarvis } from '../../context/JarvisContext.jsx';

/**
 * Top navigation: mobile menu button, global location search,
 * backend status, alerts, JARVIS shortcut and theme switch.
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
    // Location search is resolved on the 3D Earth page.
    const path = `/earth?q=${encodeURIComponent(q)}`;
    logActivity('search', `Searched “${q}”`, path);
    navigate(path);
  };

  return (
    <header className="topbar">
      <button className="icon-btn topbar-menu" onClick={onOpenMobileNav} aria-label="Open navigation" aria-controls="app-sidebar">
        <Menu size={22} />
      </button>

      <form className="topbar-search" role="search" onSubmit={onSearch}>
        <Search size={18} className="topbar-search-icon" aria-hidden="true" />
        <label htmlFor="global-search" className="sr-only">
          Search a location
        </label>
        <input
          id="global-search"
          className="field"
          type="search"
          placeholder="Search a location — e.g. Guntur, Hyderabad, India"
          value={query}
          maxLength={120}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
        />
      </form>

      <div className="topbar-actions">
        <Link to="/system" className="topbar-status" aria-label="Backend status — open System page">
          <StatusPill state={health.state} label="Backend" />
        </Link>
        <Link
          to="/alerts"
          className="icon-btn bell"
          aria-label={unreadCount ? `Open Alert Centre, ${unreadCount} unread alerts` : 'Open Alert Centre'}
          title="Alert Centre"
        >
          <Bell size={20} />
          {unreadCount > 0 && <span className="bell-count">{unreadCount > 9 ? '9+' : unreadCount}</span>}
        </Link>
        <button
          className="icon-btn"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
        >
          {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
        </button>
        <button
          className="btn btn-primary topbar-jarvis"
          onClick={() => setJarvisOpen(!jarvisOpen)}
          aria-expanded={jarvisOpen}
          aria-keyshortcuts="Control+J"
          title="NEXUS JARVIS (Ctrl+J)"
        >
          <Bot size={18} aria-hidden="true" />
          <span>JARVIS</span>
        </button>
      </div>
    </header>
  );
}
