import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  mapGoogleCalendarEvent,
  mergeMultiAccountCalendarResults,
} from '../js/api.js';
import { computeAutoFocusTarget } from '../js/auto-focus.js';

describe('mapGoogleCalendarEvent', () => {
  it('propagates accountEmail, accountLabel, accountColorKey, and isPrimaryAccount', () => {
    const rawEvent = {
      id: 'evt-100',
      summary: 'Design Review',
      start: { dateTime: '2026-12-14T09:00:00Z' },
      end: { dateTime: '2026-12-14T10:00:00Z' },
      location: 'Room B',
      status: 'confirmed',
    };

    const primaryCalMeta = {
      id: 'alice@gmail.com::primary',
      rawId: 'primary',
      summary: 'Alice Primary',
      backgroundColor: '#4285f4',
      accountEmail: 'alice@gmail.com',
      accountLabel: 'Personal',
      accountColorKey: '1',
      isPrimaryAccount: true,
    };

    const primaryMapped = mapGoogleCalendarEvent(rawEvent, primaryCalMeta);
    assert.equal(primaryMapped.accountEmail, 'alice@gmail.com');
    assert.equal(primaryMapped.accountLabel, 'Personal');
    assert.equal(primaryMapped.accountColorKey, '1');
    assert.equal(primaryMapped.isPrimaryAccount, true);
    assert.equal(primaryMapped.calendarId, 'alice@gmail.com::primary');
    assert.equal(primaryMapped.allDay, false);

    const secondaryCalMeta = {
      id: 'work@company.com::primary',
      rawId: 'primary',
      summary: 'Work Calendar',
      backgroundColor: '#0b8043',
      accountEmail: 'work@company.com',
      accountLabel: 'Work',
      accountColorKey: '2',
      isPrimaryAccount: false,
    };

    const secondaryMapped = mapGoogleCalendarEvent(rawEvent, secondaryCalMeta);
    assert.equal(secondaryMapped.accountEmail, 'work@company.com');
    assert.equal(secondaryMapped.accountLabel, 'Work');
    assert.equal(secondaryMapped.accountColorKey, '2');
    assert.equal(secondaryMapped.isPrimaryAccount, false);
    assert.notEqual(secondaryMapped.id, primaryMapped.id);

    const defaultMapped = mapGoogleCalendarEvent(rawEvent, { id: 'primary' });
    assert.equal(defaultMapped.accountEmail, '');
    assert.equal(defaultMapped.accountLabel, '');
    assert.equal(defaultMapped.accountColorKey, '');
    assert.equal(defaultMapped.isPrimaryAccount, true);
  });
});

