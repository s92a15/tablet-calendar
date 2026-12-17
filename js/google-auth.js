const ACCOUNTS_STORAGE_KEY = 'tablet_cal_google_accounts_v2';
const LEGACY_SESSION_STORAGE_KEY = 'tablet_cal_google_session_v1';
const SESSION_BUFFER_MS = 30_000;
const PRIMARY_CALENDAR_URL =
  'https://www.googleapis.com/calendar/v3/users/me/calendarList/primary';

export const PRIMARY_SCOPES =
  'https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/tasks';
export const CALENDAR_SCOPE =
  'https://www.googleapis.com/auth/calendar.readonly';
export const ACCOUNT_COLOR_KEYS = ['1', '2', '3', '4', '5', '6'];

function getStorage() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function defaultLabelFromEmail(email) {
  const clean = String(email || '').trim();
  const atIndex = clean.indexOf('@');
  return atIndex > 0 ? clean.slice(0, atIndex) : clean || 'Account';
}

function normalizeAccountRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const email = String(raw.email || '').trim();
  if (!email) return null;

  const colorKey = ACCOUNT_COLOR_KEYS.includes(String(raw.colorKey))
    ? String(raw.colorKey)
    : ACCOUNT_COLOR_KEYS[0];

  const label = String(raw.label || '').trim() || defaultLabelFromEmail(email);

  return {
    email,
    label,
    colorKey,
    isPrimary: Boolean(raw.isPrimary),
    accessToken: String(raw.accessToken || ''),
    expiresAt: Number(raw.expiresAt) || 0,
  };
}

function ensureSinglePrimary(accounts) {
  if (!accounts.length) return [];
  let foundPrimary = false;
  const normalized = accounts.map((acc) => {
    if (acc.isPrimary && !foundPrimary) {
      foundPrimary = true;
      return { ...acc, isPrimary: true };
    }
    return { ...acc, isPrimary: false };
  });

  if (!foundPrimary) {
    normalized[0] = { ...normalized[0], isPrimary: true };
  }
  return normalized;
}

function saveGoogleAccounts(accounts) {
  const storage = getStorage();
  if (!storage) return;
  const cleaned = ensureSinglePrimary(
    accounts.map(normalizeAccountRecord).filter(Boolean)
  );
  try {
    storage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // Ignore quota or privacy-mode storage errors
  }
}

function pickNextUnusedColorKey(accounts) {
  const used = new Set(accounts.map((acc) => String(acc.colorKey)));
  const available = ACCOUNT_COLOR_KEYS.find((key) => !used.has(key));
  if (available) return available;
  return ACCOUNT_COLOR_KEYS[accounts.length % ACCOUNT_COLOR_KEYS.length];
}

function migrateLegacySessionIfNeeded(storage) {
  let rawV1 = null;
  try {
    rawV1 = storage.getItem(LEGACY_SESSION_STORAGE_KEY);
  } catch {
    return [];
  }
  if (!rawV1) return [];

  try {
    const parsed = JSON.parse(rawV1);
    const email = String(parsed?.email || parsed?.emailHint || '').trim();
    const accessToken = String(parsed?.accessToken || parsed?.access_token || '');
    const expiresAt = Number(parsed?.expiresAt || parsed?.expires_at) || 0;

    if (!email) {
      storage.removeItem(LEGACY_SESSION_STORAGE_KEY);
      return [];
    }

    const migrated = [
      {
        email,
        label: defaultLabelFromEmail(email),
        colorKey: '1',
        isPrimary: true,
        accessToken,
        expiresAt,
      },
    ];

    storage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(migrated));
    storage.removeItem(LEGACY_SESSION_STORAGE_KEY);
    return migrated;
  } catch {
    return [];
  }
}

async function resolveCanonicalEmail(accessToken) {
  const resp = await fetch(PRIMARY_CALENDAR_URL, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(
      `Failed to resolve Google account email (${resp.status}): ${text || resp.statusText}`
    );
  }

  const data = await resp.json();
  const email = String(data?.id || '').trim();
  if (!email) {
    throw new Error('Google primary calendar response did not include an email id.');
  }
  return email;
}

function revokeAccessToken(accessToken) {
  if (
    !accessToken ||
    typeof globalThis === 'undefined' ||
    !globalThis.google?.accounts?.oauth2?.revoke
  ) {
    return;
  }
  try {
    globalThis.google.accounts.oauth2.revoke(accessToken, () => {});
  } catch {
    // Best-effort revocation
  }
}

export function isGisReady() {
  return Boolean(
    typeof globalThis !== 'undefined' &&
      globalThis.google?.accounts?.oauth2?.initTokenClient
  );
}

