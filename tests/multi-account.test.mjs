import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapGoogleCalendarEvent,
  mergeMultiAccountCalendarResults
} from '../js/api.js';
import { computeAutoFocusTarget } from '../js/auto-focus.js';

test('mapGoogleCalendarEvent propagates accountEmail, accountLabel, accountColorKey, and isPrimaryAccount', () => {
  const ev = {
    id: 'evt-1',
    summary: '家長會',
    start: { dateTime: '2026-12-14T18:30:00+08:00' },
    end: { dateTime: '2026-12-14T19:30:00+08:00' }
  };
  const calMeta = {
    id: 'secondary@work.com::primary',
    name: '工作主日曆',
    color: '#3b82f6',
    accountEmail: 'secondary@work.com',
    accountLabel: '工作',
    accountColorKey: '2',
    isPrimaryAccount: false
  };

  const mapped = mapGoogleCalendarEvent(ev, calMeta);
  assert.equal(mapped.accountEmail, 'secondary@work.com');
  assert.equal(mapped.accountLabel, '工作');
  assert.equal(mapped.accountColorKey, '2');
  assert.equal(mapped.isPrimaryAccount, false);
  assert.equal(mapped.calendarId, 'secondary@work.com::primary');
});

test('mergeMultiAccountCalendarResults merges 2 accounts, sorts chronologically, preserves failed cache, and drops removed accounts', () => {
  const previousPersonal = {
    calendars: [
      { id: 'secondary@work.com::primary', accountEmail: 'secondary@work.com', name: '工作' },
      { id: 'removed@old.com::primary', accountEmail: 'removed@old.com', name: '已移除' }
    ],
    events: [
      {
        id: 'cached-sec-1',
        calendarId: 'secondary@work.com::primary',
        accountEmail: 'secondary@work.com',
        title: '快取工作會議',
        start: '2026-12-14T10:00:00+08:00',
        end: '2026-12-14T11:00:00+08:00'
      },
      {
        id: 'removed-ev-1',
        calendarId: 'removed@old.com::primary',
        accountEmail: 'removed@old.com',
        title: '應被清除的舊帳號行程',
        start: '2026-12-14T08:00:00+08:00',
        end: '2026-12-14T09:00:00+08:00'
      }
    ]
  };

  const merged = mergeMultiAccountCalendarResults(
    [
      {
        account: { email: 'primary@gmail.com', isPrimary: true },
        ok: true,
        calendars: [{ id: 'primary@gmail.com::primary', accountEmail: 'primary@gmail.com', name: '主帳號' }],
        events: [
          {
            id: 'pri-1',
            calendarId: 'primary@gmail.com::primary',
            accountEmail: 'primary@gmail.com',
            title: '主帳號下午行程',
            start: '2026-12-14T14:00:00+08:00',
            end: '2026-12-14T15:00:00+08:00'
          }
        ]
      },
      {
        account: { email: 'secondary@work.com', isPrimary: false },
        ok: false,
        calendars: [],
        events: []
      }
    ],
    previousPersonal
  );

  assert.equal(merged.calendars.length, 2);
  assert.deepEqual(
    merged.events.map((e) => e.id),
    ['cached-sec-1', 'pri-1']
  );
  assert.equal(merged.events.some((e) => e.accountEmail === 'removed@old.com'), false);
});

test('computeAutoFocusTarget ignores secondary-account timed events and triggers on primary-account timed events', () => {
  const now = new Date(2026, 11, 14, 13, 52, 0);
  const secondaryOnly = [
    {
      id: 'sec-ev',
      calendarId: 'secondary@work.com::primary',
      title: '次帳號行程',
      start: '2026-12-14T14:00:00',
      end: '2026-12-14T15:00:00',
      isAllDay: false,
      isPrimaryAccount: false
    }
  ];
  const idleRes = computeAutoFocusTarget(now, '', null, secondaryOnly, []);
  assert.equal(idleRes.page, 0);
  assert.equal(idleRes.reason, 'idle');

  const withPrimary = [
    ...secondaryOnly,
    {
      id: 'pri-ev',
      calendarId: 'primary@gmail.com::primary',
      title: '主帳號會議',
      start: '2026-12-14T14:00:00',
      end: '2026-12-14T15:00:00',
      isAllDay: false,
      isPrimaryAccount: true
    }
  ];
  const activeRes = computeAutoFocusTarget(now, '', null, withPrimary, []);
  assert.equal(activeRes.page, 1);
  assert.equal(activeRes.calendarMode, 'day');
  assert.equal(activeRes.detail?.event?.id, 'pri-ev');
});
