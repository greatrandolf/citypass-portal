/**
 * Street Sweepers form validation. Same rules and messages as the server
 * (`citypass-backend/functions/src/sweepers/input.ts`), duplicated on purpose (no cross-folder imports).
 */
import type { IsoWeekday } from '@/services/sweepers';

import { isIsoDate } from './sweeper-schedule';

export const SWEEPER_FORM_MESSAGES = {
  nameRequired: "Enter the cleaner's full name",
  nameLength: 'Name must be 2 to 80 characters',
  nameChars: "Use letters, spaces, and . , ' - only",
  districtNameRequired: 'Enter the district name',
  districtNameLength: 'District name must be 2 to 60 characters',
  routeNumber: 'Route number must be a whole number from 1 to 99',
  labelLength: 'Label must be 2 to 60 characters',
  streetLength: 'Street must be 120 characters or fewer',
  daysRequired: 'Choose at least one day',
  daysInvalid: 'Days must be different weekdays from Monday to Sunday',
  startMinute: 'Start time must be from 00:00 to 23:59',
  endMinute: 'End time must be from 00:01 to 24:00',
  endAfterStart: 'End time must be after the start time',
  dateFormat: 'Enter a real date as YYYY-MM-DD',
  startPast: 'Start date cannot be before today',
  endBeforeStart: 'End date cannot be before the start date',
  cleanerRequired: 'Choose a cleaner',
} as const;

const NAME_CHARS = /^[A-Za-zÀ-ÖØ-öø-ÿ .,'-]+$/;

/** Trims and collapses runs of whitespace (as the server stores names). */
export function cleanText(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function validateCleanerName(raw: string): string | undefined {
  const m = SWEEPER_FORM_MESSAGES;
  const name = cleanText(raw);
  if (!name) return m.nameRequired;
  if (name.length < 2 || name.length > 80) return m.nameLength;
  if (!NAME_CHARS.test(name)) return m.nameChars;
  return undefined;
}

export function validateDistrictName(raw: string): string | undefined {
  const name = cleanText(raw);
  if (!name) return SWEEPER_FORM_MESSAGES.districtNameRequired;
  if (name.length < 2 || name.length > 60) return SWEEPER_FORM_MESSAGES.districtNameLength;
  return undefined;
}

export type RouteFormValues = { number: string; label: string; street: string };
export type RouteFormErrors = Partial<Record<keyof RouteFormValues, string>>;

/** The route number as an integer, or null when the text is not a whole number. */
export function parseRouteNumber(text: string): number | null {
  return /^\s*\d{1,3}\s*$/.test(text) ? Number(text.trim()) : null;
}

export function validateRouteForm(v: RouteFormValues): RouteFormErrors {
  const m = SWEEPER_FORM_MESSAGES;
  const errors: RouteFormErrors = {};
  const n = parseRouteNumber(v.number);
  if (n === null || n < 1 || n > 99) errors.number = m.routeNumber;
  const label = cleanText(v.label);
  if (label.length < 2 || label.length > 60) errors.label = m.labelLength;
  if (cleanText(v.street).length > 120) errors.street = m.streetLength;
  return errors;
}

export type AssignmentFormValues = {
  cleanerId: string;
  daysOfWeek: readonly number[];
  startMinute: number | null;
  endMinute: number | null;
  startDate: string;
  /** '' = open-ended. */
  endDate: string;
};

export type AssignmentFormErrors = Partial<Record<'cleanerId' | 'daysOfWeek' | 'startMinute' | 'endMinute' | 'startDate' | 'endDate', string>>;

/** Validates the assignment dialog (`today` = Manila today). Same rules as `parseAssignmentInput`. */
export function validateAssignmentForm(v: AssignmentFormValues, today: string): AssignmentFormErrors {
  const m = SWEEPER_FORM_MESSAGES;
  const errors: AssignmentFormErrors = {};
  if (!v.cleanerId) errors.cleanerId = m.cleanerRequired;
  if (v.daysOfWeek.length === 0) errors.daysOfWeek = m.daysRequired;
  else if (!v.daysOfWeek.every((d) => Number.isInteger(d) && d >= 1 && d <= 7) || new Set(v.daysOfWeek).size !== v.daysOfWeek.length) {
    errors.daysOfWeek = m.daysInvalid;
  }
  const s = v.startMinute;
  const e = v.endMinute;
  const startOk = s !== null && Number.isInteger(s) && s >= 0 && s <= 1439;
  const endOk = e !== null && Number.isInteger(e) && e >= 1 && e <= 1440;
  if (!startOk) errors.startMinute = m.startMinute;
  if (!endOk) errors.endMinute = m.endMinute;
  if (startOk && endOk && (s as number) >= (e as number)) errors.endMinute = m.endAfterStart;
  const start = v.startDate.trim();
  if (!isIsoDate(start)) errors.startDate = m.dateFormat;
  else if (start < today) errors.startDate = m.startPast;
  const end = v.endDate.trim();
  if (end) {
    if (!isIsoDate(end)) errors.endDate = m.dateFormat;
    else if (isIsoDate(start) && end < start) errors.endDate = m.endBeforeStart;
  }
  return errors;
}

export const sortedDays = (days: readonly number[]): IsoWeekday[] => [...new Set(days)].sort((a, b) => a - b) as IsoWeekday[];

/** Start-time choices: 00:00 … 23:45 in 15-minute steps. End adds 24:00 (1440) and drops 00:00. */
export const START_MINUTES: readonly number[] = Array.from({ length: 96 }, (_, i) => i * 15);
export const END_MINUTES: readonly number[] = Array.from({ length: 96 }, (_, i) => (i + 1) * 15);
