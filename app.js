import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CONFIG } from './config.js';

// ---------- Mobile Detection & Performance Profile ----------
const IS_MOBILE = window.innerWidth < 768 || /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const PERF = {
  starScale: IS_MOBILE ? 0.42 : 1.0,
  bgStarScale: IS_MOBILE ? 0.45 : 1.0,
  accentStarScale: IS_MOBILE ? 0.48 : 1.0,
  nebulaCount: IS_MOBILE ? 60 : 112,
  maxDpr: IS_MOBILE ? 1.5 : 2.0,
  bloomScale: IS_MOBILE ? 0.82 : 1.0,
  hitMultiplier: IS_MOBILE ? 1.48 : 1.25,
};

// ---------- DOM ----------
const canvas = document.getElementById('galaxy-canvas');
const loaderEl = document.getElementById('loader');
const loaderTextEl = document.getElementById('loader-text');
const introEl = document.getElementById('intro');
const introEyebrowEl = document.getElementById('intro-eyebrow');
const introTitleEl = document.getElementById('intro-title');
const introSubtitleEl = document.getElementById('intro-subtitle');
const introBtnTextEl = document.getElementById('intro-btn-text');
const btnEnter = document.getElementById('btn-enter');

const miniControlsEl = document.getElementById('mini-controls');
const btnMusic = document.getElementById('btn-music');
const iconMusic = document.getElementById('icon-music');
const btnToggleOrbit = document.getElementById('btn-toggle-orbit');
const iconOrbit = document.getElementById('icon-orbit');
const btnResetCam = document.getElementById('btn-reset-cam');
const bottomHintEl = document.getElementById('bottom-hint');
const tooltipEl = document.getElementById('planet-tooltip');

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
const wishCardEl = document.getElementById('wish-card');
const wishClose = document.getElementById('wish-close');
const wishTitleEl = document.getElementById('wish-title');
const wishMessageEl = document.getElementById('wish-message');
const wishSignatureEl = document.getElementById('wish-signature');

// Hydrate intro & hint text
introEyebrowEl.textContent = CONFIG.intro?.eyebrow || '';
introTitleEl.textContent = CONFIG.intro?.title || 'Dải Ngân Hà 3D';
introSubtitleEl.textContent = CONFIG.intro?.subtitle || '';
introBtnTextEl.textContent = CONFIG.intro?.buttonText || 'Bước vào';
bottomHintEl.textContent = CONFIG.hintText || '';

// ---------- State ----------
const state = {
  entered: false,
  orbitRunning: true,
  planetMode: CONFIG.defaultPlanetMode,
  activeModalIdx: -1,
  wishOpen: false,
  hoveredPlanet: null,
  hoveredSun: false,
  planets: [],
  photoEntries: [],
  cameraAnim: null,
  typeTimer: null,
  typeFullText: '',
  modalOpenedAt: 0,
  wishOpenedAt: 0,
};

// ---------- Responsive Camera Framing ----------
function getDefaultCamPos() {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  if (aspect < 0.85) {
    // Màn hình dọc (điện thoại): lùi camera ra để ôm trọn toàn bộ bề ngang dải ngân hà
    const pull = Math.min(1.85, 1.0 / Math.max(0.45, aspect));
    return new THREE.Vector3(0, 32 * pull * 0.82, 58 * pull);
  }
  return new THREE.Vector3(0, 29, 58);
}

const DEFAULT_TARGET = new THREE.Vector3(0, 0, 0);

// ---------- Renderer & Scene ----------
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !IS_MOBILE,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, PERF.maxDpr));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x03040a, 0.0036);

const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 480);
// Bắt đầu từ xa để tạo hiệu ứng bay lướt vào khi người xem nhấn nút mở đầu
const introStartPos = getDefaultCamPos().multiplyScalar(2.05);
introStartPos.y += 16;
camera.position.copy(introStartPos);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.minDistance = 8;
controls.maxDistance = 175;
controls.enablePan = false;

// Post-processing bloom
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  CONFIG.bloom.strength * PERF.bloomScale,
  CONFIG.bloom.radius,
  CONFIG.bloom.threshold
);
composer.addPass(bloomPass);

// Lighting
scene.add(new THREE.AmbientLight(0xcbd5ff, 0.9));
const coreLight = new THREE.PointLight(0xffe0b5, 4.5, 140, 1.3);
scene.add(coreLight);

