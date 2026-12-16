// FILE: js/views/today.js
/**
 * Page 1: 今日總覽 (js/views/today.js)
 */
import { formatYmd, getLivePeriodStatus, getSubjectCategoryIndex, getWeekdayName } from '../timetable-engine.js';
import {
  ICONS,
  escapeHtml,
  formatClock12Parts,
  formatPeriodRange12,
  formatTimeRange12
} from '../ui-helpers.js';
import { computePetFocusState } from '../auto-focus.js';
import { getEventLiveState } from './calendar.js';

export function renderTodayView(container, state, actions) {
  const now = state.now || new Date();
  const todayStr = formatYmd(now);
  const clk = formatClock12Parts(now);
  const dateDisplay = `${now.getFullYear()} 年 ${now.getMonth() + 1} 月 ${now.getDate()} 日 ${getWeekdayName(now)}`;

  const live = getLivePeriodStatus(now, state.config.selectedTeacher, state.timetable);
  const focus = computePetFocusState(
    now,
    state.config.selectedTeacher,
    state.timetable,
    state.personal.events,
    state.config.hiddenCalendarIds
  );

  // 今日行程（非全天事件使用本地時區日期，避免清晨 00:00-07:59 偏移）
  const hiddenSet = new Set(state.config.hiddenCalendarIds || []);
  const showAccountTag = hasMultipleAccounts(state.personal.calendars);
  const todayEvents = (state.personal.events || []).filter((ev) => {
    if (!ev || hiddenSet.has(ev.calendarId)) return false;
    if (ev.isAllDay) {
      const startYmd = String(ev.start || '').slice(0, 10);
      const endYmd = String(ev.end || '').slice(0, 10);
      return Boolean(startYmd && endYmd) && todayStr >= startYmd && todayStr < endYmd;
    }
    return ev.start ? formatYmd(new Date(ev.start)) === todayStr : false;
  });

  // 今日或未完成待辦
  const taskLists = (state.personal && state.personal.taskLists) || [];
  const activeListId = state.config.activeTaskListId || (taskLists[0] && taskLists[0].id) || '@default';
  const allTasks = (state.personal.tasksByList && state.personal.tasksByList[activeListId]) || [];
  const pendingTasks = allTasks.filter((t) => !t.completed).slice(0, 15);

  container.innerHTML = `
    <div class="today-grid">
      <div class="today-left">
        <section class="card clock-card" aria-label="現在時間">
          <div class="clock-time tabular"><span class="clock-ampm">${clk.period}</span>${clk.hour}:${clk.minute}<span class="clock-sec">:${clk.second}</span></div>
          <div class="clock-date">${escapeHtml(dateDisplay)}</div>
        </section>

        <section class="card panel-card today-events-card" aria-label="今日行程">
          <header class="panel-head">
            <h2 class="panel-title">今日行程${state.personal.isDemo ? '（預覽）' : ''}</h2>
            <div class="btn-group">
              ${state.personal.isDemo ? '<button type="button" class="btn btn-sm btn-primary" data-action="google-signin">登入 Google</button>' : ''}
              <button type="button" class="text-btn" data-go-page="2">完整日曆 ${ICONS.chevronRight}</button>
            </div>
          </header>
          <div class="panel-body">
            ${todayEvents.length ? todayEvents.map((ev) => renderTodayEventItem(ev, showAccountTag, now, focus)).join('') : '<div class="empty-state">今日暫無排定行程</div>'}
          </div>
        </section>
      </div>

      <div class="today-right">
        <section class="card live-card ${live.state === 'in_class' ? 'is-live' : ''} ${!(live.state === 'in_class' && live.lesson) && focus.hasUpcomingLesson ? 'is-upcoming' : ''}"${focus.hasUpcomingLesson ? ` data-pet-focus="lesson" data-pet-priority="${focus.focusKind === 'lesson' ? 1 : 2}"` : ''} aria-label="即時課表狀態">
          ${renderLiveLessonCard(live, state.config.selectedTeacher, state.timetable)}
        </section>

        <section class="card panel-card today-tasks-card" aria-label="待辦事項">
          <header class="panel-head">
            <h2 class="panel-title">待辦事項${state.personal.isDemo ? '（預覽）' : ''}</h2>
            <button type="button" class="text-btn" data-go-page="3">全部待辦 ${ICONS.chevronRight}</button>
          </header>
          <div class="panel-body">
            ${pendingTasks.length ? pendingTasks.map((t) => renderTodayTaskItem(t)).join('') : '<div class="empty-state">目前沒有未完成待辦</div>'}
          </div>
        </section>
      </div>
    </div>
  `;

  // 綁定頁籤跳轉
  container.querySelectorAll('[data-go-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetPage = parseInt(btn.dataset.goPage, 10);
      if (!Number.isNaN(targetPage)) actions.goToPage(targetPage);
    });
  });

  // 綁定選擇教師提示與首頁快速選師/登入
  const pickTeacherBtn = container.querySelector('[data-action="open-settings"]');
  if (pickTeacherBtn) {
    pickTeacherBtn.addEventListener('click', () => actions.openSettings());
  }
  const quickTeacherSel = container.querySelector('#todayQuickTeacherSelect');
  if (quickTeacherSel) {
    quickTeacherSel.addEventListener('change', (e) => {
      if (e.target.value) actions.setTeacher(e.target.value);
    });
  }
  const quickGoogleBtn = container.querySelector('[data-action="google-signin"]');
  if (quickGoogleBtn) {
    quickGoogleBtn.addEventListener('click', () => actions.signInGoogle());
  }

  // 綁定行程詳情
  container.querySelectorAll('[data-event-id]').forEach((el) => {
    el.addEventListener('click', () => {
      const ev = todayEvents.find((item) => String(item.id) === el.dataset.eventId);
      if (ev) actions.openEventDetail(ev);
    });
  });
}

