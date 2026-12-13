/**
 * Page 1: 今日總覽 (js/views/today.js)
 */
import { formatYmd, getLivePeriodStatus, getSubjectCategoryIndex, getWeekdayName } from '../timetable-engine.js';
import { ICONS, bindImeSafeEnter, escapeHtml } from '../ui-helpers.js';

export function renderTodayView(container, state, actions) {
  const now = state.now || new Date();
  const todayStr = formatYmd(now);
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const dateDisplay = `${now.getFullYear()} 年 ${now.getMonth() + 1} 月 ${now.getDate()} 日 ${getWeekdayName(now)}`;

  const live = getLivePeriodStatus(now, state.config.selectedTeacher, state.timetable);

  // 今日行程（非全天事件使用本地時區日期，避免清晨 00:00-07:59 偏移）
  const hiddenSet = new Set(state.config.hiddenCalendarIds || []);
  const todayEvents = (state.personal.events || []).filter((ev) => {
    if (hiddenSet.has(ev.calendarId)) return false;
    if (ev.isAllDay) {
      const startYmd = ev.start.slice(0, 10);
      const endYmd = ev.end.slice(0, 10);
      return todayStr >= startYmd && todayStr < endYmd;
    }
    return formatYmd(new Date(ev.start)) === todayStr;
  });

  // 今日或未完成待辦
  const activeListId = state.config.activeTaskListId || (state.personal.taskLists[0] && state.personal.taskLists[0].id) || '@default';
  const allTasks = (state.personal.tasksByList && state.personal.tasksByList[activeListId]) || [];
  const pendingTasks = allTasks.filter((t) => !t.completed).slice(0, 8);

  container.innerHTML = `
    <div class="today-grid">
      <div class="today-left">
        <section class="card clock-card" aria-label="現在時間">
          <div class="clock-time tabular">${hh}:${mm}<span class="clock-sec">:${ss}</span></div>
          <div class="clock-date">${escapeHtml(dateDisplay)}</div>
        </section>

        <section class="card live-card ${live.state === 'in_class' ? 'is-live' : ''}" aria-label="即時課表狀態">
          ${renderLiveLessonCard(live, state.config.selectedTeacher, state.timetable)}
        </section>
      </div>

      <div class="today-right">
        <section class="card panel-card" aria-label="今日行程">
          <header class="panel-head">
            <h2 class="panel-title">今日行程${state.personal.isDemo ? '（預覽）' : ''}</h2>
            <div class="btn-group">
              ${state.personal.isDemo ? '<button type="button" class="btn btn-sm btn-primary" data-action="google-signin">登入 Google</button>' : ''}
              <button type="button" class="text-btn" data-go-page="1">完整日曆 ${ICONS.chevronRight}</button>
            </div>
          </header>
          <div class="panel-body">
            ${todayEvents.length ? todayEvents.map((ev) => renderTodayEventItem(ev)).join('') : '<div class="empty-state">今日暫無排定行程</div>'}
          </div>
        </section>

        <section class="card panel-card" aria-label="待辦事項">
          <header class="panel-head">
            <h2 class="panel-title">待辦事項${state.personal.isDemo ? '（預覽）' : ''}</h2>
            <button type="button" class="text-btn" data-go-page="3">全部待辦 ${ICONS.chevronRight}</button>
          </header>
          <form class="quick-add-row" id="todayQuickTaskForm">
            <label for="todayQuickTaskInput" class="sr-only">快速新增待辦</label>
            <input id="todayQuickTaskInput" type="text" class="input-field" placeholder="新增待辦事項，按 Enter 送出…" autocomplete="off" />
            <button type="submit" class="btn btn-primary btn-sm" aria-label="新增待辦">${ICONS.plus}</button>
          </form>
          <div class="panel-body">
            ${pendingTasks.length ? pendingTasks.map((t) => renderTodayTaskItem(t, activeListId)).join('') : '<div class="empty-state">目前沒有未完成待辦</div>'}
          </div>
        </section>
      </div>
    </div>
  `;

  // 綁定頁籤跳轉
  container.querySelectorAll('[data-go-page]').forEach((btn) => {
    btn.addEventListener('click', () => actions.goToPage(parseInt(btn.dataset.goPage, 10)));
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
      const ev = todayEvents.find((item) => item.id === el.dataset.eventId);
      if (ev) actions.openEventDetail(ev);
    });
  });

  // 綁定待辦勾選
  container.querySelectorAll('[data-toggle-task]').forEach((cb) => {
    cb.addEventListener('change', () => {
      actions.toggleTask(cb.dataset.listId, cb.dataset.taskId, cb.checked);
    });
  });

  // 綁定快速新增（IME-safe）
  const form = container.querySelector('#todayQuickTaskForm');
  const input = container.querySelector('#todayQuickTaskInput');
  if (form && input) {
    const submitFn = () => {
      const title = input.value.trim();
      if (!title) return;
      input.value = '';
      actions.createTask(activeListId, { title, due: todayStr });
    };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submitFn();
    });
    bindImeSafeEnter(input, submitFn);
  }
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
    const pct = Math.round((live.progressRatio || 0) * 100);
    return `
      <div class="live-status-row">
        <span class="status-pill is-active">${escapeHtml(live.currentPeriod)} · ${escapeHtml(live.label)}</span>
        <span class="live-time tabular">${escapeHtml(live.timeStr)}</span>
      </div>
      ${lesson ? `
        <div class="live-subject-row">
          <span class="cat-dot cat-${cat}"></span>
          <div class="live-subject">${escapeHtml(lesson.subject)}</div>
          <span class="class-badge">${escapeHtml(lesson.className)}</span>
          ${lesson.isSwapped ? `<span class="swap-badge">${ICONS.swap} 調課</span>` : ''}
        </div>
        ${lesson.isSwapped && lesson.baseSubject ? `<div class="live-swap-note">原排：${escapeHtml(lesson.baseSubject)}（${escapeHtml(lesson.baseTeacher || '無')}）</div>` : ''}
      ` : `
        <div class="live-subject-row">
          <div class="live-subject is-free">空堂備課時間</div>
        </div>
      `}
      <div class="progress-track" aria-label="本節課進度 ${pct}%">
        <div class="progress-fill" style="transform: scaleX(${live.progressRatio || 0})"></div>
      </div>
      <div class="live-footer tabular">
        <span>距離下課還有 <strong>${live.remainingMinutes}</strong> 分鐘</span>
        ${live.nextLesson ? `<span>下節：${escapeHtml(live.nextPeriod)} ${escapeHtml(live.nextLesson.subject)}（${escapeHtml(live.nextLesson.className)}）</span>` : ''}
      </div>
    `;
  }

  if (live.state === 'break' || live.state === 'before_school') {
    return `
      <div class="live-status-row">
        <span class="status-pill">${escapeHtml(live.label)}</span>
        ${live.nextTimeStr ? `<span class="live-time tabular">下節 ${escapeHtml(live.nextTimeStr)}</span>` : ''}
      </div>
      <div class="live-subject-row">
        <div class="live-subject is-free">距離 ${escapeHtml(live.nextPeriod || '上課')} 還有 ${live.minutesUntilNext} 分鐘</div>
      </div>
      ${live.nextLesson ? `
        <div class="live-next-preview">
          <span>下一節課：</span>
          <strong>${escapeHtml(live.nextLesson.subject)}（${escapeHtml(live.nextLesson.className)}）</strong>
          ${live.nextLesson.isSwapped ? `<span class="swap-badge">${ICONS.swap} 調課</span>` : ''}
        </div>
      ` : '<div class="live-next-preview">下一節為空堂</div>'}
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

function renderTodayEventItem(ev) {
  const timeText = ev.isAllDay ? '全天' : `${formatHm(ev.start)}–${formatHm(ev.end)}`;
  return `
    <button type="button" class="event-row" data-event-id="${escapeHtml(ev.id)}">
      <span class="event-bar" style="background-color: ${escapeHtml(ev.calendarColor || 'var(--color-accent)')}"></span>
      <span class="event-time tabular">${escapeHtml(timeText)}</span>
      <span class="event-title">${escapeHtml(ev.title)}</span>
      ${ev.location ? `<span class="event-loc">${ICONS.mapPin} ${escapeHtml(ev.location)}</span>` : ''}
    </button>
  `;
}

function renderTodayTaskItem(task, listId) {
  return `
    <label class="task-row">
      <input type="checkbox" class="task-cb-input" data-toggle-task="1" data-list-id="${escapeHtml(listId)}" data-task-id="${escapeHtml(task.id)}" ${task.completed ? 'checked' : ''} />
      <span class="task-cb-box" aria-hidden="true">
        <svg viewBox="0 0 24 24" class="task-cb-svg"><path d="M5 12.5l4.5 4.5L19 7"/></svg>
      </span>
      <span class="task-title">${escapeHtml(task.title)}</span>
      ${task.due ? `<span class="task-due tabular">${escapeHtml(task.due.slice(5))}</span>` : ''}
    </label>
  `;
}

function formatHm(isoStr) {
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
