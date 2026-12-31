import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CONFIG } from './config.js';

// ---------- Mobile Detection & Performance Profile ----------
const IS_MOBILE = window.innerWidth < 768 || /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const PORTRAIT_GRID = IS_MOBILE ? 168 : 232;
const STAR_COUNT = PORTRAIT_GRID * PORTRAIT_GRID; // 53,824 desktop | 28,224 mobile

const PERF = {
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
  portraitStage: 'galaxy', // 'galaxy' | 'portrait'
  portraitReady: false,
  portraitEnteredAt: 0,
  morph: 0,
  morphTarget: 0,
  lastAppliedVis: 1,
  activeModalIdx: -1,
  wishOpen: false,
  hoveredPlanet: null,
  hoveredSun: false,
  hoveredPortrait: false,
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
    const pull = Math.min(1.85, 1.0 / Math.max(0.45, aspect));
    return new THREE.Vector3(0, 32 * pull * 0.82, 58 * pull);
  }
  return new THREE.Vector3(0, 29, 58);
}

function getPortraitCamPos() {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const worldSize = CONFIG.portrait?.worldSize || 22.5;
  const halfFovTan = Math.tan(THREE.MathUtils.degToRad(52 * 0.5));
  // Đảm bảo khung chân dung sao vừa vặn cả chiều ngang điện thoại lẫn màn hình máy tính
  const distForHeight = (worldSize * 0.7) / halfFovTan;
  const distForWidth = (worldSize * 0.66) / (halfFovTan * Math.max(0.44, aspect));
  const dist = Math.max(distForHeight, distForWidth);
  return new THREE.Vector3(0, 0.9, dist);
}

const DEFAULT_TARGET = new THREE.Vector3(0, 0, 0);
const PORTRAIT_TARGET = new THREE.Vector3(0, 0.4, 0);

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

function computeProjScale() {
  const halfFovRad = THREE.MathUtils.degToRad(camera.fov * 0.5);
  return (window.innerHeight * renderer.getPixelRatio() * 0.5) / Math.tan(halfFovRad);
}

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
const nebulaFadeItems = [];

// ---------- Build Morphable Spiral Galaxy <-> 3D Star Portrait ----------
const galaxyGroup = new THREE.Group();
scene.add(galaxyGroup);

let morphGeometry = null;
let morphMaterial = null;
let morphPoints = null;

