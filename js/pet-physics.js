// FILE: js/pet-physics.js

export const DEFAULT_GRAVITY = 1450;
export const DEFAULT_MAX_JUMP_VY = 820;
export const DEFAULT_RESTITUTION = 0.55;
export const FLOOR_OFFSET = 6;
export const BODY_EDGE_MARGIN = 28;
export const PLATFORM_EDGE_INSET = 8;

/**
 * Scan DOM element rects and produce normalized, walkable one-way platforms plus the viewport floor.
 *
 * @param {Array<{ id?: string, left: number, top: number, width: number, height: number, kind?: string }>} rects
 * @param {number} viewportW
 * @param {number} viewportH
 * @param {number} [petHeight=88]
 * @returns {Array<{ id: string, x: number, y: number, width: number, kind: string }>}
 */
export function scanPlatformsFromRects(rects, viewportW, viewportH, petHeight = 88) {
  const safeW = Math.max(0, Number(viewportW) || 0);
  const safeH = Math.max(0, Number(viewportH) || 0);
  const minTop = Math.max(44, (Number(petHeight) || 88) * 0.5);
  const maxTop = safeH - 36;
  const platforms = [];

  if (Array.isArray(rects)) {
    let index = 0;
    for (const rect of rects) {
      if (!rect || typeof rect !== 'object') continue;

      const rawLeft = Number(rect.left);
      const rawTop = Number(rect.top);
      const rawWidth = Number(rect.width);
      if (!Number.isFinite(rawLeft) || !Number.isFinite(rawTop) || !Number.isFinite(rawWidth)) {
        continue;
      }

      if (rawWidth < 60 || rawTop < minTop || rawTop > maxTop) {
        continue;
      }

      const clippedLeft = Math.max(0, rawLeft);
      const clippedRight = Math.min(safeW, rawLeft + rawWidth);
      const clippedWidth = clippedRight - clippedLeft;
      if (clippedWidth < 60) {
        continue;
      }

      const kind = typeof rect.kind === 'string' && rect.kind.length > 0 ? rect.kind : 'ledge';
      const id = typeof rect.id === 'string' && rect.id.length > 0 ? rect.id : `${kind}_${index}`;

      platforms.push({
        id,
        x: clippedLeft,
        y: rawTop,
        width: clippedWidth,
        kind,
      });
      index += 1;
    }
  }

  platforms.push({
    id: 'floor',
    x: 0,
    y: safeH - FLOOR_OFFSET,
    width: safeW,
    kind: 'floor',
  });

  platforms.sort((a, b) => a.y - b.y || a.x - b.x);
  return platforms;
}

/**
 * Solve a natural parabolic jump arc from (fromX, fromY) to (toX, toY) in screen coordinates
 * (y increases downward, upward launch vy is negative).
 *
 * Returns null if toY is higher than physically reachable under maxJumpVy and gravity.
 *
 * @param {number} fromX
 * @param {number} fromY
 * @param {number} toX
 * @param {number} toY
 * @param {number} [gravity=1450]
 * @param {number} [maxJumpVy=820]
 * @returns {{ vx: number, vy: number, duration: number } | null}
 */
export function solveParabolicJump(
  fromX,
  fromY,
  toX,
  toY,
  gravity = DEFAULT_GRAVITY,
  maxJumpVy = DEFAULT_MAX_JUMP_VY
) {
  if (
    !Number.isFinite(fromX) ||
    !Number.isFinite(fromY) ||
    !Number.isFinite(toX) ||
    !Number.isFinite(toY) ||
    !(gravity > 0) ||
    !(maxJumpVy > 0)
  ) {
    return null;
  }

  const maxReachHeight = (maxJumpVy * maxJumpVy) / (2 * gravity);
  const climbHeight = fromY - toY; // positive when target is higher on screen

  if (climbHeight > maxReachHeight) {
    return null;
  }

  const dx = toX - fromX;
  const minY = Math.min(fromY, toY);
  const maxApexY = fromY - maxReachHeight;
  const availableHeadroom = Math.max(0, minY - maxApexY);

  // Add a natural hop clearance above the higher of start/target so landing is downward (vy >= 0).
  const preferredClearance = Math.max(24, Math.min(72, Math.abs(dx) * 0.14 + 24));
  const clearance = Math.min(availableHeadroom, preferredClearance);
  const apexY = minY - clearance;

  const rise = Math.max(0, fromY - apexY);
  const fall = Math.max(0, toY - apexY);

  const tUp = Math.sqrt((2 * rise) / gravity);
  const tDown = Math.sqrt((2 * fall) / gravity);
  const duration = tUp + tDown;

  if (!(duration > 0)) {
    return null;
  }

  const vy = -Math.sqrt(2 * gravity * rise);
  const vx = dx / duration;

  return { vx, vy, duration };
}

/**
 * Compute the closest walkable x-coordinates between two ledges for jump feasibility.
 *
 * @param {{ x: number, width: number }} ledgeA
 * @param {{ x: number, width: number }} ledgeB
 * @returns {{ fromX: number, toX: number }}
 */
