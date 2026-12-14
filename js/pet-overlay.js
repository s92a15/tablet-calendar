// FILE: js/pet-overlay.js
import {
  scanPlatformsFromRects,
  solveParabolicJump,
  planLedgePath,
  stepBodyPhysics,
  stepPropPhysics,
} from './pet-physics.js';
import { POSE_NAMES } from './pet-rig-data.js';
import { createPetRigRenderer } from './pet-rig-renderer.js';
import { createPetBrain, stepDrives, selectNextChain } from './pet-brain.js';

const PLATFORM_SELECTOR =
  '.card, .week-col, .week-ev-card, .day-event-card, .event-row, .tt-lesson, [data-pet-focus]';

const PET_WIDTH = 118;
const PET_HEIGHT = 118;
const PET_HALF_W = PET_WIDTH / 2;
const SCENE_HEIGHT = 156;
const GRAVITY = 1450;
const WALK_SPEED = 118;
const SPRINT_SPEED = 192;
const RESCAN_INTERVAL = 0.65;

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}

function normalizePlatform(raw, index, vw, vh) {
  if (!raw || typeof raw !== 'object') return null;
  const left = Number.isFinite(raw.left) ? raw.left : Number.isFinite(raw.x) ? raw.x : 0;
  const width = Number.isFinite(raw.width)
    ? raw.width
    : Number.isFinite(raw.right)
      ? raw.right - left
      : 0;
  const right = Number.isFinite(raw.right) ? raw.right : left + width;
  const top = Number.isFinite(raw.top) ? raw.top : Number.isFinite(raw.y) ? raw.y : vh - 6;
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

  const canvasEl = document.createElement('canvas');
  canvasEl.className = 'pet-canvas';
  canvasEl.setAttribute('aria-hidden', 'true');

  const hitboxEl = document.createElement('button');
  hitboxEl.type = 'button';
  hitboxEl.className = 'pet-hitbox';
  hitboxEl.setAttribute('aria-label', '與三花小貓互動');

  stageEl.appendChild(canvasEl);
  stageEl.appendChild(hitboxEl);
  document.body.appendChild(stageEl);

  const renderer = createPetRigRenderer(canvasEl);
  const brain = createPetBrain();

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
  let currentPose = 'idle_sit';
  let previewOverride = null;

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
    swingAngle: 0,
  };

  let activeProps = [];
  let activeParticles = [];
  let scenario = null;
  let navQueue = [];
  let activeJump = null;
  let idleCooldown = 0.6;
  let lastContext = {};
  let lastFocusKey = null;
  let lastActivePage = null;
  let lookTarget = null;

  // Touch / Mouse gesture state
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

  function setPose(name) {
    currentPose = POSE_NAMES.includes(name) ? name : 'idle_sit';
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
    renderer.resize(viewport.width, viewport.height);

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

        const rectId = isFocus ? `focus_${idx}` : el.id || `card_${idx}`;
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

    const deduped = [];
    for (const p of scanned) {
      if (p.isFocusTarget) {
        const dupIdx = deduped.findIndex(
          (q) => q.isFocusTarget && Math.abs(q.top - p.top) < 12 && Math.abs(q.left - p.left) < 16
        );
        if (dupIdx !== -1) {
          const prev = deduped[dupIdx];
          if (
            p.focusPriority < prev.focusPriority ||
            (p.focusPriority === prev.focusPriority && p.width > prev.width)
          ) {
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

    if (body.onGround && !activeJump && pointer.mode !== 'drag' && !previewOverride) {
      const current = getPlatformById(body.platformId) || getCurrentPlatform();
      if (current) {
        body.platformId = current.id;
        body.y = current.top;
        body.x = clamp(body.x, current.left + PET_HALF_W * 0.6, current.right - PET_HALF_W * 0.6);
      }
    }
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
    const extCtx = typeof getContext === 'function' ? getContext() || {} : {};
    lastContext = extCtx;
    const focusPlat = getPrimaryFocusPlatform();

    if (extCtx.hasFocusTarget && extCtx.focusKey && focusPlat) {
      if (allowInterrupt && (extCtx.focusKey !== lastFocusKey || extCtx.activePage !== lastActivePage)) {
        lastFocusKey = extCtx.focusKey;
        lastActivePage = extCtx.activePage;
        if (
          pointer.mode !== 'drag' &&
          pointer.mode !== 'pet' &&
          !activeJump &&
          (!scenario || (scenario.id !== 'happy_hop' && scenario.id !== 'event_nudger'))
        ) {
          startScenario('event_nudger');
        }
      }
    } else if (!extCtx.hasFocusTarget) {
      lastFocusKey = null;
      lastActivePage = extCtx.activePage;
    }
  }

  function spawnProp(opts) {
    const prop = {
      type: opts.type,
      x: opts.x,
      y: opts.y,
      vx: opts.vx ?? 0,
      vy: opts.vy ?? 0,
      radius: opts.radius ?? 20,
      rotation: opts.rotation ?? 0,
      restitution: opts.restitution ?? 0.6,
      onGround: Boolean(opts.onGround),
      scale: opts.scale ?? 1,
      opacity: 1,
      fading: false,
      layer: opts.layer || 'front',
      tipX: opts.x,
      tipY: opts.y - 40,
    };
    activeProps.push(prop);
    return prop;
  }

  function clearAllProps() {
    activeProps = [];
  }

  function spawnParticle(type, x, y, opts = {}) {
    const ttl = type === 'zzz' ? 1.8 : type === 'pawprint' ? 2.1 : 1.15;
    activeParticles.push({
      type,
      x,
      y,
      vx: opts.vx ?? (Math.random() - 0.5) * 32,
      vy: opts.vy ?? (type === 'pawprint' ? 0 : -(28 + Math.random() * 24)),
      age: 0,
      ttl,
      scale: opts.scale ?? 1,
      rotation: opts.rotation ?? (Math.random() - 0.5) * 0.4,
    });
  }

  function spawnHeartBurst(x, y, count = 6) {
    const total = reducedMotion ? 2 : count;
    for (let i = 0; i < total; i += 1) {
      spawnParticle('heart', x + (Math.random() - 0.5) * 28, y - 44, {
        vx: (i / Math.max(1, total - 1) - 0.5) * 65,
        vy: -(36 + Math.random() * 28),
      });
    }
  }

  function updateParticles(dt) {
    if (activeParticles.length === 0) return;
    const next = [];
    for (const p of activeParticles) {
      p.age += dt;
      if (p.age < p.ttl) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        next.push(p);
      }
    }
    activeParticles = next;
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
        const p =
          typeof entry === 'string'
            ? getPlatformById(entry)
            : entry && entry.id
              ? getPlatformById(entry.id)
              : null;
        if (p && (!startPlat || p.id !== startPlat.id)) {
          if (resolved.length === 0 || resolved[resolved.length - 1].id !== p.id) {
            resolved.push(p);
          }
        }
      }
    }
    if (resolved.length === 0) return [goalPlat];
    if (resolved[resolved.length - 1].id !== goalPlat.id) resolved.push(goalPlat);
    return resolved;
  }

  function startJumpToPlatform(targetPlat, targetXOverride = null) {
    if (!targetPlat) return;
    const margin = Math.min(PET_HALF_W * 0.7, targetPlat.width * 0.25);
    const landingX =
      targetXOverride !== null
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
    setPose('crouch_wiggle');
  }

  function queueMultiHopNavigation(targetPlat, finalX = null) {
    const startPlat = getCurrentPlatform();
    const hops = buildPlatformPath(startPlat, targetPlat);
    navQueue = hops.map((plat, idx) => ({
      platformId: plat.id,
      targetX: idx === hops.length - 1 ? finalX : null,
    }));
  }

  function stepActiveJump(dt) {
    if (!activeJump) return false;
    if (activeJump.phase === 'crouch') {
      activeJump.elapsed += dt;
      body.x = activeJump.startX;
      body.y = activeJump.startY;
      body.squashX = 1.14;
      body.squashY = 0.82;
      body.tiltDeg = 0;
      setPose('crouch_wiggle');
      if (activeJump.elapsed >= activeJump.crouchDuration) {
        activeJump.phase = 'flight';
        activeJump.elapsed = 0;
        setPose('jump_up');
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
      setPose('jump_up');
      body.squashX = 0.92;
      body.squashY = 1.1;
      body.tiltDeg = body.facing * -7;
    } else if (body.vy <= 45) {
      setPose('jump_up');
      body.squashX = 1.0;
      body.squashY = 1.0;
      body.tiltDeg = 0;
    } else {
      setPose('fall_down');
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
      body.squashY = 0.8;
      body.tiltDeg = 0;
      activeJump = null;
      setPose('land_squash');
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
    setPose(speed >= SPRINT_SPEED * 0.9 ? 'sprint' : 'walk');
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
      const takeoffX = clamp(targetPlat.centerX, currPlat.left + margin, currPlat.right - margin);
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
    const focusList = getFocusPlatforms();
    if (lastContext.hasFocusTarget && focusList.length > 0 && Math.random() < 0.72) {
      const otherFocus = focusList.filter((p) => (!curr || p.id !== curr.id) && p.width >= minWidth);
      if (otherFocus.length > 0) return otherFocus[0];
      if (focusList[0].width >= minWidth && Math.random() < 0.5) return focusList[0];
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
      return candidates[Math.floor(Math.random() * Math.min(3, candidates.length))];
    }
    if (preferElevated) return pickOtherPlatform(false, minWidth);
    return getFloorPlatform();
  }

  function pickWidePlatform(minWidth = 115, minTop = SCENE_HEIGHT + 8) {
    const focusPlat = getPrimaryFocusPlatform();
    if (
      lastContext.hasFocusTarget &&
      focusPlat &&
      focusPlat.width >= Math.min(minWidth, 100) &&
      focusPlat.top >= minTop &&
      Math.random() < 0.75
    ) {
      return focusPlat;
    }
    const curr = getCurrentPlatform();
    if (curr && curr.width >= minWidth && curr.top >= minTop) return curr;
    const wide = platforms.filter((p) => p.width >= minWidth && p.top >= minTop);
    if (wide.length > 0) return wide[Math.floor(Math.random() * wide.length)];
    return getFloorPlatform();
  }

  function pickElevatedPlatform(minWidth = 90) {
    const focusPlat = getPrimaryFocusPlatform();
    if (
      lastContext.hasFocusTarget &&
      focusPlat &&
      !focusPlat.isFloor &&
      focusPlat.width >= Math.min(minWidth, 80) &&
      Math.random() < 0.8
    ) {
      return focusPlat;
    }
    const elevated = platforms.filter((p) => !p.isFloor && p.width >= minWidth && p.top < viewport.height - 90);
    if (elevated.length === 0) return null;
    const curr = getCurrentPlatform();
    if (curr && !curr.isFloor && curr.width >= minWidth && curr.top < viewport.height - 90) return curr;
    return elevated[Math.floor(Math.random() * elevated.length)];
  }

  function finishScenario() {
    clearAllProps();
    body.scale = 1;
    body.squashX = 1;
    body.squashY = 1;
    body.tiltDeg = 0;
    body.swingAngle = 0;
    scenario = null;
    navQueue = [];
    idleCooldown = reducedMotion ? 2.0 : 0.9 + Math.random() * 1.1;
    setPose('idle_sit');
  }

  function startScenario(id) {
    clearAllProps();
    activeJump = null;
    navQueue = [];
    body.scale = 1;
    body.squashX = 1;
    body.squashY = 1;
    body.tiltDeg = 0;
    body.swingAngle = 0;
    body.vx = 0;
    body.vy = 0;

    brain.recentIds.push(id);
    if (brain.recentIds.length > 6) brain.recentIds.shift();

    scenario = { id, elapsed: 0, phaseTime: 0, stage: 'init', data: {} };

    if (id === 'roam_explore' || id === 'ledge_tour' || id === 'card_hop' || id === 'roam') {
      const target = pickOtherPlatform(false, 64);
      queueMultiHopNavigation(target);
      scenario.data.hopsRemaining = platforms.length > 2 ? 2 : 1;
      scenario.stage = 'stretch';
      setPose('stretch');
      return;
    }

    if (id === 'clock_watcher') {
      const clockPlat =
        platforms.find((p) => p.kind === 'clock-card' && p.top >= PET_HEIGHT + 8) ||
        platforms.find((p) => !p.isFloor && p.top >= PET_HEIGHT + 8) ||
        getFloorPlatform();
      if (getCurrentPlatform()?.id !== clockPlat.id) queueMultiHopNavigation(clockPlat, clockPlat.centerX);
      scenario.stage = 'approach';
      return;
    }

    if (id === 'event_nudger') {
      const evPlat =
        getPrimaryFocusPlatform() ||
        platforms.find((p) => p.kind === 'event-row' || p.kind === 'live-card') ||
        pickElevatedPlatform(90) ||
        getFloorPlatform();
      if (getCurrentPlatform()?.id !== evPlat.id) queueMultiHopNavigation(evPlat, evPlat.centerX);
      scenario.stage = 'approach';
      return;
    }

    if (id === 'stare_into_void') {
      scenario.data.total = randRange(12, 22);
      scenario.stage = 'stare';
      setPose('idle_sit');
      return;
    }

    if (id === 'wheel_sprint') {
      const plat = pickWidePlatform(140);
      const center = clamp(plat.centerX, plat.left + 72, plat.right - 72);
      if (getCurrentPlatform()?.id !== plat.id) queueMultiHopNavigation(plat, center);
      scenario.stage = 'approach';
      return;
    }

    if (id === 'yarn_chase') {
      const floor = getFloorPlatform();
      if (getCurrentPlatform()?.id !== floor.id) queueMultiHopNavigation(floor, floor.centerX);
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
      if (getCurrentPlatform()?.id !== elevated.id) queueMultiHopNavigation(elevated, edgeX);
      scenario.stage = 'approach';
      return;
    }

    if (
      id === 'feather_hunt' ||
      id === 'box_fits_sits' ||
      id === 'plush_cuddle_kick' ||
      id === 'catnip_bliss' ||
      id === 'snack_time' ||
      id === 'water_break'
    ) {
      const plat = pickWidePlatform(130);
      if (getCurrentPlatform()?.id !== plat.id) queueMultiHopNavigation(plat, plat.centerX);
      scenario.stage = 'approach';
      return;
    }

    if (id === 'power_nap') {
      scenario.stage = 'stretch';
      setPose('stretch');
      return;
    }

    if (id === 'groom_break') {
      scenario.data.total = randRange(14, 26);
      scenario.stage = 'groom';
      setPose('groom_lick');
      return;
    }

    if (id === 'fourth_wall_tap') {
      const floor = getFloorPlatform();
      const targetX = clamp(body.x, viewport.width * 0.28, viewport.width * 0.72);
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
      scenario.stage = 'purr';
      setPose('petted_purr');
      return;
    }

    if (id === 'drag_dangle') {
      scenario.stage = 'dragging';
      setPose('drag_dangle');
      return;
    }

    finishScenario();
  }

  function chooseNextScenario() {
    const extCtx = typeof getContext === 'function' ? getContext() || {} : {};
    const elevatedCount = platforms.filter((p) => !p.isFloor).length;
    const context = {
      ...extCtx,
      platformCount: platforms.length,
      elevatedCount,
      hasLedges: elevatedCount > 0,
      viewportWidth: viewport.width,
      viewportHeight: viewport.height,
      reducedMotion,
    };
    brain.tick(dt, 'idle');
    const decision = brain.decideNextChain(context);
    startScenario(decision && decision.chain ? decision.chain.id : 'roam_explore');
  }

  function updateScenario(dt) {
    if (previewOverride) {
      setPose(previewOverride.pose);
      return;
    }

    if (!scenario) {
      idleCooldown -= dt;
      setPose('idle_sit');
      if (idleCooldown <= 0) chooseNextScenario();
      return;
    }

    const id = scenario.id;
    const data = scenario.data;
    scenario.elapsed += dt;
    scenario.phaseTime += dt;

    brain.tick(dt, id);

    if (scenario.elapsed > 450) {
      finishScenario();
      return;
    }

    if (id === 'petted_purr') {
      setPose('petted_purr');
      if (pointer.mode !== 'pet' && scenario.phaseTime >= 1.8) finishScenario();
      return;
    }

    if (id === 'drag_dangle') {
      if (scenario.stage === 'dragging') {
        setPose('drag_dangle');
        return;
      }
      if (scenario.stage === 'falling') {
        stepBodyPhysics(body, platforms, viewport.width, viewport.height, dt);
        setPose(body.vy > 40 ? 'fall_down' : 'jump_up');
        if (body.onGround) {
          body.squashX = 1.22;
          body.squashY = 0.78;
          setPose('land_squash');
          scenario.stage = 'landed';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'landed') {
        setPose(scenario.phaseTime < 0.35 ? 'land_squash' : 'groom_lick');
        if (scenario.phaseTime >= 2.2) finishScenario();
        return;
      }
    }

    if (id === 'happy_hop') {
      if (stepActiveJump(dt)) {
        scenario.phaseTime = 0;
        return;
      }
      setPose(scenario.phaseTime < 0.25 ? 'land_squash' : 'idle_sit');
      if (scenario.phaseTime >= 0.7) {
        finishScenario();
        idleCooldown = 0.6;
      }
      return;
    }

    if (id === 'roam_explore' || id === 'ledge_tour' || id === 'card_hop' || id === 'roam') {
      if (scenario.stage === 'stretch') {
        setPose('stretch');
        if (scenario.phaseTime >= 1.4) {
          scenario.stage = 'hopping';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'hopping') {
        if (stepNavigation(dt)) {
          scenario.phaseTime = 0;
          return;
        }
        const curr = getCurrentPlatform();
        data.strollTarget = curr
          ? clamp(
              curr.centerX + (Math.random() > 0.5 ? 1 : -1) * Math.min(80, curr.width * 0.25),
              curr.left + 44,
              curr.right - 44
            )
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
      setPose('idle_sit');
      if (scenario.phaseTime >= 1.2) {
        if (data.hopsRemaining > 0) {
          data.hopsRemaining -= 1;
          queueMultiHopNavigation(pickOtherPlatform(false, 64));
          scenario.stage = 'hopping';
          scenario.phaseTime = 0;
          return;
        }
        finishScenario();
      }
      return;
    }

    if (id === 'clock_watcher' || id === 'event_nudger') {
      if (scenario.stage === 'approach') {
        if (stepNavigation(dt)) return;
        data.total = id === 'clock_watcher' ? randRange(12, 22) : randRange(15, 24);
        data.swatTimer = randRange(1.8, 3.0);
        data.swatLeft = 0;
        data.paceTarget = null;
        data.paceTimer = randRange(2.0, 3.8);
        if (id === 'event_nudger') {
          spawnParticle('alert', body.x + body.facing * 20, body.y - 96);
        }
        scenario.stage = 'watch';
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === 'watch') {
        if (data.swatLeft > 0) {
          data.swatLeft -= dt;
          setPose('pounce_bat');
        } else if (id === 'event_nudger' && data.paceTarget !== null) {
          const arrived = walkTowardX(data.paceTarget, dt, WALK_SPEED * 0.9);
          if (arrived) {
            data.paceTarget = null;
            data.swatLeft = 0.65;
            spawnParticle(Math.random() > 0.35 ? 'sparkle' : 'heart', body.x, body.y - 76);
          }
        } else {
          setPose('idle_sit');
          data.swatTimer -= dt;
          if (id === 'event_nudger') {
            data.paceTimer -= dt;
            if (data.paceTimer <= 0) {
              const curr = getCurrentPlatform();
              const margin = Math.min(PET_HALF_W * 0.65, curr.width * 0.25);
              if (curr.width > PET_WIDTH * 1.15) {
                data.paceTarget = body.x < curr.centerX ? curr.right - margin : curr.left + margin;
              }
              data.paceTimer = randRange(3.0, 5.0);
            }
          }
          if (data.swatTimer <= 0) {
            data.swatTimer = randRange(2.6, 4.5);
            data.swatLeft = 0.65;
            if (id === 'event_nudger') spawnParticle('sparkle', body.x, body.y - 76);
          }
        }
        if (scenario.phaseTime >= data.total) finishScenario();
        return;
      }
    }

    if (id === 'stare_into_void') {
      setPose('idle_sit');
      if (scenario.phaseTime >= (data.total || 16)) finishScenario();
      return;
    }

    if (id === 'wheel_sprint') {
      if (scenario.stage === 'approach') {
        if (stepNavigation(dt)) return;
        const plat = getCurrentPlatform();
        data.wheel = spawnProp({
          type: 'cat_wheel',
          x: body.x,
          y: plat.top,
          layer: 'behind',
        });
        body.facing = 1;
        data.total = randRange(35, 70);
        scenario.stage = 'sprint';
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === 'sprint') {
        setPose(scenario.phaseTime < 1.5 ? 'walk' : 'sprint');
        data.wheel.rotation += dt * (scenario.phaseTime < 1.5 ? 3.2 : 6.8);
        if (scenario.phaseTime >= data.total) {
          finishScenario();
        }
        return;
      }
    }

    if (id === 'yarn_chase' || id === 'yarn_ledge_drop') {
      if (scenario.stage === 'approach') {
        if (stepNavigation(dt)) return;
        const plat = getCurrentPlatform();
        data.yarn = spawnProp({
          type: 'yarn_ball',
          x: clamp(body.x + body.facing * 56, plat.left + 32, plat.right - 32),
          y: plat.top,
          vx: body.facing * 180,
          vy: -120,
          radius: 18,
          restitution: 0.6,
          layer: 'front',
        });
        data.total = randRange(35, 75);
        scenario.stage = 'stalk';
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === 'stalk') {
        stepPropPhysics(data.yarn, platforms, viewport.width, viewport.height, dt);
        setPose('crouch_wiggle');
        if (scenario.phaseTime >= 1.4) {
          scenario.stage = 'chase';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'chase') {
        stepPropPhysics(data.yarn, platforms, viewport.width, viewport.height, dt);
        const plat = getCurrentPlatform() || getFloorPlatform();
        if (id === 'yarn_ledge_drop' && data.yarn.y > body.y + 40) {
          setPose('idle_sit');
          if (scenario.phaseTime >= 2.0) {
            const floor = getFloorPlatform();
            queueMultiHopNavigation(floor, clamp(data.yarn.x, floor.left + 44, floor.right - 44));
            scenario.stage = 'approach';
            scenario.phaseTime = 0;
          }
          return;
        }
        const dx = data.yarn.x - body.x;
        body.facing = dx >= 0 ? 1 : -1;
        data.batCooldown = Math.max(0, (data.batCooldown || 0) - dt);
        if (Math.abs(dx) > 46) {
          body.x = clamp(body.x + Math.sign(dx) * 165 * dt, plat.left + 36, plat.right - 36);
          body.y = plat.top;
          setPose('sprint');
        } else if (data.batCooldown <= 0) {
          setPose('pounce_bat');
          data.yarn.vx = body.facing * randRange(160, 260);
          data.yarn.vy = -randRange(140, 230);
          data.batCooldown = 0.5;
        }
        if (scenario.phaseTime >= data.total) finishScenario();
        return;
      }
    }

    if (id === 'feather_hunt') {
      if (scenario.stage === 'approach') {
        if (stepNavigation(dt)) return;
        const plat = getCurrentPlatform();
        data.wand = spawnProp({
          type: 'feather_wand',
          x: body.x + body.facing * 52,
          y: plat.top,
          layer: 'front',
        });
        data.total = randRange(35, 75);
        scenario.stage = 'hunt';
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === 'hunt') {
        const cycle = scenario.phaseTime % 4.5;
        if (cycle < 1.6) setPose('crouch_wiggle');
        else if (cycle < 2.6) setPose('pounce_bat');
        else setPose('idle_sit');
        if (scenario.phaseTime >= data.total) finishScenario();
        return;
      }
    }

    if (id === 'box_fits_sits') {
      if (scenario.stage === 'approach') {
        if (stepNavigation(dt)) return;
        const plat = getCurrentPlatform();
        data.box = spawnProp({
          type: 'cardboard_box',
          x: body.x,
          y: plat.top,
          layer: 'behind',
        });
        data.total = randRange(40, 90);
        scenario.stage = 'peek';
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === 'peek') {
        setPose(scenario.phaseTime % 18 > 12 ? 'doze_nod' : 'idle_sit');
        if (scenario.phaseTime >= data.total) finishScenario();
        return;
      }
    }

    if (id === 'plush_cuddle_kick') {
      if (scenario.stage === 'approach') {
        if (stepNavigation(dt)) return;
        const plat = getCurrentPlatform();
        data.fish = spawnProp({
          type: 'plush_fish',
          x: body.x + body.facing * 26,
          y: plat.top,
          layer: 'front',
        });
        data.total = randRange(40, 85);
        scenario.stage = 'play';
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === 'play') {
        setPose('plush_kick');
        if (scenario.phaseTime >= data.total) finishScenario();
        return;
      }
    }

    if (id === 'catnip_bliss') {
      if (scenario.stage === 'approach') {
        if (stepNavigation(dt)) return;
        const plat = getCurrentPlatform();
        data.pot = spawnProp({
          type: 'catnip_pot',
          x: body.x + body.facing * 42,
          y: plat.top,
          layer: 'front',
        });
        data.total = randRange(30, 65);
        data.sparkleTimer = 1.0;
        scenario.stage = 'bliss';
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === 'bliss') {
        setPose('catnip_roll');
        data.sparkleTimer -= dt;
        if (data.sparkleTimer <= 0) {
          data.sparkleTimer = 2.0;
          spawnParticle(Math.random() > 0.4 ? 'heart' : 'sparkle', body.x, body.y - 72);
        }
        if (scenario.phaseTime >= data.total) finishScenario();
        return;
      }
    }

    if (id === 'snack_time' || id === 'water_break') {
      if (scenario.stage === 'approach') {
        if (stepNavigation(dt)) return;
        const plat = getCurrentPlatform();
        data.bowl = spawnProp({
          type: id === 'snack_time' ? 'food_bowl' : 'water_bowl',
          x: body.x + body.facing * 36,
          y: plat.top,
          layer: 'front',
        });
        data.total = randRange(18, 36);
        scenario.stage = 'consume';
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === 'consume') {
        setPose(id === 'snack_time' ? 'eat' : 'drink');
        if (scenario.phaseTime >= data.total) {
          scenario.stage = 'groom';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'groom') {
        setPose('groom_lick');
        if (scenario.phaseTime >= 3.2) finishScenario();
        return;
      }
    }

    if (id === 'power_nap') {
      if (scenario.stage === 'stretch') {
        setPose('stretch');
        if (scenario.phaseTime >= 2.0) {
          data.dozeDur = randRange(16, 28);
          data.sleepDur = randRange(120, 280);
          data.zzzTimer = 1.8;
          scenario.stage = 'doze';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'doze') {
        setPose('doze_nod');
        if (scenario.phaseTime >= data.dozeDur) {
          scenario.stage = 'sleep';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'sleep') {
        setPose('sleep_curl');
        data.zzzTimer -= dt;
        if (data.zzzTimer <= 0) {
          data.zzzTimer = 3.0;
          spawnParticle('zzz', body.x + 14, body.y - 54);
        }
        if (scenario.phaseTime >= data.sleepDur) finishScenario();
        return;
      }
    }

    if (id === 'groom_break') {
      setPose('groom_lick');
      if (scenario.phaseTime >= (data.total || 18)) finishScenario();
      return;
    }

    if (id === 'fourth_wall_tap') {
      if (scenario.stage === 'approach') {
        if (stepNavigation(dt)) return;
        data.tapTotal = randRange(10, 18);
        data.pawTimer = 2.0;
        scenario.stage = 'walk_closer';
        scenario.phaseTime = 0;
        return;
      }
      if (scenario.stage === 'walk_closer') {
        const t = Math.min(1, scenario.phaseTime / 2.0);
        body.scale = 1 + t * 0.45;
        setPose('glass_walk');
        if (t >= 1) {
          scenario.stage = 'tap_glass';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'tap_glass') {
        body.scale = 1.45;
        setPose('glass_tap');
        data.pawTimer -= dt;
        if (data.pawTimer <= 0) {
          data.pawTimer = 2.8;
          spawnParticle('pawprint', body.x + (Math.random() > 0.5 ? -26 : 26), body.y - 105);
        }
        if (scenario.phaseTime >= data.tapTotal) {
          scenario.stage = 'walk_back';
          scenario.phaseTime = 0;
        }
        return;
      }
      if (scenario.stage === 'walk_back') {
        const t = Math.min(1, scenario.phaseTime / 2.0);
        body.scale = 1.45 - t * 0.45;
        setPose('glass_walk_back');
        if (t >= 1) finishScenario();
        return;
      }
    }

    finishScenario();
  }

  function computeLookTarget() {
    if (pointer.active) return { x: pointer.lastX, y: pointer.lastY };
    const yarn = activeProps.find((p) => p.type === 'yarn_ball');
    if (yarn) return { x: yarn.x, y: yarn.y };
    const wand = activeProps.find((p) => p.type === 'feather_wand');
    if (wand) return { x: wand.tipX, y: wand.tipY };
    const focusPlat = getPrimaryFocusPlatform();
    if (lastContext.hasFocusTarget && focusPlat) return { x: focusPlat.centerX, y: focusPlat.top };
    return null;
  }

  function syncHitbox() {
    const hb = renderer.getHitBox(body);
    hitboxEl.style.transform = `translate3d(${(hb.x - hb.w / 2).toFixed(1)}px, ${(hb.y - hb.h / 2).toFixed(1)}px, 0)`;
    hitboxEl.classList.toggle('is-dragging', pointer.mode === 'drag');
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
      if (heldMs >= 200 || dist >= 26) {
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
      body.swingAngle = clamp(-pointer.vx * 0.0012, -0.45, 0.45);
    } else if (pointer.active && pointer.mode === 'pet') {
      pointer.petEmitTimer -= dt;
      if (pointer.petEmitTimer <= 0) {
        pointer.petEmitTimer = 0.28;
        spawnParticle(Math.random() > 0.35 ? 'heart' : 'note', body.x + (Math.random() - 0.5) * 24, body.y - 84);
      }
    }

    updateScenario(dt);

    if (!activeJump && pointer.mode !== 'drag') {
      const relax = 1 - Math.exp(-12 * dt);
      body.squashX += (1 - body.squashX) * relax;
      body.squashY += (1 - body.squashY) * relax;
      body.tiltDeg += (0 - body.tiltDeg) * relax;
      body.swingAngle += (0 - body.swingAngle) * relax;
    }

    updateParticles(dt);
    lookTarget = computeLookTarget();

    renderer.render(
      {
        body,
        poseName: previewOverride ? previewOverride.pose : currentPose,
        props: activeProps,
        particles: activeParticles,
        lookTarget,
      },
      dt
    );
    syncHitbox();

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

  function onPointerDown(e) {
    if (!enabled || destroyed || e.button > 0) return;
    e.preventDefault();
    e.stopPropagation();
    previewOverride = null;
    try {
      hitboxEl.setPointerCapture(e.pointerId);
    } catch {}
    pointer.active = true;
    pointer.id = e.pointerId;
    pointer.mode = 'pending';
    pointer.startX = e.clientX;
    pointer.startY = e.clientY;
    pointer.lastX = e.clientX;
    pointer.lastY = e.clientY;
    pointer.downAt = performance.now();
    pointer.dirChanges = 0;
    pointer.lastDir = 0;
    pointer.petEmitTimer = 0;
    pointer.vx = 0;
    pointer.vy = 0;
  }

  function onPointerMove(e) {
    if (!pointer.active || e.pointerId !== pointer.id) return;
    const dx = e.clientX - pointer.lastX;
    const dy = e.clientY - pointer.lastY;
    pointer.vx = clamp(dx * 22, -420, 420);
    pointer.vy = clamp(dy * 22, -220, 120);
    pointer.lastX = e.clientX;
    pointer.lastY = e.clientY;

    if (pointer.mode === 'pending' && Math.abs(dx) > 3) {
      const dir = dx > 0 ? 1 : -1;
      if (pointer.lastDir && dir !== pointer.lastDir) {
        pointer.dirChanges += 1;
      }
      pointer.lastDir = dir;
      if (pointer.dirChanges >= 2 && Math.hypot(e.clientX - pointer.startX, e.clientY - pointer.startY) < 42) {
        pointer.mode = 'pet';
        startScenario('petted_purr');
        spawnHeartBurst(body.x, body.y, 4);
      }
    }
  }

  function onPointerUp(e) {
    if (!pointer.active || e.pointerId !== pointer.id) return;
    try {
      hitboxEl.releasePointerCapture(e.pointerId);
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
    } else if (mode === 'pending' && heldMs < 200 && dist < 16) {
      spawnHeartBurst(body.x, body.y, 7);
      startScenario('happy_hop');
    }
  }

  function onVisibilityChange() {
    if (document.hidden) stopLoop();
    else if (enabled && !destroyed) {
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

  hitboxEl.addEventListener('pointerdown', onPointerDown);
  hitboxEl.addEventListener('pointermove', onPointerMove);
  hitboxEl.addEventListener('pointerup', onPointerUp);
  hitboxEl.addEventListener('pointercancel', onPointerUp);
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
      syncHitbox();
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
      syncHitbox();
    }
  }

  function triggerScenario(id) {
    if (destroyed || !id) return false;
    previewOverride = null;
    if (!enabled) setEnabled(true);
    scanPlatforms();
    startScenario(id);
    return true;
  }

  function setPosePreview(poseName, propType = null) {
    if (!poseName) {
      previewOverride = null;
      clearAllProps();
      return false;
    }
    clearAllProps();
    previewOverride = { pose: poseName };
    setPose(poseName);
    if (propType) {
      spawnProp({
        type: propType,
        x: body.x,
        y: body.y,
        layer: propType === 'cat_wheel' || propType === 'cardboard_box' ? 'behind' : 'front',
      });
    }
    renderer.render(
      { body, poseName, props: activeProps, particles: activeParticles, lookTarget: null },
      0.016
    );
    return true;
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    stopLoop();
    hitboxEl.removeEventListener('pointerdown', onPointerDown);
    hitboxEl.removeEventListener('pointermove', onPointerMove);
    hitboxEl.removeEventListener('pointerup', onPointerUp);
    hitboxEl.removeEventListener('pointercancel', onPointerUp);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('resize', onLayoutSignal);
    window.removeEventListener('scroll', onLayoutSignal, true);
    if (reducedMotionQuery && typeof reducedMotionQuery.removeEventListener === 'function') {
      reducedMotionQuery.removeEventListener('change', onReducedMotionChange);
    }
    if (stageEl.parentNode) stageEl.parentNode.removeChild(stageEl);
  }

  function getState() {
    return {
      enabled,
      scenarioId: scenario ? scenario.id : null,
      stage: scenario ? scenario.stage : null,
      pose: previewOverride ? previewOverride.pose : currentPose,
      x: Math.round(body.x),
      y: Math.round(body.y),
      facing: body.facing,
      scale: Number(body.scale.toFixed(2)),
      jumping: Boolean(activeJump),
      jumpPhase: activeJump ? activeJump.phase : null,
      pointerMode: pointer.mode,
      hasFocusTarget: Boolean(lastContext.hasFocusTarget),
      focusKey: lastContext.focusKey || null,
      focusPlatformId: getPrimaryFocusPlatform()?.id || null,
      focusCount: getFocusPlatforms().length,
      drives: { ...brain.getState().drives },
    };
  }

  scanPlatforms();
  const initialPlat = getFloorPlatform();
  body.platformId = initialPlat.id;
  body.x = clamp(initialPlat.centerX, initialPlat.left + PET_HALF_W, initialPlat.right - PET_HALF_W);
  body.y = initialPlat.top;
  setEnabled(enabled);

  return {
    setEnabled,
    notifyLayoutChanged,
    triggerScenario,
    setPosePreview,
    getState,
    destroy,
  };
}
