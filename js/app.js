/**
 * 平板電子日曆 PWA 主進入點 (js/app.js)
 */
import {
  computeTasksPollDelayMs,
  fetchCalendarRange,
  fetchGoogleCalendarRange,
  fetchGooglePersonalBootstrap,
  fetchGoogleTaskListItems,
  fetchGoogleTasksData,
  fetchMultiGoogleCalendarRange,
  fetchMultiGooglePersonalBootstrap,
  fetchPersonalBootstrap,
  fetchTasksOnly,
  fetchTimetable,
  getDemoPersonalData,
  mutateGoogleTaskRest,
  mutateTask,
  pingPersonalApi,
  pingSchoolApi
} from './api.js?v=49';
import {
  ACCOUNT_COLOR_KEYS,
  getGoogleAccounts,
  getGoogleEmailHint,
  getGoogleSession,
  getPrimaryGoogleAccount,
  invalidateGoogleAccountSession,
  isAccountSessionValid,
  removeGoogleAccount,
  setPrimaryGoogleAccount,
  signInGoogleAccount,
  signInWithGoogle,
  signOutGoogle,
  updateGoogleAccountMeta
} from './google-auth.js?v=49';
import { computeAutoFocusTarget, computePetFocusState } from './auto-focus.js';
import { createPetOverlay } from './pet-overlay.js';
import { fitAllPages, fitAllPagesNow, fitDetailDialog } from './auto-fit.js';
import {
  buildSetupHashUrl,
  consumeSetupHash,
  loadConfig,
  loadSwrCache,
  saveConfig,
  saveSwrCache
} from './store.js';
import { formatYmd, getMondayOfWeek } from './timetable-engine.js';
import {
  ICONS,
  bindHorizontalSnapSync,
  createWakeLockManager,
  enableDialogLightDismiss,
  escapeHtml,
  formatClock12Parts,
  formatPeriodRange12,
  formatTime12,
  formatTimeRange12,
  showToast
} from './ui-helpers.js';
import { renderTodayView } from './views/today.js';
import { renderCalendarView } from './views/calendar.js';
import { renderTimetableView } from './views/timetable.js';
import { renderTasksView } from './views/tasks.js';

const state = {
  now: new Date(),
  config: loadConfig(),
  timetable: null,
  personal: getDemoPersonalData(),
  ui: {
    activePage: 1,
    calendarMode: 'week',
    calendarCursor: new Date(),
    calendarSelectedYmd: formatYmd(new Date()),
    timetableMonday: getMondayOfWeek(new Date()),
    taskFilter: 'pending',
    syncStatus: 'idle',
    lastSyncAt: null,
    editingTask: null
  }
};

const setupRes = consumeSetupHash(state.config);
if (setupRes.applied) {
  state.config = setupRes.config;
}

const swrTt = loadSwrCache('timetable');
if (swrTt && swrTt.data) state.timetable = swrTt.data;

const swrPersonal = loadSwrCache('personal');
if (swrPersonal && swrPersonal.data) state.personal = swrPersonal.data;

const scroller = document.getElementById('pageScroller');
const pages = Array.from(document.querySelectorAll('.snap-page'));
const navTabs = Array.from(document.querySelectorAll('[data-nav-page]'));
const syncDot = document.getElementById('syncStatusText');
const googleAuthBtn = document.getElementById('googleAuthBtn');
const petToggleBtn = document.getElementById('petToggleBtn');
const autoFocusBtn = document.getElementById('autoFocusBtn');
const wakeBtn = document.getElementById('wakeLockBtn');
const fsBtn = document.getElementById('fullscreenBtn');
const exitKioskBtn = document.getElementById('exitKioskBtn');
const settingsBtn = document.getElementById('settingsBtn');
const refreshBtn = document.getElementById('refreshBtn');

const settingsDialog = document.getElementById('settingsDialog');
const detailDialog = document.getElementById('detailDialog');

[settingsDialog, detailDialog].forEach(enableDialogLightDismiss);

const wakeLock = createWakeLockManager((active) => {
  if (!wakeBtn) return;
  wakeBtn.classList.toggle('is-active', active);
  wakeBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
});

async function executePersonalMutation(payload) {
  if (state.config.personalAuthMode === 'google') {
    const session = await ensureGoogleAccessToken(true);
    if (!session) throw new Error('Google 登入已過期，請重新登入');
    return mutateGoogleTaskRest(session.accessToken, payload);
  }
  return mutateTask(state.config.personalUrl, state.config.personalToken, payload);
}

function isPersonalConnected() {
  if (state.personal.isDemo) return false;
  if (state.config.personalAuthMode === 'google') {
    return Boolean(state.config.googleClientId);
  }
  return Boolean(state.config.personalUrl && state.config.personalToken);
}

async function ensureGoogleAccessToken(allowSilent = true) {
  let session = getGoogleSession();
  if (session) return session;
  if (!allowSilent || !state.config.googleClientId) return null;
  try {
    session = await signInWithGoogle(state.config.googleClientId, {
      silent: true,
      loginHint: getGoogleEmailHint()
    });
    updateGoogleAuthUi();
    return session;
  } catch {
    updateGoogleAuthUi(true);
    return null;
  }
}

function updateGoogleAuthUi(expired = false) {
  if (!googleAuthBtn) return;
  if (state.config.personalAuthMode !== 'google') {
    googleAuthBtn.hidden = true;
    return;
  }
  googleAuthBtn.hidden = false;
  const accounts = getGoogleAccounts();
  if (!accounts.length) {
    googleAuthBtn.textContent = '登入 Google';
    googleAuthBtn.classList.remove('is-expired');
    return;
  }
  const expiredCount = accounts.filter((a) => !isAccountSessionValid(a)).length;
  if (expiredCount > 0 || expired) {
    googleAuthBtn.textContent = accounts.length > 1
      ? `重新登入 Google (${expiredCount || 1})`
      : '重新登入 Google';
    googleAuthBtn.classList.add('is-expired');
  } else if (accounts.length === 1) {
    const primary = accounts[0];
    googleAuthBtn.textContent = primary.label ? `Google (${primary.label})` : 'Google 已連線';
    googleAuthBtn.classList.remove('is-expired');
  } else {
    googleAuthBtn.textContent = `Google (${accounts.length} 帳號)`;
    googleAuthBtn.classList.remove('is-expired');
  }
}

const MANUAL_HOLD_MS = 5 * 60 * 1000;
let manualHoldUntil = 0;
let ignoreSnapUntil = 0;

function pauseAutoFocusTemporarily() {
  manualHoldUntil = Date.now() + MANUAL_HOLD_MS;
}

function updateAutoFocusBtnUi() {
  if (!autoFocusBtn) return;
  const on = Boolean(state.config.autoFocusEnabled);
  autoFocusBtn.classList.toggle('is-active', on);
  autoFocusBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
}

function runAutoFocusCheck(force = false) {
  if (!state.config.autoFocusEnabled) return;
  if (!force && Date.now() < manualHoldUntil) return;

  const target = computeAutoFocusTarget(
    state.now,
    state.config.selectedTeacher,
    state.timetable,
    state.personal.events,
    state.config.hiddenCalendarIds
  );

  let needsRender = false;
  if (target.page === 2) {
    const todayYmd = formatYmd(state.now);
    if (state.ui.calendarMode !== 'day' || formatYmd(state.ui.calendarCursor) !== todayYmd) {
      state.ui.calendarMode = 'day';
      state.ui.calendarCursor = new Date(state.now);
      state.ui.calendarSelectedYmd = todayYmd;
      needsRender = true;
    }
  } else if (target.page === 0) {
    const thisMon = getMondayOfWeek(state.now);
    if (formatYmd(state.ui.timetableMonday) !== formatYmd(thisMon)) {
      state.ui.timetableMonday = thisMon;
      needsRender = true;
    }
  }

  if (needsRender) renderAll();

  if (state.ui.activePage !== target.page) {
    ignoreSnapUntil = Date.now() + 900;
    actions.goToPage(target.page);
  }
}