function buildGalaxy() {
  const cfg = CONFIG.galaxy;
  const starCount = STAR_COUNT;
  const positions = new Float32Array(starCount * 3);
  const galaxyColors = new Float32Array(starCount * 3);
  const portraitPositions = new Float32Array(starCount * 3);
  const portraitColors = new Float32Array(starCount * 4);
  const seeds = new Float32Array(starCount);
  const sizeScales = new Float32Array(starCount);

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
    const i4 = i * 4;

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

    galaxyColors[i3] = tmpColor.r;
    galaxyColors[i3 + 1] = tmpColor.g;
    galaxyColors[i3 + 2] = tmpColor.b;

    portraitPositions[i3] = positions[i3];
    portraitPositions[i3 + 1] = positions[i3 + 1];
    portraitPositions[i3 + 2] = positions[i3 + 2];

    portraitColors[i4] = tmpColor.r;
    portraitColors[i4 + 1] = tmpColor.g;
    portraitColors[i4 + 2] = tmpColor.b;
    portraitColors[i4 + 3] = 1.0;

    seeds[i] = Math.random();
    sizeScales[i] = 1.0;
  }

  // Trộn ngẫu nhiên thứ tự các ngôi sao ngân hà trước khi ánh xạ vào lưới chân dung để sao từ cả 4 nhánh bay đan chéo đều về mọi phần khuôn mặt
  for (let i = starCount - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const i3 = i * 3;
    const j3 = j * 3;
    for (let k = 0; k < 3; k++) {
      const tmpP = positions[i3 + k];
      positions[i3 + k] = positions[j3 + k];
      positions[j3 + k] = tmpP;
      const tmpC = galaxyColors[i3 + k];
      galaxyColors[i3 + k] = galaxyColors[j3 + k];
      galaxyColors[j3 + k] = tmpC;
    }
  }

  morphGeometry = new THREE.BufferGeometry();
  morphGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  morphGeometry.setAttribute('aGalaxyColor', new THREE.BufferAttribute(galaxyColors, 3));
  morphGeometry.setAttribute('aPortraitPos', new THREE.BufferAttribute(portraitPositions, 3));
  morphGeometry.setAttribute('aPortraitColor', new THREE.BufferAttribute(portraitColors, 4));
  morphGeometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  morphGeometry.setAttribute('aSizeScale', new THREE.BufferAttribute(sizeScales, 1));

  const worldSize = CONFIG.portrait?.worldSize || 22.5;
  const cellStep = worldSize / PORTRAIT_GRID;

  morphMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMorph: { value: 0 },
      uGalaxyAngle: { value: 0 },
      uProjScale: { value: computeProjScale() },
      uGalaxySize: { value: IS_MOBILE ? 0.62 : 0.5 },
      uPortraitSize: { value: cellStep * 1.72 },
    },
    vertexShader: `
      attribute vec3 aGalaxyColor;
      attribute vec3 aPortraitPos;
      attribute vec4 aPortraitColor;
      attribute float aSeed;
      attribute float aSizeScale;

      uniform float uTime;
      uniform float uMorph;
      uniform float uGalaxyAngle;
      uniform float uProjScale;
      uniform float uGalaxySize;
      uniform float uPortraitSize;

      varying vec3 vGalaxyColor;
      varying vec4 vPortraitColor;
      varying float vEase;
      varying float vGlint;

      void main() {
        // Độ trễ phân tầng để các sao hội tụ thành làn sóng xoáy mềm mại nhưng vẫn chạm đích đúng 0.0 và 1.0
        float delay = (1.0 - aPortraitColor.a) * 0.20 + aSeed * 0.18;
        float m = clamp((uMorph * 1.38 - delay), 0.0, 1.0);
        float ease = m * m * (3.0 - 2.0 * m);
        vEase = ease;

        // Vị trí trên dải ngân hà đang xoay theo uGalaxyAngle (khớp ma trận rotateY của Three.js)
        float ca = cos(uGalaxyAngle);
        float sa = sin(uGalaxyAngle);
        vec3 gPos = vec3(
          position.x * ca + position.z * sa,
          position.y,
          -position.x * sa + position.z * ca
        );

        // Chuyển động thở & nghiêng 3D nhẹ cho bức chân dung sao
        float swayY = sin(uTime * 0.55) * 0.10;
        float cy = cos(swayY);
        float sy = sin(swayY);
        vec3 rel = aPortraitPos - vec3(0.0, 0.4, 0.0);
        vec3 pPos = vec3(
          rel.x * cy + rel.z * sy,
          rel.y + sin(uTime * 0.9 + aSeed * 12.0) * 0.035,
          -rel.x * sy + rel.z * cy
        ) + vec3(0.0, 0.4, 0.0);

        // Quỹ đạo xoáy lốc giữa chừng khi các ngôi sao tụ về tâm
        float midArc = sin(ease * 3.14159265);
        vec3 mixedPos = mix(gPos, pPos, ease);
        float swirl = midArc * (1.1 + aSeed * 0.85);
        float cs = cos(swirl);
        float ss = sin(swirl);
        vec3 finalPos = vec3(
          mixedPos.x * cs - mixedPos.z * ss,
          mixedPos.y + midArc * (aSeed - 0.5) * 4.2,
          mixedPos.x * ss + mixedPos.z * cs
        );

        vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float tw = 0.5 + 0.5 * sin(uTime * (1.8 + aSeed * 3.2) + aSeed * 50.0);
        vGlint = tw * step(0.84, aSeed);

        float gSize = uGalaxySize * (0.78 + aSeed * 0.48);
        float pSize = uPortraitSize * aSizeScale * (0.90 + tw * 0.20);
        float worldSize = mix(gSize, pSize, ease);

        gl_PointSize = clamp(worldSize * (uProjScale / max(1.0, -mvPosition.z)), 1.0, 40.0);

        vGalaxyColor = aGalaxyColor;
        vPortraitColor = aPortraitColor;
      }
    `,
    fragmentShader: `
      varying vec3 vGalaxyColor;
      varying vec4 vPortraitColor;
      varying float vEase;
      varying float vGlint;

      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv) * 2.0;
        if (d > 1.0) discard;

        float core = smoothstep(1.0, 0.0, d);
        float starGlow = pow(core, 1.7);
        float pinpoint = smoothstep(0.44, 0.0, d);

        // Chế độ ngân hà: alpha = 0 -> Premultiplied blend trở thành Additive nguyên bản
        vec3 gRgb = vGalaxyColor * starGlow * 0.92;
        vec4 gOut = vec4(gRgb, 0.0);

        // Chế độ chân dung sao: Premultiplied alpha giúp giữ rõ cả tóc đen, hàng mi lẫn vùng sáng lấp lánh
        float pMask = vPortraitColor.a;
        float pAlpha = clamp((starGlow * 0.74 + pinpoint * 0.40) * pMask, 0.0, 0.96);
        vec3 pCol = vPortraitColor.rgb + vec3(1.0, 0.97, 0.88) * (pinpoint * vGlint * 0.26);
        vec4 pOut = vec4(pCol * pAlpha, pAlpha);

        gl_FragColor = mix(gOut, pOut, vEase);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });

  morphPoints = new THREE.Points(morphGeometry, morphMaterial);
  morphPoints.frustumCulled = false;
  scene.add(morphPoints);

  // Nebula glow clouds dọc theo chiều dày 3D
  const nebCount = PERF.nebulaCount;
  const nebPalette = [0xfde68a, 0xc084fc, 0x818cf8, 0x38bdf8];
  for (let i = 0; i < nebCount; i++) {
    const t = Math.pow(Math.random(), 0.78);
    const r = 5 + t * (cfg.radius * 0.84);
    const ang = ((i % cfg.branches) / cfg.branches) * Math.PI * 2 + r * cfg.spin * 0.068 + (Math.random() - 0.5) * 0.6;
    const colorIdx = t < 0.25 ? 0 : (t < 0.58 ? 1 : (i % 2 === 0 ? 2 : 3));
    const baseOp = t < 0.25 ? 0.16 : 0.19;
    const spriteMat = new THREE.SpriteMaterial({
      map: nebulaSprite,
      color: nebPalette[colorIdx],
      transparent: true,
      opacity: baseOp,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sp = new THREE.Sprite(spriteMat);
    const ySpread = thick * (0.75 * (1 - t * 0.45));
    sp.position.set(Math.cos(ang) * r, gauss() * ySpread, Math.sin(ang) * r);
    const scale = 14 + t * 13 + Math.random() * 8;
    sp.scale.set(scale, scale, 1);
    galaxyGroup.add(sp);
    nebulaFadeItems.push({ mat: spriteMat, baseOpacity: baseOp });
  }
}

// ---------- Build 3D Star Portrait Target Coordinates from portrait.jpg ----------
function smoothstepJs(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

async function loadPortraitIntoStars() {
  const src = CONFIG.portrait?.src || './portrait.jpg';
  try {
    const img = await loadImage(src);
    const G = PORTRAIT_GRID;
    const c = document.createElement('canvas');
    c.width = G;
    c.height = G;
    const ctx = c.getContext('2d', { willReadFrequently: true });

    // Cover-crop vuông căn giữa khuôn mặt
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const scale = Math.max(G / iw, G / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (G - dw) / 2;
    const dy = ih > iw ? (G - dh) * 0.22 : (G - dh) / 2;
    ctx.drawImage(img, dx, dy, dw, dh);

    const data = ctx.getImageData(0, 0, G, G).data;
    const total = G * G;
    const lum = new Float32Array(total);
    const satDiff = new Float32Array(total);

    for (let i = 0; i < total; i++) {
      const r = data[i * 4] / 255;
      const g = data[i * 4 + 1] / 255;
      const b = data[i * 4 + 2] / 255;
      lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
      satDiff[i] = Math.max(r, g, b) - Math.min(r, g, b);
    }

    // Separable box-blur bán kính 4 để lấy độ cao nổi khối 3D mềm mại trên khuôn mặt
    const tmpBlur = new Float32Array(total);
    const blurLum = new Float32Array(total);
    const R = 4;
    for (let y = 0; y < G; y++) {
      for (let x = 0; x < G; x++) {
        let sum = 0;
        let cnt = 0;
        for (let k = -R; k <= R; k++) {
          const nx = x + k;
          if (nx >= 0 && nx < G) {
            sum += lum[y * G + nx];
            cnt++;
          }
        }
        tmpBlur[y * G + x] = sum / cnt;
      }
    }
    for (let y = 0; y < G; y++) {
      for (let x = 0; x < G; x++) {
        let sum = 0;
        let cnt = 0;
        for (let k = -R; k <= R; k++) {
          const ny = y + k;
          if (ny >= 0 && ny < G) {
            sum += tmpBlur[ny * G + x];
            cnt++;
          }
        }
        blurLum[y * G + x] = sum / cnt;
      }
    }

    const posAttr = morphGeometry.getAttribute('aPortraitPos');
    const colAttr = morphGeometry.getAttribute('aPortraitColor');
    const scaleAttr = morphGeometry.getAttribute('aSizeScale');

    const pPos = posAttr.array;
    const pCol = colAttr.array;
    const pScale = scaleAttr.array;

    const worldSize = CONFIG.portrait?.worldSize || 22.5;
    const depthScale = CONFIG.portrait?.depth || 3.2;
    const cellStep = worldSize / G;

    const haloTints = [
      [1.0, 0.9, 0.72],
      [0.78, 0.58, 0.98],
      [0.45, 0.88, 0.98],
      [0.95, 0.75, 0.92],
    ];

    for (let gy = 0; gy < G; gy++) {
      for (let gx = 0; gx < G; gx++) {
        const idx = gy * G + gx;
        const i3 = idx * 3;
        const i4 = idx * 4;

        const u = (gx + 0.5) / G;
        const v = (gy + 0.5) / G;

        const r = data[i4] / 255;
        const g = data[i4 + 1] / 255;
        const b = data[i4 + 2] / 255;
        const l = lum[idx];
        const bl = blurLum[idx];
        const sd = satDiff[idx];

        // Độ sắc cạnh cục bộ (mi mắt, nụ cười, ngón tay, lọn tóc)
        const lx0 = lum[gy * G + Math.max(0, gx - 1)];
        const lx1 = lum[gy * G + Math.min(G - 1, gx + 1)];
        const ly0 = lum[Math.max(0, gy - 1) * G + gx];
        const ly1 = lum[Math.min(G - 1, gy + 1) * G + gx];
        const edge = Math.min(1, (Math.abs(lx1 - lx0) + Math.abs(ly1 - ly0)) * 2.2);

        // Nhận diện nền tường trắng xám phẳng (bảo toàn 100% khuôn mặt, kẹp tóc, bàn tay thả tim và cổ áo)
        const headEllipse = Math.pow((u - 0.57) / 0.165, 2) + Math.pow((v - 0.35) / 0.25, 2);
        const inProtectedSubject = headEllipse < 1.0 || (v > 0.57 && u > 0.06 && u < 0.94);
        const brightNeutral = inProtectedSubject
          ? 0
          : smoothstepJs(0.67, 0.77, l) * (1 - smoothstepJs(0.032, 0.072, sd));

        const ovalDist = Math.hypot((u - 0.50) / 0.51, (v - 0.52) / 0.53);
        const vignette = smoothstepJs(0.76, 1.03, ovalDist);
        const bgWeight = Math.max(brightNeutral, vignette);

        if (bgWeight > 0.58) {
          // Chuyển các hạt nền tường thành vòng sao lơ lửng bao quanh bức chân dung 3D
          const ang = Math.random() * Math.PI * 2;
          const rad = 12.2 + Math.pow(Math.random(), 0.75) * 24;
          pPos[i3] = Math.cos(ang) * rad;
          pPos[i3 + 1] = 0.4 + (Math.random() - 0.5) * 21;
          pPos[i3 + 2] = (Math.random() - 0.5) * 15 - 2.2;

          const tint = haloTints[idx % haloTints.length];
          pCol[i4] = tint[0];
          pCol[i4 + 1] = tint[1];
          pCol[i4 + 2] = tint[2];
          pCol[i4 + 3] = 0.20 + Math.random() * 0.22;
          pScale[idx] = 0.58 + Math.random() * 0.42;
        } else {
          // Sao tạo hình chân dung 3D
          const jx = (Math.random() - 0.5) * cellStep * 0.52;
          const jy = (Math.random() - 0.5) * cellStep * 0.52;
          pPos[i3] = (u - 0.5) * worldSize + jx;
          pPos[i3 + 1] = (0.5 - v) * worldSize + 0.4 + jy;

          // Khối nổi 3D: vòm đầu/vai kết hợp độ sáng đã làm mượt để mũi, má, bàn tay nổi tự nhiên
          const dome = Math.max(0, 1 - (Math.pow((u - 0.53) / 0.43, 2) + Math.pow((v - 0.47) / 0.49, 2)));
          pPos[i3 + 2] = ((dome * 0.55 + bl * 0.45) - 0.35) * depthScale - bgWeight * 1.6 + (Math.random() - 0.5) * 0.07;

          // Tái tạo màu sao: unsharp nhẹ giúp hàng mi & đường cười rõ nét, tóc đen ánh xanh đêm ngân hà
          const unsharp = (l - bl) * 0.36;
          const shadowLift = 1 - smoothstepJs(0.05, 0.26, l);
          const cr = Math.min(0.95, Math.max(0.06, Math.pow(r, 0.95) * 0.81 + unsharp + shadowLift * 0.075));
          const cg = Math.min(0.95, Math.max(0.06, Math.pow(g, 0.95) * 0.81 + unsharp + shadowLift * 0.085));
          const cb = Math.min(0.98, Math.max(0.10, Math.pow(b, 0.95) * 0.83 + unsharp + shadowLift * 0.155));

          pCol[i4] = cr;
          pCol[i4 + 1] = cg;
          pCol[i4 + 2] = cb;
          pCol[i4 + 3] = (1 - smoothstepJs(0.22, 0.58, bgWeight)) * 0.96;

          pScale[idx] = 0.92 + (edge > 0.16 && l >= bl ? 0.24 : 0) + Math.random() * 0.15;
        }
      }
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    scaleAttr.needsUpdate = true;
    state.portraitReady = true;
  } catch {
    state.portraitReady = false;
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
      radius: r,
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
    1.0, 0.98, 0.92,
    0.45, 0.72, 1.0,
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

    s.mat.opacity = t < 0.18 ? (t / 0.18) * 0.92 : (1 - (t - 0.18) / 0.82) * 0.92;
  }
}

for (let i = 0; i < (IS_MOBILE ? 2 : 3); i++) {
  shootingStars.push(createShootingStar());
}

// ---------- Galactic Core (Sun) & Portrait Hit Volume ----------
const coreGroup = new THREE.Group();
scene.add(coreGroup);
const sunHitMesh = new THREE.Mesh(
  new THREE.SphereGeometry(IS_MOBILE ? 4.2 : 3.4, 20, 20),
  new THREE.MeshBasicMaterial({ visible: false })
);
sunHitMesh.userData.isSun = true;
coreGroup.add(sunHitMesh);

const portraitHitMesh = new THREE.Mesh(
  new THREE.SphereGeometry(11.5, 18, 18),
  new THREE.MeshBasicMaterial({ visible: false })
);
portraitHitMesh.position.set(0, 0.4, 0);
portraitHitMesh.userData.isPortrait = true;
scene.add(portraitHitMesh);

let coreSphereMat = null;
let coreHalo1Mat = null;
let coreHalo2Mat = null;
{
  coreSphereMat = new THREE.MeshBasicMaterial({ color: 0xfff0d4, transparent: true, opacity: 1 });
  const coreSphere = new THREE.Mesh(new THREE.SphereGeometry(2.4, 32, 32), coreSphereMat);
  coreGroup.add(coreSphere);

  coreHalo1Mat = new THREE.SpriteMaterial({
    map: createGlowTexture('rgba(255,244,214,0.95)', 'rgba(251,191,36,0.38)', 'rgba(0,0,0,0)'),
    transparent: true,
    opacity: 1,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const halo1 = new THREE.Sprite(coreHalo1Mat);
  halo1.scale.set(14, 14, 1);
  coreGroup.add(halo1);

  coreHalo2Mat = new THREE.SpriteMaterial({
    map: createGlowTexture('rgba(196,181,253,0.45)', 'rgba(124,58,237,0.14)', 'rgba(0,0,0,0)'),
    transparent: true,
    opacity: 1,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const halo2 = new THREE.Sprite(coreHalo2Mat);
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
    if (audioEl) audioEl.pause();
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

// ---------- Filter out raw filenames ----------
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
    if (/^https?:\/\//i.test(src)) {
      try {
        if (new URL(src, window.location.href).origin !== window.location.origin) {
          img.crossOrigin = 'anonymous';
        }
      } catch {}
    }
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

    const fadeItems = [];

    const auraMat = new THREE.SpriteMaterial({
      map: starSprite,
      color: accent,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const auraSprite = new THREE.Sprite(auraMat);
    auraSprite.scale.set(planetRadius * 4.2, planetRadius * 4.2, 1);
    planetPivot.add(auraSprite);
    fadeItems.push({ mat: auraMat, baseOpacity: 0.34 });

    const orbTex = createSquarePhotoTexture(img, true);
    const sphereTex = createSquarePhotoTexture(img, false);

    // Mode 1: Crystal Orb
    const orbGroup = new THREE.Group();
    const photoSpriteMat = new THREE.SpriteMaterial({
      map: orbTex,
      transparent: true,
      opacity: 1,
      depthWrite: true,
    });
    const photoSprite = new THREE.Sprite(photoSpriteMat);
    photoSprite.scale.set(planetRadius * 1.9, planetRadius * 1.9, 1);
    orbGroup.add(photoSprite);
    fadeItems.push({ mat: photoSpriteMat, baseOpacity: 1 });

    const glassShellMat = createAtmosphereMaterial(accent, 0.78);
    const glassShell = new THREE.Mesh(
      new THREE.SphereGeometry(planetRadius * 1.07, IS_MOBILE ? 22 : 32, IS_MOBILE ? 22 : 32),
      glassShellMat
    );
    orbGroup.add(glassShell);
    planetPivot.add(orbGroup);
    fadeItems.push({ mat: glassShellMat, baseOpacity: 0.78, isShader: true });

    // Mode 2: Textured 3D Sphere
    const sphereGroup = new THREE.Group();
    const photoSphereMat = new THREE.MeshStandardMaterial({
      map: sphereTex,
      roughness: 0.45,
      metalness: 0.08,
      transparent: true,
      opacity: 1,
    });
    const photoSphere = new THREE.Mesh(
      new THREE.SphereGeometry(planetRadius, IS_MOBILE ? 24 : 40, IS_MOBILE ? 24 : 40),
      photoSphereMat
    );
    sphereGroup.add(photoSphere);
    fadeItems.push({ mat: photoSphereMat, baseOpacity: 1 });

    const sphereHaloMat = createAtmosphereMaterial(accent, 0.68);
    const sphereHalo = new THREE.Mesh(
      new THREE.SphereGeometry(planetRadius * 1.11, IS_MOBILE ? 20 : 32, IS_MOBILE ? 20 : 32),
      sphereHaloMat
    );
    sphereGroup.add(sphereHalo);
    planetPivot.add(sphereGroup);
    fadeItems.push({ mat: sphereHaloMat, baseOpacity: 0.68, isShader: true });

    // Planetary ring
    if ((orderIdx + 1) % 2 === 0 && pCfg.ringChance > 0) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: accent,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(planetRadius * 1.28, planetRadius * 1.64, IS_MOBILE ? 40 : 64),
        ringMat
      );
      ring.rotation.x = Math.PI / 2 - 0.3;
      ring.rotation.y = (orderIdx % 3) * 0.4;
      planetPivot.add(ring);
      fadeItems.push({ mat: ringMat, baseOpacity: 0.22 });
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
      loadedSrc: img.currentSrc || img.src || entry.src,
      orbitGroup,
      planetPivot,
      orbGroup,
      sphereGroup,
      photoSphere,
      hitMesh,
      fadeItems,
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

// Ẩn mượt hành tinh & lõi Mặt Trời khi các ngôi sao hội tụ thành chân dung để không che khuất khuôn mặt
function applyMorphSceneVisibility(morphVal) {
  const vis = 1 - smoothstepJs(0.0, 0.55, morphVal);
  if (Math.abs(vis - state.lastAppliedVis) < 0.002) return;
  state.lastAppliedVis = vis;

  const showGalaxyObjects = vis > 0.01;
  planetsRoot.visible = showGalaxyObjects;
  coreGroup.visible = showGalaxyObjects;
  coreLight.intensity = 4.5 * vis;

  if (coreSphereMat) coreSphereMat.opacity = vis;
  if (coreHalo1Mat) coreHalo1Mat.opacity = vis;
  if (coreHalo2Mat) coreHalo2Mat.opacity = vis;

  for (const item of nebulaFadeItems) {
    item.mat.opacity = item.baseOpacity * (0.15 + 0.85 * vis);
  }

  if (showGalaxyObjects) {
    for (const p of state.planets) {
      for (const f of p.fadeItems) {
        if (f.isShader) f.mat.uniforms.uOpacity.value = f.baseOpacity * vis;
        else f.mat.opacity = f.baseOpacity * vis;
      }
    }
  }
}

// ---------- Load Manifest & Portrait ----------
async function initPhotos() {
  const portraitPromise = loadPortraitIntoStars();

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
    await Promise.all([buildPlanetsFromEntries(entries), portraitPromise]);
  } catch {
    const demos = DEMO_PALETTES.map((pal, i) => ({
      src: createDemoPhotoUrl(i, `✦ #${i + 1}`, pal),
      caption: '',
    }));
    await Promise.all([buildPlanetsFromEntries(demos), portraitPromise]);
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

