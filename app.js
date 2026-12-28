import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CONFIG } from './config.js';

// ---------- DOM ----------
const canvas = document.getElementById('galaxy-canvas');
const loaderEl = document.getElementById('loader');
const loaderTextEl = document.getElementById('loader-text');
const titleEl = document.getElementById('site-title');
const subtitleEl = document.getElementById('site-subtitle');
const statusBadgeEl = document.getElementById('status-badge');
const tooltipEl = document.getElementById('planet-tooltip');

const btnToggleOrbit = document.getElementById('btn-toggle-orbit');
const iconOrbit = document.getElementById('icon-orbit');
const btnToggleMode = document.getElementById('btn-toggle-mode');
const labelMode = document.getElementById('label-mode');
const btnResetCam = document.getElementById('btn-reset-cam');
const localFilesInput = document.getElementById('local-files-input');

const modalEl = document.getElementById('modal');
const modalBackdrop = document.getElementById('modal-backdrop');
const modalClose = document.getElementById('modal-close');
const modalImg = document.getElementById('modal-img');
const modalCaption = document.getElementById('modal-caption');
const modalIndex = document.getElementById('modal-index');
const modalPrev = document.getElementById('modal-prev');
const modalNext = document.getElementById('modal-next');

const wishModalEl = document.getElementById('wish-modal');
const wishBackdrop = document.getElementById('wish-backdrop');
const wishClose = document.getElementById('wish-close');
const wishTitleEl = document.getElementById('wish-title');
const wishMessageEl = document.getElementById('wish-message');
const wishSignatureEl = document.getElementById('wish-signature');

titleEl.textContent = CONFIG.title;
subtitleEl.textContent = CONFIG.subtitle;

// ---------- State ----------
const state = {
  orbitRunning: true,
  planetMode: CONFIG.defaultPlanetMode, // 'orb' | 'sphere'
  activeModalIdx: -1,
  wishOpen: false,
  hoveredPlanet: null,
  hoveredSun: false,
  planets: [],
  photoEntries: [],
  objectUrls: [],
  cameraAnim: null,
};

// ---------- Renderer & Scene ----------
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x03040a, 0.0042);

const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 450);
const DEFAULT_CAM_POS = new THREE.Vector3(0, 23, 47);
const DEFAULT_TARGET = new THREE.Vector3(0, 0, 0);
camera.position.copy(DEFAULT_CAM_POS);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.minDistance = 5;
controls.maxDistance = 140;
controls.autoRotate = false;

// Post-processing bloom
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  CONFIG.bloom.strength,
  CONFIG.bloom.radius,
  CONFIG.bloom.threshold
);
composer.addPass(bloomPass);

// Lighting
scene.add(new THREE.AmbientLight(0xcbd5ff, 0.9));
const coreLight = new THREE.PointLight(0xffe0b5, 4.5, 130, 1.3);
scene.add(coreLight);

// ---------- Procedural Soft Circle Sprite Texture ----------
function createGlowTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(180,200,255,0.45)', outer = 'rgba(0,0,0,0)') {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.32, mid);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const starSprite = createGlowTexture('rgba(255,255,255,1)', 'rgba(220,235,255,0.55)', 'rgba(0,0,0,0)');
const nebulaSprite = createGlowTexture('rgba(167,139,250,0.35)', 'rgba(56,189,248,0.12)', 'rgba(0,0,0,0)');