let snapRestoreRaf = 0;

const actions = {
  goToPage(idx, instant = false, holdMs = instant ? 350 : 950) {
    const prevPage = state.ui.activePage;
    const target = pages[idx];
    if (!target) return;
    ignoreSnapUntil = Math.max(ignoreSnapUntil, Date.now() + holdMs);
    if (instant) {
      if (snapRestoreRaf) cancelAnimationFrame(snapRestoreRaf);
      scroller.style.scrollSnapType = 'none';
      scroller.style.scrollBehavior = 'auto';
      scroller.scrollLeft = target.offsetLeft;
      snapRestoreRaf = requestAnimationFrame(() => {
        scroller.scrollLeft = target.offsetLeft;
        scroller.style.removeProperty('scroll-snap-type');
        scroller.style.removeProperty('scroll-behavior');
        snapRestoreRaf = 0;
      });
    } else {
      target.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
    }
    setActiveTab(idx);
    if ((idx === 1 || idx === 3) && prevPage !== 1 && prevPage !== 3) {
      syncTasksOnly({ bypassThrottle: false, fullLists: false });
    } else if (!tasksSyncInFlight && idx !== prevPage) {
      scheduleNextTasksPoll();
    }
  },
  openSettings() {
    populateSettingsForm();
    settingsDialog.showModal();
  },
  signInGoogle() {
    handleInteractiveGoogleSignIn();
  },
  openDayEventsDialog(ymd, dayEvents) {
    const body = document.getElementById('detailDialogBody');
    const title = document.getElementById('detailDialogTitle');
    title.textContent = `${ymd} 行程`;
    if (!dayEvents || !dayEvents.length) {
      body.innerHTML = '<div class="empty-state">當日無排定行程</div>';
    } else {
      body.innerHTML = dayEvents.map((ev) => {
        const t = ev.isAllDay ? '全天' : formatTimeRange12(ev.start, ev.end);
        const toneCls = ev.accountColorKey ? `acct-tone-${escapeHtml(ev.accountColorKey)}` : '';
        const borderStyle = ev.accountColorKey ? '' : ` style="border-left: 4px solid ${escapeHtml(ev.calendarColor || 'var(--color-accent)')}"`;
        const acctTag = ev.accountLabel ? ` <span class="cal-acct-tag ${toneCls}">${escapeHtml(ev.accountLabel)}</span>` : '';
        return `
          <div class="detail-event-card ${toneCls}"${borderStyle}>
            <div class="tabular"><strong>${escapeHtml(t)}</strong> ${escapeHtml(ev.calendarName || '')}${acctTag}</div>
            <div><strong>${escapeHtml(ev.title)}</strong></div>
            ${ev.location ? `<div class="auth-status-text">地點：${escapeHtml(ev.location)}</div>` : ''}
            ${ev.description ? `<div class="auth-status-text">${escapeHtml(ev.description)}</div>` : ''}
          </div>
        `;
      }).join('');
    }
    detailDialog.showModal();
  fitDetailDialog();
  },
  openEventDetail(ev) {
    const body = document.getElementById('detailDialogBody');
    const title = document.getElementById('detailDialogTitle');
    title.textContent = ev.title;
    const timeStr = ev.isAllDay ? '全天行程' : `${formatYmd(new Date(ev.start))} ${formatTimeRange12(ev.start, ev.end)}`;
    body.innerHTML = `
      <div class="detail-meta">
        ${ev.accountEmail ? `<div><strong>帳號：</strong>${escapeHtml(ev.accountLabel || ev.accountEmail)}（${escapeHtml(ev.accountEmail)}）</div>` : ''}
        <div><strong>日曆：</strong>${escapeHtml(ev.calendarName || '')}</div>
        <div class="tabular"><strong>時間：</strong>${escapeHtml(timeStr)}</div>
        ${ev.location ? `<div><strong>地點：</strong>${escapeHtml(ev.location)}</div>` : ''}
        ${ev.description ? `<div class="detail-desc">${escapeHtml(ev.description)}</div>` : ''}
      </div>
    `;
    detailDialog.showModal();
  fitDetailDialog();
  },
  openLessonDetail(info) {
    const body = document.getElementById('detailDialogBody');
    const title = document.getElementById('detailDialogTitle');
    if (info.isVacated) {
      title.textContent = `已調出：${info.origSubject}（${info.className}）`;
      body.innerHTML = `
        <div class="detail-meta">
          <div class="tabular"><strong>日期：</strong>${escapeHtml(info.dateStr)} ${escapeHtml(info.dayName)} ${escapeHtml(info.period)}（${escapeHtml(formatPeriodRange12(info.timeStr))}）</div>
          <div><strong>調後接手：</strong>${escapeHtml(info.newSubject || '空堂')}（${escapeHtml(info.newTeacher || '無')}）</div>
          ${info.swapInfo && info.swapInfo.note ? `<div><strong>事由：</strong>${escapeHtml(info.swapInfo.note)}</div>` : ''}
        </div>
      `;
    } else {
      title.textContent = `${info.subject}（${info.className}）`;
      body.innerHTML = `
        <div class="detail-meta">
          <div class="tabular"><strong>時間：</strong>${escapeHtml(info.dateStr)} ${escapeHtml(info.dayName)} ${escapeHtml(info.period)}（${escapeHtml(formatPeriodRange12(info.timeStr))}）</div>
          <div><strong>授課教師：</strong>${escapeHtml(info.teacher)}</div>
          ${info.isSwapped ? `
            <div class="detail-swap-box">
              <div><strong>調課紀錄：</strong>${escapeHtml((info.swapInfo && info.swapInfo.swapType) || '調課')}</div>
              <div><strong>原排課程：</strong>${escapeHtml(info.baseSubject || '無')}（${escapeHtml(info.baseTeacher || '無')}）</div>
              ${info.swapInfo && info.swapInfo.note ? `<div><strong>事由：</strong>${escapeHtml(info.swapInfo.note)}</div>` : ''}
            </div>
          ` : ''}
        </div>
      `;
    }
    detailDialog.showModal();
  fitDetailDialog();
  },
  setCalendarMode(mode) {
    pauseAutoFocusTemporarily();
    state.ui.calendarMode = mode;
    renderAll();
  },
  shiftCalendar(delta) {
    pauseAutoFocusTemporarily();
    const cur = new Date(state.ui.calendarCursor);
    if (state.ui.calendarMode === 'month') {
      cur.setMonth(cur.getMonth() + delta);
    } else if (state.ui.calendarMode === 'week') {
      cur.setDate(cur.getDate() + delta * 7);
    } else {
      cur.setDate(cur.getDate() + delta);
    }
    state.ui.calendarCursor = cur;
    renderAll();
    syncCalendarRangeForCursor();
  },
  resetCalendarToday() {
    state.ui.calendarCursor = new Date(state.now);
    state.ui.calendarSelectedYmd = formatYmd(state.now);
    renderAll();
    syncCalendarRangeForCursor();
  },
  selectCalendarDate(ymd) {
    state.ui.calendarSelectedYmd = ymd;
    renderAll();
  },
  toggleCalendarVisibility(calId) {
    const set = new Set(state.config.hiddenCalendarIds || []);
    if (set.has(calId)) set.delete(calId);
    else set.add(calId);
    state.config.hiddenCalendarIds = Array.from(set);
    saveConfig(state.config);
    renderAll();
  },
  shiftTimetableWeek(daysDelta) {
    const d = new Date(state.ui.timetableMonday);
    d.setDate(d.getDate() + daysDelta);
    state.ui.timetableMonday = d;
    renderAll();
  },
  resetTimetableWeek() {
    state.ui.timetableMonday = getMondayOfWeek(state.now);
    renderAll();
  },
  setTeacher(teacherName) {
    state.config.selectedTeacher = teacherName;
    saveConfig(state.config);
    renderAll();
  },
  selectTaskList(listId) {
    state.config.activeTaskListId = listId;
    saveConfig(state.config);
    renderAll();
    syncTasksOnly({ bypassThrottle: true, fullLists: false });
  },
  setTaskFilter(filter) {
    state.ui.taskFilter = filter;
    renderAll();
  },
  async toggleTask(listId, taskId, completed) {
    const list = (state.personal.tasksByList && state.personal.tasksByList[listId]) || [];
    const target = list.find((t) => t.id === taskId);
    if (!target) return;
    const prevCompleted = target.completed;
    target.completed = completed;
    target.status = completed ? 'completed' : 'needsAction';
    renderAll();

    if (!isPersonalConnected()) return;
    try {
      await executePersonalMutation({
        action: 'toggleTask',
        taskListId: listId,
        taskId,
        completed
      });
      saveSwrCache('personal', state.personal);
    } catch (err) {
      target.completed = prevCompleted;
      target.status = prevCompleted ? 'completed' : 'needsAction';
      renderAll();
      showToast(`待辦更新失敗：${err.message}`, 'error');
    }
  },
  async createTask(listId, { title, due }) {
    const tempId = `local-${Date.now()}`;
    const newTask = {
      id: tempId,
      title,
      notes: '',
      status: 'needsAction',
      completed: false,
      due: due || ''
    };
    if (!state.personal.tasksByList[listId]) state.personal.tasksByList[listId] = [];
    state.personal.tasksByList[listId].unshift(newTask);
    renderAll();

    if (!isPersonalConnected()) {
      showToast('已新增待辦（預覽模式）');
      return;
    }

    try {
      const res = await executePersonalMutation({
        action: 'createTask',
        taskListId: listId,
        title,
        due
      });
      if (res && res.task) {
        const idx = state.personal.tasksByList[listId].findIndex((t) => t.id === tempId);
        if (idx !== -1) state.personal.tasksByList[listId][idx] = res.task;
        saveSwrCache('personal', state.personal);
        renderAll();
      }
      showToast('已新增待辦');
    } catch (err) {
      state.personal.tasksByList[listId] = state.personal.tasksByList[listId].filter((t) => t.id !== tempId);
      renderAll();
      showToast(`新增失敗：${err.message}`, 'error');
    }
  },
  openTaskEdit(listId, task) {
    state.ui.editingTask = { listId, task };
    document.getElementById('editTaskTitle').value = task.title || '';
    document.getElementById('editTaskNotes').value = task.notes || '';
    document.getElementById('editTaskDue').value = task.due || '';
    taskEditDialog.showModal();
  },
  async deleteTask(listId, taskId) {
    const list = (state.personal.tasksByList && state.personal.tasksByList[listId]) || [];
    const idx = list.findIndex((t) => t.id === taskId);
    if (idx === -1) return;
    const removed = list.splice(idx, 1)[0];
    renderAll();

    if (!isPersonalConnected()) {
      showToast('已刪除待辦（預覽模式）');
      return;
    }

    try {
      await executePersonalMutation({
        action: 'deleteTask',
        taskListId: listId,
        taskId
      });
      saveSwrCache('personal', state.personal);
      showToast('已刪除待辦');
    } catch (err) {
      list.splice(idx, 0, removed);
      renderAll();
      showToast(`刪除失敗：${err.message}`, 'error');
    }
  }
};

