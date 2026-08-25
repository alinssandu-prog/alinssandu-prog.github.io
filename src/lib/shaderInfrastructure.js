import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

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

function angDist(a, b) {
  const d = Math.abs(a - b) % (Math.PI * 2);
  return d > Math.PI ? Math.PI * 2 - d : d;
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

  // Cinematic loop: close-up -> slow zoom-out while rotating -> fade to
  // black -> restart from a new facing angle on a different axis.
  const CYCLE_AXES = [
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(1, 0.4, 0).normalize(),
    new THREE.Vector3(0.25, 1, 0.18).normalize(),
  ];
  const FADE_IN = 2200;
  const HOLD = 11000;
  const FADE_OUT = 1800;
  const CYCLE_TOTAL = FADE_IN + HOLD + FADE_OUT;
  const CLOSE_Z = 260;
  const FAR_Z = 780;
  const ROT_SPEED = 0.00022;
  let cycleStart = 0;
  let cycleAxis = CYCLE_AXES[0];
  let cycleAngleOffset = Math.random() * Math.PI * 2;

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

  // Floating satellite shapes orbit independently of the head's own
  // cinematic tumble, so they stay in a separate, non-rotating group.
  const floaterGroup = new THREE.Group();
  scene.add(floaterGroup);
  let floaters = [];

  let nodes = [];
  let edgeList = [];
  let packets = [];
  let labels = [];
  let typeCounters = {};
  let nextHeartbeat = 1500;
  let meshGeometry = null;
  let pointsGeom, pointsMat, pointCloud;
  let lineGeom, lineMat, lineSegments;
  let pulseGeom, pulseMat, pulsePoints;
  let sparkGeom, sparkMat, sparkLineObj;
  let headWireMat, circuitMat;
  const MAX_PULSES = 40;
  const MAX_SPARK_SEGMENTS = 48;

  function addLabel(node) {
    if (labels.length >= cfg.maxLabels) return;
    if (Math.random() > 0.35) return;
    const template = LABEL_TEMPLATES[node.type];
    if (!template) return;
    const num = node.id.split('_')[1] || '00';
    labels.push({ text: template(num), node, life: 1 });
  }

  function nextNodeId(type) {
    typeCounters[type] = (typeCounters[type] || 0) + 1;
    return `${type}_${typeCounters[type]}`;
  }

  function visibleExtents() {
    // Uses a fixed reference distance (not the live, now-animated camera
    // z) so the head's world-space size stays consistent regardless of
    // where in the zoom cycle build() happens to run.
    const vFov = (camera.fov * Math.PI) / 180;
    const refZ = 700;
    const visibleHeight = 2 * Math.tan(vFov / 2) * refZ;
    const visibleWidth = visibleHeight * camera.aspect;
    return { visibleWidth, visibleHeight };
  }

  // Scan faces are a single continuous surface, but eye sockets and the
  // mouth interior fold sharply inward, so the triangles bridging rim to
  // cavity floor are far longer than the small, uniform triangles covering
  // the rest of the skin. Dropping any triangle whose longest edge is well
  // above the mesh's typical edge length strips those cavities (and any
  // stray cap/border geometry) without needing per-model eye/mouth
  // coordinates.
  function cavityFilteredIndex(positions, indices) {
    const triCount = indices.length / 3;
    const edgeLenSq = (a, b) => {
      const dx = positions[a * 3] - positions[b * 3];
      const dy = positions[a * 3 + 1] - positions[b * 3 + 1];
      const dz = positions[a * 3 + 2] - positions[b * 3 + 2];
      return dx * dx + dy * dy + dz * dz;
    };
    const maxEdgeSq = new Float64Array(triCount);
    for (let t = 0; t < triCount; t++) {
      const a = indices[t * 3];
      const b = indices[t * 3 + 1];
      const c = indices[t * 3 + 2];
      maxEdgeSq[t] = Math.max(edgeLenSq(a, b), edgeLenSq(b, c), edgeLenSq(c, a));
    }
    const sorted = Float64Array.from(maxEdgeSq).sort();
    const median = sorted[Math.floor(sorted.length / 2)] || 1;
    const threshold = median * 9; // (3x typical edge length), squared

    const keptIndices = [];
    const goodVerts = new Set();
    for (let t = 0; t < triCount; t++) {
      if (maxEdgeSq[t] > threshold) continue;
      const a = indices[t * 3];
      const b = indices[t * 3 + 1];
      const c = indices[t * 3 + 2];
      keptIndices.push(a, b, c);
      goodVerts.add(a);
      goodVerts.add(b);
      goodVerts.add(c);
    }
    return { keptIndices, goodVerts };
  }

  // Merge every mesh in the loaded head model into one indexed
  // BufferGeometry (with world transforms baked in) so the rest of the
  // scene can sample real surface vertices instead of a hand-tuned formula.
  function extractMergedGeometry(root) {
    const positions = [];
    const indices = [];
    let vertexOffset = 0;
    root.updateMatrixWorld(true);
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry || !obj.geometry.attributes.position) return;
      const geom = obj.geometry;
      const posAttr = geom.attributes.position;
      const v = new THREE.Vector3();
      for (let i = 0; i < posAttr.count; i++) {
        v.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
        v.applyMatrix4(obj.matrixWorld);
        positions.push(v.x, v.y, v.z);
      }
      if (geom.index) {
        for (let i = 0; i < geom.index.count; i++) indices.push(geom.index.array[i] + vertexOffset);
      } else {
        for (let i = 0; i < posAttr.count; i++) indices.push(i + vertexOffset);
      }
      vertexOffset += posAttr.count;
    });
    const { keptIndices, goodVerts } = cavityFilteredIndex(positions, indices);
    const positionAttr = new THREE.BufferAttribute(new Float32Array(positions), 3);

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', positionAttr);
    merged.setIndex(keptIndices);
    merged.userData.goodVerts = goodVerts;

    // The complete, unfiltered surface (correct front-face winding straight
    // from the source asset) used purely as an invisible depth occluder --
    // it blocks the far/interior side of the head (eye sockets, mouth
    // interior) from ever being visible, the way a solid head naturally
    // would, without having to guess at per-model cavity coordinates.
    const full = new THREE.BufferGeometry();
    full.setAttribute('position', positionAttr);
    full.setIndex(indices);
    merged.userData.fullGeometry = full;

    return merged;
  }

  function loadHeadModel(onReady) {
    const loader = new GLTFLoader();
    loader.load(
      `${import.meta.env.BASE_URL}models/LeePerrySmith.glb`,
      (gltf) => onReady(extractMergedGeometry(gltf.scene)),
      undefined,
      (err) => console.error('Head model failed to load:', err)
    );
  }

  function build() {
    group.clear();
    nodes = [];
    edgeList = [];
    packets = [];
    labels = [];
    typeCounters = {};

    const columns = COLUMN_TYPES.length;

    headWireMat = new THREE.LineBasicMaterial({
      color: 0x6f5cff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    });
    circuitMat = new THREE.LineBasicMaterial({
      color: 0x8fffe9,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    });
    if (meshGeometry) {
      const { visibleWidth, visibleHeight } = visibleExtents();
      const posAttr = meshGeometry.attributes.position;
      const vertexCount = posAttr.count;
      const box = new THREE.Box3().setFromBufferAttribute(posAttr);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const scale = (Math.min(visibleWidth, visibleHeight) * 0.85) / (size.y || 1);
      const toWorld = (i) => ({
        x: (posAttr.getX(i) - center.x) * scale,
        y: (posAttr.getY(i) - center.y) * scale,
        z: (posAttr.getZ(i) - center.z) * scale,
      });

      // Invisible solid occluder using the complete, unfiltered surface --
      // its backface-culled depth is what actually hides the eye-socket
      // and mouth interiors from any exterior viewing angle (a wireframe
      // alone can't do this, since GL_LINES ignores face culling). Drawn
      // a hair smaller than the wireframe so it sits just behind it and
      // doesn't z-fight the visible outer lines.
      const occluderMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.FrontSide });
      const occluderObj = new THREE.Mesh(meshGeometry.userData.fullGeometry, occluderMat);
      occluderObj.frustumCulled = false;
      occluderObj.renderOrder = -1;
      occluderObj.scale.setScalar(scale * 0.995);
      occluderObj.position.copy(center).multiplyScalar(-scale * 0.995);
      group.add(occluderObj);

      // Wireframe skull surface, straight from the real mesh topology --
      // a genuine connected silhouette rather than scattered points.
      const wireGeom = new THREE.WireframeGeometry(meshGeometry);
      const headWireObj = new THREE.LineSegments(wireGeom, headWireMat);
      headWireObj.frustumCulled = false;
      headWireObj.renderOrder = 0;
      headWireObj.scale.setScalar(scale);
      headWireObj.position.copy(center).multiplyScalar(-scale);
      group.add(headWireObj);

      const worldSize = size.clone().multiplyScalar(scale);
      const interiorCenterY = worldSize.y * 0.06;

      // Floating satellite shapes: small wireframe polyhedra drifting in
      // slow independent orbits around the head, same glowing-line
      // aesthetic as the skull/circuits.
      floaterGroup.clear();
      floaters = [];
      const headOuterR = Math.min(worldSize.x, worldSize.y, worldSize.z) * 0.5;
      const FLOATER_COLORS = [0x8c7dff, 0x2fe6d1, 0x8fffe9, 0xff9d7a];
      const FLOATER_SHAPES = [
        () => new THREE.BoxGeometry(1, 1, 1),
        () => new THREE.TetrahedronGeometry(1),
        () => new THREE.OctahedronGeometry(1),
        () => new THREE.IcosahedronGeometry(1, 0),
      ];
      for (let f = 0; f < 9; f++) {
        const shapeGeom = FLOATER_SHAPES[Math.floor(Math.random() * FLOATER_SHAPES.length)]();
        const shapeSize = headOuterR * (0.1 + Math.random() * 0.08);
        shapeGeom.scale(shapeSize, shapeSize, shapeSize);
        const mat = new THREE.LineBasicMaterial({
          color: FLOATER_COLORS[Math.floor(Math.random() * FLOATER_COLORS.length)],
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthTest: false,
        });
        const mesh = new THREE.LineSegments(new THREE.WireframeGeometry(shapeGeom), mat);
        mesh.frustumCulled = false;
        floaterGroup.add(mesh);
        floaters.push({
          mesh,
          mat,
          baseOpacity: 0.35 + Math.random() * 0.25,
          radius: headOuterR * (1.35 + Math.random() * 0.75),
          height: (Math.random() - 0.5) * worldSize.y * 0.9,
          angle0: Math.random() * Math.PI * 2,
          angularSpeed: (Math.random() < 0.5 ? -1 : 1) * (0.00006 + Math.random() * 0.00012),
          bobAmp: worldSize.y * (0.03 + Math.random() * 0.05),
          bobSpeed: 0.0006 + Math.random() * 0.0008,
          bobPhase: Math.random() * Math.PI * 2,
          spinAxis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
          spinSpeed: 0.0004 + Math.random() * 0.0008,
        });
      }

      // Circuit-trace patterns: greedy nearest-neighbour walks across a
      // protruding, mid-height band of the real surface (face/forehead),
      // evoking visible PCB traces under skin.
      const goodVerts = meshGeometry.userData.goodVerts;
      const candidateIdx = [];
      for (let i = 0; i < vertexCount; i++) {
        if (!goodVerts.has(i)) continue;
        const ly = posAttr.getY(i);
        const lz = posAttr.getZ(i);
        if (
          ly > box.min.y + size.y * 0.3 &&
          ly < box.min.y + size.y * 0.85 &&
          lz > box.min.z + size.z * 0.6
        ) {
          candidateIdx.push(i);
        }
      }
      const candidates = candidateIdx
        .sort(() => Math.random() - 0.5)
        .slice(0, 260)
        .map((i) => ({ x: posAttr.getX(i), y: posAttr.getY(i), z: posAttr.getZ(i), used: false }));

      const circuitVerts = [];
      const traceCount = Math.min(10, Math.floor(candidates.length / 6));
      for (let t = 0; t < traceCount; t++) {
        let cur = candidates.find((p) => !p.used);
        if (!cur) break;
        cur.used = true;
        const steps = 4 + Math.floor(Math.random() * 4);
        for (let s = 0; s < steps; s++) {
          let best = null;
          let bestDist = Infinity;
          candidates.forEach((p) => {
            if (p.used) return;
            const d = (p.x - cur.x) ** 2 + (p.y - cur.y) ** 2 + (p.z - cur.z) ** 2;
            if (d < bestDist) {
              bestDist = d;
              best = p;
            }
          });
          if (!best) break;
          circuitVerts.push(cur.x, cur.y, cur.z, best.x, best.y, best.z);
          best.used = true;
          cur = best;
        }
      }
      const circuitGeom = new THREE.BufferGeometry();
      circuitGeom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(circuitVerts), 3));
      const circuitObj = new THREE.LineSegments(circuitGeom, circuitMat);
      circuitObj.frustumCulled = false;
      circuitObj.scale.setScalar(scale);
      circuitObj.position.copy(center).multiplyScalar(-scale);
      group.add(circuitObj);

      // Sample real surface vertices for the pipeline nodes, grouped into
      // height bands (crown -> jaw) so the existing TRIGGER..OUTPUT column
      // logic sits on real anatomy instead of a hand-tuned formula.
      const totalNodes = columns * cfg.perColumn;
      const pool = Array.from(goodVerts);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const sampled = pool.slice(0, totalNodes).map(toWorld);
      sampled.sort((a, b) => b.y - a.y);

      const nodesByColumn = [];
      for (let c = 0; c < columns; c++) {
        const types = COLUMN_TYPES[c];
        const slice = sampled.slice(c * cfg.perColumn, (c + 1) * cfg.perColumn);
        const colNodes = slice.map((p) => {
          const type = types[Math.floor(Math.random() * types.length)];
          const phi = Math.atan2(p.z, p.x);
          const node = {
            id: nextNodeId(type),
            type,
            col: c,
            phi,
            baseX: p.x,
            baseY: p.y,
            baseZ: p.z,
            x: p.x,
            y: p.y,
            z: p.z,
            activity: 0,
            phase: Math.random() * Math.PI * 2,
            speed: 0.2 + Math.random() * 0.3,
            revealAt: 300 + c * 260 + Math.random() * 130,
            revealAlpha: 0,
          };
          nodes.push(node);
          return node;
        });
        nodesByColumn.push(colNodes);
      }

      for (let c = 0; c < columns - 1; c++) {
        const from = nodesByColumn[c];
        const to = nodesByColumn[c + 1];
        from.forEach((a) => {
          const sorted = [...to].sort(
            (p, q) => angDist(p.phi, a.phi) - angDist(q.phi, a.phi)
          );
          const linkCount = Math.random() < 0.3 ? 2 : 1;
          sorted.slice(0, linkCount).forEach((b) => {
            edgeList.push({ aId: a.id, bId: b.id });
          });
        });
      }

      // Interior "thought" nodes: floating in the empty space inside the
      // skull. Not part of the TRIGGER..OUTPUT pipeline (no edges), but
      // they share the node/label plumbing so they flicker with the same
      // ambient telemetry text as everything else.
      const interiorTypes = COLUMN_TYPES.flat();
      const cavityRMax = Math.min(worldSize.x, worldSize.y, worldSize.z) * 0.42;
      for (let k = 0; k < 14; k++) {
        const type = interiorTypes[Math.floor(Math.random() * interiorTypes.length)];
        const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
        const r = cavityRMax * (0.25 + Math.random() * 0.7);
        const x = dir.x * r;
        const y = dir.y * r * 0.8 + interiorCenterY;
        const z = dir.z * r;
        nodes.push({
          id: nextNodeId(type),
          type,
          col: -1,
          phi: Math.atan2(z, x),
          interior: true,
          baseX: x,
          baseY: y,
          baseZ: z,
          x,
          y,
          z,
          activity: 0,
          phase: Math.random() * Math.PI * 2,
          speed: 0.2 + Math.random() * 0.3,
          revealAt: 1200 + Math.random() * 600,
          revealAlpha: 0,
        });
      }

    } else {
      // Model still loading -- keep valid (empty) line objects so step()
      // has real materials to touch during the brief async load window.
      group.add(new THREE.LineSegments(new THREE.BufferGeometry(), headWireMat));
      group.add(new THREE.LineSegments(new THREE.BufferGeometry(), circuitMat));
      floaterGroup.clear();
      floaters = [];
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
    // Nodes (including the new interior "thought" nodes deep inside the
    // head) are a stylized overlay, not literal geometry -- keep them
    // visible regardless of the solid occluder used to hide the skull's
    // mouth/eye cavities.
    pointsMat.depthTest = false;
    pointCloud = new THREE.Points(pointsGeom, pointsMat);
    pointCloud.frustumCulled = false;
    pointCloud.renderOrder = 3;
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
    // Packets are a stylized "signal" effect, not literal geometry -- keep
    // them visible even on the far side of the (now depth-occluded) head
    // instead of having half of them vanish depending on rotation angle.
    pulseMat.depthTest = false;
    pulsePoints = new THREE.Points(pulseGeom, pulseMat);
    pulsePoints.frustumCulled = false;
    pulsePoints.renderOrder = 3;
    group.add(pulsePoints);

    // spark lines (electric flicker radiating from packets)
    const sparkPositions = new Float32Array(MAX_SPARK_SEGMENTS * 6).fill(99999);
    sparkGeom = new THREE.BufferGeometry();
    sparkGeom.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
    sparkMat = new THREE.LineBasicMaterial({
      color: 0xc8fff5,
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending,
      depthTest: false,
    });
    sparkLineObj = new THREE.LineSegments(sparkGeom, sparkMat);
    sparkLineObj.renderOrder = 3;
    sparkLineObj.frustumCulled = false;
    group.add(sparkLineObj);
  }

  build();
  let nodeMap = new Map(nodes.map((n) => [n.id, n]));

  loadHeadModel((geom) => {
    meshGeometry = geom;
    build();
    nodeMap = new Map(nodes.map((n) => [n.id, n]));
  });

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

    // Cinematic loop: zoom out + rotate while visible, fade to black,
    // then restart from a new facing angle on a different axis.
    let cycleT = elapsed - cycleStart;
    if (cycleT > CYCLE_TOTAL) {
      cycleStart = elapsed;
      cycleT = 0;
      cycleAxis = CYCLE_AXES[Math.floor(Math.random() * CYCLE_AXES.length)];
      cycleAngleOffset = Math.random() * Math.PI * 2;
    }

    const zoomT = Math.min(1, cycleT / (FADE_IN + HOLD));
    const zoomEase = zoomT * zoomT * (3 - 2 * zoomT);
    camera.position.z = CLOSE_Z + (FAR_Z - CLOSE_Z) * zoomEase;

    let sceneFade;
    if (cycleT < FADE_IN) {
      const t = cycleT / FADE_IN;
      sceneFade = t * t * (3 - 2 * t);
    } else if (cycleT > FADE_IN + HOLD) {
      const t = Math.max(0, 1 - (cycleT - FADE_IN - HOLD) / FADE_OUT);
      sceneFade = t * t * (3 - 2 * t);
    } else {
      sceneFade = 1;
    }

    group.quaternion.setFromAxisAngle(cycleAxis, cycleAngleOffset + cycleT * ROT_SPEED);

    headWireMat.opacity = sceneFade * 0.18;
    circuitMat.opacity = sceneFade * (0.22 + 0.1 * Math.sin(elapsed * 0.0012));
    lineMat.opacity = sceneFade * 0.14;
    sparkMat.opacity = sceneFade * 0.6;

    floaters.forEach((f) => {
      const angle = f.angle0 + elapsed * f.angularSpeed;
      const bob = Math.sin(elapsed * f.bobSpeed + f.bobPhase) * f.bobAmp;
      f.mesh.position.set(Math.cos(angle) * f.radius, f.height + bob, Math.sin(angle) * f.radius);
      f.mesh.rotateOnAxis(f.spinAxis, f.spinSpeed * dt);
      f.mat.opacity = sceneFade * f.baseOpacity;
    });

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

      revealAttr.array[i] = n.revealAlpha * sceneFade;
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
      addLabel(arrived);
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
      pulseRevealAttr.array[i] = Math.min(1.3, flicker) * sceneFade;
    }
    pulsePos.needsUpdate = true;
    pulseSizeAttr.needsUpdate = true;
    pulseRevealAttr.needsUpdate = true;

    // -- Spark lines: brief jagged flicker radiating from active packets ---
    const sparkPos = sparkGeom.attributes.position;
    let sparkSlot = 0;
    for (let i = 0; i < MAX_PULSES && sparkSlot < MAX_SPARK_SEGMENTS; i++) {
      const p = packets[i];
      if (!p || Math.random() > 0.4) continue;
      const x = pulsePos.array[i * 3];
      const y = pulsePos.array[i * 3 + 1];
      const z = pulsePos.array[i * 3 + 2];
      const sparkCount = 1 + Math.floor(Math.random() * 2);
      for (let s = 0; s < sparkCount && sparkSlot < MAX_SPARK_SEGMENTS; s++) {
        const angle = Math.random() * Math.PI * 2;
        const len = 3 + Math.random() * 5;
        const base = sparkSlot * 6;
        sparkPos.array[base] = x;
        sparkPos.array[base + 1] = y;
        sparkPos.array[base + 2] = z;
        sparkPos.array[base + 3] = x + Math.cos(angle) * len;
        sparkPos.array[base + 4] = y + Math.sin(angle) * len;
        sparkPos.array[base + 5] = z;
        sparkSlot++;
      }
    }
    for (; sparkSlot < MAX_SPARK_SEGMENTS; sparkSlot++) {
      const base = sparkSlot * 6;
      sparkPos.array[base] = 99999;
      sparkPos.array[base + 1] = 99999;
      sparkPos.array[base + 2] = 99999;
      sparkPos.array[base + 3] = 99999;
      sparkPos.array[base + 4] = 99999;
      sparkPos.array[base + 5] = 99999;
    }
    sparkPos.needsUpdate = true;

    // -- Interior "thought" nodes: periodic synaptic flicker ---------------
    // They carry no pipeline edges, so nothing ever "arrives" at them --
    // give them their own light-up-and-fade trigger instead.
    if (elapsed > 1500 && Math.random() < 0.02) {
      const interiorNodes = nodes.filter((n) => n.interior);
      if (interiorNodes.length) {
        const n = interiorNodes[Math.floor(Math.random() * interiorNodes.length)];
        n.activity = 1;
        addLabel(n);
      }
    }

    // -- Ambient telemetry labels: decay -------------------------------------
    labels.forEach((l) => { l.life -= dt / 1400; });
    labels = labels.filter((l) => l.life > 0);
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

  function getLabels() {
    group.updateMatrixWorld();
    return labels.map((l) => {
      projVec.set(l.node.x, l.node.y, l.node.z).applyMatrix4(group.matrixWorld).project(camera);
      return {
        text: l.text,
        life: l.life,
        x: (projVec.x * 0.5 + 0.5) * w,
        y: (-projVec.y * 0.5 + 0.5) * h,
      };
    });
  }

  return { resize, setMouse, clearMouse, setScroll, setMode, getHover, getLabels, step, render };
}
