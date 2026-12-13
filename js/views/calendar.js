/**
 * Page 2: Google 日曆（月檢視 + 週檢視 + 多日曆篩選） (js/views/calendar.js)
 */
import { formatYmd, getMondayOfWeek, getWeekdayName } from '../timetable-engine.js';
import { ICONS, escapeHtml } from '../ui-helpers.js';

export function renderCalendarView(container, state, actions) {
  const viewMode = state.ui.calendarMode || 'month';
  const cursor = state.ui.calendarCursor || new Date();
  const selectedYmd = state.ui.calendarSelectedYmd || formatYmd(state.now || new Date());
  const todayYmd = formatYmd(state.now || new Date());
  const hiddenSet = new Set(state.config.hiddenCalendarIds || []);

  const visibleEvents = (state.personal.events || []).filter((ev) => !hiddenSet.has(ev.calendarId));

  const titleLabel = viewMode === 'month'
    ? `${cursor.getFullYear()} 年 ${cursor.getMonth() + 1} 月`
    : viewMode === 'week'
      ? formatWeekRangeLabel(getMondayOfWeek(cursor))
      : `${cursor.getFullYear()} 年 ${cursor.getMonth() + 1} 月 ${cursor.getDate()} 日 ${getWeekdayName(cursor)}`;

  container.innerHTML = `
    <div class="cal-shell">
      <header class="view-toolbar">
        <div class="toolbar-left">
          <h2 class="view-heading">${escapeHtml(titleLabel)}</h2>
          <div class="btn-group">
            <button type="button" class="icon-btn" id="calPrevBtn" aria-label="上一區間">${ICONS.chevronLeft}</button>
            <button type="button" class="btn btn-sm" id="calTodayBtn">今天</button>
            <button type="button" class="icon-btn" id="calNextBtn" aria-label="下一區間">${ICONS.chevronRight}</button>
          </div>
        </div>

        <div class="toolbar-right">
          <div class="cal-filter-row" aria-label="日曆篩選">
            ${(state.personal.calendars || []).map((cal) => {
              const active = !hiddenSet.has(cal.id);
              return `
                <button type="button" class="cal-chip ${active ? 'is-on' : ''}" data-cal-toggle="${escapeHtml(cal.id)}">
                  <span class="cal-chip-dot" style="background-color: ${escapeHtml(cal.color || 'var(--color-accent)')}"></span>
                  <span>${escapeHtml(cal.name)}</span>
                </button>
              `;
            }).join('')}
          </div>
          <div class="segmented" role="group" aria-label="檢視切換">
            <button type="button" class="seg-btn ${viewMode === 'month' ? 'is-active' : ''}" data-cal-mode="month">月</button>
            <button type="button" class="seg-btn ${viewMode === 'week' ? 'is-active' : ''}" data-cal-mode="week">週</button>
            <button type="button" class="seg-btn ${viewMode === 'day' ? 'is-active' : ''}" data-cal-mode="day">日</button>
          </div>
        </div>
      </header>

      <div class="cal-body">
        ${viewMode === 'month'
          ? renderMonthLayout(cursor, todayYmd, selectedYmd, visibleEvents)
          : viewMode === 'week'
            ? renderWeekLayout(cursor, todayYmd, visibleEvents)
            : renderDayLayout(cursor, visibleEvents, state.now || new Date())}
      </div>
    </div>
  `;

  container.querySelector('#calPrevBtn')?.addEventListener('click', () => actions.shiftCalendar(-1));
  container.querySelector('#calNextBtn')?.addEventListener('click', () => actions.shiftCalendar(1));
  container.querySelector('#calTodayBtn')?.addEventListener('click', () => actions.resetCalendarToday());

  container.querySelectorAll('[data-cal-mode]').forEach((btn) => {
    btn.addEventListener('click', () => actions.setCalendarMode(btn.dataset.calMode));
  });

  container.querySelectorAll('[data-cal-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => actions.toggleCalendarVisibility(btn.dataset.calToggle));
  });

  container.querySelectorAll('[data-select-ymd]').forEach((cell) => {
    cell.addEventListener('click', () => {
      const ymd = cell.dataset.selectYmd;
      actions.selectCalendarDate(ymd);
      actions.openDayEventsDialog(ymd, getEventsForDay(visibleEvents, ymd));
    });
  });

  container.querySelectorAll('[data-event-id]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const ev = visibleEvents.find((item) => item.id === el.dataset.eventId);
      if (ev) actions.openEventDetail(ev);
    });
  });
}

function renderMonthLayout(cursor, todayYmd, selectedYmd, events) {
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDay = new Date(year, month, 1);
  const startOffset = firstDay.getDay(); // 0=Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const rowCount = startOffset + daysInMonth <= 35 ? 5 : 6;
  const totalCells = rowCount * 7;
  const gridStart = new Date(year, month, 1 - startOffset);

  const cells = [];
  for (let i = 0; i < totalCells; i++) {
    const dt = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    const ymd = formatYmd(dt);
    const dayEvents = getEventsForDay(events, ymd);
    const isOtherMonth = dt.getMonth() !== month;
    const isToday = ymd === todayYmd;
    const isSelected = ymd === selectedYmd;

    const maxShow = dayEvents.length <= 2 ? 2 : 2;
    const extraCount = dayEvents.length > maxShow ? dayEvents.length - maxShow : 0;
    const densityCls = dayEvents.length === 1 ? 'is-single' : (dayEvents.length >= 2 ? 'is-multi' : '');

    cells.push(`
      <button type="button" class="month-cell ${isOtherMonth ? 'is-muted' : ''} ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}" data-select-ymd="${ymd}">
        <div class="month-cell-head">
          <span class="month-day-num tabular">${dt.getDate()}</span>
          ${extraCount > 0 ? `<span class="month-more tabular">+${extraCount}</span>` : ''}
        </div>
        <div class="month-cell-events ${densityCls}">
          ${dayEvents.slice(0, maxShow).map((ev) => `
            <div class="month-pill" style="border-left-color: ${escapeHtml(ev.calendarColor || 'var(--color-accent)')}">
              ${escapeHtml(ev.title)}
            </div>
          `).join('')}
        </div>
      </button>
    `);
  }

  return `
    <div class="card month-grid-wrap month-full">
      <div class="month-weekdays">
        <span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span>
      </div>
      <div class="month-grid" style="--month-rows: ${rowCount}">${cells.join('')}</div>
    </div>
  `;
}

