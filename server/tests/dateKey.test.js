'use strict';

const dateKey = require('../src/utils/dateKey');

describe('day keys', () => {
  it('rejects impossible dates', () => {
    expect(dateKey.isValidDayKey('2026-12-20')).toBe(true);
    expect(dateKey.isValidDayKey('2026-02-30')).toBe(false);
    expect(dateKey.isValidDayKey('2026-13-01')).toBe(false);
    expect(dateKey.isValidDayKey('20-12-2026')).toBe(false);
    expect(dateKey.isValidDayKey('')).toBe(false);
  });

  it('puts midnight in IST at 18:30 UTC the day before', () => {
    expect(dateKey.dayStartFor('2026-12-20', 'Asia/Kolkata').toISOString()).toBe(
      '2026-12-19T18:30:00.000Z'
    );
  });

  it('puts midnight in UTC at 00:00 UTC', () => {
    expect(dateKey.dayStartFor('2026-12-20', 'UTC').toISOString()).toBe('2026-12-20T00:00:00.000Z');
  });

  it('handles a daylight-saving boundary in a zone that has one', () => {
    const beforeDst = dateKey.dayStartFor('2026-03-07', 'America/New_York').toISOString();
    const afterDst = dateKey.dayStartFor('2026-03-09', 'America/New_York').toISOString();
    expect(beforeDst).toBe('2026-03-07T05:00:00.000Z');
    expect(afterDst).toBe('2026-03-09T04:00:00.000Z');
  });

  it('reads the day in the user timezone, not the server one', () => {
    // 20:00 UTC on the 19th is already the 20th in IST.
    const instant = new Date('2026-12-19T20:00:00.000Z');
    expect(dateKey.dayKeyFor(instant, 'Asia/Kolkata')).toBe('2026-12-20');
    expect(dateKey.dayKeyFor(instant, 'UTC')).toBe('2026-12-19');
  });

  it('moves across month and year boundaries', () => {
    expect(dateKey.addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(dateKey.addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(dateKey.daysBetween('2026-12-01', '2026-12-31')).toBe(30);
    expect(dateKey.eachDay('2026-12-29', '2027-01-01')).toEqual([
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
    ]);
  });

  it('finds the weekday and the start of the week', () => {
    expect(dateKey.weekdayIndex('2026-12-20')).toBe(0); // Sunday
    expect(dateKey.startOfWeek('2026-12-20', 1)).toBe('2026-12-14'); // Monday-start
    expect(dateKey.startOfWeek('2026-12-20', 0)).toBe('2026-12-20'); // Sunday-start
    expect(dateKey.startOfMonth('2026-12-20')).toBe('2026-12-01');
  });
});
