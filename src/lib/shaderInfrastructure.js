import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const COLUMN_TYPES = [
  ['TRIGGER', 'WEBHOOK'],
  ['AGENT', 'AI'],
  ['LOGIC'],
  ['API'],
  ['DATABASE'],
  ['AUTOMATION'],
  ['OUTPUT'],
];

const SIZES = {
  TRIGGER: 9.5,
  WEBHOOK: 8,
  AGENT: 12,
  AI: 13.5,
  LOGIC: 9.5,
  API: 10,
  DATABASE: 10.5,
  AUTOMATION: 11.5,
  OUTPUT: 12,
};

const BASE = new THREE.Color(0x8c7dff);
const SIGNAL = new THREE.Color(0x2fe6d1);
const HOT_WHITE = new THREE.Color(0xdff7f2);
const Z_DEPTH = 200;

const TIER_CONFIG = {
  desktop: { perColumn: 11, maxPackets: 20 },
  tablet: { perColumn: 6, maxPackets: 10 },
  mobile: { perColumn: 4, maxPackets: 6 },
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

const POINT_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aReveal;
  varying vec3 vColor;
  varying float vReveal;
  uniform float uPixelRatio;

  void main() {
    vColor = aColor;
    vReveal = aReveal;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPixelRatio * (600.0 / -mvPosition.z);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const POINT_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vReveal;
  uniform vec2 uResolution;
  uniform float uContentHalf;
  uniform float uContentDim;

  void main() {
    vec2 uv = gl_PointCoord.xy - vec2(0.5);
    float d = length(uv) * 2.0;
    float core = smoothstep(0.4, 0.0, d);
    float halo = smoothstep(1.0, 0.0, d) * 0.5;

    float distFromCenter = abs(gl_FragCoord.x - uResolution.x * 0.5);
    float contentFactor = mix(uContentDim, 1.0, step(uContentHalf, distFromCenter));

    float alpha = (core + halo) * vReveal * contentFactor;
    if (alpha <= 0.002) discard;
    gl_FragColor = vec4(vColor, alpha);
  }
`;

function makePointsMaterial(pixelRatio) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPixelRatio: { value: pixelRatio },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uContentHalf: { value: 460 },
      uContentDim: { value: 0.4 },
    },
    vertexShader: POINT_VERTEX,
    fragmentShader: POINT_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

export function createShaderInfrastructure({ width, height, canvas }) {
  let w = width;
  let h = height;
  let tier = pickTier(w, navigator.hardwareConcurrency || 8);
  let cfg = TIER_CONFIG[tier];

  const startTime = performance.now();
  const mouse = { x: -9999, y: -9999, active: false };
  let scrollY = 0;
  let scrollYSmooth = 0;

  let modeTarget = MODE_CONFIG.idle;
  const current = { spawnRate: modeTarget.spawnRate, converge: modeTarget.converge };
  let highlightTypes = modeTarget.highlightTypes;

  function setMode(mode) {
    modeTarget = MODE_CONFIG[mode] || MODE_CONFIG.idle;
    highlightTypes = modeTarget.highlightTypes;
  }

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0c18);
  scene.fog = new THREE.FogExp2(0x0a0c18, 0.0009);

  const camera = new THREE.PerspectiveCamera(55, w / h, 1, 4000);
  camera.position.z = 700;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setClearColor(0x0a0c18, 1);
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(w, h);

  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 1.75, 0.7, 0.06);
  composer.addPass(bloomPass);
  composer.setSize(w, h);

  const group = new THREE.Group();
  scene.add(group);

  let nodes = [];
  let edgeList = [];
  let packets = [];
  let typeCounters = {};
  let nextHeartbeat = 1500;

  let pointsGeom, pointsMat, pointCloud;
  let lineGeom, lineMat, lineSegments;
  let pulseGeom, pulseMat, pulsePoints;
  const MAX_PULSES = 40;

  function nextNodeId(type) {
    typeCounters[type] = (typeCounters[type] || 0) + 1;
    return `${type}_${typeCounters[type]}`;
  }

  function visibleExtents() {
    const vFov = (camera.fov * Math.PI) / 180;
    const visibleHeight = 2 * Math.tan(vFov / 2) * camera.position.z;
    const visibleWidth = visibleHeight * camera.aspect;
    return { visibleWidth, visibleHeight };
  }

  function build() {
    group.clear();
    nodes = [];
    edgeList = [];
    packets = [];
    typeCounters = {};

    const { visibleWidth, visibleHeight } = visibleExtents();
    const columns = COLUMN_TYPES.length;
    const usableW = visibleWidth * 0.82;
    const usableH = visibleHeight * 0.72;
    const colGap = usableW / (columns - 1 || 1);
    const startX = -usableW / 2;

    const nodesByColumn = [];
    for (let c = 0; c < columns; c++) {
      const types = COLUMN_TYPES[c];
      const count = cfg.perColumn;
      const colNodes = [];
      for (let i = 0; i < count; i++) {
        const type = types[Math.floor(Math.random() * types.length)];
        const baseX = startX + c * colGap + (Math.random() - 0.5) * colGap * 0.3;
        const baseY = ((i + 0.5) / count) * usableH - usableH / 2 + (Math.random() - 0.5) * (usableH / count) * 0.5;
        const baseZ = (Math.random() - 0.5) * Z_DEPTH;
        const node = {
          id: nextNodeId(type),
          type,
          col: c,
          baseX,
          baseY,
          baseZ,
          x: baseX,
          y: baseY,
          z: baseZ,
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
          edgeList.push({ aId: a.id, bId: b.id });
        });
      });
    }

    // points (nodes)
    const positions = new Float32Array(nodes.length * 3);
    const colors = new Float32Array(nodes.length * 3);
    const sizes = new Float32Array(nodes.length);
    const reveals = new Float32Array(nodes.length);
    nodes.forEach((n, i) => {
      positions[i * 3] = n.x;
      positions[i * 3 + 1] = n.y;
      positions[i * 3 + 2] = n.z;
      colors[i * 3] = BASE.r;
      colors[i * 3 + 1] = BASE.g;
      colors[i * 3 + 2] = BASE.b;
      sizes[i] = SIZES[n.type];
      reveals[i] = 0;
    });

    pointsGeom = new THREE.BufferGeometry();
    pointsGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    pointsGeom.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    pointsGeom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    pointsGeom.setAttribute('aReveal', new THREE.BufferAttribute(reveals, 1));
    pointsMat = makePointsMaterial(pixelRatio);
    pointsMat.uniforms.uResolution.value.set(w * pixelRatio, h * pixelRatio);
    pointCloud = new THREE.Points(pointsGeom, pointsMat);
    pointCloud.frustumCulled = false;
    group.add(pointCloud);

    // edges
    const edgePositions = new Float32Array(edgeList.length * 6);
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    edgeList.forEach((e, idx) => {
      const a = nodeMap.get(e.aId);
      const b = nodeMap.get(e.bId);
      edgePositions[idx * 6] = a.x;
      edgePositions[idx * 6 + 1] = a.y;
      edgePositions[idx * 6 + 2] = a.z;
      edgePositions[idx * 6 + 3] = b.x;
      edgePositions[idx * 6 + 4] = b.y;
      edgePositions[idx * 6 + 5] = b.z;
    });
    lineGeom = new THREE.BufferGeometry();
    lineGeom.setAttribute('position', new THREE.BufferAttribute(edgePositions, 3));
    lineMat = new THREE.LineBasicMaterial({
      color: 0x6f5cff,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
    });
    lineSegments = new THREE.LineSegments(lineGeom, lineMat);
    lineSegments.frustumCulled = false;
    group.add(lineSegments);

    // packets
    const pulsePositions = new Float32Array(MAX_PULSES * 3).fill(99999);
    const pulseColors = new Float32Array(MAX_PULSES * 3);
    const pulseSizes = new Float32Array(MAX_PULSES).fill(8);
    const pulseReveals = new Float32Array(MAX_PULSES).fill(1);
    for (let i = 0; i < MAX_PULSES; i++) {
      pulseColors[i * 3] = HOT_WHITE.r;
      pulseColors[i * 3 + 1] = HOT_WHITE.g;
      pulseColors[i * 3 + 2] = HOT_WHITE.b;
    }
    pulseGeom = new THREE.BufferGeometry();
    pulseGeom.setAttribute('position', new THREE.BufferAttribute(pulsePositions, 3));
    pulseGeom.setAttribute('aColor', new THREE.BufferAttribute(pulseColors, 3));
    pulseGeom.setAttribute('aSize', new THREE.BufferAttribute(pulseSizes, 1));
    pulseGeom.setAttribute('aReveal', new THREE.BufferAttribute(pulseReveals, 1));
    pulseMat = makePointsMaterial(pixelRatio);
    pulsePoints = new THREE.Points(pulseGeom, pulseMat);
    pulsePoints.frustumCulled = false;
    group.add(pulsePoints);
  }

  build();
  let nodeMap = new Map(nodes.map((n) => [n.id, n]));

  function forwardEdges(nodeId) {
    return edgeList.filter((e) => e.aId === nodeId);
  }

  function spawnFrom(start, big = false) {
    if (packets.length >= cfg.maxPackets) return false;
    const options = forwardEdges(start.id);
    if (!options.length) return false;
    const branchCount = big && options.length > 1 ? 2 : 1;
    [...options].sort(() => Math.random() - 0.5).slice(0, branchCount).forEach((edge) => {
      packets.push({ aId: edge.aId, bId: edge.bId, t: 0, speed: (big ? 0.9 : 0.6) + Math.random() * 0.4 });
    });
    start.activity = 1;
    return true;
  }

  function spawnPacket(big = false) {
    const starters = nodes.filter((n) => n.type === 'TRIGGER' || n.type === 'WEBHOOK');
    if (!starters.length) return;
    spawnFrom(starters[Math.floor(Math.random() * starters.length)], big);
  }

  function resize(nw, nh) {
    w = nw;
    h = nh;
    const newTier = pickTier(w, navigator.hardwareConcurrency || 8);
    if (newTier !== tier) {
      tier = newTier;
      cfg = TIER_CONFIG[tier];
    }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloomPass.setSize(w, h);
    build();
    nodeMap = new Map(nodes.map((n) => [n.id, n]));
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

  const raycaster = new THREE.Raycaster();
  raycaster.params.Points.threshold = 18;
  const ndc = new THREE.Vector2();
  const highlights = new Map();
  const tmpColor = new THREE.Color();
  const projVec = new THREE.Vector3();
  let hoveredIndex = -1;

  let lastT = null;

  function step(now) {
    const elapsed = now - startTime;
    const dt = lastT ? Math.min(now - lastT, 48) : 16;
    lastT = now;

    current.spawnRate += (modeTarget.spawnRate - current.spawnRate) * 0.01;
    current.converge += (modeTarget.converge - current.converge) * 0.015;

    if (elapsed > 2000 && elapsed > nextHeartbeat) {
      spawnPacket(true);
      nextHeartbeat = elapsed + 8000 + Math.random() * 7000;
    }
    if (elapsed > 2000 && Math.random() < current.spawnRate) spawnPacket(false);

    group.rotation.y = Math.sin(elapsed * 0.00006) * 0.22;

    scrollYSmooth += (scrollY - scrollYSmooth) * 0.06;
    const scrollShift = Math.max(-40, Math.min(40, scrollYSmooth * 0.02));

    if (mouse.active) {
      ndc.set((mouse.x / w) * 2 - 1, -(mouse.y / h) * 2 + 1);
      camera.position.x += (ndc.x * 70 - camera.position.x) * 0.03;
      camera.position.y += (ndc.y * 45 + scrollShift * -1 - camera.position.y) * 0.03;
      camera.lookAt(0, 0, 0);

      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObject(pointCloud);
      hits.forEach((hit) => highlights.set(hit.index, 1));
      hoveredIndex = hits.length ? hits[0].index : -1;
    } else {
      camera.position.x += (0 - camera.position.x) * 0.02;
      camera.position.y += (scrollShift * -1 - camera.position.y) * 0.02;
      camera.lookAt(0, 0, 0);
      hoveredIndex = -1;
    }

    const posAttr = pointsGeom.attributes.position;
    const colorAttr = pointsGeom.attributes.aColor;
    const revealAttr = pointsGeom.attributes.aReveal;

    nodes.forEach((n, i) => {
      const revealT = Math.min(1, Math.max(0, (elapsed - n.revealAt) / 550));
      n.revealAlpha = revealT * revealT * (3 - 2 * revealT);
      if (revealT > 0 && revealT < 1) {
        n.activity = Math.max(n.activity, Math.sin(revealT * Math.PI));
      }

      n.x = n.baseX + Math.sin(elapsed * 0.0004 * n.speed + n.phase) * 5;
      n.y = n.baseY + Math.cos(elapsed * 0.00035 * n.speed + n.phase) * 5;
      n.z = n.baseZ;

      if (current.converge > 0.001) {
        n.x += (0 - n.x) * current.converge * 0.1;
        n.y += (0 - n.y) * current.converge * 0.1;
      }

      const hover = highlights.get(i);
      if (hover) {
        n.activity = 1;
        highlights.delete(i);
      }
      n.activity *= 0.94;
      if (highlightTypes.includes(n.type)) {
        n.activity = Math.max(n.activity, 0.32);
      }

      posAttr.array[i * 3] = n.x;
      posAttr.array[i * 3 + 1] = n.y;
      posAttr.array[i * 3 + 2] = n.z;

      tmpColor.copy(BASE).lerp(SIGNAL, n.activity);
      colorAttr.array[i * 3] = tmpColor.r;
      colorAttr.array[i * 3 + 1] = tmpColor.g;
      colorAttr.array[i * 3 + 2] = tmpColor.b;

      revealAttr.array[i] = n.revealAlpha;
    });
    posAttr.needsUpdate = true;
    colorAttr.needsUpdate = true;
    revealAttr.needsUpdate = true;

    const linePosAttr = lineGeom.attributes.position;
    edgeList.forEach((e, idx) => {
      const a = nodeMap.get(e.aId);
      const b = nodeMap.get(e.bId);
      linePosAttr.array[idx * 6] = a.x;
      linePosAttr.array[idx * 6 + 1] = a.y;
      linePosAttr.array[idx * 6 + 2] = a.z;
      linePosAttr.array[idx * 6 + 3] = b.x;
      linePosAttr.array[idx * 6 + 4] = b.y;
      linePosAttr.array[idx * 6 + 5] = b.z;
    });
    linePosAttr.needsUpdate = true;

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
      const arrived = nodeMap.get(p.bId);
      if (!arrived) return;
      arrived.activity = 1;
      const options = forwardEdges(arrived.id);
      if (options.length) {
        const next = options[Math.floor(Math.random() * options.length)];
        packets.push({ aId: next.aId, bId: next.bId, t: 0, speed: p.speed });
      }
    });

    const pulsePos = pulseGeom.attributes.position;
    const pulseSizeAttr = pulseGeom.attributes.aSize;
    const pulseRevealAttr = pulseGeom.attributes.aReveal;
    for (let i = 0; i < MAX_PULSES; i++) {
      const p = packets[i];
      if (!p) {
        pulsePos.array[i * 3] = 99999;
        pulsePos.array[i * 3 + 1] = 99999;
        pulsePos.array[i * 3 + 2] = 99999;
        continue;
      }
      const a = nodeMap.get(p.aId);
      const b = nodeMap.get(p.bId);
      pulsePos.array[i * 3] = a.x + (b.x - a.x) * p.t;
      pulsePos.array[i * 3 + 1] = a.y + (b.y - a.y) * p.t;
      pulsePos.array[i * 3 + 2] = a.z + (b.z - a.z) * p.t;

      const flicker = 0.65 + Math.random() * 0.75;
      pulseSizeAttr.array[i] = 8 * flicker;
      pulseRevealAttr.array[i] = Math.min(1.3, flicker);
    }
    pulsePos.needsUpdate = true;
    pulseSizeAttr.needsUpdate = true;
    pulseRevealAttr.needsUpdate = true;
  }

  function render() {
    composer.render();
  }

  function getHover() {
    if (hoveredIndex < 0 || !nodes[hoveredIndex]) return null;
    const n = nodes[hoveredIndex];
    group.updateMatrixWorld();
    projVec.set(n.x, n.y, n.z).applyMatrix4(group.matrixWorld).project(camera);
    return {
      id: n.id,
      x: (projVec.x * 0.5 + 0.5) * w,
      y: (-projVec.y * 0.5 + 0.5) * h,
    };
  }

  return { resize, setMouse, clearMouse, setScroll, setMode, getHover, step, render };
}
