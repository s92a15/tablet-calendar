/**
 * UI 工具函式、純幾何 SVG 圖示與瀏覽器相容 Fallback (js/ui-helpers.js)
 */

export const ICONS = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
  timetable: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16M15 4v16"/></svg>',
  tasks: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
  sync: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
  fullscreen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 3l4 4-4 4"/><path d="M20 7H4"/><path d="M8 21l-4-4 4-4"/><path d="M4 17h16"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>',
  chevronLeft: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
  chevronRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
  external: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14L21 3"/></svg>',
  mapPin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>'
};

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseHmOrDate(input) {
  if (input instanceof Date) {
    if (isNaN(input.getTime())) return null;
    return { h24: input.getHours(), m: input.getMinutes(), s: input.getSeconds() };
  }
  if (typeof input === 'string') {
    const hm = input.match(/^\s*(\d{1,2}):(\d{2})\s*$/);
    if (hm) {
      const h24 = parseInt(hm[1], 10);
      const m = parseInt(hm[2], 10);
      if (h24 >= 0 && h24 <= 23 && m >= 0 && m <= 59) {
        return { h24, m, s: 0 };
      }
      return null;
    }
    const d = new Date(input);
    if (!isNaN(d.getTime())) {
      return { h24: d.getHours(), m: d.getMinutes(), s: d.getSeconds() };
    }
  }
  return null;
}

export function formatClock12Parts(date) {
  const parsed = parseHmOrDate(date) || { h24: 0, m: 0, s: 0 };
  const period = parsed.h24 < 12 ? '上午' : '下午';
  const h12 = parsed.h24 % 12 || 12;
  return {
    period,
    hour: String(h12),
    minute: String(parsed.m).padStart(2, '0'),
    second: String(parsed.s).padStart(2, '0')
  };
}

export function formatTime12(input) {
  const parsed = parseHmOrDate(input);
  if (!parsed) return '';
  const period = parsed.h24 < 12 ? '上午' : '下午';
  const h12 = parsed.h24 % 12 || 12;
  return `${period} ${h12}:${String(parsed.m).padStart(2, '0')}`;
}

export function formatTimeRange12(startInput, endInput) {
  const s = parseHmOrDate(startInput);
  if (!s) return '';
  const e = parseHmOrDate(endInput);
  const p1 = s.h24 < 12 ? '上午' : '下午';
  const h1 = s.h24 % 12 || 12;
  const m1 = String(s.m).padStart(2, '0');
  if (!e) return `${p1} ${h1}:${m1}`;
  const p2 = e.h24 < 12 ? '上午' : '下午';
  const h2 = e.h24 % 12 || 12;
  const m2 = String(e.m).padStart(2, '0');
  if (p1 === p2) {
    return `${p1} ${h1}:${m1}–${h2}:${m2}`;
  }
  return `${p1} ${h1}:${m1}–${p2} ${h2}:${m2}`;
}

export function formatPeriodRange12(rangeStr) {
  const raw = String(rangeStr || '');
  const m = raw.match(/^\s*(\d{1,2}):(\d{2})\s*[-~～–]\s*(\d{1,2}):(\d{2})\s*$/);
  if (!m) return raw;
  return formatTimeRange12(`${m[1]}:${m[2]}`, `${m[3]}:${m[4]}`);
}

/**
 * Safari Light-Dismiss Fallback (Modern Web Guidance: light-dismiss-a-dialog)
 */
export function enableDialogLightDismiss(dialog) {
  if (!dialog || ('closedBy' in HTMLDialogElement.prototype)) return;
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const inside =
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width;
    if (!inside) dialog.close();
  });
}

/**
 * IME-safe Enter Submit (Modern Web Guidance: ime-safe-enter-submit)
 */
export function bindImeSafeEnter(inputEl, onSubmit) {
  if (!inputEl) return;
  inputEl.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (event.isComposing || event.keyCode === 229) return;
      onSubmit();
    }
  });
}

/**
 * Horizontal Scroll Snap State Sync (Modern Web Guidance: scroll-snap-state-sync)
 */
export function bindHorizontalSnapSync(scroller, pages, onActiveIndexChange) {
  if (!scroller || !pages.length) return;

  if ('onscrollsnapchange' in HTMLElement.prototype) {
    scroller.addEventListener('scrollsnapchange', (event) => {
      const target = event.snapTargetInline;
      if (!target) return;
      const idx = pages.indexOf(target);
      if (idx !== -1) onActiveIndexChange(idx);
    });
  } else {
    const observer = new IntersectionObserver(
      (entries) => {
        let best = null;
        for (const entry of entries) {
          if (entry.isIntersecting && (!best || entry.intersectionRatio > best.intersectionRatio)) {
            best = entry;
          }
        }
        if (best && best.intersectionRatio >= 0.55) {
          const idx = pages.indexOf(best.target);
          if (idx !== -1) onActiveIndexChange(idx);
        }
      },
      { root: scroller, threshold: [0.55, 0.85] }
    );
    pages.forEach((p) => observer.observe(p));
  }
}

/**
 * 螢幕常亮 Wake Lock 管理器
 */
export function createWakeLockManager(onStateChange) {
  let sentinel = null;
  let desired = false;

  async function request() {
    desired = true;
    if (!('wakeLock' in navigator)) {
      onStateChange(false, '不支援 Wake Lock');
      return false;
    }
    try {
      sentinel = await navigator.wakeLock.request('screen');
      sentinel.addEventListener('release', () => {
        sentinel = null;
        onStateChange(false);
      });
      onStateChange(true);
      return true;
    } catch {
      onStateChange(false);
      return false;
    }
  }

  async function release() {
    desired = false;
    if (sentinel) {
      try {
        await sentinel.release();
      } catch {}
      sentinel = null;
    }
    onStateChange(false);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && desired && !sentinel) {
      request();
    }
  });

  return {
    toggle: () => (sentinel ? release() : request()),
    isActive: () => Boolean(sentinel)
  };
}

export function isWithinNightWindow(nowDate, startHHMM, endHHMM) {
  const toMin = (hhmm) => {
    const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
    return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : 0;
  };
  const cur = nowDate.getHours() * 60 + nowDate.getMinutes();
  const s = toMin(startHHMM);
  const e = toMin(endHHMM);
  if (s <= e) return cur >= s && cur < e;
  return cur >= s || cur < e;
}

export function showToast(msg, kind = 'info') {
  const el = document.getElementById('toastBox');
  if (!el) return;
  el.textContent = msg;
  el.dataset.kind = kind;
  el.classList.add('is-visible');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    el.classList.remove('is-visible');
  }, 3200);
}
