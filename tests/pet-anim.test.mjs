import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

const ANIM_NAMES = [
  'idle_sit', 'walk', 'doze_nod', 'sleep_curl', 'groom_lick',
  'jump_up', 'fall_down', 'pounce_bat',
  'eat', 'drink', 'box', 'wheel', 'plush', 'wand', 'catnip',
  'glass_walk', 'glass_tap', 'glass_walk_back',
];

test('all 18 chroma-keyed animated WebP files and yarn_ball.webp exist', () => {
  for (const name of ANIM_NAMES) {
    const p = path.join(ROOT, 'assets/pet/anim', `${name}.webp`);
    assert.ok(fs.existsSync(p), `Missing anim file: ${p}`);
    assert.ok(fs.statSync(p).size > 50_000, `Anim file too small: ${p}`);
  }
  const yarn = path.join(ROOT, 'assets/pet/sprites/yarn_ball.webp');
  assert.ok(fs.existsSync(yarn), 'Missing yarn_ball.webp');
});

test('pet-overlay.js uses ./assets/pet/anim/ without pet-rig-renderer', () => {
  const src = fs.readFileSync(path.join(ROOT, 'js/pet-overlay.js'), 'utf8');
  assert.ok(!src.includes('pet-rig-renderer.js'), 'pet-rig-renderer.js import must be removed');
  assert.ok(src.includes('./assets/pet/anim/'), 'ANIM_BASE must point to ./assets/pet/anim/');
});
