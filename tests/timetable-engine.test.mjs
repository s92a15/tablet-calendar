import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPersonalWeekTimetable,
  getLivePeriodStatus,
  resolveEffectiveSlot
} from '../js/timetable-engine.js';

const mockTimetable = {
  classes: ['一甲', '二甲'],
  periods: ['第1節', '第2節', '第3節'],
  days: ['星期一', '星期二', '星期三', '星期四', '星期五'],
  periodTimes: {
    '第1節': '08:40-09:20',
    '第2節': '09:30-10:10',
    '第3節': '10:30-11:10'
  },
  schedule: {
    '星期一_第1節_一甲': { subject: '國語', teacher: '王小明' },
    '星期一_第2節_一甲': { subject: '數學', teacher: '李大華' },
    '星期一_第3節_二甲': { subject: '自然', teacher: '王小明' }
  },
  activeSlotHistoryMap: {
    // 兩節互調：一甲第1節與第2節互調
    '2026-12-14_第1節_一甲': [
      {
        groupId: 'GRP-1',
        swapType: '兩節互調',
        newSubject: '數學',
        newTeacher: '李大華',
        note: '研習調課'
      }
    ],
    '2026-12-14_第2節_一甲': [
      {
        groupId: 'GRP-1',
        swapType: '兩節互調',
        newSubject: '國語',
        newTeacher: '王小明',
        note: '研習調課'
      },
      // 二次層疊調課覆蓋
      {
        groupId: 'GRP-2',
        swapType: '代課',
        newSubject: '英語',
        newTeacher: '張美玲',
        note: '臨時公假'
      }
    ]
  }
};

test('resolveEffectiveSlot resolves base and stacked swaps', () => {
  const base = resolveEffectiveSlot('2026-12-14', '星期一', '第3節', '二甲', mockTimetable.activeSlotHistoryMap, mockTimetable.schedule);
  assert.equal(base.subject, '自然');
  assert.equal(base.teacher, '王小明');
  assert.equal(base.isSwapped, false);

  const swapped1 = resolveEffectiveSlot('2026-12-14', '星期一', '第1節', '一甲', mockTimetable.activeSlotHistoryMap, mockTimetable.schedule);
  assert.equal(swapped1.subject, '數學');
  assert.equal(swapped1.teacher, '李大華');
  assert.equal(swapped1.isSwapped, true);

  const stacked = resolveEffectiveSlot('2026-12-14', '星期一', '第2節', '一甲', mockTimetable.activeSlotHistoryMap, mockTimetable.schedule);
  assert.equal(stacked.subject, '英語');
  assert.equal(stacked.teacher, '張美玲');
  assert.equal(stacked.baseTeacher, '李大華');
});

test('buildPersonalWeekTimetable tracks active and vacated lessons', () => {
  const monday = new Date(2026, 11, 14); // 2026-12-14 (Mon)
  const wang = buildPersonalWeekTimetable('王小明', monday, mockTimetable);
  // 第1節一甲原本是王小明，被調出給李大華
  assert.equal(wang.rows[0].cells[0].active.length, 0);
  assert.equal(wang.rows[0].cells[0].vacated.length, 1);
  assert.equal(wang.rows[0].cells[0].vacated[0].origSubject, '國語');

  // 第3節二甲仍是王小明
  assert.equal(wang.rows[2].cells[0].active.length, 1);
  assert.equal(wang.rows[2].cells[0].active[0].subject, '自然');

  // 李大華第1節一甲調入數學
  const lee = buildPersonalWeekTimetable('李大華', monday, mockTimetable);
  assert.equal(lee.rows[0].cells[0].active.length, 1);
  assert.equal(lee.rows[0].cells[0].active[0].isSwapped, true);
  assert.equal(lee.rows[0].cells[0].active[0].subject, '數學');
});

test('getLivePeriodStatus handles in_class, break, after_school, and weekend', () => {
  const inClass = getLivePeriodStatus(new Date(2026, 11, 14, 9, 0, 0), '李大華', mockTimetable);
  assert.equal(inClass.state, 'in_class');
  assert.equal(inClass.currentPeriod, '第1節');
  assert.equal(inClass.lesson.subject, '數學');
  assert.equal(inClass.remainingMinutes, 20);

  const onBreak = getLivePeriodStatus(new Date(2026, 11, 14, 9, 25, 0), '王小明', mockTimetable);
  assert.equal(onBreak.state, 'break');
  assert.equal(onBreak.minutesUntilNext, 5);
  assert.equal(onBreak.nextTeachingPeriod, '第3節');
  assert.equal(onBreak.nextTeachingLesson.className, '二甲');
  assert.equal(onBreak.nextTeachingLesson.subject, '自然');
  assert.equal(onBreak.minutesUntilNextTeaching, 65);

  const afterSchool = getLivePeriodStatus(new Date(2026, 11, 14, 16, 30, 0), '王小明', mockTimetable);
  assert.equal(afterSchool.state, 'after_school');

  const weekend = getLivePeriodStatus(new Date(2026, 11, 13, 10, 0, 0), '王小明', mockTimetable);
  assert.equal(weekend.state, 'weekend');
});
