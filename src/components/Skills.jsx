const GROUPS = [
  {
    title: 'Conversational AI',
    accent: 'var(--accent)',
    skills: [
      'Conversational AI Design',
      'Chatbot Engineering (Low-Code)',
      'NLU Design & Optimization',
      'Agentic AI Systems',
      'Voice & Chat Bot Implementation',
      'Cognigy.AI',
    ],
  },
  {
    title: 'UX & Design',
    accent: 'var(--accent-2)',
    skills: ['UX Design', 'Figma', 'Visual & Interaction Design'],
  },
  {
    title: 'Systems & Process',
    accent: 'var(--accent-3)',
    skills: [
      'Document & Image Processing Integration',
      'Enterprise System Integration',
      'Process Design & Automation',
    ],
  },
];

const LANGUAGES = [
  { name: 'Romanian', label: 'Native', level: 5 },
  { name: 'English', label: 'Professional Working', level: 4 },
  { name: 'French', label: 'Elementary', level: 2 },
];

export default function Skills() {
  return (
    <section id="skills" className="section">
      <h3 className="section-title">Skills</h3>

      <div className="skill-groups">
        {GROUPS.map((g) => (
          <div className="skill-group reveal" key={g.title} style={{ '--group-accent': g.accent }}>
            <h4>{g.title}</h4>
            <p className="skill-line">
              {g.skills.map((s, i) => (
                <span className="skill-word" key={s}>
                  {s}
                  {i < g.skills.length - 1 && <span className="skill-sep" aria-hidden="true">·</span>}
                </span>
              ))}
            </p>
          </div>
        ))}
      </div>

      <div className="languages reveal">
        <h4>Languages</h4>
        <div className="lang-list">
          {LANGUAGES.map((l) => (
            <div className="lang-row" key={l.name}>
              <span className="lang-name">{l.name}</span>
              <span className="lang-level" aria-hidden="true">
                {Array.from({ length: 5 }, (_, i) => (
                  <span key={i} className={`lang-dot ${i < l.level ? 'lang-dot-filled' : ''}`} />
                ))}
              </span>
              <span className="lang-label">{l.label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
