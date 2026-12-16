// FILE: js/views/calendar.js
/**
 * Page 2: Google 日曆（月檢視 + 週檢視 + 日檢視） (js/views/calendar.js)
 */
import { formatYmd, getMondayOfWeek, getWeekdayName } from '../timetable-engine.js';
import { ICONS, escapeHtml, formatTime12, formatTimeRange12 } from '../ui-helpers.js';

export function getEventLiveState(ev, nowMs, leadMinutes = 10) {
  if (!ev || ev.isAllDay || !ev.start || !ev.end) {
    return { state: null, badge: '' };
  }
  const now = nowMs instanceof Date ? nowMs.getTime() : Number(nowMs);
  const sMs = new Date(ev.start).getTime();
  const eMs = new Date(ev.end).getTime();
  if (!Number.isFinite(now) || !Number.isFinite(sMs) || !Number.isFinite(eMs)) {
    return { state: null, badge: '' };
  }
  if (now >= sMs && now < eMs) {
    const mins = Math.max(1, Math.ceil((eMs - now) / 60000));
    return { state: 'now', badge: `進行中 剩 ${mins} 分鐘` };
  }
  const leadMs = Math.max(0, Number(leadMinutes) || 0) * 60 * 1000;
  if (now >= sMs - leadMs && now < sMs) {
    const mins = Math.max(1, Math.ceil((sMs - now) / 60000));
    return { state: 'soon', badge: `${mins} 分鐘後` };
  }
  return { state: null, badge: '' };
}

export function renderCalendarView(container, state, actions) {
  const viewMode = state.ui.calendarMode || 'month';
  const cursor = state.ui.calendarCursor || new Date();
  const nowDate = state.now || new Date();
  const selectedYmd = state.ui.calendarSelectedYmd || formatYmd(nowDate);
  const todayYmd = formatYmd(nowDate);
  const hiddenSet = new Set(state.config.hiddenCalendarIds || []);

  const visibleEvents = (state.personal.events || []).filter((ev) => ev && !hiddenSet.has(ev.calendarId));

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
          <div class="segmented" role="group" aria-label="檢視切換">
            <button type="button" class="seg-btn ${viewMode === 'week' ? 'is-active' : ''}" data-cal-mode="week">週</button>
            <button type="button" class="seg-btn ${viewMode === 'month' ? 'is-active' : ''}" data-cal-mode="month">月</button>
            <button type="button" class="seg-btn ${viewMode === 'day' ? 'is-active' : ''}" data-cal-mode="day">日</button>
          </div>
        </div>
      </header>

      <div class="cal-body">
        ${viewMode === 'month'
          ? renderMonthLayout(cursor, todayYmd, selectedYmd, visibleEvents, nowDate)
          : viewMode === 'week'
            ? renderWeekLayout(cursor, todayYmd, visibleEvents, nowDate)
            : renderDayLayout(cursor, visibleEvents, nowDate)}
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
    const openDay = () => {
      const ymd = cell.dataset.selectYmd;
      actions.selectCalendarDate(ymd);
      actions.openDayEventsDialog(ymd, getEventsForDay(visibleEvents, ymd));
    };
    cell.addEventListener('click', openDay);
    cell.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        openDay();
      }
    });
  });

  container.querySelectorAll('[data-event-id]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const ev = visibleEvents.find((item) => String(item.id) === el.dataset.eventId);
      if (ev) actions.openEventDetail(ev);
    });
  });
}

function getEventToneAttrs(ev) {
  if (ev && ev.accountColorKey) {
    return {
      toneClass: `acct-tone-${escapeHtml(ev.accountColorKey)}`,
      borderStyle: ''
    };
  }
  return {
    toneClass: '',
    borderStyle: ` style="border-left-color: ${escapeHtml((ev && ev.calendarColor) || 'var(--color-accent)')}"`
  };
}