function setActiveTab(idx) {
  state.ui.activePage = idx;
  navTabs.forEach((tab, i) => {
    const isAct = i === idx;
    tab.classList.toggle('is-active', isAct);
    if (isAct) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });
  if (typeof petOverlay !== 'undefined' && petOverlay) {
    petOverlay.notifyLayoutChanged();
  }
}

function renderAll() {
  renderTodayView(document.getElementById('pageToday'), state, actions);
  renderCalendarView(document.getElementById('pageCalendar'), state, actions);
  renderTimetableView(document.getElementById('pageTimetable'), state, actions);
  renderTasksView(document.getElementById('pageTasks'), state, actions);
  fitAllPagesNow();
  if (typeof petOverlay !== 'undefined' && petOverlay) petOverlay.notifyLayoutChanged();
}

function setSyncText(text) {
  if (syncDot) syncDot.textContent = text;
}

async function syncSchoolTimetable(force = false) {
  if (!state.config.schoolUrl || !state.config.schoolToken) return;
  try {
    const data = await fetchTimetable(state.config.schoolUrl, state.config.schoolToken, force);
    if (data && data.ok) {
      const prevSnap = JSON.stringify({ ...(state.timetable || {}), serverTime: 0 });
      const nextSnap = JSON.stringify({ ...data, serverTime: 0 });
      state.timetable = data;
      saveSwrCache('timetable', data);
      state.ui.lastSyncAt = new Date();
      setSyncText(`已同步 ${formatTime12(new Date())}`);
      if (prevSnap !== nextSnap) renderAll();
      runAutoFocusCheck();
    }
  } catch (err) {
    setSyncText('課表同步異常');
  }
}

let personalReqSeq = 0;
let todayWindowEvents = [];
let cursorRangeEvents = [];
let lastMinuteKey = '';
let lastYmd = formatYmd(state.now);
let tasksSyncInFlight = false;
let lastTasksSyncAt = 0;
const TOKEN_PROACTIVE_REFRESH_MS = 5 * 60 * 1000;
const SILENT_REFRESH_COOLDOWN_MS = 60 * 1000;
const IDLE_THRESHOLD_MS = 10 * 60 * 1000;
const taskListEtags = new Map();
const silentRefreshTryAtByEmail = new Map();
const listCommitSeq = new Map();
let tasksReqSeq = 0;
let tasksCommitSeq = 0;
let tasksPollTimer = 0;
let tasksPollErrorStreak = 0;
let refreshTokenInFlight = null;
let silentRefreshBlocked = false;
let googleTasksRateLimitedUntil = 0;
let disableConditionalEtag = false;
let tasksSyncAbortController = null;
let pendingTasksSyncOpts = null;
let lastUserActivityAt = Date.now();

function mergeDualWindowEvents(todayEvs, cursorEvs) {
  const byKey = new Map();
  for (const ev of (cursorEvs || [])) {
    const k = `${ev.accountEmail || ''}|${ev.calendarId || ''}|${ev.id || ''}`;
    byKey.set(k, ev);
  }
  for (const ev of (todayEvs || [])) {
    const k = `${ev.accountEmail || ''}|${ev.calendarId || ''}|${ev.id || ''}`;
    byKey.set(k, ev);
  }
  return Array.from(byKey.values()).sort((a, b) => Date.parse(a.start || '') - Date.parse(b.start || ''));
}

