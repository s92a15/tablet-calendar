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

const SPRITE_BASE = './assets/pet/sprites/';
const PLATFORM_SELECTOR = '.card, .week-col, .event-row, .tt-lesson';

const SPRITE_NAMES = [
  'walk_0',
  'walk_1',
  'walk_2',
  'walk_3',
  'idle_sit',
  'jump_up',
  'fall_down',
  'pounce_bat',
  'doze_nod',
  'sleep_curl',
  'eat_bow',
  'drink_lap',
  'catnip_roll_1',
  'catnip_roll_2',
  'groom_lick',
  'fourth_wall',
  'yarn_ball',
  'plush_fish',
  'feather_wand',
  'cat_wheel',
  'cardboard_box',
  'catnip_pot',
  'food_bowl',
  'water_bowl',
];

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

const PET_WIDTH = 64;
const PET_HEIGHT = 64;
const PET_HALF_W = PET_WIDTH / 2;
const GRAVITY = 1350;
const WALK_SPEED = 118;
const SPRINT_SPEED = 192;
const FOURTH_WALL_SCALE = 2.1;
const RESCAN_INTERVAL = 0.65;

const SVG_NS = 'http://www.w3.org/2000/svg';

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
  return `${SPRITE_BASE}${name}.webp`;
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
    isFloor: Boolean(raw.isFloor || top >= vh - 16),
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

  spriteBtnEl.appendChild(spriteImgEl);
  actorEl.appendChild(spriteBtnEl);
  stageEl.appendChild(actorEl);
  document.body.appendChild(stageEl);

  const spriteCache = new Map();
  for (const name of SPRITE_NAMES) {
    const img = new Image();
    img.decoding = 'async';
    img.src = spriteUrl(name);
    spriteCache.set(name, img);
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
  let idleCooldown = 0.8;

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
    const cached = spriteCache.get(resolved);
    spriteImgEl.src = cached ? cached.src : spriteUrl(resolved);
  }

  function getWalkSprite(dt, speedMultiplier = 1) {
    const cadence = reducedMotion ? 4.5 : 9.5 * speedMultiplier;
    walkFrameClock = (walkFrameClock + dt * cadence) % 4;
    return `walk_${Math.floor(walkFrameClock)}`;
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

    if (pageEl && typeof pageEl.querySelectorAll === 'function') {
      const nodes = pageEl.querySelectorAll(PLATFORM_SELECTOR);
      let idx = 0;
      for (const el of nodes) {
        if (!el || el.closest('#petStage')) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width < 56 || rect.height < 14) continue;
        if (rect.bottom < 40 || rect.top > viewport.height - 10) continue;
        if (rect.right < 20 || rect.left > viewport.width - 20) continue;

        const cs = window.getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) <= 0.05) {
          continue;
        }

        const clippedLeft = clamp(rect.left, 8, viewport.width - 8);
        const clippedRight = clamp(rect.right, 8, viewport.width - 8);
        if (clippedRight - clippedLeft < 52) continue;

        rawRects.push({
          id: el.id || `card_${idx}`,
          left: clippedLeft,
          right: clippedRight,
          top: rect.top,
          bottom: rect.bottom,
          width: clippedRight - clippedLeft,
          height: rect.height,
        });
        idx += 1;
      }
    }

    let scanned = [];
    try {
      const result = scanPlatformsFromRects(rawRects, viewport);
      if (Array.isArray(result)) {
        scanned = result
          .map((p, i) => normalizePlatform(p, i, viewport.width, viewport.height))
          .filter(Boolean);
      }
    } catch {
      scanned = rawRects
        .map((r, i) => normalizePlatform(r, i, viewport.width, viewport.height))
        .filter(Boolean);
    }

    if (!scanned.some((p) => p.isFloor)) {
      scanned.push(createFloorPlatform(viewport.width, viewport.height));
    }

    platforms = scanned;
    layoutDirty = false;

    if (body.onGround && !activeJump && !body.fourthWall) {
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
    prop.el.style.transformOrigin = origin;
    prop.el.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) rotate(${prop.rotation.toFixed(2)}deg) scale(${prop.scaleX}, ${prop.scaleY})`;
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
    el.style.setProperty('--pet-paw-x', `${(x - 23).toFixed(1)}px`);
    el.style.setProperty('--pet-paw-y', `${(y - 23).toFixed(1)}px`);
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
      solved = solveParabolicJump(
        { x: fromX, y: fromY },
        { x: toX, y: toY },
        { gravity: GRAVITY, maxApex: 130, minDuration: 0.34, maxDuration: 0.88 }
      );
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
      rawPath = planLedgePath(
        platforms,
        startPlat ? startPlat.id : null,
        goalPlat.id,
        { maxJumpHeight: 260, maxJumpDist: 420 }
      );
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

    if (reducedMotion) {
      body.x = landingX;
      body.y = landingY;
      body.vx = 0;
      body.vy = 0;
      body.onGround = true;
      body.grounded = true;
      body.platformId = targetPlat.id;
      activeJump = null;
      setSprite('idle_sit');
      return;
    }

    const solution = computeJumpSolution(body.x, body.y, landingX, landingY);
    body.vx = solution.vx;
    body.vy = solution.vy;
    body.gravity = solution.gravity;
    body.onGround = false;
    body.grounded = false;
    body.facing = landingX >= body.x ? 1 : -1;

    activeJump = {
      startX: body.x,
      startY: body.y,
      targetX: landingX,
      targetY: landingY,
      targetPlatformId: targetPlat.id,
      duration: solution.duration,
      elapsed: 0,
    };
    setSprite('jump_up');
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
    const bounds = { width: viewport.width, height: viewport.height };
    const prevX = body.x;
    const prevY = body.y;
    try {
      const next = stepBodyPhysics(body, dt, platforms, bounds);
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
    const bounds = { width: viewport.width, height: viewport.height };
    const prevX = prop.x;
    const prevY = prop.y;
    const prevRot = prop.rotation;

    try {
      const next = stepPropPhysics(prop, dt, platforms, bounds);
      if (next && typeof next === 'object') {
        if (Number.isFinite(next.x)) prop.x = next.x;
        if (Number.isFinite(next.y)) prop.y = next.y;
        if (Number.isFinite(next.vx)) prop.vx = next.vx;
        if (Number.isFinite(next.vy)) prop.vy = next.vy;
        if (Number.isFinite(next.rotation)) prop.rotation = next.rotation;
        if (typeof next.onGround === 'boolean') prop.onGround = next.onGround;
        if (typeof next.grounded === 'boolean') prop.grounded = next.grounded;
        if (next.platformId) prop.platformId = next.platformId;
      }
    } catch {
      prop.vy += prop.gravity * dt;
      prop.x += prop.vx * dt;
      prop.y += prop.vy * dt;
    }

    if (prop.x === prevX && prop.y === prevY && (Math.abs(prop.vx) > 0.5 || Math.abs(prop.vy) > 0.5)) {
      prop.vy += prop.gravity * dt;
      prop.x += prop.vx * dt;
      prop.y += prop.vy * dt;
    }

    // Platform collision safety for bouncing/rolling props
    let landed = false;
    if (prop.vy >= 0) {
      for (const p of platforms) {
        if (prop.x >= p.left - prop.radius * 0.5 && prop.x <= p.right + prop.radius * 0.5) {
          if (prevY <= p.top + 8 && prop.y >= p.top) {
            prop.y = p.top;
            if (Math.abs(prop.vy) > 65) {
              prop.vy = -prop.vy * prop.restitution;
            } else {
              prop.vy = 0;
              prop.onGround = true;
              prop.grounded = true;
              prop.platformId = p.id;
            }
            prop.vx *= Math.pow(prop.friction, dt * 60);
            landed = true;
            break;
          }
        }
      }
    }

    if (!landed && prop.y >= viewport.height - 6) {
      prop.y = viewport.height - 6;
      if (Math.abs(prop.vy) > 65) {
        prop.vy = -prop.vy * prop.restitution;
      } else {
        prop.vy = 0;
        prop.onGround = true;
        prop.grounded = true;
        prop.platformId = '__floor__';
      }
      prop.vx *= Math.pow(prop.friction, dt * 60);
    }

    const minX = prop.radius + 6;
    const maxX = viewport.width - prop.radius - 6;
    if (prop.x < minX) {
      prop.x = minX;
      prop.vx = Math.abs(prop.vx) * prop.restitution;
    } else if (prop.x > maxX) {
      prop.x = maxX;
      prop.vx = -Math.abs(prop.vx) * prop.restitution;
    }

    if (prop.rotation === prevRot && Math.abs(prop.vx) > 2) {
      prop.rotation += ((prop.vx * dt) / Math.max(10, prop.radius)) * (180 / Math.PI);
    }

    renderProp(prop);
  }

  function stepActiveJump(dt) {
    if (!activeJump) return false;

    activeJump.elapsed += dt;
    stepPhysicsBody(dt);

    const targetPlat = getPlatformById(activeJump.targetPlatformId) || getFloorPlatform();
    const t = activeJump.elapsed / Math.max(0.1, activeJump.duration);

    setSprite(body.vy < -25 ? 'jump_up' : 'fall_down');

    const reachedTime = t >= 1;
    const descendingOntoTarget =
      body.vy >= 0 &&
      t >= 0.6 &&
      body.y >= targetPlat.top - 4 &&
      body.x >= targetPlat.left - 18 &&
      body.x <= targetPlat.right + 18;

    if (reachedTime || descendingOntoTarget) {
      const margin = Math.min(PET_HALF_W * 0.65, targetPlat.width * 0.25);
      body.x = clamp(activeJump.targetX, targetPlat.left + margin, targetPlat.right - margin);
      body.y = targetPlat.top;
      body.vx = 0;
      body.vy = 0;
      body.onGround = true;
      body.grounded = true;
      body.platformId = targetPlat.id;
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

  function pickOtherPlatform(preferElevated = false, minWidth = 72) {
    const curr = getCurrentPlatform();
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

  function pickWidePlatform(minWidth = 115) {
    const curr = getCurrentPlatform();
    if (curr && curr.width >= minWidth) return curr;
    const wide = platforms.filter((p) => p.width >= minWidth);
    if (wide.length > 0) {
      return wide[Math.floor(Math.random() * wide.length)];
    }
    return getFloorPlatform();
  }

  function pickElevatedPlatform(minWidth = 90) {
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
    body.offsetY = 0;
    body.bobbing = false;
    body.fourthWall = false;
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
    body.offsetY = 0;
    body.bobbing = false;
    body.fourthWall = false;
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

    if (id === 'ledge_tour' || id === 'card_hop' || id === 'roam') {
      const target = pickOtherPlatform(false, 64);
      queueMultiHopNavigation(target);
      scenario.data.hopsRemaining = platforms.length > 2 ? 2 : 1;
      scenario.stage = 'hopping';
      return;
    }

    if (id === 'wheel_sprint') {
      const plat = pickWidePlatform(115);
      const center = clamp(plat.centerX, plat.left + 58, plat.right - 58);
      if (getCurrentPlatform()?.id !== plat.id) {
        queueMultiHopNavigation(plat, center);
      }
      scenario.data.targetX = center;
      scenario.stage = 'approach';
      return;
    }

    if (id === 'yarn_chase') {
      const plat = pickWidePlatform(130);
      if (getCurrentPlatform()?.id !== plat.id) {
        queueMultiHopNavigation(plat, plat.centerX);
      }
      scenario.stage = 'approach';
      return;
    }

    if (id === 'yarn_ledge_drop') {
      const elevated = pickElevatedPlatform(90);
      if (!elevated) {
        startScenario('yarn_chase');
        return;
      }
      const dropRight = elevated.right < viewport.width - 70;
      const edgeX = dropRight ? elevated.right - 34 : elevated.left + 34;
      scenario.data.dropDir = dropRight ? 1 : -1;
      scenario.data.ledgeId = elevated.id;
      scenario.data.edgeX = edgeX;
      if (getCurrentPlatform()?.id !== elevated.id) {
        queueMultiHopNavigation(elevated, edgeX);
      }
      scenario.stage = 'approach';
      return;
    }

    if (id === 'feather_hunt') {
      const plat = pickWidePlatform(120);
      if (getCurrentPlatform()?.id !== plat.id) {
        queueMultiHopNavigation(plat, plat.centerX);
      }
      scenario.stage = 'approach';
      return;
    }

    if (id === 'box_fits_sits') {
      const plat = pickWidePlatform(110);
      const boxX = clamp(plat.centerX, plat.left + 54, plat.right - 54);
      scenario.data.boxX = boxX;
      if (getCurrentPlatform()?.id !== plat.id) {
        queueMultiHopNavigation(plat, boxX - 42);
      }
      scenario.stage = 'approach';
      return;
    }

    if (id === 'plush_cuddle_kick') {
      const plat = pickWidePlatform(110);
      if (getCurrentPlatform()?.id !== plat.id) {
        queueMultiHopNavigation(plat, plat.centerX);
      }
      scenario.stage = 'approach';
      return;
    }

    if (id === 'catnip_bliss' || id === 'snack_time' || id === 'water_break') {
      const plat = pickWidePlatform(100);
      if (getCurrentPlatform()?.id !== plat.id) {
        queueMultiHopNavigation(plat, plat.centerX);
      }
      scenario.stage = 'approach';
      return;
    }

    if (id === 'power_nap' || id === 'groom_break') {
      scenario.stage = 'sit';
      setSprite('idle_sit');
      return;
    }

    if (id === 'fourth_wall_tap') {
      const targetX = clamp(body.x, viewport.width * 0.25, viewport.width * 0.75);
      const targetY = clamp(viewport.height * 0.78, 220, viewport.height - 24);
      scenario.data.startX = body.x;
      scenario.data.startY = body.y;
      scenario.data.targetX = targetX;
      scenario.data.targetY = targetY;
      scenario.data.tapsDone = 0;
      scenario.data.tapTimes = [1.25, 2.35, 3.45];
      scenario.stage = 'zoom_in';
      body.fourthWall = true;
      body.onGround = false;
      setSprite('fourth_wall');
      return;
    }

    if (id === 'happy_hop') {
      const nextPlat = pickOtherPlatform(false, 60);
      if (nextPlat && nextPlat.id !== getCurrentPlatform()?.id) {
        startJumpToPlatform(nextPlat);
      } else {
        const curr = getCurrentPlatform() || getFloorPlatform();
        const farX = body.x < curr.centerX ? curr.right - 36 : curr.left + 36;
        startJumpToPlatform(curr, farX);
      }
      scenario.stage = 'hopping';
      return;
    }

    // Fallback for any additional scenario definitions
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
        'ledge_tour',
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
      ].filter((id) => !recentScenarios.slice(-2).includes(id));
      chosen = pool[Math.floor(Math.random() * pool.length)] || 'ledge_tour';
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

    scenario.elapsed += dt;
    scenario.phaseTime += dt;
    const { id, data } = scenario;

    // 1. Happy hop (click response)
    if (id === 'happy_hop') {
      if (stepActiveJump(dt)) return;
      if (scenario.phaseTime > 0.35) {
        finishScenario();
      }
      return;
    }

    // 2. Multi-hop parabolic jumps across cards
    if (id === 'ledge_tour' || id === 'card_hop' || id === 'roam') {
      if (stepNavigation(dt)) {
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.phaseTime < 0.75) {
        setSprite('idle_sit');
        return;
      }
      if (data.hopsRemaining > 0) {
        data.hopsRemaining -= 1;
        const nextPlat = pickOtherPlatform(false, 64);
        queueMultiHopNavigation(nextPlat);
        scenario.phaseTime = 0;
        return;
      }
      finishScenario();
      return;
    }

    // 3. Cat Wheel Sprint
    if (id === 'wheel_sprint') {
      if (scenario.stage === 'approach') {
        if (stepNavigation(dt)) return;
        const plat = getCurrentPlatform();
        const atSpot = walkTowardX(data.targetX, dt, WALK_SPEED, plat);
        if (atSpot) {
          const wheel = createProp({
            sprite: 'cat_wheel',
            x: body.x,
            y: body.y + 4,
            width: 92,
            height: 92,
            layer: 'behind',
            anchor: 'bottom',
            spinClass: true,
          });
          if (body.facing < 0) wheel.img.classList.add('is-reverse');
          data.wheel = wheel;
          scenario.stage = 'sprint';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'sprint') {
        const ramp = clamp(scenario.phaseTime / 1.1, 0.5, 1.85);
        setSprite(getWalkSprite(dt, ramp));
        body.offsetY = reducedMotion ? 0 : -Math.abs(Math.sin(scenario.phaseTime * 16)) * 3;
        if (scenario.phaseTime >= 4.2) {
          if (data.wheel) data.wheel.img.classList.remove('pet-wheel-spin');
          body.offsetY = 0;
          setSprite('idle_sit');
          scenario.stage = 'cooldown';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'cooldown') {
        if (data.wheel && scenario.phaseTime > 0.4) {
          data.wheel.el.classList.add('is-fading');
        }
        if (scenario.phaseTime >= 1.1) {
          finishScenario();
        }
        return;
      }
    }

    // 4. Yarn Chase
    if (id === 'yarn_chase') {
      if (scenario.stage === 'approach') {
        if (stepNavigation(dt)) return;
        const plat = getCurrentPlatform();
        const yarnX = clamp(body.x + body.facing * 42, plat.left + 26, plat.right - 26);
        data.yarn = createProp({
          sprite: 'yarn_ball',
          x: yarnX,
          y: plat.top,
          width: 34,
          height: 34,
          layer: 'front',
          anchor: 'bottom',
          radius: 17,
          vx: body.facing * 145,
          vy: -130,
          restitution: 0.66,
          friction: 0.965,
        });
        data.batCount = 0;
        data.batTimer = 0;
        scenario.stage = 'chase';
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === 'chase') {
        const yarn = data.yarn;
        const plat = getCurrentPlatform();
        stepPhysicsProp(yarn, dt);

        if (data.batTimer > 0) {
          data.batTimer -= dt;
          setSprite('pounce_bat');
        } else {
          const distX = yarn.x - body.x;
          if (Math.abs(distX) > 26) {
            walkTowardX(yarn.x, dt, SPRINT_SPEED, plat);
          } else {
            const kickDir = body.x > plat.centerX ? -1 : 1;
            body.facing = kickDir;
            yarn.vx = kickDir * (165 + Math.random() * 80);
            yarn.vy = -(120 + Math.random() * 90);
            data.batCount += 1;
            data.batTimer = 0.28;
            setSprite('pounce_bat');
            spawnParticle('sparkle', yarn.x, yarn.y - 18);
          }
        }

        if (scenario.phaseTime >= 6.2 || data.batCount >= 5) {
          if (yarn) yarn.el.classList.add('is-fading');
          scenario.stage = 'finish';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'finish') {
        setSprite('idle_sit');
        if (scenario.phaseTime >= 0.65) finishScenario();
        return;
      }
    }

    // 5. Yarn Ledge Drop
    if (id === 'yarn_ledge_drop') {
      if (scenario.stage === 'approach') {
        if (stepNavigation(dt)) return;
        const plat = getPlatformById(data.ledgeId) || getCurrentPlatform();
        const atEdge = walkTowardX(data.edgeX, dt, WALK_SPEED, plat);
        if (atEdge) {
          body.facing = data.dropDir;
          data.yarn = createProp({
            sprite: 'yarn_ball',
            x: body.x + data.dropDir * 24,
            y: plat.top,
            width: 34,
            height: 34,
            layer: 'front',
            anchor: 'bottom',
            radius: 17,
            restitution: 0.68,
            friction: 0.96,
          });
          scenario.stage = 'nudge';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'nudge') {
        setSprite('pounce_bat');
        if (scenario.phaseTime >= 0.32 && !data.nudged) {
          data.nudged = true;
          data.yarn.vx = data.dropDir * 125;
          data.yarn.vy = -85;
          spawnParticle('sparkle', data.yarn.x, data.yarn.y - 16);
        }
        if (data.nudged) {
          stepPhysicsProp(data.yarn, dt);
        }
        if (scenario.phaseTime >= 1.55) {
          scenario.stage = 'watch_fall';
          scenario.phaseTime = 0;
          setSprite('doze_nod');
        }
        return;
      }
      if (scenario.stage === 'watch_fall') {
        stepPhysicsProp(data.yarn, dt);
        if (scenario.phaseTime >= 0.75) {
          const landingPlat = getPlatformById(data.yarn.platformId) || getFloorPlatform();
          startJumpToPlatform(landingPlat, data.yarn.x - data.dropDir * 28);
          scenario.stage = 'chase_below';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'chase_below') {
        stepPhysicsProp(data.yarn, dt);
        if (stepActiveJump(dt)) return;
        const plat = getCurrentPlatform();
        walkTowardX(data.yarn.x, dt, SPRINT_SPEED, plat);
        if (scenario.phaseTime >= 2.2) {
          data.yarn.el.classList.add('is-fading');
          scenario.stage = 'finish';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'finish') {
        setSprite('idle_sit');
        if (scenario.phaseTime >= 0.55) finishScenario();
        return;
      }
    }

    // 6. Feather Hunt
    if (id === 'feather_hunt') {
      if (scenario.stage === 'approach') {
        if (stepNavigation(dt)) return;
        const plat = getCurrentPlatform();
        data.anchorX = clamp(body.x, 90, viewport.width - 90);
        data.wandHeight = Math.max(110, Math.min(260, plat.top - 78));
        data.wandTop = Math.max(0, plat.top - data.wandHeight - 62);
        data.wand = createProp({
          sprite: 'feather_wand',
          x: data.anchorX,
          y: data.wandTop,
          width: 56,
          height: data.wandHeight,
          layer: 'front',
          anchor: 'top',
          extraClass: 'is-swinging',
        });
        data.swats = 0;
        data.leapTimer = 0;
        data.inLeap = false;
        data.leapVy = 0;
        scenario.stage = 'hunt';
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === 'hunt') {
        const plat = getCurrentPlatform();
        const swingFreq = reducedMotion ? 1.4 : 3.2;
        const maxAngle = reducedMotion ? 10 : 24;
        const angleDeg = Math.sin(scenario.phaseTime * swingFreq) * maxAngle;
        data.wand.rotation = angleDeg;
        renderProp(data.wand);

        const rad = (angleDeg * Math.PI) / 180;
        const tipX = data.anchorX - Math.sin(rad) * data.wandHeight * 0.88;

        if (data.inLeap) {
          data.leapVy += GRAVITY * dt;
          body.offsetY += data.leapVy * dt;
          if (body.offsetY <= -38) {
            setSprite('pounce_bat');
          } else {
            setSprite(data.leapVy < 0 ? 'jump_up' : 'fall_down');
          }
          if (body.offsetY >= 0) {
            body.offsetY = 0;
            data.inLeap = false;
            data.leapTimer = 0.75;
            setSprite('idle_sit');
          }
        } else {
          data.leapTimer = Math.max(0, data.leapTimer - dt);
          const dist = Math.abs(tipX - body.x);
          if (dist > 14) {
            walkTowardX(tipX, dt, WALK_SPEED * 1.35, plat);
          } else {
            body.facing = tipX >= body.x ? 1 : -1;
            setSprite('idle_sit');
          }
          if (dist < 26 && data.leapTimer <= 0 && !reducedMotion) {
            data.inLeap = true;
            data.leapVy = -430;
            data.swats += 1;
            spawnParticle('sparkle', tipX, plat.top - 64);
          }
        }

        if (scenario.phaseTime >= 6.4 || data.swats >= 3) {
          body.offsetY = 0;
          data.wand.el.classList.add('is-fading');
          scenario.stage = 'finish';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'finish') {
        setSprite('idle_sit');
        if (scenario.phaseTime >= 0.6) finishScenario();
        return;
      }
    }

    // 7. Cardboard Box (If I Fits, I Sits)
    if (id === 'box_fits_sits') {
      if (scenario.stage === 'approach') {
        if (stepNavigation(dt)) return;
        const plat = getCurrentPlatform();
        data.boxX = clamp(data.boxX ?? plat.centerX, plat.left + 52, plat.right - 52);
        data.box = createProp({
          sprite: 'cardboard_box',
          x: data.boxX,
          y: plat.top,
          width: 74,
          height: 54,
          layer: 'front',
          anchor: 'bottom',
        });
        scenario.stage = 'walk_to_box';
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === 'walk_to_box') {
        const plat = getCurrentPlatform();
        const sideX = body.x < data.boxX ? data.boxX - 42 : data.boxX + 42;
        const arrived = walkTowardX(sideX, dt, WALK_SPEED, plat);
        if (arrived) {
          body.facing = data.boxX >= body.x ? 1 : -1;
          scenario.stage = 'hop_in';
          scenario.phaseTime = 0;
          data.hopStartX = body.x;
        }
        return;
      }
      if (scenario.stage === 'hop_in') {
        const t = clamp(scenario.phaseTime / 0.45, 0, 1);
        body.x = lerp(data.hopStartX, data.boxX, t);
        body.offsetY = -Math.sin(t * Math.PI) * 38;
        setSprite(t < 0.5 ? 'jump_up' : 'fall_down');
        if (t >= 1) {
          body.offsetY = 6;
          scenario.stage = 'peek';
          scenario.phaseTime = 0;
          setSprite('idle_sit');
        }
        return;
      }
      if (scenario.stage === 'peek') {
        body.offsetY = 6;
        if (scenario.phaseTime > 1.5 && scenario.phaseTime < 2.2) {
          setSprite('pounce_bat');
        } else if (scenario.phaseTime > 2.8) {
          setSprite('doze_nod');
        } else {
          setSprite('idle_sit');
        }
        if (scenario.phaseTime >= 4.4) {
          scenario.stage = 'hop_out';
          scenario.phaseTime = 0;
          data.exitX = data.boxX + (body.facing || 1) * 48;
        }
        return;
      }
      if (scenario.stage === 'hop_out') {
        const plat = getCurrentPlatform();
        const targetExit = clamp(data.exitX, plat.left + 28, plat.right - 28);
        const t = clamp(scenario.phaseTime / 0.45, 0, 1);
        body.x = lerp(data.boxX, targetExit, t);
        body.offsetY = -Math.sin(t * Math.PI) * 36;
        setSprite(t < 0.5 ? 'jump_up' : 'fall_down');
        if (t >= 1) {
          body.offsetY = 0;
          if (data.box) data.box.el.classList.add('is-fading');
          scenario.stage = 'finish';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'finish') {
        setSprite('idle_sit');
        if (scenario.phaseTime >= 0.55) finishScenario();
        return;
      }
    }

    // 8. Plush Fish Cuddle & Bunny-Kick
    if (id === 'plush_cuddle_kick') {
      if (scenario.stage === 'approach') {
        if (stepNavigation(dt)) return;
        const plat = getCurrentPlatform();
        const fishX = clamp(body.x + body.facing * 36, plat.left + 28, plat.right - 28);
        data.fish = createProp({
          sprite: 'plush_fish',
          x: fishX,
          y: plat.top,
          width: 44,
          height: 30,
          layer: 'front',
          anchor: 'bottom',
          radius: 14,
          restitution: 0.35,
          friction: 0.9,
        });
        scenario.stage = 'pounce';
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === 'pounce') {
        stepPhysicsProp(data.fish, dt);
        setSprite('pounce_bat');
        if (scenario.phaseTime >= 0.45) {
          data.fish.vx = body.facing * 55;
          data.fish.vy = -70;
          scenario.stage = 'kick';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'kick') {
        stepPhysicsProp(data.fish, dt);
        const frame = Math.floor(scenario.phaseTime * (reducedMotion ? 2 : 5)) % 2;
        setSprite(frame === 0 ? 'catnip_roll_1' : 'catnip_roll_2');
        body.x = lerp(body.x, data.fish.x - body.facing * 12, dt * 3);
        if (scenario.phaseTime >= 2.8) {
          spawnParticle('heart', body.x, body.y - 44);
          scenario.stage = 'cuddle';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'cuddle') {
        stepPhysicsProp(data.fish, dt);
        setSprite('sleep_curl');
        if (scenario.phaseTime >= 2.1) {
          data.fish.el.classList.add('is-fading');
        }
        if (scenario.phaseTime >= 2.7) finishScenario();
        return;
      }
    }

    // 9. Catnip Bliss
    if (id === 'catnip_bliss') {
      if (scenario.stage === 'approach') {
        if (stepNavigation(dt)) return;
        const plat = getCurrentPlatform();
        const potX = clamp(body.x + body.facing * 38, plat.left + 28, plat.right - 28);
        data.pot = createProp({
          sprite: 'catnip_pot',
          x: potX,
          y: plat.top,
          width: 44,
          height: 48,
          layer: 'behind',
          anchor: 'bottom',
        });
        data.sparkleTimer = 0.4;
        scenario.stage = 'sniff';
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === 'sniff') {
        setSprite('eat_bow');
        body.bobbing = true;
        if (scenario.phaseTime >= 1.5) {
          body.bobbing = false;
          scenario.stage = 'roll';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'roll') {
        const plat = getCurrentPlatform();
        const rollIdx = Math.floor(scenario.phaseTime * (reducedMotion ? 1.8 : 4.2)) % 2;
        setSprite(rollIdx === 0 ? 'catnip_roll_1' : 'catnip_roll_2');
        if (!reducedMotion) {
          const sway = Math.sin(scenario.phaseTime * 2.6) * 26 * dt;
          body.x = clamp(body.x + sway, plat.left + 28, plat.right - 28);
        }
        data.sparkleTimer -= dt;
        if (data.sparkleTimer <= 0) {
          data.sparkleTimer = 0.75;
          spawnParticle(Math.random() > 0.4 ? 'heart' : 'sparkle', body.x, body.y - 36);
        }
        if (scenario.phaseTime >= 4.2) {
          data.pot.el.classList.add('is-fading');
          scenario.stage = 'finish';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'finish') {
        setSprite('idle_sit');
        if (scenario.phaseTime >= 0.65) finishScenario();
        return;
      }
    }

    // 10. Snack Time
    if (id === 'snack_time') {
      if (scenario.stage === 'approach') {
        if (stepNavigation(dt)) return;
        const plat = getCurrentPlatform();
        const bowlX = clamp(body.x + body.facing * 32, plat.left + 26, plat.right - 26);
        body.facing = bowlX >= body.x ? 1 : -1;
        data.bowl = createProp({
          sprite: 'food_bowl',
          x: bowlX,
          y: plat.top,
          width: 40,
          height: 28,
          layer: 'front',
          anchor: 'bottom',
        });
        scenario.stage = 'eat';
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === 'eat') {
        const pauseBeat = scenario.phaseTime > 2.0 && scenario.phaseTime < 2.65;
        setSprite(pauseBeat ? 'idle_sit' : 'eat_bow');
        body.bobbing = !pauseBeat;
        if (scenario.phaseTime >= 4.4) {
          body.bobbing = false;
          scenario.stage = 'lick';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'lick') {
        setSprite('groom_lick');
        if (scenario.phaseTime >= 0.9 && data.bowl) {
          data.bowl.el.classList.add('is-fading');
        }
        if (scenario.phaseTime >= 1.55) finishScenario();
        return;
      }
    }

    // 11. Water Break
    if (id === 'water_break') {
      if (scenario.stage === 'approach') {
        if (stepNavigation(dt)) return;
        const plat = getCurrentPlatform();
        const bowlX = clamp(body.x + body.facing * 32, plat.left + 26, plat.right - 26);
        body.facing = bowlX >= body.x ? 1 : -1;
        data.bowl = createProp({
          sprite: 'water_bowl',
          x: bowlX,
          y: plat.top,
          width: 40,
          height: 28,
          layer: 'front',
          anchor: 'bottom',
        });
        scenario.stage = 'drink';
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === 'drink') {
        const pauseBeat = scenario.phaseTime > 1.8 && scenario.phaseTime < 2.4;
        setSprite(pauseBeat ? 'idle_sit' : 'drink_lap');
        body.bobbing = !pauseBeat;
        if (scenario.phaseTime >= 4.2) {
          body.bobbing = false;
          if (data.bowl) data.bowl.el.classList.add('is-fading');
          scenario.stage = 'finish';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'finish') {
        setSprite('idle_sit');
        if (scenario.phaseTime >= 0.6) finishScenario();
        return;
      }
    }

    // 12. Power Nap
    if (id === 'power_nap') {
      if (scenario.stage === 'sit') {
        setSprite('idle_sit');
        if (scenario.phaseTime >= 0.9) {
          scenario.stage = 'doze';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'doze') {
        setSprite('doze_nod');
        if (scenario.phaseTime >= 1.6) {
          scenario.stage = 'sleep';
          scenario.phaseTime = 0;
          data.zzzTimer = 0.5;
        }
        return;
      }
      if (scenario.stage === 'sleep') {
        setSprite('sleep_curl');
        data.zzzTimer -= dt;
        if (data.zzzTimer <= 0) {
          data.zzzTimer = 1.45;
          spawnParticle('zzz', body.x + body.facing * 14, body.y - 40, {
            dx: body.facing * 16,
            dy: -38,
            rot: body.facing * 10,
          });
        }
        if (scenario.phaseTime >= 5.2) {
          scenario.stage = 'wake';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'wake') {
        setSprite('idle_sit');
        if (scenario.phaseTime >= 0.85) finishScenario();
        return;
      }
    }

    // 13. Groom Break
    if (id === 'groom_break') {
      if (scenario.stage === 'sit') {
        setSprite('idle_sit');
        if (scenario.phaseTime >= 0.65) {
          scenario.stage = 'groom';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'groom') {
        const cycle = scenario.phaseTime % 2.0;
        setSprite(cycle < 1.35 ? 'groom_lick' : 'idle_sit');
        if (scenario.phaseTime >= 4.8) {
          finishScenario();
        }
        return;
      }
    }

    // 14. Fourth Wall Tap (2.1x scale, 3 taps + fading SVG pawprints)
    if (id === 'fourth_wall_tap') {
      setSprite('fourth_wall');
      body.fourthWall = true;

      if (scenario.stage === 'zoom_in') {
        const t = easeOutCubic(scenario.phaseTime / 0.7);
        body.scale = lerp(1, FOURTH_WALL_SCALE, t);
        body.x = lerp(data.startX, data.targetX, t);
        body.y = lerp(data.startY, data.targetY, t);
        if (scenario.phaseTime >= 0.7) {
          body.scale = FOURTH_WALL_SCALE;
          scenario.stage = 'tapping';
          scenario.phaseTime = 0;
        }
        return;
      }

      if (scenario.stage === 'tapping') {
        const tapSchedule = [0.45, 1.45, 2.45];
        let bump = 0;

        for (let i = 0; i < tapSchedule.length; i += 1) {
          const beat = tapSchedule[i];
          if (data.tapsDone === i && scenario.phaseTime >= beat) {
            data.tapsDone += 1;
            const pawOffsets = [
              { dx: -26, dy: -82, rot: -14 },
              { dx: 22, dy: -94, rot: 12 },
              { dx: -4, dy: -74, rot: -4 },
            ];
            const offset = pawOffsets[i] || { dx: 0, dy: -84, rot: 0 };
            spawnPawprint(body.x + offset.dx, body.y + offset.dy, offset.rot);
          }
          const delta = scenario.phaseTime - beat;
          if (delta >= 0 && delta < 0.22 && !reducedMotion) {
            bump = Math.sin((delta / 0.22) * Math.PI) * 0.14;
          }
        }

        body.scale = FOURTH_WALL_SCALE + bump;

        if (scenario.phaseTime >= 3.65) {
          scenario.stage = 'zoom_out';
          scenario.phaseTime = 0;
          const plat = getPlatformById(body.platformId) || getFloorPlatform();
          data.returnX = clamp(body.x, plat.left + 32, plat.right - 32);
          data.returnY = plat.top;
          data.fromX = body.x;
          data.fromY = body.y;
        }
        return;
      }

      if (scenario.stage === 'zoom_out') {
        const t = easeOutCubic(scenario.phaseTime / 0.65);
        body.scale = lerp(FOURTH_WALL_SCALE, 1, t);
        body.x = lerp(data.fromX, data.returnX, t);
        body.y = lerp(data.fromY, data.returnY, t);
        if (scenario.phaseTime >= 0.65) {
          body.scale = 1;
          body.onGround = true;
          body.grounded = true;
          finishScenario();
        }
        return;
      }
    }

    // Generic fallback
    if (scenario.elapsed >= scenario.duration) {
      finishScenario();
    }
  }

  function renderActor() {
    const tx = body.x - PET_HALF_W;
    const ty = body.y - PET_HEIGHT + body.offsetY;
    actorEl.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${body.scale.toFixed(3)})`;
    actorEl.classList.toggle('is-flipped', body.facing < 0 && !body.fourthWall);
    actorEl.classList.toggle('is-bobbing', Boolean(body.bobbing) && !reducedMotion);
    actorEl.classList.toggle('is-fourth-wall', Boolean(body.fourthWall));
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
    }

    updateScenario(dt);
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

  function onPetClick(event) {
    event.preventDefault();
    event.stopPropagation();
    if (!enabled || destroyed) return;

    spawnHeartBurst(body.x, body.y, 7);
    startScenario('happy_hop');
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

  spriteBtnEl.addEventListener('click', onPetClick);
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
    clearAllProps();
    clearAllEffects();

    spriteBtnEl.removeEventListener('click', onPetClick);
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
    destroy,
  };
}
