import { useEffect, useRef } from 'react';

export default function Nav() {
  const navRef = useRef(null);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;

    function onScroll() {
      nav.classList.toggle('scrolled', window.scrollY > 20);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const sectionIds = ['work', 'approach', 'skills', 'contact'];
    const sections = sectionIds.map((id) => document.getElementById(id)).filter(Boolean);
    const links = Array.from(document.querySelectorAll('.nav-links a'));
    if (!sections.length || !links.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            links.forEach((link) => {
              link.classList.toggle('active', link.getAttribute('href') === `#${entry.target.id}`);
            });
          }
        });
      },
      { rootMargin: '-45% 0px -45% 0px' }
    );

    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, []);

  return (
    <nav className="navbar" ref={navRef}>
      <div className="navbar-inner">
        <span className="logo">Alin Sandu</span>
        <div className="nav-links">
          <a href="#work" data-cursor="hover">Work</a>
          <a href="#approach" data-cursor="hover">Approach</a>
          <a href="#skills" data-cursor="hover">Skills</a>
          <a href="#contact" data-cursor="hover">Contact</a>
        </div>
      </div>
    </nav>
  );
}