async function syncPersonalAll() {
  const reqSeq = ++personalReqSeq;
  const baseCommitSeq = tasksCommitSeq;
  const anchor = state.now || new Date();
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - 7);
  const end = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + 14);

  if (state.config.personalAuthMode === 'google') {
    if (!state.config.googleClientId) {
      updateGoogleAuthUi(false);
      return;
    }
    const accounts = getGoogleAccounts();
    if (!accounts.length) {
      updateGoogleAuthUi(false);
      return;
    }
    // 依序靜默更新過期帳號，共用單一鎖與 popup-block 偵測
    for (const acc of accounts) {
      if (!isAccountSessionValid(acc)) {
        await attemptSilentTokenRefresh(acc, { force: false });
      }
    }
    const latestAccounts = getGoogleAccounts();
    const hasAnyValid = latestAccounts.some((a) => isAccountSessionValid(a));
    if (!hasAnyValid) {
      updateGoogleAuthUi(true);
      setSyncText('請重新登入 Google');
      return;
    }
    try {
      const data = await fetchMultiGooglePersonalBootstrap(
        latestAccounts,
        start.toISOString(),
        end.toISOString(),
        state.personal
      );
      if (reqSeq !== personalReqSeq) return;
      if (data && data.ok) {
        todayWindowEvents = data.events || [];
        const mergedEvents = mergeDualWindowEvents(todayWindowEvents, cursorRangeEvents);
        const prevSnap = JSON.stringify({
          calendars: state.personal.calendars || [],
          events: state.personal.events || [],
          taskLists: state.personal.taskLists || [],
          tasksByList: state.personal.tasksByList || {}
        });
        const nextSnap = JSON.stringify({
          calendars: data.calendars || [],
          events: mergedEvents,
          taskLists: data.taskLists || [],
          tasksByList: data.tasksByList || {}
        });
        const nextTasksByList = {};
        const primaryEmail = getPrimaryGoogleAccount()?.email || 'primary';
        for (const list of (data.taskLists || [])) {
          const lid = list.id;
          const committedNewer =
            !state.personal?.isDemo &&
            (listCommitSeq.get(lid) || 0) > baseCommitSeq &&
            state.personal?.tasksByList &&
            Object.prototype.hasOwnProperty.call(state.personal.tasksByList, lid);
          if (committedNewer) {
            nextTasksByList[lid] = state.personal.tasksByList[lid];
          } else {
            nextTasksByList[lid] = (data.tasksByList && data.tasksByList[lid]) || [];
            taskListEtags.delete(`${primaryEmail}:${lid}`);
          }
        }
        state.personal = { ...data, tasksByList: nextTasksByList, events: mergedEvents, isDemo: false };
        if (Array.isArray(data.taskLists) && data.taskLists.length > 0) {
          tasksPollErrorStreak = 0;
        }
        saveSwrCache('personal', state.personal);
        state.ui.lastSyncAt = new Date();
        setSyncText(`已同步 ${formatTime12(new Date())}`);
        updateGoogleAuthUi(latestAccounts.some((a) => !isAccountSessionValid(a)));
        if (prevSnap !== nextSnap) renderAll();
        if (!tasksPollTimer && !tasksSyncInFlight) scheduleNextTasksPoll();
        runAutoFocusCheck();
      }
    } catch (err) {
      if (err && err.code === 'AUTH_EXPIRED') {
        updateGoogleAuthUi(true);
        setSyncText('請重新登入 Google');
      } else {
        setSyncText('Google 同步異常');
      }
    }
    return;
  }

  if (!state.config.personalUrl || !state.config.personalToken) return;
  try {
    const data = await fetchPersonalBootstrap(
      state.config.personalUrl,
      state.config.personalToken,
      formatYmd(start),
      formatYmd(end)
    );
    if (reqSeq !== personalReqSeq) return;
    if (data && data.ok) {
      todayWindowEvents = data.events || [];
      state.personal = { ...data, events: mergeDualWindowEvents(todayWindowEvents, cursorRangeEvents), isDemo: false };
      saveSwrCache('personal', state.personal);
      state.ui.lastSyncAt = new Date();
      setSyncText(`已同步 ${formatTime12(new Date())}`);
      renderAll();
      runAutoFocusCheck();
    }
  } catch {
    setSyncText('個人資料同步異常');
  }
}

let calReqSeq = 0;

async function syncCalendarRangeForCursor() {
  const reqSeq = ++calReqSeq;
  const cur = state.ui.calendarCursor;
  const start = new Date(cur.getFullYear(), cur.getMonth(), 1);
  start.setDate(start.getDate() - 7);
  const end = new Date(cur.getFullYear(), cur.getMonth() + 2, 0);
  end.setDate(end.getDate() + 7);

  if (state.config.personalAuthMode === 'google') {
    const accounts = getGoogleAccounts();
    if (!accounts.length) return;
    try {
      const res = await fetchMultiGoogleCalendarRange(
        accounts,
        start.toISOString(),
        end.toISOString(),
        state.personal
      );
      if (reqSeq !== calReqSeq) return;
      if (res && res.ok) {
        cursorRangeEvents = res.events || [];
        state.personal.calendars = res.calendars;
        state.personal.events = mergeDualWindowEvents(todayWindowEvents, cursorRangeEvents);
        saveSwrCache('personal', state.personal);
        renderAll();
      }
    } catch {}
    return;
  }

  if (!state.config.personalUrl || !state.config.personalToken) return;
  try {
    const res = await fetchCalendarRange(
      state.config.personalUrl,
      state.config.personalToken,
      formatYmd(start),
      formatYmd(end)
    );
    if (reqSeq !== calReqSeq) return;
    if (res && res.ok) {
      cursorRangeEvents = res.events || [];
      state.personal.calendars = res.calendars;
      state.personal.events = mergeDualWindowEvents(todayWindowEvents, cursorRangeEvents);
      saveSwrCache('personal', state.personal);
      renderAll();
    }
  } catch {}
}

function applyAuthModeUi(mode) {
  const isGoogle = mode !== 'gas';
  document.getElementById('modeGoogleBtn')?.classList.toggle('is-active', isGoogle);
  document.getElementById('modeGasBtn')?.classList.toggle('is-active', !isGoogle);
  const gPanel = document.getElementById('googleModePanel');
  const gasPanel = document.getElementById('gasModePanel');
  if (gPanel) gPanel.hidden = !isGoogle;
  if (gasPanel) gasPanel.hidden = isGoogle;
}

function applyAccountMetaToPersonalState(email, { label, colorKey }) {
  if (!state.personal || state.personal.isDemo) return;
  if (Array.isArray(state.personal.calendars)) {
    state.personal.calendars = state.personal.calendars.map((c) =>
      c.accountEmail === email
        ? { ...c, ...(label !== undefined ? { accountLabel: label } : {}), ...(colorKey !== undefined ? { accountColorKey: colorKey } : {}) }
        : c
    );
  }
  if (Array.isArray(state.personal.events)) {
    state.personal.events = state.personal.events.map((ev) =>
      ev.accountEmail === email
        ? { ...ev, ...(label !== undefined ? { accountLabel: label } : {}), ...(colorKey !== undefined ? { accountColorKey: colorKey } : {}) }
        : ev
    );
  }
  saveSwrCache('personal', state.personal);
  renderAll();
}

