// FILE: js/pet-overlay.js
import {
  scanPlatformsFromRects,
  solveParabolicJump,
  planLedgePath,
  stepBodyPhysics,
  stepPropPhysics,
} from './pet-physics.js';
import {
  pickNextScenario,
  SCENARIO_DEFS,
} from './pet-scenarios.js';
import {
  createPetRigRenderer,
  resolveRigPoseKey,
} from './pet-rig-renderer.js';

const SPRITE_BASE = './assets/pet/sprites/';
const GIF_BASE = './assets/pet/gifs/';
const PLATFORM_SELECTOR = '.card, .week-col, .week-ev-card, .day-event-card, .event-row, .tt-lesson, [data-pet-focus]';

const GIF_SPRITES = new Set([
  'idle_sit',
  'walk',
  'doze_nod',
  'sleep_curl',
  'groom_lick',
  'eat',
  'drink',
  'box',
  'wheel',
  'plush',
  'wand',
  'catnip',
  'glass_walk',
  'glass_tap',
  'glass_walk_back',
]);

const SPRITE_NAMES = [
  'idle_sit',
  'walk',
  'doze_nod',
  'sleep_curl',
  'groom_lick',
  'eat',
  'drink',
  'box',
  'wheel',
  'plush',
  'wand',
  'catnip',
  'glass_walk',
  'glass_tap',
  'glass_walk_back',
  'jump_up',
  'fall_down',
  'pounce_bat',
  'yarn_ball',
];

const SPRITE_VISUAL_SCALE = {
  idle_sit: 1.0,
  doze_nod: 1.0,
  sleep_curl: 1.0,
  groom_lick: 1.04,
  walk: 1.10,
  jump_up: 0.86,
  fall_down: 0.86,
  pounce_bat: 0.84,
  eat: 1.12,
  drink: 1.12,
  plush: 1.10,
  catnip: 1.22,
  box: 1.28,
  wand: 1.34,
  wheel: 1.48,
  glass_walk: 1.0,
  glass_tap: 1.0,
  glass_walk_back: 1.0,
};

const DEFAULT_DURATIONS = {
  ledge_tour: 8.5,
  card_hop: 8.5,
  roam: 7.5,
  wheel_sprint: 6.8,
  yarn_chase: 8.2,
  yarn_ledge_drop: 9.0,
  feather_hunt: 8.4,
  box_fits_sits: 8.8,
  plush_cuddle_kick: 7.8,
  catnip_bliss: 7.6,
  snack_time: 6.8,
  water_break: 6.2,
  power_nap: 9.2,
  groom_break: 6.4,
  fourth_wall_tap: 6.4,
};

const PET_WIDTH = 118;
const PET_HEIGHT = 118;
const PET_HALF_W = PET_WIDTH / 2;
const SCENE_WIDTH = 162;
const SCENE_HEIGHT = 162;
const GRAVITY = 1450;
const WALK_SPEED = 118;
const SPRINT_SPEED = 192;
const FOURTH_WALL_SCALE = 2.1;
const RESCAN_INTERVAL = 0.65;

const SVG_NS = 'http://www.w3.org/2000/svg';

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}

function easeOutCubic(t) {
  const c = clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

function spriteUrl(name) {
  return GIF_SPRITES.has(name) ? `${GIF_BASE}${name}.gif` : `${SPRITE_BASE}${name}.webp`;
}

function createSvgElement(viewBox, className) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  if (className) svg.setAttribute('class', className);
  return svg;
}

function createHeartSvg() {
  const svg = createSvgElement('0 0 24 24');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute(
    'd',
    'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z'
  );
  path.setAttribute('fill', 'currentColor');
  svg.appendChild(path);
  return svg;
}

function createSparkleSvg() {
  const svg = createSvgElement('0 0 24 24');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute(
    'd',
    'M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4L12 2z'
  );
  path.setAttribute('fill', 'currentColor');
  svg.appendChild(path);
  return svg;
}

function createZzzSvg() {
  const svg = createSvgElement('0 0 24 24');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M5 6h14L5 18h14');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2.8');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(path);
  return svg;
}

function createPawprintSvg() {
  const svg = createSvgElement('0 0 64 64');
  const shapes = [
    { tag: 'ellipse', attrs: { cx: '32', cy: '42', rx: '14', ry: '11' } },
    { tag: 'ellipse', attrs: { cx: '16', cy: '27', rx: '6', ry: '7.5', transform: 'rotate(-18 16 27)' } },
    { tag: 'ellipse', attrs: { cx: '26', cy: '18', rx: '5.8', ry: '7.5', transform: 'rotate(-6 26 18)' } },
    { tag: 'ellipse', attrs: { cx: '38', cy: '18', rx: '5.8', ry: '7.5', transform: 'rotate(6 38 18)' } },
    { tag: 'ellipse', attrs: { cx: '48', cy: '27', rx: '6', ry: '7.5', transform: 'rotate(18 48 27)' } },
  ];
  for (const s of shapes) {
    const el = document.createElementNS(SVG_NS, s.tag);
    for (const [k, v] of Object.entries(s.attrs)) {
      el.setAttribute(k, v);
    }
    el.setAttribute('fill', 'currentColor');
    svg.appendChild(el);
  }
  return svg;
}

function lookupScenarioDef(id) {
  if (!id) return null;
  if (Array.isArray(SCENARIO_DEFS)) {
    return SCENARIO_DEFS.find((def) => def && def.id === id) || null;
  }
  if (SCENARIO_DEFS && typeof SCENARIO_DEFS === 'object') {
    return SCENARIO_DEFS[id] || null;
  }
  return null;
}

function normalizePlatform(raw, index, vw, vh) {
  if (!raw || typeof raw !== 'object') return null;
  const left = Number.isFinite(raw.left)
    ? raw.left
    : Number.isFinite(raw.x)
      ? raw.x
      : 0;
  const width = Number.isFinite(raw.width)
    ? raw.width
    : Number.isFinite(raw.right)
      ? raw.right - left
      : 0;
  const right = Number.isFinite(raw.right) ? raw.right : left + width;
  const top = Number.isFinite(raw.top)
    ? raw.top
    : Number.isFinite(raw.y)
      ? raw.y
      : vh - 6;
  const bottom = Number.isFinite(raw.bottom) ? raw.bottom : top + (raw.height || 18);
  if (width < 40) return null;
  return {
    ...raw,
    id: raw.id ?? `plat_${index}`,
    left,
    right,
    top,
    bottom,
    x: left,
    y: top,
    width,
    height: Math.max(6, bottom - top),
    centerX: left + width / 2,
    isFloor: Boolean(raw.kind === 'floor' || raw.id === 'floor' || raw.isFloor || top >= vh - 16),
  };
}

function createFloorPlatform(vw, vh) {
  const top = Math.max(120, vh - 6);
  return {
    id: '__floor__',
    left: 10,
    right: Math.max(120, vw - 10),
    top,
    bottom: vh,
    x: 10,
    y: top,
    width: Math.max(100, vw - 20),
    height: 6,
    centerX: vw / 2,
    isFloor: true,
  };
}

