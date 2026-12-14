// FILE: tests/pet-physics.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  scanPlatformsFromRects,
  solveParabolicJump,
  planLedgePath,
  stepBodyPhysics,
  stepPropPhysics,
} from '../js/pet-physics.js';

import {
  SPRITE_KEYS,
  PROP_KEYS,
  SCENARIO_DEFS,
  pickNextScenario,
} from '../js/pet-scenarios.js';

test('scanPlatformsFromRects filters tiny/offscreen rects, adds floor, and sorts ascending by y', () => {
  const rects = [
    { left: 50, top: 420, width: 180, height: 80, kind: 'card' },
    { left: 100, top: 20, width: 200, height: 40, kind: 'card' }, // filtered: top < 44
    { left: 120, top: 200, width: 45, height: 30, kind: 'event-row' }, // filtered: width < 60
    { left: 300, top: 575, width: 150, height: 40, kind: 'tt-lesson' }, // filtered: top > 600 - 36
    { left: 260, top: 180, width: 220, height: 90, kind: 'week-col' },
    { left: 950, top: 240, width: 100, height: 50, kind: 'card' }, // filtered: offscreen right
  ];

  const platforms = scanPlatformsFromRects(rects, 800, 600, 88);

  assert.equal(platforms.length, 3);
  assert.deepEqual(
    platforms.map((p) => p.y),
    [180, 420, 594]
  );
  assert.equal(platforms[0].kind, 'week-col');
  assert.equal(platforms[1].kind, 'card');
  assert.deepEqual(platforms[2], {
    id: 'floor',
    x: 0,
    y: 594,
    width: 800,
    kind: 'floor',
  });
});

test('solveParabolicJump produces exact landing arc and returns null when target is too high', () => {
  const gravity = 1450;
  const maxJumpVy = 820;
  const maxHeight = (maxJumpVy * maxJumpVy) / (2 * gravity);

  // Reachable upward-right jump
  const arc = solveParabolicJump(120, 500, 340, 340, gravity, maxJumpVy);
  assert.ok(arc, 'expected a valid parabolic jump');
  assert.ok(arc.vy < 0 && Math.abs(arc.vy) <= maxJumpVy + 1e-6);
  assert.ok(arc.duration > 0);

  const landedX = 120 + arc.vx * arc.duration;
  const landedY = 500 + arc.vy * arc.duration + 0.5 * gravity * arc.duration * arc.duration;
  const finalVy = arc.vy + gravity * arc.duration;

  assert.ok(Math.abs(landedX - 340) < 1e-6, `expected x=340, got ${landedX}`);
  assert.ok(Math.abs(landedY - 340) < 1e-6, `expected y=340, got ${landedY}`);
  assert.ok(finalVy >= 0, `expected descending landing velocity, got ${finalVy}`);

  // Unreachable target higher than maxJumpVy^2 / (2 * gravity)
  const impossible = solveParabolicJump(120, 500, 200, 500 - maxHeight - 15, gravity, maxJumpVy);
  assert.equal(impossible, null);
});

test('planLedgePath uses BFS to find multi-hop path and returns null when unreachable', () => {
  const floor = { id: 'floor', x: 0, y: 594, width: 800, kind: 'floor' };
  const midLedge = { id: 'mid', x: 180, y: 420, width: 200, kind: 'card' };
  const topLedge = { id: 'top', x: 260, y: 240, width: 200, kind: 'card' };
  const skyLedge = { id: 'sky', x: 260, y: 50, width: 200, kind: 'card' }; // too far above top? 190px < 231.8px
  const unreachableLedge = { id: 'orbit', x: 260, y: -350, width: 200, kind: 'card' };

  const path = planLedgePath(floor, topLedge, [floor, midLedge, topLedge, skyLedge]);
  assert.ok(path, 'expected a valid path to topLedge');
  assert.deepEqual(
    path.map((l) => l.id),
    ['floor', 'mid', 'top']
  );

  const noPath = planLedgePath(floor, unreachableLedge, [floor, midLedge, topLedge, unreachableLedge]);
  assert.equal(noPath, null);
});

