const COLUMN_TYPES = [
  ['TRIGGER', 'WEBHOOK'],
  ['AGENT', 'AI'],
  ['LOGIC'],
  ['API'],
  ['DATABASE'],
  ['AUTOMATION'],
  ['OUTPUT'],
];

const SHAPES = {
  TRIGGER: 'diamond',
  WEBHOOK: 'triangle',
  AGENT: 'ring',
  AI: 'ring',
  LOGIC: 'square',
  API: 'circle',
  DATABASE: 'stack',
  AUTOMATION: 'circle',
  OUTPUT: 'burst',
};

const SIZES = {
  TRIGGER: 3.0,
  WEBHOOK: 2.6,
  AGENT: 4.0,
  AI: 4.6,
  LOGIC: 3.0,
  API: 3.2,
  DATABASE: 3.4,
  AUTOMATION: 3.6,
  OUTPUT: 3.8,
};

const BASE = [140, 130, 255];
const SIGNAL = [34, 211, 197];
const Z_RANGE = 220;
const FOCAL = 640;
const MAX_TILT = 0.22;

const TIER_CONFIG = {
  desktop: { perColumn: 11, maxPackets: 20, maxLabels: 4 },
  tablet: { perColumn: 6, maxPackets: 10, maxLabels: 3 },
  mobile: { perColumn: 4, maxPackets: 6, maxLabels: 2 },
};

const LABEL_TEMPLATES = {
  TRIGGER: (n) => `EVENT_${n} RECEIVED`,
  WEBHOOK: () => 'WEBHOOK RECEIVED',
  AGENT: (n) => `AGENT_${n} ACTIVE`,
  AI: () => 'MODEL PROCESSING',
  LOGIC: () => 'DECISION_COMPLETE',
  API: () => `API_GATE  ${40 + Math.floor(Math.random() * 160)}ms`,
  DATABASE: () => 'DATA_RETRIEVED',
  AUTOMATION: (n) => `FLOW_${n} RUNNING`,
  OUTPUT: () => 'RESULT_DELIVERED',
};

const MODE_CONFIG = {
  idle: { spawnRate: 0.05, highlightTypes: [], converge: 0 },
  projects: { spawnRate: 0.11, highlightTypes: ['AGENT', 'AI', 'AUTOMATION'], converge: 0 },
  experience: { spawnRate: 0.07, highlightTypes: ['LOGIC', 'AUTOMATION'], converge: 0 },
  skills: { spawnRate: 0.06, highlightTypes: ['AGENT', 'AI', 'API'], converge: 0 },
  contact: { spawnRate: 0.03, highlightTypes: ['OUTPUT'], converge: 1 },
};

function pickTier(width, cores) {
  if (width < 640) return 'mobile';
  if (width < 1100 || cores <= 4) return 'tablet';
  return 'desktop';
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mixColor(t) {
  return [
    Math.round(lerp(BASE[0], SIGNAL[0], t)),
    Math.round(lerp(BASE[1], SIGNAL[1], t)),
    Math.round(lerp(BASE[2], SIGNAL[2], t)),
  ];
}

function drawShape(ctx, shape, x, y, r) {
  ctx.beginPath();
  switch (shape) {
    case 'diamond':
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r, y);
      ctx.closePath();
      break;
    case 'triangle':
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y + r * 0.8);
      ctx.lineTo(x - r, y + r * 0.8);
      ctx.closePath();
      break;
    case 'square':
      ctx.rect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6);
      break;
    case 'stack':
      ctx.ellipse(x, y - r * 0.4, r, r * 0.5, 0, 0, Math.PI * 2);
      ctx.ellipse(x, y + r * 0.3, r, r * 0.5, 0, 0, Math.PI * 2);
      break;
    case 'ring':
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.moveTo(x + r * 1.7, y);
      ctx.arc(x, y, r * 1.7, 0, Math.PI * 2);
      break;
    case 'burst':
      ctx.arc(x, y, r, 0, Math.PI * 2);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        ctx.moveTo(x + Math.cos(a) * r * 1.3, y + Math.sin(a) * r * 1.3);
        ctx.lineTo(x + Math.cos(a) * r * 2, y + Math.sin(a) * r * 2);
      }
      break;
    default:
      ctx.arc(x, y, r, 0, Math.PI * 2);
  }
}

