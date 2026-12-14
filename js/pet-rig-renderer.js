// FILE: js/pet-rig-renderer.js
export const RIG_SPRITE_MODES = new Set([
  'idle_sit',
  'walk',
  'jump_up',
  'fall_down',
  'pounce_bat',
  'doze_nod',
  'petted_purr',
  'drag_dangle',
  'eat',
  'drink',
  'wheel',
  'box',
  'wand',
]);

const PROP_NAMES = [
  'box_back',
  'box_front',
  'wheel_ring',
  'wheel_stand',
  'food_bowl',
  'water_bowl',
  'feather_wand',
];

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}

export function resolveRigPoseKey(spriteName, scenarioId, scenarioStage) {
  if (scenarioId === 'petted_purr') return 'petted_purr';
  if (scenarioId === 'drag_dangle' && scenarioStage === 'dragging') return 'drag_dangle';
  if (RIG_SPRITE_MODES.has(spriteName)) return spriteName;
  return null;
}

export function computeRigPoseFrame(poseKey, timeSec = 0, opts = {}) {
  const reduced = Boolean(opts.reducedMotion);
  const t = reduced ? 0 : (Number.isFinite(timeSec) ? timeSec : 0);
  const dragTilt = Number.isFinite(opts.dragTilt) ? opts.dragTilt : 0;
  const hasFocus = Boolean(opts.hasFocusTarget);
  const speedNorm = clamp(Number.isFinite(opts.speedNorm) ? opts.speedNorm : 1, 0.7, 1.6);

  if (poseKey === 'walk') {
    const w = t * (7.8 * speedNorm);
    const s = Math.sin(w);
    return {
      torsoY: -Math.abs(s) * 2.6,
      torsoAng: -0.04 + Math.cos(w) * 0.02,
      head: 'head_normal',
      headAng: 0.03 - Math.cos(w) * 0.025,
      fl: clamp(-s * 0.28, -0.40, 0.40),
      fr: clamp(s * 0.26, -0.40, 0.40),
      bl: clamp(s * 0.28, -0.40, 0.40),
      br: clamp(-s * 0.26, -0.40, 0.40),
      tailBase: -0.14,
      tailSway: 0.22 + Math.sin(w * 0.5) * 0.18,
    };
  }

  if (poseKey === 'jump_up') {
    return {
      torsoY: -6,
      torsoAng: -0.18,
      head: 'head_curious',
      headAng: 0.10,
      fl: -0.34,
      fr: -0.28,
      bl: 0.34,
      br: 0.28,
      tailBase: 0.18,
      tailSway: -0.24,
    };
  }

  if (poseKey === 'fall_down') {
    return {
      torsoY: -4,
      torsoAng: 0.10,
      head: 'head_curious',
      headAng: -0.06,
      fl: 0.24,
      fr: 0.20,
      bl: -0.22,
      br: -0.18,
      tailBase: -0.22,
      tailSway: 0.26 + Math.sin(t * 9) * 0.10,
    };
  }

  if (poseKey === 'pounce_bat') {
    const w = Math.sin(t * 10);
    return {
      torsoY: 2,
      torsoAng: 0.06,
      head: 'head_curious',
      headAng: -0.08,
      fl: clamp(-0.34 + w * 0.12, -0.40, 0.40),
      fr: 0.12,
      bl: 0.14,
      br: 0.10,
      tailBase: -0.20,
      tailSway: 0.30 * w,
    };
  }

  if (poseKey === 'doze_nod') {
    const nod = Math.sin(t * 1.4);
    return {
      torsoY: 3 + nod * 1.0,
      torsoAng: 0.04,
      head: 'head_sleepy',
      headAng: 0.06 + Math.max(0, nod) * 0.10,
      fl: 0.03,
      fr: 0.03,
      bl: 0.04,
      br: 0.04,
      tailBase: -0.08,
      tailSway: 0.10 + Math.sin(t * 1.1) * 0.08,
    };
  }

  if (poseKey === 'petted_purr') {
    const purr = Math.sin(t * 4.2);
    return {
      torsoY: 3 + purr * 1.2,
      torsoAng: 0.04,
      head: 'head_happy_purr',
      headAng: -0.12 + purr * 0.05,
      fl: 0.04,
      fr: 0.04,
      bl: 0.06,
      br: 0.06,
      tailBase: -0.18,
      tailSway: 0.26 + Math.sin(t * 3.4) * 0.22,
    };
  }

  if (poseKey === 'drag_dangle') {
    const swing = Math.sin(t * 5.2) * 0.10 + clamp(dragTilt * 0.012, -0.18, 0.18);
    return {
      torsoY: -2,
      torsoAng: 0.05 + swing * 0.25,
      head: 'head_curious',
      headAng: -0.08 - swing * 0.3,
      fl: clamp(0.28 + swing, -0.40, 0.40),
      fr: clamp(0.34 + swing * 0.9, -0.40, 0.40),
      bl: clamp(0.28 + swing * 1.1, -0.40, 0.40),
      br: clamp(0.34 + swing, -0.40, 0.40),
      tailBase: 0.42 + swing * 0.8,
      tailSway: 0.26 + Math.sin(t * 4.5) * 0.18,
    };
  }

  if (poseKey === 'eat') {
    const chew = Math.sin(t * 7.5);
    const happyPhase = Math.sin(t * 2.0) >= 0;
    return {
      torsoY: -2 + chew * 0.8,
      torsoAng: -0.22 + chew * 0.02,
      head: happyPhase ? 'head_happy_purr' : 'head_normal',
      headAng: -0.24 + chew * 0.08,
      fl: 0.10,
      fr: 0.08,
      bl: -0.06,
      br: -0.06,
      tailBase: -0.12,
      tailSway: 0.16 + Math.sin(t * 2.6) * 0.14,
    };
  }

  if (poseKey === 'drink') {
    const lap = Math.sin(t * 8.5);
    return {
      torsoY: -1.5 + lap * 0.6,
      torsoAng: -0.23 + lap * 0.015,
      head: 'head_normal',
      headAng: -0.26 + lap * 0.07,
      fl: 0.10,
      fr: 0.08,
      bl: -0.06,
      br: -0.06,
      tailBase: -0.10,
      tailSway: 0.12 + Math.sin(t * 1.8) * 0.10,
    };
  }

  if (poseKey === 'wheel') {
    const wheelSpeedNorm = 1.75;
    const w = t * (7.8 * wheelSpeedNorm);
    const s = Math.sin(w);
    const c = Math.cos(w);
    return {
      torsoY: -8 - Math.abs(s) * 2.4,
      torsoAng: -0.06 + c * 0.025,
      head: 'head_curious',
      headAng: -0.04 - c * 0.03,
      fl: clamp(-s * 0.36, -0.40, 0.40),
      fr: clamp(s * 0.36, -0.40, 0.40),
      bl: clamp(s * 0.36, -0.40, 0.40),
      br: clamp(-s * 0.36, -0.40, 0.40),
      tailBase: 0.32 + Math.sin(w * 0.5) * 0.06,
      tailSway: -0.26 + Math.sin(w * 0.5) * 0.14,
    };
  }

  if (poseKey === 'box') {
    const peek = Math.sin(t * 1.8);
    return {
      torsoY: -4 + Math.sin(t * 2.2) * 0.8,
      torsoAng: 0.02 + peek * 0.02,
      head: 'head_curious',
      headAng: -0.04 + peek * 0.10,
      fl: 0.04,
      fr: 0.04,
      bl: 0.04,
      br: 0.04,
      tailBase: -0.28,
      tailSway: 0.22 + Math.sin(t * 2.4) * 0.18,
    };
  }

  if (poseKey === 'wand') {
    const track = Math.sin(t * 2.6);
    const swatCycle = Math.pow(Math.max(0, Math.sin(t * 3.8)), 3);
    return {
      torsoY: -1 - swatCycle * 2.5,
      torsoAng: 0.14 + swatCycle * 0.06,
      head: 'head_curious',
      headAng: 0.22 + track * 0.08,
      fl: clamp(0.28 + swatCycle * 0.42, -0.40, 0.70),
      fr: -0.05,
      bl: 0.06,
      br: 0.06,
      tailBase: -0.18,
      tailSway: 0.24 + Math.sin(t * 3.2) * 0.20,
    };
  }

  if (poseKey === 'groom_lick') {
    const lick = Math.sin(t * 5.2);
    const pawWave = Math.max(0, lick);
    return {
      torsoY: 3.5 + lick * 0.6,
      torsoAng: 0.08 + lick * 0.02,
      head: 'head_sleepy',
      headAng: 0.12 + pawWave * 0.10,
      fl: clamp(-0.28 - pawWave * 0.10, -0.40, 0.40),
      fr: 0.06,
      bl: 0.05,
      br: 0.05,
      tailBase: -0.10,
      tailSway: 0.12 + Math.sin(t * 1.6) * 0.10,
    };
  }

  // Default: idle_sit
  return {
    torsoY: Math.sin(t * 2.2) * 1.4,
    torsoAng: 0.02 + Math.sin(t * 1.1) * 0.015,
    head: hasFocus ? 'head_curious' : 'head_normal',
    headAng: (hasFocus ? -0.10 : 0.01) + Math.sin(t * 1.6) * 0.04,
    fl: 0,
    fr: 0,
    bl: 0.04,
    br: 0.04,
    tailBase: -0.10,
    tailSway: 0.16 + Math.sin(t * 2.0) * 0.16,
  };
}