test('stepBodyPhysics handles gravity, one-way platform landing, floor/wall clamping, and squash relaxation', () => {
  const platforms = scanPlatformsFromRects(
    [{ id: 'ledge_1', left: 100, top: 300, width: 220, height: 40, kind: 'card' }],
    800,
    600
  );

  // 1. Passing upward through a one-way platform should NOT land.
  const risingBody = {
    x: 200,
    y: 310,
    vx: 0,
    vy: -500,
    onGround: false,
    platformId: null,
    facing: 1,
    squashX: 1,
    squashY: 1,
  };
  stepBodyPhysics(risingBody, platforms, 800, 600, 0.05);
  assert.equal(risingBody.onGround, false);
  assert.equal(risingBody.platformId, null);
  assert.ok(risingBody.y < 300, 'rising body should pass upward through one-way platform');

  // 2. Falling onto a one-way platform from above should land cleanly with squash impulse.
  const fallingBody = {
    x: 200,
    y: 292,
    vx: 40,
    vy: 260,
    onGround: false,
    platformId: null,
    facing: 1,
    squashX: 1,
    squashY: 1,
  };
  stepBodyPhysics(fallingBody, platforms, 800, 600, 0.05);
  assert.equal(fallingBody.onGround, true);
  assert.equal(fallingBody.platformId, 'ledge_1');
  assert.equal(fallingBody.y, 300);
  assert.equal(fallingBody.vy, 0);
  assert.ok(fallingBody.squashX > 1 && fallingBody.squashY < 1, 'landing should trigger squash');

  // 3. Subsequent grounded tick relaxes squash toward 1.
  const sqXAfterLand = fallingBody.squashX;
  const sqYAfterLand = fallingBody.squashY;
  stepBodyPhysics(fallingBody, platforms, 800, 600, 0.05);
  assert.ok(Math.abs(fallingBody.squashX - 1) < Math.abs(sqXAfterLand - 1));
  assert.ok(Math.abs(fallingBody.squashY - 1) < Math.abs(sqYAfterLand - 1));

  // 4. Floor clamp and horizontal edge clamp [28, viewportW - 28].
  const floorBody = {
    x: 10,
    y: 590,
    vx: -200,
    vy: 300,
    onGround: false,
    platformId: null,
    facing: -1,
    squashX: 1,
    squashY: 1,
  };
  stepBodyPhysics(floorBody, [], 800, 600, 0.05);
  assert.equal(floorBody.y, 594);
  assert.equal(floorBody.onGround, true);
  assert.equal(floorBody.platformId, 'floor');
  assert.equal(floorBody.x, 28);
});

test('stepPropPhysics simulates yarn ball gravity, floor/platform bounce (restitution=0.55), wall bounce, and ground friction', () => {
  const platforms = scanPlatformsFromRects(
    [{ id: 'shelf', left: 100, top: 300, width: 200, height: 30, kind: 'card' }],
    800,
    600
  );

  // Drop yarn ball onto floor
  const yarn = { x: 450, y: 580, vx: 120, vy: 300, radius: 14, kind: 'yarn_ball' };
  const dt = 0.05;
  const expectedImpactVy = 300 + 1450 * dt;
  stepPropPhysics(yarn, platforms, 800, 600, dt);

  assert.equal(yarn.y, 594);
  assert.ok(yarn.vy < 0, 'yarn ball should bounce upward off floor');
  assert.ok(
    Math.abs(yarn.vy - -expectedImpactVy * 0.55) < 1e-6,
    `expected bounce vy=${-expectedImpactVy * 0.55}, got ${yarn.vy}`
  );

  // Wall bounce on right edge
  const wallYarn = { x: 780, y: 400, vx: 300, vy: 0, radius: 14, kind: 'yarn_ball' };
  stepPropPhysics(wallYarn, platforms, 800, 600, 0.05);
  assert.equal(wallYarn.x, 786);
  assert.ok(wallYarn.vx < 0, 'yarn ball should reverse horizontal velocity at right wall');

  // Ground rolling friction slows yarn ball to a halt
  const rollingYarn = { x: 200, y: 594, vx: 220, vy: 0, radius: 14, onGround: true, kind: 'yarn_ball' };
  const initialSpeed = Math.abs(rollingYarn.vx);
  for (let i = 0; i < 40; i += 1) {
    stepPropPhysics(rollingYarn, platforms, 800, 600, 0.05);
  }
  assert.equal(rollingYarn.onGround, true);
  assert.ok(Math.abs(rollingYarn.vx) < initialSpeed * 0.1, 'ground friction should decelerate rolling yarn');
});

test('SCENARIO_DEFS has all 16 distinct scenarios covering required sprites and props', () => {
  const expectedIds = [
    'roam_explore',
    'clock_watcher',
    'event_nudger',
    'yarn_chase',
    'yarn_ledge_drop',
    'plush_cuddle_kick',
    'feather_hunt',
    'wheel_sprint',
    'box_fits_sits',
    'catnip_bliss',
    'snack_time',
    'water_break',
    'power_nap',
    'groom_break',
    'fourth_wall_tap',
    'stare_into_void',
  ];

  assert.equal(SCENARIO_DEFS.length, 16);
  assert.deepEqual(
    SCENARIO_DEFS.map((s) => s.id),
    expectedIds
  );

  const usedSprites = new Set();
  const usedProps = new Set();
  for (const def of SCENARIO_DEFS) {
    for (const sp of def.sprites) {
      assert.ok(SPRITE_KEYS.includes(sp), `unknown sprite key: ${sp}`);
      usedSprites.add(sp);
    }
    if (def.prop !== null) {
      assert.ok(PROP_KEYS.includes(def.prop), `unknown prop key: ${def.prop}`);
      usedProps.add(def.prop);
    }
  }

  for (const sp of SPRITE_KEYS) {
    assert.ok(usedSprites.has(sp), `sprite ${sp} was not used in SCENARIO_DEFS`);
  }
  for (const prop of PROP_KEYS) {
    assert.ok(usedProps.has(prop), `prop ${prop} was not used in SCENARIO_DEFS`);
  }
});

