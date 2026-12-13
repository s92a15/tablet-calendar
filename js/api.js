/**
 * 雙 GAS API 客戶端 (js/api.js)
 * 注意：對 GAS 的 GET 不加自訂 Header，POST 使用 text/plain;charset=utf-8，避免 CORS preflight。
 */

const REQUEST_TIMEOUT_MS = 18000;

async function fetchJsonWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      ...options,
      redirect: 'follow',
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    if (data && data.ok === false) {
      throw new Error(data.error || 'API 回傳錯誤');
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

function buildQueryUrl(baseUrl, params) {
  const u = new URL(baseUrl);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      u.searchParams.set(k, String(v));
    }
  });
  return u.toString();
}

export async function pingSchoolApi(schoolUrl, token) {
  const url = buildQueryUrl(schoolUrl, { action: 'ping', token });
  return fetchJsonWithTimeout(url);
}

export async function fetchTimetable(schoolUrl, token, force = false) {
  const url = buildQueryUrl(schoolUrl, {
    action: 'timetable',
    token,
    force: force ? '1' : '0'
  });
  return fetchJsonWithTimeout(url);
}

export async function pingPersonalApi(personalUrl, token) {
  const url = buildQueryUrl(personalUrl, { action: 'ping', token });
  return fetchJsonWithTimeout(url);
}

export async function fetchPersonalBootstrap(personalUrl, token, startStr, endStr) {
  const url = buildQueryUrl(personalUrl, {
    action: 'bootstrap',
    token,
    start: startStr,
    end: endStr
  });
  return fetchJsonWithTimeout(url);
}

export async function fetchCalendarRange(personalUrl, token, startStr, endStr) {
  const url = buildQueryUrl(personalUrl, {
    action: 'calendar',
    token,
    start: startStr,
    end: endStr
  });
  return fetchJsonWithTimeout(url);
}

export async function fetchTasksOnly(personalUrl, token) {
  const url = buildQueryUrl(personalUrl, { action: 'tasks', token });
  return fetchJsonWithTimeout(url);
}

export async function mutateTask(personalUrl, token, payload) {
  return fetchJsonWithTimeout(personalUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8'
    },
    body: JSON.stringify({
      ...payload,
      token
    })
  });
}

/**
 * Google Calendar REST API v3 單一事件轉換（純函式，可供單元測試）
 */
export function mapGoogleCalendarEvent(ev, calMeta) {
  const isAllDay = Boolean(ev && ev.start && ev.start.date && !ev.start.dateTime);
  const startRaw = isAllDay ? `${ev.start.date}T00:00:00` : ((ev && ev.start && ev.start.dateTime) || '');
  const endRaw = isAllDay ? `${ev.end.date}T00:00:00` : ((ev && ev.end && ev.end.dateTime) || '');
  return {
    id: `${calMeta.id}_${ev.id}_${startRaw}`,
    calendarId: calMeta.id,
    calendarName: calMeta.name,
    calendarColor: calMeta.color || '#d95f43',
    title: ev.summary || '(無標題)',
    description: ev.description || '',
    location: ev.location || '',
    start: startRaw,
    end: endRaw,
    isAllDay
  };
}

/**
 * Google Tasks REST API v1 單一待辦轉換（純函式，可供單元測試）
 */
export function mapGoogleTaskItem(t) {
  return {
    id: t.id,
    title: t.title || '',
    notes: t.notes || '',
    status: t.status || 'needsAction',
    completed: t.status === 'completed',
    due: t.due ? String(t.due).slice(0, 10) : '',
    updated: t.updated || '',
    position: t.position || ''
  };
}

