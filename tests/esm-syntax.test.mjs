import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');

function collectJsFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectJsFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      out.push(full);
    }
  }
  return out;
}

test('all js/*.js and js/views/*.js files pass ES-module syntax check', () => {
  const files = collectJsFiles(path.join(ROOT, 'js'));
  assert.ok(files.length >= 15, 'expected at least 15 JS files under js/');
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    execFileSync(process.execPath, ['--input-type=module', '--check'], {
      input: src,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  }
});

test('all core and view modules import cleanly and export expected functions', async () => {
  const mods = await Promise.all([
    import('../js/views/today.js'),
    import('../js/views/calendar.js'),
    import('../js/views/timetable.js'),
    import('../js/views/tasks.js'),
    import('../js/auto-fit.js'),
    import('../js/auto-focus.js'),
    import('../js/api.js'),
    import('../js/store.js'),
    import('../js/timetable-engine.js'),
    import('../js/ui-helpers.js'),
    import('../js/pet-physics.js'),
    import('../js/pet-scenarios.js'),
  ]);
  assert.equal(typeof mods[0].renderTodayView, 'function');
  assert.equal(typeof mods[1].renderCalendarView, 'function');
  assert.equal(typeof mods[2].renderTimetableView, 'function');
  assert.equal(typeof mods[3].renderTasksView, 'function');
  assert.equal(typeof mods[4].fitAllPagesNow, 'function');
});

test('renderTodayView and renderCalendarView render valid HTML without stray backticks', async () => {
  const { renderTodayView } = await import('../js/views/today.js');
  const { renderCalendarView } = await import('../js/views/calendar.js');

  const makeMockContainer = () => ({
    innerHTML: '',
    querySelector: () => null,
    querySelectorAll: () => [],
  });

  const now = new Date('2026-12-16T08:30:00+08:00');
  const state = {
    now,
    config: { selectedTeacher: '', hiddenCalendarIds: [], activeTaskListId: '@default' },
    timetable: null,
    ui: { calendarMode: 'month', calendarCursor: now, calendarSelectedYmd: '2026-12-16' },
    personal: {
      isDemo: false,
      calendars: [{ id: 'c1', accountEmail: 'a@test.com' }, { id: 'c2', accountEmail: 'b@test.com' }],
      taskLists: [{ id: '@default', title: '預設' }],
      tasksByList: { '@default': [] },
      events: [
        {
          id: 'ev1',
          calendarId: 'c1',
          title: '六年級畢業旅行(畢旅G6)',
          isAllDay: true,
          start: '2026-12-16',
          end: '2026-12-17',
          accountEmail: 'a@test.com',
          accountColorKey: 'acct1',
        },
        {
          id: 'ev2',
          calendarId: 'c2',
          title: '115學年度第1學期「輔導實務工作坊」（大北曾區）',
          isAllDay: false,
          start: '2026-12-16T14:00:00+08:00',
          end: '2026-12-16T16:00:00+08:00',
          location: '佳里國中 校史室',
          accountEmail: 'b@test.com',
          accountColorKey: 'acct2',
        },
      ],
    },
  };

  const todayBox = makeMockContainer();
  renderTodayView(todayBox, state, {});
  assert.ok(todayBox.innerHTML.includes('六年級畢業旅行(畢旅G6)'));
  assert.ok(todayBox.innerHTML.includes('佳里國中 校史室'));
  assert.ok(!todayBox.innerHTML.includes('`;'), 'todayView must not contain stray backtick-semicolon');

  const calBox = makeMockContainer();
  renderCalendarView(calBox, state, {});
  assert.ok(calBox.innerHTML.includes('六年級畢業旅行(畢旅G6)'));
  assert.ok(!calBox.innerHTML.includes('`;'), 'calendarView must not contain stray backtick-semicolon');
});

test('css/tokens.css uses transition: none !important under prefers-reduced-motion instead of 0.01ms', () => {
  const tokensCss = fs.readFileSync(path.join(ROOT, 'css/tokens.css'), 'utf8');
  assert.ok(!tokensCss.includes('transition-duration: 0.01ms'), '0.01ms transition-duration breaks synchronous auto-fit reflow');
  assert.ok(tokensCss.includes('transition: none !important;'), 'prefers-reduced-motion must use transition: none !important;');
});

test('js/app.js has no top-level let/const declarations after syncPersonalAll() boot call (prevents TDZ)', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
  const lines = appSrc.split(/\r?\n/);
  const bootIdx = lines.findLastIndex((l) => l.trim() === 'syncPersonalAll();');
  assert.ok(bootIdx > 0, 'expected syncPersonalAll(); boot call');
  const afterBoot = lines.slice(bootIdx + 1).filter((l) => /^(let|const)\s+/.test(l));
  assert.deepEqual(afterBoot, [], `Top-level declarations after boot cause TDZ: ${afterBoot.join(', ')}`);
});
