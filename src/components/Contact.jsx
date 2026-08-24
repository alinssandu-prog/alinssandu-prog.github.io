import { useState } from 'react';

const FORM_ENDPOINT = 'https://formspree.io/f/xvkpnjvg';

const LABELS = {
  idle: 'Send message',
  sending: 'Sending…',
  sent: 'Message sent',
  error: 'Something went wrong — retry',
};

export default function Contact() {
  const [status, setStatus] = useState('idle');

  async function handleSubmit(e) {
    e.preventDefault();
    if (status === 'sending') return;

    const form = e.target;
    const data = new FormData(form);
    setStatus('sending');

    try {
      const res = await fetch(FORM_ENDPOINT, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: data,
      });

      if (res.ok) {
        setStatus('sent');
        form.reset();
        setTimeout(() => setStatus('idle'), 4000);
      } else {
        setStatus('error');
        setTimeout(() => setStatus('idle'), 4000);
      }
    } catch {
      setStatus('error');
      setTimeout(() => setStatus('idle'), 4000);
    }
  }

  return (
    <section id="contact" className="section">
      <h3 className="section-title">Get in touch</h3>
      <p className="contact-intro">Have a project, role, or question in mind? Send me a message.</p>

      <form className="contact-form" onSubmit={handleSubmit}>
        <div className="form-row">
          <input type="text" name="name" placeholder="Your name" required />
          <input type="email" name="_replyto" placeholder="Your email" required />
        </div>
        <textarea name="message" rows="5" placeholder="Your message" required />
        <input type="hidden" name="_subject" value="New message from portfolio site" />

        <button
          type="submit"
          className={`btn btn-primary send-btn send-btn-${status}`}
          data-cursor="hover"
          disabled={status === 'sending'}
        >
          <span className="send-btn-spinner" aria-hidden="true" />
          <svg className="send-btn-check" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 12l5 5L20 6" />
          </svg>
          <span className="send-btn-label" aria-live="polite">{LABELS[status]}</span>
        </button>
      </form>
    </section>
  );
}