async function fetchGoogleJson(url, accessToken, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(options.headers || {})
      },
      signal: controller.signal
    });
    if (res.status === 401) {
      const err = new Error('Google 登入已過期');
      err.code = 'AUTH_EXPIRED';
      throw err;
    }
    if (!res.ok) {
      throw new Error(`Google API HTTP ${res.status}`);
    }
    if (res.status === 204) return null;
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchGoogleCalendarRange(accessToken, startIso, endIso) {
  const listData = await fetchGoogleJson(
    'https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=reader',
    accessToken
  );
  const rawCals = (listData && listData.items) || [];
  const calendars = rawCals.map((c) => ({
    id: c.id,
    name: c.summaryOverride || c.summary || '日曆',
    color: c.backgroundColor || '#d95f43',
    isPrimary: Boolean(c.primary),
    hidden: Boolean(c.hidden)
  }));

  const visibleCals = calendars.filter((c) => !c.hidden);
  const settled = await Promise.allSettled(
    visibleCals.map(async (cal) => {
      const u = new URL(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal.id)}/events`);
      u.searchParams.set('singleEvents', 'true');
      u.searchParams.set('orderBy', 'startTime');
      u.searchParams.set('maxResults', '250');
      u.searchParams.set('timeMin', startIso);
      u.searchParams.set('timeMax', endIso);
      const evData = await fetchGoogleJson(u.toString(), accessToken);
      const items = (evData && evData.items) || [];
      return items.map((ev) => mapGoogleCalendarEvent(ev, cal));
    })
  );

  const events = [];
  for (const r of settled) {
    if (r.status === 'fulfilled') {
      events.push(...r.value);
    } else if (r.reason && r.reason.code === 'AUTH_EXPIRED') {
      throw r.reason;
    }
  }

  events.sort((a, b) => (a.start < b.start ? -1 : (a.start > b.start ? 1 : 0)));
  return { ok: true, calendars, events };
}

export async function fetchGooglePersonalBootstrap(accessToken, startIso, endIso) {
  const [calRes, listsRes] = await Promise.all([
    fetchGoogleCalendarRange(accessToken, startIso, endIso),
    fetchGoogleJson('https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=50', accessToken)
  ]);

  const rawLists = (listsRes && listsRes.items) || [];
  const taskLists = rawLists.map((l) => ({ id: l.id, title: l.title }));
  const tasksByList = {};

  await Promise.all(
    taskLists.map(async (l) => {
      const u = new URL(`https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(l.id)}/tasks`);
      u.searchParams.set('showCompleted', 'true');
      u.searchParams.set('showHidden', 'false');
      u.searchParams.set('maxResults', '100');
      const tData = await fetchGoogleJson(u.toString(), accessToken);
      const items = (tData && tData.items) || [];
      tasksByList[l.id] = items
        .filter((it) => it.title || it.status === 'completed')
        .map(mapGoogleTaskItem);
    })
  );

  return {
    ok: true,
    calendars: calRes.calendars,
    events: calRes.events,
    taskLists,
    tasksByList,
    serverTime: Date.now()
  };
}

export async function mutateGoogleTaskRest(accessToken, payload) {
  const listId = encodeURIComponent(payload.taskListId || '@default');
  const base = `https://tasks.googleapis.com/tasks/v1/lists/${listId}/tasks`;
  const normalizeDue = (d) => (d ? (/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d}T00:00:00.000Z` : d) : null);

  if (payload.action === 'toggleTask') {
    const task = await fetchGoogleJson(`${base}/${encodeURIComponent(payload.taskId)}`, accessToken, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: payload.completed ? 'completed' : 'needsAction',
        completed: payload.completed ? new Date().toISOString() : null
      })
    });
    return { ok: true, task: mapGoogleTaskItem(task) };
  }

  if (payload.action === 'createTask') {
    const body = { title: payload.title };
    if (payload.notes) body.notes = payload.notes;
    if (payload.due) body.due = normalizeDue(payload.due);
    const task = await fetchGoogleJson(base, accessToken, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return { ok: true, task: mapGoogleTaskItem(task) };
  }

  if (payload.action === 'updateTask') {
    const body = {};
    if (typeof payload.title === 'string') body.title = payload.title;
    if (typeof payload.notes === 'string') body.notes = payload.notes;
    if (payload.due !== undefined) body.due = normalizeDue(payload.due);
    const task = await fetchGoogleJson(`${base}/${encodeURIComponent(payload.taskId)}`, accessToken, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return { ok: true, task: mapGoogleTaskItem(task) };
  }

  if (payload.action === 'deleteTask') {
    await fetchGoogleJson(`${base}/${encodeURIComponent(payload.taskId)}`, accessToken, {
      method: 'DELETE'
    });
    return { ok: true, deletedId: payload.taskId };
  }

  throw new Error('未知的待辦操作');
}

/**
 * 尚未設定個人帳號 GAS API 時的範例資料（清楚標示為預覽模式）
 */
export function getDemoPersonalData(now = new Date()) {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();

  const mkIso = (dayOffset, hour, min) => {
    const dt = new Date(y, m, d + dayOffset, hour, min, 0);
    return dt.toISOString();
  };
  const mkYmd = (dayOffset) => {
    const dt = new Date(y, m, d + dayOffset);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  };

  return {
    isDemo: true,
    calendars: [
      { id: 'demo-primary', name: '個人主日曆（預覽）', color: '#d95f43', isPrimary: true, hidden: false },
      { id: 'demo-work', name: '校務與會議（預覽）', color: '#3b82f6', isPrimary: false, hidden: false },
      { id: 'demo-family', name: '家庭生活（預覽）', color: '#10b981', isPrimary: false, hidden: false }
    ],
    events: [
      {
        id: 'demo-ev-1',
        calendarId: 'demo-work',
        calendarName: '校務與會議（預覽）',
        calendarColor: '#3b82f6',
        title: '教師晨會與週三進修確認',
        description: '請於設定中連接個人帳號 GAS API 以載入真實 Google 日曆。',
        location: '視聽教室',
        start: mkIso(0, 8, 0),
        end: mkIso(0, 8, 35),
        isAllDay: false
      },
      {
        id: 'demo-ev-2',
        calendarId: 'demo-primary',
        calendarName: '個人主日曆（預覽）',
        calendarColor: '#d95f43',
        title: '領取網管設備耗材',
        description: '確認 HDMI 線材與平板立架數量。',
        location: '總務處',
        start: mkIso(0, 12, 20),
        end: mkIso(0, 13, 0),
        isAllDay: false
      },
      {
        id: 'demo-ev-3',
        calendarId: 'demo-family',
        calendarName: '家庭生活（預覽）',
        calendarColor: '#10b981',
        title: '全天：環境整潔評比週',
        description: '',
        location: '',
        start: mkIso(1, 0, 0),
        end: mkIso(2, 0, 0),
        isAllDay: true
      }
    ],
    taskLists: [
      { id: '@default', title: '我的待辦（預覽）' }
    ],
    tasksByList: {
      '@default': [
        { id: 'demo-t1', title: '連接個人帳號 Google Tasks GAS API', notes: '參考 gas-personal/個人帳號GAS部署指南.md', status: 'needsAction', completed: false, due: mkYmd(0) },
        { id: 'demo-t2', title: '確認下週調課通知單', notes: '', status: 'needsAction', completed: false, due: mkYmd(1) },
        { id: 'demo-t3', title: '將平板加入主畫面開啟全螢幕模式', notes: '', status: 'completed', completed: true, due: mkYmd(0) }
      ]
    }
  };
}