function refreshSettingsGoogleStatus() {
  const listEl = document.getElementById('cfgGoogleAccountList');
  if (!listEl) return;
  const accounts = getGoogleAccounts();
  if (!accounts.length) {
    listEl.innerHTML = '<div class="acct-list-empty">尚未登入任何 Google 帳號，請點擊右上方「+ 新增 Google 帳號」。</div>';
    return;
  }

  listEl.innerHTML = accounts.map((acc) => {
    const valid = isAccountSessionValid(acc);
    const toneKey = /^[1-6]$/.test(String(acc.colorKey || '')) ? String(acc.colorKey) : '1';
    const swatches = ACCOUNT_COLOR_KEYS.map((k) => `
      <button type="button" class="acct-swatch-btn ${toneKey === k ? 'is-selected' : ''}" data-color-key="${k}" data-acct-color="${k}" data-acct-email="${escapeHtml(acc.email)}" aria-label="色系 ${k}"></button>
    `).join('');

    return `
      <div class="acct-row acct-tone-${toneKey}" data-acct-row="${escapeHtml(acc.email)}">
        <div class="acct-row-head">
          <div class="acct-row-identity">
            <span class="acct-row-email">${escapeHtml(acc.email)}</span>
            ${acc.isPrimary ? '<span class="acct-badge acct-badge--primary">主帳號</span>' : ''}
            <span class="acct-badge ${valid ? 'acct-badge--ok' : 'acct-badge--expired'}">${valid ? '已連線' : '已過期'}</span>
          </div>
          <div class="acct-row-actions">
            ${!acc.isPrimary ? `<button type="button" class="acct-action-btn" data-acct-primary="${escapeHtml(acc.email)}">設為主帳號</button>` : ''}
            ${!valid ? `<button type="button" class="acct-action-btn acct-action-btn--warn" data-acct-reauth="${escapeHtml(acc.email)}">重新登入</button>` : ''}
            <button type="button" class="acct-action-btn acct-action-btn--danger" data-acct-remove="${escapeHtml(acc.email)}">移除</button>
          </div>
        </div>
        <div class="acct-row-controls">
          <input type="text" class="acct-alias-input" data-acct-label="${escapeHtml(acc.email)}" value="${escapeHtml(acc.label || '')}" placeholder="帳號別名" aria-label="帳號別名" />
          <div class="acct-swatches" role="group" aria-label="帳號顏色">${swatches}</div>
        </div>
      </div>
    `;
  }).join('');

  listEl.querySelectorAll('[data-acct-label]').forEach((inp) => {
    inp.addEventListener('change', () => {
      const email = inp.dataset.acctLabel;
      const label = inp.value.trim() || email.split('@')[0];
      updateGoogleAccountMeta(email, { label });
      applyAccountMetaToPersonalState(email, { label });
      updateGoogleAuthUi(false);
    });
  });

  listEl.querySelectorAll('[data-acct-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const email = btn.dataset.acctEmail;
      const colorKey = btn.dataset.acctColor;
      updateGoogleAccountMeta(email, { colorKey });
      applyAccountMetaToPersonalState(email, { colorKey });
      refreshSettingsGoogleStatus();
    });
  });

  listEl.querySelectorAll('[data-acct-primary]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const email = btn.dataset.acctPrimary;
      setPrimaryGoogleAccount(email);
      refreshSettingsGoogleStatus();
      updateGoogleAuthUi(false);
      await syncPersonalAll();
      showToast('已切換主帳號並同步');
    });
  });

  listEl.querySelectorAll('[data-acct-reauth]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const email = btn.dataset.acctReauth;
      const clientId = (document.getElementById('cfgGoogleClientId')?.value || state.config.googleClientId || '').trim();
      const targetAcc = getGoogleAccounts().find((a) => a.email === email);
      try {
        await signInGoogleAccount(clientId, {
          silent: false,
          loginHint: email,
          isPrimary: Boolean(targetAcc && targetAcc.isPrimary)
        });
        refreshSettingsGoogleStatus();
        silentRefreshBlocked = false;
        taskListEtags.clear();
        tasksPollErrorStreak = 0;
        googleTasksRateLimitedUntil = 0;
        updateGoogleAuthUi(false);
        await syncPersonalAll();
        scheduleNextTasksPoll();
        showToast(`已重新登入 ${email}`);
      } catch (err) {
        showToast(`重新登入失敗：${err.message}`, 'error');
      }
    });
  });

  listEl.querySelectorAll('[data-acct-remove]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const email = btn.dataset.acctRemove;
      removeGoogleAccount(email);
      refreshSettingsGoogleStatus();
      updateGoogleAuthUi(false);
      if (getGoogleAccounts().length) {
        await syncPersonalAll();
      } else {
        state.personal = getDemoPersonalData();
        saveSwrCache('personal', state.personal);
        renderAll();
      }
      showToast(`已移除 ${email}`);
    });
  });
}

function refreshSettingsCalendarFilters() {
  const listEl = document.getElementById('cfgCalendarFilterList');
  if (!listEl) return;
  const calendars = (state.personal && state.personal.calendars) || [];
  if (!calendars.length) {
    listEl.innerHTML = '<div class="auth-status-text">尚未載入任何行事曆</div>';
    return;
  }
  const hiddenSet = new Set(state.config.hiddenCalendarIds || []);
  const distinctAccounts = new Set(calendars.map((c) => c.accountEmail).filter(Boolean));
  const showAccountTag = distinctAccounts.size >= 2;

  listEl.innerHTML = calendars.map((cal) => {
    const active = !hiddenSet.has(cal.id);
    const toneKey = /^[1-6]$/.test(String(cal.accountColorKey || '')) ? String(cal.accountColorKey) : '';
    const dotStyle = toneKey
      ? `background-color: var(--acct-${toneKey}-bar)`
      : `background-color: ${escapeHtml(cal.color || 'var(--color-accent)')}`;
    const acctTag = showAccountTag && cal.accountLabel
      ? `<span class="cal-acct-tag acct-tone-${toneKey || '1'}">${escapeHtml(cal.accountLabel)}</span>`
      : '';
    return `
      <button type="button" class="cal-chip ${active ? 'is-on' : ''}" data-settings-cal-toggle="${escapeHtml(cal.id)}">
        <span class="cal-chip-dot" style="${dotStyle}"></span>
        ${acctTag}
        <span>${escapeHtml(cal.name)}</span>
      </button>
    `;
  }).join('');

  listEl.querySelectorAll('[data-settings-cal-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      actions.toggleCalendarVisibility(btn.dataset.settingsCalToggle);
      refreshSettingsCalendarFilters();
    });
  });
}

function populateSettingsForm() {
  document.getElementById('cfgSchoolUrl').value = state.config.schoolUrl || '';
  document.getElementById('cfgSchoolToken').value = state.config.schoolToken || '';
  document.getElementById('cfgGoogleClientId').value = state.config.googleClientId || '';
  document.getElementById('cfgPersonalUrl').value = state.config.personalUrl || '';
  document.getElementById('cfgPersonalToken').value = state.config.personalToken || '';
  document.getElementById('cfgAutoFocus').checked = Boolean(state.config.autoFocusEnabled);
  applyAuthModeUi(state.config.personalAuthMode || 'google');
  refreshSettingsGoogleStatus();
  refreshSettingsCalendarFilters();

  const teacherSel = document.getElementById('cfgTeacherSelect');
  const teachers = (state.timetable && state.timetable.teachers) || [];
  teacherSel.innerHTML = `<option value="">請選擇教師…</option>` +
    teachers.map((t) => `<option value="${escapeHtml(t)}" ${t === state.config.selectedTeacher ? 'selected' : ''}>${escapeHtml(t)} 老師</option>`).join('');
}

// 綁定頂部導覽與對話框
document.getElementById('settingsCloseBtn')?.addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
  settingsDialog?.close();
});
document.getElementById('detailCloseBtn')?.addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
  detailDialog?.close();
});

navTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    pauseAutoFocusTemporarily();
    actions.goToPage(parseInt(tab.dataset.navPage, 10), true);
  });
});

bindHorizontalSnapSync(scroller, pages, (idx) => {
  if (Date.now() < ignoreSnapUntil) return;
  const prevPage = state.ui.activePage;
  if (idx !== prevPage) {
    pauseAutoFocusTemporarily();
  }
  setActiveTab(idx);
  if ((idx === 1 || idx === 3) && prevPage !== 1 && prevPage !== 3) {
    syncTasksOnly({ bypassThrottle: false, fullLists: false });
  } else if (!tasksSyncInFlight && idx !== prevPage) {
    scheduleNextTasksPoll();
  }
});

