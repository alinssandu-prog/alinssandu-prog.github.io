const RULES = [
  {
    test: /\b(hi|hello|hey|yo)\b/i,
    replies: [
      "Hey! I'm the little bot Alin built to prove he actually builds bots. Ask me about his work, skills, or how to reach him.",
    ],
  },
  {
    test: /\bwho (are|r) you\b|\bwhat are you\b/i,
    replies: [
      "I'm a small rule-based demo bot — proof that Alin designs conversations, not just talks about designing them. Ask me something.",
    ],
  },
  {
    test: /\b(storm|weather|hail)\b/i,
    replies: [
      "That one's a prototype — pitched, not shipped. It ties live weather data to a proactive alert, warning drivers to move their car before a hailstorm hits. Reactive support, meet prevention.",
    ],
  },
  {
    test: /\b(built|build|project|projects|work|portfolio)\b/i,
    replies: [
      "Alin's built a voice bot that deflects policy cancellation and document-request calls via SMS, a bilingual EN/PT voice experience, computer vision for household damage claims, geolocation for accident reporting, and a prototype for proactive storm alerts. Want details on any of those?",
    ],
  },
  {
    test: /\b(skill|skills|know|good at|expert)\b/i,
    replies: [
      "Conversational AI design, low-code chatbot engineering with Cognigy.AI, NLU tuning, and agentic AI — plus UX and Figma from his design background. On the systems side: document/image processing and enterprise integrations.",
    ],
  },
  {
    test: /\b(approach|how do you build|philosophy|principle)\b/i,
    replies: [
      'Design before code, NLU as a craft not a checkbox, agentic over scripted, low-code with high judgment, and nothing ships unless it\'s production-reliable. Check the "How I build" section for the full list.',
    ],
  },
  {
    test: /\b(contact|email|hire|reach|phone|talk to alin)\b/i,
    action: 'scrollToContact',
    replies: [
      "Best way is the contact form down in the Contact section — goes straight to his inbox. Scrolling you there now.",
    ],
  },
  {
    test: /\b(thank you|thanks|thx)\b/i,
    replies: ["Anytime — that's literally what I'm here for."],
  },
  {
    test: /\b(nice|cool|awesome|neat|great|sweet)\b/i,
    replies: [
      'Glad you think so. Want to see what else Alin\'s built, or how he approaches this stuff?',
    ],
  },
];

const FALLBACKS = [
  "I'm a pretty small bot — try asking about Alin's work, skills, approach, or how to contact him.",
  'Didn\'t quite catch that. Try: "what have you built?" or "how do I contact you?"',
];

export const QUICK_REPLIES = ['What have you built?', 'What are your skills?', 'How do I contact you?'];

export function getBotReply(text) {
  const rule = RULES.find((r) => r.test.test(text));
  if (rule) {
    const reply = rule.replies[Math.floor(Math.random() * rule.replies.length)];
    return { reply, action: rule.action };
  }
  return { reply: FALLBACKS[Math.floor(Math.random() * FALLBACKS.length)] };
}
