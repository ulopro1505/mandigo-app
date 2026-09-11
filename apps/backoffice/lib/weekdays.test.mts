// Calendar arithmetic, checked without a browser.
//
//   npm run test --prefix apps/backoffice
//
// Date code fails quietly and in ways nobody notices until a member opens the
// app on the wrong day, so the awkward cases -- month boundaries, year
// boundaries, daylight saving, leap years -- are all pinned here.

import assert from 'node:assert/strict';
import test from 'node:test';

import { isoDayOfWeek, shiftWeek, shortDate, toIso, todayIso, weekDates } from './weekdays.ts';

test('isoDayOfWeek counts Monday as 1 and Sunday as 7', () => {
  assert.equal(isoDayOfWeek('2026-11-09'), 1); // Monday
  assert.equal(isoDayOfWeek('2026-11-14'), 6); // Saturday
  assert.equal(isoDayOfWeek('2026-11-15'), 7); // Sunday
});

test('weekDates returns Monday to Sunday around any day in the week', () => {
  const fromMonday = weekDates('2026-11-09');
  const fromSunday = weekDates('2026-11-15');

  assert.deepEqual(fromMonday, fromSunday, 'every day of a week yields the same week');
  assert.equal(fromMonday.length, 7);
  assert.equal(fromMonday[0], '2026-11-09');
  assert.equal(fromMonday[6], '2026-11-15');
});

test('a week spanning a month boundary keeps real dates', () => {
  // 30 November 2026 is a Monday, so this week crosses into December.
  assert.deepEqual(weekDates('2026-12-02'), [
    '2026-11-30',
    '2026-12-01',
    '2026-12-02',
    '2026-12-03',
    '2026-12-04',
    '2026-12-05',
    '2026-12-06',
  ]);
});

test('a week spanning a year boundary keeps real dates', () => {
  const week = weekDates('2027-01-01');
  assert.equal(week[0], '2026-12-28');
  assert.equal(week[6], '2027-01-03');
});

test('February in a leap year has a 29th', () => {
  const week = weekDates('2028-03-01');
  assert.ok(week.includes('2028-02-29'), `expected 29 Feb in ${week.join(', ')}`);
});

test('shiftWeek moves exactly seven days, including across a DST change', () => {
  assert.equal(shiftWeek('2026-11-09', 1), '2026-11-16');
  assert.equal(shiftWeek('2026-11-09', -1), '2026-11-02');

  // European clocks go back on 25 October 2026; a naive +7*24h would land on
  // the 24th at 23:00 and render as the wrong day.
  assert.equal(shiftWeek('2026-10-19', 1), '2026-10-26');
  // US clocks go back on 1 November 2026.
  assert.equal(shiftWeek('2026-10-26', 1), '2026-11-02');
  // And forward again in spring.
  assert.equal(shiftWeek('2027-03-08', 1), '2027-03-15');
});

test('toIso uses local date parts, not UTC', () => {
  // 23:30 local on the 14th is already the 15th in UTC for anyone east of
  // Greenwich, and still the 14th for anyone west. The local parts are what the
  // member sees on their own calendar.
  const late = new Date(2026, 10, 14, 23, 30);
  assert.equal(toIso(late), '2026-11-14');

  const early = new Date(2026, 10, 14, 0, 30);
  assert.equal(toIso(early), '2026-11-14');
});

test('todayIso agrees with the local clock', () => {
  const now = new Date();
  assert.equal(todayIso(), toIso(now));
  assert.match(todayIso(), /^\d{4}-\d{2}-\d{2}$/);
});

test('shortDate drops the leading zero a raw ISO string carries', () => {
  assert.equal(shortDate('2026-11-09'), '9 Nov');
  assert.equal(shortDate('2026-01-01'), '1 Jan');
});