autoFocusBtn?.addEventListener('click', () => {
  state.config.autoFocusEnabled = !state.config.autoFocusEnabled;
  saveConfig(state.config);
  updateAutoFocusBtnUi();
  if (state.config.autoFocusEnabled) {
    manualHoldUntil = 0;
    runAutoFocusCheck(true);
    showToast('已開啟智慧自動切頁');
  } else {
    showToast('已暫停智慧自動切頁');
  }
});

wakeBtn?.addEventListener('click', () => wakeLock.toggle());

function getFullscreenElement() {
  return (
    document.fullscreenElement ||
    document.webkitFullscreenElement ||
    document.mozFullScreenElement ||
    document.msFullscreenElement ||
    null
  );
}

function setKioskUi(active) {
  document.body.classList.toggle('is-kiosk', active);
  if (exitKioskBtn) exitKioskBtn.hidden = !active;
  if (fsBtn) {
    fsBtn.classList.toggle('is-active', active);
    fsBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }
}

async function enterFullscreenMode() {
  const el = document.documentElement;
  let enteredNative = false;

  if (el.requestFullscreen) {
    try {
      await el.requestFullscreen({ navigationUI: 'hide' });
      enteredNative = true;
    } catch {
      try {
        await el.requestFullscreen();
        enteredNative = true;
      } catch {}
    }
  } else {
    const legacyReq =
      el.webkitRequestFullscreen || el.mozRequestFullScreen || el.msRequestFullscreen;
    if (legacyReq) {
      try {
        await legacyReq.call(el);
        enteredNative = Boolean(getFullscreenElement()) || true;
      } catch {}
    }
  }

  setKioskUi(true);
  if (enteredNative) {
    showToast('已進入全螢幕模式');
  } else {
    showToast('此瀏覽器不支援隱藏網址列，已切換滿版（iPhone 請點分享 ➔ 加入主畫面）');
  }
}

async function exitFullscreenMode() {
  setKioskUi(false);
  if (getFullscreenElement()) {
    const exit =
      document.exitFullscreen ||
      document.webkitExitFullscreen ||
      document.mozCancelFullScreen ||
      document.msExitFullscreen;
    if (exit) {
      try {
        await exit.call(document);
      } catch {}
    }
  }
}

fsBtn?.addEventListener('click', () => {
  if (document.body.classList.contains('is-kiosk') || getFullscreenElement()) {
    exitFullscreenMode();
  } else {
    enterFullscreenMode();
  }
});

exitKioskBtn?.addEventListener('click', () => exitFullscreenMode());

['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange'].forEach((evt) => {
  document.addEventListener(evt, () => {
    if (!getFullscreenElement() && document.body.classList.contains('is-kiosk')) {
      setKioskUi(false);
    }
    fitAllPages();
  });
});

if (typeof ResizeObserver !== 'undefined' && scroller) {
  const ro = new ResizeObserver(() => fitAllPages());
  ro.observe(scroller);
}

settingsBtn?.addEventListener('click', () => actions.openSettings());

refreshBtn?.addEventListener('click', async () => {
  setSyncText('同步中…');
  await Promise.all([syncSchoolTimetable(true), syncPersonalAll()]);
  showToast('已完成即時同步');
});

document.querySelectorAll('[data-auth-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.config.personalAuthMode = btn.dataset.authMode;
    applyAuthModeUi(state.config.personalAuthMode);
  });
});

async function handleInteractiveGoogleSignIn(forceSelect = false) {
  const clientId = (document.getElementById('cfgGoogleClientId')?.value || state.config.googleClientId || '').trim();
  if (!clientId) {
    actions.openSettings();
    showToast('請先填入 Google 用戶端編號', 'error');
    return;
  }
  state.config.googleClientId = clientId;
  state.config.personalAuthMode = 'google';
  saveConfig(state.config);
  const existing = getGoogleAccounts();
  const firstExpired = existing.find((a) => !isAccountSessionValid(a));
  try {
    await signInGoogleAccount(clientId, {
      silent: false,
      forceSelect: forceSelect || existing.length === 0,
      loginHint: !forceSelect && firstExpired ? firstExpired.email : '',
      isPrimary: existing.length === 0 || Boolean(!forceSelect && firstExpired && firstExpired.isPrimary)
    });
    refreshSettingsGoogleStatus();
    silentRefreshBlocked = false;
    taskListEtags.clear();
    tasksPollErrorStreak = 0;
    googleTasksRateLimitedUntil = 0;
    updateGoogleAuthUi(false);
    await syncPersonalAll();
    scheduleNextTasksPoll();
    showToast('Google 帳號已登入並同步');
  } catch (err) {
    showToast(`Google 登入失敗：${err.message}`, 'error');
  }
}

googleAuthBtn?.addEventListener('click', () => handleInteractiveGoogleSignIn(false));
document.getElementById('cfgAddGoogleAccountBtn')?.addEventListener('click', () => handleInteractiveGoogleSignIn(true));

document.getElementById('settingsForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  state.config.schoolUrl = document.getElementById('cfgSchoolUrl').value.trim();
  state.config.schoolToken = document.getElementById('cfgSchoolToken').value.trim();
  state.config.googleClientId = document.getElementById('cfgGoogleClientId').value.trim();
  state.config.personalUrl = document.getElementById('cfgPersonalUrl').value.trim();
  state.config.personalToken = document.getElementById('cfgPersonalToken').value.trim();
  state.config.selectedTeacher = document.getElementById('cfgTeacherSelect').value.trim();
  state.config.autoFocusEnabled = document.getElementById('cfgAutoFocus').checked;
  saveConfig(state.config);
  updateAutoFocusBtnUi();
  updateGoogleAuthUi(false);
  settingsDialog.close();
  setSyncText('連線測試中…');
  await Promise.all([syncSchoolTimetable(true), syncPersonalAll()]);
  showToast('設定已儲存並同步');
});

document.getElementById('testConnBtn')?.addEventListener('click', async () => {
  const sUrl = document.getElementById('cfgSchoolUrl').value.trim();
  const sTok = document.getElementById('cfgSchoolToken').value.trim();
  const pUrl = document.getElementById('cfgPersonalUrl').value.trim();
  const pTok = document.getElementById('cfgPersonalToken').value.trim();
  const msgs = [];
  if (sUrl && sTok) {
    try {
      const r = await pingSchoolApi(sUrl, sTok);
      msgs.push(`學校課表：成功 (${r.school || 'OK'})`);
    } catch (err) {
      msgs.push(`學校課表：失敗 (${err.message})`);
    }
  }
  if (pUrl && pTok) {
    try {
      const r = await pingPersonalApi(pUrl, pTok);
      msgs.push(`個人日曆/待辦：成功 (${r.calendarCount} 日曆, ${r.taskListCount} 清單)`);
    } catch (err) {
      msgs.push(`個人日曆/待辦：失敗 (${err.message})`);
    }
  }
  showToast(msgs.length ? msgs.join(' ｜ ') : '請先填入 API 網址與 Token');
});

document.getElementById('copySetupUrlBtn')?.addEventListener('click', async () => {
  const url = buildSetupHashUrl(state.config);
  try {
    await navigator.clipboard.writeText(url);
    showToast('已複製平板一鍵設定連結');
  } catch {
    showToast('複製失敗，請手動儲存後複製');
  }
});

