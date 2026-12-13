// FILE: tests/calendar-live.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { getEventLiveState } from '../js/views/calendar.js';

test('overlapping ongoing timed events both return state now with accurate remaining minutes', () => {
  const nowMs = Date.parse('2026-05-12T10:00:00+08:00');

  const evA = {
    id: 'ev-a',
    title: '校務會議',
    isAllDay: false,
    start: '2026-05-12T09:30:00+08:00',
    end: '2026-05-12T10:25:00+08:00'
  };
  const evB = {
    id: 'ev-b',
    title: '家長會談',
    isAllDay: false,
    start: '2026-05-12T09:45:00+08:00',
    end: '2026-05-12T10:12:30+08:00'
  };

  const resA = getEventLiveState(evA, nowMs);
  const resB = getEventLiveState(evB, nowMs);

  assert.deepEqual(resA, { state: 'now', badge: '進行中 剩 25 分鐘' });
  assert.deepEqual(resB, { state: 'now', badge: '進行中 剩 13 分鐘' });
});

test('upcoming event within 10 minutes returns soon while 11 minutes away returns null', () => {
  const nowMs = Date.parse('2026-05-12T10:00:00+08:00');

  const in10Min = {
    id: 'ev-10',
    title: '領域備課',
    isAllDay: false,
    start: '2026-05-12T10:10:00+08:00',
    end: '2026-05-12T11:00:00+08:00'
  };
  const in5Min = {
    id: 'ev-5',
    title: '導師時間',
    isAllDay: false,
    start: '2026-05-12T10:05:00+08:00',
    end: '2026-05-12T10:45:00+08:00'
  };
  const in11Min = {
    id: 'ev-11',
    title: '科任會議',
    isAllDay: false,
    start: '2026-05-12T10:11:00+08:00',
    end: '2026-05-12T11:00:00+08:00'
  };

  assert.deepEqual(getEventLiveState(in10Min, nowMs), { state: 'soon', badge: '10 分鐘後' });
  assert.deepEqual(getEventLiveState(in5Min, nowMs), { state: 'soon', badge: '5 分鐘後' });
  assert.deepEqual(getEventLiveState(in11Min, nowMs), { state: null, badge: '' });
});

test('all-day events always return state null', () => {
  const nowMs = Date.parse('2026-05-12T10:00:00+08:00');

  const allDayDateOnly = {
    id: 'ev-allday-1',
    title: '段考日',
    isAllDay: true,
    start: '2026-05-12',
    end: '2026-05-13'
  };
  const allDayIso = {
    id: 'ev-allday-2',
    title: '校慶活動',
    isAllDay: true,
    start: '2026-05-12T00:00:00+08:00',
    end: '2026-05-13T00:00:00+08:00'
  };

  assert.deepEqual(getEventLiveState(allDayDateOnly, nowMs), { state: null, badge: '' });
  assert.deepEqual(getEventLiveState(allDayIso, nowMs), { state: null, badge: '' });
});
