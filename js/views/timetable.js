/**
 * Page 3: 個人課表（週課表 + 即時節次標示 + 調課同步） (js/views/timetable.js)
 */
import {
  buildPersonalWeekTimetable,
  formatYmd,
  getLivePeriodStatus,
  getMondayOfWeek,
  getSubjectCategoryIndex
} from '../timetable-engine.js';
import { ICONS, escapeHtml, formatPeriodRange12 } from '../ui-helpers.js';

export function renderTimetableView(container, state, actions) {
  const now = state.now || new Date();
  const todayYmd = formatYmd(now);
  const monday = state.ui.timetableMonday || getMondayOfWeek(now);
  const teachers = (state.timetable && state.timetable.teachers) || [];
  const selectedTeacher = state.config.selectedTeacher || '';

  const friday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 4);
  const rangeLabel = `${monday.getMonth() + 1}/${monday.getDate()} – ${friday.getMonth() + 1}/${friday.getDate()}`;

  const live = getLivePeriodStatus(now, selectedTeacher, state.timetable);
  const weekData = buildPersonalWeekTimetable(selectedTeacher, monday, state.timetable);

  container.innerHTML = `
    <div class="tt-shell">
      <header class="view-toolbar">
        <div class="toolbar-left">
          <h2 class="view-heading">個人課表</h2>
          <div class="btn-group">
            <button type="button" class="icon-btn" id="ttPrevWeekBtn" aria-label="上一週">${ICONS.chevronLeft}</button>
            <button type="button" class="btn btn-sm" id="ttThisWeekBtn">本週</button>
            <button type="button" class="icon-btn" id="ttNextWeekBtn" aria-label="下一週">${ICONS.chevronRight}</button>
          </div>
          <span class="range-label tabular">${escapeHtml(rangeLabel)}</span>
        </div>

        <div class="toolbar-right">
          <label for="ttTeacherSelect" class="sr-only">選擇教師</label>
          <select id="ttTeacherSelect" class="select-field">
            <option value="">選擇教師…</option>
            ${teachers.map((t) => `<option value="${escapeHtml(t)}" ${t === selectedTeacher ? 'selected' : ''}>${escapeHtml(t)} 老師</option>`).join('')}
          </select>
          <a href="${escapeHtml(state.config.swapSystemUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm">
            線上調課系統 ${ICONS.external}
          </a>
        </div>
      </header>

      ${!state.timetable ? `
        <div class="card empty-panel">
          <p>尚未連接學校課表 API，請先於右上角「設定」填入學校課表 API 網址與 Token。</p>
          <button type="button" class="btn btn-primary" id="ttOpenSettingsBtn">開啟設定</button>
        </div>
      ` : !selectedTeacher ? `
        <div class="card empty-panel">
          <p>請從右上角下拉選單選擇您的姓名，系統將自動記住並即時標示目前節次與調課內容。</p>
        </div>
      ` : `
        <div class="card tt-grid-wrap">
          <div class="tt-grid" role="table" aria-label="個人週課表">
            <div class="tt-head-cell tt-period-col" role="columnheader">節次</div>
            ${weekData.weekDates.map((d) => `
              <div class="tt-head-cell ${d.dateStr === todayYmd ? 'is-today-col' : ''}" role="columnheader">
                <span class="tt-dow">${escapeHtml(d.dayName)}</span>
                <span class="tt-date tabular">${escapeHtml(d.shortDate)}</span>
              </div>
            `).join('')}

            ${weekData.rows.map((row) => {
              const isLiveRow = live.state === 'in_class' && live.currentPeriod === row.period;
              return `
                <div class="tt-period-cell ${isLiveRow ? 'is-live-row' : ''}" role="rowheader">
                  <span class="tt-period-name">${escapeHtml(row.period)}</span>
                  <span class="tt-period-time tabular">${escapeHtml(formatPeriodRange12(row.timeStr)).replace('–', '<wbr>–')}</span>
                </div>
                ${row.cells.map((cell) => {
                  const isLiveCell = isLiveRow && cell.dateStr === todayYmd;
                  const isLiveTeachingCell = isLiveCell && cell.active.length > 0;
                  const isUpcomingLessonCell =
                    !isLiveRow &&
                    cell.dateStr === todayYmd &&
                    live.nextTeachingPeriod === row.period &&
                    live.minutesUntilNextTeaching != null &&
                    live.minutesUntilNextTeaching <= 15 &&
                    cell.active.length > 0;
                  const cellFocus = isLiveTeachingCell || isUpcomingLessonCell;
                  return `
                    <div class="tt-cell ${cell.dateStr === todayYmd ? 'is-today-col' : ''} ${isLiveCell ? 'is-live-cell' : ''} ${isUpcomingLessonCell ? 'is-upcoming-cell' : ''}" role="cell"${cellFocus ? ' data-pet-focus="lesson" data-pet-priority="1"' : ''}>
                      ${renderTimetableCellContent(cell, cellFocus)}
                    </div>
                  `;
                }).join('')}
              `;
            }).join('')}
          </div>
        </div>
      `}
    </div>
  `;

  container.querySelector('#ttPrevWeekBtn')?.addEventListener('click', () => actions.shiftTimetableWeek(-7));
  container.querySelector('#ttNextWeekBtn')?.addEventListener('click', () => actions.shiftTimetableWeek(7));
  container.querySelector('#ttThisWeekBtn')?.addEventListener('click', () => actions.resetTimetableWeek());
  container.querySelector('#ttOpenSettingsBtn')?.addEventListener('click', () => actions.openSettings());

  container.querySelector('#ttTeacherSelect')?.addEventListener('change', (e) => {
    actions.setTeacher(e.target.value);
  });

  container.querySelectorAll('[data-lesson-json]').forEach((btn) => {
    btn.addEventListener('click', () => {
      try {
        const info = JSON.parse(btn.dataset.lessonJson);
        actions.openLessonDetail(info);
      } catch {}
    });
  });
}

function renderTimetableCellContent(cell, cellFocus = false) {
  if (!cell.active.length && !cell.vacated.length) {
    return '<span class="tt-empty-dash" aria-label="無課"></span>';
  }

  const parts = [];
  cell.active.forEach((lesson) => {
    const cat = getSubjectCategoryIndex(lesson.subject);
    const payload = escapeHtml(JSON.stringify(lesson));
    parts.push(`
      <button type="button" class="tt-lesson cat-bg-${cat} ${lesson.isSwapped ? 'is-swapped' : ''}" data-lesson-json="${payload}"${cellFocus ? ' data-pet-focus="lesson" data-pet-priority="1"' : ''}>
        <div class="tt-lesson-top">
          <span class="tt-subject">${escapeHtml(lesson.subject)}</span>
          ${lesson.isSwapped ? `<span class="swap-tag">${ICONS.swap} 調</span>` : ''}
        </div>
        <div class="tt-class">${escapeHtml(lesson.className)}</div>
      </button>
    `);
  });

  cell.vacated.forEach((vac) => {
    const payload = escapeHtml(JSON.stringify({ ...vac, isVacated: true }));
    parts.push(`
      <button type="button" class="tt-vacated" data-lesson-json="${payload}">
        <span class="tt-vacated-subj">${escapeHtml(vac.origSubject)} (${escapeHtml(vac.className)})</span>
        <span class="tt-vacated-tag">已調出</span>
      </button>
    `);
  });

  return parts.join('');
}