function renderWeekLayout(cursor, todayYmd, events) {
  const monday = getMondayOfWeek(cursor);
  const days = [];
  for (let i = 0; i < 7; i++) {
    const dt = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const ymd = formatYmd(dt);
    const dayEvents = getEventsForDay(events, ymd);
    const dowNames = ['日', '一', '二', '三', '四', '五', '六'];
    days.push(`
      <div class="week-col card ${ymd === todayYmd ? 'is-today' : ''}">
        <div class="week-col-head">
          <span class="week-col-dow">週${dowNames[dt.getDay()]}</span>
          <span class="week-col-date tabular">${dt.getMonth() + 1}/${dt.getDate()}</span>
        </div>
        <div class="week-col-body">
          ${dayEvents.length
            ? dayEvents.map((ev) => {
                const t = ev.isAllDay ? '全天' : formatHm(ev.start);
                return `
                  <button type="button" class="week-ev-card" data-event-id="${escapeHtml(ev.id)}" style="border-left-color: ${escapeHtml(ev.calendarColor || 'var(--color-accent)')}">
                    <span class="week-ev-time tabular">${escapeHtml(t)}</span>
                    <span class="week-ev-title">${escapeHtml(ev.title)}</span>
                  </button>
                `;
              }).join('')
            : '<div class="week-ev-empty">無行程</div>'}
        </div>
      </div>
    `);
  }
  return `<div class="week-grid-7">${days.join('')}</div>`;
}

function renderDayLayout(cursor, events, nowDate) {
  const ymd = formatYmd(cursor);
  const dayEvents = getEventsForDay(events, ymd);
  const allDay = dayEvents.filter((e) => e.isAllDay);
  const timed = dayEvents.filter((e) => !e.isAllDay);
  const nowMs = nowDate.getTime();

  return `
    <div class="card day-view-wrap">
      ${allDay.length ? `
        <div class="day-allday-bar">
          <span class="day-allday-label">全天</span>
          <div class="day-allday-list">
            ${allDay.map((ev) => `
              <button type="button" class="day-allday-pill" data-event-id="${escapeHtml(ev.id)}" style="border-left-color: ${escapeHtml(ev.calendarColor || 'var(--color-accent)')}">
                ${escapeHtml(ev.title)}
              </button>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <div class="day-timeline">
        ${timed.length
          ? timed.map((ev) => {
              const sMs = new Date(ev.start).getTime();
              const eMs = new Date(ev.end).getTime();
              const isNow = nowMs >= sMs && nowMs < eMs;
              const isSoon = !isNow && nowMs >= sMs - 10 * 60 * 1000 && nowMs < sMs;
              const badge = isNow
                ? `進行中 · 剩 ${Math.max(1, Math.ceil((eMs - nowMs) / 60000))} 分鐘`
                : isSoon
                  ? `${Math.max(1, Math.ceil((sMs - nowMs) / 60000))} 分鐘後開始`
                  : '';
              return `
                <button type="button" class="day-event-card ${isNow ? 'is-now' : ''} ${isSoon ? 'is-soon' : ''}" data-event-id="${escapeHtml(ev.id)}" style="border-left-color: ${escapeHtml(ev.calendarColor || 'var(--color-accent)')}">
                  <div class="day-ev-top">
                    <span class="day-ev-time tabular">${escapeHtml(formatHm(ev.start))} – ${escapeHtml(formatHm(ev.end))}</span>
                    <span class="day-ev-cal">${escapeHtml(ev.calendarName || '')}</span>
                    ${badge ? `<span class="status-pill is-active">${escapeHtml(badge)}</span>` : ''}
                  </div>
                  <div class="day-ev-title">${escapeHtml(ev.title)}</div>
                  ${ev.location ? `<div class="day-ev-meta">${ICONS.mapPin} ${escapeHtml(ev.location)}</div>` : ''}
                  ${ev.description ? `<div class="day-ev-desc">${escapeHtml(ev.description)}</div>` : ''}
                </button>
              `;
            }).join('')
          : `<div class="empty-state">${allDay.length ? '今日無其他時段行程' : '當日無排定行程'}</div>`}
      </div>
    </div>
  `;
}

function getEventsForDay(events, ymd) {
  return events.filter((ev) => {
    if (ev.isAllDay) {
      const s = ev.start.slice(0, 10);
      const e = ev.end.slice(0, 10);
      return ymd >= s && ymd < e;
    }
    return formatYmd(new Date(ev.start)) === ymd;
  });
}

function formatWeekRangeLabel(monday) {
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  return `${monday.getMonth() + 1}/${monday.getDate()} – ${sunday.getMonth() + 1}/${sunday.getDate()}`;
}

function formatHm(isoStr) {
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