export function isAccountSessionValid(acc) {
  if (!acc || typeof acc !== 'object') return false;
  if (!acc.accessToken) return false;
  return Number(acc.expiresAt) > Date.now() + SESSION_BUFFER_MS;
}

export function getGoogleAccounts() {
  const storage = getStorage();
  if (!storage) return [];

  let rawV2 = null;
  try {
    rawV2 = storage.getItem(ACCOUNTS_STORAGE_KEY);
  } catch {
    return [];
  }

  if (rawV2) {
    try {
      const parsed = JSON.parse(rawV2);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return ensureSinglePrimary(
          parsed.map(normalizeAccountRecord).filter(Boolean)
        );
      }
    } catch {
      // Fall through to check legacy v1 migration
    }
  }

  return migrateLegacySessionIfNeeded(storage);
}

export function getPrimaryGoogleAccount() {
  const accounts = getGoogleAccounts();
  if (!accounts.length) return null;
  return accounts.find((acc) => acc.isPrimary) || accounts[0] || null;
}

export function getGoogleSession() {
  const primary = getPrimaryGoogleAccount();
  return isAccountSessionValid(primary) ? primary : null;
}

export function getGoogleEmailHint() {
  const primary = getPrimaryGoogleAccount();
  return primary?.email || '';
}

export async function signInGoogleAccount(
  clientId,
  { silent = false, loginHint = '', isPrimary = false, forceSelect = false } = {}
) {
  if (!clientId) {
    throw new Error('Google OAuth clientId is required.');
  }
  if (!isGisReady()) {
    throw new Error('Google Identity Services (GIS) is not ready.');
  }

  const existingAccounts = getGoogleAccounts();
  const hintLower = normalizeEmail(loginHint);
  const matchedExisting = hintLower
    ? existingAccounts.find((a) => normalizeEmail(a.email) === hintLower)
    : null;

  const willBePrimary =
    Boolean(isPrimary) ||
    existingAccounts.length === 0 ||
    Boolean(matchedExisting?.isPrimary);

  const scope = willBePrimary ? PRIMARY_SCOPES : CALENDAR_SCOPE;

  const tokenResponse = await new Promise((resolve, reject) => {
    let settled = false;
    let silentTimer = 0;
    const finishResolve = (val) => {
      if (!settled) {
        settled = true;
        if (silentTimer) clearTimeout(silentTimer);
        resolve(val);
      }
    };
    const finishReject = (err) => {
      if (!settled) {
        settled = true;
        if (silentTimer) clearTimeout(silentTimer);
        reject(err);
      }
    };

    if (silent) {
      silentTimer = setTimeout(() => {
        const e = new Error('Google silent sign-in timed out.');
        e.gisCode = 'timeout';
        finishReject(e);
      }, 12000);
    }

    const tokenClient = globalThis.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope,
      callback: (resp) => {
        if (!resp || resp.error) {
          const e = new Error(resp?.error_description || resp?.error || 'Google sign-in failed.');
          e.gisCode = String(resp?.error || '');
          finishReject(e);
          return;
        }
        finishResolve(resp);
      },
      error_callback: (err) => {
        const e = new Error(err?.message || err?.type || 'Google sign-in popup error.');
        e.gisCode = String(err?.type || '');
        finishReject(e);
      },
    });

    if (forceSelect) {
      tokenClient.requestAccessToken({ prompt: 'select_account' });
    } else if (silent) {
      const reqOpts = { prompt: '' };
      if (loginHint) reqOpts.hint = loginHint;
      tokenClient.requestAccessToken(reqOpts);
    } else {
      const reqOpts = { prompt: loginHint ? '' : 'select_account' };
      if (loginHint) reqOpts.hint = loginHint;
      tokenClient.requestAccessToken(reqOpts);
    }
  });

  const accessToken = String(tokenResponse.access_token || '');
  if (!accessToken) {
    throw new Error('Google sign-in returned an empty access token.');
  }

  const expiresInSec = Number(tokenResponse.expires_in) || 3600;
  const expiresAt = Date.now() + expiresInSec * 1000;
  const canonicalEmail = await resolveCanonicalEmail(accessToken);
  const canonicalLower = normalizeEmail(canonicalEmail);

  const currentAccounts = getGoogleAccounts();
  const hasPrimary = currentAccounts.some((acc) => acc.isPrimary);
  const existingIdx = currentAccounts.findIndex(
    (acc) => normalizeEmail(acc.email) === canonicalLower
  );

  let updatedAccounts;
  let savedAccount;

  if (existingIdx >= 0) {
    const prev = currentAccounts[existingIdx];
    const shouldBePrimary = Boolean(isPrimary) || prev.isPrimary || !hasPrimary;
    savedAccount = {
      ...prev,
      email: canonicalEmail,
      accessToken,
      expiresAt,
      isPrimary: shouldBePrimary,
    };
    updatedAccounts = currentAccounts.map((acc, idx) => {
      if (idx === existingIdx) return savedAccount;
      return shouldBePrimary ? { ...acc, isPrimary: false } : acc;
    });
  } else {
    const shouldBePrimary = Boolean(isPrimary) || !hasPrimary;
    savedAccount = {
      email: canonicalEmail,
      label: defaultLabelFromEmail(canonicalEmail),
      colorKey: pickNextUnusedColorKey(currentAccounts),
      isPrimary: shouldBePrimary,
      accessToken,
      expiresAt,
    };
    updatedAccounts = shouldBePrimary
      ? [
          savedAccount,
          ...currentAccounts.map((acc) => ({ ...acc, isPrimary: false })),
        ]
      : [...currentAccounts, savedAccount];
  }

  saveGoogleAccounts(updatedAccounts);
  return (
    getGoogleAccounts().find((acc) => normalizeEmail(acc.email) === canonicalLower) ||
    savedAccount
  );
}