export function createPetOverlay({
  getActivePageEl,
  getContext,
  initialEnabled = true,
} = {}) {
  const existingStage = document.getElementById('petStage');
  if (existingStage && existingStage.parentNode) {
    existingStage.parentNode.removeChild(existingStage);
  }

  const stageEl = document.createElement('div');
  stageEl.id = 'petStage';
  stageEl.className = 'pet-stage';
  stageEl.setAttribute('aria-hidden', initialEnabled ? 'false' : 'true');

  const actorEl = document.createElement('div');
  actorEl.className = 'pet-actor';

  const spriteBtnEl = document.createElement('button');
  spriteBtnEl.type = 'button';
  spriteBtnEl.className = 'pet-sprite-btn';
  spriteBtnEl.setAttribute('aria-label', 'Pet the calico kitten');

  const spriteImgEl = document.createElement('img');
  spriteImgEl.className = 'pet-sprite-img';
  spriteImgEl.alt = '';
  spriteImgEl.draggable = false;
  spriteImgEl.decoding = 'async';

  const rigCanvasEl = document.createElement('canvas');
  rigCanvasEl.className = 'pet-rig-canvas';
  rigCanvasEl.setAttribute('aria-hidden', 'true');

  spriteBtnEl.appendChild(spriteImgEl);
  spriteBtnEl.appendChild(rigCanvasEl);
  actorEl.appendChild(spriteBtnEl);
  stageEl.appendChild(actorEl);
  document.body.appendChild(stageEl);

  const rigRenderer = createPetRigRenderer({ canvas: rigCanvasEl });
  let isRigMode = false;

  const FALLBACK_PRELOAD_NAMES = new Set([
    'groom_lick',
    'sleep_curl',
    'plush',
    'catnip',
    'glass_walk',
    'glass_tap',
    'glass_walk_back',
    'yarn_ball',
  ]);
  const spriteCache = new Map();
  function ensureSpriteCached(name) {
    if (!name || spriteCache.has(name)) return spriteCache.get(name);
    const img = new Image();
    img.decoding = 'async';
    img.src = spriteUrl(name);
    spriteCache.set(name, img);
    return img;
  }

  const reducedMotionQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  let reducedMotion = Boolean(reducedMotionQuery && reducedMotionQuery.matches);
  let enabled = Boolean(initialEnabled);
  let destroyed = false;
  let rafId = 0;
  let lastFrameTime = 0;
  let rescanTimer = 0;
  let layoutDirty = true;
  let currentSpriteName = '';

  let viewport = {
    width: window.innerWidth || 1024,
    height: window.innerHeight || 768,
  };

  let platforms = [createFloorPlatform(viewport.width, viewport.height)];

  const body = {
    x: Math.round(viewport.width * 0.5),
    y: viewport.height - 6,
    vx: 0,
    vy: 0,
    width: PET_WIDTH,
    height: PET_HEIGHT,
    gravity: GRAVITY,
    facing: 1,
    onGround: true,
    grounded: true,
    platformId: '__floor__',
    scale: 1,
    squashX: 1,
    squashY: 1,
    tiltDeg: 0,
    offsetY: 0,
    bobbing: false,
    fourthWall: false,
  };

  let walkFrameClock = 0;
  let activeProps = [];
  let activeEffects = [];
  let recentScenarios = [];

  let scenario = null;
  let navQueue = [];
  let activeJump = null;
  let idleCooldown = 0.5;
  let lastContext = {};
  let lastFocusKey = null;
  let lastActivePage = null;

  const pointer = {
    active: false,
    id: null,
    mode: null, // 'pending' | 'pet' | 'drag'
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    downAt: 0,
    dirChanges: 0,
    lastDir: 0,
    petEmitTimer: 0,
    vx: 0,
    vy: 0,
  };

  function syncToggleButton() {
    const btn = document.getElementById('petToggleBtn');
    if (btn) {
      btn.classList.toggle('is-active', enabled);
      btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    }
  }

  function setSprite(name) {
    const resolved = SPRITE_NAMES.includes(name) ? name : 'idle_sit';
    if (currentSpriteName === resolved) return;
    currentSpriteName = resolved;
  }

  function getWalkSprite() {
    return 'walk';
  }

  function getPlatformById(id) {
    if (!id) return null;
    return platforms.find((p) => p.id === id) || null;
  }

  function getFloorPlatform() {
    return platforms.find((p) => p.isFloor) || platforms[platforms.length - 1];
  }

  function getCurrentPlatform() {
    const direct = getPlatformById(body.platformId);
    if (direct) return direct;
    let best = null;
    let bestDist = Infinity;
    for (const p of platforms) {
      if (body.x >= p.left - 18 && body.x <= p.right + 18) {
        const dy = Math.abs(p.top - body.y);
        if (dy < bestDist) {
          bestDist = dy;
          best = p;
        }
      }
    }
    return best || getFloorPlatform();
  }

  function scanPlatforms() {
    viewport = {
      width: window.innerWidth || 1024,
      height: window.innerHeight || 768,
    };

    const pageEl = typeof getActivePageEl === 'function' ? getActivePageEl() : document.body;
    const rawRects = [];
    const focusMetaById = new Map();

    if (pageEl && typeof pageEl.querySelectorAll === 'function') {
      const nodes = pageEl.querySelectorAll(PLATFORM_SELECTOR);
      let idx = 0;
      for (const el of nodes) {
        if (!el || el.closest('#petStage')) continue;
        const rect = el.getBoundingClientRect();
        const isFocus = Boolean(el.dataset && el.dataset.petFocus);
        if (rect.width < 56 || rect.height < 14) continue;
        if (rect.right < 20 || rect.left > viewport.width - 20) continue;

        let perchY = rect.top;
        if (isFocus) {
          if (rect.top >= PET_HEIGHT + 8 && rect.top <= viewport.height - 10) {
            perchY = rect.top;
          } else if (rect.bottom >= PET_HEIGHT + 8 && rect.bottom <= viewport.height - 6) {
            perchY = rect.bottom;
          } else {
            perchY = clamp(rect.bottom, PET_HEIGHT + 8, viewport.height - 6);
          }
        } else {
          if (rect.top < PET_HEIGHT + 8 || rect.top > viewport.height - 10) continue;
        }

        const cs = window.getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) <= 0.05) {
          continue;
        }

        const clippedLeft = clamp(rect.left, 8, viewport.width - 8);
        const clippedRight = clamp(rect.right, 8, viewport.width - 8);
        if (clippedRight - clippedLeft < 52) continue;

        const rectId = isFocus ? `focus_${idx}` : (el.id || `card_${idx}`);
        if (isFocus) {
          focusMetaById.set(rectId, {
            isFocusTarget: true,
            focusKind: el.dataset.petFocus,
            focusPriority: parseInt(el.dataset.petPriority, 10) || 2,
          });
        }

        rawRects.push({
          id: rectId,
          kind: el.classList.contains('clock-card')
            ? 'clock-card'
            : el.classList.contains('live-card')
              ? 'live-card'
              : el.classList.contains('event-row')
                ? 'event-row'
                : 'card',
          left: clippedLeft,
          right: clippedRight,
          top: perchY,
          bottom: Math.max(perchY + 14, rect.bottom),
          width: clippedRight - clippedLeft,
          height: rect.height,
        });
        idx += 1;
      }
    }

    let scanned = [];
    try {
      const result = scanPlatformsFromRects(rawRects, viewport.width, viewport.height, PET_HEIGHT);
      if (Array.isArray(result)) {
        scanned = result
          .map((p, i) => {
            const norm = normalizePlatform(p, i, viewport.width, viewport.height);
            if (!norm) return null;
            const meta = focusMetaById.get(norm.id);
            return meta ? { ...norm, ...meta } : norm;
          })
          .filter(Boolean);
      }
    } catch {
      scanned = rawRects
        .map((r, i) => {
          const norm = normalizePlatform(r, i, viewport.width, viewport.height);
          if (!norm) return null;
          const meta = focusMetaById.get(norm.id);
          return meta ? { ...norm, ...meta } : norm;
        })
        .filter(Boolean);
    }

    // Deduplicate overlapping focus platforms at nearly identical (x, y), keeping the wider/higher-priority one.
    const deduped = [];
    for (const p of scanned) {
      if (p.isFocusTarget) {
        const dupIdx = deduped.findIndex(
          (q) => q.isFocusTarget && Math.abs(q.top - p.top) < 12 && Math.abs(q.left - p.left) < 16
        );
        if (dupIdx !== -1) {
          const prev = deduped[dupIdx];
          if (p.focusPriority < prev.focusPriority || (p.focusPriority === prev.focusPriority && p.width > prev.width)) {
            deduped[dupIdx] = p;
          }
          continue;
        }
      }
      deduped.push(p);
    }
    scanned = deduped;

    if (!scanned.some((p) => p.isFloor)) {
      scanned.push(createFloorPlatform(viewport.width, viewport.height));
    }

    platforms = scanned;
    layoutDirty = false;

    if (body.onGround && !activeJump && !body.fourthWall && pointer.mode !== 'drag') {
      const current = getPlatformById(body.platformId) || getCurrentPlatform();
      if (current) {
        body.platformId = current.id;
        body.y = current.top;
        body.x = clamp(body.x, current.left + PET_HALF_W * 0.6, current.right - PET_HALF_W * 0.6);
      }
    }
  }

  function createProp({
    sprite,
    x,
    y,
    width = 48,
    height = 48,
    layer = 'default',
    anchor = 'bottom',
    rotation = 0,
    vx = 0,
    vy = 0,
    radius = 18,
    restitution = 0.62,
    friction = 0.94,
    spinClass = false,
    extraClass = '',
  }) {
    const el = document.createElement('div');
    el.className = 'pet-prop';
    if (layer === 'behind') el.classList.add('is-behind');
    if (layer === 'front') el.classList.add('is-front');
    if (extraClass) el.classList.add(extraClass);
    el.style.width = `${width}px`;
    el.style.height = `${height}px`;

    const img = document.createElement('img');
    img.className = 'pet-prop-img';
    if (spinClass) img.classList.add('pet-wheel-spin');
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    const cached = spriteCache.get(sprite);
    img.src = cached ? cached.src : spriteUrl(sprite);

    el.appendChild(img);
    stageEl.appendChild(el);

    const prop = {
      el,
      img,
      sprite,
      x,
      y,
      width,
      height,
      anchor,
      rotation,
      vx,
      vy,
      radius,
      restitution,
      friction,
      gravity: GRAVITY,
      onGround: false,
      grounded: false,
      platformId: null,
      scaleX: 1,
      scaleY: 1,
      removed: false,
    };

    activeProps.push(prop);
    renderProp(prop);
    return prop;
  }

  function renderProp(prop) {
    if (!prop || prop.removed) return;
    const tx = prop.anchor === 'top'
      ? prop.x - prop.width / 2
      : prop.x - prop.width / 2;
    const ty = prop.anchor === 'top'
      ? prop.y
      : prop.anchor === 'center'
        ? prop.y - prop.height / 2
        : prop.y - prop.height;

    const origin = prop.anchor === 'top' ? '50% 0%' : '50% 50%';
    const deg = Number.isFinite(prop.rotation) ? prop.rotation * (180 / Math.PI) : 0;
    prop.el.style.transformOrigin = origin;
    prop.el.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) rotate(${deg.toFixed(2)}deg) scale(${prop.scaleX}, ${prop.scaleY})`;
  }

  function removeProp(prop) {
    if (!prop || prop.removed) return;
    prop.removed = true;
    if (prop.el && prop.el.parentNode) {
      prop.el.parentNode.removeChild(prop.el);
    }
    activeProps = activeProps.filter((p) => p !== prop);
  }

  function clearAllProps() {
    for (const prop of activeProps) {
      if (prop.el && prop.el.parentNode) {
        prop.el.parentNode.removeChild(prop.el);
      }
      prop.removed = true;
    }
    activeProps = [];
  }

  function spawnParticle(type, x, y, opts = {}) {
    const el = document.createElement('span');
    el.className = `pet-particle pet-particle--${type}`;
    const dx = opts.dx ?? (Math.random() - 0.5) * 44;
    const dy = opts.dy ?? -(32 + Math.random() * 30);
    const rot = opts.rot ?? (Math.random() - 0.5) * 28;
    const ttl = type === 'zzz' ? 1.65 : 1.0;

    el.style.setProperty('--pet-px', `${x.toFixed(1)}px`);
    el.style.setProperty('--pet-py', `${y.toFixed(1)}px`);
    el.style.setProperty('--pet-dx', `${dx.toFixed(1)}px`);
    el.style.setProperty('--pet-dy', `${dy.toFixed(1)}px`);
    el.style.setProperty('--pet-rot', `${rot.toFixed(1)}deg`);

    const svg = type === 'zzz'
      ? createZzzSvg()
      : type === 'sparkle'
        ? createSparkleSvg()
        : createHeartSvg();
    el.appendChild(svg);
    stageEl.appendChild(el);

    activeEffects.push({ el, age: 0, ttl });
  }

  function spawnHeartBurst(x, y, count = 6) {
    const total = reducedMotion ? 2 : count;
    for (let i = 0; i < total; i += 1) {
      const spread = (i / Math.max(1, total - 1) - 0.5) * 76;
      const lift = -(34 + Math.random() * 34);
      spawnParticle('heart', x + (Math.random() - 0.5) * 18, y - 34, {
        dx: spread,
        dy: lift,
        rot: (Math.random() - 0.5) * 34,
      });
    }
  }

  function spawnPawprint(x, y, angle = 0) {
    const el = document.createElement('span');
    el.className = 'pet-pawprint';
    el.style.setProperty('--pet-px', `${(x - 23).toFixed(1)}px`);
    el.style.setProperty('--pet-py', `${(y - 23).toFixed(1)}px`);
    el.style.setProperty('--pet-paw-rot', `${angle.toFixed(1)}deg`);
    el.appendChild(createPawprintSvg());
    stageEl.appendChild(el);
    activeEffects.push({ el, age: 0, ttl: 1.95 });
  }

  function updateEffects(dt) {
    if (activeEffects.length === 0) return;
    const remaining = [];
    for (const fx of activeEffects) {
      fx.age += dt;
      if (fx.age >= fx.ttl) {
        if (fx.el && fx.el.parentNode) {
          fx.el.parentNode.removeChild(fx.el);
        }
      } else {
        remaining.push(fx);
      }
    }
    activeEffects = remaining;
  }

  function clearAllEffects() {
    for (const fx of activeEffects) {
      if (fx.el && fx.el.parentNode) {
        fx.el.parentNode.removeChild(fx.el);
      }
    }
    activeEffects = [];
  }

  function computeJumpSolution(fromX, fromY, toX, toY) {
    let solved = null;
    try {
      solved = solveParabolicJump(fromX, fromY, toX, toY, GRAVITY, 880);
    } catch {
      solved = null;
    }

    if (
      solved &&
      Number.isFinite(solved.vx) &&
      Number.isFinite(solved.vy)
    ) {
      const duration = Number.isFinite(solved.duration)
        ? solved.duration
        : Number.isFinite(solved.flightTime)
          ? solved.flightTime
          : 0.55;
      return {
        vx: solved.vx,
        vy: solved.vy,
        gravity: Number.isFinite(solved.gravity) ? solved.gravity : GRAVITY,
        duration: clamp(duration, 0.28, 1.15),
      };
    }

    const dx = toX - fromX;
    const dy = toY - fromY;
    const dist = Math.hypot(dx, dy);
    const duration = clamp(0.34 + dist / 640, 0.36, 0.86);
    const vx = dx / duration;
    const vy = (dy - 0.5 * GRAVITY * duration * duration) / duration;
    return { vx, vy, gravity: GRAVITY, duration };
  }

  function buildPlatformPath(startPlat, goalPlat) {
    if (!goalPlat) return [];
    if (startPlat && startPlat.id === goalPlat.id) return [];

    let rawPath = null;
    try {
      rawPath = planLedgePath(startPlat, goalPlat, platforms, GRAVITY, 880);
    } catch {
      rawPath = null;
    }

    const resolved = [];
    if (Array.isArray(rawPath) && rawPath.length > 0) {
      for (const entry of rawPath) {
        let p = null;
        if (typeof entry === 'string') {
          p = getPlatformById(entry);
        } else if (entry && typeof entry === 'object') {
          if (entry.to) p = typeof entry.to === 'string' ? getPlatformById(entry.to) : getPlatformById(entry.to.id);
          else if (entry.platform) p = typeof entry.platform === 'string' ? getPlatformById(entry.platform) : getPlatformById(entry.platform.id);
          else if (entry.id) p = getPlatformById(entry.id);
        }
        if (p && (!startPlat || p.id !== startPlat.id)) {
          if (resolved.length === 0 || resolved[resolved.length - 1].id !== p.id) {
            resolved.push(p);
          }
        }
      }
    }

    if (resolved.length === 0) {
      return [goalPlat];
    }
    if (resolved[resolved.length - 1].id !== goalPlat.id) {
      resolved.push(goalPlat);
    }
    return resolved;
  }

  function startJumpToPlatform(targetPlat, targetXOverride = null) {
    if (!targetPlat) return;
    const margin = Math.min(PET_HALF_W * 0.7, targetPlat.width * 0.25);
    const landingX = targetXOverride !== null
      ? clamp(targetXOverride, targetPlat.left + margin, targetPlat.right - margin)
      : clamp(
          lerp(targetPlat.left + margin, targetPlat.right - margin, 0.25 + Math.random() * 0.5),
          targetPlat.left + margin,
          targetPlat.right - margin
        );
    const landingY = targetPlat.top;

    const startX = body.x;
    const startY = body.y;
    const dx = landingX - startX;
    const arcHeight = clamp(Math.abs(dx) * 0.22 + Math.max(0, startY - landingY) * 0.25 + 64, 68, 175);
    const apexY = Math.max(PET_HEIGHT + 6, Math.min(startY, landingY) - arcHeight);
    const rise = Math.max(20, startY - apexY);
    const fall = Math.max(20, landingY - apexY);
    const baseFlight = Math.sqrt((2 * rise) / GRAVITY) + Math.sqrt((2 * fall) / GRAVITY);
    const flightDuration = clamp(baseFlight, 0.52, 0.96);
    const tUp = flightDuration * (Math.sqrt(rise) / (Math.sqrt(rise) + Math.sqrt(fall)));
    const vy0 = (-2 * rise) / tUp;
    const gEff = (2 * rise) / (tUp * tUp);
    const vx = dx / flightDuration;

    body.facing = landingX >= startX ? 1 : -1;
    body.onGround = false;
    body.grounded = false;
    body.isScene = false;
    body.vx = vx;
    body.vy = vy0;
    body.gravity = gEff;

    activeJump = {
      phase: 'crouch',
      crouchDuration: 0.13,
      elapsed: 0,
      startX,
      startY,
      targetX: landingX,
      targetY: landingY,
      targetPlatformId: targetPlat.id,
      flightDuration,
      vx,
      vy0,
      gravity: gEff,
    };
    setSprite('pounce_bat');
  }

  function queueMultiHopNavigation(targetPlat, finalX = null) {
    const startPlat = getCurrentPlatform();
    const hops = buildPlatformPath(startPlat, targetPlat);
    navQueue = hops.map((plat, idx) => ({
      platformId: plat.id,
      targetX: idx === hops.length - 1 ? finalX : null,
      phase: 'approach',
    }));
  }

  function stepPhysicsBody(dt) {
    const prevX = body.x;
    const prevY = body.y;
    try {
      const next = stepBodyPhysics(body, platforms, viewport.width, viewport.height, dt);
      if (next && typeof next === 'object') {
        if (Number.isFinite(next.x)) body.x = next.x;
        if (Number.isFinite(next.y)) body.y = next.y;
        if (Number.isFinite(next.vx)) body.vx = next.vx;
        if (Number.isFinite(next.vy)) body.vy = next.vy;
        if (typeof next.onGround === 'boolean') body.onGround = next.onGround;
        if (typeof next.grounded === 'boolean') body.grounded = next.grounded;
        if (next.platformId) body.platformId = next.platformId;
      }
    } catch {
      body.vy += body.gravity * dt;
      body.x += body.vx * dt;
      body.y += body.vy * dt;
    }

    if (!Number.isFinite(body.x) || !Number.isFinite(body.y)) {
      body.x = prevX;
      body.y = prevY;
    }

    if (body.x === prevX && body.y === prevY && (Math.abs(body.vx) > 0.5 || Math.abs(body.vy) > 0.5)) {
      body.vy += body.gravity * dt;
      body.x += body.vx * dt;
      body.y += body.vy * dt;
    }

    body.x = clamp(body.x, PET_HALF_W * 0.5, viewport.width - PET_HALF_W * 0.5);
    body.y = clamp(body.y, 40, viewport.height - 4);
  }

  function stepPhysicsProp(prop, dt) {
    if (!prop || prop.removed) return;
    try {
      stepPropPhysics(prop, platforms, viewport.width, viewport.height, dt);
    } catch {
      prop.vy += prop.gravity * dt;
      prop.x += prop.vx * dt;
      prop.y += prop.vy * dt;
    }
    renderProp(prop);
  }

  function stepActiveJump(dt) {
    if (!activeJump) return false;

    if (activeJump.phase === 'crouch') {
      activeJump.elapsed += dt;
      body.x = activeJump.startX;
      body.y = activeJump.startY;
      body.squashX = 1.15;
      body.squashY = 0.80;
      body.tiltDeg = 0;
      setSprite('pounce_bat');
      if (activeJump.elapsed >= activeJump.crouchDuration) {
        activeJump.phase = 'flight';
        activeJump.elapsed = 0;
        setSprite('jump_up');
      }
      return true;
    }

    activeJump.elapsed += dt;
    const t = Math.min(activeJump.elapsed, activeJump.flightDuration);
    body.x = clamp(activeJump.startX + activeJump.vx * t, PET_HALF_W * 0.5, viewport.width - PET_HALF_W * 0.5);
    body.y = activeJump.startY + activeJump.vy0 * t + 0.5 * activeJump.gravity * t * t;
    body.vy = activeJump.vy0 + activeJump.gravity * t;
    body.onGround = false;
    body.grounded = false;

    if (body.vy < -35) {
      setSprite('jump_up');
      body.squashX = 0.90;
      body.squashY = 1.12;
      body.tiltDeg = body.facing * -8;
    } else if (body.vy <= 45) {
      setSprite('jump_up');
      body.squashX = 1.0;
      body.squashY = 1.0;
      body.tiltDeg = 0;
    } else {
      setSprite('fall_down');
      body.squashX = 0.94;
      body.squashY = 1.06;
      body.tiltDeg = body.facing * 6;
    }

    if (activeJump.elapsed >= activeJump.flightDuration) {
      const targetPlat = getPlatformById(activeJump.targetPlatformId) || getFloorPlatform();
      const margin = Math.min(PET_HALF_W * 0.65, targetPlat.width * 0.25);
      body.x = clamp(activeJump.targetX, targetPlat.left + margin, targetPlat.right - margin);
      body.y = targetPlat.top;
      body.vx = 0;
      body.vy = 0;
      body.onGround = true;
      body.grounded = true;
      body.platformId = targetPlat.id;
      body.squashX = 1.18;
      body.squashY = 0.80;
      body.tiltDeg = 0;
      activeJump = null;
      setSprite('idle_sit');
    }
    return true;
  }

  function walkTowardX(targetX, dt, speed = WALK_SPEED, plat = null) {
    const p = plat || getCurrentPlatform();
    const margin = Math.min(PET_HALF_W * 0.6, p ? p.width * 0.2 : 18);
    const clampedTarget = p
      ? clamp(targetX, p.left + margin, p.right - margin)
      : clamp(targetX, 24, viewport.width - 24);
    const dx = clampedTarget - body.x;

    if (Math.abs(dx) <= 4) {
      body.x = clampedTarget;
      body.vx = 0;
      return true;
    }

    const dir = dx > 0 ? 1 : -1;
    body.facing = dir;
    const step = Math.min(Math.abs(dx), speed * (reducedMotion ? 0.55 : 1) * dt);
    body.x += dir * step;
    body.vx = dir * speed;
    if (p) body.y = p.top;
    setSprite(getWalkSprite(dt, speed / WALK_SPEED));
    return false;
  }

  function stepNavigation(dt) {
    if (activeJump) {
      stepActiveJump(dt);
      return true;
    }

    if (navQueue.length === 0) return false;

    const currentHop = navQueue[0];
    const targetPlat = getPlatformById(currentHop.platformId);
    if (!targetPlat) {
      navQueue.shift();
      return navQueue.length > 0;
    }

    const currPlat = getCurrentPlatform();
    if (currPlat && currPlat.id === targetPlat.id) {
      if (currentHop.targetX !== null) {
        const arrived = walkTowardX(currentHop.targetX, dt, WALK_SPEED, currPlat);
        if (arrived) navQueue.shift();
        return true;
      }
      navQueue.shift();
      return navQueue.length > 0;
    }

    if (currPlat) {
      const margin = Math.min(PET_HALF_W * 0.65, currPlat.width * 0.25);
      const takeoffX = clamp(
        targetPlat.centerX,
        currPlat.left + margin,
        currPlat.right - margin
      );
      const atEdge = walkTowardX(takeoffX, dt, WALK_SPEED * 1.1, currPlat);
      if (atEdge) {
        startJumpToPlatform(targetPlat, currentHop.targetX);
        navQueue.shift();
      }
      return true;
    }

    startJumpToPlatform(targetPlat, currentHop.targetX);
    navQueue.shift();
    return true;
  }

  function getFocusPlatforms() {
    return platforms
      .filter((p) => p.isFocusTarget)
      .sort((a, b) => (a.focusPriority || 2) - (b.focusPriority || 2) || a.top - b.top);
  }

  function getPrimaryFocusPlatform() {
    const list = getFocusPlatforms();
    return list.length > 0 ? list[0] : null;
  }

  function syncFocusContext(allowInterrupt = false) {
    const extCtx = typeof getContext === 'function' ? (getContext() || {}) : {};
    lastContext = extCtx;
    const focusPlat = getPrimaryFocusPlatform();

    if (extCtx.hasFocusTarget && extCtx.focusKey && focusPlat) {
      if (allowInterrupt && (extCtx.focusKey !== lastFocusKey || extCtx.activePage !== lastActivePage)) {
        lastFocusKey = extCtx.focusKey;
        lastActivePage = extCtx.activePage;
        if (!activeJump && (!scenario || (scenario.id !== 'happy_hop' && scenario.id !== 'event_nudger'))) {
          startScenario('event_nudger');
        }
      }
    } else if (!extCtx.hasFocusTarget) {
      lastFocusKey = null;
      lastActivePage = extCtx.activePage;
    }
  }

  function pickOtherPlatform(preferElevated = false, minWidth = 72) {
    const curr = getCurrentPlatform();
    const focusList = getFocusPlatforms();
    if (lastContext.hasFocusTarget && focusList.length > 0 && Math.random() < 0.72) {
      const otherFocus = focusList.filter((p) => (!curr || p.id !== curr.id) && p.width >= minWidth);
      if (otherFocus.length > 0) {
        return otherFocus[0];
      }
      if (focusList[0].width >= minWidth) {
        if (Math.random() < 0.5) return focusList[0];
      }
    }

    const candidates = platforms.filter((p) => {
      if (p.width < minWidth) return false;
      if (curr && p.id === curr.id) return false;
      if (preferElevated && p.isFloor) return false;
      return true;
    });

    if (candidates.length > 0) {
      candidates.sort((a, b) => {
        const distA = curr ? Math.hypot(a.centerX - body.x, a.top - body.y) : 100;
        const distB = curr ? Math.hypot(b.centerX - body.x, b.top - body.y) : 100;
        return distB - distA;
      });
      const poolSize = Math.min(3, candidates.length);
      return candidates[Math.floor(Math.random() * poolSize)];
    }

    if (preferElevated) {
      return pickOtherPlatform(false, minWidth);
    }
    return getFloorPlatform();
  }

  function pickWidePlatform(minWidth = 115, minTop = SCENE_HEIGHT + 8) {
    const focusPlat = getPrimaryFocusPlatform();
    if (lastContext.hasFocusTarget && focusPlat && focusPlat.width >= Math.min(minWidth, 100) && focusPlat.top >= minTop && Math.random() < 0.75) {
      return focusPlat;
    }
    const curr = getCurrentPlatform();
    if (curr && curr.width >= minWidth && curr.top >= minTop) return curr;
    const wide = platforms.filter((p) => p.width >= minWidth && p.top >= minTop);
    if (wide.length > 0) {
      return wide[Math.floor(Math.random() * wide.length)];
    }
    return getFloorPlatform();
  }

  function pickElevatedPlatform(minWidth = 90) {
    const focusPlat = getPrimaryFocusPlatform();
    if (lastContext.hasFocusTarget && focusPlat && !focusPlat.isFloor && focusPlat.width >= Math.min(minWidth, 80) && Math.random() < 0.8) {
      return focusPlat;
    }
    const elevated = platforms.filter((p) => !p.isFloor && p.width >= minWidth && p.top < viewport.height - 90);
    if (elevated.length === 0) return null;
    const curr = getCurrentPlatform();
    if (curr && !curr.isFloor && curr.width >= minWidth && curr.top < viewport.height - 90) {
      return curr;
    }
    return elevated[Math.floor(Math.random() * elevated.length)];
  }

  function finishScenario() {
    clearAllProps();
    body.scale = 1;
    body.squashX = 1;
    body.squashY = 1;
    body.tiltDeg = 0;
    body.offsetY = 0;
    body.bobbing = false;
    body.fourthWall = false;
    body.isScene = false;
    scenario = null;
    navQueue = [];
    idleCooldown = reducedMotion ? 2.2 : 1.0 + Math.random() * 1.1;
    setSprite('idle_sit');
  }

  function startScenario(id) {
    clearAllProps();
    activeJump = null;
    navQueue = [];
    body.scale = 1;
    body.squashX = 1;
    body.squashY = 1;
    body.tiltDeg = 0;
    body.offsetY = 0;
    body.bobbing = false;
    body.fourthWall = false;
    body.isScene = false;
    body.vx = 0;
    body.vy = 0;

    const def = lookupScenarioDef(id);
    const duration = (def && Number.isFinite(def.duration))
      ? def.duration
      : DEFAULT_DURATIONS[id] || 7.2;

    recentScenarios.push(id);
    if (recentScenarios.length > 6) {
      recentScenarios.shift();
    }

    scenario = {
      id,
      def,
      elapsed: 0,
      phaseTime: 0,
      duration,
      stage: 'init',
      data: {},
    };

    if (id === 'ledge_tour' || id === 'card_hop' || id === 'roam' || id === 'roam_explore') {
      const target = pickOtherPlatform(false, 64);
      queueMultiHopNavigation(target);
      scenario.data.hopsRemaining = platforms.length > 2 ? 2 : 1;
      scenario.stage = 'hopping';
      return;
    }

    if (id === 'clock_watcher') {
      const clockPlat = platforms.find((p) => p.kind === 'clock-card' && p.top >= PET_HEIGHT + 8)
        || platforms.find((p) => !p.isFloor && p.top >= PET_HEIGHT + 8)
        || getFloorPlatform();
      if (getCurrentPlatform()?.id !== clockPlat.id) {
        queueMultiHopNavigation(clockPlat, clockPlat.centerX);
      }
      scenario.stage = 'approach';
      return;
    }

    if (id === 'event_nudger') {
      const evPlat =
        getPrimaryFocusPlatform() ||
        platforms.find((p) => p.kind === 'event-row' || p.kind === 'live-card') ||
        pickElevatedPlatform(90) ||
        getFloorPlatform();
      if (getCurrentPlatform()?.id !== evPlat.id) {
        queueMultiHopNavigation(evPlat, evPlat.centerX);
      }
      scenario.stage = 'approach';
      return;
    }

    if (id === 'stare_into_void') {
      scenario.data.total = randRange(15, 28);
      scenario.data.blinkTimer = randRange(3, 6);
      scenario.stage = 'stare';
      setSprite('idle_sit');
      return;
    }

    if (id === 'wheel_sprint') {
      const plat = pickWidePlatform(140);
      const center = clamp(plat.centerX, plat.left + 72, plat.right - 72);
      if (getCurrentPlatform()?.id !== plat.id) {
        queueMultiHopNavigation(plat, center);
      }
      scenario.stage = 'approach';
      return;
    }

    if (id === 'yarn_chase') {
      const floor = getFloorPlatform();
      if (getCurrentPlatform()?.id !== floor.id) {
        queueMultiHopNavigation(floor, floor.centerX);
      }
      scenario.stage = 'approach';
      return;
    }

    if (id === 'yarn_ledge_drop') {
      const elevated = pickElevatedPlatform(110);
      if (!elevated) {
        startScenario('yarn_chase');
        return;
      }
      const dropRight = elevated.right < viewport.width - 70;
      const edgeX = dropRight ? elevated.right - 38 : elevated.left + 38;
      scenario.data.dropDir = dropRight ? 1 : -1;
      scenario.data.edgeX = edgeX;
      if (getCurrentPlatform()?.id !== elevated.id) {
        queueMultiHopNavigation(elevated, edgeX);
      }
      scenario.stage = 'approach';
      return;
    }

    if (id === 'feather_hunt' || id === 'box_fits_sits' || id === 'plush_cuddle_kick' || id === 'catnip_bliss' || id === 'snack_time' || id === 'water_break') {
      const plat = pickWidePlatform(130);
      if (getCurrentPlatform()?.id !== plat.id) {
        queueMultiHopNavigation(plat, plat.centerX);
      }
      scenario.stage = 'approach';
      return;
    }

    if (id === 'power_nap' || id === 'groom_break') {
      scenario.stage = 'approach';
      return;
    }

    if (id === 'fourth_wall_tap') {
      const floor = getFloorPlatform();
      const targetX = clamp(body.x, viewport.width * 0.25, viewport.width * 0.75);
      if (getCurrentPlatform()?.id !== floor.id || Math.abs(body.x - targetX) > 24) {
        queueMultiHopNavigation(floor, targetX);
      }
      scenario.stage = 'approach';
      return;
    }

    if (id === 'happy_hop') {
      const nextPlat = pickOtherPlatform(false, 60);
      if (nextPlat && nextPlat.id !== getCurrentPlatform()?.id) {
        startJumpToPlatform(nextPlat);
      } else {
        const curr = getCurrentPlatform() || getFloorPlatform();
        const farX = body.x < curr.centerX ? curr.right - 44 : curr.left + 44;
        startJumpToPlatform(curr, farX);
      }
      scenario.stage = 'hopping';
      return;
    }

    if (id === 'petted_purr') {
      body.bobbing = true;
      scenario.stage = 'purr';
      setSprite('doze_nod');
      return;
    }

    if (id === 'drag_dangle') {
      body.isScene = false;
      body.fourthWall = false;
      scenario.stage = 'dragging';
      setSprite('fall_down');
      return;
    }

    scenario.stage = 'idle_fallback';
    setSprite('idle_sit');
  }

  function chooseNextScenario() {
    const extCtx = typeof getContext === 'function' ? (getContext() || {}) : {};
    const elevatedCount = platforms.filter((p) => !p.isFloor).length;
    const context = {
      ...extCtx,
      platformCount: platforms.length,
      elevatedCount,
      hasLedges: elevatedCount > 0,
      viewportWidth: viewport.width,
      viewportHeight: viewport.height,
      reducedMotion,
      recentScenarios: [...recentScenarios],
      currentPlatform: getCurrentPlatform(),
    };

    let chosen = null;
    try {
      const picked = pickNextScenario(context, recentScenarios);
      if (typeof picked === 'string') chosen = picked;
      else if (picked && typeof picked === 'object' && picked.id) chosen = picked.id;
    } catch {
      chosen = null;
    }

    if (!chosen) {
      const pool = [
        'roam_explore',
        'clock_watcher',
        'event_nudger',
        'stare_into_void',
        'wheel_sprint',
        'yarn_chase',
        'yarn_ledge_drop',
        'feather_hunt',
        'box_fits_sits',
        'plush_cuddle_kick',
        'catnip_bliss',
        'snack_time',
        'water_break',
        'power_nap',
        'groom_break',
        'fourth_wall_tap',
      ].filter((sId) => !recentScenarios.slice(-2).includes(sId));
      chosen = pool[Math.floor(Math.random() * pool.length)] || 'roam_explore';
    }

    startScenario(chosen);
  }

  function updateScenario(dt) {
    if (!scenario) {
      idleCooldown -= dt;
      setSprite('idle_sit');
      if (idleCooldown <= 0) {
        chooseNextScenario();
      }
      return;
    }
    const id = scenario.id;
    const data = scenario.data || (scenario.data = {});
    scenario.elapsed += dt;
    scenario.phaseTime += dt;

    if (scenario.elapsed > 450) {
      finishScenario();
      return;
    }

    // 1. Happy hop (click response)
    if (id === 'happy_hop') {
      if (stepActiveJump(dt)) {
        scenario.phaseTime = 0;
        return;
      }
      setSprite('idle_sit');
      if (scenario.phaseTime >= 0.4) {
        finishScenario();
        idleCooldown = 0.6;
      }
      return;
    }

    // 1b. Petted purr (rub response)
    if (id === 'petted_purr') {
      body.bobbing = true;
      setSprite('doze_nod');
      if (pointer.mode !== 'pet' && scenario.phaseTime >= 1.8) {
        body.bobbing = false;
        finishScenario();
      }
      return;
    }

    // 1c. Drag & dangle (long-press drag & drop)
    if (id === 'drag_dangle') {
      if (scenario.stage === 'dragging') {
        setSprite('fall_down');
        return;
      }
      if (scenario.stage === 'falling') {
        stepPhysicsBody(dt);
        setSprite(body.vy > 40 ? 'fall_down' : 'jump_up');
        if (body.onGround) {
          body.squashX = 1.2;
          body.squashY = 0.78;
          setSprite('idle_sit');
          scenario.stage = 'landed';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'landed') {
        setSprite('idle_sit');
        if (scenario.phaseTime >= 0.45) {
          finishScenario();
        }
        return;
      }
    }

    // 2. Multi-hop & roam
    if (id === 'ledge_tour' || id === 'card_hop' || id === 'roam' || id === 'roam_explore') {
      if (scenario.stage === 'hopping') {
        if (stepNavigation(dt)) {
          scenario.phaseTime = 0;
          return;
        }
        const curr = getCurrentPlatform();
        data.strollTarget = curr
          ? clamp(curr.centerX + (Math.random() > 0.5 ? 1 : -1) * Math.min(80, curr.width * 0.25), curr.left + 44, curr.right - 44)
          : body.x;
        scenario.stage = 'stroll';
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === 'stroll') {
        const arrived = walkTowardX(data.strollTarget, dt, WALK_SPEED);
        if (arrived || scenario.phaseTime > 3.5) {
          scenario.stage = 'pause';
          scenario.phaseTime = 0;
        }
        return;
      }
      setSprite('idle_sit');
      if (scenario.phaseTime >= 1.2) {
        if (data.hopsRemaining > 0) {
          data.hopsRemaining -= 1;
          const nextPlat = pickOtherPlatform(false, 64);
          queueMultiHopNavigation(nextPlat);
          scenario.stage = 'hopping';
          scenario.phaseTime = 0;
          return;
        }
        finishScenario();
      }
      return;
    }

    // 3. Clock Watcher & Event Nudger
    if (id === 'clock_watcher' || id === 'event_nudger') {
      if (scenario.stage === 'approach') {
        if (stepNavigation(dt)) return;
        data.total = id === 'clock_watcher' ? randRange(12, 22) : randRange(14, 24);
        data.swatTimer = randRange(1.8, 3.2);
        data.swatLeft = 0;
        data.paceTarget = null;
        data.paceTimer = randRange(2.0, 4.0);
        scenario.stage = 'watch';
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === 'watch') {
        if (data.swatLeft > 0) {
          data.swatLeft -= dt;
          setSprite('pounce_bat');
        } else if (id === 'event_nudger' && data.paceTarget !== null) {
          const arrived = walkTowardX(data.paceTarget, dt, WALK_SPEED * 0.9);
          if (arrived) {
            data.paceTarget = null;
            data.swatLeft = 0.65;
            spawnParticle(Math.random() > 0.35 ? 'sparkle' : 'heart', body.x, body.y - 68);
          }
        } else {
          setSprite('idle_sit');
          const focusPlat = lastContext.hasFocusTarget ? getPrimaryFocusPlatform() : null;
          if (focusPlat && Math.abs(focusPlat.centerX - body.x) > 24) {
            body.facing = focusPlat.centerX >= body.x ? 1 : -1;
          }
          data.swatTimer -= dt;
          if (id === 'event_nudger') {
            data.paceTimer -= dt;
            if (data.paceTimer <= 0) {
              const curr = getCurrentPlatform();
              const margin = Math.min(PET_HALF_W * 0.65, curr.width * 0.25);
              if (curr.width > PET_WIDTH * 1.15) {
                data.paceTarget = body.x < curr.centerX ? curr.right - margin : curr.left + margin;
              }
              data.paceTimer = randRange(3.2, 5.5);
            }
          }
          if (data.swatTimer <= 0) {
            data.swatTimer = randRange(2.8, 4.8);
            data.swatLeft = 0.65;
            if (id === 'event_nudger') {
              spawnParticle('sparkle', body.x, body.y - 68);
            }
          }
        }
        if (scenario.phaseTime >= data.total) {
          finishScenario();
        }
        return;
      }
    }

    // 3b. Stare Into The Void
    if (id === 'stare_into_void') {
      data.blinkTimer -= dt;
      if (data.blinkTimer <= 0 && data.blinkTimer > -0.7) {
        setSprite('doze_nod');
      } else {
        setSprite('idle_sit');
        const focusPlat = lastContext.hasFocusTarget ? getPrimaryFocusPlatform() : null;
        if (focusPlat && Math.abs(focusPlat.centerX - body.x) > 24) {
          body.facing = focusPlat.centerX >= body.x ? 1 : -1;
        }
        if (data.blinkTimer <= -0.7) {
          data.blinkTimer = randRange(3.5, 7);
        }
      }
      if (scenario.phaseTime >= (data.total || 18)) {
        finishScenario();
      }
      return;
    }

    // 4. Wheel Sprint (Animated GIF)
    if (id === "wheel_sprint") {
      if (scenario.stage === "approach") {
        if (stepNavigation(dt)) return;
        body.isScene = true;
        body.facing = -1;
        data.total = randRange(45, 95);
        scenario.stage = "sprint";
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === "sprint") {
        body.isScene = true;
        setSprite("wheel");
        if (scenario.phaseTime >= data.total) {
          body.isScene = false;
          setSprite("idle_sit");
          finishScenario();
        }
        return;
      }
    }

    // 5. Yarn Chase & 6. Yarn Ledge Drop (Physical rolling yarn_ball)
    if (id === "yarn_chase" || id === "yarn_ledge_drop") {
      if (scenario.stage === "approach") {
        if (stepNavigation(dt)) return;
        const plat = getCurrentPlatform();
        data.yarn = createProp({
          sprite: "yarn_ball",
          x: clamp(body.x + body.facing * 56, plat.left + 32, plat.right - 32),
          y: plat.top,
          width: 54,
          height: 54,
          layer: "front",
          anchor: "bottom",
          radius: 27,
          restitution: 0.6,
          friction: 0.96,
        });
        data.yarn.vx = body.facing * 180;
        data.yarn.vy = -120;
        data.total = randRange(45, 90);
        scenario.stage = "chase";
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === "chase") {
        stepPhysicsProp(data.yarn, dt);
        const plat = getCurrentPlatform() || getFloorPlatform();
        if (id === "yarn_ledge_drop" && data.yarn.y > body.y + 40) {
          setSprite("idle_sit");
          if (scenario.phaseTime >= 2.2) {
            const floor = getFloorPlatform();
            queueMultiHopNavigation(floor, clamp(data.yarn.x, floor.left + 44, floor.right - 44));
            scenario.stage = "approach";
            scenario.phaseTime = 0;
          }
          return;
        }
        const dx = data.yarn.x - body.x;
        body.facing = dx >= 0 ? 1 : -1;
        data.batCooldown = Math.max(0, (data.batCooldown || 0) - dt);
        if (Math.abs(dx) > 48) {
          const speed = 155;
          body.x = clamp(body.x + Math.sign(dx) * speed * dt, plat.left + 36, plat.right - 36);
          body.y = plat.top;
          setSprite("walk");
        } else if (data.batCooldown <= 0) {
          setSprite("pounce_bat");
          data.yarn.vx = body.facing * randRange(160, 260);
          data.yarn.vy = -randRange(140, 240);
          data.batCooldown = 0.45;
        }
        if (scenario.phaseTime >= data.total) {
          data.yarn.el.classList.add("is-fading");
          finishScenario();
        }
        return;
      }
    }

    // 7. Feather Hunt (Integrated wand_0..1)
    if (id === "feather_hunt") {
      if (scenario.stage === "approach") {
        if (stepNavigation(dt)) return;
        body.isScene = true;
        data.total = randRange(45, 95);
        scenario.stage = "hunt";
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === "hunt") {
        body.isScene = true;
        setSprite("wand");
        if (scenario.phaseTime >= data.total) {
          body.isScene = false;
          finishScenario();
        }
        return;
      }
    }

    // 8. Box Fits Sits (Animated GIF)
    if (id === "box_fits_sits") {
      if (scenario.stage === "approach") {
        if (stepNavigation(dt)) return;
        body.isScene = true;
        data.total = randRange(45, 100);
        scenario.stage = "peek";
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === "peek") {
        body.isScene = true;
        setSprite("box");
        if (scenario.phaseTime >= data.total) {
          body.isScene = false;
          finishScenario();
        }
        return;
      }
    }

    // 9. Plush Cuddle Kick (Animated GIF)
    if (id === "plush_cuddle_kick") {
      if (scenario.stage === "approach") {
        if (stepNavigation(dt)) return;
        body.isScene = true;
        data.total = randRange(50, 110);
        scenario.stage = "play";
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === "play") {
        body.isScene = true;
        setSprite("plush");
        if (scenario.phaseTime >= data.total) {
          body.isScene = false;
          finishScenario();
        }
        return;
      }
    }

    // 10. Catnip Bliss (Animated GIF)
    if (id === "catnip_bliss") {
      if (scenario.stage === "approach") {
        if (stepNavigation(dt)) return;
        body.isScene = true;
        data.total = randRange(35, 75);
        data.sparkleTimer = 1.2;
        scenario.stage = "bliss";
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === "bliss") {
        body.isScene = true;
        setSprite("catnip");
        data.sparkleTimer -= dt;
        if (data.sparkleTimer <= 0) {
          data.sparkleTimer = 2.2;
          spawnParticle(Math.random() > 0.4 ? "heart" : "sparkle", body.x, body.y - 70);
        }
        if (scenario.phaseTime >= data.total) {
          body.isScene = false;
          finishScenario();
        }
        return;
      }
    }

    // 11. Snack Time (Animated GIF)
    if (id === "snack_time") {
      if (scenario.stage === "approach") {
        if (stepNavigation(dt)) return;
        body.isScene = true;
        data.total = randRange(20, 45);
        scenario.stage = "eat";
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === "eat") {
        body.isScene = true;
        setSprite("eat");
        if (scenario.phaseTime >= data.total) {
          body.isScene = false;
          finishScenario();
        }
        return;
      }
    }

    // 12. Water Break (Animated GIF)
    if (id === "water_break") {
      if (scenario.stage === "approach") {
        if (stepNavigation(dt)) return;
        body.isScene = true;
        data.total = randRange(20, 45);
        scenario.stage = "drink";
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === "drink") {
        body.isScene = true;
        setSprite("drink");
        if (scenario.phaseTime >= data.total) {
          body.isScene = false;
          finishScenario();
        }
        return;
      }
    }

    // 13. Power Nap & 14. Groom Break (Realistic 3-7 min nap)
    if (id === "power_nap") {
      if (scenario.stage === "approach") {
        if (stepNavigation(dt)) return;
        data.dozeDur = randRange(20, 35);
        data.sleepDur = randRange(160, 385);
        data.zzzTimer = 2.0;
        scenario.stage = "doze";
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === "doze") {
        setSprite("doze_nod");
        if (scenario.phaseTime >= data.dozeDur) {
          scenario.stage = "sleep";
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === "sleep") {
        setSprite("sleep_curl");
        data.zzzTimer -= dt;
        if (data.zzzTimer <= 0) {
          data.zzzTimer = 3.2;
          spawnParticle("zzz", body.x + 12, body.y - 54);
        }
        if (scenario.phaseTime >= data.sleepDur) finishScenario();
        return;
      }
    }

    if (id === "groom_break") {
      if (scenario.stage === "approach") {
        if (stepNavigation(dt)) return;
        data.total = randRange(15, 30);
        scenario.stage = "groom";
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === "groom") {
        setSprite("groom_lick");
        if (scenario.phaseTime >= data.total) finishScenario();
        return;
      }
    }

    // 15. Full-Body Zoo-Glass Fourth-Wall Tap
    if (id === "fourth_wall_tap") {
      if (scenario.stage === "approach") {
        if (stepNavigation(dt)) return;
        body.fourthWall = true;
        body.isScene = false;
        data.tapTotal = randRange(12, 22);
        data.pawTimer = 2.5;
        scenario.stage = "walk_closer";
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === "walk_closer") {
        const t = Math.min(1, scenario.phaseTime / 2.2);
        body.scale = 1 + t * 0.45;
        setSprite("glass_walk");
        if (t >= 1) {
          scenario.stage = "tap_glass";
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === "tap_glass") {
        body.scale = 1.45;
        setSprite("glass_tap");
        data.pawTimer -= dt;
        if (data.pawTimer <= 0) {
          data.pawTimer = 3.2;
          spawnPawprint(body.x + (Math.random() > 0.5 ? -26 : 26), body.y - 105);
        }
        if (scenario.phaseTime >= data.tapTotal) {
          scenario.stage = "turn_away";
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === "turn_away") {
        body.scale = 1.45;
        body.fourthWall = false;
        body.facing = 1;
        setSprite("walk");
        if (scenario.phaseTime >= 0.22) {
          body.fourthWall = true;
          scenario.stage = "walk_back";
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === "walk_back") {
        const t = Math.min(1, scenario.phaseTime / 2.0);
        body.fourthWall = true;
        body.scale = 1.45 - t * 0.45;
        setSprite("glass_walk_back");
        if (t >= 1) {
          body.scale = 1;
          body.fourthWall = false;
          body.isScene = false;
          finishScenario();
        }
        return;
      }
    }

    // Fallback for any unhandled stage
    finishScenario();
  }

  function renderActor() {
    const tx = body.x - PET_WIDTH / 2;
    const ty = body.y - PET_HEIGHT + body.offsetY;
    const visScale = isRigMode ? 1 : (SPRITE_VISUAL_SCALE[currentSpriteName] || 1);
    const sx = (body.scale * visScale * (body.squashX || 1)).toFixed(3);
    const sy = (body.scale * visScale * (body.squashY || 1)).toFixed(3);
    const rot = (body.tiltDeg || 0).toFixed(1);
    actorEl.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${sx}, ${sy}) rotate(${rot}deg)`;
    actorEl.classList.toggle('is-rig-mode', isRigMode);
    if (!isRigMode && FALLBACK_PRELOAD_NAMES.has(currentSpriteName)) {
      const targetUrl = spriteUrl(currentSpriteName);
      if (spriteImgEl.getAttribute('src') !== targetUrl) {
        ensureSpriteCached(currentSpriteName);
        spriteImgEl.src = targetUrl;
      }
    } else if (spriteImgEl.hasAttribute('src')) {
      spriteImgEl.removeAttribute('src');
    }
    actorEl.classList.toggle('is-flipped', body.facing > 0 && !body.fourthWall);
    actorEl.classList.toggle('is-bobbing', Boolean(body.bobbing) && !reducedMotion);
    actorEl.classList.toggle('is-fourth-wall', Boolean(body.fourthWall));
    actorEl.classList.toggle('is-dragging', pointer.mode === 'drag');
  }

  function frame(now) {
    if (destroyed || !enabled || document.hidden) {
      rafId = 0;
      return;
    }

    if (!lastFrameTime) lastFrameTime = now;
    const dt = Math.min(0.05, Math.max(0, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    rescanTimer += dt;
    if (layoutDirty || rescanTimer >= RESCAN_INTERVAL) {
      rescanTimer = 0;
      scanPlatforms();
      syncFocusContext(true);
    }

    if (pointer.active && pointer.mode === 'pending') {
      const heldMs = performance.now() - pointer.downAt;
      const dist = Math.hypot(pointer.lastX - pointer.startX, pointer.lastY - pointer.startY);
      if (heldMs >= 220 || dist >= 26) {
        pointer.mode = 'drag';
        activeJump = null;
        navQueue = [];
        body.onGround = false;
        body.grounded = false;
        startScenario('drag_dangle');
      }
    }

    if (pointer.active && pointer.mode === 'drag') {
      body.x = lerp(body.x, clamp(pointer.lastX, 36, viewport.width - 36), 1 - Math.exp(-20 * dt));
      body.y = lerp(body.y, clamp(pointer.lastY + 46, 90, viewport.height - 8), 1 - Math.exp(-20 * dt));
      body.tiltDeg = clamp(-pointer.vx * 0.04, -18, 18);
    } else if (pointer.active && pointer.mode === 'pet') {
      pointer.petEmitTimer -= dt;
      if (pointer.petEmitTimer <= 0) {
        pointer.petEmitTimer = 0.28;
        spawnParticle(Math.random() > 0.35 ? 'heart' : 'sparkle', body.x + (Math.random() - 0.5) * 24, body.y - 72);
      }
    }

    updateScenario(dt);
    const rigPose = (!body.fourthWall)
      ? resolveRigPoseKey(currentSpriteName, scenario?.id, scenario?.stage)
      : null;
    if (rigPose && rigRenderer.isReady()) {
      isRigMode = true;
      const speedNorm = Math.abs(body.vx) > 140 ? 1.45 : 1.0;
      rigRenderer.stepAndDraw(dt, rigPose, {
        dragTilt: body.tiltDeg || 0,
        reducedMotion,
        hasFocusTarget: Boolean(lastContext.hasFocusTarget),
        speedNorm,
      });
    } else {
      isRigMode = false;
    }
    if (!activeJump && pointer.mode !== 'drag') {
      const relax = 1 - Math.exp(-12 * dt);
      body.squashX = (body.squashX || 1) + (1 - (body.squashX || 1)) * relax;
      body.squashY = (body.squashY || 1) + (1 - (body.squashY || 1)) * relax;
      body.tiltDeg = (body.tiltDeg || 0) + (0 - (body.tiltDeg || 0)) * relax;
    }
    updateEffects(dt);
    renderActor();

    rafId = window.requestAnimationFrame(frame);
  }

  function startLoop() {
    if (destroyed || !enabled || document.hidden || rafId) return;
    lastFrameTime = 0;
    rafId = window.requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastFrameTime = 0;
  }

  function onPointerDown(event) {
    if (!enabled || destroyed || event.button > 0) return;
    event.preventDefault();
    event.stopPropagation();
    try {
      spriteBtnEl.setPointerCapture(event.pointerId);
    } catch {}
    pointer.active = true;
    pointer.id = event.pointerId;
    pointer.mode = 'pending';
    pointer.startX = event.clientX;
    pointer.startY = event.clientY;
    pointer.lastX = event.clientX;
    pointer.lastY = event.clientY;
    pointer.downAt = performance.now();
    pointer.dirChanges = 0;
    pointer.lastDir = 0;
    pointer.petEmitTimer = 0;
    pointer.vx = 0;
    pointer.vy = 0;
  }

  function onPointerMove(event) {
    if (!pointer.active || event.pointerId !== pointer.id) return;
    const dx = event.clientX - pointer.lastX;
    const dy = event.clientY - pointer.lastY;
    pointer.vx = clamp(dx * 22, -420, 420);
    pointer.vy = clamp(dy * 22, -220, 120);
    pointer.lastX = event.clientX;
    pointer.lastY = event.clientY;

    if (pointer.mode === 'pending' && Math.abs(dx) > 3) {
      const dir = dx > 0 ? 1 : -1;
      if (pointer.lastDir && dir !== pointer.lastDir) {
        pointer.dirChanges += 1;
      }
      pointer.lastDir = dir;
      if (pointer.dirChanges >= 2 && Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY) < 42) {
        pointer.mode = 'pet';
        startScenario('petted_purr');
        spawnHeartBurst(body.x, body.y, 4);
      }
    }
  }

  function onPointerUp(event) {
    if (!pointer.active || event.pointerId !== pointer.id) return;
    try {
      spriteBtnEl.releasePointerCapture(event.pointerId);
    } catch {}
    const mode = pointer.mode;
    const heldMs = performance.now() - pointer.downAt;
    const dist = Math.hypot(pointer.lastX - pointer.startX, pointer.lastY - pointer.startY);
    pointer.active = false;
    pointer.id = null;
    pointer.mode = null;

    if (mode === 'drag') {
      body.vx = clamp(pointer.vx, -420, 420);
      body.vy = clamp(pointer.vy, -220, 120);
      body.onGround = false;
      body.grounded = false;
      if (scenario && scenario.id === 'drag_dangle') {
        scenario.stage = 'falling';
        scenario.phaseTime = 0;
      }
    } else if (mode === 'pending' && heldMs < 220 && dist < 14) {
      spawnHeartBurst(body.x, body.y, 7);
      startScenario('happy_hop');
    }
  }

  function onVisibilityChange() {
    if (document.hidden) {
      stopLoop();
    } else if (enabled && !destroyed) {
      layoutDirty = true;
      startLoop();
    }
  }

  function onLayoutSignal() {
    layoutDirty = true;
  }

  function onReducedMotionChange(event) {
    reducedMotion = Boolean(event.matches);
  }

  spriteBtnEl.addEventListener('pointerdown', onPointerDown);
  spriteBtnEl.addEventListener('pointermove', onPointerMove);
  spriteBtnEl.addEventListener('pointerup', onPointerUp);
  spriteBtnEl.addEventListener('pointercancel', onPointerUp);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('resize', onLayoutSignal, { passive: true });
  window.addEventListener('scroll', onLayoutSignal, { passive: true, capture: true });
  if (reducedMotionQuery && typeof reducedMotionQuery.addEventListener === 'function') {
    reducedMotionQuery.addEventListener('change', onReducedMotionChange);
  }

  function setEnabled(nextEnabled) {
    if (destroyed) return;
    enabled = Boolean(nextEnabled);
    stageEl.classList.toggle('is-hidden', !enabled);
    stageEl.setAttribute('aria-hidden', enabled ? 'false' : 'true');
    syncToggleButton();

    if (enabled) {
      layoutDirty = true;
      scanPlatforms();
      renderActor();
      startLoop();
    } else {
      stopLoop();
    }
  }

  function notifyLayoutChanged() {
    if (destroyed) return;
    layoutDirty = true;
    if (enabled && !document.hidden) {
      scanPlatforms();
      syncFocusContext(true);
      renderActor();
    }
  }

  function triggerScenario(id) {
    if (destroyed || !id) return false;
    if (!enabled) setEnabled(true);
    scanPlatforms();
    startScenario(id);
    renderActor();
    return true;
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    stopLoop();
    rigRenderer.destroy();
    clearAllProps();
    clearAllEffects();

    spriteBtnEl.removeEventListener('pointerdown', onPointerDown);
    spriteBtnEl.removeEventListener('pointermove', onPointerMove);
    spriteBtnEl.removeEventListener('pointerup', onPointerUp);
    spriteBtnEl.removeEventListener('pointercancel', onPointerUp);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('resize', onLayoutSignal);
    window.removeEventListener('scroll', onLayoutSignal, true);
    if (reducedMotionQuery && typeof reducedMotionQuery.removeEventListener === 'function') {
      reducedMotionQuery.removeEventListener('change', onReducedMotionChange);
    }

    if (stageEl.parentNode) {
      stageEl.parentNode.removeChild(stageEl);
    }
  }

  function getState() {
    return {
      enabled,
      scenarioId: scenario ? scenario.id : null,
      stage: scenario ? scenario.stage : null,
      sprite: currentSpriteName,
      x: Math.round(body.x),
      y: Math.round(body.y),
      facing: body.facing,
      isScene: Boolean(body.isScene),
      scale: Number(body.scale.toFixed(2)),
      jumping: Boolean(activeJump),
      jumpPhase: activeJump ? activeJump.phase : null,
      hasFocusTarget: Boolean(lastContext.hasFocusTarget),
      focusKey: lastContext.focusKey || null,
      focusPlatformId: getPrimaryFocusPlatform()?.id || null,
      focusCount: getFocusPlatforms().length,
      renderMode: isRigMode ? 'rig' : 'sprite',
      rigReady: rigRenderer.isReady(),
    };
  }

  // Initial boot
  setSprite('idle_sit');
  scanPlatforms();
  const initialPlat = getFloorPlatform();
  body.platformId = initialPlat.id;
  body.x = clamp(initialPlat.centerX, initialPlat.left + PET_HALF_W, initialPlat.right - PET_HALF_W);
  body.y = initialPlat.top;
  renderActor();
  setEnabled(enabled);

  return {
    setEnabled,
    notifyLayoutChanged,
    triggerScenario,
    getState,
    destroy,
  };
}
