import test from 'node:test';
import assert from 'node:assert/strict';
import { mapGoogleCalendarEvent, mapGoogleTaskItem } from '../js/api.js';
import { formatYmd } from '../js/timetable-engine.js';

test('mapGoogleCalendarEvent handles all-day and timed events without timezone drift', () => {
  const calMeta = { id: 'primary', name: '個人主日曆', color: '#d95f43' };

  const allDay = mapGoogleCalendarEvent(
    {
      id: 'ev-all',
      summary: '全天校慶',
      start: { date: '2026-12-14' },
      end: { date: '2026-12-15' }
    },
    calMeta
  );
  assert.equal(allDay.isAllDay, true);
  assert.equal(allDay.start.slice(0, 10), '2026-12-14');

  // 清晨 06:30 +08:00 在 UTC 為前一天 22:30Z，使用 formatYmd(new Date(start)) 應維持 2026-12-14
  const earlyMorning = mapGoogleCalendarEvent(
    {
      id: 'ev-early',
      summary: '晨間運動',
      start: { dateTime: '2026-12-14T06:30:00+08:00' },
      end: { dateTime: '2026-12-14T07:15:00+08:00' },
      location: '操場'
    },
    calMeta
  );
  assert.equal(earlyMorning.isAllDay, false);
  assert.equal(formatYmd(new Date(earlyMorning.start)), '2026-12-14');
  assert.equal(earlyMorning.location, '操場');
});

test('mapGoogleTaskItem maps completed and pending tasks', () => {
  const pending = mapGoogleTaskItem({
    id: 't1',
    title: '繳交週報',
    notes: '含調課統計',
    status: 'needsAction',
    due: '2026-12-14T00:00:00.000Z'
  });
  assert.equal(pending.completed, false);
  assert.equal(pending.due, '2026-12-14');

  const done = mapGoogleTaskItem({
    id: 't2',
    title: '完成設定',
    status: 'completed'
  });
  assert.equal(done.completed, true);
  assert.equal(done.due, '');
});
