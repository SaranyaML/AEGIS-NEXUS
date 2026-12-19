import { useIntro } from '../../context/IntroContext.jsx';

/**
 * Two-line Alpha headline with word-by-word blur reveal (Alpha Project M3).
 * Every word is its own span numbered across both lines (--i); words rise 28u, un-blur from 7px
 * and fade in, 0.11 s apart, once the intro has started. Line 2 is the accent line.
 *
 * mode "intro": CSS keyframes when the intro starts (page headlines).
 * mode "scroll": words follow the --reveal value set by a scroll loop (Earth story).
 */
export default function WordReveal({ as: Tag = 'h1', line1, line2, className = '', delay = 0.8, mode = 'intro', id }) {
  const { started } = useIntro();
  let i = 0;
  const words = (text, cls) =>
    text.split(' ').map((w, idx, arr) => {
      const n = i++;
      return (
        <span key={`${cls}-${idx}`}>
          <span data-word className="word" style={{ '--i': n }}>
            {w}
          </span>
          {idx < arr.length - 1 ? ' ' : ''}
        </span>
      );
    });
  return (
    <Tag
      id={id}
      className={`alpha-headline ${mode === 'intro' && started ? 'is-revealed' : ''} mode-${mode} ${className}`}
      style={{ '--reveal-delay': `${delay}s` }}
    >
      <span className="alpha-line alpha-line-1">{words(line1, 'a')}</span>
      {line2 && <span className="alpha-line alpha-line-2">{words(line2, 'b')}</span>}
    </Tag>
  );
}
