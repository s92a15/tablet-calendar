import { escapeHtml } from '../utils/html.js';

const HOUR_HEIGHT_PX = 56;

function normalizeColorKey(rawKey) {
  const key = String(rawKey || '').trim();
  return /^[1-6]$/.test(key) ? key : '1';
}

function getEventTonePresentation(ev) {
  if (ev && ev.accountColorKey) {
    return {
      toneClass: `acct-tone-${normalizeColorKey(ev.accountColorKey)}`,
      inlineStyle: '',
    };
  }
  const fallbackColor = ev?.color || ev?.calendarColor || '';
  return {
    toneClass: '',
    inlineStyle: fallbackColor ? ` style="border-left-color:${escapeHtml(fallbackColor)}"` : '',
  };
}

function formatTimeRange(ev) {
  if (ev.allDay) return '全天';
  const start = new Date(ev.start);
  const end = ev.end ? new Date(ev.end) : null;
  const fmt = (d) =>
    Number.isNaN(d.getTime())
      ? ''
      : d.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false });
  const s = fmt(start);
  const e = end ? fmt(end) : '';
  return e && e !== s ? `${s} - ${e}` : s;
}

function toDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseEventDateKey(ev) {
  if (ev.dateKey) return ev.dateKey;
  if (typeof ev.start === 'string' && /^\d{4}-\d{2}-\d{2}/.test(ev.start)) {
    return ev.start.slice(0, 10);
  }
  const d = new Date(ev.start);
  return Number.isNaN(d.getTime()) ? '' : toDateKey(d);
}

function computeTimedGeometry(ev) {
  const start = new Date(ev.start);
  const end = ev.end ? new Date(ev.end) : new Date(start.getTime() + 60 * 60 * 1000);
  const startMin = start.getHours() * 60 + start.getMinutes();
  const endMin = Math.max(startMin + 30, end.getHours() * 60 + end.getMinutes());
  const topPx = (startMin / 60) * HOUR_HEIGHT_PX;
  const heightPx = Math.max(24, ((endMin - startMin) / 60) * HOUR_HEIGHT_PX);
  return { topPx, heightPx };
}

function hasMultipleAccounts(calendars = []) {
  const distinct = new Set();
  for (const cal of calendars) {
    const id = cal.accountId || cal.accountEmail || cal.accountLabel;
    if (id) distinct.add(id);
  }
  return distinct.size >= 2;
}

export function renderCalendarFilterRow(calendars = [], hiddenCalendarIds = new Set()) {
  const multiAccount = hasMultipleAccounts(calendars);

  const chipsHtml = calendars
    .map((cal) => {
      const calId = cal.id || cal.calendarKey || '';
      const isActive = !hiddenCalendarIds.has(calId);
      const colorKey = normalizeColorKey(cal.accountColorKey);
      const acctTag =
        multiAccount && cal.accountLabel
          ? `<span class="cal-acct-tag acct-tone-${colorKey}">${escapeHtml(cal.accountLabel)}</span>`
          : '';

      return `
        <button
          type="button"
          class="cal-chip ${isActive ? 'is-active' : ''}"
          data-cal-id="${escapeHtml(calId)}"
          aria-pressed="${isActive ? 'true' : 'false'}"
        >
          <span class="cal-chip-label">${escapeHtml(cal.summary || cal.name || '日曆')}</span>
          ${acctTag}
        </button>
      `;
    })
    .join('');

  return `<div class="cal-filter-row" role="group" aria-label="日曆篩選">${chipsHtml}</div>`;
}

