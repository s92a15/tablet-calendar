/**
 * 智慧自動切頁決策引擎（純函式，支援瀏覽器與 Node 單元測試） (js/auto-focus.js)
 * 規則：
 * 1. 接下來 10 分鐘內有課或上課進行中 ➔ page: 0（個人課表）
 * 2. 接下來 10 分鐘內有活動或活動進行中（排除全天事件）➔ page: 2, calendarMode: 'day'（Google 日曆）
 * 3. 其餘時間 ➔ page: 1（今日總覽）
 */
import {
  DEFAULT_PERIODS,
  DEFAULT_PERIOD_TIMES,
  buildPersonalWeekTimetable,
  formatYmd,
  getLivePeriodStatus,
  getMondayOfWeek,
  parseTimeRangeToMinutes
} from './timetable-engine.js';

export const PAGE_TIMETABLE = 0;
export const PAGE_TODAY = 1;
export const PAGE_CALENDAR = 2;
export const PAGE_TASKS = 3;

const LEAD_MINUTES = 10;

export function computeAutoFocusTarget(
  nowDate,
  teacherName,
  timetableData,
  personalEvents = [],
  hiddenCalendarIds = []
) {
  const lessonMatch = findActiveOrUpcomingLesson(nowDate, teacherName, timetableData);
  const eventMatch = findActiveOrUpcomingEvent(nowDate, personalEvents, hiddenCalendarIds);

  if (lessonMatch && !eventMatch) {
    return { page: PAGE_TIMETABLE, reason: 'lesson', detail: lessonMatch };
  }
  if (eventMatch && !lessonMatch) {
    return {
      page: PAGE_CALENDAR,
      calendarMode: 'day',
      targetYmd: formatYmd(nowDate),
      reason: 'event',
      detail: eventMatch
    };
  }
  if (lessonMatch && eventMatch) {
    // 兩者同時命中：尚未開始且即將開始者優先（時間較近者勝出）；若皆進行中則課表優先
    if (eventMatch.isUpcoming && !lessonMatch.isUpcoming) {
      return {
        page: PAGE_CALENDAR,
        calendarMode: 'day',
        targetYmd: formatYmd(nowDate),
        reason: 'event',
        detail: eventMatch
      };
    }
    if (lessonMatch.isUpcoming && eventMatch.isUpcoming && eventMatch.minutesUntil < lessonMatch.minutesUntil) {
      return {
        page: PAGE_CALENDAR,
        calendarMode: 'day',
        targetYmd: formatYmd(nowDate),
        reason: 'event',
        detail: eventMatch
      };
    }
    return { page: PAGE_TIMETABLE, reason: 'lesson', detail: lessonMatch };
  }

  return { page: PAGE_TODAY, reason: 'idle', detail: null };
}

