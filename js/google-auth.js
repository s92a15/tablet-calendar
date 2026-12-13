/**
 * Google Identity Services (GIS) OAuth 2.0 管理模組 (js/google-auth.js)
 */

const SESSION_KEY = 'tablet_cal_google_session_v1';
const SCOPES = 'https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/tasks';

export function isGisReady() {
  return Boolean(window.google && window.google.accounts && window.google.accounts.oauth2);
}

export function getGoogleSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed.accessToken || !parsed.expiresAt) return null;
    // 預留 30 秒緩衝
    if (Date.now() >= parsed.expiresAt - 30 * 1000) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getGoogleEmailHint() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw);
    return parsed.email || '';
  } catch {
    return '';
  }
}

function saveGoogleSession(session) {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {}
}

export function clearGoogleSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {}
}

export function signInWithGoogle(clientId, { silent = false, loginHint = '' } = {}) {
  return new Promise((resolve, reject) => {
    if (!clientId) {
      reject(new Error('尚未設定 Google 用戶端編號'));
      return;
    }
    if (!isGisReady()) {
      reject(new Error('Google 登入元件尚未載入完成，請稍後再試'));
      return;
    }

    const hint = loginHint || getGoogleEmailHint();
    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPES,
      hint: hint || undefined,
      callback: async (resp) => {
        if (resp.error) {
          reject(new Error(resp.error_description || resp.error));
          return;
        }
        const expiresIn = Number(resp.expires_in || 3600);
        const session = {
          accessToken: resp.access_token,
          expiresAt: Date.now() + expiresIn * 1000,
          email: hint || ''
        };

        // 順帶讀取主日曆 id 作為帳號 email 提示（無需額外 scope）
        try {
          const calRes = await fetch('https://www.googleapis.com/calendar/v3/users/me/calendarList/primary', {
            headers: { Authorization: `Bearer ${resp.access_token}` }
          });
          if (calRes.ok) {
            const calJson = await calRes.json();
            if (calJson && calJson.id) session.email = calJson.id;
          }
        } catch {}

        saveGoogleSession(session);
        resolve(session);
      },
      error_callback: (err) => {
        reject(new Error((err && err.message) || 'Google 授權視窗已關閉或失敗'));
      }
    });

    const promptVal = silent ? '' : (hint ? '' : 'select_account');
    tokenClient.requestAccessToken({ prompt: promptVal });
  });
}

export function signOutGoogle() {
  const session = getGoogleSession();
  if (session && session.accessToken && isGisReady()) {
    try {
      window.google.accounts.oauth2.revoke(session.accessToken);
    } catch {}
  }
  clearGoogleSession();
}
