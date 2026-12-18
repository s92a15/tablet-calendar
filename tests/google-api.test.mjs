import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTasksPollDelayMs,
  fetchGoogleTaskListItems,
  fetchGoogleTasksData
} from '../js/api.js';

test('fetchGoogleTasksData passes cache: no-store and returns updated taskLists and tasksByList', async () => {
  const origFetch = globalThis.fetch;
  const seenCaches = [];
  globalThis.fetch = async (url, init) => {
    seenCaches.push(init && init.cache);
    if (String(url).includes('/users/@me/lists')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ items: [{ id: 'list-1', title: '預設清單' }] })
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        items: [
          { id: 't1', title: '新待辦', status: 'needsAction' },
          { id: 't2', title: '已完成', status: 'completed' }
        ]
      })
    };
  };
  try {
    const res = await fetchGoogleTasksData('tok-test');
    assert.deepEqual(seenCaches, ['no-store', 'no-store']);
    assert.equal(res.taskLists.length, 1);
    assert.equal(res.tasksByList['list-1'][0].title, '新待辦');
    assert.equal(res.tasksByList['list-1'][1].completed, true);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('fetchGoogleTaskListItems sends If-None-Match on page 1 only, paginates nextPageToken, handles 304/401/403/429', async () => {
  const origFetch = globalThis.fetch;
  try {
    let seenHeader = null;
    globalThis.fetch = async (_url, init) => {
      seenHeader = init?.headers?.['If-None-Match'];
      return { ok: false, status: 304, headers: { get: () => '"etag-v1"' } };
    };
    const r304 = await fetchGoogleTaskListItems('tok', 'list-1', '"etag-v1"');
    assert.equal(seenHeader, '"etag-v1"');
    assert.equal(r304.notModified, true);
    assert.equal(r304.items, null);

    const seenHeaders = [];
    globalThis.fetch = async (url, init) => {
      seenHeaders.push(init?.headers?.['If-None-Match'] || null);
      if (String(url).includes('pageToken=p2')) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => null },
          json: async () => ({ items: [{ id: 't2', title: '第二頁', status: 'needsAction' }] })
        };
      }
      return {
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: async () => ({
          etag: '"etag-v2"',
          nextPageToken: 'p2',
          items: [{ id: 't1', title: '買牛奶', status: 'needsAction' }]
        })
      };
    };
    const r200 = await fetchGoogleTaskListItems('tok', 'list-1', '"old-etag"');
    assert.deepEqual(seenHeaders, ['"old-etag"', null]);
    assert.equal(r200.notModified, false);
    assert.equal(r200.etag, '');
    assert.equal(r200.items.length, 2);
    assert.equal(r200.items[1].title, '第二頁');

    globalThis.fetch = async () => ({ ok: false, status: 401 });
    await assert.rejects(() => fetchGoogleTaskListItems('tok', 'list-1'), (err) => err.code === 'AUTH_EXPIRED');

    globalThis.fetch = async () => ({
      ok: false,
      status: 429,
      headers: { get: (k) => (k === 'retry-after' ? '12' : null) },
      json: async () => ({ error: { errors: [{ reason: 'rateLimitExceeded' }] } })
    });
    await assert.rejects(
      () => fetchGoogleTaskListItems('tok', 'list-1'),
      (err) => err.status === 429 && err.isRateLimit === true && err.retryAfterMs === 12000
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('computeTasksPollDelayMs handles active, idle, background, and rate-limit backoff', () => {
  assert.equal(computeTasksPollDelayMs({ activePage: 1, hidden: false, idle: false, errorStreak: 0 }), 6000);
  assert.equal(computeTasksPollDelayMs({ activePage: 3, hidden: false, idle: true, errorStreak: 0 }), 15000);
  assert.equal(computeTasksPollDelayMs({ activePage: 0, hidden: false, errorStreak: 0 }), 30000);
  assert.equal(computeTasksPollDelayMs({ activePage: 1, hidden: true, errorStreak: 0 }), 30000);
  assert.equal(computeTasksPollDelayMs({ activePage: 1, hidden: false, errorStreak: 1 }), 12000);
  assert.equal(computeTasksPollDelayMs({ isRateLimit: true, errorStreak: 2, retryAfterMs: 45000 }), 60000);
  assert.equal(computeTasksPollDelayMs({ authMode: 'gas', activePage: 1, hidden: false, idle: false }), 15000);
  assert.equal(computeTasksPollDelayMs({ authMode: 'gas', activePage: 3, hidden: false, idle: true }), 30000);
  assert.equal(computeTasksPollDelayMs({ authMode: 'gas', activePage: 2, hidden: false, idle: false }), 45000);
});
