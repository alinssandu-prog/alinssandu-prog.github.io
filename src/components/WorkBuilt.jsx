import { useState } from 'react';
import TiltCard from './TiltCard.jsx';
import Modal from './Modal.jsx';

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
    blueprint: [
      { type: 'TRIGGER', label: 'Inbound call — policy cancellation or document request' },
      { type: 'LOGIC', label: 'Intent detected via NLU, landline vs. mobile checked' },
      { type: 'AGENT', label: 'Voice bot confirms details, paced for clarity' },
      { type: 'AUTOMATION', label: 'Confirmation step skipped automatically on landlines' },
      { type: 'OUTPUT', label: 'SMS sent with cancellation link or document form' },
    ],
  },
  {
    tag: 'Localization',
    accent: 'var(--accent-2)',
    icon: IconGlobe,
    span: 1,
    title: 'One bot, fluent in two languages',
    body: 'Engineered bilingual intent and lexicon recognition so a single voice bot understands and responds naturally in English and Portuguese — then took it further, dynamically adapting the deflection SMS content to match whichever language the caller selects.',
    blueprint: [
      { type: 'TRIGGER', label: 'Caller selects language via DTMF' },
      { type: 'LOGIC', label: 'Bilingual NLU — dedicated lexicons for EN and PT' },
      { type: 'AGENT', label: 'Bot converses natively in the selected language' },
      { type: 'AUTOMATION', label: 'Deflection SMS content adapted to match' },
      { type: 'OUTPUT', label: 'Caller receives everything in their own language' },
    ],
  },
  {
    tag: 'Computer Vision',
    accent: 'var(--accent-3)',
    icon: IconCamera,
    span: 1,
    title: 'Turning a photo into a repair plan',
    body: 'Gave a household insurance bot computer vision: customers snap a photo of damaged property — a cracked stovetop, for example — and get instant repair guidance and partner-store recommendations, no adjuster call required.',
    blueprint: [
      { type: 'TRIGGER', label: 'Customer submits a photo of damaged property' },
      { type: 'AI', label: 'Image recognition identifies the type of damage' },
      { type: 'LOGIC', label: 'Matched against repair guidance rules' },
      { type: 'API', label: 'Partner-store lookup by location and damage type' },
      { type: 'OUTPUT', label: 'Repair guidance and store recommendation delivered' },
    ],
  },
  {
    tag: 'Geolocation',
    accent: 'var(--accent)',
    icon: IconPin,
    span: 1,
    title: 'Pinpointing accidents without the guesswork',
    body: 'Replaced vague verbal directions with precision: added geolocation capture to a chat/voice flow so customers mark the exact accident location on the spot, cutting ambiguity out of claims intake.',
    blueprint: [
      { type: 'TRIGGER', label: 'Customer starts an accident report' },
      { type: 'WEBHOOK', label: 'Geolocation capture requested from the device' },
      { type: 'AGENT', label: 'Bot confirms the exact location on a map' },
      { type: 'DATABASE', label: 'Precise location logged to the claim record' },
      { type: 'OUTPUT', label: 'Claim intake proceeds with zero ambiguity' },
    ],
  },
  {
    tag: 'Prototype',
    accent: 'var(--accent-2)',
    icon: IconStorm,
    span: 1,
    prototype: true,
    title: 'Predicting the storm before it hits',
    body: 'Proposed a proactive alerting concept tied to live weather data — warning customers ahead of hailstorms so they can move their car before the damage happens. A shift from reactive support to prevention-first insurance.',
    blueprint: [
      { type: 'TRIGGER', label: 'Live weather feed flags an incoming hailstorm' },
      { type: 'LOGIC', label: 'Risk zone matched against customer addresses' },
      { type: 'AUTOMATION', label: 'Proactive alert queued for affected customers' },
      { type: 'OUTPUT', label: '"Move your car" — sent before the damage happens' },
    ],
  },
];

export default function WorkBuilt() {
  const [activeItem, setActiveItem] = useState(null);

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
              onClick={() => setActiveItem(item)}
            >
              <span className="work-icon" aria-hidden="true"><Icon /></span>
              <span className="work-tag">{item.tag}{item.prototype ? ' — not shipped' : ''}</span>
              <h4>{item.title}</h4>
              <p>{item.body}</p>
              <span className="work-view-flow">View flow blueprint →</span>
            </TiltCard>
          );
        })}
      </div>

      {activeItem && (
        <Modal onClose={() => setActiveItem(null)}>
          <div className="blueprint" style={{ '--group-accent': activeItem.accent }}>
            <span className="work-tag">{activeItem.tag}</span>
            <h4 className="blueprint-title">{activeItem.title}</h4>
            <div className="blueprint-steps">
              {activeItem.blueprint.map((step, i) => (
                <div className="blueprint-step" key={i}>
                  <div className="blueprint-step-row">
                    <span className="blueprint-type">{step.type}</span>
                    <p className="blueprint-label">{step.label}</p>
                  </div>
                  {i < activeItem.blueprint.length - 1 && (
                    <span className="blueprint-arrow" aria-hidden="true">↓</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