// ---------- Portrait Convergence Stage <-> Galaxy Stage ----------
function enterPortraitStage() {
  if (!state.portraitReady) {
    openWishModal();
    return;
  }
  state.portraitStage = 'portrait';
  state.morphTarget = 1;
  state.portraitEnteredAt = performance.now();
  state.hoveredSun = false;
  state.hoveredPlanet = null;
  tooltipEl.classList.add('hidden');

  if (CONFIG.portrait?.hintText) {
    bottomHintEl.textContent = CONFIG.portrait.hintText;
    bottomHintEl.classList.remove('hidden');
  }

  animateCameraTo(getPortraitCamPos(), PORTRAIT_TARGET, 2100);
}

function exitPortraitStage() {
  state.portraitStage = 'galaxy';
  state.morphTarget = 0;
  state.hoveredPortrait = false;
  tooltipEl.classList.add('hidden');

  if (CONFIG.hintText) {
    bottomHintEl.textContent = CONFIG.hintText;
    bottomHintEl.classList.remove('hidden');
  } else {
    bottomHintEl.classList.add('hidden');
  }

  animateCameraTo(getDefaultCamPos(), DEFAULT_TARGET, 1750);
}

function resetCameraSmooth() {
  if (state.portraitStage === 'portrait') {
    exitPortraitStage();
  } else {
    animateCameraTo(getDefaultCamPos(), DEFAULT_TARGET, 950);
  }
}

