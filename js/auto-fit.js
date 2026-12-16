// FILE: js/auto-fit.js
/**
 * 全站內容感知自適應最大字體引擎 (js/auto-fit.js)
 * 在「完整顯示全部內容、零裁切、零溢位」前提下，自動將字體放到最大。
 */

let rafId = 0;

function binarySearchScale(fitsFn, applyFn, min, max, steps = 7) {
  applyFn(max);
  if (fitsFn()) return max;

  applyFn(min);
  if (!fitsFn()) return min;

  let lo = min;
  let hi = max;
  for (let i = 0; i < steps; i++) {
    const mid = (lo + hi) / 2;
    applyFn(mid);
    if (fitsFn()) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  applyFn(lo);
  return lo;
}

function fitTodayPage() {
  const liveCard = document.querySelector('#pageToday .live-card');
  if (liveCard && liveCard.clientHeight > 0) {
    binarySearchScale(
      () => liveCard.scrollHeight <= liveCard.clientHeight + 1 && liveCard.scrollWidth <= liveCard.clientWidth + 1,
      (v) => liveCard.style.setProperty('--live-scale', v.toFixed(3)),
      0.68,
      2.1
    );
  }

  ['.today-events-card .panel-body', '.today-tasks-card .panel-body'].forEach((sel) => {
    const body = document.querySelector(`#pageToday ${sel}`);
    if (!body || body.clientHeight <= 0) return;
    binarySearchScale(
      () => body.scrollHeight <= body.clientHeight + 1 && body.scrollWidth <= body.clientWidth + 1,
      (v) => body.style.setProperty('--panel-scale', v.toFixed(3)),
      0.62,
      1.85,
      9
    );
  });
}

function fitCalendarPage() {
  const dayTimeline = document.querySelector('#pageCalendar .day-timeline');
  if (dayTimeline && dayTimeline.clientHeight > 0) {
    binarySearchScale(
      () => dayTimeline.scrollHeight <= dayTimeline.clientHeight + 1,
      (v) => dayTimeline.style.setProperty('--day-scale', v.toFixed(3)),
      0.85,
      2.3
    );
  }

  const monthCells = document.querySelectorAll('#pageCalendar .month-cell');
  if (monthCells.length) {
    const maxFont = Math.min(20, Math.max(13, window.innerHeight * 0.026));
    monthCells.forEach((cell) => {
      const eventsBox = cell.querySelector('.month-cell-events');
      const pills = Array.from(cell.querySelectorAll('.month-pill'));
      if (!eventsBox || !pills.length) return;

      const availH = eventsBox.clientHeight;
      const availW = eventsBox.clientWidth;
      if (availH <= 0 || availW <= 0) return;

      binarySearchScale(
        () => {
          const parsedGap = parseFloat(getComputedStyle(eventsBox).rowGap);
          const gap = Number.isFinite(parsedGap) ? parsedGap : 1;
          const totalH = pills.reduce(
            (sum, el, i) => sum + el.getBoundingClientRect().height + (i > 0 ? gap : 0),
            0
          );
          const boxRect = eventsBox.getBoundingClientRect();
          const lastRect = pills[pills.length - 1].getBoundingClientRect();
          return (
            totalH <= availH + 0.5 &&
            lastRect.bottom <= boxRect.bottom + 0.5 &&
            eventsBox.scrollHeight <= availH + 1 &&
            eventsBox.scrollWidth <= eventsBox.clientWidth + 1
          );
        },
        (v) => {
          cell.style.setProperty('--cell-font', `${v.toFixed(2)}px`);
          cell.style.setProperty('--cell-gap', v < 11 ? '1px' : '2px');
          cell.style.setProperty('--cell-pad-y', v < 10 ? '0px' : (v < 14 ? '1px' : '2px'));
          cell.style.setProperty('--cell-pad-x', v < 9.5 ? '3px' : '4px');
          cell.style.setProperty('--cell-lh', v < 9.5 ? '1.05' : (v < 12 ? '1.12' : '1.18'));
        },
        5.5,
        maxFont,
        10
      );
    });
  }

  const weekGrid = document.querySelector('#pageCalendar .week-grid-7');
  if (weekGrid && weekGrid.clientHeight > 0) {
    const cols = Array.from(weekGrid.querySelectorAll('.week-col-body'));
    if (cols.length) {
      binarySearchScale(
        () => cols.every((c) => c.scrollHeight <= c.clientHeight + 1),
        (v) => weekGrid.style.setProperty('--week-scale', v.toFixed(3)),
        0.8,
        1.65
      );
    }
  }
}

function fitTimetablePage() {
  const ttGrid = document.querySelector('#pageTimetable .tt-grid');
  if (!ttGrid || ttGrid.clientHeight <= 0) return;

  const lessonCells = Array.from(ttGrid.querySelectorAll('.tt-cell'));
  if (lessonCells.length) {
    binarySearchScale(
      () => lessonCells.every((c) => c.scrollHeight <= c.clientHeight + 1 && c.scrollWidth <= c.clientWidth + 1),
      (v) => ttGrid.style.setProperty('--tt-scale', v.toFixed(3)),
      0.8,
      2.0
    );
  }
}

function fitTasksPage() {
  const list = document.querySelector('#pageTasks .tasks-grid-list');
  if (!list || list.clientHeight <= 0) return;
  binarySearchScale(
    () => list.scrollHeight <= list.clientHeight + 1,
    (v) => list.style.setProperty('--tasks-scale', v.toFixed(3)),
    0.85,
    2.1
  );
}

export function fitDetailDialog() {
  const dialog = document.getElementById('detailDialog');
  if (!dialog || !dialog.open) return;
  const body = dialog.querySelector('.dialog-body');
  if (!body || body.clientHeight <= 0) return;
  binarySearchScale(
    () => body.scrollHeight <= body.clientHeight + 1,
    (v) => dialog.style.setProperty('--detail-scale', v.toFixed(3)),
    0.9,
    1.85
  );
}

export function fitAllPagesNow() {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  fitTodayPage();
  fitCalendarPage();
  fitTimetablePage();
  fitTasksPage();
}

export function fitAllPages() {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(() => {
    rafId = 0;
    fitAllPagesNow();
  });
}