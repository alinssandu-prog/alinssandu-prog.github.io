import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

// ---------------------------------------------------------------------------
// Palette — dark base, cinematic contrast. Warm accent reserved for outcome.
// ---------------------------------------------------------------------------
const C_VIOLET = new THREE.Color(0x8c6bff);
const C_INDIGO = new THREE.Color(0x5a4bdc);
const C_CYAN = new THREE.Color(0x33e6d6);
const C_ACTIVE = new THREE.Color(0x9fe3ff);
const C_WARM = new THREE.Color(0xffcf9e);
const C_WHITE = new THREE.Color(0xffffff);
const RIBBON_PALETTE = [C_VIOLET, C_INDIGO, C_CYAN, C_ACTIVE, C_VIOLET, C_CYAN];

const TIER_CONFIG = {
  desktop: { ribbons: 6, ptsPerRibbon: 70, particles: 1100 },
  tablet: { ribbons: 4, ptsPerRibbon: 50, particles: 550 },
  mobile: { ribbons: 3, ptsPerRibbon: 34, particles: 220 },
};

const MODE_CONFIG = {
  idle: { energy: 1, eventMul: 1, converge: 0 },
  projects: { energy: 1.35, eventMul: 1.6, converge: 0 },
  experience: { energy: 1.1, eventMul: 0.6, converge: 0 },
  skills: { energy: 1.2, eventMul: 1.3, converge: 0 },
  contact: { energy: 0.55, eventMul: 0.2, converge: 1 },
};

const LABELS = ['intent.detected', 'context.loaded', 'agent.reasoning', 'tool.called', 'response.generated'];
const MAX_LABELS = 2;

function pickTier(width, cores) {
  if (width < 640) return 'mobile';
  if (width < 1100 || cores <= 4) return 'tablet';
  return 'desktop';
}

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// ---------------------------------------------------------------------------
// Shared point shader — soft radial glow, additive, content-column dimming.
// ---------------------------------------------------------------------------
const POINT_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aAlpha;
  varying vec3 vColor;
  varying float vAlpha;
  uniform float uPixelRatio;

  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPixelRatio * (600.0 / -mvPosition.z);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const POINT_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  uniform vec2 uResolution;
  uniform float uContentHalf;
  uniform float uContentDim;

  void main() {
    vec2 uv = gl_PointCoord.xy - vec2(0.5);
    float d = length(uv) * 2.0;
    float core = smoothstep(0.5, 0.0, d);
    float halo = smoothstep(1.0, 0.0, d) * 0.55;

    float distFromCenter = abs(gl_FragCoord.x - uResolution.x * 0.5);
    float contentFactor = mix(uContentDim, 1.0, step(uContentHalf, distFromCenter));

    float alpha = (core + halo) * vAlpha * contentFactor;
    if (alpha <= 0.002) discard;
    gl_FragColor = vec4(vColor, alpha);
  }
`;

function makeGlowMaterial(pixelRatio) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPixelRatio: { value: pixelRatio },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uContentHalf: { value: 460 },
      uContentDim: { value: 0.55 },
    },
    vertexShader: POINT_VERTEX,
    fragmentShader: POINT_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

// ---------------------------------------------------------------------------
// Atmosphere plane — large soft drifting glow + cursor ripple.
// ---------------------------------------------------------------------------
const ATMO_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ATMO_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uEnergy;
  uniform vec2 uMouse;
  uniform float uMouseActive;
  uniform float uRippleT;

  float blob(vec2 uv, vec2 center, float radius) {
    return smoothstep(radius, 0.0, length(uv - center));
  }

  void main() {
    vec2 uv = vUv;
    float t = uTime;

    vec2 c1 = vec2(0.22 + sin(t * 0.05) * 0.09, 0.4 + cos(t * 0.04) * 0.08);
    vec2 c2 = vec2(0.8 + cos(t * 0.045) * 0.08, 0.55 + sin(t * 0.055) * 0.09);
    vec2 c3 = vec2(0.5 + sin(t * 0.02) * 0.15, 0.75 + cos(t * 0.03) * 0.1);

    float g1 = blob(uv, c1, 0.85) * 0.4;
    float g2 = blob(uv, c2, 0.82) * 0.38;
    float g3 = blob(uv, c3, 0.95) * 0.26;

    vec3 colorA = vec3(0.30, 0.18, 0.55);
    vec3 colorB = vec3(0.05, 0.35, 0.38);
    vec3 colorC = vec3(0.14, 0.1, 0.3);

    // Constant faint base wash so no region of the plane ever falls to
    // fully-transparent black between the blob highlights.
    vec3 baseColor = vec3(0.05, 0.045, 0.09);
    float baseAlpha = 0.28;

    vec3 color = (baseColor + colorA * g1 + colorB * g2 + colorC * g3) * uEnergy;
    float alpha = clamp((baseAlpha + g1 + g2 + g3) * uEnergy, 0.0, 0.95);

    if (uMouseActive > 0.5) {
      float d = length(uv - uMouse);
      float ring = smoothstep(0.02, 0.0, abs(d - uRippleT * 0.5)) * (1.0 - uRippleT);
      color += vec3(0.5, 0.9, 0.85) * ring * 0.5;
      alpha += ring * 0.4;
    }

    gl_FragColor = vec4(color, alpha);
  }
`;