function closestLedgePoints(ledgeA, ledgeB) {
  const aInset = Math.min(PLATFORM_EDGE_INSET, ledgeA.width * 0.25);
  const bInset = Math.min(PLATFORM_EDGE_INSET, ledgeB.width * 0.25);

  const aMin = ledgeA.x + aInset;
  const aMax = ledgeA.x + ledgeA.width - aInset;
  const bMin = ledgeB.x + bInset;
  const bMax = ledgeB.x + ledgeB.width - bInset;

  if (aMax < bMin) {
    return { fromX: aMax, toX: bMin };
  }
  if (bMax < aMin) {
    return { fromX: aMin, toX: bMax };
  }

  const overlapCenter = (Math.max(aMin, bMin) + Math.min(aMax, bMax)) * 0.5;
  return { fromX: overlapCenter, toX: overlapCenter };
}

/**
 * Breadth-first search over allLedges to find the shortest sequence of reachable platforms
 * from startLedge to targetLedge.
 *
 * @param {{ id: string, x: number, y: number, width: number, kind?: string }} startLedge
 * @param {{ id: string, x: number, y: number, width: number, kind?: string }} targetLedge
 * @param {Array<{ id: string, x: number, y: number, width: number, kind?: string }>} allLedges
 * @param {number} [gravity=1450]
 * @param {number} [maxJumpVy=820]
 * @returns {Array<{ id: string, x: number, y: number, width: number, kind?: string }> | null}
 */
export function planLedgePath(
  startLedge,
  targetLedge,
  allLedges,
  gravity = DEFAULT_GRAVITY,
  maxJumpVy = DEFAULT_MAX_JUMP_VY
) {
  if (!startLedge || !targetLedge) return null;
  if (startLedge.id === targetLedge.id) return [startLedge];

  const byId = new Map();
  if (Array.isArray(allLedges)) {
    for (const ledge of allLedges) {
      if (ledge && ledge.id) {
        byId.set(ledge.id, ledge);
      }
    }
  }
  byId.set(startLedge.id, startLedge);
  byId.set(targetLedge.id, targetLedge);

  const candidates = Array.from(byId.values());
  const maxHorizVx = maxJumpVy * 0.9;

  const queue = [startLedge];
  const visited = new Set([startLedge.id]);
  const parent = new Map();

  let head = 0;
  while (head < queue.length) {
    const current = queue[head++];

    for (const next of candidates) {
      if (visited.has(next.id)) continue;

      const { fromX, toX } = closestLedgePoints(current, next);
      const arc = solveParabolicJump(fromX, current.y, toX, next.y, gravity, maxJumpVy);
      if (!arc || Math.abs(arc.vx) > maxHorizVx) {
        continue;
      }

      visited.add(next.id);
      parent.set(next.id, current);

      if (next.id === targetLedge.id) {
        const path = [next];
        let cursor = current;
        while (cursor) {
          path.push(cursor);
          cursor = parent.get(cursor.id);
        }
        path.reverse();
        return path;
      }

      queue.push(next);
    }
  }

  return null;
}

/**
 * Advance pet body physics by dt seconds: gravity, one-way platform landing,
 * viewport floor/wall clamping, facing direction, and squash-and-stretch relaxation.
 *
 * @param {{ x: number, y: number, vx: number, vy: number, onGround: boolean, platformId: string | null, facing: number, squashX: number, squashY: number }} body
 * @param {Array<{ id: string, x: number, y: number, width: number, kind?: string }>} platforms
 * @param {number} viewportW
 * @param {number} viewportH
 * @param {number} dt
 * @returns {typeof body}
 */