document.getElementById('taskEditForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const editing = state.ui.editingTask;
  if (!editing) return;
  const title = document.getElementById('editTaskTitle').value.trim();
  const notes = document.getElementById('editTaskNotes').value.trim();
  const due = document.getElementById('editTaskDue').value;
  if (!title) return;

  editing.task.title = title;
  editing.task.notes = notes;
  editing.task.due = due;
  taskEditDialog.close();
  renderAll();

  if (!isPersonalConnected()) return;
  try {
    await executePersonalMutation({
      action: 'updateTask',
      taskListId: editing.listId,
      taskId: editing.task.id,
      title,
      notes,
      due
    });
    saveSwrCache('personal', state.personal);
    showToast('已更新待辦');
  } catch (err) {
    showToast(`更新失敗：${err.message}`, 'error');
  }
});

// 啟動渲染與計時器
const petOverlay = createPetOverlay({
  getActivePageEl: () => pages[state.ui.activePage] || pages[1],
  getContext: () => {
    const focus = computePetFocusState(
      state.now,
      state.config.selectedTeacher,
      state.timetable,
      state.personal.events,
      state.config.hiddenCalendarIds
    );
    return {
      activePage: state.ui.activePage,
      ...focus,
      isRestTime: !focus.hasFocusTarget && (state.now.getDay() === 0 || state.now.getDay() === 6 || state.now.getHours() >= 16)
    };
  },
  initialEnabled: state.config.petEnabled !== false
});
window.__tabletPet = petOverlay;

function updatePetBtnUi() {
  if (!petToggleBtn) return;
  const on = state.config.petEnabled !== false;
  petToggleBtn.classList.toggle('is-active', on);
  petToggleBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
}

petToggleBtn?.addEventListener('click', () => {
  const next = state.config.petEnabled === false;
  state.config.petEnabled = next;
  saveConfig(state.config);
  updatePetBtnUi();
  petOverlay.setEnabled(next);
  showToast(next ? '已喚出三花小貓' : '已讓小貓去休息');
});

function tickClock(forceCheck = false) {
  const now = new Date();
  state.now = now;
  const clockEl = document.querySelector('.clock-time');
  if (clockEl) {
    const clk = formatClock12Parts(now);
    clockEl.innerHTML = `<span class="clock-ampm">${clk.period}</span>${clk.hour}:${clk.minute}<span class="clock-sec">:${clk.second}</span>`;
  }
  const ymd = formatYmd(now);
  const minuteKey = `${ymd} ${now.getHours()}:${now.getMinutes()}`;
  if (ymd !== lastYmd) {
    if (formatYmd(state.ui.calendarCursor) === lastYmd) state.ui.calendarCursor = new Date(now);
    if (state.ui.calendarSelectedYmd === lastYmd) state.ui.calendarSelectedYmd = ymd;
    state.ui.timetableMonday = getMondayOfWeek(now);
    lastYmd = ymd;
    syncPersonalAll();
  }
  if (forceCheck || minuteKey !== lastMinuteKey) {
    lastMinuteKey = minuteKey;
    renderAll();
    runAutoFocusCheck();
  }
}

['pointerdown', 'keydown'].forEach((evt) => {
  window.addEventListener(evt, () => { lastUserActivityAt = Date.now(); }, { passive: true });
});

function clearTasksPollTimer() {
  if (tasksPollTimer) {
    clearTimeout(tasksPollTimer);
    tasksPollTimer = 0;
  }
}

async function attemptSilentTokenRefresh(acc, { force = false } = {}) {
  if (!acc || !state.config.googleClientId) return false;
  if (silentRefreshBlocked) return false;
  const emailKey = String(acc.email || '').trim().toLowerCase();
  if (refreshTokenInFlight) {
    await refreshTokenInFlight;
    const latest = getGoogleAccounts().find((a) => String(a.email || '').trim().toLowerCase() === emailKey);
    if (latest && isAccountSessionValid(latest)) return true;
    if (silentRefreshBlocked) return false;
  }
  const nowMs = Date.now();
  const lastTry = silentRefreshTryAtByEmail.get(emailKey) || 0;
  if (!force && nowMs - lastTry < SILENT_REFRESH_COOLDOWN_MS) return false;
  silentRefreshTryAtByEmail.set(emailKey, nowMs);
  refreshTokenInFlight = (async () => {
    try {
      await signInGoogleAccount(state.config.googleClientId, {
        silent: true,
        loginHint: acc.email,
        isPrimary: Boolean(acc.isPrimary)
      });
      return true;
    } catch (err) {
      const code = String(err?.gisCode || '');
      if (
        ['popup_failed_to_open', 'interaction_required', 'login_required', 'popup_closed', 'timeout'].includes(code) ||
        /popup|interaction|login_required/i.test(err?.message || '')
      ) {
        silentRefreshBlocked = true;
      }
      return false;
    } finally {
      refreshTokenInFlight = null;
    }
  })();
  return refreshTokenInFlight;
}

function scheduleNextTasksPoll({ isRateLimit = false, retryAfterMs = 0 } = {}) {
  clearTasksPollTimer();
  if (document.hidden || navigator.onLine === false) return;
  const nowMs = Date.now();
  if (nowMs < googleTasksRateLimitedUntil) {
    tasksPollTimer = setTimeout(() => {
      tasksPollTimer = 0;
      syncTasksOnly();
    }, Math.max(1000, googleTasksRateLimitedUntil - nowMs));
    return;
  }
  const idle = nowMs - lastUserActivityAt > IDLE_THRESHOLD_MS;
  const jitter = (isRateLimit || tasksPollErrorStreak > 0) ? (Math.random() * 0.4 - 0.2) : 0;
  const delay = computeTasksPollDelayMs({
    authMode: state.config.personalAuthMode,
    activePage: state.ui.activePage,
    hidden: document.hidden,
    idle,
    errorStreak: tasksPollErrorStreak,
    isRateLimit,
    retryAfterMs,
    jitterRatio: jitter
  });
  tasksPollTimer = setTimeout(() => {
    tasksPollTimer = 0;
    syncTasksOnly();
  }, delay);
}

