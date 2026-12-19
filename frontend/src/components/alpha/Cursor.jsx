import { useEffect, useRef } from 'react';

const CURSOR_SMOOTHING = 0.2; // per 60 fps frame (Alpha Project M5)

/**
 * Ring cursor (Alpha Project section 7 / M5): a blurred ring + dot that trails the pointer,
 * grows over links and buttons, and shows the text of data-cursor-label (e.g. "Enter").
 * Fine pointers only; rendered only when enabled and the intro has started.
 */
export default function Cursor({ active }) {
  const rootRef = useRef(null);
  const labelRef = useRef(null);

  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches) return undefined;
    document.documentElement.classList.add('has-custom-cursor');
    const root = rootRef.current;
    let raf = 0;
    let last = performance.now();
    const pos = { x: innerWidth / 2, y: innerHeight / 2 };
    const target = { ...pos };

    const onMove = (e) => {
      target.x = e.clientX;
      target.y = e.clientY;
      root.classList.add('is-visible');
    };
    const onLeave = () => root.classList.remove('is-visible');
    const onOver = (e) => {
      const el = e.target.closest?.('a, button, [role="button"], input[type="range"], select, summary, [data-cursor-label]');
      root.classList.toggle('is-hover', !!el);
      const label = el?.getAttribute('data-cursor-label');
      if (label) labelRef.current.textContent = label;
      root.classList.toggle('has-label', !!label);
      const field = e.target.closest?.('input:not([type="range"]):not([type="checkbox"]):not([type="radio"]), textarea');
      root.classList.toggle('is-text', !!field);
    };
    const onDown = () => root.classList.add('is-down');
    const onUp = () => root.classList.remove('is-down');

    const loop = (now) => {
      const dt = Math.min(100, Math.max(0, now - last));
      last = now;
      const k = 1 - (1 - CURSOR_SMOOTHING) ** (dt / 16.67);
      pos.x += (target.x - pos.x) * k;
      pos.y += (target.y - pos.y) * k;
      root.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    window.addEventListener('pointermove', onMove);
    document.documentElement.addEventListener('mouseleave', onLeave);
    document.addEventListener('pointerover', onOver);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    return () => {
      cancelAnimationFrame(raf);
      document.documentElement.classList.remove('has-custom-cursor');
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('mouseleave', onLeave);
      document.removeEventListener('pointerover', onOver);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  return (
    <div className="cursor" ref={rootRef} data-active={active ? 'true' : 'false'} aria-hidden="true">
      <span className="cursor-ring" />
      <span className="cursor-dot" />
      <span className="cursor-label" ref={labelRef} />
    </div>
  );
}
