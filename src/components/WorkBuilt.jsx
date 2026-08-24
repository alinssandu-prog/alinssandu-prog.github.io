import TiltCard from './TiltCard.jsx';

function IconVoice() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <line x1="3" y1="10" x2="3" y2="14" />
      <line x1="8" y1="6" x2="8" y2="18" />
      <line x1="13" y1="3" x2="13" y2="21" />
      <line x1="18" y1="6" x2="18" y2="18" />
      <line x1="21" y1="10" x2="21" y2="14" />
    </svg>
  );
}

function IconGlobe() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3c2.5 2.5 2.5 15.5 0 18" />
      <path d="M12 3c-2.5 2.5 -2.5 15.5 0 18" />
    </svg>
  );
}

function IconCamera() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 8h3l2-2h6l2 2h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  );
}

function IconPin() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 21s7-6.5 7-11.5A7 7 0 0 0 5 9.5C5 14.5 12 21 12 21z" />
      <circle cx="12" cy="9.5" r="2.3" />
    </svg>
  );
}

function IconStorm() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 17a4 4 0 0 1 .6-7.96A5.5 5.5 0 0 1 17 11a3.5 3.5 0 0 1 0 7H7c-.3 0-.6 0-1-.2" />
      <path d="M13 12l-2.5 4h3L11 20" />
    </svg>
  );
}

const ITEMS = [
  {
    tag: 'Voice AI',
    accent: 'var(--accent)',
    icon: IconVoice,
    span: 2,
    title: 'Cutting hold times without cutting corners',
    body: "Architected a self-service voice flow that resolves policy cancellation and document requests without ever routing to an agent — sending customers a direct SMS with a cancellation link or document form. Fine-tuned ASR sensitivity and input timeouts, added landline detection to skip steps that can't apply, and slowed the bot's pace after live testing showed it gave callers real room to respond. Shaped side-by-side with the customer through hands-on test sessions.",
  },
  {
    tag: 'Localization',
    accent: 'var(--accent-2)',
    icon: IconGlobe,
    span: 1,
    title: 'One bot, fluent in two languages',
    body: 'Engineered bilingual intent and lexicon recognition so a single voice bot understands and responds naturally in English and Portuguese — then took it further, dynamically adapting the deflection SMS content to match whichever language the caller selects.',
  },
  {
    tag: 'Computer Vision',
    accent: 'var(--accent-3)',
    icon: IconCamera,
    span: 1,
    title: 'Turning a photo into a repair plan',
    body: 'Gave a household insurance bot computer vision: customers snap a photo of damaged property — a cracked stovetop, for example — and get instant repair guidance and partner-store recommendations, no adjuster call required.',
  },
  {
    tag: 'Geolocation',
    accent: 'var(--accent)',
    icon: IconPin,
    span: 1,
    title: 'Pinpointing accidents without the guesswork',
    body: 'Replaced vague verbal directions with precision: added geolocation capture to a chat/voice flow so customers mark the exact accident location on the spot, cutting ambiguity out of claims intake.',
  },
  {
    tag: 'Prototype',
    accent: 'var(--accent-2)',
    icon: IconStorm,
    span: 1,
    prototype: true,
    title: 'Predicting the storm before it hits',
    body: 'Proposed a proactive alerting concept tied to live weather data — warning customers ahead of hailstorms so they can move their car before the damage happens. A shift from reactive support to prevention-first insurance.',
  },
];

export default function WorkBuilt() {
  return (
    <section id="work" className="section">
      <h3 className="section-title">Work Built</h3>
      <div className="work-grid">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <TiltCard
              className={`work-card ${item.prototype ? 'work-card-prototype' : ''}`}
              key={item.title}
              style={{ '--group-accent': item.accent, gridColumn: `span ${item.span}` }}
            >
              <span className="work-icon" aria-hidden="true"><Icon /></span>
              <span className="work-tag">{item.tag}{item.prototype ? ' — not shipped' : ''}</span>
              <h4>{item.title}</h4>
              <p>{item.body}</p>
            </TiltCard>
          );
        })}
      </div>
    </section>
  );
}