async function syncTasksOnly({ force = false, bypassThrottle = force, fullLists = force } = {}) {
  if (!force && document.hidden) {
    clearTasksPollTimer();
    return;
  }
  if (navigator.onLine === false) {
    clearTasksPollTimer();
    return;
  }
  const nowMs = Date.now();
  if (nowMs < googleTasksRateLimitedUntil && !force) {
    scheduleNextTasksPoll();
    return;
  }
  if (tasksSyncInFlight) {
    if (bypassThrottle || fullLists) {
      pendingTasksSyncOpts = { force, bypassThrottle, fullLists };
      if (tasksSyncAbortController) tasksSyncAbortController.abort();
    }
    return;
  }
  if (!bypassThrottle && nowMs - lastTasksSyncAt < 2500) {
    scheduleNextTasksPoll();
    return;
  }

  clearTasksPollTimer();
  tasksSyncInFlight = true;
  lastTasksSyncAt = nowMs;
  const reqSeq = ++tasksReqSeq;
  tasksSyncAbortController = new AbortController();
  const signal = tasksSyncAbortController.signal;

  let shouldReschedule = true;
  let lastRateLimitErr = null;
  let retriedAuth = false;

  try {
    let res = null;
    if (state.config.personalAuthMode === 'google') {
      if (!state.config.googleClientId) {
        shouldReschedule = false;
        return;
      }
      let primary = getPrimaryGoogleAccount();
      if (!primary) {
        shouldReschedule = false;
        return;
      }

      const exp = Number(primary.expiresAt);
      const hasValidExp = Number.isFinite(exp) && exp > 0;
      const needsRefresh =
        !isAccountSessionValid(primary) ||
        (hasValidExp && exp - Date.now() <= TOKEN_PROACTIVE_REFRESH_MS);

      if (needsRefresh) {
        await attemptSilentTokenRefresh(primary, { force: false });
        primary = getPrimaryGoogleAccount();
      }
      if (!primary || !isAccountSessionValid(primary)) {
        updateGoogleAuthUi(true);
        shouldReschedule = false;
        return;
      }

      const runGoogleTasksFetch = async () => {
        const cachedLists = state.personal.taskLists || [];
        if (!fullLists && !state.personal.isDemo && cachedLists.length > 0) {
          const activeListId = cachedLists.some((l) => l.id === state.config.activeTaskListId)
            ? state.config.activeTaskListId
            : cachedLists[0].id;
          const etagKey = `${primary.email || 'primary'}:${activeListId}`;
          const sentEtag = disableConditionalEtag ? '' : (taskListEtags.get(etagKey) || '');
          try {
            const listRes = await fetchGoogleTaskListItems(primary.accessToken, activeListId, sentEtag, { signal });
            if (reqSeq !== tasksReqSeq) return { handled: true };
            tasksPollErrorStreak = 0;
            if (listRes.etag) taskListEtags.set(etagKey, listRes.etag);
            else taskListEtags.delete(etagKey);
            if (listRes.notModified) return { handled: true };
            const prevItems = (state.personal.tasksByList && state.personal.tasksByList[activeListId]) || [];
            if (JSON.stringify(prevItems) !== JSON.stringify(listRes.items)) {
              tasksCommitSeq += 1;
              listCommitSeq.set(activeListId, tasksCommitSeq);
              state.personal = {
                ...state.personal,
                tasksByList: { ...(state.personal.tasksByList || {}), [activeListId]: listRes.items },
                isDemo: false
              };
              saveSwrCache('personal', state.personal);
              state.ui.lastSyncAt = new Date();
              setSyncText(`已同步 ${formatTime12(new Date())}`);
              renderAll();
            }
            return { handled: true };
          } catch (err) {
            if (err && err.name === 'AbortError') throw err;
            if (sentEtag && (err?.status === 412 || err instanceof TypeError)) {
              taskListEtags.delete(etagKey);
              if (err instanceof TypeError) disableConditionalEtag = true;
            }
            if (err?.status === 404 || err?.status === 400) {
              taskListEtags.delete(etagKey);
              const fullRes = await fetchGoogleTasksData(primary.accessToken, { signal });
              tasksPollErrorStreak = 0;
              return { handled: false, res: fullRes };
            }
            throw err;
          }
        }
        if (fullLists) taskListEtags.clear();
        const fullRes = await fetchGoogleTasksData(primary.accessToken, { signal });
        tasksPollErrorStreak = 0;
        return { handled: false, res: fullRes };
      };

      while (true) {
        try {
          const outcome = await runGoogleTasksFetch();
          if (outcome.handled) return;
          res = outcome.res;
          break;
        } catch (err) {
          if (err && err.code === 'AUTH_EXPIRED' && !retriedAuth) {
            retriedAuth = true;
            invalidateGoogleAccountSession(primary.email);
            taskListEtags.clear();
            const refreshed = await attemptSilentTokenRefresh(primary, { force: true });
            primary = getPrimaryGoogleAccount();
            if (refreshed && primary && isAccountSessionValid(primary)) {
              continue;
            }
            updateGoogleAuthUi(true);
            shouldReschedule = false;
            return;
          }
          throw err;
        }
      }
    } else {
      if (!state.config.personalUrl || !state.config.personalToken) {
        shouldReschedule = false;
        return;
      }
      const cachedLists = state.personal.taskLists || [];
      if (!fullLists && !state.personal.isDemo && cachedLists.length > 0) {
        const activeListId = cachedLists.some((l) => l.id === state.config.activeTaskListId)
          ? state.config.activeTaskListId
          : cachedLists[0].id;
        const listRes = await fetchTasksOnly(state.config.personalUrl, state.config.personalToken, {
          listId: activeListId,
          signal
        });
        if (reqSeq !== tasksReqSeq) return;
        tasksPollErrorStreak = 0;
        if (Array.isArray(listRes?.items)) {
          const prevItems = (state.personal.tasksByList && state.personal.tasksByList[activeListId]) || [];
          if (JSON.stringify(prevItems) !== JSON.stringify(listRes.items)) {
            tasksCommitSeq += 1;
            listCommitSeq.set(activeListId, tasksCommitSeq);
            state.personal = {
              ...state.personal,
              tasksByList: { ...(state.personal.tasksByList || {}), [activeListId]: listRes.items },
              isDemo: false
            };
            saveSwrCache('personal', state.personal);
            state.ui.lastSyncAt = new Date();
            setSyncText(`已同步 ${formatTime12(new Date())}`);
            renderAll();
          }
          return;
        }
        res = listRes;
      } else {
        res = await fetchTasksOnly(state.config.personalUrl, state.config.personalToken, { signal });
      }
      tasksPollErrorStreak = 0;
    }

    if (reqSeq !== tasksReqSeq || !res || !res.taskLists) return;
    const prevSnap = JSON.stringify({
      taskLists: state.personal.taskLists || [],
      tasksByList: state.personal.tasksByList || {}
    });
    const nextSnap = JSON.stringify({
      taskLists: res.taskLists,
      tasksByList: res.tasksByList || {}
    });
    if (prevSnap !== nextSnap) {
      state.personal = {
        ...state.personal,
        taskLists: res.taskLists,
        tasksByList: res.tasksByList || {},
        isDemo: false
      };
      saveSwrCache('personal', state.personal);
      state.ui.lastSyncAt = new Date();
      setSyncText(`已同步 ${formatTime12(new Date())}`);
      renderAll();
    }
  } catch (err) {
    if (err && err.name === 'AbortError' && signal.aborted) return;
    tasksPollErrorStreak = Math.min(tasksPollErrorStreak + 1, 6);
    if (err && err.code === 'AUTH_EXPIRED') {
      taskListEtags.clear();
      updateGoogleAuthUi(true);
      shouldReschedule = false;
      return;
    }
    if (err && err.isRateLimit) {
      lastRateLimitErr = err;
      const delay = computeTasksPollDelayMs({
        isRateLimit: true,
        errorStreak: tasksPollErrorStreak,
        retryAfterMs: err.retryAfterMs,
        jitterRatio: Math.random() * 0.4 - 0.2
      });
      googleTasksRateLimitedUntil = Date.now() + delay;
    }
  } finally {
    tasksSyncInFlight = false;
    tasksSyncAbortController = null;
    const nextPending = pendingTasksSyncOpts;
    pendingTasksSyncOpts = null;
    if (nextPending) {
      syncTasksOnly(nextPending);
    } else if (shouldReschedule) {
      scheduleNextTasksPoll(
        lastRateLimitErr
          ? { isRateLimit: true, retryAfterMs: lastRateLimitErr.retryAfterMs }
          : {}
      );
    }
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    clearTasksPollTimer();
    if (tasksSyncAbortController) tasksSyncAbortController.abort();
  } else {
    tickClock(true);
    syncTasksOnly({ bypassThrottle: true, fullLists: false });
  }
});

window.addEventListener('online', () => {
  if (!document.hidden) {
    syncTasksOnly({ force: false, bypassThrottle: true, fullLists: true });
  }
});

updatePetBtnUi();
updateAutoFocusBtnUi();
updateGoogleAuthUi(false);
renderAll();
ignoreSnapUntil = Date.now() + 600;
actions.goToPage(1, true);
window.addEventListener('load', () => {
  if (state.ui.activePage === 1) actions.goToPage(1, true);
}, { once: true });
syncSchoolTimetable(false);
syncPersonalAll();

setInterval(() => tickClock(false), 1000);

setInterval(() => syncSchoolTimetable(false), 90 * 1000);
scheduleNextTasksPoll();
setInterval(() => syncPersonalAll(), 2 * 60 * 1000);
