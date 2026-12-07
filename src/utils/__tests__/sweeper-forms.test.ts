/** Form validation with the server's messages: cleaner and district names, routes, assignments (AC-18). */
import {
  END_MINUTES,
  parseRouteNumber,
  sortedDays,
  START_MINUTES,
  SWEEPER_FORM_MESSAGES as M,
  validateAssignmentForm,
  validateCleanerName,
  validateDistrictName,
  validateRouteForm,
  type AssignmentFormValues,
} from '@/utils/sweeper-forms';

const TODAY = '2026-12-07';
const OK: AssignmentFormValues = { cleanerId: 'c', daysOfWeek: [1, 2, 3, 4, 5], startMinute: 240, endMinute: 480, startDate: TODAY, endDate: '' };

describe('names', () => {
  it('cleaner names', () => {
    expect(validateCleanerName('  ')).toBe(M.nameRequired);
    expect(validateCleanerName('A')).toBe(M.nameLength);
    expect(validateCleanerName('SAMPLE, ALPHA 2')).toBe(M.nameChars);
    expect(validateCleanerName("  SAMPLE,  O'BRAVO-ÑO  ")).toBeUndefined();
  });

  it('district names', () => {
    expect(validateDistrictName('')).toBe(M.districtNameRequired);
    expect(validateDistrictName('D')).toBe(M.districtNameLength);
    expect(validateDistrictName('District 3')).toBeUndefined();
  });
});

describe('route form', () => {
  it('validates number, label and street', () => {
    expect(validateRouteForm({ number: '0', label: 'L', street: 'x'.repeat(121) })).toEqual({
      number: M.routeNumber,
      label: M.labelLength,
      street: M.streetLength,
    });
    expect(validateRouteForm({ number: '1.5', label: 'Test Route', street: '' }).number).toBe(M.routeNumber);
    expect(validateRouteForm({ number: '17', label: 'Test Route', street: '' })).toEqual({});
    expect(parseRouteNumber(' 17 ')).toBe(17);
    expect(parseRouteNumber('abc')).toBeNull();
  });
});

describe('validateAssignmentForm (AC-18)', () => {
  it('accepts Mon–Fri 4–8 AM from today, and every day 0–1440', () => {
    expect(validateAssignmentForm(OK, TODAY)).toEqual({});
    expect(validateAssignmentForm({ ...OK, daysOfWeek: [1, 2, 3, 4, 5, 6, 7], startMinute: 0, endMinute: 1440 }, TODAY)).toEqual({});
  });

  it.each([
    [{ cleanerId: '' }, 'cleanerId', M.cleanerRequired],
    [{ daysOfWeek: [] }, 'daysOfWeek', M.daysRequired],
    [{ daysOfWeek: [8] }, 'daysOfWeek', M.daysInvalid],
    [{ daysOfWeek: [1, 1] }, 'daysOfWeek', M.daysInvalid],
    [{ startMinute: 480, endMinute: 480 }, 'endMinute', M.endAfterStart],
    [{ startMinute: 1440 }, 'startMinute', M.startMinute],
    [{ startMinute: null }, 'startMinute', M.startMinute],
    [{ endMinute: 0 }, 'endMinute', M.endMinute],
    [{ endMinute: 1441 }, 'endMinute', M.endMinute],
    [{ startDate: '2026-02-30' }, 'startDate', M.dateFormat],
    [{ startDate: '2026-12-06' }, 'startDate', M.startPast],
    [{ endDate: '2026-12-06' }, 'endDate', M.endBeforeStart],
    [{ endDate: '12/31/2026' }, 'endDate', M.dateFormat],
  ] as const)('%j -> %s', (patch, field, message) => {
    expect(validateAssignmentForm({ ...OK, ...patch } as AssignmentFormValues, TODAY)[field]).toBe(message);
  });

  it('offers 15-minute steps: start 00:00–23:45, end 00:15–24:00', () => {
    expect(START_MINUTES).toHaveLength(96);
    expect(START_MINUTES[0]).toBe(0);
    expect(START_MINUTES.at(-1)).toBe(1425);
    expect(END_MINUTES[0]).toBe(15);
    expect(END_MINUTES.at(-1)).toBe(1440);
    expect(sortedDays([5, 1, 3, 1])).toEqual([1, 3, 5]);
  });
});
