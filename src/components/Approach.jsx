import { useEffect, useRef } from 'react';

const PRINCIPLES = [
  { old: 'Script the conversation', mine: 'Design the experience first, code second' },
  { old: 'Ship an intent and call it done', mine: 'Tune NLU like a craft, not a checkbox' },
  { old: 'Follow a rigid decision tree', mine: 'Let agents reason toward a goal' },
  { old: 'Write more code to add more logic', mine: 'Build low-code, lead with judgment' },
  { old: 'Ship the demo', mine: 'Engineer for production reliability' },
];

export default function Approach() {
  const rowRefs = useRef([]);

  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('reveal-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.2 }
    );
    rowRefs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <section id="approach" className="section">
      <h3 className="section-title">How I build</h3>
      <div className="manifesto">
        {PRINCIPLES.map((p, i) => (
          <div
            className="manifesto-row reveal"
            key={p.mine}
            ref={(el) => (rowRefs.current[i] = el)}
          >
            <span className="manifesto-index">{String(i + 1).padStart(2, '0')}</span>
            <span className="manifesto-old">{p.old}</span>
            <span className="manifesto-arrow" aria-hidden="true">→</span>
            <span className="manifesto-mine">{p.mine}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