export function renderMonthView(cursorDate, events = []) {
  const year = cursorDate.getFullYear();
  const month = cursorDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const startOffset = firstDay.getDay();
  const gridStart = new Date(year, month, 1 - startOffset);

  const byDate = new Map();
  for (const ev of events) {
    const key = parseEventDateKey(ev);
    if (!key) continue;
    if (!byDate.has(key)) byDate.set(key, []);
    byDate.get(key).push(ev);
  }

  const todayKey = toDateKey(new Date());
  const cells = [];

  for (let i = 0; i < 42; i += 1) {
    const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    const key = toDateKey(d);
    const dayEvents = byDate.get(key) || [];
    const inMonth = d.getMonth() === month;

    const pillsHtml = dayEvents
      .slice(0, 4)
      .map((ev) => {
        const { toneClass, inlineStyle } = getEventTonePresentation(ev);
        const timeText = ev.allDay ? '' : `<span class="ev-time">${escapeHtml(formatTimeRange(ev).split(' - ')[0])}</span>`;
        return `
          <button
            type="button"
            class="month-pill ${toneClass}"${inlineStyle}
            data-event-id="${escapeHtml(ev.id || '')}"
            data-date-key="${key}"
          >
            ${timeText}
            <span class="ev-title">${escapeHtml(ev.title || '(無標題)')}</span>
          </button>
        `;
      })
      .join('');

    const overflowHtml =
      dayEvents.length > 4
        ? `<button type="button" class="month-more-btn" data-date-key="${key}">+${dayEvents.length - 4} 項</button>`
        : '';

    cells.push(`
      <div class="month-cell ${inMonth ? '' : 'is-outside'} ${key === todayKey ? 'is-today' : ''}" data-date-key="${key}">
        <div class="month-cell-date">${d.getDate()}</div>
        <div class="month-cell-events">
          ${pillsHtml}
          ${overflowHtml}
        </div>
      </div>
    `);
  }

  return `<div class="month-grid">${cells.join('')}</div>`;
}

export function renderWeekView(cursorDate, events = []) {
  const startOfWeek = new Date(cursorDate);
  startOfWeek.setDate(cursorDate.getDate() - cursorDate.getDay());

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(startOfWeek);
    d.setDate(startOfWeek.getDate() + i);
    return { date: d, key: toDateKey(d) };
  });

  const byDate = new Map(days.map((d) => [d.key, { allDay: [], timed: [] }]));
  for (const ev of events) {
    const key = parseEventDateKey(ev);
    const bucket = byDate.get(key);
    if (!bucket) continue;
    if (ev.allDay) bucket.allDay.push(ev);
    else bucket.timed.push(ev);
  }

  const columnsHtml = days
    .map(({ date, key }) => {
      const bucket = byDate.get(key);
      const allDayHtml = bucket.allDay
        .map((ev) => {
          const { toneClass, inlineStyle } = getEventTonePresentation(ev);
          return `
            <button
              type="button"
              class="day-allday-pill ${toneClass}"${inlineStyle}
              data-event-id="${escapeHtml(ev.id || '')}"
            >
              ${escapeHtml(ev.title || '(無標題)')}
            </button>
          `;
        })
        .join('');

      const timedHtml = bucket.timed
        .map((ev) => {
          const { toneClass, inlineStyle } = getEventTonePresentation(ev);
          const { topPx, heightPx } = computeTimedGeometry(ev);
          const posStyle = `top:${topPx}px;height:${heightPx}px;`;
          const mergedStyle = inlineStyle
            ? ` style="${posStyle}${inlineStyle.slice(8, -1)}"`
            : ` style="${posStyle}"`;

          return `
            <button
              type="button"
              class="week-ev-card ${toneClass}"${mergedStyle}
              data-event-id="${escapeHtml(ev.id || '')}"
            >
              <span class="ev-time">${escapeHtml(formatTimeRange(ev))}</span>
              <span class="ev-title">${escapeHtml(ev.title || '(無標題)')}</span>
            </button>
          `;
        })
        .join('');

      return `
        <div class="week-col" data-date-key="${key}">
          <div class="week-col-header">${date.getMonth() + 1}/${date.getDate()}</div>
          <div class="week-col-allday">${allDayHtml}</div>
          <div class="week-col-timed">${timedHtml}</div>
        </div>
      `;
    })
    .join('');

  return `<div class="week-grid">${columnsHtml}</div>`;
}

