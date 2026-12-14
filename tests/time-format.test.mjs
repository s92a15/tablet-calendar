import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatClock12Parts,
  formatPeriodRange12,
  formatTime12,
  formatTimeRange12
} from '../js/ui-helpers.js';

test('formatClock12Parts handles midnight, morning, noon, afternoon, and 23:59', () => {
  assert.deepEqual(formatClock12Parts(new Date(2026, 11, 14, 0, 5, 9)), {
    period: '上午',
    hour: '12',
    minute: '05',
    second: '09'
  });
  assert.deepEqual(formatClock12Parts(new Date(2026, 11, 14, 8, 40, 0)), {
    period: '上午',
    hour: '8',
    minute: '40',
    second: '00'
  });
  assert.deepEqual(formatClock12Parts(new Date(2026, 11, 14, 12, 0, 30)), {
    period: '下午',
    hour: '12',
    minute: '00',
    second: '30'
  });
  assert.deepEqual(formatClock12Parts(new Date(2026, 11, 14, 13, 30, 45)), {
    period: '下午',
    hour: '1',
    minute: '30',
    second: '45'
  });
  assert.deepEqual(formatClock12Parts(new Date(2026, 11, 14, 23, 59, 59)), {
    period: '下午',
    hour: '11',
    minute: '59',
    second: '59'
  });
});

test('formatTime12 formats Date, ISO, HH:MM, and returns empty string on invalid input', () => {
  assert.equal(formatTime12('00:00'), '上午 12:00');
  assert.equal(formatTime12('08:40'), '上午 8:40');
  assert.equal(formatTime12('12:00'), '下午 12:00');
  assert.equal(formatTime12('13:30'), '下午 1:30');
  assert.equal(formatTime12(new Date(2026, 11, 14, 23, 59, 0)), '下午 11:59');
  assert.equal(formatTime12('invalid'), '');
  assert.equal(formatTime12(null), '');
});

test('formatTimeRange12 and formatPeriodRange12 omit duplicate period and keep crossing period', () => {
  assert.equal(formatTimeRange12('13:30', '14:10'), '下午 1:30–2:10');
  assert.equal(formatTimeRange12('11:20', '12:00'), '上午 11:20–下午 12:00');
  assert.equal(formatPeriodRange12('08:40-09:20'), '上午 8:40–9:20');
  assert.equal(formatPeriodRange12('11:20-12:00'), '上午 11:20–下午 12:00');
  assert.equal(formatPeriodRange12('13:30-14:10'), '下午 1:30–2:10');
  assert.equal(formatPeriodRange12('自訂文字'), '自訂文字');
});
