import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RIG_SPRITE_MODES,
  resolveRigPoseKey,
  computeRigPoseFrame,
} from '../js/pet-rig-renderer.js';

test('resolveRigPoseKey maps skeletal poses and returns null for full-scene GIFs', () => {
  for (const mode of RIG_SPRITE_MODES) {
    assert.equal(resolveRigPoseKey(mode, 'roam_explore', 'walk'), mode);
  }
  assert.equal(resolveRigPoseKey('doze_nod', 'petted_purr', 'purr'), 'petted_purr');
  assert.equal(resolveRigPoseKey('fall_down', 'drag_dangle', 'dragging'), 'drag_dangle');

  for (const sceneSprite of ['box', 'wheel', 'glass_tap', 'sleep_curl', 'eat', 'drink', 'catnip']) {
    assert.equal(resolveRigPoseKey(sceneSprite, 'box_fits_sits', 'peek'), null);
  }
});

test('computeRigPoseFrame returns finite bounded angles and correct expression heads', () => {
  const poses = ['idle_sit', 'walk', 'jump_up', 'fall_down', 'pounce_bat', 'doze_nod', 'petted_purr', 'drag_dangle'];
  for (const pose of poses) {
    const f = computeRigPoseFrame(pose, 1.25, { dragTilt: 10, speedNorm: 1.4 });
    for (const k of ['torsoY', 'torsoAng', 'headAng', 'fl', 'fr', 'bl', 'br', 'tailBase', 'tailSway']) {
      assert.ok(Number.isFinite(f[k]), `${pose}.${k} must be finite`);
    }
    for (const leg of ['fl', 'fr', 'bl', 'br']) {
      assert.ok(f[leg] >= -0.45 && f[leg] <= 0.45, `${pose}.${leg}=${f[leg]} out of Munchkin range`);
    }
  }

  assert.equal(computeRigPoseFrame('petted_purr', 0.5).head, 'head_happy_purr');
  assert.equal(computeRigPoseFrame('doze_nod', 0.5).head, 'head_sleepy');
  assert.equal(computeRigPoseFrame('drag_dangle', 0.5).head, 'head_curious');
  assert.equal(computeRigPoseFrame('jump_up', 0.5).head, 'head_curious');
  assert.equal(computeRigPoseFrame('idle_sit', 0.5, { hasFocusTarget: true }).head, 'head_curious');
  assert.equal(computeRigPoseFrame('idle_sit', 0.5, { hasFocusTarget: false }).head, 'head_normal');

  const rm1 = computeRigPoseFrame('walk', 0.5, { reducedMotion: true });
  const rm2 = computeRigPoseFrame('walk', 3.2, { reducedMotion: true });
  assert.deepEqual(rm1, rm2);
});
