'use strict';

// Day handling. A "day" is a calendar date in the user's timezone, not a UTC instant,
// so every record stores both:
//   dayKey   "2026-12-20"   the day itself, used for uniqueness and display
//   dayStart the UTC instant of that day's 00:00 in the user's timezone, used for ranges
// Nothing in the app computes a day key from the browser clock.

const ApiError = require('./ApiError');

const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidDayKey(value) {
  if (typeof value !== 'string' || !DAY_KEY_PATTERN.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

function assertDayKey(value) {
  if (!isValidDayKey(value)) {
    throw ApiError.badRequest('INVALID_DAY_KEY', 'Not a real calendar day: ' + String(value), [
      { path: 'dayKey', message: 'Use YYYY-MM-DD and a day that exists.' },
    ]);
  }
  return value;
}

// How far the zone is from UTC at a given instant, in milliseconds.
function zoneOffsetMs(date, timeZone) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = formatter.formatToParts(date).reduce((acc, part) => {
    acc[part.type] = part.value;
    return acc;
  }, {});
  const asUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour) % 24,
    Number(parts.minute),
    Number(parts.second)
  );
  return asUtc - date.getTime();
}

// The UTC instant at which this day begins in the given zone. Two passes settle the
// offset across a daylight-saving boundary.
function dayStartFor(dayKey, timeZone = 'Asia/Kolkata') {
  assertDayKey(dayKey);
  const [year, month, day] = dayKey.split('-').map(Number);
  const naive = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
  let instant = naive;
  for (let pass = 0; pass < 2; pass += 1) {
    instant = naive - zoneOffsetMs(new Date(instant), timeZone);
  }
  return new Date(instant);
}

function dayKeyFor(date, timeZone = 'Asia/Kolkata') {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

function todayKey(timeZone = 'Asia/Kolkata', now = new Date()) {
  return dayKeyFor(now, timeZone);
}

function addDays(dayKey, days) {
  assertDayKey(dayKey);
  const [year, month, day] = dayKey.split('-').map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day));
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

function daysBetween(fromKey, toKey) {
  assertDayKey(fromKey);
  assertDayKey(toKey);
  const from = Date.parse(fromKey + 'T00:00:00Z');
  const to = Date.parse(toKey + 'T00:00:00Z');
  return Math.round((to - from) / 86400000);
}

// Every day key from `from` to `to`, inclusive. Bounded by the caller.
function eachDay(fromKey, toKey) {
  const total = daysBetween(fromKey, toKey);
  const days = [];
  for (let index = 0; index <= total; index += 1) {
    days.push(addDays(fromKey, index));
  }
  return days;
}

// 0 = Sunday, matching the weekStartsOn convention on the user.
function weekdayIndex(dayKey) {
  assertDayKey(dayKey);
  return new Date(dayKey + 'T00:00:00Z').getUTCDay();
}

// The Monday-start week containing the given day, or Sunday-start if configured.
function startOfWeek(dayKey, weekStartsOn = 1) {
  const weekday = weekdayIndex(dayKey);
  const delta = (weekday - weekStartsOn + 7) % 7;
  return addDays(dayKey, -delta);
}

function startOfMonth(dayKey) {
  return dayKey.slice(0, 8) + '01';
}

module.exports = {
  DAY_KEY_PATTERN,
  isValidDayKey,
  assertDayKey,
  dayStartFor,
  dayKeyFor,
  todayKey,
  addDays,
  daysBetween,
  eachDay,
  weekdayIndex,
  startOfWeek,
  startOfMonth,
};
