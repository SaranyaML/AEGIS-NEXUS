import { Link } from 'react-router-dom';
import { Bot, CornerDownRight } from 'lucide-react';
import Panel from '../ui/Panel.jsx';

/** Suggested JARVIS commands. Each one opens the module that will handle it. */
const SHORTCUTS = [
  { text: 'Show India', to: '/earth?q=India' },
  { text: 'Show the geographical risk map', to: '/risk' },
  { text: 'Plan a Christmas trip from Guntur to Hyderabad', to: '/travel?from=Guntur&to=Hyderabad' },
  { text: 'Find suitable Christmas destinations', to: '/christmas' },
];

export default function JarvisShortcutsPanel() {
  return (
    <Panel icon={Bot} title="NEXUS JARVIS" to="/jarvis" linkLabel="Open" className="span-4">
      <p className="muted panel-intro">Try a command:</p>
      <ul className="command-list">
        {SHORTCUTS.map((s) => (
          <li key={s.text}>
            <Link to={s.to} className="command-chip">
              <CornerDownRight size={14} aria-hidden="true" />
              {s.text}
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
