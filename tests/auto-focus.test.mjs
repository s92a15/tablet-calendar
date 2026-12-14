import test from 'node:test';
import assert from 'node:assert/strict';
import { computeAutoFocusTarget } from '../js/auto-focus.js';

const mockTimetable = {
  classes: ['一甲'],
  periods: ['第1節', '第2節'],
  days: ['星期一', '星期二', '星期三', '星期四', '星期五'],
  periodTimes: {
    '第1節': '08:40-09:20',
    '第2節': '09:30-10:10'
  },
  schedule: {
    '星期一_第1節_一甲': { subject: '國語', teacher: '王小明' },
    '星期一_第2節_一甲': { subject: '數學', teacher: '李大華' }
  },
  activeSlotHistoryMap: {
    // 2026-12-14 第1節調出、第2節調入給王小明
    '2026-12-14_第1節_一甲': [
      { groupId: 'G1', newSubject: '數學', newTeacher: '李大華' }
    ],
    '2026-12-14_第2節_一甲': [
      { groupId: 'G1', newSubject: '國語', newTeacher: '王小明' }
    ]
  }
};

const mockEvents = [
  {
    id: 'ev-allday',
    calendarId: 'holiday',
    title: '全天校慶',
    start: '2026-12-14T00:00:00',
    end: '2026-12-15T00:00:00',
    isAllDay: true
  },
  {
    id: 'ev-meeting',
    calendarId: 'primary',
    title: '行政會議',
    start: '2026-12-14T14:00:00',
    end: '2026-12-14T15:00:00',
    isAllDay: false
  }
];

test('computeAutoFocusTarget switches 10 min before swapped-in lesson and ignores vacated lesson', () => {
  // 08:30 (原本第1節前10分，但已調出) -> 應維持主頁 1
  const vacated = computeAutoFocusTarget(new Date(2026, 11, 14, 8, 30, 0), '王小明', mockTimetable, []);
  assert.equal(vacated.page, 1);

  // 09:18 (調入的第2節 09:30 前 12 分鐘) -> 尚未到 10 分鐘，維持主頁 1
  const tooEarly = computeAutoFocusTarget(new Date(2026, 11, 14, 9, 18, 0), '王小明', mockTimetable, []);
  assert.equal(tooEarly.page, 1);

  // 09:20 (調入的第2節 09:30 前 10 分鐘) -> 自動切至課表 page 0
  const before10 = computeAutoFocusTarget(new Date(2026, 11, 14, 9, 20, 0), '王小明', mockTimetable, []);
  assert.equal(before10.page, 0);

  // 09:45 (上課進行中) -> 維持課表 page 0
  const inClass = computeAutoFocusTarget(new Date(2026, 11, 14, 9, 45, 0), '王小明', mockTimetable, []);
  assert.equal(inClass.page, 0);
});

test('computeAutoFocusTarget switches to calendar day view 10 min before timed event and ignores all-day', () => {
  // 11:00 無課、僅有全天事件 -> 維持主頁 1
  const allDayOnly = computeAutoFocusTarget(new Date(2026, 11, 14, 11, 0, 0), '王小明', mockTimetable, mockEvents);
  assert.equal(allDayOnly.page, 1);

  // 13:50 (14:00 行政會議前 10 分鐘) -> 自動切至行事曆日檢視 page 2
  const beforeEvent = computeAutoFocusTarget(new Date(2026, 11, 14, 13, 50, 0), '王小明', mockTimetable, mockEvents);
  assert.equal(beforeEvent.page, 2);
  assert.equal(beforeEvent.calendarMode, 'day');

  // 14:30 (行政會議進行中) -> 維持行事曆日檢視 page 2
  const duringEvent = computeAutoFocusTarget(new Date(2026, 11, 14, 14, 30, 0), '王小明', mockTimetable, mockEvents);
  assert.equal(duringEvent.page, 2);
  assert.equal(duringEvent.calendarMode, 'day');

  // 15:05 (會議結束、無課) -> 自動回到主頁 1
  const afterEvent = computeAutoFocusTarget(new Date(2026, 11, 14, 15, 5, 0), '王小明', mockTimetable, mockEvents);
  assert.equal(afterEvent.page, 1);
});