export function renderDayView(cursorDate, events = []) {
  const targetKey = toDateKey(cursorDate);
  const dayEvents = events.filter((ev) => parseEventDateKey(ev) === targetKey);
  const allDay = dayEvents.filter((ev) => ev.allDay);
  const timed = dayEvents.filter((ev) => !ev.allDay);

  const allDayHtml = allDay
    .map((ev) => {
      const { toneClass, inlineStyle } = getEventTonePresentation(ev);
      return `
        <button
          type="button"
          class="day-allday-pill ${toneClass}"${inlineStyle}
          data-event-id="${escapeHtml(ev.id || '')}"
        >
          ${escapeHtml(ev.title || '(無標題)')}
        </button>
      `;
    })
    .join('');

  const timedHtml = timed
    .map((ev) => {
      const { toneClass, inlineStyle } = getEventTonePresentation(ev);
      const { topPx, heightPx } = computeTimedGeometry(ev);
      const posStyle = `top:${topPx}px;height:${heightPx}px;`;
      const mergedStyle = inlineStyle
        ? ` style="${posStyle}${inlineStyle.slice(8, -1)}"`
        : ` style="${posStyle}"`;

      return `
        <button
          type="button"
          class="day-event-card ${toneClass}"${mergedStyle}
          data-event-id="${escapeHtml(ev.id || '')}"
        >
          <span class="ev-time">${escapeHtml(formatTimeRange(ev))}</span>
          <span class="ev-title">${escapeHtml(ev.title || '(無標題)')}</span>
          ${ev.location ? `<span class="ev-location">${escapeHtml(ev.location)}</span>` : ''}
        </button>
      `;
    })
    .join('');

  return `
    <div class="day-view" data-date-key="${targetKey}">
      <div class="day-allday-strip">${allDayHtml}</div>
      <div class="day-timeline">${timedHtml}</div>
    </div>
  `;
}

export function renderEventDetailCard(ev) {
  if (!ev) return '';
  const { toneClass, inlineStyle } = getEventTonePresentation(ev);
  const metaItems = [
    formatTimeRange(ev),
    ev.calendarName || '',
    ev.accountLabel || '',
    ev.location || '',
  ].filter(Boolean);

  const metaHtml = metaItems
    .map((item) => `<span class="ev-meta-item">${escapeHtml(item)}</span>`)
    .join('');

  return `
    <article class="detail-event-card ${toneClass}"${inlineStyle} data-event-id="${escapeHtml(ev.id || '')}">
      <h3 class="detail-event-title">${escapeHtml(ev.title || '(無標題)')}</h3>
      <div class="ev-meta">${metaHtml}</div>
      ${ev.description ? `<p class="detail-event-desc">${escapeHtml(ev.description)}</p>` : ''}
    </article>
  `;
}

export function renderCalendarView(container, state, options = {}) {
  if (!container) return;
  const {
    mode = 'month',
    cursorDate = new Date(),
    hiddenCalendarIds = new Set(),
    selectedEvent = null,
  } = options;

  const calendars = state?.personal?.calendars || [];
  const allEvents = state?.personal?.events || [];
  const visibleEvents = allEvents.filter((ev) => !hiddenCalendarIds.has(ev.calendarId));

  let bodyHtml = '';
  if (mode === 'week') {
    bodyHtml = renderWeekView(cursorDate, visibleEvents);
  } else if (mode === 'day') {
    bodyHtml = renderDayView(cursorDate, visibleEvents);
  } else {
    bodyHtml = renderMonthView(cursorDate, visibleEvents);
  }

  container.innerHTML = `
    ${renderCalendarFilterRow(calendars, hiddenCalendarIds)}
    <div class="cal-body">${bodyHtml}</div>
    ${selectedEvent ? `<div class="cal-detail-slot">${renderEventDetailCard(selectedEvent)}</div>` : ''}
  `;
