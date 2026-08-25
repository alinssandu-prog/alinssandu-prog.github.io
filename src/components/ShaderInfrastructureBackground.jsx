import { useEffect, useRef } from 'react';
import { createShaderInfrastructure } from '../lib/shaderInfrastructure.js';

const MAX_AMBIENT_LABELS = 4;

export default function ShaderInfrastructureBackground() {
  const canvasRef = useRef(null);
  const labelRef = useRef(null);
  const ambientLabelRefs = useRef([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const label = labelRef.current;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;

    const sim = createShaderInfrastructure({ width, height, canvas });

    function onResize() {
      width = window.innerWidth;
      height = window.innerHeight;
      sim.resize(width, height);
    }

    function onMouseMove(e) {
      sim.setMouse(e.clientX, e.clientY);
    }

    function onMouseLeave() {
      sim.clearMouse();
    }

    function onScroll() {
      sim.setScroll(window.scrollY);
    }

    const SECTION_MODES = {
      hero: 'idle',
      work: 'projects',
      approach: 'experience',
      skills: 'skills',
      contact: 'contact',
    };

    let sectionObserver = null;
    if ('IntersectionObserver' in window) {
      const sections = Object.keys(SECTION_MODES)
        .map((id) => document.getElementById(id))
        .filter(Boolean);

      sectionObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              sim.setMode(SECTION_MODES[entry.target.id]);
            }
          });
        },
        { rootMargin: '-45% 0px -45% 0px' }
      );

      sections.forEach((s) => sectionObserver.observe(s));
    }

    let raf = null;
    let running = true;

    function loop(now) {
      sim.step(now);
      sim.render();

      // Keep decorative labels from ever rendering on top of the fixed nav bar.
      const NAV_SAFE_TOP = 70;

      const hover = sim.getHover();
      if (hover && label && hover.y > NAV_SAFE_TOP) {
        label.textContent = hover.id;
        label.style.transform = `translate(${hover.x + 10}px, ${hover.y - 8}px)`;
        label.style.opacity = '1';
      } else if (label) {
        label.style.opacity = '0';
      }

      const ambientLabels = sim.getLabels();
      ambientLabelRefs.current.forEach((el, i) => {
        if (!el) return;
        const l = ambientLabels[i];
        if (l && l.y > NAV_SAFE_TOP) {
          el.textContent = l.text;
          el.style.transform = `translate(${l.x + 6}px, ${l.y - 6}px)`;
          el.style.opacity = String(Math.max(0, l.life) * 0.4);
        } else {
          el.style.opacity = '0';
        }
      });

      if (running) raf = requestAnimationFrame(loop);
    }

    function onVisibilityChange() {
      if (document.hidden) {
        running = false;
        if (raf) cancelAnimationFrame(raf);
      } else if (!reduceMotion) {
        running = true;
        raf = requestAnimationFrame(loop);
      }
    }

    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (!reduceMotion) {
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseleave', onMouseLeave);
      window.addEventListener('scroll', onScroll, { passive: true });
      raf = requestAnimationFrame(loop);
    } else {
      sim.step(performance.now());
      sim.render();
    }

    return () => {
      running = false;
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseleave', onMouseLeave);
      window.removeEventListener('scroll', onScroll);
      if (sectionObserver) sectionObserver.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <>
      <canvas ref={canvasRef} className="particle-canvas" aria-hidden="true" />
      <div className="webgl-vignette" aria-hidden="true" />
      <span ref={labelRef} className="webgl-node-label" aria-hidden="true" />
      {Array.from({ length: MAX_AMBIENT_LABELS }, (_, i) => (
        <span
          key={i}
          ref={(el) => (ambientLabelRefs.current[i] = el)}
          className="webgl-node-label"
          aria-hidden="true"
        />
      ))}
    </>
  );
}
