import { escapeHtml } from '../utils/html.js';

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

function formatEventTime(ev) {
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

export function renderTodayEventRow(ev) {
  const { toneClass, inlineStyle } = getEventTonePresentation(ev);
  const metaParts = [ev.calendarName || '', ev.accountLabel || '', ev.location || ''].filter(Boolean);
  const metaHtml = metaParts
    .map((part) => `<span class="ev-meta-item">${escapeHtml(part)}</span>`)
    .join('');

  return `
    <button
      type="button"
      class="event-row ${toneClass}"${inlineStyle}
      data-event-id="${escapeHtml(ev.id || '')}"
    >
      <span class="event-row-time">${escapeHtml(formatEventTime(ev))}</span>
      <span class="event-row-main">
        <span class="event-row-title">${escapeHtml(ev.title || '(無標題)')}</span>
        ${metaHtml ? `<span class="ev-meta">${metaHtml}</span>` : ''}
      </span>
    </button>
  `;
}

export function renderTodayView(container, state, options = {}) {
  if (!container) return;
  const todayKey = options.dateKey || toDateKey(new Date());
  const hiddenCalendarIds = options.hiddenCalendarIds || new Set();
  const events = (state?.personal?.events || []).filter(
    (ev) => parseEventDateKey(ev) === todayKey && !hiddenCalendarIds.has(ev.calendarId)
  );

  const allDay = events.filter((ev) => ev.allDay);
  const timed = events
    .filter((ev) => !ev.allDay)
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());

  const allDayHtml = allDay.length
    ? `
      <div class="today-allday-list">
        ${allDay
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
          .join('')}
      </div>
    `
    : '';

  const rowsHtml = timed.length
    ? timed.map((ev) => renderTodayEventRow(ev)).join('')
    : !allDay.length
      ? `<div class="today-empty">今日無行程</div>`
      : '';

  container.innerHTML = `
    <section class="today-agenda" aria-label="今日行程">
      ${allDayHtml}
      <div class="today-event-list">${rowsHtml}</div>
    </section>
  `;
