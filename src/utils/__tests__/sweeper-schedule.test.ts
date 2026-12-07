/** Manila shift math and route status (AC-22, AC-23). Fixed instants; no local-time getters. */
import type { Assignment } from '@/services/sweepers';
import {
  addDays,
  assignmentsConflict,
  currentOccurrence,
  epochDay,
  formatDays,
  formatManilaTime,
  formatMinute,
  formatShift,
  liveAssignments,
  manilaParts,
  manilaToday,
  occurrenceOn,
  routeStatus,
  routeStatusText,
  weekdayOf,
} from '@/utils/sweeper-schedule';

const A: Assignment = {
  id: 'a-1',
  cleanerId: 'c-1',
  routeId: 'r-1',
  districtId: 'd',
  daysOfWeek: [1, 2, 3, 4, 5],
  startMinute: 240,
  endMinute: 480,
  startDate: '2026-12-07',
  endDate: null,
  status: 'active',
};
const at = (iso: string) => new Date(iso);

describe('dates', () => {
  it('parses real dates only and knows weekdays', () => {
    expect(epochDay('1970-01-02')).toBe(1);
    expect(epochDay('2026-02-30')).toBeNull();
    expect(epochDay('2026-1-01')).toBeNull();
    expect(weekdayOf('2026-12-07')).toBe(1);
    expect(weekdayOf('2026-12-13')).toBe(7);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('reads Manila time regardless of the process time zone (UTC+8)', () => {
    expect(manilaParts(at('2026-12-06T16:00:00Z'))).toEqual({ date: '2026-12-07', weekday: 1, minute: 0 });
    expect(manilaParts(at('2026-12-06T15:59:00Z'))).toEqual({ date: '2026-12-06', weekday: 7, minute: 1439 });
    expect(manilaToday(at('2026-12-06T21:00:00Z'))).toBe('2026-12-07');
  });
});

describe('currentOccurrence (AC-22)', () => {
  it('Mon 04:00 Manila is the 2026-12-07 occurrence, end-exclusive at 08:00', () => {
    const occ = currentOccurrence(A, at('2026-12-06T20:00:00Z'));
    expect(occ?.date).toBe('2026-12-07');
    expect(occ?.start.toISOString()).toBe('2026-12-06T20:00:00.000Z');
    expect(occ?.end.toISOString()).toBe('2026-12-07T00:00:00.000Z');
    expect(currentOccurrence(A, at('2026-12-07T00:00:00Z'))).toBeNull();
  });

  it('15 minutes early is not current for status but is for check-in', () => {
    expect(currentOccurrence(A, at('2026-12-06T19:45:00Z'))).toBeNull();
    expect(currentOccurrence(A, at('2026-12-06T19:45:00Z'), 15)?.date).toBe('2026-12-07');
  });

  it('Saturday and Sunday night are not current; an all-day shift covers 23:59:59', () => {
    expect(currentOccurrence(A, at('2026-12-11T20:00:00Z'))).toBeNull();
    expect(currentOccurrence(A, at('2026-12-06T15:59:00Z'))).toBeNull();
    const allDay = { ...A, startMinute: 0, endMinute: 1440 };
    expect(currentOccurrence(allDay, at('2026-12-07T15:59:59Z'))?.date).toBe('2026-12-07');
  });

  it('respects the date range and status', () => {
    expect(occurrenceOn(A, '2026-12-04')).toBeNull();
    expect(occurrenceOn({ ...A, endDate: '2026-12-08' }, '2026-12-09')).toBeNull();
    expect(occurrenceOn({ ...A, status: 'ended' }, '2026-12-07')).toBeNull();
  });
});

describe('assignmentsConflict (AC-19)', () => {
  it('overlapping days and half-open minutes conflict', () => {
    expect(assignmentsConflict(A, { ...A, daysOfWeek: [3], startMinute: 420, endMinute: 540 })).toBe(true);
    expect(assignmentsConflict(A, { ...A, daysOfWeek: [6] })).toBe(false);
    expect(assignmentsConflict(A, { ...A, startMinute: 480, endMinute: 720 })).toBe(false);
    expect(assignmentsConflict({ ...A, endDate: '2026-12-10' }, { ...A, startDate: '2026-12-11' })).toBe(false);
    expect(assignmentsConflict({ ...A, status: 'ended' }, A)).toBe(false);
  });
});

describe('routeStatus (AC-23)', () => {
  const route = { id: 'r-1', lastCheckIn: null };
  const checkIn = (occurrenceDate: string, assignmentId = 'a-1') => ({
    checkInId: 'x',
    assignmentId,
    cleanerId: 'c-1',
    occurrenceDate,
    occurrenceEnd: '2026-12-07T00:00:00.000Z',
    at: '2026-12-06T20:12:00.000Z',
  });
  const MON_0500 = at('2026-12-06T21:00:00Z');

  it('unassigned without live assignments', () => {
    expect(routeStatus(route, [], MON_0500).kind).toBe('unassigned');
    expect(routeStatus(route, [{ ...A, status: 'ended' }], MON_0500).kind).toBe('unassigned');
    expect(routeStatus(route, [{ ...A, endDate: '2026-12-06' }], MON_0500).kind).toBe('unassigned');
    expect(liveAssignments('r-1', [A, { ...A, routeId: 'r-2' }], MON_0500)).toHaveLength(1);
  });

  it('off shift, awaiting check-in and checked in', () => {
    expect(routeStatus(route, [A], at('2026-12-07T02:00:00Z')).kind).toBe('off-shift');
    expect(routeStatus(route, [A], MON_0500)).toMatchObject({ kind: 'awaiting-check-in', assignmentId: 'a-1' });
    expect(routeStatus({ ...route, lastCheckIn: checkIn('2026-12-04') }, [A], MON_0500).kind).toBe('awaiting-check-in');
    expect(routeStatus({ ...route, lastCheckIn: checkIn('2026-12-07', 'other') }, [A], MON_0500).kind).toBe('awaiting-check-in');
    const ok = routeStatus({ ...route, lastCheckIn: checkIn('2026-12-07') }, [A], MON_0500);
    expect(ok).toMatchObject({ kind: 'checked-in', checkedInAt: '2026-12-06T20:12:00.000Z' });
    expect(routeStatusText(ok)).toBe('Checked in 4:12 AM');
  });

  it('resets per occurrence: off shift at the end, awaiting again the next day', () => {
    const r = { ...route, lastCheckIn: checkIn('2026-12-07') };
    expect(routeStatus(r, [A], at('2026-12-07T00:00:00Z')).kind).toBe('off-shift');
    expect(routeStatus(r, [A], at('2026-12-07T21:00:00Z')).kind).toBe('awaiting-check-in');
  });
});

describe('formatting', () => {
  it('days, minutes, shifts and Manila times', () => {
    expect(formatDays([1, 2, 3, 4, 5])).toBe('Mon–Fri');
    expect(formatDays([1, 2, 3, 4, 5, 6, 7])).toBe('Every day');
    expect(formatDays([6, 7])).toBe('Sat, Sun');
    expect(formatDays([1, 3, 5])).toBe('Mon, Wed, Fri');
    expect(formatMinute(240)).toBe('4:00 AM');
    expect(formatMinute(0)).toBe('12:00 AM');
    expect(formatMinute(780)).toBe('1:00 PM');
    expect(formatShift(240, 480)).toBe('4:00–8:00 AM');
    expect(formatShift(480, 780)).toBe('8:00 AM–1:00 PM');
    expect(formatManilaTime('2026-12-06T20:12:00Z')).toBe('4:12 AM');
    expect(formatManilaTime('nope')).toBe('');
  });

  // SSV2-UI-2: 1440 is the end of the day, not a second midnight start.
  it('an all-day shift reads "All day" and an end of 1440 reads "12:00 midnight"', () => {
    expect(formatShift(0, 1440)).toBe('All day');
    expect(formatMinute(1440)).toBe('12:00 midnight');
    expect(formatShift(1200, 1440)).toBe('8:00 PM–12:00 midnight');
    expect(formatShift(720, 1440)).toBe('12:00 PM–12:00 midnight');
    // Start of day is still 12:00 AM; a start other than 0 with end 1440 is not "All day".
    expect(formatMinute(0)).toBe('12:00 AM');
    expect(formatShift(15, 1440)).toBe('12:15 AM–12:00 midnight');
    expect(formatShift(0, 240)).toBe('12:00–4:00 AM');
  });

  it('every status has a text', () => {
    expect(routeStatusText({ kind: 'unassigned' })).toBe('Unassigned');
    expect(routeStatusText({ kind: 'off-shift' })).toBe('Off shift');
    expect(routeStatusText({ kind: 'awaiting-check-in' })).toBe('Awaiting check-in');
  });
});