export function stepBodyPhysics(body, platforms, viewportW, viewportH, dt) {
  if (!body || !(dt > 0)) return body;

  const gravity = DEFAULT_GRAVITY;
  const floorY = viewportH - FLOOR_OFFSET;
  const minX = BODY_EDGE_MARGIN;
  const maxX = Math.max(minX, viewportW - BODY_EDGE_MARGIN);

  const wasOnGround = Boolean(body.onGround);
  const prevY = body.y;

  // Relax squash & stretch smoothly toward (1, 1) before any new landing impulse.
  const relaxFactor = 1 - Math.exp(-12 * dt);
  body.squashX = (body.squashX ?? 1) + (1 - (body.squashX ?? 1)) * relaxFactor;
  body.squashY = (body.squashY ?? 1) + (1 - (body.squashY ?? 1)) * relaxFactor;

  body.vy = (body.vy ?? 0) + gravity * dt;

  let nextX = body.x + (body.vx ?? 0) * dt;
  let nextY = prevY + body.vy * dt;

  // Horizontal viewport clamping.
  if (nextX < minX) {
    nextX = minX;
    body.vx = 0;
  } else if (nextX > maxX) {
    nextX = maxX;
    body.vx = 0;
  }

  // Update facing when moving horizontally.
  if (body.vx > 1) {
    body.facing = 1;
  } else if (body.vx < -1) {
    body.facing = -1;
  } else if (body.facing !== 1 && body.facing !== -1) {
    body.facing = 1;
  }

  // One-way platform landing: only while descending (vy >= 0) and crossing from above.
  let landedPlatform = null;
  if (body.vy >= 0 && Array.isArray(platforms)) {
    for (const p of platforms) {
      if (!p) continue;
      const withinX = nextX >= p.x + PLATFORM_EDGE_INSET && nextX <= p.x + p.width - PLATFORM_EDGE_INSET;
      const crossedTop = prevY <= p.y + 4 && nextY >= p.y;
      if (withinX && crossedTop) {
        if (!landedPlatform || p.y < landedPlatform.y) {
          landedPlatform = p;
        }
      }
    }
  }

  const impactVy = body.vy;

  if (landedPlatform) {
    nextY = landedPlatform.y;
    body.vy = 0;
    body.onGround = true;
    body.platformId = landedPlatform.id;
  } else if (nextY >= floorY) {
    nextY = floorY;
    body.vy = 0;
    body.onGround = true;
    body.platformId = 'floor';
  } else {
    body.onGround = false;
    body.platformId = null;
  }

  // Apply subtle landing squash on airborne-to-ground impact.
  if (!wasOnGround && body.onGround && impactVy > 110) {
    const intensity = Math.min(1, impactVy / DEFAULT_MAX_JUMP_VY);
    body.squashX = 1 + 0.24 * intensity;
    body.squashY = 1 - 0.22 * intensity;
  }

  body.x = nextX;
  body.y = nextY;

  return body;
}

/**
 * Advance dynamic prop physics (e.g. rolling/bouncing yarn_ball or falling props)
 * with gravity, ground friction, platform/floor restitution bounces, and wall bounces.
 *
 * @param {{ x: number, y: number, vx: number, vy: number, radius?: number, rotation?: number, onGround?: boolean, restitution?: number, kind?: string }} prop
 * @param {Array<{ id: string, x: number, y: number, width: number, kind?: string }>} platforms
 * @param {number} viewportW
 * @param {number} viewportH
 * @param {number} dt
 * @returns {typeof prop}
 */
export function stepPropPhysics(prop, platforms, viewportW, viewportH, dt) {
  if (!prop || !(dt > 0)) return prop;

  const gravity = DEFAULT_GRAVITY;
  const restitution = prop.restitution ?? DEFAULT_RESTITUTION;
  const radius = prop.radius ?? 14;
  const floorY = viewportH - FLOOR_OFFSET;
  const minX = Math.max(12, radius);
  const maxX = Math.max(minX, viewportW - minX);

  const wasOnGround = Boolean(prop.onGround);
  const prevY = prop.y;

  prop.vx = prop.vx ?? 0;
  prop.vy = (prop.vy ?? 0) + gravity * dt;

  let nextX = prop.x + prop.vx * dt;
  let nextY = prevY + prop.vy * dt;

  // Screen wall bounces.
  if (nextX < minX) {
    nextX = minX;
    prop.vx = Math.abs(prop.vx) * restitution;
  } else if (nextX > maxX) {
    nextX = maxX;
    prop.vx = -Math.abs(prop.vx) * restitution;
  }

  // Find topmost platform crossed from above.
  let hitSurfaceY = null;
  if (prop.vy >= 0 && Array.isArray(platforms)) {
    for (const p of platforms) {
      if (!p) continue;
      const withinX = nextX >= p.x + 4 && nextX <= p.x + p.width - 4;
      const crossedTop = prevY <= p.y + 4 && nextY >= p.y;
      if (withinX && crossedTop) {
        if (hitSurfaceY === null || p.y < hitSurfaceY) {
          hitSurfaceY = p.y;
        }
      }
    }
  }

  if (nextY >= floorY && (hitSurfaceY === null || floorY < hitSurfaceY)) {
    hitSurfaceY = floorY;
  }

  const settleThreshold = Math.max(85, gravity * dt * 1.25);

  if (hitSurfaceY !== null) {
    nextY = hitSurfaceY;
    const impactVy = Math.abs(prop.vy);

    if (!wasOnGround && impactVy > settleThreshold) {
      prop.vy = -impactVy * restitution;
      prop.vx *= 0.9;
      prop.onGround = false;
    } else {
      prop.vy = 0;
      prop.onGround = true;
      // Frame-rate-independent rolling friction while resting on a surface.
      prop.vx *= Math.pow(0.12, dt);
      if (Math.abs(prop.vx) < 2) {
        prop.vx = 0;
      }
    }
  } else {
    prop.onGround = false;
  }

  prop.x = nextX;
  prop.y = nextY;
  prop.rotation = (prop.rotation ?? 0) + (prop.vx * dt) / Math.max(radius, 1);

  return prop;
}
