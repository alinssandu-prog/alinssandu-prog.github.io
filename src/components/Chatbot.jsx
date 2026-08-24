import { useEffect, useRef, useState } from 'react';
import { getBotReply, QUICK_REPLIES } from '../lib/chatbotEngine.js';

const GREETING = "Hey, I'm the demo bot Alin built for this site. Ask me about his work, skills, or how to reach him.";

function IconChat() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    </svg>
  );
}

function IconClose() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function IconSend() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="13 6 19 12 13 18" />
    </svg>
  );
}

export default function Chatbot() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([{ from: 'bot', text: GREETING }]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const listRef = useRef(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, typing]);

  function send(text) {
    const trimmed = text.trim();
    if (!trimmed || typing) return;

    setMessages((m) => [...m, { from: 'user', text: trimmed }]);
    setInput('');
    setTyping(true);

    const { reply, action } = getBotReply(trimmed);
    const delay = 500 + Math.random() * 500;

    setTimeout(() => {
      setTyping(false);
      setMessages((m) => [...m, { from: 'bot', text: reply }]);
      if (action === 'scrollToContact') {
        setTimeout(() => {
          document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
        }, 400);
      }
    }, delay);
  }

  function handleSubmit(e) {
    e.preventDefault();
    send(input);
  }

  return (
    <>
      <button
        className="chatbot-toggle"
        onClick={() => setOpen((o) => !o)}
        data-cursor="hover"
        aria-label={open ? 'Close chat' : 'Open chat'}
      >
        {open ? <IconClose /> : <IconChat />}
      </button>

      {open && (
        <div className="chatbot-panel">
          <div className="chatbot-header">Ask Alin's Bot</div>

          <div className="chatbot-messages" ref={listRef}>
            {messages.map((m, i) => (
              <div key={i} className={`chatbot-msg chatbot-msg-${m.from}`}>
                {m.text}
              </div>
            ))}
            {typing && (
              <div className="chatbot-msg chatbot-msg-bot chatbot-typing">
                <span />
                <span />
                <span />
              </div>
            )}
          </div>

          <div className="chatbot-quick-replies">
            {QUICK_REPLIES.map((q) => (
              <button key={q} className="chatbot-chip" onClick={() => send(q)} data-cursor="hover">
                {q}
              </button>
            ))}
          </div>

          <form className="chatbot-form" onSubmit={handleSubmit}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask something..."
            />
            <button type="submit" data-cursor="hover" aria-label="Send">
              <IconSend />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
