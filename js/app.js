/**
 * 平板電子日曆 PWA 主進入點 (js/app.js)
 */
import {
  fetchCalendarRange,
  fetchGoogleCalendarRange,
  fetchGooglePersonalBootstrap,
  fetchPersonalBootstrap,
  fetchTimetable,
  getDemoPersonalData,
  mutateGoogleTaskRest,
  mutateTask,
  pingPersonalApi,
  pingSchoolApi
} from './api.js';
import {
  getGoogleEmailHint,
  getGoogleSession,
  signInWithGoogle,
  signOutGoogle
} from './google-auth.js';
import { computeAutoFocusTarget } from './auto-focus.js';
import { fitAllPages, fitDetailDialog } from './auto-fit.js';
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
  isWithinNightWindow,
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
    activePage: 0,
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
const autoFocusBtn = document.getElementById('autoFocusBtn');
const wakeBtn = document.getElementById('wakeLockBtn');
const fsBtn = document.getElementById('fullscreenBtn');
const exitKioskBtn = document.getElementById('exitKioskBtn');
const settingsBtn = document.getElementById('settingsBtn');
const refreshBtn = document.getElementById('refreshBtn');
const nightVeil = document.getElementById('nightVeil');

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
  const session = getGoogleSession();
  if (session) {
    googleAuthBtn.textContent = session.email ? `Google (${session.email.split('@')[0]})` : 'Google 已連線';
    googleAuthBtn.classList.remove('is-expired');
  } else if (expired || getGoogleEmailHint()) {
    googleAuthBtn.textContent = '重新登入 Google';
    googleAuthBtn.classList.add('is-expired');
  } else {
    googleAuthBtn.textContent = '登入 Google';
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
  if (target.page === 1) {
    const todayYmd = formatYmd(state.now);
    if (state.ui.calendarMode !== 'day' || formatYmd(state.ui.calendarCursor) !== todayYmd) {
      state.ui.calendarMode = 'day';
      state.ui.calendarCursor = new Date(state.now);
      state.ui.calendarSelectedYmd = todayYmd;
      needsRender = true;
    }
  } else if (target.page === 2) {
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

const actions = {
  goToPage(idx) {
    const target = pages[idx];
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
    setActiveTab(idx);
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
        const t = ev.isAllDay ? '全天' : `${formatHm(ev.start)}–${formatHm(ev.end)}`;
        return `
          <div class="detail-event-card" style="border-left: 4px solid ${escapeHtml(ev.calendarColor || 'var(--color-accent)')}">
            <div class="tabular"><strong>${escapeHtml(t)}</strong> · ${escapeHtml(ev.calendarName || '')}</div>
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
    const timeStr = ev.isAllDay ? '全天行程' : `${formatYmd(new Date(ev.start))} ${formatHm(ev.start)} – ${formatHm(ev.end)}`;
    body.innerHTML = `
      <div class="detail-meta">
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
          <div class="tabular"><strong>日期：</strong>${escapeHtml(info.dateStr)} ${escapeHtml(info.dayName)} ${escapeHtml(info.period)}（${escapeHtml(info.timeStr)}）</div>
          <div><strong>調後接手：</strong>${escapeHtml(info.newSubject || '空堂')}（${escapeHtml(info.newTeacher || '無')}）</div>
          ${info.swapInfo && info.swapInfo.note ? `<div><strong>事由：</strong>${escapeHtml(info.swapInfo.note)}</div>` : ''}
        </div>
      `;
    } else {
      title.textContent = `${info.subject}（${info.className}）`;
      body.innerHTML = `
        <div class="detail-meta">
          <div class="tabular"><strong>時間：</strong>${escapeHtml(info.dateStr)} ${escapeHtml(info.dayName)} ${escapeHtml(info.period)}（${escapeHtml(info.timeStr)}）</div>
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
}

function renderAll() {
  renderTodayView(document.getElementById('pageToday'), state, actions);
  renderCalendarView(document.getElementById('pageCalendar'), state, actions);
  renderTimetableView(document.getElementById('pageTimetable'), state, actions);
  renderTasksView(document.getElementById('pageTasks'), state, actions);
  updateNightVeil();
  fitAllPages();
}

function updateNightVeil() {
  if (!nightVeil) return;
  const active =
    state.config.nightDimEnabled &&
    isWithinNightWindow(state.now, state.config.nightDimStart, state.config.nightDimEnd);
  nightVeil.classList.toggle('is-active', Boolean(active));
}

function setSyncText(text) {
  if (syncDot) syncDot.textContent = text;
}

async function syncSchoolTimetable(force = false) {
  if (!state.config.schoolUrl || !state.config.schoolToken) return;
  try {
    const data = await fetchTimetable(state.config.schoolUrl, state.config.schoolToken, force);
    if (data && data.ok) {
      state.timetable = data;
      saveSwrCache('timetable', data);
      state.ui.lastSyncAt = new Date();
      setSyncText(`已同步 ${formatHm(new Date().toISOString())}`);
      renderAll();
      runAutoFocusCheck();
    }
  } catch (err) {
    setSyncText('課表同步異常');
  }
}

async function syncPersonalAll() {
  const cur = state.ui.calendarCursor || new Date();
  const start = new Date(cur.getFullYear(), cur.getMonth(), 1);
  start.setDate(start.getDate() - 7);
  const end = new Date(cur.getFullYear(), cur.getMonth() + 2, 0);
  end.setDate(end.getDate() + 7);

  if (state.config.personalAuthMode === 'google') {
    if (!state.config.googleClientId) {
      updateGoogleAuthUi(false);
      return;
    }
    const session = await ensureGoogleAccessToken(true);
    if (!session) {
      updateGoogleAuthUi(true);
      return;
    }
    try {
      const data = await fetchGooglePersonalBootstrap(
        session.accessToken,
        start.toISOString(),
        end.toISOString()
      );
      if (data && data.ok) {
        state.personal = { ...data, isDemo: false };
        saveSwrCache('personal', state.personal);
        state.ui.lastSyncAt = new Date();
        setSyncText(`已同步 ${formatHm(new Date().toISOString())}`);
        updateGoogleAuthUi(false);
        renderAll();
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
    if (data && data.ok) {
      state.personal = { ...data, isDemo: false };
      saveSwrCache('personal', state.personal);
      state.ui.lastSyncAt = new Date();
      setSyncText(`已同步 ${formatHm(new Date().toISOString())}`);
      renderAll();
      runAutoFocusCheck();
    }
  } catch {
    setSyncText('個人資料同步異常');
  }
}

async function syncCalendarRangeForCursor() {
  const cur = state.ui.calendarCursor;
  const start = new Date(cur.getFullYear(), cur.getMonth(), 1);
  start.setDate(start.getDate() - 7);
  const end = new Date(cur.getFullYear(), cur.getMonth() + 2, 0);
  end.setDate(end.getDate() + 7);

  if (state.config.personalAuthMode === 'google') {
    const session = await ensureGoogleAccessToken(true);
    if (!session) return;
    try {
      const res = await fetchGoogleCalendarRange(session.accessToken, start.toISOString(), end.toISOString());
      if (res && res.ok) {
        state.personal.calendars = res.calendars;
        state.personal.events = res.events;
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
    if (res && res.ok) {
      state.personal.calendars = res.calendars;
      state.personal.events = res.events;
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

function refreshSettingsGoogleStatus() {
  const statusEl = document.getElementById('cfgGoogleStatus');
  const outBtn = document.getElementById('cfgGoogleSignOutBtn');
  const session = getGoogleSession();
  if (statusEl) {
    statusEl.textContent = session
      ? `已登入：${session.email || 'Google 帳號'}`
      : '尚未登入';
  }
  if (outBtn) outBtn.hidden = !session;
}

function populateSettingsForm() {
  document.getElementById('cfgSchoolUrl').value = state.config.schoolUrl || '';
  document.getElementById('cfgSchoolToken').value = state.config.schoolToken || '';
  document.getElementById('cfgGoogleClientId').value = state.config.googleClientId || '';
  document.getElementById('cfgPersonalUrl').value = state.config.personalUrl || '';
  document.getElementById('cfgPersonalToken').value = state.config.personalToken || '';
  document.getElementById('cfgAutoFocus').checked = Boolean(state.config.autoFocusEnabled);
  document.getElementById('cfgNightDim').checked = Boolean(state.config.nightDimEnabled);
  applyAuthModeUi(state.config.personalAuthMode || 'google');
  refreshSettingsGoogleStatus();

  const teacherSel = document.getElementById('cfgTeacherSelect');
  const teachers = (state.timetable && state.timetable.teachers) || [];
  teacherSel.innerHTML = `<option value="">請選擇教師…</option>` +
    teachers.map((t) => `<option value="${escapeHtml(t)}" ${t === state.config.selectedTeacher ? 'selected' : ''}>${escapeHtml(t)} 老師</option>`).join('');
}

function formatHm(isoStr) {
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// 綁定頂部導覽與對話框
navTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    pauseAutoFocusTemporarily();
    actions.goToPage(parseInt(tab.dataset.navPage, 10));
  });
});

bindHorizontalSnapSync(scroller, pages, (idx) => {
  if (Date.now() > ignoreSnapUntil && idx !== state.ui.activePage) {
    pauseAutoFocusTemporarily();
  }
  setActiveTab(idx);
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

async function handleInteractiveGoogleSignIn() {
  const clientId = (document.getElementById('cfgGoogleClientId')?.value || state.config.googleClientId || '').trim();
  if (!clientId) {
    actions.openSettings();
    showToast('請先填入 Google 用戶端編號', 'error');
    return;
  }
  state.config.googleClientId = clientId;
  state.config.personalAuthMode = 'google';
  saveConfig(state.config);
  try {
    await signInWithGoogle(clientId, { silent: false });
    refreshSettingsGoogleStatus();
    updateGoogleAuthUi(false);
    await syncPersonalAll();
    showToast('Google 帳號已登入並同步');
  } catch (err) {
    showToast(`Google 登入失敗：${err.message}`, 'error');
  }
}

googleAuthBtn?.addEventListener('click', handleInteractiveGoogleSignIn);
document.getElementById('cfgGoogleSignInBtn')?.addEventListener('click', handleInteractiveGoogleSignIn);
document.getElementById('cfgGoogleSignOutBtn')?.addEventListener('click', () => {
  signOutGoogle();
  refreshSettingsGoogleStatus();
  updateGoogleAuthUi(false);
  showToast('已登出 Google 帳號');
});

document.getElementById('settingsForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  state.config.schoolUrl = document.getElementById('cfgSchoolUrl').value.trim();
  state.config.schoolToken = document.getElementById('cfgSchoolToken').value.trim();
  state.config.googleClientId = document.getElementById('cfgGoogleClientId').value.trim();
  state.config.personalUrl = document.getElementById('cfgPersonalUrl').value.trim();
  state.config.personalToken = document.getElementById('cfgPersonalToken').value.trim();
  state.config.selectedTeacher = document.getElementById('cfgTeacherSelect').value.trim();
  state.config.autoFocusEnabled = document.getElementById('cfgAutoFocus').checked;
  state.config.nightDimEnabled = document.getElementById('cfgNightDim').checked;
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
updateAutoFocusBtnUi();
updateGoogleAuthUi(false);
renderAll();
syncSchoolTimetable(false);
syncPersonalAll();

setInterval(() => {
  state.now = new Date();
  const clockEl = document.querySelector('.clock-time');
  if (clockEl) {
    const hh = String(state.now.getHours()).padStart(2, '0');
    const mm = String(state.now.getMinutes()).padStart(2, '0');
    const ss = String(state.now.getSeconds()).padStart(2, '0');
    clockEl.innerHTML = `${hh}:${mm}<span class="clock-sec">:${ss}</span>`;
  }
  if (state.now.getSeconds() === 0) {
    renderAll();
    runAutoFocusCheck();
  }
}, 1000);

setInterval(() => syncSchoolTimetable(false), 90 * 1000);
setInterval(() => syncPersonalAll(), 5 * 60 * 1000);

if ('serviceWorker' in navigator) {
  let swRefreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (swRefreshing) return;
    swRefreshing = true;
    window.location.reload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then((reg) => reg.update()).catch(() => {});
  });
}
