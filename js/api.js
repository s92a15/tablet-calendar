import { isAccountSessionValid } from './google-auth.js';

const GOOGLE_CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3';
const GOOGLE_TASKS_API_BASE = 'https://tasks.googleapis.com/tasks/v1';

// ---------------------------------------------------------------------------
// GAS (Google Apps Script) Backend Helpers
// ---------------------------------------------------------------------------

export async function fetchGasJson(gasUrl, params = {}, options = {}) {
  if (!gasUrl) {
    throw new Error('GAS endpoint URL is required.');
  }

  const url = new URL(gasUrl);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  }

  const resp = await fetch(url.toString(), {
    method: 'GET',
    headers: { Accept: 'application/json' },
    ...options,
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(`GAS request failed (${resp.status}): ${text || resp.statusText}`);
  }

  return resp.json();
}

export async function postGasJson(gasUrl, payload = {}, options = {}) {
  if (!gasUrl) {
    throw new Error('GAS endpoint URL is required.');
  }

  const resp = await fetch(gasUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    ...options,
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(`GAS POST failed (${resp.status}): ${text || resp.statusText}`);
  }

  return resp.json();
}

export async function fetchGasBootstrap(gasUrl, startIso, endIso) {
  return fetchGasJson(gasUrl, {
    action: 'bootstrap',
    start: startIso,
    end: endIso,
  });
}

// ---------------------------------------------------------------------------
// Google Tasks Helpers
// ---------------------------------------------------------------------------

export function mapGoogleTaskItem(item, listMeta = {}) {
  return {
    id: item?.id || '',
    listId: listMeta.id || '',
    listTitle: listMeta.title || '',
    title: item?.title || '(Untitled task)',
    notes: item?.notes || '',
    status: item?.status || 'needsAction',
    completed: item?.status === 'completed',
    due: item?.due ? String(item.due).slice(0, 10) : '',
    updated: item?.updated || '',
    parent: item?.parent || '',
    position: item?.position || '',
  };
}

async function googleApiFetch(url, accessToken, options = {}) {
  const resp = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
      ...(options.headers || {}),
    },
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    const err = new Error(
      `Google API error (${resp.status}): ${text || resp.statusText}`
    );
    err.status = resp.status;
    throw err;
  }

  if (resp.status === 204) return null;
  return resp.json();
}

export async function fetchGoogleTasks(accessToken, { showCompleted = false } = {}) {
  const listData = await googleApiFetch(
    `${GOOGLE_TASKS_API_BASE}/users/@me/lists?maxResults=100`,
    accessToken
  );

  const taskLists = (listData?.items || []).map((list) => ({
    id: list.id,
    title: list.title || 'Tasks',
    updated: list.updated || '',
  }));

  const perListResults = await Promise.all(
    taskLists.map(async (list) => {
      const qs = new URLSearchParams({
        maxResults: '100',
        showCompleted: showCompleted ? 'true' : 'false',
        showHidden: 'false',
      });
      const data = await googleApiFetch(
        `${GOOGLE_TASKS_API_BASE}/lists/${encodeURIComponent(list.id)}/tasks?${qs.toString()}`,
        accessToken
      );
      return (data?.items || [])
        .filter((item) => item && !item.deleted)
        .map((item) => mapGoogleTaskItem(item, list));
    })
  );

  const tasks = perListResults.flat();
  return { taskLists, tasks };
}

// ---------------------------------------------------------------------------
// Google Calendar Helpers (Single & Multi-Account)
// ---------------------------------------------------------------------------

function normalizeEmailKey(email) {
  return String(email || '').trim().toLowerCase();
}

function namespaceId(email, id) {
  const raw = String(id || '');
  if (!email) return raw;
  const prefix = `${email}::`;
  return raw.startsWith(prefix) ? raw : `${prefix}${raw}`;
}

function compareEventsChronologically(a, b) {
  const aMs = Date.parse(a?.start || '');
  const bMs = Date.parse(b?.start || '');
  const aValid = !Number.isNaN(aMs);
  const bValid = !Number.isNaN(bMs);

  if (aValid && bValid && aMs !== bMs) {
    return aMs - bMs;
  }

  const startCmp = String(a?.start || '').localeCompare(String(b?.start || ''));
  if (startCmp !== 0) return startCmp;

  return String(a?.id || '').localeCompare(String(b?.id || ''));
}

