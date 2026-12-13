/**
 * 本機狀態、設定與 SWR 快取管理 (js/store.js)
 */

const KEYS = {
  CONFIG: 'tablet_cal_config_v1',
  TIMETABLE_CACHE: 'tablet_cal_swr_timetable_v1',
  PERSONAL_CACHE: 'tablet_cal_swr_personal_v1'
};

export const DEFAULT_CONFIG = {
  schoolUrl: '',
  schoolToken: '',
  personalAuthMode: 'google',
  googleClientId: '',
  personalUrl: '',
  personalToken: '',
  selectedTeacher: '',
  hiddenCalendarIds: [],
  activeTaskListId: '@default',
  nightDimEnabled: true,
  nightDimStart: '22:00',
  nightDimEnd: '06:30',
  swapSystemUrl: 'https://script.google.com/a/macros/hjes.tn.edu.tw/s/AKfycbzatBce3GlbrhO_-V-VCK5YwC7EjCn4rgWwhlAtgPvws5ZvHo1pnE3FhnnUX8HqhkXV/exec'
};

export function loadConfig() {
  try {
    const raw = localStorage.getItem(KEYS.CONFIG);
    if (!raw) return { ...DEFAULT_CONFIG };
    return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveConfig(cfg) {
  try {
    localStorage.setItem(KEYS.CONFIG, JSON.stringify(cfg));
  } catch {}
}

export function loadSwrCache(kind) {
  const key = kind === 'timetable' ? KEYS.TIMETABLE_CACHE : KEYS.PERSONAL_CACHE;
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSwrCache(kind, data) {
  const key = kind === 'timetable' ? KEYS.TIMETABLE_CACHE : KEYS.PERSONAL_CACHE;
  try {
    localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {}
}

/**
 * 檢查 URL fragment 是否帶有 #setup=<base64> 一鍵設定參數
 * 套用後立即以 history.replaceState 清除 hash，避免憑證留存於瀏覽紀錄
 */
export function consumeSetupHash(currentConfig) {
  const hash = window.location.hash || '';
  if (!hash.startsWith('#setup=')) return { applied: false, config: currentConfig };

  try {
    const encoded = decodeURIComponent(hash.slice('#setup='.length));
    const jsonStr = decodeURIComponent(escape(atob(encoded)));
    const parsed = JSON.parse(jsonStr);
    const merged = {
      ...currentConfig,
      ...(parsed.schoolUrl ? { schoolUrl: String(parsed.schoolUrl).trim() } : {}),
      ...(parsed.schoolToken ? { schoolToken: String(parsed.schoolToken).trim() } : {}),
      ...(parsed.personalAuthMode ? { personalAuthMode: String(parsed.personalAuthMode).trim() } : {}),
      ...(parsed.googleClientId ? { googleClientId: String(parsed.googleClientId).trim() } : {}),
      ...(parsed.personalUrl ? { personalUrl: String(parsed.personalUrl).trim() } : {}),
      ...(parsed.personalToken ? { personalToken: String(parsed.personalToken).trim() } : {}),
      ...(parsed.selectedTeacher ? { selectedTeacher: String(parsed.selectedTeacher).trim() } : {})
    };
    saveConfig(merged);
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    return { applied: true, config: merged };
  } catch {
    return { applied: false, config: currentConfig };
  }
}

export function buildSetupHashUrl(cfg) {
  const payload = {
    schoolUrl: cfg.schoolUrl || '',
    schoolToken: cfg.schoolToken || '',
    personalAuthMode: cfg.personalAuthMode || 'google',
    googleClientId: cfg.googleClientId || '',
    personalUrl: cfg.personalUrl || '',
    personalToken: cfg.personalToken || '',
    selectedTeacher: cfg.selectedTeacher || ''
  };
  const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
  const base = window.location.origin + window.location.pathname;
  return `${base}#setup=${encodeURIComponent(b64)}`;
}