test('pickNextScenario enforces anti-repetition, toy diversity, and context boosts', () => {
  // 1. Anti-repetition: recently played scenario is strongly suppressed.
  let repeatedCount = 0;
  const trials = 400;
  for (let i = 0; i < trials; i += 1) {
    const picked = pickNextScenario({}, ['yarn_chase']);
    if (picked.id === 'yarn_chase') repeatedCount += 1;
  }
  assert.ok(
    repeatedCount < 10,
    `expected strong anti-repetition for yarn_chase, but got ${repeatedCount}/${trials}`
  );

  // 2. Diversity across toys in a rolling autonomous session.
  const recent = [];
  const seenProps = new Set();
  let immediateRepeats = 0;

  for (let step = 0; step < 120; step += 1) {
    const picked = pickNextScenario({}, recent);
    if (recent.length > 0 && recent[recent.length - 1] === picked.id) {
      immediateRepeats += 1;
    }
    if (picked.prop) {
      seenProps.add(picked.prop);
    }
    recent.push(picked.id);
    if (recent.length > 6) recent.shift();
  }

  assert.ok(immediateRepeats <= 3, `too many back-to-back repeats: ${immediateRepeats}`);
  assert.ok(
    seenProps.size >= 7,
    `expected broad toy/prop diversity (>= 7 of 8), saw only ${seenProps.size}: ${[...seenProps].join(', ')}`
  );

  // 3. Context boosts: urgent event, rest time, and activePage === 1.
  let urgentHits = 0;
  let restHits = 0;
  let clockHits = 0;
  for (let i = 0; i < trials; i += 1) {
    if (pickNextScenario({ hasUrgentEvent: true }, []).id === 'event_nudger') urgentHits += 1;
    if (pickNextScenario({ isRestTime: true }, []).id === 'power_nap') restHits += 1;
    if (pickNextScenario({ activePage: 1 }, []).id === 'clock_watcher') clockHits += 1;
  }

  assert.ok(urgentHits > 60, `expected event_nudger boost under hasUrgentEvent, got ${urgentHits}/${trials}`);
  assert.ok(restHits > 55, `expected power_nap boost under isRestTime, got ${restHits}/${trials}`);
  assert.ok(clockHits > 45, `expected clock_watcher boost under activePage=1, got ${clockHits}/${trials}`);

  // 4. hasFocusTarget prioritizes event_nudger even with recent history and suppresses power_nap.
  let focusNudgeHits = 0;
  let focusNapHits = 0;
  for (let i = 0; i < trials; i += 1) {
    const picked = pickNextScenario({ hasFocusTarget: true }, ['event_nudger']);
    if (picked.id === 'event_nudger') focusNudgeHits += 1;
    if (picked.id === 'power_nap') focusNapHits += 1;
  }
  assert.ok(focusNudgeHits > 45, `expected strong event_nudger focus boost even with recent history, got ${focusNudgeHits}/${trials}`);
  assert.ok(focusNapHits < 15, `expected power_nap suppression under hasFocusTarget, got ${focusNapHits}/${trials}`);
});

test('pet-overlay SPRITE_NAMES exist on disk and all SCENARIO_DEFS + happy_hop are handled', () => {
  const overlaySrc = fs.readFileSync(path.resolve('js/pet-overlay.js'), 'utf8');
  const gifMatch = overlaySrc.match(/const GIF_SPRITES = new Set\(\[([\s\S]*?)\]\);/);
  assert.ok(gifMatch, 'GIF_SPRITES set should exist in js/pet-overlay.js');
  const gifNames = [...gifMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.equal(gifNames.length, 15);
  for (const g of gifNames) {
    const p = path.resolve('assets/pet/gifs', `${g}.gif`);
    assert.ok(fs.existsSync(p), `missing gif asset: assets/pet/gifs/${g}.gif`);
    const buf = fs.readFileSync(p);
    assert.ok(buf.length > 1024, `gif too small: ${g}.gif`);
    assert.ok(buf.slice(0, 3).toString('ascii') === 'GIF', `invalid GIF header: ${g}.gif`);
  }

  const match = overlaySrc.match(/const SPRITE_NAMES = \[([\s\S]*?)\];/);
  assert.ok(match, 'SPRITE_NAMES array should exist in js/pet-overlay.js');
  const names = [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.equal(names.length, 19);
  for (const name of names) {
    if (!gifNames.includes(name)) {
      assert.ok(
        fs.existsSync(path.resolve('assets/pet/sprites', `${name}.webp`)),
        `missing sprite asset: assets/pet/sprites/${name}.webp`
      );
    }
  }
  for (const def of SCENARIO_DEFS) {
    assert.ok(overlaySrc.includes(`'${def.id}'`) || overlaySrc.includes(`"${def.id}"`), `missing scenario handler: ${def.id}`);
  }
  assert.ok(overlaySrc.includes("'happy_hop'"), 'missing happy_hop click handler');
});
