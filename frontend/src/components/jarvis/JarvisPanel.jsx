import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Maximize2, X } from 'lucide-react';
import JarvisOrb from './JarvisOrb.jsx';
import JarvisChat from './JarvisChat.jsx';
import { useJarvis } from '../../context/JarvisContext.jsx';

/** Slide-over JARVIS panel, available on every page (top-bar button or Ctrl+J). */
export default function JarvisPanel() {
  const { open, setOpen, status } = useJarvis();

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          className="jv-panel"
          aria-label="NEXUS JARVIS assistant"
          initial={{ x: 40, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 40, opacity: 0 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        >
          <header className="jv-panel-head">
            <JarvisOrb status={status} size={40} showLabel={false} />
            <div className="jv-panel-title">
              <strong>NEXUS JARVIS</strong>
              <span className="subtle small">Local command mode · {status}</span>
            </div>
            <Link to="/jarvis" className="icon-btn" aria-label="Open full JARVIS page" title="Full page" onClick={() => setOpen(false)}>
              <Maximize2 size={18} />
            </Link>
            <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close JARVIS">
              <X size={18} />
            </button>
          </header>
          <JarvisChat compact autoFocus />
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