// ---------- Procedural Glow & Star Textures ----------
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

  const halo = ctx.createRadialGradient(half, half, 0, half, half, half * 0.65);
  halo.addColorStop(0, 'rgba(255,255,255,1)');
  halo.addColorStop(0.22, 'rgba(225,240,255,0.65)');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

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
  const starCount = Math.floor(cfg.starCount * PERF.starScale);
  const positions = new Float32Array(starCount * 3);
  const colors = new Float32Array(starCount * 3);

  const cIn = new THREE.Color(cfg.insideColor);
  const cMid = new THREE.Color(cfg.midColor);
  const cOut = new THREE.Color(cfg.outsideColor);
  const tmpColor = new THREE.Color();

  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

  const bulgeEnd = Math.floor(starCount * 0.14);
  const armEnd = Math.floor(starCount * 0.76);
  const thick = cfg.thickness || 12.5;
  const bulgeR = cfg.bulgeRadius || 22;
  const bulgeH = cfg.bulgeHeight || 15;

  for (let i = 0; i < starCount; i++) {
    const i3 = i * 3;

    if (i < bulgeEnd) {
      const u = Math.pow(Math.random(), 0.65);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const sinPhi = Math.sin(phi);
      const rxy = u * bulgeR * sinPhi;
      positions[i3] = rxy * Math.cos(theta);
      positions[i3 + 1] = u * (bulgeH * 0.72) * Math.cos(phi);
      positions[i3 + 2] = rxy * Math.sin(theta);

      tmpColor.lerpColors(cIn, cMid, Math.min(1, u * 0.9));
      tmpColor.multiplyScalar(0.85);
    } else if (i < armEnd) {
      const r = Math.pow(Math.random(), 0.92) * cfg.radius;
      const branchAngle = ((i % cfg.branches) / cfg.branches) * Math.PI * 2;
      const spinAngle = r * cfg.spin * 0.068;

      const t = r / cfg.radius;
      const spread = cfg.randomness * (1.2 + r * 0.14);
      const rx = Math.pow(Math.random(), cfg.randomnessPower) * (Math.random() < 0.5 ? 1 : -1) * spread;
      const rz = Math.pow(Math.random(), cfg.randomnessPower) * (Math.random() < 0.5 ? 1 : -1) * spread;
      const armHalfH = thick * (0.72 * (1 - t * 0.55));
      const ry = gauss() * armHalfH;

      positions[i3] = Math.cos(branchAngle + spinAngle) * r + rx;
      positions[i3 + 1] = ry;
      positions[i3 + 2] = Math.sin(branchAngle + spinAngle) * r + rz;

      if (t < 0.42) tmpColor.lerpColors(cIn, cMid, t / 0.42);
      else tmpColor.lerpColors(cMid, cOut, (t - 0.42) / 0.58);
      const edgeFade = t > 0.85 ? 1 - ((t - 0.85) / 0.15) * 0.45 : 1.0;
      tmpColor.multiplyScalar(edgeFade);
    } else {
      const r = Math.sqrt(Math.random()) * cfg.radius * 0.96;
      const ang = Math.random() * Math.PI * 2;
      const t = r / cfg.radius;
      const haloHalfH = thick * (0.98 * (1 - t * 0.48));
      positions[i3] = Math.cos(ang) * r;
      positions[i3 + 1] = gauss() * haloHalfH;
      positions[i3 + 2] = Math.sin(ang) * r;

      if (t < 0.45) tmpColor.lerpColors(cIn, cMid, t / 0.45);
      else tmpColor.lerpColors(cMid, cOut, (t - 0.45) / 0.55);
      tmpColor.multiplyScalar(0.68);
    }

    colors[i3] = tmpColor.r;
    colors[i3 + 1] = tmpColor.g;
    colors[i3 + 2] = tmpColor.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: IS_MOBILE ? 0.62 : 0.5,
    map: starSprite,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0.92,
  });

  galaxyGroup.add(new THREE.Points(geo, mat));

  // Nebula glow clouds dọc theo chiều dày 3D
  const nebCount = PERF.nebulaCount;
  const nebPalette = [0xfde68a, 0xc084fc, 0x818cf8, 0x38bdf8];
  for (let i = 0; i < nebCount; i++) {
    const t = Math.pow(Math.random(), 0.78);
    const r = 5 + t * (cfg.radius * 0.84);
    const ang = ((i % cfg.branches) / cfg.branches) * Math.PI * 2 + r * cfg.spin * 0.068 + (Math.random() - 0.5) * 0.6;
    const colorIdx = t < 0.25 ? 0 : (t < 0.58 ? 1 : (i % 2 === 0 ? 2 : 3));
    const spriteMat = new THREE.SpriteMaterial({
      map: nebulaSprite,
      color: nebPalette[colorIdx],
      transparent: true,
      opacity: t < 0.25 ? 0.16 : 0.19,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sp = new THREE.Sprite(spriteMat);
    const ySpread = thick * (0.75 * (1 - t * 0.45));
    sp.position.set(Math.cos(ang) * r, gauss() * ySpread, Math.sin(ang) * r);
    const scale = 14 + t * 13 + Math.random() * 8;
    sp.scale.set(scale, scale, 1);
    galaxyGroup.add(sp);
  }
}

function buildBackgroundStars() {
  const count = Math.floor(CONFIG.galaxy.bgStarCount * PERF.bgStarScale);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const palette = [
    new THREE.Color('#ffffff'),
    new THREE.Color('#dbeafe'),
    new THREE.Color('#fef3c7'),
    new THREE.Color('#e9d5ff'),
  ];
  for (let i = 0; i < count; i++) {
    const r = 115 + Math.random() * 190;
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
    size: IS_MOBILE ? 1.15 : 0.95,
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
  const count = Math.floor((cfg.accentStarCount || 260) * PERF.accentStarScale);
  const tints = [0xffffff, 0xfff3c4, 0xbae6fd, 0xf5d0fe, 0xc7d2fe];

  for (let i = 0; i < count; i++) {
    const r = 4.5 + Math.pow(Math.random(), 0.85) * (cfg.radius * 1.08);
    const branchAng = ((i % cfg.branches) / cfg.branches) * Math.PI * 2;
    const spinAng = r * cfg.spin * 0.068;
    const jitterAng = (Math.random() - 0.5) * 1.45;
    const ang = branchAng + spinAng + jitterAng;
    const ySpan = (cfg.thickness || 12.5) * (1.15 - (r / (cfg.radius * 1.15)) * 0.45);
    const y = (Math.random() - 0.5) * ySpan;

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

// ---------- Shooting Stars ----------
const shootingStars = [];

function createShootingStar() {
  const positions = new Float32Array(6);
  const colors = new Float32Array([
    1.0, 0.98, 0.92, // Đầu sao băng sáng trắng vàng
    0.45, 0.72, 1.0, // Đuôi xanh mờ dần
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const line = new THREE.Line(geo, mat);
  scene.add(line);

  return {
    line,
    geo,
    mat,
    active: false,
    cooldown: 2.0 + Math.random() * 5.0,
    age: 0,
    duration: 1.1,
    tailLen: 14,
    pos: new THREE.Vector3(),
    dir: new THREE.Vector3(),
    speed: 65,
  };
}

function spawnShootingStar(s) {
  const dist = 75 + Math.random() * 55;
  const az = Math.random() * Math.PI * 2;
  const elev = (Math.random() - 0.15) * 0.7;
  s.pos.set(
    Math.cos(az) * Math.cos(elev) * dist,
    18 + Math.random() * 34,
    Math.sin(az) * Math.cos(elev) * dist
  );

  // Hướng cắt chéo ngang bầu trời phía trên dải ngân hà
  const tangent = new THREE.Vector3(-Math.sin(az), -0.28 - Math.random() * 0.25, Math.cos(az));
  if (Math.random() < 0.5) tangent.x = -tangent.x;
  s.dir.copy(tangent).normalize();
  s.speed = 62 + Math.random() * 36;
  s.tailLen = 11 + Math.random() * 9;
  s.duration = 0.85 + Math.random() * 0.55;
  s.age = 0;
  s.active = true;
}

function updateShootingStars(dt) {
  for (const s of shootingStars) {
    if (!s.active) {
      s.cooldown -= dt;
      if (s.cooldown <= 0) spawnShootingStar(s);
      continue;
    }

    s.age += dt;
    const t = s.age / s.duration;
    if (t >= 1) {
      s.active = false;
      s.mat.opacity = 0;
      s.cooldown = 3.2 + Math.random() * 6.5;
      continue;
    }

    s.pos.addScaledVector(s.dir, s.speed * dt);
    const tail = s.pos.clone().addScaledVector(s.dir, -s.tailLen);
    const attr = s.geo.attributes.position;
    attr.setXYZ(0, s.pos.x, s.pos.y, s.pos.z);
    attr.setXYZ(1, tail.x, tail.y, tail.z);
    attr.needsUpdate = true;

    // Fade in nhanh, fade out mượt
    s.mat.opacity = t < 0.18 ? (t / 0.18) * 0.92 : (1 - (t - 0.18) / 0.82) * 0.92;
  }
}

for (let i = 0; i < (IS_MOBILE ? 2 : 3); i++) {
  shootingStars.push(createShootingStar());
}

// ---------- Galactic Core (Sun) ----------
const coreGroup = new THREE.Group();
scene.add(coreGroup);
const sunHitMesh = new THREE.Mesh(
  new THREE.SphereGeometry(IS_MOBILE ? 4.2 : 3.4, 20, 20),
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

// ---------- Background Music (MP3 if present, else Built-in Dreamy Ambient Synth) ----------
const musicEngine = (() => {
  let playing = false;
  let mp3Available = false;
  let audioEl = null;
  let audioCtx = null;
  let masterGain = null;
  let synthTimer = null;

  // Kiểm tra sẵn lúc tải trang xem có music.mp3 không để khi chạm nút đầu tiên phát đồng bộ (không bị Safari/iOS chặn)
  if (CONFIG.music?.src) {
    fetch(CONFIG.music.src, { method: 'HEAD' })
      .then((res) => { mp3Available = res.ok; })
      .catch(() => { mp3Available = false; });
  }

  const updateIcon = () => {
    btnMusic.classList.toggle('playing', playing);
    btnMusic.classList.toggle('muted', !playing);
    iconMusic.textContent = playing ? '♪' : '✕';
  };

  const startAmbientSynth = () => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    if (!audioCtx) {
      audioCtx = new AudioCtx();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.0001;

      const delay = audioCtx.createDelay(1.2);
      delay.delayTime.value = 0.42;
      const fb = audioCtx.createGain();
      fb.gain.value = 0.34;
      const lp = audioCtx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2100;

      masterGain.connect(audioCtx.destination);
      masterGain.connect(delay);
      delay.connect(lp);
      lp.connect(fb);
      fb.connect(delay);
      lp.connect(audioCtx.destination);
    }

    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(0.16, now, 0.8);

    const chords = [
      [261.63, 329.63, 392.0, 493.88, 587.33],
      [220.0, 261.63, 329.63, 392.0, 493.88],
      [174.61, 261.63, 329.63, 440.0, 523.25],
      [196.0, 293.66, 329.63, 392.0, 587.33],
    ];
    let step = 0;

    const playTone = (freq, dur, gainPeak, type = 'sine', offset = 0) => {
      if (!audioCtx || !playing) return;
      const t0 = audioCtx.currentTime + offset;
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(gainPeak, t0 + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    };

    const tick = () => {
      if (!playing) return;
      const chord = chords[Math.floor(step / 4) % chords.length];
      if (step % 4 === 0) {
        playTone(chord[0] * 0.5, 4.8, 0.24, 'sine', 0);
        playTone(chord[1], 4.2, 0.12, 'triangle', 0.05);
      }
      const noteIdx = [2, 4, 3, 2, 4, 1, 3, 4][step % 8];
      const freq = chord[noteIdx % chord.length] * (step % 6 === 5 ? 2 : 1);
      playTone(freq, 2.8, 0.18, 'sine', 0);
      step++;
      synthTimer = setTimeout(tick, 980);
    };

    clearTimeout(synthTimer);
    tick();
    return true;
  };

  const start = () => {
    if (playing) return;
    playing = true;
    updateIcon();

    if (mp3Available && CONFIG.music?.src) {
      if (!audioEl) {
        audioEl = new Audio(CONFIG.music.src);
        audioEl.loop = true;
        audioEl.volume = CONFIG.music?.volume ?? 0.45;
      }
      const p = audioEl.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          mp3Available = false;
          audioEl = null;
          if (playing && !startAmbientSynth()) {
            playing = false;
            updateIcon();
          }
        });
      }
      return;
    }

    if (!startAmbientSynth()) {
      playing = false;
      updateIcon();
    }
  };

  const stop = () => {
    playing = false;
    updateIcon();
    if (audioEl) {
      audioEl.pause();
    }
    if (synthTimer) {
      clearTimeout(synthTimer);
      synthTimer = null;
    }
    if (audioCtx && masterGain) {
      const now = audioCtx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(0.0001, now, 0.25);
    }
  };

  const toggle = () => {
    if (playing) stop();
    else start();
  };

  updateIcon();
  return { start, stop, toggle };
})();

btnMusic.addEventListener('click', () => musicEngine.toggle());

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
  const size = IS_MOBILE ? 512 : 768;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');

  if (circularMask) {
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2 - 4, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
  }

  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const scale = Math.max(size / iw, size / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = (size - dw) / 2;
  const dy = ih > iw ? (size - dh) * 0.25 : (size - dh) / 2;

  ctx.drawImage(img, dx, dy, dw, dh);

  if (circularMask) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = IS_MOBILE ? 6 : 8;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2 - 5, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(IS_MOBILE ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
  tex.needsUpdate = true;
  return tex;
}

// ---------- Filter out raw filenames (e.g. photo_001, IMG_1234) ----------
function cleanCaption(raw) {
  const text = (raw || '').trim();
  if (!text) return '';
  if (/^(photo|img|image|dsc|pxl|vid|screenshot|zalo|fb_img|snap|p|media)[_\-\s]*\d[\d_\-\s()]*$/i.test(text)) {
    return '';
  }
  if (/^\d[\d_\-\s]+$/.test(text)) return '';
  if (/^[0-9a-f]{16,}$/i.test(text)) return '';
  return text;
}

// ---------- Demo Fallback Art Planets ----------
function createDemoPhotoUrl(index, label, palette) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 512, 512);
  g.addColorStop(0, palette[0]);
  g.addColorStop(0.55, palette[1]);
  g.addColorStop(1, palette[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  for (let i = 0; i < 36; i++) {
    const x = ((i * 97 + index * 53) % 472) + 20;
    const y = ((i * 151 + index * 31) % 472) + 20;
    ctx.beginPath();
    ctx.arc(x, y, (i % 3) + 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '600 32px "Segoe UI", sans-serif';
  ctx.fillText(label, 256, 265);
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

async function buildPlanetsFromEntries(entries) {
  clearPlanets();
  state.photoEntries = entries;

  const total = entries.length;
  const pCfg = CONFIG.planets;
  const gCfg = CONFIG.galaxy;
  const rMin = pCfg.minOrbitRadius;
  const targetSpan = Math.min(
    pCfg.maxOrbitRadius || gCfg.radius * 0.75,
    rMin + Math.max(20, (total - 1) * pCfg.orbitStep)
  );
  const rMax = Math.max(rMin + 6, Math.min(targetSpan, gCfg.radius * 0.75));

  const cIn = new THREE.Color(gCfg.insideColor);
  const cMid = new THREE.Color(gCfg.midColor);
  const cOut = new THREE.Color(gCfg.outsideColor);
  const getGalaxyColorAt = (r) => {
    const t = Math.min(1, Math.max(0, r / gCfg.radius));
    const col = new THREE.Color();
    if (t < 0.42) col.lerpColors(cIn, cMid, t / 0.42);
    else col.lerpColors(cMid, cOut, (t - 0.42) / 0.58);
    return col;
  };

  const loaded = await Promise.allSettled(
    entries.map(async (entry, idx) => {
      const img = await loadImage(entry.src);
      return { entry, img, idx };
    })
  );

  const valid = loaded
    .filter((r) => r.status === 'fulfilled')
    .map((r) => r.value);

  const branches = gCfg.branches || 4;
  const thick = gCfg.thickness || 12.5;

  valid.forEach(({ entry, img }, orderIdx) => {
    const branch = orderIdx % branches;
    const slotInArm = Math.floor(orderIdx / branches);
    const armTotal = Math.ceil((valid.length - branch) / branches);
    const armFrac = armTotal <= 1 ? 0.35 : (slotInArm + 0.45) / armTotal;

    const orbitRadius = rMin + Math.pow(armFrac, 0.88) * (rMax - rMin);
    const radialT = orbitRadius / gCfg.radius;
    const planetRadius = pCfg.baseRadius * (0.9 + ((orderIdx * 37) % 8) * 0.028);
    const accent = getGalaxyColorAt(orbitRadius).getHex();

    const branchAngle = (branch / branches) * Math.PI * 2;
    const spinAngle = orbitRadius * gCfg.spin * 0.068;
    const jitterAngle = ((((orderIdx * 17) % 11) / 10) - 0.5) * (0.28 - radialT * 0.08);
    const startAngle = branchAngle + spinAngle + jitterAngle;

    const armHalfH = thick * 0.46 * (1 - radialT * 0.45);
    const baseY = ((((orderIdx * 29) % 13) / 12) - 0.5) * 2 * armHalfH;

    const orbitGroup = new THREE.Group();
    planetsRoot.add(orbitGroup);

    const planetPivot = new THREE.Group();
    planetPivot.position.set(Math.cos(startAngle) * orbitRadius, baseY, Math.sin(startAngle) * orbitRadius);
    orbitGroup.add(planetPivot);

    const auraSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: starSprite,
        color: accent,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    auraSprite.scale.set(planetRadius * 4.2, planetRadius * 4.2, 1);
    planetPivot.add(auraSprite);

    const orbTex = createSquarePhotoTexture(img, true);
    const sphereTex = createSquarePhotoTexture(img, false);

    // Mode 1: Crystal Orb
    const orbGroup = new THREE.Group();
    const photoSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: orbTex,
        transparent: true,
        depthWrite: true,
      })
    );
    photoSprite.scale.set(planetRadius * 1.9, planetRadius * 1.9, 1);
    orbGroup.add(photoSprite);

    const glassShell = new THREE.Mesh(
      new THREE.SphereGeometry(planetRadius * 1.07, IS_MOBILE ? 22 : 32, IS_MOBILE ? 22 : 32),
      createAtmosphereMaterial(accent, 0.78)
    );
    orbGroup.add(glassShell);
    planetPivot.add(orbGroup);

    // Mode 2: Textured 3D Sphere
    const sphereGroup = new THREE.Group();
    const photoSphere = new THREE.Mesh(
      new THREE.SphereGeometry(planetRadius, IS_MOBILE ? 24 : 40, IS_MOBILE ? 24 : 40),
      new THREE.MeshStandardMaterial({
        map: sphereTex,
        roughness: 0.45,
        metalness: 0.08,
      })
    );
    sphereGroup.add(photoSphere);

    const sphereHalo = new THREE.Mesh(
      new THREE.SphereGeometry(planetRadius * 1.11, IS_MOBILE ? 20 : 32, IS_MOBILE ? 20 : 32),
      createAtmosphereMaterial(accent, 0.68)
    );
    sphereGroup.add(sphereHalo);
    planetPivot.add(sphereGroup);

    // Planetary ring
    if ((orderIdx + 1) % 2 === 0 && pCfg.ringChance > 0) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(planetRadius * 1.28, planetRadius * 1.64, IS_MOBILE ? 40 : 64),
        new THREE.MeshBasicMaterial({
          color: accent,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      ring.rotation.x = Math.PI / 2 - 0.3;
      ring.rotation.y = (orderIdx % 3) * 0.4;
      planetPivot.add(ring);
    }

    const hitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(planetRadius * PERF.hitMultiplier, 14, 14),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.userData.planetIndex = state.planets.length;
    planetPivot.add(hitMesh);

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
      baseY,
      planetRadius,
      angle: startAngle,
      orbTex,
      sphereTex,
    });
  });

  planetsRoot.rotation.y = galaxyGroup.rotation.y;
  applyPlanetMode();
}

function applyPlanetMode() {
  const isOrb = state.planetMode === 'orb';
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
    if (!Array.isArray(list) || list.length === 0) throw new Error('Empty manifest');

    const toPhotoUrl = (raw) => {
      if (raw.startsWith('./') || raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('data:')) {
        return raw;
      }
      return `./photos/${encodeURIComponent(raw)}`;
    };

    const entries = list.map((item) => {
      if (typeof item === 'string') {
        const rawName = item.split('/').pop().replace(/\.[^/.]+$/, '');
        return { src: toPhotoUrl(item), caption: cleanCaption(rawName) };
      }
      const src = item.src || item.file || '';
      return {
        src: src ? toPhotoUrl(src) : '',
        caption: cleanCaption(item.caption || item.title || ''),
      };
    }).filter((e) => e.src);

    if (entries.length === 0) throw new Error('No valid entries');
    loaderTextEl.textContent = `Đang thắp sáng ${entries.length} hành tinh...`;
    await buildPlanetsFromEntries(entries);
  } catch {
    const demos = DEMO_PALETTES.map((pal, i) => ({
      src: createDemoPhotoUrl(i, `✦ #${i + 1}`, pal),
      caption: '',
    }));
    await buildPlanetsFromEntries(demos);
  } finally {
    loaderEl.classList.add('fade-out');
    introEl.classList.remove('hidden');
  }
}

// ---------- Camera Smooth Transitions ----------
function animateCameraTo(pos, target, durationMs = 1000) {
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
  animateCameraTo(getDefaultCamPos(), DEFAULT_TARGET, 950);
}

// ---------- 1-Tap Intro Enter ----------
btnEnter.addEventListener('click', () => {
  if (state.entered) return;
  state.entered = true;

  introEl.classList.add('fade-out');
  miniControlsEl.classList.remove('hidden');
  if (CONFIG.hintText) bottomHintEl.classList.remove('hidden');

  // Bay lướt camera từ xa vào toàn cảnh dải ngân hà
  animateCameraTo(getDefaultCamPos(), DEFAULT_TARGET, 2300);

  // Kích hoạt nhạc nền ngay trong thao tác chạm đầu tiên
  musicEngine.start();
});

// ---------- Lightbox Modal ----------
function openModal(idx) {
  if (idx < 0 || idx >= state.planets.length) return;
  state.activeModalIdx = idx;
  state.modalOpenedAt = performance.now();
  const planet = state.planets[idx];
  modalImg.src = planet.entry.src;
  modalImg.alt = planet.entry.caption;
  modalCaption.textContent = planet.entry.caption;
  modalCaption.classList.toggle('hidden', !planet.entry.caption);
  modalIndex.textContent = `${idx + 1} / ${state.planets.length}`;
  tooltipEl.classList.add('hidden');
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
modalBackdrop.addEventListener('click', () => {
  if (performance.now() - state.modalOpenedAt < 450) return;
  closeModal();
});
modalPrev.addEventListener('click', () => stepModal(-1));
modalNext.addEventListener('click', () => stepModal(1));

// ---------- Sun Wish Modal (Typewriter) ----------
function finishTypingImmediately() {
  if (state.typeTimer) {
    clearTimeout(state.typeTimer);
    state.typeTimer = null;
  }
  wishMessageEl.textContent = state.typeFullText;
  wishMessageEl.classList.remove('typing');
  wishSignatureEl.classList.add('show');
}

function startTypewriter(text, speedMs) {
  if (state.typeTimer) clearTimeout(state.typeTimer);
  state.typeFullText = text;
  wishMessageEl.textContent = '';
  wishMessageEl.classList.add('typing');
  wishSignatureEl.classList.remove('show');

  let idx = 0;
  const step = () => {
    if (!state.wishOpen) return;
    idx++;
    wishMessageEl.textContent = text.slice(0, idx);
    if (idx >= text.length) {
      finishTypingImmediately();
      return;
    }
    const ch = text[idx - 1];
    const pause = ch === '\n' ? speedMs * 8 : (ch === '.' || ch === '!' || ch === '?') ? speedMs * 5 : speedMs;
    state.typeTimer = setTimeout(step, pause);
  };

  state.typeTimer = setTimeout(step, 260);
}

function openWishModal() {
  const wish = CONFIG.sunWish || {};
  wishTitleEl.textContent = wish.title || 'Lời chúc ✦';
  wishSignatureEl.textContent = wish.signature || '';
  state.wishOpen = true;
  state.wishOpenedAt = performance.now();
  tooltipEl.classList.add('hidden');
  wishModalEl.classList.remove('hidden');
  startTypewriter(wish.message || '', wish.typeSpeedMs || 32);
}

function closeWishModal() {
  state.wishOpen = false;
  if (state.typeTimer) {
    clearTimeout(state.typeTimer);
    state.typeTimer = null;
  }
  wishModalEl.classList.add('hidden');
}

wishClose.addEventListener('click', closeWishModal);
wishBackdrop.addEventListener('click', () => {
  if (performance.now() - state.wishOpenedAt < 500) return;
  closeWishModal();
});
wishCardEl.addEventListener('click', (e) => {
  if (performance.now() - state.wishOpenedAt < 500) return;
  if (e.target !== wishClose && state.typeTimer) {
    finishTypingImmediately();
  }
});

const isAnyModalOpen = () => state.activeModalIdx >= 0 || state.wishOpen;

// ---------- Controls & Shortcuts ----------
btnToggleOrbit.addEventListener('click', () => {
  state.orbitRunning = !state.orbitRunning;
  iconOrbit.textContent = state.orbitRunning ? '⏸' : '▶';
});

btnResetCam.addEventListener('click', resetCameraSmooth);

window.addEventListener('keydown', (e) => {
  if (!state.entered) {
    if (e.key === 'Enter' || e.code === 'Space') btnEnter.click();
    return;
  }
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
  }
});

// ---------- Raycasting (Hover & Tap/Click) ----------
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
  if (!state.entered || isAnyModalOpen() || e.pointerType === 'touch') return;
  const hit = hitTestScene(e.clientX, e.clientY);
  state.hoveredSun = hit?.type === 'sun';
  state.hoveredPlanet = hit?.type === 'planet' ? hit.planet : null;

  if (hit) {
    canvas.classList.add('hovering-planet');
    const tipText = hit.type === 'sun'
      ? (CONFIG.sunWish?.tooltip || 'Mặt Trời · Nhấn để mở lời chúc')
      : hit.planet.entry.caption;
    if (tipText) {
      tooltipEl.textContent = tipText;
      tooltipEl.style.left = `${e.clientX}px`;
      tooltipEl.style.top = `${e.clientY}px`;
      tooltipEl.classList.remove('hidden');
    } else {
      tooltipEl.classList.add('hidden');
    }
  } else {
    canvas.classList.remove('hovering-planet');
    tooltipEl.classList.add('hidden');
  }
});

canvas.addEventListener('pointerdown', (e) => {
  pointerDownPos = { x: e.clientX, y: e.clientY };
  if (state.entered) state.cameraAnim = null;
});

canvas.addEventListener('pointerup', (e) => {
  if (!state.entered || isAnyModalOpen()) return;
  const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
  if (moved > 8) return;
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

  const shouldAdvance = state.orbitRunning && !isAnyModalOpen();
  if (shouldAdvance) {
    galaxyGroup.rotation.y += CONFIG.galaxy.rotationSpeed * dt;
    planetsRoot.rotation.y = galaxyGroup.rotation.y;
  }

  const basePulse = 1 + Math.sin(elapsed * 1.8) * 0.04 + (state.hoveredSun ? 0.1 : 0);
  coreGroup.scale.setScalar(coreGroup.scale.x + (basePulse - coreGroup.scale.x) * Math.min(1, dt * 10));

  for (const s of accentStars) {
    const tw = 0.55 + 0.45 * Math.sin(elapsed * s.speed + s.phase);
    s.mat.opacity = 0.35 + tw * 0.65;
    const sc = s.baseScale * (0.82 + tw * 0.32);
    s.sprite.scale.set(sc, sc, 1);
  }

  updateShootingStars(dt);

  for (const p of state.planets) {
    if (shouldAdvance) {
      const floatY = p.baseY + Math.sin(elapsed * 0.85 + p.index * 1.3) * 0.32;
      const swayAngle = p.angle + Math.sin(elapsed * 0.35 + p.index) * 0.015;
      p.planetPivot.position.set(
        Math.cos(swayAngle) * p.orbitRadius,
        floatY,
        Math.sin(swayAngle) * p.orbitRadius
      );
    }

    p.photoSphere.rotation.y += 0.22 * dt;

    const targetScale = state.hoveredPlanet === p ? 1.18 : 1.0;
    const curScale = p.planetPivot.scale.x;
    p.planetPivot.scale.setScalar(curScale + (targetScale - curScale) * Math.min(1, dt * 10));
  }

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