function renderMonthLayout(cursor, todayYmd, selectedYmd, events, nowDate = new Date()) {
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDay = new Date(year, month, 1);
  const startOffset = firstDay.getDay(); // 0=Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const rowCount = startOffset + daysInMonth <= 35 ? 5 : 6;
  const totalCells = rowCount * 7;
  const gridStart = new Date(year, month, 1 - startOffset);
  const nowMs = nowDate.getTime();

  const cells = [];
  for (let i = 0; i < totalCells; i++) {
    const dt = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    const ymd = formatYmd(dt);
    const dayEvents = getEventsForDay(events, ymd);
    const isOtherMonth = dt.getMonth() !== month;
    const isToday = ymd === todayYmd;
    const isSelected = ymd === selectedYmd;
    const hasMonthFocus = isToday && dayEvents.some((ev) => Boolean(getEventLiveState(ev, nowMs, 30).state));

    const densityCls = dayEvents.length === 1 ? 'is-single' : (dayEvents.length >= 2 ? 'is-multi' : '');

    cells.push(`
      <div role="button" tabindex="0" class="month-cell ${isOtherMonth ? 'is-muted' : ''} ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}" data-select-ymd="${ymd}"${hasMonthFocus ? ' data-pet-focus="event" data-pet-priority="1"' : ''}>
        <div class="month-cell-head">
          <span class="month-day-num tabular">${dt.getDate()}</span>
        </div>
        <div class="month-cell-events ${densityCls}">
          ${dayEvents.map((ev) => {
            const { toneClass, borderStyle } = getEventToneAttrs(ev);
            return `
              <div class="month-pill${toneClass ? ` ${toneClass}` : ''}"${borderStyle}>
                ${escapeHtml(ev.title || '')}
              </div>
            `;
          }).join('')}
        </div>
      </div>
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

function renderWeekLayout(cursor, todayYmd, events, nowDate = new Date()) {
  const monday = getMondayOfWeek(cursor);
  const nowMs = nowDate.getTime();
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
                const t = ev.isAllDay ? '全天' : formatTime12(ev.start);
                const live = getEventLiveState(ev, nowMs);
                const live30 = getEventLiveState(ev, nowMs, 30);
                const liveClass = live.state === 'now' ? 'is-now' : (live.state === 'soon' ? 'is-soon' : '');
                const focusAttrs = live30.state
                  ? ` data-pet-focus="event" data-pet-priority="${live30.state === 'now' ? 1 : 2}"`
                  : '';
                const { toneClass, borderStyle } = getEventToneAttrs(ev);
                return `
                  <button type="button" class="week-ev-card${liveClass ? ` ${liveClass}` : ''}${toneClass ? ` ${toneClass}` : ''}" data-event-id="${escapeHtml(ev.id)}"${focusAttrs}${borderStyle}>
                    <div class="week-ev-head"><span class="week-ev-time tabular">${escapeHtml(t)}</span>${live.badge ? `<span class="ev-live-badge is-${live.state}">${escapeHtml(live.badge)}</span>` : ''}</div>
                    <span class="week-ev-title">${escapeHtml(ev.title || '')}</span>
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

function renderDayLayout(cursor, events, nowDate = new Date()) {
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
            ${allDay.map((ev) => {
              const { toneClass, borderStyle } = getEventToneAttrs(ev);
              return `
                <button type="button" class="day-allday-pill${toneClass ? ` ${toneClass}` : ''}" data-event-id="${escapeHtml(ev.id)}"${borderStyle}>
                  ${escapeHtml(ev.title || '')}
                </button>
              `;
            }).join('')}
          </div>
        </div>
      ` : ''}

      <div class="day-timeline">
        ${timed.length
          ? timed.map((ev) => {
              const live = getEventLiveState(ev, nowMs);
              const live30 = getEventLiveState(ev, nowMs, 30);
              const liveClass = live.state === 'now' ? 'is-now' : (live.state === 'soon' ? 'is-soon' : '');
              const focusAttrs = live30.state
                ? ` data-pet-focus="event" data-pet-priority="${live30.state === 'now' ? 1 : 2}"`
                : '';
              const { toneClass, borderStyle } = getEventToneAttrs(ev);
              return `
                <button type="button" class="day-event-card${liveClass ? ` ${liveClass}` : ''}${toneClass ? ` ${toneClass}` : ''}" data-event-id="${escapeHtml(ev.id)}"${focusAttrs}${borderStyle}>
                  <div class="day-ev-top">
                    <span class="day-ev-time tabular">${escapeHtml(formatTimeRange12(ev.start, ev.end))}</span>
                    <span class="day-ev-cal">${escapeHtml(ev.calendarName || '')}</span>
                    ${live.badge ? `<span class="ev-live-badge is-${live.state}">${escapeHtml(live.badge)}</span>` : ''}
                  </div>
                  <div class="day-ev-title">${escapeHtml(ev.title || '')}</div>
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
    if (!ev) return false;
    if (ev.isAllDay) {
      const s = String(ev.start || '').slice(0, 10);
      const e = String(ev.end || '').slice(0, 10);
      return Boolean(s && e) && ymd >= s && ymd < e;
    }
    return ev.start ? formatYmd(new Date(ev.start)) === ymd : false;
  });
}

function formatWeekRangeLabel(monday) {
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  return `${monday.getMonth() + 1}/${monday.getDate()} – ${sunday.getMonth() + 1}/${sunday.getDate()}`;
}