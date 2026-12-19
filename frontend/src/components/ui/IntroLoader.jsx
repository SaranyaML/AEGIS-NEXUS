import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Logo from './Logo.jsx';
import { usePreferences } from '../../context/PreferencesContext.jsx';

const SEEN_KEY = 'aegis.introSeen';
const DURATION_MS = 1900;

/**
 * Short frost-style introduction, shown once per browser session.
 * Skipped entirely when reduced motion is on; can be dismissed with the button or Escape.
 */
export default function IntroLoader() {
  const { reduceMotion } = usePreferences();
  const [visible, setVisible] = useState(() => {
    try {
      return !sessionStorage.getItem(SEEN_KEY);
    } catch {
      return false;
    }
  });

  const dismiss = () => {
    setVisible(false);
    try {
      sessionStorage.setItem(SEEN_KEY, '1');
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    if (!visible) return;
    if (reduceMotion) {
      dismiss();
      return;
    }
    const t = setTimeout(dismiss, DURATION_MS);
    const onKey = (e) => e.key === 'Escape' && dismiss();
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [visible, reduceMotion]);

  return (
    <AnimatePresence>
      {visible && !reduceMotion && (
        <motion.div
          className="intro"
          role="dialog"
          aria-label="AEGIS NEXUS is loading"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, filter: 'blur(8px)' }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="intro-frost" aria-hidden="true" />
          <motion.div
            className="intro-core"
            initial={{ opacity: 0, scale: 0.92, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="intro-ring" aria-hidden="true" />
            <Logo size={64} showText={false} />
            <h1 className="intro-title">
              AEGIS <span className="logo-accent">NEXUS</span>
            </h1>
            <motion.p
              className="intro-tagline"
              initial={{ opacity: 0, letterSpacing: '0.5em' }}
              animate={{ opacity: 1, letterSpacing: '0.28em' }}
              transition={{ delay: 0.35, duration: 0.9 }}
            >
              PREDICT · EXPLORE · TRAVEL · PROTECT
            </motion.p>
            <div className="intro-bar" aria-hidden="true">
              <motion.span
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: DURATION_MS / 1000 - 0.2, ease: 'easeInOut' }}
              />
            </div>
          </motion.div>
          <button className="btn intro-skip" onClick={dismiss}>
            Skip intro
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