// ---------- 1-Tap Intro Enter ----------
btnEnter.addEventListener('click', () => {
  if (state.entered) return;
  state.entered = true;

  introEl.classList.add('fade-out');
  miniControlsEl.classList.remove('hidden');
  if (CONFIG.hintText) bottomHintEl.classList.remove('hidden');

  animateCameraTo(getDefaultCamPos(), DEFAULT_TARGET, 2300);
  musicEngine.start();
});

// ---------- Lightbox Modal ----------
function openModal(idx) {
  if (idx < 0 || idx >= state.planets.length) return;
  state.activeModalIdx = idx;
  state.modalOpenedAt = performance.now();
  const planet = state.planets[idx];
  modalImg.src = planet.loadedSrc || planet.entry.src;
  modalImg.alt = planet.entry.caption || '';
  modalCaption.textContent = planet.entry.caption || '';
  modalCaption.classList.toggle('hidden', !planet.entry.caption);
  modalIndex.textContent = `${idx + 1} / ${state.planets.length}`;
  tooltipEl.classList.add('hidden');
  modalEl.classList.remove('hidden');
}

function closeModal() {
  state.activeModalIdx = -1;
  modalEl.classList.add('hidden');
}

modalClose.addEventListener('click', closeModal);
modalBackdrop.addEventListener('click', () => {
  if (performance.now() - state.modalOpenedAt < 450) return;
  closeModal();
});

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
  // Sau khi đọc xong lời chúc và đóng lại, các ngôi sao tan nhẹ trở về dải ngân hà
  if (state.portraitStage === 'portrait') {
    exitPortraitStage();
  }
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
    else if (state.portraitStage === 'portrait') exitPortraitStage();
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

  if (state.portraitStage === 'portrait') {
    const hits = raycaster.intersectObjects([portraitHitMesh], false);
    return hits.length > 0 ? { type: 'portrait' } : null;
  }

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
  state.hoveredPortrait = hit?.type === 'portrait';
  state.hoveredPlanet = hit?.type === 'planet' ? hit.planet : null;

  if (hit) {
    canvas.classList.add('hovering-planet');
    let tipText = '';
    if (hit.type === 'sun') {
      tipText = CONFIG.sunWish?.tooltip || 'Mặt Trời · Nhấn để xem điều bất ngờ';
    } else if (hit.type === 'portrait') {
      tipText = CONFIG.portrait?.tooltip || 'Chạm lần nữa để mở lời chúc ✦';
    } else {
      tipText = hit.planet.entry.caption;
    }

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
  if (hit?.type === 'sun') {
    enterPortraitStage();
  } else if (hit?.type === 'portrait') {
    // Chặn chạm đúp ngay lúc sao mới bắt đầu bay về tâm
    if (performance.now() - state.portraitEnteredAt < 750) return;
    openWishModal();
  } else if (hit?.type === 'planet') {
    openModal(hit.planet.index);
  }
});

