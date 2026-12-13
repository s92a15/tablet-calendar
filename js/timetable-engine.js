/**
 * 個人課表與層疊調課解析引擎（純函式，支援瀏覽器 ES Module 與 Node 單元測試）
 */

export const DEFAULT_DAYS = ['星期一', '星期二', '星期三', '星期四', '星期五'];
export const DEFAULT_PERIODS = ['第1節', '第2節', '第3節', '第4節', '第5節', '第6節', '第7節'];
export const DEFAULT_CLASSES = ['一甲', '二甲', '三甲', '四甲', '五甲', '六甲'];

export const DEFAULT_PERIOD_TIMES = {
  '第1節': '08:40-09:20',
  '第2節': '09:30-10:10',
  '第3節': '10:30-11:10',
  '第4節': '11:20-12:00',
  '第5節': '13:30-14:10',
  '第6節': '14:30-15:10',
  '第7節': '15:20-16:00'
};

export function normCourseVal(val) {
  if (val === null || val === undefined) return '';
  const s = String(val).trim();
  if (!s || s === '－' || s === '無' || s === '無課' || s === '無課堂' || s === '未排課' || s === '未排科目') {
    return '';
  }
  return s;
}

export function formatYmd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMondayOfWeek(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dow = d.getDay(); // 0=Sun, 1=Mon...
  const diff = dow === 0 ? -6 : 1 - dow;
  d.setDate(d.getDate() + diff);
  return d;
}

export function getWeekdayName(date) {
  const names = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  return names[date.getDay()] || '';
}