export function invalidateGoogleAccountSession(email) {
  const target = normalizeEmail(email);
  if (!target) return;
  const accounts = getGoogleAccounts();
  let changed = false;
  const updated = accounts.map((acc) => {
    if (normalizeEmail(acc.email) === target && (acc.accessToken || acc.expiresAt)) {
      changed = true;
      return { ...acc, accessToken: '', expiresAt: 0 };
    }
    return acc;
  });
  if (changed) saveGoogleAccounts(updated);
}

export function signInWithGoogle(clientId, opts = {}) {
  return signInGoogleAccount(clientId, {
    ...opts,
    isPrimary: true,
  });
}

export function updateGoogleAccountMeta(email, { label, colorKey } = {}) {
  const target = normalizeEmail(email);
  if (!target) return null;

  const accounts = getGoogleAccounts();
  let updated = null;

  const nextAccounts = accounts.map((acc) => {
    if (normalizeEmail(acc.email) !== target) return acc;
    const nextLabel =
      label !== undefined
        ? String(label).trim() || defaultLabelFromEmail(acc.email)
        : acc.label;
    const nextColorKey =
      colorKey !== undefined && ACCOUNT_COLOR_KEYS.includes(String(colorKey))
        ? String(colorKey)
        : acc.colorKey;

    updated = {
      ...acc,
      label: nextLabel,
      colorKey: nextColorKey,
    };
    return updated;
  });

  if (updated) {
    saveGoogleAccounts(nextAccounts);
  }
  return updated;
}

export function setPrimaryGoogleAccount(email) {
  const target = normalizeEmail(email);
  if (!target) return getGoogleAccounts();

  const accounts = getGoogleAccounts();
  if (!accounts.some((acc) => normalizeEmail(acc.email) === target)) {
    return accounts;
  }

  const nextAccounts = accounts.map((acc) => ({
    ...acc,
    isPrimary: normalizeEmail(acc.email) === target,
  }));

  saveGoogleAccounts(nextAccounts);
  return getGoogleAccounts();
}

export function removeGoogleAccount(email) {
  const target = normalizeEmail(email);
  const accounts = getGoogleAccounts();
  const toRemove = accounts.find((acc) => normalizeEmail(acc.email) === target);

  if (toRemove?.accessToken) {
    revokeAccessToken(toRemove.accessToken);
  }

  const remaining = accounts.filter((acc) => normalizeEmail(acc.email) !== target);
  const storage = getStorage();

  if (remaining.length === 0) {
    if (storage) {
      try {
        storage.removeItem(ACCOUNTS_STORAGE_KEY);
        storage.removeItem(LEGACY_SESSION_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
    }
    return [];
  }

  saveGoogleAccounts(remaining);
  return getGoogleAccounts();
}

export function signOutGoogle() {
  const accounts = getGoogleAccounts();
  for (const acc of accounts) {
    if (acc.accessToken) {
      revokeAccessToken(acc.accessToken);
    }
  }

  const storage = getStorage();
  if (storage) {
    try {
      storage.removeItem(ACCOUNTS_STORAGE_KEY);
      storage.removeItem(LEGACY_SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
}

export function clearGoogleSession(email = '') {
  const accounts = getGoogleAccounts();
  if (!accounts.length) return;

  const target = normalizeEmail(email);
  const nextAccounts = accounts.map((acc) => {
    if (target && normalizeEmail(acc.email) !== target) {
      return acc;
    }
    return {
      ...acc,
      accessToken: '',
      expiresAt: 0,
    };
  });

  saveGoogleAccounts(nextAccounts);
}