function hasMultipleAccounts(calendars) {
  const keys = new Set();
  for (const cal of calendars || []) {
    const acctKey = cal && (cal.accountEmail || cal.accountLabel);
    if (acctKey) keys.add(acctKey);
  }
  return keys.size >= 2;
}

function renderLiveLessonCard(live, teacherName, timetable) {
  if (!timetable || !timetable.schedule) {
    return `
      <div class="live-empty">
        <div class="live-status-row"><span class="status-pill">尚未連接課表</span></div>
        <p class="live-sub">請於設定中填入學校課表 API 網址與 Token。</p>
        <button type="button" class="btn btn-primary btn-sm" data-action="open-settings">前往設定</button>
      </div>
    `;
  }

  if (!teacherName) {
    const teachers = (timetable && timetable.teachers) || [];
    return `
      <div class="live-empty">
        <div class="live-status-row"><span class="status-pill">選擇教師以顯示課表</span></div>
        <p class="live-sub">選擇您的姓名後，系統將自動記住並即時標示當節課程與調課。</p>
        <label for="todayQuickTeacherSelect" class="sr-only">快速選擇教師</label>
        <select id="todayQuickTeacherSelect" class="select-field">
          <option value="">請選擇教師…</option>
          ${teachers.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)} 老師</option>`).join('')}
        </select>
      </div>
    `;
  }

  if (live.state === 'in_class') {
    const lesson = live.lesson;
    const cat = lesson ? getSubjectCategoryIndex(lesson.subject) : 1;
    const ratio = Math.max(0, Math.min(1, Number(live.progressRatio) || 0));
    const pct = Math.round(ratio * 100);
    if (lesson) {
      return `
        <div class="live-status-row">
          <span class="status-pill is-active">${escapeHtml(live.currentPeriod)} 上課中</span>
          <span class="live-time tabular">${escapeHtml(formatPeriodRange12(live.timeStr))}</span>
        </div>
        <div class="live-subject-row">
          <span class="class-badge class-badge--hero cat-bg-${cat}">${escapeHtml(lesson.className)}</span>
          <div class="live-subject">${escapeHtml(lesson.subject)}</div>
          ${lesson.isSwapped ? `<span class="swap-badge">${ICONS.swap} 調課</span>` : ''}
        </div>
        ${lesson.isSwapped && lesson.baseSubject ? `<div class="live-swap-note">原排：${escapeHtml(lesson.baseSubject)}（${escapeHtml(lesson.baseTeacher || '無')}）</div>` : ''}
        <div class="progress-track" aria-label="本節課進度 ${pct}%">
          <div class="progress-fill" style="transform: scaleX(${ratio})"></div>
        </div>
        <div class="live-footer tabular">
          <span>剩 <strong>${live.remainingMinutes}</strong> 分鐘下課</span>
          ${live.nextTeachingLesson ? `<span>下堂 ${escapeHtml(live.nextTeachingPeriod)} ${escapeHtml(live.nextTeachingLesson.className)} ${escapeHtml(live.nextTeachingLesson.subject)}</span>` : ''}
        </div>
      `;
    }

    const nl = live.nextTeachingLesson;
    const nextCat = nl ? getSubjectCategoryIndex(nl.subject) : 1;
    return `
      <div class="live-status-row">
        <span class="status-pill">${escapeHtml(live.currentPeriod)} 空堂備課</span>
        <span class="live-time tabular">${escapeHtml(formatPeriodRange12(live.timeStr))}</span>
      </div>
      ${nl ? `
        <div class="live-next-heading"><span class="live-next-period">下一堂 ${escapeHtml(live.nextTeachingPeriod)}</span>${live.nextTeachingTimeStr ? `<span class="live-next-time tabular">${escapeHtml(formatPeriodRange12(live.nextTeachingTimeStr))}</span>` : ''}</div>
        <div class="live-subject-row">
          <span class="class-badge class-badge--hero cat-bg-${nextCat}">${escapeHtml(nl.className)}</span>
          <div class="live-subject">${escapeHtml(nl.subject)}</div>
          ${nl.isSwapped ? `<span class="swap-badge">${ICONS.swap} 調課</span>` : ''}
        </div>
        ${nl.isSwapped && nl.baseSubject ? `<div class="live-swap-note">原排：${escapeHtml(nl.baseSubject)}（${escapeHtml(nl.baseTeacher || '無')}）</div>` : ''}
        <div class="progress-track" aria-label="本節課進度 ${pct}%">
          <div class="progress-fill" style="transform: scaleX(${ratio})"></div>
        </div>
        <div class="live-footer tabular">
          <span>距 ${escapeHtml(live.nextTeachingPeriod)} 上課 <strong>${live.minutesUntilNextTeaching}</strong> 分鐘</span>
        </div>
      ` : `
        <div class="live-subject-row">
          <div class="live-subject is-free">今日後續已無排課</div>
        </div>
        <div class="progress-track" aria-label="本節課進度 ${pct}%">
          <div class="progress-fill" style="transform: scaleX(${ratio})"></div>
        </div>
        <div class="live-footer tabular">
          <span>本節空堂剩 <strong>${live.remainingMinutes}</strong> 分鐘</span>
        </div>
      `}
    `;
  }

  if (live.state === 'break' || live.state === 'before_school') {
    const nl = live.nextTeachingLesson || live.nextLesson;
    const np = live.nextTeachingPeriod || live.nextPeriod;
    const nt = live.nextTeachingTimeStr || live.nextTimeStr;
    const mins = live.minutesUntilNextTeaching ?? live.minutesUntilNext ?? 0;
    if (nl) {
      const nextCat = getSubjectCategoryIndex(nl.subject);
      return `
        <div class="live-status-row">
          <span class="status-pill ${mins <= 10 ? 'is-active' : ''}">下一節 ${escapeHtml(np || '')}</span>
          ${nt ? `<span class="live-time tabular">${escapeHtml(formatPeriodRange12(nt))}</span>` : ''}
        </div>
        <div class="live-subject-row">
          <span class="class-badge class-badge--hero cat-bg-${nextCat}">${escapeHtml(nl.className)}</span>
          <div class="live-subject">${escapeHtml(nl.subject)}</div>
          ${nl.isSwapped ? `<span class="swap-badge">${ICONS.swap} 調課</span>` : ''}
        </div>
        ${nl.isSwapped && nl.baseSubject ? `<div class="live-swap-note">原排：${escapeHtml(nl.baseSubject)}（${escapeHtml(nl.baseTeacher || '無')}）</div>` : ''}
        <div class="live-footer tabular">
          <span>${escapeHtml(live.label)}</span>
          <span class="live-countdown ${mins <= 10 ? 'is-soon' : ''}">距離上課 <strong>${mins}</strong> 分鐘</span>
        </div>
      `;
    }
    return `
      <div class="live-status-row">
        <span class="status-pill">${escapeHtml(live.label)}</span>
        ${nt ? `<span class="live-time tabular">${escapeHtml(formatPeriodRange12(nt))}</span>` : ''}
      </div>
      <div class="live-subject-row">
        <div class="live-subject is-free">今日剩餘皆為空堂</div>
      </div>
    `;
  }

  return `
    <div class="live-status-row">
      <span class="status-pill">${escapeHtml(live.label)}</span>
    </div>
    <div class="live-subject-row">
      <div class="live-subject is-free">${escapeHtml(teacherName)} 老師，好好休息</div>
    </div>
  `;
}

function renderTodayEventItem(ev, showAccountTag = false, nowDate = new Date(), focus = null) {
  const timeText = ev.isAllDay ? '全天' : formatTimeRange12(ev.start, ev.end);
  const nowMs = nowDate.getTime();
  const evLive10 = getEventLiveState(ev, nowMs, 10);
  const evLive30 = getEventLiveState(ev, nowMs, 30);
  const liveClass = evLive10.state ? ` is-${evLive10.state}` : '';
  const focusAttrs = evLive30.state
    ? ` data-pet-focus="event" data-pet-priority="${focus && ev.id === focus.focusEventId && focus.focusKind === 'event' ? 1 : 2}"`
    : '';
  const hasTone = Boolean(ev.accountColorKey);
  const rowToneClass = hasTone ? ` acct-tone-${escapeHtml(ev.accountColorKey)}` : '';
  const barColor = hasTone
    ? `var(--acct-${escapeHtml(ev.accountColorKey)}-bar)`
    : escapeHtml(ev.calendarColor || 'var(--color-accent)');
  const acctLabel = ev.accountLabel || ev.accountEmail || '';
  const acctTag = showAccountTag && acctLabel
    ? `<span class="cal-acct-tag${hasTone ? ` acct-tone-${escapeHtml(ev.accountColorKey)}` : ''}">${escapeHtml(acctLabel)}</span>`
    : '';
  const liveBadge = evLive10.badge
    ? `<span class="ev-live-badge is-${evLive10.state}">${escapeHtml(evLive10.badge)}</span>`
    : '';
  const displayTitle = ev.isAllDay
    ? String(ev.title || '').replace(/^全天[:：]\s*/, '')
    : String(ev.title || '');

  return `
    <button type="button" class="event-row${liveClass}${rowToneClass}" data-event-id="${escapeHtml(ev.id)}"${focusAttrs}>
      <span class="event-bar" style="background-color: ${barColor}"></span>
      <div class="event-content">
        <div class="event-meta-row">
          <span class="event-time tabular">${escapeHtml(timeText)}</span>
          ${acctTag}
          ${liveBadge}
          ${ev.location ? `<span class="event-loc">${ICONS.mapPin} ${escapeHtml(ev.location)}</span>` : ''}
        </div>
        <div class="event-title">${escapeHtml(displayTitle)}</div>
      </div>
    </button>
  `;
}

function renderTodayTaskItem(task) {
  return `
    <div class="task-row">
      <span class="task-dot ${task.completed ? 'is-done' : ''}" aria-hidden="true"></span>
      <span class="task-title">${escapeHtml(task.title)}</span>
      ${task.due ? `<span class="task-due tabular">${escapeHtml(String(task.due).slice(5))}</span>` : ''}
    </div>
  `;
}