// ---------------------------------------------------------------------------
export function createConversationalFlow({ width, height, canvas }) {
  let w = width;
  let h = height;
  let tier = pickTier(w, navigator.hardwareConcurrency || 8);
  let cfg = TIER_CONFIG[tier];

  const startTime = performance.now();
  const mouse = { x: -9999, y: -9999, active: false };
  let scrollY = 0;
  let prevScrollY = 0;
  let burstEnergy = 0;

  let modeTarget = MODE_CONFIG.idle;
  const current = { energy: 1, eventMul: 1, converge: 0 };

  function setMode(mode) {
    modeTarget = MODE_CONFIG[mode] || MODE_CONFIG.idle;
  }

  const BG_COLOR = 0x05060d;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG_COLOR);

  const camera = new THREE.PerspectiveCamera(55, w / h, 1, 4000);
  camera.position.z = 700;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setClearColor(BG_COLOR, 1);
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(w, h);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 1.1, 0.8, 0.18);
  composer.addPass(bloomPass);
  composer.setSize(w, h);

  const group = new THREE.Group();
  scene.add(group);

  // -- Atmosphere -----------------------------------------------------------
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uEnergy: { value: 1 },
      uMouse: { value: new THREE.Vector2(0.5, 0.5) },
      uMouseActive: { value: 0 },
      uRippleT: { value: 1 },
    },
    vertexShader: ATMO_VERTEX,
    fragmentShader: ATMO_FRAGMENT,
    transparent: true,
    depthWrite: false,
  });
  const atmoMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), atmoMat);
  atmoMesh.position.z = -900;
  atmoMesh.frustumCulled = false;
  scene.add(atmoMesh);

  function fitAtmosphere() {
    const vFov = (camera.fov * Math.PI) / 180;
    const dist = camera.position.z - atmoMesh.position.z;
    // Oversized on purpose: camera parallax shifts laterally while still
    // looking at the origin, so the plane must comfortably outsize the
    // frustum at every point or its edge (and bare scene background) shows.
    const visH = 2 * Math.tan(vFov / 2) * dist * 1.8;
    atmoMesh.scale.set(visH * camera.aspect, visH, 1);
  }

  function visibleExtents() {
    const vFov = (camera.fov * Math.PI) / 180;
    const visibleHeight = 2 * Math.tan(vFov / 2) * camera.position.z;
    return { visibleWidth: visibleHeight * camera.aspect, visibleHeight };
  }

  // -- Ribbons (dense point-trails forming flowing light streams) ----------
  let ribbons = [];
  let ribbonGeom, ribbonMat, ribbonPointsObj;
  let ribbonPointCount = 0;

  // -- Particles (fine, flow-following) -------------------------------------
  let particles = [];
  let particleGeom, particleMat, particlePointsObj;

  // -- Structural anchors (5% weight: understanding/reasoning/tools/outcome)
  let anchors = [];
  let anchorGeom, anchorMat, anchorPointsObj;

  function buildRibbons(visibleWidth, visibleHeight) {
    ribbons = [];
    const count = cfg.ribbons;
    for (let i = 0; i < count; i++) {
      const depthBand = i === 0 ? 'far' : i === count - 1 ? 'near' : 'mid';
      ribbons.push({
        depthBand,
        baseY: (Math.random() - 0.5) * visibleHeight * 0.7,
        baseYTarget: null,
        baseZ: depthBand === 'far' ? -260 - Math.random() * 120 : depthBand === 'near' ? 120 + Math.random() * 60 : (Math.random() - 0.5) * 100,
        ampY: visibleHeight * (0.045 + Math.random() * 0.05),
        ampTurb: visibleHeight * 0.022,
        freq: 0.9 + Math.random() * 0.9,
        speed: 0.07 + Math.random() * 0.09,
        phase: Math.random() * Math.PI * 2,
        seed: Math.random() * 1000,
        color: RIBBON_PALETTE[i % RIBBON_PALETTE.length],
        isOutcome: i === count - 1,
        startX: -visibleWidth * 0.55,
        spanX: visibleWidth * 1.1,
        eventBoost: 0,
        waveformT: 0,
        revealAt: i * 380,
      });
    }
  }

  function buildAnchors(visibleWidth, visibleHeight) {
    anchors = [
      { x: -visibleWidth * 0.32, y: visibleHeight * 0.12, z: -30, kind: 'understanding', flash: 0 },
      { x: 0, y: -visibleHeight * 0.08, z: 0, kind: 'reasoning', flash: 0 },
      { x: visibleWidth * 0.5, y: 0, z: 30, kind: 'outcome', flash: 0 },
    ];
    const toolCount = 4;
    for (let i = 0; i < toolCount; i++) {
      const a = (i / toolCount) * Math.PI * 2;
      anchors.push({
        x: visibleWidth * 0.15 + Math.cos(a) * visibleWidth * 0.24,
        y: Math.sin(a) * visibleHeight * 0.42,
        z: (Math.random() - 0.5) * 100,
        kind: 'tool',
        flash: 0,
      });
    }
  }

  function buildParticles(visibleWidth, visibleHeight) {
    particles = [];
    for (let i = 0; i < cfg.particles; i++) {
      particles.push({
        x: (Math.random() - 0.5) * visibleWidth * 1.2,
        y: (Math.random() - 0.5) * visibleHeight,
        z: (Math.random() - 0.5) * 400,
        vx: 0,
        vy: 0,
        seed: Math.random() * 1000,
        life: Math.random(),
        speed: 0.4 + Math.random() * 0.8,
      });
    }
  }

  function build() {
    group.clear();
    const { visibleWidth, visibleHeight } = visibleExtents();
    fitAtmosphere();

    buildRibbons(visibleWidth, visibleHeight);
    buildAnchors(visibleWidth, visibleHeight);
    buildParticles(visibleWidth, visibleHeight);

    ribbonPointCount = cfg.ribbons * cfg.ptsPerRibbon;
    const rPos = new Float32Array(ribbonPointCount * 3);
    const rColor = new Float32Array(ribbonPointCount * 3);
    const rSize = new Float32Array(ribbonPointCount).fill(3);
    const rAlpha = new Float32Array(ribbonPointCount).fill(0);
    ribbonGeom = new THREE.BufferGeometry();
    ribbonGeom.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
    ribbonGeom.setAttribute('aColor', new THREE.BufferAttribute(rColor, 3));
    ribbonGeom.setAttribute('aSize', new THREE.BufferAttribute(rSize, 1));
    ribbonGeom.setAttribute('aAlpha', new THREE.BufferAttribute(rAlpha, 1));
    ribbonMat = makeGlowMaterial(pixelRatio);
    ribbonPointsObj = new THREE.Points(ribbonGeom, ribbonMat);
    ribbonPointsObj.frustumCulled = false;
    group.add(ribbonPointsObj);

    const pCount = particles.length;
    const pPos = new Float32Array(pCount * 3);
    const pColor = new Float32Array(pCount * 3);
    const pSize = new Float32Array(pCount).fill(1.6);
    const pAlpha = new Float32Array(pCount).fill(0);
    particleGeom = new THREE.BufferGeometry();
    particleGeom.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    particleGeom.setAttribute('aColor', new THREE.BufferAttribute(pColor, 3));
    particleGeom.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
    particleGeom.setAttribute('aAlpha', new THREE.BufferAttribute(pAlpha, 1));
    particleMat = makeGlowMaterial(pixelRatio);
    particlePointsObj = new THREE.Points(particleGeom, particleMat);
    particlePointsObj.frustumCulled = false;
    group.add(particlePointsObj);

    const aCount = anchors.length;
    const aPos = new Float32Array(aCount * 3);
    const aColor = new Float32Array(aCount * 3);
    const aSize = new Float32Array(aCount).fill(4);
    const aAlpha = new Float32Array(aCount).fill(0.25);
    anchorGeom = new THREE.BufferGeometry();
    anchorGeom.setAttribute('position', new THREE.BufferAttribute(aPos, 3));
    anchorGeom.setAttribute('aColor', new THREE.BufferAttribute(aColor, 3));
    anchorGeom.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
    anchorGeom.setAttribute('aAlpha', new THREE.BufferAttribute(aAlpha, 1));
    anchorMat = makeGlowMaterial(pixelRatio);
    anchorPointsObj = new THREE.Points(anchorGeom, anchorMat);
    anchorPointsObj.frustumCulled = false;
    group.add(anchorPointsObj);

    applyResolution();
  }

  function applyResolution() {
    const res = new THREE.Vector2(w * pixelRatio, h * pixelRatio);
    ribbonMat.uniforms.uResolution.value.copy(res);
    particleMat.uniforms.uResolution.value.copy(res);
    anchorMat.uniforms.uResolution.value.copy(res);
  }

  build();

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

  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const worldMouse = new THREE.Vector3();
  let mouseWorldActive = false;
  const tmpColor = new THREE.Color();

  let labelQueue = [];
  function queueLabel(x, y, z) {
    if (labelQueue.length >= MAX_LABELS) return;
    if (Math.random() > 0.5) return;
    labelQueue.push({ text: LABELS[Math.floor(Math.random() * LABELS.length)], x, y, z, life: 1 });
  }

  let nextEventAt = 6000 + Math.random() * 4000;
  let nextWaveformAt = 9000 + Math.random() * 6000;

  let lastT = null;

  function step(now) {
    const elapsed = now - startTime;
    const dt = lastT ? Math.min(now - lastT, 48) : 16;
    lastT = now;

    current.energy += (modeTarget.energy - current.energy) * 0.015;
    current.eventMul += (modeTarget.eventMul - current.eventMul) * 0.015;
    current.converge += (modeTarget.converge - current.converge) * 0.015;

    const bootT = Math.min(1, elapsed / 4000);
    const t = elapsed * 0.001;

    // Scroll velocity -> burst energy
    const scrollDelta = scrollY - prevScrollY;
    prevScrollY = scrollY;
    burstEnergy += Math.min(0.6, Math.abs(scrollDelta) * 0.01);
    burstEnergy *= 0.92;

    // Intelligence events: brief multi-ribbon turbulence/brightness spike
    if (elapsed > nextEventAt) {
      const spikes = 2 + Math.floor(Math.random() * 3);
      for (let k = 0; k < spikes; k++) {
        const r = ribbons[Math.floor(Math.random() * ribbons.length)];
        if (r) r.eventBoost = 1;
      }
      nextEventAt = elapsed + (8000 + Math.random() * 12000) / Math.max(0.15, current.eventMul);
    }
    if (elapsed > nextWaveformAt) {
      const r = ribbons[Math.floor(Math.random() * ribbons.length)];
      if (r) r.waveformT = 1;
      nextWaveformAt = elapsed + 9000 + Math.random() * 7000;
    }
    ribbons.forEach((r) => {
      r.eventBoost *= 0.985;
      r.waveformT *= 0.99;
    });

    // Atmosphere
    atmoMat.uniforms.uTime.value = t;
    atmoMat.uniforms.uEnergy.value = current.energy * (0.7 + bootT * 0.3);
    if (mouse.active) {
      atmoMat.uniforms.uMouse.value.set(mouse.x / w, 1 - mouse.y / h);
      atmoMat.uniforms.uMouseActive.value = 1;
      atmoMat.uniforms.uRippleT.value = (atmoMat.uniforms.uRippleT.value + dt * 0.0009) % 1;
    } else {
      atmoMat.uniforms.uMouseActive.value = 0;
    }

    // Whole-field cinematic sway
    group.rotation.y = Math.sin(elapsed * 0.00004) * 0.05;

    // Cursor -> world plane + camera parallax
    if (mouse.active) {
      ndc.set((mouse.x / w) * 2 - 1, -(mouse.y / h) * 2 + 1);
      camera.position.x += (ndc.x * 35 - camera.position.x) * 0.03;
      camera.position.y += (ndc.y * 24 - camera.position.y) * 0.03;
      camera.lookAt(0, 0, 0);
      raycaster.setFromCamera(ndc, camera);
      mouseWorldActive = raycaster.ray.intersectPlane(groundPlane, worldMouse) !== null;
    } else {
      camera.position.x += (0 - camera.position.x) * 0.02;
      camera.position.y += (0 - camera.position.y) * 0.02;
      camera.lookAt(0, 0, 0);
      mouseWorldActive = false;
    }

    const speedMul = current.energy * (1 + burstEnergy * 0.8);

    // -- Ribbons: write dense point-trail buffers --------------------------
    const rPos = ribbonGeom.attributes.position;
    const rColor = ribbonGeom.attributes.aColor;
    const rSize = ribbonGeom.attributes.aSize;
    const rAlpha = ribbonGeom.attributes.aAlpha;
    const N = cfg.ptsPerRibbon;

    ribbons.forEach((r, ri) => {
      const revealAlpha = smoothstep(r.revealAt, r.revealAt + 900, elapsed);
      const convergeY = r.isOutcome ? r.baseY : r.baseY * (1 - current.converge) ;
      for (let j = 0; j < N; j++) {
        const idx = ri * N + j;
        const xNorm = j / (N - 1);
        const x = r.startX + xNorm * r.spanX;
        const chaos = 1 - smoothstep(0.15, 0.85, xNorm);

        const wave = Math.sin(xNorm * r.freq + t * r.speed * speedMul + r.phase) * r.ampY;
        const turb =
          (Math.sin(xNorm * 7.3 + t * 0.9 * speedMul + r.seed) +
            Math.sin(xNorm * 13.1 - t * 0.6 * speedMul + r.seed * 1.7) * 0.6) *
          chaos *
          r.ampTurb *
          (1 + r.eventBoost * 1.4);

        let waveform = 0;
        if (r.waveformT > 0.01) {
          waveform =
            (Math.sin(xNorm * 40.0 + t * 4.0 + r.seed) * 0.6 +
              Math.sin(xNorm * 70.0 - t * 3.0 + r.seed) * 0.4) *
            r.ampY *
            0.5 *
            r.waveformT;
        }

        let y = convergeY + wave + turb + waveform;
        let z = r.baseZ + Math.sin(xNorm * 3.0 + t * 0.3 + r.seed) * 20;

        if (r.depthBand !== 'far' && mouseWorldActive) {
          const dx = worldMouse.x - x;
          const dy = worldMouse.y - y;
          const d2 = dx * dx + dy * dy;
          const infl = Math.exp(-d2 / 26000) * (r.depthBand === 'near' ? 1.7 : 1.0) * 60;
          y += (dy / (Math.sqrt(d2) || 1)) * infl * 0.5;
        }

        rPos.array[idx * 3] = x;
        rPos.array[idx * 3 + 1] = y;
        rPos.array[idx * 3 + 2] = z;

        tmpColor.copy(r.color);
        if (r.isOutcome && xNorm > 0.8) {
          tmpColor.lerp(C_WARM, smoothstep(0.8, 1.0, xNorm) * 0.85);
        }
        tmpColor.lerp(C_WHITE, r.eventBoost * 0.3);
        rColor.array[idx * 3] = tmpColor.r;
        rColor.array[idx * 3 + 1] = tmpColor.g;
        rColor.array[idx * 3 + 2] = tmpColor.b;

        const depthAlpha = r.depthBand === 'far' ? 0.22 : r.depthBand === 'near' ? 0.7 : 0.48;
        const clarityBrightness = 0.4 + smoothstep(0.1, 0.7, xNorm) * 0.75;
        const jitterAlpha = chaos > 0.3 ? 0.6 + Math.random() * 0.4 : 1;
        rAlpha.array[idx] = depthAlpha * clarityBrightness * jitterAlpha * revealAlpha * (0.45 + r.eventBoost * 0.6) * current.energy;

        const depthSize = r.depthBand === 'far' ? 2.2 : r.depthBand === 'near' ? 4.2 : 3.1;
        rSize.array[idx] = depthSize * (1 + r.eventBoost * 0.5) * (0.7 + clarityBrightness * 0.5);
      }
    });
    rPos.needsUpdate = true;
    rColor.needsUpdate = true;
    rSize.needsUpdate = true;
    rAlpha.needsUpdate = true;

    // -- Particles: flow-following fine texture ------------------------------
    const { visibleWidth, visibleHeight } = visibleExtents();
    const pPos = particleGeom.attributes.position;
    const pColor = particleGeom.attributes.aColor;
    const pAlpha = particleGeom.attributes.aAlpha;

    particles.forEach((p, i) => {
      p.life += dt * 0.00025 * p.speed;
      if (p.life > 1) {
        p.life = 0;
        p.x = -visibleWidth * 0.6 + Math.random() * 40;
        p.y = (Math.random() - 0.5) * visibleHeight;
      }

      let nearestRibbon = null;
      let nearestDist = Infinity;
      for (let ri = 0; ri < ribbons.length; ri++) {
        const r = ribbons[ri];
        if (r.depthBand === 'far') continue;
        const d = Math.abs(r.baseY - p.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearestRibbon = r;
        }
      }

      let targetVX = 0.4 * speedMul;
      let targetVY = 0;
      if (nearestRibbon && nearestDist < visibleHeight * 0.25) {
        const xNorm = Math.min(1, Math.max(0, (p.x - nearestRibbon.startX) / nearestRibbon.spanX));
        const slope =
          Math.cos(xNorm * nearestRibbon.freq + t * nearestRibbon.speed * speedMul + nearestRibbon.phase) *
          nearestRibbon.ampY *
          (nearestRibbon.freq / nearestRibbon.spanX);
        targetVY = slope * 40;
        targetVX = 0.55 * speedMul;
      }

      if (mouseWorldActive) {
        const dx = worldMouse.x - p.x;
        const dy = worldMouse.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d < 140) {
          const pull = (1 - d / 140) * 0.02;
          p.vx += dx * pull;
          p.vy += dy * pull;
        }
      }

      p.vx += (targetVX - p.vx) * 0.04;
      p.vy += (targetVY - p.vy) * 0.04;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.x += p.vx * dt * 0.06;
      p.y += p.vy * dt * 0.06;

      if (p.x > visibleWidth * 0.65) {
        p.life = 1;
      }

      pPos.array[i * 3] = p.x;
      pPos.array[i * 3 + 1] = p.y;
      pPos.array[i * 3 + 2] = p.z;

      const clarity = smoothstep(-visibleWidth * 0.3, visibleWidth * 0.3, p.x);
      tmpColor.copy(C_VIOLET).lerp(C_CYAN, clarity);
      pColor.array[i * 3] = tmpColor.r;
      pColor.array[i * 3 + 1] = tmpColor.g;
      pColor.array[i * 3 + 2] = tmpColor.b;

      const fadeIn = Math.min(1, p.life * 6);
      const fadeOut = Math.min(1, (1 - p.life) * 6);
      pAlpha.array[i] = Math.min(fadeIn, fadeOut) * 0.45 * current.energy * bootT;
    });
    pPos.needsUpdate = true;
    pColor.needsUpdate = true;
    pAlpha.needsUpdate = true;

    // -- Anchors: subtle structural punctuation -------------------------------
    anchors.forEach((a) => { a.flash *= 0.92; });
    if (Math.random() < 0.01 * current.energy) {
      const a = anchors[Math.floor(Math.random() * anchors.length)];
      a.flash = 1;
      queueLabel(a.x, a.y, a.z);
    }
    const aPos = anchorGeom.attributes.position;
    const aColorAttr = anchorGeom.attributes.aColor;
    const aSizeAttr = anchorGeom.attributes.aSize;
    const aAlphaAttr = anchorGeom.attributes.aAlpha;
    anchors.forEach((a, i) => {
      aPos.array[i * 3] = a.x;
      aPos.array[i * 3 + 1] = a.y;
      aPos.array[i * 3 + 2] = a.z;
      const c = a.kind === 'outcome' ? C_WARM : a.kind === 'tool' ? C_CYAN : C_ACTIVE;
      aColorAttr.array[i * 3] = c.r;
      aColorAttr.array[i * 3 + 1] = c.g;
      aColorAttr.array[i * 3 + 2] = c.b;
      aSizeAttr.array[i] = 3.5 + a.flash * 4;
      aAlphaAttr.array[i] = (0.18 + a.flash * 0.7) * current.energy;
    });
    aPos.needsUpdate = true;
    aColorAttr.needsUpdate = true;
    aSizeAttr.needsUpdate = true;
    aAlphaAttr.needsUpdate = true;

    labelQueue.forEach((l) => { l.life -= dt / 1300; });
    labelQueue = labelQueue.filter((l) => l.life > 0);
  }

  function render() {
    composer.render();
  }

  const projVec = new THREE.Vector3();
  function getLabels() {
    return labelQueue.map((l) => {
      group.updateMatrixWorld();
      projVec.set(l.x, l.y, l.z).applyMatrix4(group.matrixWorld).project(camera);
      return {
        text: l.text,
        life: l.life,
        x: (projVec.x * 0.5 + 0.5) * w,
        y: (-projVec.y * 0.5 + 0.5) * h,
      };
    });
  }

  return { resize, setMouse, clearMouse, setScroll, setMode, getLabels, step, render };
}
