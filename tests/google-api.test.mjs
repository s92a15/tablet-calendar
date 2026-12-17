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

test('fetchGoogleTaskListItems sends If-None-Match, handles 304, 200, 401, and 429', async () => {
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

    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({ etag: '"etag-v2"', items: [{ id: 't1', title: '買牛奶', status: 'needsAction' }] })
    });
    const r200 = await fetchGoogleTaskListItems('tok', 'list-1');
    assert.equal(r200.notModified, false);
    assert.equal(r200.etag, '"etag-v2"');
    assert.equal(r200.items[0].title, '買牛奶');

    globalThis.fetch = async () => ({ ok: false, status: 401 });
    await assert.rejects(() => fetchGoogleTaskListItems('tok', 'list-1'), (err) => err.code === 'AUTH_EXPIRED');

    globalThis.fetch = async () => ({ ok: false, status: 429 });
    await assert.rejects(() => fetchGoogleTaskListItems('tok', 'list-1'), (err) => err.status === 429);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('computeTasksPollDelayMs returns 6s on active Today/Tasks, 30s otherwise, and caps backoff at 60s', () => {
  assert.equal(computeTasksPollDelayMs({ activePage: 1, hidden: false, errorStreak: 0 }), 6000);
  assert.equal(computeTasksPollDelayMs({ activePage: 3, hidden: false, errorStreak: 0 }), 6000);
  assert.equal(computeTasksPollDelayMs({ activePage: 0, hidden: false, errorStreak: 0 }), 30000);
  assert.equal(computeTasksPollDelayMs({ activePage: 2, hidden: false, errorStreak: 0 }), 30000);
  assert.equal(computeTasksPollDelayMs({ activePage: 1, hidden: true, errorStreak: 0 }), 30000);
  assert.equal(computeTasksPollDelayMs({ activePage: 1, hidden: false, errorStreak: 1 }), 12000);
  assert.equal(computeTasksPollDelayMs({ activePage: 1, hidden: false, errorStreak: 4 }), 60000);
});