export function mapGoogleCalendarEvent(ev, calMeta = {}) {
  const allDay = Boolean(ev?.start?.date && !ev?.start?.dateTime);
  const start = allDay ? `${ev.start.date}T00:00:00` : (ev?.start?.dateTime || '');
  const end = allDay ? `${ev.end.date}T00:00:00` : (ev?.end?.dateTime || '');
  const accountEmail = calMeta.accountEmail || '';
  const calendarId = calMeta.id || '';
  const rawEventId = ev?.id || '';

  const namespacedEventId = accountEmail
    ? namespaceId(accountEmail, `${calMeta.rawId || calendarId || 'cal'}::${rawEventId}`)
    : rawEventId;

  return {
    id: namespacedEventId,
    rawId: rawEventId,
    calendarId,
    rawCalendarId: calMeta.rawId || calendarId,
    calendarName: calMeta.name || calMeta.summary || '',
    calendarColor: calMeta.color || calMeta.backgroundColor || '#d95f43',
    isAllDay: allDay,
    title: ev?.summary || '(No title)',
    description: ev?.description || '',
    location: ev?.location || '',
    htmlLink: ev?.htmlLink || '',
    status: ev?.status || 'confirmed',
    colorId: ev?.colorId || '',
    allDay,
    start,
    end,
    accountEmail,
    accountLabel: calMeta.accountLabel || '',
    accountColorKey: calMeta.accountColorKey || '',
    isPrimaryAccount: calMeta.isPrimaryAccount !== false,
  };
}

export async function fetchGoogleCalendarRange(
  accessToken,
  startIso,
  endIso,
  accountMeta = null
) {
  const calListData = await googleApiFetch(
    `${GOOGLE_CALENDAR_API_BASE}/users/me/calendarList?maxResults=250`,
    accessToken
  );

  const hasAccountMeta = Boolean(accountMeta && accountMeta.email);
  const accountEmail = hasAccountMeta ? String(accountMeta.email) : '';
  const accountLabel = hasAccountMeta ? String(accountMeta.label || '') : '';
  const accountColorKey = hasAccountMeta ? String(accountMeta.colorKey || '') : '';
  const isPrimaryAccount = hasAccountMeta
    ? accountMeta.isPrimary !== false
    : true;

  const calendars = (calListData?.items || []).map((c) => {
    const rawId = c.id;
    const id = hasAccountMeta ? `${accountEmail}::${rawId}` : rawId;
    return {
      id,
      rawId,
      summary: c.summaryOverride || c.summary || rawId,
      backgroundColor: c.backgroundColor || '#4285f4',
      foregroundColor: c.foregroundColor || '#ffffff',
      primary: Boolean(c.primary),
      accessRole: c.accessRole || 'reader',
      selected: c.selected !== false,
      accountEmail,
      accountLabel,
      accountColorKey,
      isPrimaryAccount,
    };
  });

  const eventBatches = await Promise.all(
    calendars.map(async (cal) => {
      const qs = new URLSearchParams({
        timeMin: startIso,
        timeMax: endIso,
        singleEvents: 'true',
        orderBy: 'startTime',
        maxResults: '2500',
      });

      const data = await googleApiFetch(
        `${GOOGLE_CALENDAR_API_BASE}/calendars/${encodeURIComponent(cal.rawId)}/events?${qs.toString()}`,
        accessToken
      );

      return (data?.items || [])
        .filter((ev) => ev && ev.status !== 'cancelled')
        .map((ev) => mapGoogleCalendarEvent(ev, cal));
    })
  );

  const events = eventBatches.flat().sort(compareEventsChronologically);
  return { calendars, events };
}

function normalizeCalendarForAccount(cal, account) {
  const email = String(account?.email || cal?.accountEmail || '');
  const rawId = cal?.rawId || cal?.id || '';
  const id = email ? namespaceId(email, cal?.id || rawId) : String(cal?.id || '');
  return {
    ...cal,
    id,
    rawId,
    accountEmail: email,
    accountLabel:
      cal?.accountLabel !== undefined && cal?.accountLabel !== ''
        ? cal.accountLabel
        : String(account?.label || ''),
    accountColorKey:
      cal?.accountColorKey !== undefined && cal?.accountColorKey !== ''
        ? cal.accountColorKey
        : String(account?.colorKey || ''),
    isPrimaryAccount: account
      ? account.isPrimary !== false
      : cal?.isPrimaryAccount !== false,
  };
}

function normalizeEventForAccount(ev, account) {
  const email = String(account?.email || ev?.accountEmail || '');
  const rawId = ev?.rawId || ev?.id || '';
  const id = email ? namespaceId(email, ev?.id || rawId) : String(ev?.id || '');
  const rawCalendarId = ev?.rawCalendarId || ev?.calendarId || '';
  const calendarId =
    email && ev?.calendarId
      ? namespaceId(email, ev.calendarId)
      : String(ev?.calendarId || '');

  return {
    ...ev,
    id,
    rawId,
    calendarId,
    rawCalendarId,
    accountEmail: email,
    accountLabel:
      ev?.accountLabel !== undefined && ev?.accountLabel !== ''
        ? ev.accountLabel
        : String(account?.label || ''),
    accountColorKey:
      ev?.accountColorKey !== undefined && ev?.accountColorKey !== ''
        ? ev.accountColorKey
        : String(account?.colorKey || ''),
    isPrimaryAccount: account
      ? account.isPrimary !== false
      : ev?.isPrimaryAccount !== false,
  };
}

