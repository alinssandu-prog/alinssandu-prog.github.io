import { useRef } from 'react';

const prefersReducedMotion =
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function useTilt(strength = 8) {
  const ref = useRef(null);

  if (prefersReducedMotion) {
    return { ref, onMouseMove: undefined, onMouseLeave: undefined };
  }

  const onMouseMove = (e) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const rotateX = ((y / rect.height) - 0.5) * -strength;
    const rotateY = ((x / rect.width) - 0.5) * strength;
    el.style.transform = `perspective(700px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateZ(4px)`;
    el.style.setProperty('--glare-x', `${(x / rect.width) * 100}%`);
    el.style.setProperty('--glare-y', `${(y / rect.height) * 100}%`);
  };

  const onMouseLeave = () => {
    const el = ref.current;
    if (el) el.style.transform = '';
  };

  return { ref, onMouseMove, onMouseLeave };
}