function createSparkleStarTexture() {
  const size = 128;
  const half = size / 2;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');

  // Soft circular halo
  const halo = ctx.createRadialGradient(half, half, 0, half, half, half * 0.65);
  halo.addColorStop(0, 'rgba(255,255,255,1)');
  halo.addColorStop(0.22, 'rgba(225,240,255,0.65)');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // Crisp 4-point star spikes
  const drawSpike = (rx, ry) => {
    ctx.save();
    ctx.translate(half, half);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, 'rgba(255,255,255,0.98)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawSpike(half * 0.96, 3.2);
  drawSpike(3.2, half * 0.96);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const sparkleStarSprite = createSparkleStarTexture();
const accentStars = [];

// ---------- Build Spiral Galaxy ----------
const galaxyGroup = new THREE.Group();
scene.add(galaxyGroup);

function buildGalaxy() {
  const cfg = CONFIG.galaxy;
  const positions = new Float32Array(cfg.starCount * 3);
  const colors = new Float32Array(cfg.starCount * 3);

  const cIn = new THREE.Color(cfg.insideColor);
  const cMid = new THREE.Color(cfg.midColor);
  const cOut = new THREE.Color(cfg.outsideColor);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < cfg.starCount; i++) {
    const i3 = i * 3;
    const r = Math.pow(Math.random(), 1.35) * cfg.radius;
    const branchAngle = ((i % cfg.branches) / cfg.branches) * Math.PI * 2;
    const spinAngle = r * cfg.spin * 0.085;

    const spread = cfg.randomness * (0.35 + r * 0.14);
    const rx = Math.pow(Math.random(), cfg.randomnessPower) * (Math.random() < 0.5 ? 1 : -1) * spread;
    const ry = Math.pow(Math.random(), cfg.randomnessPower) * (Math.random() < 0.5 ? 1 : -1) * spread * 0.36;
    const rz = Math.pow(Math.random(), cfg.randomnessPower) * (Math.random() < 0.5 ? 1 : -1) * spread;

    positions[i3] = Math.cos(branchAngle + spinAngle) * r + rx;
    positions[i3 + 1] = ry;
    positions[i3 + 2] = Math.sin(branchAngle + spinAngle) * r + rz;

    const t = r / cfg.radius;
    if (t < 0.45) {
      tmpColor.lerpColors(cIn, cMid, t / 0.45);
    } else {
      tmpColor.lerpColors(cMid, cOut, (t - 0.45) / 0.55);
    }
    colors[i3] = tmpColor.r;
    colors[i3 + 1] = tmpColor.g;
    colors[i3 + 2] = tmpColor.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.42,
    map: starSprite,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0.9,
  });

  galaxyGroup.add(new THREE.Points(geo, mat));

  // Nebula glow clouds along spiral arms
  const nebCount = 48;
  for (let i = 0; i < nebCount; i++) {
    const r = 6 + Math.random() * (cfg.radius * 0.8);
    const ang = ((i % cfg.branches) / cfg.branches) * Math.PI * 2 + r * cfg.spin * 0.085 + (Math.random() - 0.5) * 0.4;
    const spriteMat = new THREE.SpriteMaterial({
      map: nebulaSprite,
      color: i % 2 === 0 ? 0xa78bfa : 0x38bdf8,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sp = new THREE.Sprite(spriteMat);
    sp.position.set(Math.cos(ang) * r, (Math.random() - 0.5) * 2.5, Math.sin(ang) * r);
    const scale = 10 + Math.random() * 14;
    sp.scale.set(scale, scale, 1);
    galaxyGroup.add(sp);
  }
}

function buildBackgroundStars() {
  const count = CONFIG.galaxy.bgStarCount;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const palette = [
    new THREE.Color('#ffffff'),
    new THREE.Color('#dbeafe'),
    new THREE.Color('#fef3c7'),
    new THREE.Color('#e9d5ff'),
  ];
  for (let i = 0; i < count; i++) {
    const r = 110 + Math.random() * 190;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const col = palette[i % palette.length];
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.95,
    map: starSprite,
    vertexColors: true,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  scene.add(new THREE.Points(geo, mat));
}

function buildAccentStars() {
  const cfg = CONFIG.galaxy;
  const count = cfg.accentStarCount || 220;
  const tints = [0xffffff, 0xfff3c4, 0xbae6fd, 0xf5d0fe, 0xc7d2fe];

  for (let i = 0; i < count; i++) {
    const r = 4.5 + Math.pow(Math.random(), 0.85) * (cfg.radius * 1.08);
    const branchAng = ((i % cfg.branches) / cfg.branches) * Math.PI * 2;
    const spinAng = r * cfg.spin * 0.085;
    const jitterAng = (Math.random() - 0.5) * 1.45;
    const ang = branchAng + spinAng + jitterAng;
    const y = (Math.random() - 0.5) * (3.5 + r * 0.22);

    const baseScale = 0.65 + Math.random() * 1.25;
    const mat = new THREE.SpriteMaterial({
      map: sparkleStarSprite,
      color: tints[i % tints.length],
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
    sprite.scale.set(baseScale, baseScale, 1);
    galaxyGroup.add(sprite);

    accentStars.push({
      sprite,
      mat,
      baseScale,
      phase: Math.random() * Math.PI * 2,
      speed: 1.4 + Math.random() * 2.6,
    });
  }
}

// Galactic Core
const coreGroup = new THREE.Group();
scene.add(coreGroup);
const sunHitMesh = new THREE.Mesh(
  new THREE.SphereGeometry(3.4, 20, 20),
  new THREE.MeshBasicMaterial({ visible: false })
);
sunHitMesh.userData.isSun = true;
coreGroup.add(sunHitMesh);
{
  const coreSphere = new THREE.Mesh(
    new THREE.SphereGeometry(2.4, 32, 32),
    new THREE.MeshBasicMaterial({ color: 0xfff0d4 })
  );
  coreGroup.add(coreSphere);

  const halo1 = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createGlowTexture('rgba(255,244,214,0.95)', 'rgba(251,191,36,0.38)', 'rgba(0,0,0,0)'),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  halo1.scale.set(14, 14, 1);
  coreGroup.add(halo1);

  const halo2 = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createGlowTexture('rgba(196,181,253,0.45)', 'rgba(124,58,237,0.14)', 'rgba(0,0,0,0)'),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  halo2.scale.set(28, 28, 1);
  coreGroup.add(halo2);
}

buildGalaxy();
buildBackgroundStars();
buildAccentStars();

// ---------- Fresnel Atmosphere Shader ----------
function createAtmosphereMaterial(hexColor, opacity = 0.75) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(hexColor) },
      uOpacity: { value: opacity },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float fresnel = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), 2.6);
        gl_FragColor = vec4(uColor, fresnel * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
}

// ---------- Crop Image Square & Circular Canvas Textures ----------
function createSquarePhotoTexture(img, circularMask = false) {
  const size = 768;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');

  if (circularMask) {
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2 - 4, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
  }

  // Cover-crop centered (slightly biased upward for portraits so faces stay centered)
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const scale = Math.max(size / iw, size / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = (size - dw) / 2;
  const dy = ih > iw ? (size - dh) * 0.25 : (size - dh) / 2;

  ctx.drawImage(img, dx, dy, dw, dh);

  if (circularMask) {
    // Subtle luminous rim on the medallion
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2 - 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  tex.needsUpdate = true;
  return tex;
}

// ---------- Demo Fallback Art Planets ----------
function createDemoPhotoUrl(index, label, palette) {
  const c = document.createElement('canvas');
  c.width = c.height = 720;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 720, 720);
  g.addColorStop(0, palette[0]);
  g.addColorStop(0.55, palette[1]);
  g.addColorStop(1, palette[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 720, 720);

  // Decorative stars
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  for (let i = 0; i < 42; i++) {
    const x = ((i * 97 + index * 53) % 680) + 20;
    const y = ((i * 151 + index * 31) % 680) + 20;
    const r = (i % 3) + 1.2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Center ring & text
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(360, 360, 210, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '600 44px "Segoe UI", sans-serif';
  ctx.fillText(label, 360, 355);
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = '400 22px "Segoe UI", sans-serif';
  ctx.fillText('Thêm ảnh vào thư mục photos/', 360, 405);

  return c.toDataURL('image/png');
}

const DEMO_PALETTES = [
  ['#312e81', '#7c3aed', '#ec4899'],
  ['#0f172a', '#0284c7', '#67e8f9'],
  ['#4c1d95', '#db2777', '#fda4af'],
  ['#1e1b4b', '#4f46e5', '#38bdf8'],
  ['#064e3b', '#0d9488', '#5eead4'],
  ['#701a75', '#a855f7', '#e879f9'],
  ['#1e3a8a', '#2563eb', '#93c5fd'],
  ['#581c87', '#c026d3', '#f0abfc'],
];

const ACCENT_COLORS = [0xa78bfa, 0x67e8f9, 0xf472b6, 0x818cf8, 0x34d399, 0xfbbf24, 0xc084fc, 0x38bdf8];

// ---------- Planet System ----------
const planetsRoot = new THREE.Group();
scene.add(planetsRoot);

function clearPlanets() {
  for (const p of state.planets) {
    p.orbTex?.dispose();
    p.sphereTex?.dispose();
    p.orbitGroup.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    planetsRoot.remove(p.orbitGroup);
  }
  state.planets = [];
  state.hoveredPlanet = null;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

async function buildPlanetsFromEntries(entries, isDemo = false) {
  clearPlanets();
  state.photoEntries = entries;

  const total = entries.length;
  const pCfg = CONFIG.planets;

  // Dynamic orbit spacing balanced around the galactic core
  const maxAllowedRadius = CONFIG.galaxy.radius * 0.78;
  const step = total > 1
    ? Math.min(pCfg.orbitStep, (maxAllowedRadius - pCfg.minOrbitRadius) / (total - 1))
    : pCfg.orbitStep;

  const loaded = await Promise.allSettled(
    entries.map(async (entry, idx) => {
      const img = await loadImage(entry.src);
      return { entry, img, idx };
    })
  );

  const valid = loaded
    .filter((r) => r.status === 'fulfilled')
    .map((r) => r.value);

  valid.forEach(({ entry, img, idx }, orderIdx) => {
    const orbitRadius = pCfg.minOrbitRadius + orderIdx * Math.max(1.1, step);
    const planetRadius = pCfg.baseRadius * (0.88 + ((orderIdx * 37) % 10) * 0.032);
    const accent = ACCENT_COLORS[orderIdx % ACCENT_COLORS.length];

    // Orbit plane tilted slightly for 3D depth
    const orbitGroup = new THREE.Group();
    const tiltX = THREE.MathUtils.degToRad(((orderIdx % 2 === 0 ? 1 : -1) * (2.5 + (orderIdx * 3.1) % pCfg.maxInclinationDeg)));
    const tiltZ = THREE.MathUtils.degToRad(((orderIdx % 3 === 0 ? -1 : 1) * ((orderIdx * 2.3) % (pCfg.maxInclinationDeg * 0.7))));
    orbitGroup.rotation.set(tiltX, 0, tiltZ);
    planetsRoot.add(orbitGroup);

    // Planet container positioned on orbit (golden-angle distribution prevents clumping)
    const planetPivot = new THREE.Group();
    const startAngle = orderIdx * 2.399963229728653;
    planetPivot.position.set(Math.cos(startAngle) * orbitRadius, 0, Math.sin(startAngle) * orbitRadius);
    orbitGroup.add(planetPivot);

    // Textures
    const orbTex = createSquarePhotoTexture(img, true);
    const sphereTex = createSquarePhotoTexture(img, false);

    // Mode 1: Crystal Orb (un-distorted portrait disc facing camera inside glowing glass sphere)
    const orbGroup = new THREE.Group();
    const photoSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: orbTex,
        transparent: true,
        depthWrite: true,
      })
    );
    photoSprite.scale.set(planetRadius * 1.92, planetRadius * 1.92, 1);
    orbGroup.add(photoSprite);

    const glassShell = new THREE.Mesh(
      new THREE.SphereGeometry(planetRadius * 1.08, 32, 32),
      createAtmosphereMaterial(accent, 0.85)
    );
    orbGroup.add(glassShell);
    planetPivot.add(orbGroup);

    // Mode 2: Textured 3D Sphere
    const sphereGroup = new THREE.Group();
    const photoSphere = new THREE.Mesh(
      new THREE.SphereGeometry(planetRadius, 40, 40),
      new THREE.MeshStandardMaterial({
        map: sphereTex,
        roughness: 0.45,
        metalness: 0.08,
      })
    );
    sphereGroup.add(photoSphere);

    const sphereHalo = new THREE.Mesh(
      new THREE.SphereGeometry(planetRadius * 1.12, 32, 32),
      createAtmosphereMaterial(accent, 0.72)
    );
    sphereGroup.add(sphereHalo);
    planetPivot.add(sphereGroup);

    // Planetary ring (on selected planets)
    if ((orderIdx + 1) % 2 === 0 && pCfg.ringChance > 0) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(planetRadius * 1.32, planetRadius * 1.82, 64),
        new THREE.MeshBasicMaterial({
          color: accent,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      ring.rotation.x = Math.PI / 2 - 0.35;
      ring.rotation.y = (orderIdx % 3) * 0.4;
      planetPivot.add(ring);
    }

    // Invisible hit collider for reliable raycasting
    const hitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(planetRadius * 1.25, 16, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.userData.planetIndex = state.planets.length;
    planetPivot.add(hitMesh);

    const angularSpeed = (pCfg.orbitSpeedScale / Math.sqrt(orbitRadius)) * (orderIdx % 2 === 0 ? 1 : 0.85);

    state.planets.push({
      index: state.planets.length,
      entry,
      orbitGroup,
      planetPivot,
      orbGroup,
      sphereGroup,
      photoSphere,
      hitMesh,
      orbitRadius,
      planetRadius,
      angle: startAngle,
      angularSpeed,
      orbTex,
      sphereTex,
      targetScale: 1,
    });
  });

  applyPlanetMode();

  if (isDemo) {
    statusBadgeEl.textContent = `Chế độ mẫu (${state.planets.length} hành tinh) · Nhấn "Chọn ảnh" hoặc thêm vào photos/`;
    statusBadgeEl.classList.remove('hidden');
  } else {
    statusBadgeEl.textContent = `${state.planets.length} hành tinh ảnh`;
    statusBadgeEl.classList.remove('hidden');
  }
}

function applyPlanetMode() {
  const isOrb = state.planetMode === 'orb';
  labelMode.textContent = isOrb ? 'Pha lê' : 'Tinh cầu';
  for (const p of state.planets) {
    p.orbGroup.visible = isOrb;
    p.sphereGroup.visible = !isOrb;
  }
}

// ---------- Load Manifest or Fallback Demo ----------
async function initPhotos() {
  try {
    const res = await fetch(CONFIG.manifestUrl, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const list = await res.json();
    if (!Array.isArray(list) || list.length === 0) {
      throw new Error('Empty manifest');
    }

    const toPhotoUrl = (raw) => {
      if (raw.startsWith('./') || raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('data:')) {
        return raw;
      }
      return `./photos/${encodeURIComponent(raw)}`;
    };

    const entries = list.map((item, i) => {
      if (typeof item === 'string') {
        const cleanName = item.split('/').pop().replace(/\.[^/.]+$/, '');
        return { src: toPhotoUrl(item), caption: cleanName || `Hành tinh #${i + 1}` };
      }
      const src = item.src || item.file || '';
      return {
        src: src ? toPhotoUrl(src) : '',
        caption: item.caption || item.title || `Hành tinh #${i + 1}`,
      };
    }).filter((e) => e.src);

    if (entries.length === 0) throw new Error('No valid entries');
    loaderTextEl.textContent = `Đang tải ${entries.length} hành tinh ảnh...`;
    await buildPlanetsFromEntries(entries, false);
  } catch {
    const demos = DEMO_PALETTES.map((pal, i) => ({
      src: createDemoPhotoUrl(i, `Hành tinh #${i + 1}`, pal),
      caption: `Hành tinh mẫu #${i + 1} — thay bằng ảnh của bạn trong photos/`,
    }));
    await buildPlanetsFromEntries(demos, true);
  } finally {
    loaderEl.classList.add('fade-out');
  }
}

// ---------- Local File Picker (works directly on file:// too) ----------
localFilesInput.addEventListener('change', async (e) => {
  const files = Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/'));
  if (files.length === 0) return;

  state.objectUrls.forEach((u) => URL.revokeObjectURL(u));
  state.objectUrls = [];

  const entries = files.map((file) => {
    const url = URL.createObjectURL(file);
    state.objectUrls.push(url);
    return {
      src: url,
      caption: file.name.replace(/\.[^/.]+$/, ''),
    };
  });

  await buildPlanetsFromEntries(entries, false);
  resetCameraSmooth();
  localFilesInput.value = '';
});

// ---------- Camera Smooth Focus ----------
function animateCameraTo(pos, target, durationMs = 850) {
  state.cameraAnim = {
    startPos: camera.position.clone(),
    endPos: pos.clone(),
    startTarget: controls.target.clone(),
    endTarget: target.clone(),
    startTime: performance.now(),
    duration: durationMs,
  };
}

function resetCameraSmooth() {
  animateCameraTo(DEFAULT_CAM_POS, DEFAULT_TARGET, 900);
}

// ---------- Lightbox Modal ----------
function openModal(idx) {
  if (idx < 0 || idx >= state.planets.length) return;
  state.activeModalIdx = idx;
  const planet = state.planets[idx];
  modalImg.src = planet.entry.src;
  modalImg.alt = planet.entry.caption;
  modalCaption.textContent = planet.entry.caption;
  modalIndex.textContent = `${idx + 1} / ${state.planets.length}`;
  modalEl.classList.remove('hidden');
}

function closeModal() {
  state.activeModalIdx = -1;
  modalEl.classList.add('hidden');
}

function stepModal(delta) {
  if (state.planets.length === 0 || state.activeModalIdx < 0) return;
  const next = (state.activeModalIdx + delta + state.planets.length) % state.planets.length;
  openModal(next);
}

modalClose.addEventListener('click', closeModal);
modalBackdrop.addEventListener('click', closeModal);
modalPrev.addEventListener('click', () => stepModal(-1));
modalNext.addEventListener('click', () => stepModal(1));

// ---------- Sun Wish Modal ----------
function openWishModal() {
  const wish = CONFIG.sunWish || {};
  wishTitleEl.textContent = wish.title || 'Lời chúc ✦';
  wishMessageEl.textContent = wish.message || '';
  wishSignatureEl.textContent = wish.signature || '';
  state.wishOpen = true;
  tooltipEl.classList.add('hidden');
  wishModalEl.classList.remove('hidden');
}

function closeWishModal() {
  state.wishOpen = false;
  wishModalEl.classList.add('hidden');
}

wishClose.addEventListener('click', closeWishModal);
wishBackdrop.addEventListener('click', closeWishModal);

const isAnyModalOpen = () => state.activeModalIdx >= 0 || state.wishOpen;

// ---------- Controls & Shortcuts ----------
btnToggleOrbit.addEventListener('click', () => {
  state.orbitRunning = !state.orbitRunning;
  iconOrbit.textContent = state.orbitRunning ? '⏸' : '▶';
});

btnToggleMode.addEventListener('click', () => {
  state.planetMode = state.planetMode === 'orb' ? 'sphere' : 'orb';
  applyPlanetMode();
});

btnResetCam.addEventListener('click', resetCameraSmooth);

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (state.wishOpen) closeWishModal();
    else if (state.activeModalIdx >= 0) closeModal();
  } else if (e.key === 'ArrowRight' && state.activeModalIdx >= 0) {
    stepModal(1);
  } else if (e.key === 'ArrowLeft' && state.activeModalIdx >= 0) {
    stepModal(-1);
  } else if (e.code === 'Space' && !isAnyModalOpen()) {
    e.preventDefault();
    btnToggleOrbit.click();
  } else if ((e.key === 'r' || e.key === 'R') && !isAnyModalOpen()) {
    resetCameraSmooth();
  } else if ((e.key === 'm' || e.key === 'M') && !isAnyModalOpen()) {
    btnToggleMode.click();
  }
});

// ---------- Raycasting (Hover & Click) ----------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDownPos = { x: 0, y: 0 };

function hitTestScene(clientX, clientY) {
  pointer.x = (clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const targets = [sunHitMesh, ...state.planets.map((p) => p.hitMesh)];
  const hits = raycaster.intersectObjects(targets, false);
  if (hits.length === 0) return null;
  const obj = hits[0].object;
  if (obj.userData.isSun) return { type: 'sun' };
  const planet = state.planets[obj.userData.planetIndex];
  return planet ? { type: 'planet', planet } : null;
}

canvas.addEventListener('pointermove', (e) => {
  if (isAnyModalOpen()) return;
  const hit = hitTestScene(e.clientX, e.clientY);
  state.hoveredSun = hit?.type === 'sun';
  state.hoveredPlanet = hit?.type === 'planet' ? hit.planet : null;

  if (hit) {
    canvas.classList.add('hovering-planet');
    tooltipEl.textContent = hit.type === 'sun'
      ? (CONFIG.sunWish?.tooltip || 'Mặt Trời · Nhấn để mở lời chúc')
      : hit.planet.entry.caption;
    tooltipEl.style.left = `${e.clientX}px`;
    tooltipEl.style.top = `${e.clientY}px`;
    tooltipEl.classList.remove('hidden');
  } else {
    canvas.classList.remove('hovering-planet');
    tooltipEl.classList.add('hidden');
  }
});

canvas.addEventListener('pointerdown', (e) => {
  pointerDownPos = { x: e.clientX, y: e.clientY };
  // Cancel camera auto-glide when user manually grabs camera
  state.cameraAnim = null;
});

canvas.addEventListener('pointerup', (e) => {
  if (isAnyModalOpen()) return;
  const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
  if (moved > 6) return;
  const hit = hitTestScene(e.clientX, e.clientY);
  if (hit?.type === 'sun') openWishModal();
  else if (hit?.type === 'planet') openModal(hit.planet.index);
});

// ---------- Resize ----------
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
});

// ---------- Render Loop ----------
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  // Gentle galaxy spin & core pulse
  galaxyGroup.rotation.y += CONFIG.galaxy.rotationSpeed * dt;
  const basePulse = 1 + Math.sin(elapsed * 1.8) * 0.04 + (state.hoveredSun ? 0.1 : 0);
  coreGroup.scale.setScalar(coreGroup.scale.x + (basePulse - coreGroup.scale.x) * Math.min(1, dt * 10));

  // Subtle twinkle on small accent stars
  for (const s of accentStars) {
    const tw = 0.55 + 0.45 * Math.sin(elapsed * s.speed + s.phase);
    s.mat.opacity = 0.35 + tw * 0.65;
    const sc = s.baseScale * (0.82 + tw * 0.32);
    s.sprite.scale.set(sc, sc, 1);
  }

  // Orbit planets
  const shouldAdvance = state.orbitRunning && !isAnyModalOpen();
  for (const p of state.planets) {
    if (shouldAdvance) {
      p.angle += p.angularSpeed * dt;
      p.planetPivot.position.set(
        Math.cos(p.angle) * p.orbitRadius,
        Math.sin(elapsed * 0.9 + p.index) * 0.25,
        Math.sin(p.angle) * p.orbitRadius
      );
    }

    // Self-rotation for sphere mode
    p.photoSphere.rotation.y += 0.22 * dt;

    // Smooth hover scale
    const targetScale = state.hoveredPlanet === p ? 1.18 : 1.0;
    const curScale = p.planetPivot.scale.x;
    p.planetPivot.scale.setScalar(curScale + (targetScale - curScale) * Math.min(1, dt * 10));
  }

  // Smooth camera transition
  if (state.cameraAnim) {
    const t = Math.min(1, (performance.now() - state.cameraAnim.startTime) / state.cameraAnim.duration);
    const ease = 1 - Math.pow(1 - t, 3);
    camera.position.lerpVectors(state.cameraAnim.startPos, state.cameraAnim.endPos, ease);
    controls.target.lerpVectors(state.cameraAnim.startTarget, state.cameraAnim.endTarget, ease);
    if (t >= 1) state.cameraAnim = null;
  }

  controls.update();
  composer.render();
}

initPhotos();
animate();