export function mergeMultiAccountCalendarResults(
  accountResults = [],
  previousPersonal = null
) {
  const orderedResults = [...accountResults].sort((a, b) => {
    const aPrimary = a?.account?.isPrimary ? 1 : 0;
    const bPrimary = b?.account?.isPrimary ? 1 : 0;
    return bPrimary - aPrimary;
  });

  const prevCalendars = Array.isArray(previousPersonal?.calendars)
    ? previousPersonal.calendars
    : [];
  const prevEvents = Array.isArray(previousPersonal?.events)
    ? previousPersonal.events
    : [];

  const mergedCalendars = [];
  const mergedEvents = [];
  const seenCalendarIds = new Set();
  const seenEventIds = new Set();
  const failedAccounts = [];

  for (const result of orderedResults) {
    const account = result?.account || {};
    const email = String(account.email || '');
    const emailKey = normalizeEmailKey(email);

    if (result?.ok) {
      const cals = Array.isArray(result.calendars) ? result.calendars : [];
      const evs = Array.isArray(result.events) ? result.events : [];

      for (const cal of cals) {
        const normalized = normalizeCalendarForAccount(cal, account);
        if (!seenCalendarIds.has(normalized.id)) {
          seenCalendarIds.add(normalized.id);
          mergedCalendars.push(normalized);
        }
      }

      for (const ev of evs) {
        const normalized = normalizeEventForAccount(ev, account);
        if (!seenEventIds.has(normalized.id)) {
          seenEventIds.add(normalized.id);
          mergedEvents.push(normalized);
        }
      }
    } else {
      if (email) {
        failedAccounts.push(email);
      }

      const cachedCals = prevCalendars.filter(
        (c) => normalizeEmailKey(c?.accountEmail) === emailKey
      );
      const cachedEvs = prevEvents.filter(
        (e) => normalizeEmailKey(e?.accountEmail) === emailKey
      );

      for (const cal of cachedCals) {
        const normalized = normalizeCalendarForAccount(cal, account);
        if (!seenCalendarIds.has(normalized.id)) {
          seenCalendarIds.add(normalized.id);
          mergedCalendars.push(normalized);
        }
      }

      for (const ev of cachedEvs) {
        const normalized = normalizeEventForAccount(ev, account);
        if (!seenEventIds.has(normalized.id)) {
          seenEventIds.add(normalized.id);
          mergedEvents.push(normalized);
        }
      }
    }
  }

  mergedEvents.sort(compareEventsChronologically);

  return {
    calendars: mergedCalendars,
    events: mergedEvents,
    failedAccounts,
  };
}

export async function fetchMultiGoogleCalendarRange(
  accounts = [],
  startIso,
  endIso,
  previousPersonal = null
) {
  const accountResults = await Promise.all(
    accounts.map(async (account) => {
      if (!isAccountSessionValid(account)) {
        return {
          account,
          ok: false,
          calendars: [],
          events: [],
          error: 'Account session is missing or expired.',
        };
      }

      try {
        const { calendars, events } = await fetchGoogleCalendarRange(
          account.accessToken,
          startIso,
          endIso,
          account
        );
        return {
          account,
          ok: true,
          calendars,
          events,
        };
      } catch (err) {
        return {
          account,
          ok: false,
          calendars: [],
          events: [],
          error: err?.message || 'Failed to fetch Google Calendar range.',
        };
      }
    })
  );

  return mergeMultiAccountCalendarResults(accountResults, previousPersonal);
}

export async function fetchMultiGooglePersonalBootstrap(
  accounts = [],
  startIso,
  endIso,
  previousPersonal = null
) {
  const primaryAccount =
    accounts.find((acc) => acc?.isPrimary) || accounts[0] || null;

  const calendarPromise = fetchMultiGoogleCalendarRange(
    accounts,
    startIso,
    endIso,
    previousPersonal
  );

  const tasksPromise = (async () => {
    if (!primaryAccount || !isAccountSessionValid(primaryAccount)) {
      return {
        ok: false,
        taskLists: Array.isArray(previousPersonal?.taskLists)
          ? previousPersonal.taskLists
          : [],
        tasks: Array.isArray(previousPersonal?.tasks)
          ? previousPersonal.tasks
          : [],
      };
    }

    try {
      const { taskLists, tasks } = await fetchGoogleTasks(
        primaryAccount.accessToken
      );
      return { ok: true, taskLists, tasks };
    } catch {
      return {
        ok: false,
        taskLists: Array.isArray(previousPersonal?.taskLists)
          ? previousPersonal.taskLists
          : [],
        tasks: Array.isArray(previousPersonal?.tasks)
          ? previousPersonal.tasks
          : [],
      };
    }
  })();

  const [calendarResult, tasksResult] = await Promise.all([
    calendarPromise,
    tasksPromise,
  ]);

  return {
    calendars: calendarResult.calendars,
    events: calendarResult.events,
    failedAccounts: calendarResult.failedAccounts,
    taskLists: tasksResult.taskLists,
    tasks: tasksResult.tasks,
    tasksOk: tasksResult.ok,
  };
}
