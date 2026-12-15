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

test('all 18 animated WebP files exist and every ANMF frame uses full-frame disposal=1, blend=1', () => {
  for (const name of ANIM_NAMES) {
    const p = path.join(ROOT, 'assets/pet/anim', `${name}.webp`);
    assert.ok(fs.existsSync(p), `Missing anim file: ${p}`);
    const data = fs.readFileSync(p);
    let pos = 12;
    let anmfCount = 0;
    while (pos < data.length - 8) {
      const cid = data.subarray(pos, pos + 4).toString('ascii');
      const sz = data.readUInt32LE(pos + 4);
      if (cid === 'ANMF') {
        const fl = data[pos + 8 + 15];
        assert.equal(fl & 1, 1, `${name} frame ${anmfCount} must have disposal=1`);
        assert.equal((fl >> 1) & 1, 1, `${name} frame ${anmfCount} must have blend=1`);
        anmfCount++;
      }
      pos += 8 + sz + (sz & 1);
    }
    assert.ok(anmfCount >= 8, `${name} must have >= 8 ANMF frames`);
  }
  assert.ok(fs.existsSync(path.join(ROOT, 'assets/pet/sprites/yarn_ball.webp')), 'Missing yarn_ball.webp');
});

test('pet-overlay.js uses ./assets/pet/anim/ without pet-rig-renderer', () => {
  const src = fs.readFileSync(path.join(ROOT, 'js/pet-overlay.js'), 'utf8');
  assert.ok(!src.includes('pet-rig-renderer.js'), 'pet-rig-renderer.js import must be removed');
  assert.ok(src.includes('./assets/pet/anim/'), 'ANIM_BASE must point to ./assets/pet/anim/');
});


test('yarn_ledge_drop uses descend stage instead of recreating yarn_ball, and calendar month renders all events', () => {
  const petSrc = fs.readFileSync(path.join(ROOT, 'js/pet-overlay.js'), 'utf8');
  assert.ok(petSrc.includes('scenario.stage = "descend"'), 'yarn_ledge_drop must transition to descend stage');
  const calSrc = fs.readFileSync(path.join(ROOT, 'js/views/calendar.js'), 'utf8');
  assert.ok(!calSrc.includes('slice(0, maxShow)'), 'month view must render all dayEvents without maxShow truncation');
});
