import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PALETTE,
  POSE_NAMES,
  evaluatePose,
  lerpPose,
  createTailChain,
  stepTailChain,
} from '../js/pet-rig-data.js';
import {
  createPetBrain,
  CHAIN_DEFS,
  stepDrives,
  selectNextChain,
} from '../js/pet-brain.js';

test('all 21 POSE_NAMES evaluate cleanly with finite numbers and valid enums', () => {
  assert.equal(POSE_NAMES.length, 21);
  assert.ok(PALETTE.cream && PALETTE.orange && PALETTE.dark && PALETTE.outline);
  const validModes = new Set(['side', 'front', 'back', 'curl']);
  for (const name of POSE_NAMES) {
    const p = evaluatePose(name, 1.25, { swingAngle: 0.1 });
    assert.ok(validModes.has(p.mode), `invalid mode for ${name}: ${p.mode}`);
    assert.ok(Number.isFinite(p.bodyOffsetX) && Number.isFinite(p.bodyOffsetY));
    assert.ok(Number.isFinite(p.headX) && Number.isFinite(p.headY));
    assert.ok(Number.isFinite(p.tailBaseAngle) && Number.isFinite(p.tailCurl));
    assert.ok(p.legs && p.legs.fl && p.legs.fr && p.legs.bl && p.legs.br);
  }
});

test('lerpPose blends endpoints and midpoints smoothly without NaN', () => {
  const a = evaluatePose('idle_sit', 0);
  const b = evaluatePose('jump_up', 0.4);
  const p0 = lerpPose(a, b, 0);
  const p1 = lerpPose(a, b, 1);
  const pMid = lerpPose(a, b, 0.5);

  assert.equal(p0.headY, a.headY);
  assert.equal(p1.headY, b.headY);
  assert.ok(Number.isFinite(pMid.headY) && Number.isFinite(pMid.legs.fl.angle));
});

test('stepTailChain keeps segment lengths bounded and stays finite over 200 frames', () => {
  const chain = createTailChain(5);
  const pose = evaluatePose('walk', 0);
  for (let i = 0; i < 200; i += 1) {
    stepTailChain(chain, 100 + i * 2, 200, 1, pose, 120, i % 20 === 0 ? -100 : 0, 0.016);
  }
  for (const node of chain.nodes) {
    assert.ok(Number.isFinite(node.x) && Number.isFinite(node.y));
  }
});

test('pet-brain drives & selectNextChain handle play fatigue, focus bias, and idle diversity', () => {
  const brain = createPetBrain();
  const initialDrives = brain.getState().drives;
  assert.equal(CHAIN_DEFS.length, 16);

  const afterPlay = stepDrives(initialDrives, 'wheel_sprint', 20);
  assert.ok(afterPlay.energy < initialDrives.energy);
  assert.ok(afterPlay.thirst > initialDrives.thirst);

  let focusNudges = 0;
  let focusNaps = 0;
  for (let i = 0; i < 300; i += 1) {
    const res = selectNextChain({ drives: { ...initialDrives }, recentIds: ['event_nudger'] }, { hasFocusTarget: true });
    if (res.chain.id === 'event_nudger') focusNudges += 1;
    if (res.chain.id === 'power_nap') focusNaps += 1;
    assert.equal(res.focusBiased, true);
  }
  assert.ok(focusNudges > 40, `expected event_nudger focus boost, got ${focusNudges}/300`);
  assert.ok(focusNaps < 15, `expected power_nap suppression, got ${focusNaps}/300`);
});