export function computePetFocusState(
  nowDate,
  teacherName,
  timetableData,
  personalEvents = [],
  hiddenCalendarIds = [],
  opts = {}
) {
  const lessonLeadMinutes = opts.lessonLeadMinutes ?? 15;
  const eventLeadMinutes = opts.eventLeadMinutes ?? 30;
  const hiddenSet = new Set(hiddenCalendarIds || []);

  let lessonFocus = null;
  if (teacherName && timetableData && timetableData.schedule) {
    const live = getLivePeriodStatus(nowDate, teacherName, timetableData);
    if (live.state === 'in_class' && live.lesson) {
      lessonFocus = {
        kind: 'lesson',
        status: 'now',
        period: live.currentPeriod,
        minutesUntil: 0,
        key: `lesson:${formatYmd(nowDate)}:${live.currentPeriod}`,
        lesson: live.lesson
      };
    } else if (
      live.nextTeachingLesson &&
      live.minutesUntilNextTeaching != null &&
      live.minutesUntilNextTeaching <= lessonLeadMinutes
    ) {
      lessonFocus = {
        kind: 'lesson',
        status: 'soon',
        period: live.nextTeachingPeriod,
        minutesUntil: live.minutesUntilNextTeaching,
        key: `lesson:${formatYmd(nowDate)}:${live.nextTeachingPeriod}`,
        lesson: live.nextTeachingLesson
      };
    }
  }

  let eventFocus = null;
  if (Array.isArray(personalEvents) && personalEvents.length > 0) {
    const nowMs = nowDate.getTime();
    const leadMs = Math.max(0, eventLeadMinutes) * 60 * 1000;
    let bestEv = null;

    for (let i = 0; i < personalEvents.length; i++) {
      const ev = personalEvents[i];
      if (!ev || ev.isAllDay || hiddenSet.has(ev.calendarId)) continue;
      const startMs = new Date(ev.start).getTime();
      const endMs = new Date(ev.end).getTime();
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) continue;

      if (nowMs >= startMs - leadMs && nowMs < endMs) {
        const isUpcoming = nowMs < startMs;
        const minutesUntil = isUpcoming ? Math.max(1, Math.ceil((startMs - nowMs) / 60000)) : 0;
        const candidate = {
          kind: 'event',
          status: isUpcoming ? 'soon' : 'now',
          minutesUntil,
          endMs,
          key: `event:${ev.id}`,
          event: ev
        };
        if (
          !bestEv ||
          (candidate.status === 'soon' && bestEv.status !== 'soon') ||
          (candidate.status === 'soon' && bestEv.status === 'soon' && candidate.minutesUntil < bestEv.minutesUntil) ||
          (candidate.status === 'now' && bestEv.status === 'now' && candidate.endMs < bestEv.endMs)
        ) {
          bestEv = candidate;
        }
      }
    }
    eventFocus = bestEv;
  }

  let primary = null;
  if (lessonFocus && !eventFocus) {
    primary = lessonFocus;
  } else if (eventFocus && !lessonFocus) {
    primary = eventFocus;
  } else if (lessonFocus && eventFocus) {
    if (eventFocus.status === 'soon' && lessonFocus.status === 'now' && eventFocus.minutesUntil <= 10) {
      primary = eventFocus;
    } else if (lessonFocus.status === 'soon' && eventFocus.status === 'now' && lessonFocus.minutesUntil <= 10) {
      primary = lessonFocus;
    } else if (lessonFocus.status === 'soon' && eventFocus.status === 'soon') {
      primary = eventFocus.minutesUntil < lessonFocus.minutesUntil ? eventFocus : lessonFocus;
    } else {
      primary = lessonFocus;
    }
  }

  return {
    hasFocusTarget: Boolean(primary),
    hasUrgentEvent: Boolean(primary),
    hasUpcomingLesson: Boolean(lessonFocus),
    focusKind: primary ? primary.kind : null,
    focusStatus: primary ? primary.status : null,
    focusKey: primary ? primary.key : null,
    focusEventId: eventFocus ? eventFocus.event.id : null,
    focusPeriod: lessonFocus ? lessonFocus.period : null,
    minutesUntil: primary ? primary.minutesUntil : null
  };
}

function findActiveOrUpcomingLesson(nowDate, teacherName, timetableData) {
  if (!teacherName || !timetableData || !timetableData.schedule) return null;
  const dow = nowDate.getDay();
  if (dow === 0 || dow === 6) return null;

  const periods = timetableData.periods || DEFAULT_PERIODS;
  const periodTimes = timetableData.periodTimes || DEFAULT_PERIOD_TIMES;
  const weekTable = buildPersonalWeekTimetable(teacherName, getMondayOfWeek(nowDate), timetableData);
  const dayIndex = dow - 1;
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();

  for (let i = 0; i < periods.length; i++) {
    const p = periods[i];
    const range = parseTimeRangeToMinutes(periodTimes[p] || DEFAULT_PERIOD_TIMES[p]);
    if (!range) continue;
    const cell = weekTable.rows[i] && weekTable.rows[i].cells[dayIndex];
    if (!cell || !cell.active || cell.active.length === 0) continue;

    if (nowMinutes >= range.start - LEAD_MINUTES && nowMinutes < range.end) {
      const isUpcoming = nowMinutes < range.start;
      return {
        period: p,
        lesson: cell.active[0],
        isUpcoming,
        minutesUntil: Math.max(0, range.start - nowMinutes)
      };
    }
  }
  return null;
}

function findActiveOrUpcomingEvent(nowDate, personalEvents, hiddenCalendarIds) {
  if (!personalEvents || !personalEvents.length) return null;
  const hiddenSet = new Set(hiddenCalendarIds || []);
  const nowMs = nowDate.getTime();
  const leadMs = LEAD_MINUTES * 60 * 1000;

  let best = null;
  for (let i = 0; i < personalEvents.length; i++) {
    const ev = personalEvents[i];
    if (!ev || ev.isAllDay || ev.isPrimaryAccount === false || hiddenSet.has(ev.calendarId)) continue;
    const startMs = new Date(ev.start).getTime();
    const endMs = new Date(ev.end).getTime();
    if (isNaN(startMs) || isNaN(endMs)) continue;

    if (nowMs >= startMs - leadMs && nowMs < endMs) {
      const isUpcoming = nowMs < startMs;
      const minutesUntil = Math.max(0, Math.ceil((startMs - nowMs) / 60000));
      if (!best || (isUpcoming && (!best.isUpcoming || minutesUntil < best.minutesUntil))) {
        best = { event: ev, isUpcoming, minutesUntil };
      }
    }
  }
  return best;
}