export function parseTimeRangeToMinutes(rangeStr) {
  const m = String(rangeStr || '').match(/^(\d{1,2}):(\d{2})\s*[-~～]\s*(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const start = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  const end = parseInt(m[3], 10) * 60 + parseInt(m[4], 10);
  return { start, end, startStr: `${m[1].padStart(2, '0')}:${m[2]}`, endStr: `${m[3].padStart(2, '0')}:${m[4]}` };
}

/**
 * 依指定日期、星期、節次、班級解析有效課程（完全對齊線上調課系統/Code.js resolveEffectiveSlotCourse_）
 */
export function resolveEffectiveSlot(dateStr, dayName, period, className, activeSlotHistoryMap, scheduleMap) {
  const swapKey = `${dateStr}_${period}_${className}`;
  const hist = activeSlotHistoryMap ? activeSlotHistoryMap[swapKey] : null;
  const matched = hist && hist.length ? hist[hist.length - 1] : null;
  const baseInfo = (scheduleMap && scheduleMap[`${dayName}_${period}_${className}`]) || { subject: '', teacher: '' };

  if (matched) {
    return {
      subject: normCourseVal(matched.newSubject),
      teacher: normCourseVal(matched.newTeacher),
      isSwapped: true,
      baseSubject: normCourseVal(baseInfo.subject),
      baseTeacher: normCourseVal(baseInfo.teacher),
      swapInfo: matched
    };
  }

  return {
    subject: normCourseVal(baseInfo.subject),
    teacher: normCourseVal(baseInfo.teacher),
    isSwapped: false,
    baseSubject: normCourseVal(baseInfo.subject),
    baseTeacher: normCourseVal(baseInfo.teacher),
    swapInfo: null
  };
}

/**
 * 建立單一教師在指定週（週一至週五）的個人課表矩陣
 */
export function buildPersonalWeekTimetable(teacherName, weekMondayDate, timetableData) {
  const targetTeacher = normCourseVal(teacherName);
  const days = (timetableData && timetableData.days) || DEFAULT_DAYS;
  const periods = (timetableData && timetableData.periods) || DEFAULT_PERIODS;
  const classes = (timetableData && timetableData.classes) || DEFAULT_CLASSES;
  const scheduleMap = (timetableData && timetableData.schedule) || {};
  const activeHistory = (timetableData && timetableData.activeSlotHistoryMap) || {};
  const periodTimes = (timetableData && timetableData.periodTimes) || DEFAULT_PERIOD_TIMES;

  const weekDates = days.map((dayName, idx) => {
    const dt = new Date(weekMondayDate.getFullYear(), weekMondayDate.getMonth(), weekMondayDate.getDate() + idx);
    return {
      dayName,
      dateStr: formatYmd(dt),
      shortDate: `${dt.getMonth() + 1}/${dt.getDate()}`,
      dateObj: dt
    };
  });

  const rows = periods.map((period) => {
    const timeStr = periodTimes[period] || DEFAULT_PERIOD_TIMES[period] || '';
    const cells = weekDates.map((dInfo) => {
      const activeLessons = [];
      const vacatedLessons = [];

      if (targetTeacher) {
        for (let c = 0; c < classes.length; c++) {
          const cls = classes[c];
          const eff = resolveEffectiveSlot(
            dInfo.dateStr,
            dInfo.dayName,
            period,
            cls,
            activeHistory,
            scheduleMap
          );

          if (eff.teacher === targetTeacher && eff.subject) {
            activeLessons.push({
              className: cls,
              subject: eff.subject,
              teacher: eff.teacher,
              isSwapped: eff.isSwapped,
              baseSubject: eff.baseSubject,
              baseTeacher: eff.baseTeacher,
              swapInfo: eff.swapInfo,
              dateStr: dInfo.dateStr,
              dayName: dInfo.dayName,
              period,
              timeStr
            });
          } else if (eff.isSwapped && eff.baseTeacher === targetTeacher && eff.baseSubject) {
            vacatedLessons.push({
              className: cls,
              origSubject: eff.baseSubject,
              newSubject: eff.subject,
              newTeacher: eff.teacher,
              swapInfo: eff.swapInfo,
              dateStr: dInfo.dateStr,
              dayName: dInfo.dayName,
              period,
              timeStr
            });
          }
        }
      }

      return {
        dateStr: dInfo.dateStr,
        dayName: dInfo.dayName,
        period,
        timeStr,
        active: activeLessons,
        vacated: vacatedLessons
      };
    });

    return {
      period,
      timeStr,
      cells
    };
  });

  return {
    teacher: targetTeacher,
    weekDates,
    rows
  };
}

/**
 * 依據現在時間計算即時節次狀態（進行中 / 下課中 / 放學 / 課前 / 週末）
 */
export function getLivePeriodStatus(nowDate, teacherName, timetableData) {
  const dow = nowDate.getDay();
  if (dow === 0 || dow === 6) {
    return { state: 'weekend', label: '週末休假中', currentPeriod: null, nextPeriod: null, lesson: null, nextLesson: null };
  }

  const periods = (timetableData && timetableData.periods) || DEFAULT_PERIODS;
  const periodTimes = (timetableData && timetableData.periodTimes) || DEFAULT_PERIOD_TIMES;
  const monday = getMondayOfWeek(nowDate);
  const weekTable = buildPersonalWeekTimetable(teacherName, monday, timetableData);
  const dayIndex = dow - 1; // 0=Mon..4=Fri
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();
  const nowSecondsTotal = nowMinutes * 60 + nowDate.getSeconds();

  const parsedSlots = periods.map((p, idx) => {
    const range = parseTimeRangeToMinutes(periodTimes[p] || DEFAULT_PERIOD_TIMES[p]);
    const cell = weekTable.rows[idx] ? weekTable.rows[idx].cells[dayIndex] : null;
    return {
      period: p,
      timeStr: periodTimes[p] || DEFAULT_PERIOD_TIMES[p] || '',
      range,
      cell
    };
  }).filter((s) => s.range !== null);

  if (!parsedSlots.length) {
    return { state: 'after_school', label: '無節次設定', currentPeriod: null, nextPeriod: null, lesson: null, nextLesson: null };
  }

  // 檢查是否正在某節課中
  for (let i = 0; i < parsedSlots.length; i++) {
    const slot = parsedSlots[i];
    if (nowMinutes >= slot.range.start && nowMinutes < slot.range.end) {
      const totalSec = (slot.range.end - slot.range.start) * 60;
      const elapsedSec = Math.max(0, nowSecondsTotal - slot.range.start * 60);
      const remainingMinutes = Math.max(1, Math.ceil((slot.range.end * 60 - nowSecondsTotal) / 60));
      const progressRatio = Math.min(1, Math.max(0, elapsedSec / totalSec));
      const nextSlot = findNextTeachingOrSlot(parsedSlots, i + 1);
      const nextTeaching = findNextTeachingSlot(parsedSlots, i + 1);
      return {
        state: 'in_class',
        label: '上課中',
        currentPeriod: slot.period,
        timeStr: slot.timeStr,
        remainingMinutes,
        progressRatio,
        lesson: slot.cell && slot.cell.active.length ? slot.cell.active[0] : null,
        vacated: slot.cell && slot.cell.vacated.length ? slot.cell.vacated[0] : null,
        nextPeriod: nextSlot ? nextSlot.period : null,
        nextTimeStr: nextSlot ? nextSlot.timeStr : null,
        nextLesson: nextSlot && nextSlot.cell && nextSlot.cell.active.length ? nextSlot.cell.active[0] : null,
        nextTeachingPeriod: nextTeaching ? nextTeaching.period : null,
        nextTeachingTimeStr: nextTeaching ? nextTeaching.timeStr : null,
        nextTeachingLesson: nextTeaching ? nextTeaching.cell.active[0] : null,
        minutesUntilNextTeaching: nextTeaching ? Math.max(1, nextTeaching.range.start - nowMinutes) : null
      };
    }
  }

  // 課前
  if (nowMinutes < parsedSlots[0].range.start) {
    const firstTeaching = findNextTeachingOrSlot(parsedSlots, 0) || parsedSlots[0];
    const nextTeaching = findNextTeachingSlot(parsedSlots, 0);
    const minsUntil = firstTeaching.range.start - nowMinutes;
    return {
      state: 'before_school',
      label: '早自習／課前準備',
      minutesUntilNext: minsUntil,
      currentPeriod: null,
      lesson: null,
      nextPeriod: firstTeaching.period,
      nextTimeStr: firstTeaching.timeStr,
      nextLesson: firstTeaching.cell && firstTeaching.cell.active.length ? firstTeaching.cell.active[0] : null,
      nextTeachingPeriod: nextTeaching ? nextTeaching.period : null,
      nextTeachingTimeStr: nextTeaching ? nextTeaching.timeStr : null,
      nextTeachingLesson: nextTeaching ? nextTeaching.cell.active[0] : null,
      minutesUntilNextTeaching: nextTeaching ? Math.max(1, nextTeaching.range.start - nowMinutes) : null
    };
  }

  // 下課時間
  for (let i = 0; i < parsedSlots.length - 1; i++) {
    const cur = parsedSlots[i];
    const nxt = parsedSlots[i + 1];
    if (nowMinutes >= cur.range.end && nowMinutes < nxt.range.start) {
      const minsUntil = nxt.range.start - nowMinutes;
      const nextTeaching = findNextTeachingSlot(parsedSlots, i + 1);
      return {
        state: 'break',
        label: '下課休息',
        minutesUntilNext: minsUntil,
        currentPeriod: null,
        lesson: null,
        nextPeriod: nxt.period,
        nextTimeStr: nxt.timeStr,
        nextLesson: nxt.cell && nxt.cell.active.length ? nxt.cell.active[0] : null,
        nextTeachingPeriod: nextTeaching ? nextTeaching.period : null,
        nextTeachingTimeStr: nextTeaching ? nextTeaching.timeStr : null,
        nextTeachingLesson: nextTeaching ? nextTeaching.cell.active[0] : null,
        minutesUntilNextTeaching: nextTeaching ? Math.max(1, nextTeaching.range.start - nowMinutes) : null
      };
    }
  }

  // 放學後
  return {
    state: 'after_school',
    label: '今日課程已結束',
    currentPeriod: null,
    lesson: null,
    nextPeriod: null,
    nextLesson: null
  };
}

function findNextTeachingSlot(slots, startIdx) {
  for (let i = startIdx; i < slots.length; i++) {
    if (slots[i].cell && slots[i].cell.active.length > 0) {
      return slots[i];
    }
  }
  return null;
}

function findNextTeachingOrSlot(slots, startIdx) {
  for (let i = startIdx; i < slots.length; i++) {
    if (slots[i].cell && slots[i].cell.active.length > 0) {
      return slots[i];
    }
  }
  return slots[startIdx] || null;
}

/**
 * 穩定雜湊映射科目名稱至 6 組語意色票 (--cat-1 ~ --cat-6)
 */
export function getSubjectCategoryIndex(subject) {
  const s = normCourseVal(subject);
  if (!s) return 1;
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = ((hash << 5) - hash + s.charCodeAt(i)) | 0;
  }
  return (Math.abs(hash) % 6) + 1;
}
