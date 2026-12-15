import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchGoogleTasksData } from '../js/api.js';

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