// ---------- Resize ----------
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  if (morphMaterial) {
    morphMaterial.uniforms.uProjScale.value = computeProjScale();
  }
});

// ---------- Render Loop ----------
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  // Chuyển mượt uMorph giữa 0 (dải ngân hà) và 1 (chân dung 3D bằng sao)
  if (state.morph !== state.morphTarget) {
    const speed = state.morphTarget > state.morph ? 0.46 : 0.56;
    if (state.morph < state.morphTarget) {
      state.morph = Math.min(state.morphTarget, state.morph + dt * speed);
    } else {
      state.morph = Math.max(state.morphTarget, state.morph - dt * speed);
    }
    applyMorphSceneVisibility(state.morph);
  }

  const shouldAdvance = state.orbitRunning && !isAnyModalOpen() && state.portraitStage === 'galaxy';
  if (shouldAdvance) {
    galaxyGroup.rotation.y += CONFIG.galaxy.rotationSpeed * dt;
    planetsRoot.rotation.y = galaxyGroup.rotation.y;
  }

  if (morphMaterial) {
    morphMaterial.uniforms.uTime.value = elapsed;
    morphMaterial.uniforms.uMorph.value = state.morph;
    morphMaterial.uniforms.uGalaxyAngle.value = galaxyGroup.rotation.y;
  }

  const basePulse = 1 + Math.sin(elapsed * 1.8) * 0.04 + (state.hoveredSun ? 0.1 : 0);
  coreGroup.scale.setScalar(coreGroup.scale.x + (basePulse - coreGroup.scale.x) * Math.min(1, dt * 10));

  const innerDim = 1 - smoothstepJs(0.0, 0.5, state.morph);
  for (const s of accentStars) {
    const tw = 0.55 + 0.45 * Math.sin(elapsed * s.speed + s.phase);
    const centerMask = s.radius < 22 ? innerDim : 1.0;
    s.mat.opacity = (0.35 + tw * 0.65) * centerMask;
    const sc = s.baseScale * (0.82 + tw * 0.32);
    s.sprite.scale.set(sc, sc, 1);
  }

  updateShootingStars(dt);

  if (planetsRoot.visible) {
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