export function createPetRigRenderer({
  rigUrl = './assets/pet-rig/rig_v2.json',
  partsBaseUrl = './assets/pet-rig/parts_v2/',
  propsBaseUrl = './assets/pet-rig/props/',
  canvas,
  width = 220,
  height = 195,
} = {}) {
  let destroyed = false;
  let ready = false;
  let rig = null;
  const images = {};
  const propImages = {};
  let elapsed = 0;
  let current = computeRigPoseFrame('idle_sit', 0);

  const ctx = canvas ? canvas.getContext('2d') : null;
  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  if (canvas) {
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }

  // Preload rig.json + native-alpha PNG parts
  if (typeof fetch === 'function' && typeof Image !== 'undefined') {
    fetch(rigUrl)
      .then((res) => (res && res.ok ? res.json() : null))
      .then((data) => {
        if (destroyed || !data || !data.parts) return null;
        rig = data;
        const names = Object.keys(data.parts);
        return Promise.all(
          names.map(
            (name) =>
              new Promise((resolve) => {
                const img = new Image();
                img.decoding = 'async';
                img.onload = () => {
                  images[name] = img;
                  resolve(true);
                };
                img.onerror = () => resolve(false);
                img.src = `${partsBaseUrl}${name}.png`;
              })
          )
        );
      })
      .then((results) => {
        if (!destroyed && results && results.every(Boolean)) {
          ready = true;
        }
      })
      .catch(() => {
        ready = false;
      });

    // Preload 7 native-alpha prop PNGs (individual failures do not block overall ready)
    PROP_NAMES.forEach((propName) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (!destroyed) {
          propImages[propName] = img;
        }
      };
      img.onerror = () => {};
      img.src = `${propsBaseUrl}${propName}.png`;
    });
  }

  function drawPart(name, worldX, worldY, angle, scaleMult) {
    const img = images[name];
    const cfg = rig && rig.parts && rig.parts[name];
    if (!img || !cfg || !ctx) return;
    const s = cfg.scale * scaleMult;
    const w = img.naturalWidth * s;
    const h = img.naturalHeight * s;
    const px = w * cfg.pivotX;
    const py = h * cfg.pivotY;
    ctx.save();
    ctx.translate(worldX, worldY);
    ctx.rotate(angle);
    ctx.drawImage(img, -px, -py, w, h);
    ctx.restore();
  }

  function drawCurvedTail(worldX, worldY, baseAng, sway, scaleMult) {
    const img = images.tail;
    const cfg = rig && rig.parts && rig.parts.tail;
    if (!img || !cfg || !ctx) return;
    const STRIPS = 18;
    const s = cfg.scale * scaleMult;
    const w = img.naturalWidth * s;
    const h = img.naturalHeight * s;
    const px = w * cfg.pivotX;
    const py = h * cfg.pivotY;
    const srcH = img.naturalHeight / STRIPS;
    const dstH = h / STRIPS;

    ctx.save();
    ctx.translate(worldX, worldY);
    for (let i = 0; i < STRIPS; i++) {
      const t = i / (STRIPS - 1);
      const stripAng = baseAng + sway * Math.pow(t, 1.6);
      const sy = img.naturalHeight - (i + 1) * srcH;
      const dy = h - (i + 1) * dstH - py;
      const ovSrc = i < STRIPS - 1 ? 2 : 0;
      const ovDst = ovSrc * s;

      ctx.save();
      ctx.rotate(stripAng);
      ctx.drawImage(
        img,
        0,
        Math.max(0, sy - ovSrc),
        img.naturalWidth,
        srcH + ovSrc,
        -px,
        dy - ovDst,
        w,
        dstH + ovDst
      );
      ctx.restore();
    }
    ctx.restore();
  }

  function drawProp(name, x, y, targetWidth, pivotX = 0.5, pivotY = 1, angle = 0) {
    const img = propImages[name];
    if (!img || !ctx || !img.naturalWidth || !img.naturalHeight) return;
    const scale = targetWidth / img.naturalWidth;
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    const px = w * pivotX;
    const py = h * pivotY;
    ctx.save();
    ctx.translate(x, y);
    if (angle !== 0) {
      ctx.rotate(angle);
    }
    ctx.drawImage(img, -px, -py, w, h);
    ctx.restore();
  }

  function drawWaterRipples(cx, cy, tSec) {
    if (!ctx) return;
    const RING_COUNT = 2;
    ctx.save();
    for (let i = 0; i < RING_COUNT; i++) {
      const phase = (tSec * 1.15 + i / RING_COUNT) % 1;
      const rx = 5 + phase * 13;
      const ry = 1.6 + phase * 4.2;
      const alpha = (1 - phase) * 0.45;
      ctx.strokeStyle = `rgba(140, 215, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBackProp(poseKey, rootX, feetY, animTime) {
    if (poseKey === 'wheel') {
      drawProp('wheel_stand', rootX, feetY + 2, 134, 0.5, 1, 0);
      const ringAngle = animTime * 2.8;
      drawProp('wheel_ring', rootX, feetY - 88, 160, 0.5, 0.5, ringAngle);
      return;
    }

    if (poseKey === 'box') {
      drawProp('box_back', rootX, feetY + 2, 142, 0.5, 1, 0);
    }
  }

  function drawFrontProp(poseKey, rootX, feetY, animTime) {
    if (poseKey === 'box') {
      drawProp('box_front', rootX, feetY + 2, 143, 0.5, 1, 0);
      return;
    }

    if (poseKey === 'eat') {
      drawProp('food_bowl', rootX - 50, feetY + 3, 56, 0.5, 1, 0);
      return;
    }

    if (poseKey === 'drink') {
      drawProp('water_bowl', rootX - 50, feetY + 3, 54, 0.5, 1, 0);
      drawWaterRipples(rootX - 50, feetY - 21, animTime);
      return;
    }

    if (poseKey === 'wand') {
      const swing = 0.28 + Math.sin(animTime * 2.6) * 0.16;
      drawProp('feather_wand', -14, 18, 120, 0.08, 0.08, swing);
    }
  }

  function stepAndDraw(dt, poseKey, opts = {}) {
    if (!ready || !ctx || !rig || destroyed) return false;
    const reduced = Boolean(opts.reducedMotion);
    elapsed += Math.min(0.05, Math.max(0, dt || 0));
    const animTime = reduced ? 0 : elapsed;

    const target = computeRigPoseFrame(poseKey, elapsed, opts);
    const blend = 1 - Math.exp(-14 * Math.min(0.05, Math.max(0.001, dt || 0.016)));

    current.torsoY = lerp(current.torsoY, target.torsoY, blend);
    current.torsoAng = lerp(current.torsoAng, target.torsoAng, blend);
    current.head = target.head;
    current.headAng = lerp(current.headAng, target.headAng, blend);
    current.fl = lerp(current.fl, target.fl, blend);
    current.fr = lerp(current.fr, target.fr, blend);
    current.bl = lerp(current.bl, target.bl, blend);
    current.br = lerp(current.br, target.br, blend);
    current.tailBase = lerp(current.tailBase, target.tailBase, blend);
    current.tailSway = lerp(current.tailSway, target.tailSway, blend);

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const feetY = height - 6;
    const zoom = 0.82;
    const rootX = width * 0.5;
    const rootY = feetY + current.torsoY * zoom * 0.5;

    // Ground shadow
    if (
      poseKey !== 'jump_up' &&
      poseKey !== 'fall_down' &&
      poseKey !== 'drag_dangle'
    ) {
      const shadowRx = poseKey === 'box' || poseKey === 'wheel' ? 54 : 34;
      ctx.fillStyle = 'rgba(70, 50, 40, 0.11)';
      ctx.beginPath();
      ctx.ellipse(rootX, feetY + 1, shadowRx, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Layer 1: Back Prop
    drawBackProp(poseKey, rootX, feetY, animTime);

    // Layer 2: Cat Rig
    const catZoom = poseKey === 'wheel' ? 0.72 : zoom;
    const catFeetY = poseKey === 'wheel' ? feetY - 24 : feetY;
    const catRootY = catFeetY + current.torsoY * catZoom * 0.5;
    const tCfg = rig.parts.torso;
    const tx = rootX + tCfg.x * catZoom;
    const ty = catRootY + tCfg.y * catZoom;

    function fromTorso(lx, ly) {
      const c = Math.cos(current.torsoAng);
      const s = Math.sin(current.torsoAng);
      return {
        x: tx + (lx * c - ly * s) * catZoom,
        y: ty + (lx * s + ly * c) * catZoom,
      };
    }

    ctx.save();
    if (poseKey === 'box') {
      ctx.beginPath();
      ctx.rect(0, 0, width, feetY - 22);
      ctx.clip();
    }

    // Exact v2.1 draw order: all 4 legs (skipped in box) + curved tail behind intact torso, then head
    if (poseKey !== 'box') {
      const brPos = fromTorso(rig.parts.leg_back_r.x, rig.parts.leg_back_r.y);
      drawPart('leg_back_r', brPos.x, brPos.y, current.torsoAng + current.br, catZoom);
    }

    const tailPos = fromTorso(rig.parts.tail.x, rig.parts.tail.y);
    drawCurvedTail(tailPos.x, tailPos.y, current.torsoAng + current.tailBase, current.tailSway, catZoom);

    if (poseKey !== 'box') {
      const frPos = fromTorso(rig.parts.leg_front_r.x, rig.parts.leg_front_r.y);
      drawPart('leg_front_r', frPos.x, frPos.y, current.torsoAng + current.fr, catZoom);

      const blPos = fromTorso(rig.parts.leg_back_l.x, rig.parts.leg_back_l.y);
      drawPart('leg_back_l', blPos.x, blPos.y, current.torsoAng + current.bl, catZoom);

      const flPos = fromTorso(rig.parts.leg_front_l.x, rig.parts.leg_front_l.y);
      drawPart('leg_front_l', flPos.x, flPos.y, current.torsoAng + current.fl, catZoom);
    }

    drawPart('torso', tx, ty, current.torsoAng, catZoom);

    const hCfg = rig.parts[current.head] || rig.parts.head_normal;
    const hPos = fromTorso(hCfg.x, hCfg.y);
    drawPart(current.head, hPos.x, hPos.y, current.torsoAng + current.headAng, catZoom);
    ctx.restore();

    // Layer 3: Front Prop
    drawFrontProp(poseKey, rootX, feetY, animTime);

    ctx.restore();
    return true;
  }

  return {
    isReady: () => ready,
    stepAndDraw,
    destroy: () => {
      destroyed = true;
      ready = false;
    },
  };
}