const BLOOM_SCALE = 0.28;

export function createInfrastructureSim({ width, height }) {
  let w = width;
  let h = height;
  let tier = pickTier(w, navigator.hardwareConcurrency || 8);
  let cfg = TIER_CONFIG[tier];

  const bloomCanvas = document.createElement('canvas');
  const bloomCtx = bloomCanvas.getContext('2d');
  function sizeBloomCanvas() {
    bloomCanvas.width = Math.max(1, Math.floor(w * BLOOM_SCALE));
    bloomCanvas.height = Math.max(1, Math.floor(h * BLOOM_SCALE));
  }
  sizeBloomCanvas();

  const startTime = performance.now();
  const mouse = { x: -9999, y: -9999, active: false };
  let scrollY = 0;
  let scrollYSmooth = 0;

  let nodes = [];
  let edges = [];
  let packets = [];
  let labels = [];
  let typeCounters = {};
  let nextHeartbeat = 8000 + Math.random() * 7000;
  let nodeMap = new Map();

  let modeTarget = MODE_CONFIG.idle;
  const current = { spawnRate: modeTarget.spawnRate, converge: modeTarget.converge };
  let highlightTypes = modeTarget.highlightTypes;

  function setMode(mode) {
    modeTarget = MODE_CONFIG[mode] || MODE_CONFIG.idle;
    highlightTypes = modeTarget.highlightTypes;
  }

  function nextNodeId(type) {
    typeCounters[type] = (typeCounters[type] || 0) + 1;
    return `${type}_${pad(typeCounters[type])}`;
  }

  function build() {
    nodes = [];
    edges = [];
    packets = [];
    labels = [];
    typeCounters = {};

    const columns = COLUMN_TYPES.length;
    const colGap = w / (columns - 1 || 1);
    const nodesByColumn = [];

    for (let c = 0; c < columns; c++) {
      const types = COLUMN_TYPES[c];
      const count = cfg.perColumn;
      const colNodes = [];
      for (let i = 0; i < count; i++) {
        const type = types[Math.floor(Math.random() * types.length)];
        const baseX = c * colGap + (Math.random() - 0.5) * colGap * 0.35;
        const baseY = ((i + 0.5) / count) * h + (Math.random() - 0.5) * (h / count) * 0.6;
        const node = {
          id: nextNodeId(type),
          type,
          col: c,
          baseX,
          baseY,
          x: baseX,
          y: baseY,
          offsetX: 0,
          offsetY: 0,
          depth: 0.4 + Math.random() * 0.6,
          activity: 0,
          phase: Math.random() * Math.PI * 2,
          speed: 0.2 + Math.random() * 0.3,
          revealAt: 300 + c * 260 + Math.random() * 130,
          revealAlpha: 0,
        };
        nodes.push(node);
        colNodes.push(node);
      }
      nodesByColumn.push(colNodes);
    }

    for (let c = 0; c < columns - 1; c++) {
      const from = nodesByColumn[c];
      const to = nodesByColumn[c + 1];
      from.forEach((a) => {
        const sorted = [...to].sort(
          (p, q) => Math.abs(p.baseY - a.baseY) - Math.abs(q.baseY - a.baseY)
        );
        const linkCount = Math.random() < 0.3 ? 2 : 1;
        sorted.slice(0, linkCount).forEach((b) => {
          edges.push({ aId: a.id, bId: b.id });
        });
      });
    }

    nodeMap = new Map(nodes.map((n) => [n.id, n]));
  }

  build();

  function forwardEdges(nodeId) {
    return edges.filter((e) => e.aId === nodeId);
  }

  function spawnFrom(start, big = false) {
    if (packets.length >= cfg.maxPackets) return false;
    const options = forwardEdges(start.id);
    if (!options.length) return false;

    const branchCount = big && options.length > 1 ? 2 : 1;
    const chosen = [...options].sort(() => Math.random() - 0.5).slice(0, branchCount);
    chosen.forEach((edge) => {
      packets.push({
        aId: edge.aId,
        bId: edge.bId,
        t: 0,
        speed: (big ? 0.9 : 0.6) + Math.random() * 0.4,
        big,
      });
    });
    start.activity = 1;
    return true;
  }

  function spawnPacket(big = false) {
    const starters = nodes.filter((n) => n.type === 'TRIGGER' || n.type === 'WEBHOOK');
    if (!starters.length) return;
    const start = starters[Math.floor(Math.random() * starters.length)];
    spawnFrom(start, big);
  }

  function addLabel(node) {
    if (labels.length >= cfg.maxLabels) return;
    if (Math.random() > 0.35) return;
    const template = LABEL_TEMPLATES[node.type];
    if (!template) return;
    const num = node.id.split('_')[1] || '00';
    labels.push({ text: template(num), x: node.x, y: node.y, life: 1 });
  }

  function resize(nw, nh) {
    w = nw;
    h = nh;
    const newTier = pickTier(w, navigator.hardwareConcurrency || 8);
    if (newTier !== tier) {
      tier = newTier;
      cfg = TIER_CONFIG[tier];
    }
    sizeBloomCanvas();
    build();
  }

  function setMouse(x, y) {
    mouse.x = x;
    mouse.y = y;
    mouse.active = true;
  }

  function clearMouse() {
    mouse.active = false;
    mouse.x = -9999;
    mouse.y = -9999;
  }

  function setScroll(y) {
    scrollY = y;
  }

  let lastT = null;

  function step(now) {
    const elapsed = now - startTime;
    const dt = lastT ? Math.min(now - lastT, 48) : 16;
    lastT = now;

    const initT = Math.min(1, elapsed / 3000);

    current.spawnRate += (modeTarget.spawnRate - current.spawnRate) * 0.01;
    current.converge += (modeTarget.converge - current.converge) * 0.015;

    if (elapsed > 2000 && elapsed > nextHeartbeat) {
      spawnPacket(true);
      nextHeartbeat = elapsed + 8000 + Math.random() * 7000;
    }

    if (initT >= 1 && Math.random() < current.spawnRate) spawnPacket(false);

    scrollYSmooth += (scrollY - scrollYSmooth) * 0.06;
    const scrollShift = Math.max(-70, Math.min(70, scrollYSmooth * 0.04));

    const cx = w / 2;
    const cy = h / 2;
    const parX = mouse.active ? (mouse.x - cx) / cx : 0;
    const parY = mouse.active ? (mouse.y - cy) / cy : 0;
    const rotAngle = Math.sin(elapsed * 0.00006) * MAX_TILT;
    const cosA = Math.cos(rotAngle);
    const sinA = Math.sin(rotAngle);

    nodes.forEach((n) => {
      const revealT = Math.min(1, Math.max(0, (elapsed - n.revealAt) / 550));
      n.revealAlpha = revealT * revealT * (3 - 2 * revealT);
      if (revealT > 0 && revealT < 1) {
        n.activity = Math.max(n.activity, Math.sin(revealT * Math.PI));
      }

      n.x = n.baseX + Math.sin(elapsed * 0.0004 * n.speed + n.phase) * 6;
      n.y = n.baseY + Math.cos(elapsed * 0.00035 * n.speed + n.phase) * 6;

      // depth parallax: nearer nodes swing further with cursor/scroll, giving a real sense of layers
      const depthPar = (n.depth - 0.4) / 0.6;
      n.x += parX * 46 * depthPar;
      n.y += parY * 32 * depthPar + scrollShift * (0.3 + depthPar * 0.7);

      if (mouse.active) {
        const dx = n.x - mouse.x;
        const dy = n.y - mouse.y;
        const dist = Math.hypot(dx, dy);
        const radius = 140;
        if (dist < radius) {
          const force = (1 - dist / radius) * 10 * n.depth;
          n.offsetX += ((dx / (dist || 1)) * force - n.offsetX) * 0.2;
          n.offsetY += ((dy / (dist || 1)) * force - n.offsetY) * 0.2;
        } else {
          n.offsetX *= 0.9;
          n.offsetY *= 0.9;
        }
      } else {
        n.offsetX *= 0.9;
        n.offsetY *= 0.9;
      }

      if (current.converge > 0.001) {
        n.x += (w / 2 - n.x) * current.converge * 0.12 * n.depth;
        n.y += (h / 2 - n.y) * current.converge * 0.12 * n.depth;
      }

      n.x += n.offsetX;
      n.y += n.offsetY;

      // slow 3D orbit: rotate the field around a vertical axis and re-project with perspective
      const z = (n.depth - 0.7) * Z_RANGE;
      const relX = n.x - cx;
      const rotX = relX * cosA - z * sinA;
      const rotZ = relX * sinA + z * cosA;
      const scale = FOCAL / (FOCAL + rotZ);
      n.x = cx + rotX * scale;
      n.y = cy + (n.y - cy) * scale;
      n.projScale = scale;

      n.activity *= 0.94;
      if (highlightTypes.includes(n.type)) {
        n.activity = Math.max(n.activity, 0.35);
      }
    });

    packets.forEach((p) => {
      p.t += (dt / 1000) * p.speed;
    });

    const finished = [];
    packets = packets.filter((p) => {
      if (p.t < 1) return true;
      finished.push(p);
      return false;
    });

    finished.forEach((p) => {
      const arrivedNode = nodeMap.get(p.bId);
      if (!arrivedNode) return;
      arrivedNode.activity = 1;
      addLabel(arrivedNode);
      const options = forwardEdges(arrivedNode.id);
      if (options.length) {
        const next = options[Math.floor(Math.random() * options.length)];
        packets.push({ aId: next.aId, bId: next.bId, t: 0, speed: p.speed, big: p.big });
      }
    });

    labels.forEach((l) => {
      l.life -= dt / 1400;
    });
    labels = labels.filter((l) => l.life > 0);
  }

  function contentAlphaAt(x) {
    const centerX = w / 2;
    const half = 460;
    return Math.abs(x - centerX) < half ? 0.4 : 1;
  }

  function drawBloomSource() {
    bloomCtx.clearRect(0, 0, bloomCanvas.width, bloomCanvas.height);
    bloomCtx.globalCompositeOperation = 'lighter';

    nodes.forEach((n) => {
      if (n.activity < 0.12 || !n.revealAlpha) return;
      const [r, g, bC] = mixColor(n.activity);
      const alpha = Math.min(1, n.activity) * n.revealAlpha * contentAlphaAt(n.x);
      if (alpha <= 0.01) return;
      const size = SIZES[n.type] * (0.55 + 0.75 * n.depth) * (1 + n.activity * 0.6) * (n.projScale || 1);
      bloomCtx.fillStyle = `rgba(${r},${g},${bC},${alpha})`;
      bloomCtx.beginPath();
      bloomCtx.arc(n.x * BLOOM_SCALE, n.y * BLOOM_SCALE, Math.max(1, size * BLOOM_SCALE * 1.8), 0, Math.PI * 2);
      bloomCtx.fill();
    });

    packets.forEach((p) => {
      const a = nodeMap.get(p.aId);
      const b = nodeMap.get(p.bId);
      if (!a || !b) return;
      const x = a.x + (b.x - a.x) * p.t;
      const y = a.y + (b.y - a.y) * p.t;
      const alpha = 0.9 * contentAlphaAt(x);
      bloomCtx.fillStyle = `rgba(180,255,240,${alpha})`;
      bloomCtx.beginPath();
      bloomCtx.arc(
        x * BLOOM_SCALE,
        y * BLOOM_SCALE,
        Math.max(1.2, (p.big ? 8 : 5.5) * BLOOM_SCALE * 1.8),
        0,
        Math.PI * 2
      );
      bloomCtx.fill();
    });

    bloomCtx.globalCompositeOperation = 'source-over';
  }

  function draw(ctx) {
    ctx.clearRect(0, 0, w, h);

    const t = performance.now() * 0.00002;
    const g1 = ctx.createRadialGradient(
      w * (0.2 + Math.sin(t) * 0.05), h * 0.2, 0,
      w * 0.2, h * 0.2, w * 0.6
    );
    g1.addColorStop(0, 'rgba(124,92,255,0.06)');
    g1.addColorStop(1, 'rgba(124,92,255,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, w, h);

    const g2 = ctx.createRadialGradient(
      w * (0.8 - Math.cos(t) * 0.05), h * 0.75, 0,
      w * 0.8, h * 0.75, w * 0.6
    );
    g2.addColorStop(0, 'rgba(34,211,197,0.05)');
    g2.addColorStop(1, 'rgba(34,211,197,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);

    const vignette = ctx.createRadialGradient(
      w / 2, h / 2, Math.min(w, h) * 0.25,
      w / 2, h / 2, Math.max(w, h) * 0.75
    );
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);

    drawBloomSource();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.filter = 'blur(7px)';
    ctx.globalAlpha = 0.85;
    ctx.drawImage(bloomCanvas, 0, 0, bloomCanvas.width, bloomCanvas.height, 0, 0, w, h);
    ctx.restore();

    edges.forEach((e) => {
      const a = nodeMap.get(e.aId);
      const b = nodeMap.get(e.bId);
      if (!a || !b) return;
      const hovered =
        mouse.active &&
        (Math.hypot(a.x - mouse.x, a.y - mouse.y) < 60 || Math.hypot(b.x - mouse.x, b.y - mouse.y) < 60);
      const alpha = (hovered ? 0.35 : 0.08) * Math.min(contentAlphaAt(a.x), contentAlphaAt(b.x)) * Math.min(a.revealAlpha, b.revealAlpha);
      ctx.strokeStyle = `rgba(111,92,255,${alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    });

    nodes.forEach((n) => {
      const [r, g, bC] = mixColor(n.activity);
      const alpha = (0.22 + 0.7 * n.depth) * contentAlphaAt(n.x) * n.revealAlpha;
      const size = SIZES[n.type] * (0.55 + 0.75 * n.depth) * (1 + n.activity * 0.6) * (n.projScale || 1);

      const glowR = size * 3.2;
      const glow = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, glowR);
      glow.addColorStop(0, `rgba(${r},${g},${bC},${alpha * 0.3})`);
      glow.addColorStop(1, `rgba(${r},${g},${bC},0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(n.x, n.y, glowR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(${r},${g},${bC},${alpha})`;
      drawShape(ctx, SHAPES[n.type], n.x, n.y, size);
      ctx.fill();

      const hovered = mouse.active && Math.hypot(n.x - mouse.x, n.y - mouse.y) < 26;
      if (hovered) {
        ctx.font = '10px monospace';
        ctx.fillStyle = 'rgba(223,247,242,0.85)';
        ctx.fillText(n.id, n.x + 10, n.y - 8);
      }
    });

    packets.forEach((p) => {
      const a = nodeMap.get(p.aId);
      const b = nodeMap.get(p.bId);
      if (!a || !b) return;
      const x = a.x + (b.x - a.x) * p.t;
      const y = a.y + (b.y - a.y) * p.t;
      const contentAlpha = contentAlphaAt(x);
      const flicker = 0.7 + Math.random() * 0.3;

      const glowR = (p.big ? 8 : 5.5) * flicker;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, glowR);
      glow.addColorStop(0, `rgba(160,255,240,${0.5 * flicker * contentAlpha})`);
      glow.addColorStop(1, 'rgba(34,211,197,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, glowR, 0, Math.PI * 2);
      ctx.fill();

      const coreColor = flicker > 0.92 ? '220,255,250' : '34,211,197';
      ctx.strokeStyle = `rgba(${coreColor},${flicker * contentAlpha})`;
      ctx.lineWidth = p.big ? 1.6 : 1.1;
      ctx.beginPath();
      ctx.arc(x, y, (p.big ? 1.5 : 1.05) * (0.85 + flicker * 0.3), 0, Math.PI * 2);
      ctx.stroke();

      if (Math.random() < 0.4) {
        const sparks = 1 + Math.floor(Math.random() * 2);
        for (let i = 0; i < sparks; i++) {
          const angle = Math.random() * Math.PI * 2;
          const len = 2.2 + Math.random() * 3.8;
          const midAngle = angle + (Math.random() - 0.5) * 1.2;
          const midLen = len * 0.5;
          ctx.strokeStyle = `rgba(200,255,245,${0.6 * flicker * contentAlpha})`;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + Math.cos(midAngle) * midLen, y + Math.sin(midAngle) * midLen);
          ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
          ctx.stroke();
        }
      }
    });

    ctx.font = '10px monospace';
    labels.forEach((l) => {
      const alpha = Math.max(0, l.life) * 0.6 * contentAlphaAt(l.x);
      ctx.fillStyle = `rgba(180,190,230,${alpha})`;
      ctx.fillText(l.text, l.x + 8, l.y - 10);
    });
  }

  return { resize, setMouse, clearMouse, setScroll, setMode, step, draw };
}