describe('mergeMultiAccountCalendarResults', () => {
  const primaryAcc = {
    email: 'primary@gmail.com',
    label: 'Primary',
    colorKey: '1',
    isPrimary: true,
  };
  const secondaryAcc = {
    email: 'secondary@work.com',
    label: 'Work',
    colorKey: '2',
    isPrimary: false,
  };

  it('namespaces & merges 2 accounts without ID collisions and sorts chronologically', () => {
    const merged = mergeMultiAccountCalendarResults([
      {
        account: secondaryAcc,
        ok: true,
        calendars: [{ id: 'primary', summary: 'Work Main' }],
        events: [
          {
            id: 'shared-evt-id',
            calendarId: 'primary',
            title: 'Early Standup',
            start: '2026-12-14T08:30:00Z',
            end: '2026-12-14T09:00:00Z',
          },
        ],
      },
      {
        account: primaryAcc,
        ok: true,
        calendars: [{ id: 'primary', summary: 'Personal Main' }],
        events: [
          {
            id: 'shared-evt-id',
            calendarId: 'primary',
            title: 'Dentist',
            start: '2026-12-14T10:00:00Z',
            end: '2026-12-14T11:00:00Z',
          },
        ],
      },
    ]);

    assert.equal(merged.calendars.length, 2);
    // Primary account calendars appear first
    assert.equal(merged.calendars[0].id, 'primary@gmail.com::primary');
    assert.equal(merged.calendars[0].isPrimaryAccount, true);
    assert.equal(merged.calendars[1].id, 'secondary@work.com::primary');
    assert.equal(merged.calendars[1].isPrimaryAccount, false);

    // Events have distinct namespaced IDs and are sorted chronologically
    assert.equal(merged.events.length, 2);
    assert.equal(merged.events[0].title, 'Early Standup');
    assert.equal(merged.events[0].id, 'secondary@work.com::shared-evt-id');
    assert.equal(merged.events[1].title, 'Dentist');
    assert.equal(merged.events[1].id, 'primary@gmail.com::shared-evt-id');
    assert.deepEqual(merged.failedAccounts, []);
  });

  it('preserves cached calendars/events for a failed secondary account and drops removed accounts', () => {
    const previousPersonal = {
      calendars: [
        {
          id: 'primary@gmail.com::primary',
          rawId: 'primary',
          summary: 'Personal',
          accountEmail: 'primary@gmail.com',
          accountLabel: 'Primary',
          accountColorKey: '1',
          isPrimaryAccount: true,
        },
        {
          id: 'secondary@work.com::primary',
          rawId: 'primary',
          summary: 'Work',
          accountEmail: 'secondary@work.com',
          accountLabel: 'Work',
          accountColorKey: '2',
          isPrimaryAccount: false,
        },
        {
          id: 'removed@old.com::primary',
          rawId: 'primary',
          summary: 'Old Account',
          accountEmail: 'removed@old.com',
          accountLabel: 'Old',
          accountColorKey: '3',
          isPrimaryAccount: false,
        },
      ],
      events: [
        {
          id: 'secondary@work.com::evt-cached',
          calendarId: 'secondary@work.com::primary',
          title: 'Cached Work Sync',
          start: '2026-12-14T09:00:00Z',
          end: '2026-12-14T09:30:00Z',
          accountEmail: 'secondary@work.com',
          accountLabel: 'Work',
          accountColorKey: '2',
          isPrimaryAccount: false,
        },
        {
          id: 'removed@old.com::evt-old',
          calendarId: 'removed@old.com::primary',
          title: 'Removed Account Event',
          start: '2026-12-14T08:00:00Z',
          end: '2026-12-14T08:30:00Z',
          accountEmail: 'removed@old.com',
          accountLabel: 'Old',
          accountColorKey: '3',
          isPrimaryAccount: false,
        },
      ],
    };

    const merged = mergeMultiAccountCalendarResults(
      [
        {
          account: primaryAcc,
          ok: true,
          calendars: [
            {
              id: 'primary@gmail.com::primary',
              rawId: 'primary',
              summary: 'Personal',
              accountEmail: 'primary@gmail.com',
              accountLabel: 'Primary',
              accountColorKey: '1',
              isPrimaryAccount: true,
            },
          ],
          events: [
            {
              id: 'primary@gmail.com::evt-fresh',
              calendarId: 'primary@gmail.com::primary',
              title: 'Fresh Primary Event',
              start: '2026-12-14T11:00:00Z',
              end: '2026-12-14T12:00:00Z',
              accountEmail: 'primary@gmail.com',
              accountLabel: 'Primary',
              accountColorKey: '1',
              isPrimaryAccount: true,
            },
          ],
        },
        {
          account: secondaryAcc,
          ok: false,
          calendars: [],
          events: [],
        },
      ],
      previousPersonal
    );

    assert.deepEqual(merged.failedAccounts, ['secondary@work.com']);
    assert.deepEqual(
      merged.calendars.map((c) => c.accountEmail),
      ['primary@gmail.com', 'secondary@work.com']
    );
    assert.deepEqual(
      merged.events.map((e) => e.title),
      ['Cached Work Sync', 'Fresh Primary Event']
    );
    assert.equal(
      merged.events.some((e) => e.accountEmail === 'removed@old.com'),
      false
    );
  });
});

describe('computeAutoFocusTarget', () => {
  const now = new Date('2026-12-14T10:15:00Z');

  it('ignores secondary-account timed events (isPrimaryAccount: false)', () => {
    const events = [
      {
        id: 'secondary@work.com::evt-1',
        calendarId: 'secondary@work.com::primary',
        title: 'Secondary Active Meeting',
        start: '2026-12-14T10:00:00Z',
        end: '2026-12-14T11:00:00Z',
        allDay: false,
        isPrimaryAccount: false,
      },
      {
        id: 'secondary@work.com::evt-2',
        calendarId: 'secondary@work.com::primary',
        title: 'Secondary Upcoming Meeting',
        start: '2026-12-14T10:25:00Z',
        end: '2026-12-14T10:55:00Z',
        allDay: false,
        isPrimaryAccount: false,
      },
    ];

    const target = computeAutoFocusTarget(now, '', null, events, []);
    assert.equal(target.reason, 'idle');
    assert.equal(target.page, 0);
  });

  it('triggers on primary-account timed events (isPrimaryAccount: true)', () => {
    const events = [
      {
        id: 'secondary@work.com::evt-1',
        calendarId: 'secondary@work.com::primary',
        title: 'Secondary Active Meeting',
        start: '2026-12-14T10:00:00Z',
        end: '2026-12-14T11:00:00Z',
        allDay: false,
        isPrimaryAccount: false,
      },
      {
        id: 'primary@gmail.com::evt-1',
        calendarId: 'primary@gmail.com::primary',
        title: 'Primary Active Focus',
        start: '2026-12-14T10:05:00Z',
        end: '2026-12-14T10:45:00Z',
        allDay: false,
        isPrimaryAccount: true,
      },
    ];

    const target = computeAutoFocusTarget(now, '', null, events, []);
    assert.equal(target.page, 1);
    assert.equal(target.detail?.event?.id, 'primary@gmail.com::evt-1');
    assert.equal(target.detail?.event?.isPrimaryAccount, true);
  });
});
