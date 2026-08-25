import { useEffect } from 'react';
import ShaderInfrastructureBackground from './components/ShaderInfrastructureBackground.jsx';
import Cursor from './components/Cursor.jsx';
import Chatbot from './components/Chatbot.jsx';
import Nav from './components/Nav.jsx';
import Hero from './components/Hero.jsx';
import WorkBuilt from './components/WorkBuilt.jsx';
import Approach from './components/Approach.jsx';
import Skills from './components/Skills.jsx';
import Contact from './components/Contact.jsx';
import Footer from './components/Footer.jsx';

export default function App() {
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;

    const targets = document.querySelectorAll(
      '.work-card, .skill-group, .languages, .contact-form'
    );

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('reveal-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15 }
    );

    targets.forEach((el) => {
      el.classList.add('reveal');
      io.observe(el);
    });

    return () => io.disconnect();
  }, []);

  return (
    <>
      <ShaderInfrastructureBackground />
      <Cursor />
      <Chatbot />
      <Nav />
      <Hero />
      <main>
        <WorkBuilt />
        <Approach />
        <Skills />
        <Contact />
      </main>
      <Footer />
    </>
  );
}
