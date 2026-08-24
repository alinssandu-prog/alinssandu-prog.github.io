import { useEffect, useRef } from 'react';
import { createInfrastructureSim } from '../lib/infrastructureSim.js';

export default function AIInfrastructureBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;

    function applyCanvasSize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    applyCanvasSize();

    const sim = createInfrastructureSim({ width, height });

    function onResize() {
      width = window.innerWidth;
      height = window.innerHeight;
      applyCanvasSize();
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

    let raf = null;
    let running = true;

    function loop(now) {
      sim.step(now);
      sim.draw(ctx);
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

    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (!reduceMotion) {
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseleave', onMouseLeave);
      window.addEventListener('scroll', onScroll, { passive: true });
      raf = requestAnimationFrame(loop);
    } else {
      sim.step(performance.now());
      sim.draw(ctx);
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

  return <canvas ref={canvasRef} className="particle-canvas" aria-hidden="true" />;
}
