import { useEffect, useRef } from 'react';
import * as THREE from 'three';

const POINT_COUNT = 260;
const VOLUME = 900;
const LINK_DIST = 130;
const MAX_PULSES = 28;
const MAX_FLASHES = 24;
const BG_COLOR = 0x0a0c18;
const NODE_COLOR = new THREE.Color(0x9c8cff);
const EDGE_COLOR = 0x6f5cff;
const PULSE_COLOR = new THREE.Color(0x22d3c5);
const FLASH_COLOR = new THREE.Color(0xdff7f2);

function makeGlowTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.4, 'rgba(255,255,255,0.6)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

export default function ParticleBackground() {
  const mountRef = useRef(null);

  useEffect(() => {
    const container = mountRef.current;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(BG_COLOR, 0.0011);

    const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 1, 3000);
    camera.position.z = 620;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    container.appendChild(renderer.domElement);

    const group = new THREE.Group();
    scene.add(group);

    const glowTexture = makeGlowTexture();

    const positions = new Float32Array(POINT_COUNT * 3);
    const colors = new Float32Array(POINT_COUNT * 3);
    const highlights = new Float32Array(POINT_COUNT);
    const pointsData = [];
    for (let i = 0; i < POINT_COUNT; i++) {
      const x = (Math.random() - 0.5) * VOLUME;
      const y = (Math.random() - 0.5) * VOLUME;
      const z = (Math.random() - 0.5) * VOLUME;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      colors[i * 3] = NODE_COLOR.r;
      colors[i * 3 + 1] = NODE_COLOR.g;
      colors[i * 3 + 2] = NODE_COLOR.b;
      pointsData.push({ x, y, z });
    }
    const pointsGeom = new THREE.BufferGeometry();
    pointsGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    pointsGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const pointsMat = new THREE.PointsMaterial({
      size: 10,
      map: glowTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pointCloud = new THREE.Points(pointsGeom, pointsMat);
    group.add(pointCloud);

    // edges, stored by node index so we can trace signals outward from any node
    const edgeList = [];
    const nodeEdges = Array.from({ length: POINT_COUNT }, () => []);
    for (let i = 0; i < pointsData.length; i++) {
      const a = pointsData[i];
      const candidates = [];
      for (let j = 0; j < pointsData.length; j++) {
        if (i === j) continue;
        const b = pointsData[j];
        const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
        if (d < LINK_DIST) candidates.push({ j, d });
      }
      candidates.sort((p, q) => p.d - q.d);
      candidates.slice(0, 2).forEach(({ j }) => {
        const edgeIndex = edgeList.length;
        edgeList.push({ aIdx: i, bIdx: j });
        nodeEdges[i].push(edgeIndex);
        nodeEdges[j].push(edgeIndex);
      });
    }

    const edgePositions = new Float32Array(edgeList.length * 6);
    edgeList.forEach((e, idx) => {
      const a = pointsData[e.aIdx];
      const b = pointsData[e.bIdx];
      edgePositions[idx * 6] = a.x;
      edgePositions[idx * 6 + 1] = a.y;
      edgePositions[idx * 6 + 2] = a.z;
      edgePositions[idx * 6 + 3] = b.x;
      edgePositions[idx * 6 + 4] = b.y;
      edgePositions[idx * 6 + 5] = b.z;
    });
    const edgeGeom = new THREE.BufferGeometry();
    edgeGeom.setAttribute('position', new THREE.BufferAttribute(edgePositions, 3));
    const edgeMat = new THREE.LineBasicMaterial({
      color: EDGE_COLOR,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
    });
    group.add(new THREE.LineSegments(edgeGeom, edgeMat));

    const pulsePositions = new Float32Array(MAX_PULSES * 3).fill(9999);
    const pulseGeom = new THREE.BufferGeometry();
    pulseGeom.setAttribute('position', new THREE.BufferAttribute(pulsePositions, 3));
    const pulseMat = new THREE.PointsMaterial({
      size: 14,
      map: glowTexture,
      color: PULSE_COLOR,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pulsePoints = new THREE.Points(pulseGeom, pulseMat);
    group.add(pulsePoints);

    const flashPositions = new Float32Array(MAX_FLASHES * 3).fill(9999);
    const flashGeom = new THREE.BufferGeometry();
    flashGeom.setAttribute('position', new THREE.BufferAttribute(flashPositions, 3));
    const flashMat = new THREE.PointsMaterial({
      size: 40,
      map: glowTexture,
      color: FLASH_COLOR,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const flashPoints = new THREE.Points(flashGeom, flashMat);
    group.add(flashPoints);

    let pulses = [];
    let flashes = [];

    function spawnPulse() {
      if (!edgeList.length || pulses.length >= MAX_PULSES) return;
      const e = edgeList[Math.floor(Math.random() * edgeList.length)];
      pulses.push({ aIdx: e.aIdx, bIdx: e.bIdx, t: 0, speed: 0.006 + Math.random() * 0.01 });
    }

    function fireNode(nodeIndex) {
      flashes.push({ index: nodeIndex, life: 1 });
      const edges = nodeEdges[nodeIndex];
      const shuffled = [...edges].sort(() => Math.random() - 0.5).slice(0, 3);
      shuffled.forEach((edgeIndex) => {
        if (pulses.length >= MAX_PULSES) return;
        const e = edgeList[edgeIndex];
        const outward = e.aIdx === nodeIndex ? e : { aIdx: e.bIdx, bIdx: e.aIdx };
        pulses.push({ aIdx: outward.aIdx, bIdx: outward.bIdx, t: 0, speed: 0.014 + Math.random() * 0.012 });
      });
    }

    const mouse = { x: 0, y: 0 };
    const raycaster = new THREE.Raycaster();
    raycaster.params.Points.threshold = 24;
    let prevHits = new Set();

    let isDragging = false;
    let lastX = 0;
    let lastY = 0;
    let velX = 0;
    let velY = 0;

    function onMouseMove(e) {
      mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.y = (e.clientY / window.innerHeight) * 2 - 1;

      if (isDragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        velX = dx * 0.003;
        velY = dy * 0.003;
        group.rotation.y += velX;
        group.rotation.x += velY;
        lastX = e.clientX;
        lastY = e.clientY;
      }
    }

    function onMouseDown(e) {
      isDragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      velX = 0;
      velY = 0;
    }

    function onMouseUp() {
      isDragging = false;
    }

    function onResize() {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    }

    let frame = 0;
    let raf = null;
    const tmpColor = new THREE.Color();

    function animate() {
      frame++;

      if (!isDragging) {
        group.rotation.y += 0.0009 + velX;
        group.rotation.x += 0.0002 + velY;
        velX *= 0.94;
        velY *= 0.94;

        camera.position.x += (mouse.x * 120 - camera.position.x) * 0.02;
        camera.position.y += (-mouse.y * 80 - camera.position.y) * 0.02;
        camera.lookAt(0, 0, 0);
      }

      raycaster.setFromCamera(mouse, camera);
      const hits = raycaster.intersectObject(pointCloud);
      const hitIndices = new Set(hits.map((h) => h.index));

      hitIndices.forEach((idx) => {
        if (!prevHits.has(idx)) fireNode(idx);
      });
      prevHits = hitIndices;

      const colorAttr = pointsGeom.attributes.color;
      for (let i = 0; i < POINT_COUNT; i++) {
        highlights[i] *= 0.88;
        if (hitIndices.has(i)) highlights[i] = 1;
        tmpColor.copy(NODE_COLOR).lerp(PULSE_COLOR, highlights[i]);
        colorAttr.array[i * 3] = tmpColor.r;
        colorAttr.array[i * 3 + 1] = tmpColor.g;
        colorAttr.array[i * 3 + 2] = tmpColor.b;
      }
      colorAttr.needsUpdate = true;

      if (frame % 6 === 0) spawnPulse();

      pulses.forEach((p) => { p.t += p.speed; });
      pulses = pulses.filter((p) => p.t < 1);

      const posAttr = pulsePoints.geometry.attributes.position;
      for (let i = 0; i < MAX_PULSES; i++) {
        const p = pulses[i];
        if (!p) {
          posAttr.array[i * 3] = 9999;
          posAttr.array[i * 3 + 1] = 9999;
          posAttr.array[i * 3 + 2] = 9999;
          continue;
        }
        const a = pointsData[p.aIdx];
        const b = pointsData[p.bIdx];
        posAttr.array[i * 3] = a.x + (b.x - a.x) * p.t;
        posAttr.array[i * 3 + 1] = a.y + (b.y - a.y) * p.t;
        posAttr.array[i * 3 + 2] = a.z + (b.z - a.z) * p.t;
      }
      posAttr.needsUpdate = true;

      flashes.forEach((f) => { f.life *= 0.8; });
      flashes = flashes.filter((f) => f.life > 0.05);

      const flashAttr = flashPoints.geometry.attributes.position;
      for (let i = 0; i < MAX_FLASHES; i++) {
        const f = flashes[i];
        if (!f) {
          flashAttr.array[i * 3] = 9999;
          flashAttr.array[i * 3 + 1] = 9999;
          flashAttr.array[i * 3 + 2] = 9999;
          continue;
        }
        const n = pointsData[f.index];
        flashAttr.array[i * 3] = n.x;
        flashAttr.array[i * 3 + 1] = n.y;
        flashAttr.array[i * 3 + 2] = n.z;
      }
      flashAttr.needsUpdate = true;

      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    }

    window.addEventListener('resize', onResize);

    if (!reduceMotion) {
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mousedown', onMouseDown);
      window.addEventListener('mouseup', onMouseUp);
      raf = requestAnimationFrame(animate);
    } else {
      renderer.render(scene, camera);
    }

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      if (raf) cancelAnimationFrame(raf);
      container.removeChild(renderer.domElement);
      pointsGeom.dispose();
      pointsMat.dispose();
      edgeGeom.dispose();
      edgeMat.dispose();
      pulseGeom.dispose();
      pulseMat.dispose();
      flashGeom.dispose();
      flashMat.dispose();
      glowTexture.dispose();
      renderer.dispose();
    };
  }, []);

  return <div ref={mountRef} className="particle-canvas" aria-hidden="true" />;
}
