/**
 * Inspection Reports log (inspector-reports-log D5–D7): Asia/Manila day grouping, the date-range
 * presets and checks, and the client-side filters. Pure, so every rule is unit tested.
 */
import type { InvestigationStatus, ReportRange, ReportStatus, ReportSummary } from '@/services/reports';

import { formatIsoParts, parseIsoDate } from './dates';

/** Asia/Manila is UTC+8 all year (no daylight saving time). */
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;
/** Longest range the server accepts, both ends included. */
export const REPORT_RANGE_MAX_DAYS = 31;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

const pad = (n: number) => String(n).padStart(2, '0');

/** The Manila calendar date (`YYYY-MM-DD`) of an instant. */
export function manilaDay(at: Date | string): string {
  const ms = typeof at === 'string' ? Date.parse(at) : at.getTime();
  const d = new Date(ms + MANILA_OFFSET_MS);
  return formatIsoParts({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() });
}

function dayNumber(value: string): number | null {
  const parts = parseIsoDate(value);
  return parts ? Math.round(Date.UTC(parts.year, parts.month - 1, parts.day) / DAY_MS) : null;
}

/** `value` shifted by `days` calendar days. */
export function addDays(value: string, days: number): string {
  const n = dayNumber(value);
  if (n === null) return value;
  const d = new Date((n + days) * DAY_MS);
  return formatIsoParts({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() });
}

/** "10:42 AM" in Manila. */
export function formatManilaTime(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '';
  const d = new Date(ms + MANILA_OFFSET_MS);
  const hours = d.getUTCHours();
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${h12}:${pad(d.getUTCMinutes())} ${hours < 12 ? 'AM' : 'PM'}`;
}

/** "Tue, Dec 1, 2026" for a `YYYY-MM-DD` date. */
export function formatDayTitle(value: string): string {
  const n = dayNumber(value);
  const parts = parseIsoDate(value);
  if (n === null || !parts) return value;
  return `${WEEKDAYS[new Date(n * DAY_MS).getUTCDay()]}, ${MONTHS[parts.month - 1]} ${parts.day}, ${parts.year}`;
}

export type ReportSection = { key: string; title: string; data: ReportSummary[] };

/**
 * Sections by Manila day of the scan: "Today", "Yesterday", then "Tue, Dec 1, 2026"; newest day
 * first, newest scan first within a day.
 */
export function groupByManilaDay(reports: readonly ReportSummary[], now: Date): ReportSection[] {
  const today = manilaDay(now);
  const yesterday = addDays(today, -1);
  const byDay = new Map<string, ReportSummary[]>();
  for (const report of reports) {
    const key = manilaDay(report.scannedAt);
    const list = byDay.get(key);
    if (list) list.push(report);
    else byDay.set(key, [report]);
  }
  return [...byDay.keys()]
    .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
    .map((key) => ({
      key,
      title: key === today ? 'Today' : key === yesterday ? 'Yesterday' : formatDayTitle(key),
      data: [...(byDay.get(key) ?? [])].sort((a, b) => Date.parse(b.scannedAt) - Date.parse(a.scannedAt)),
    }));
}

export type RangePreset = 'today' | '7d' | '30d';

/** Today, the last 7 days or the last 30 days (both ends included, ending today in Manila). */
export function presetRange(preset: RangePreset, now: Date): ReportRange {
  const to = manilaDay(now);
  const span = preset === 'today' ? 0 : preset === '7d' ? 6 : 29;
  return { from: addDays(to, -span), to };
}

export const RANGE_MESSAGES = {
  format: 'Enter both dates.',
  order: 'The start date must be on or before the end date.',
  length: `Choose at most ${REPORT_RANGE_MAX_DAYS} days.`,
  future: "The end date can't be in the future.",
} as const;

/** An error message for a custom range, or null when it can be sent (at most 31 days, from <= to, no future end). */
export function validateRange(from: string, to: string, now: Date): string | null {
  const a = dayNumber(from);
  const b = dayNumber(to);
  if (a === null || b === null) return RANGE_MESSAGES.format;
  if (a > b) return RANGE_MESSAGES.order;
  if (b - a > REPORT_RANGE_MAX_DAYS - 1) return RANGE_MESSAGES.length;
  const today = dayNumber(manilaDay(now)) ?? b;
  if (b > today) return RANGE_MESSAGES.future;
  return null;
}

/** '' = any. */
export type ReportFilters = {
  reporterUid: string;
  status: ReportStatus | '';
  investigation: InvestigationStatus | '';
};

export const NO_FILTERS: ReportFilters = { reporterUid: '', status: '', investigation: '' };

export function activeFilterCount(filters: ReportFilters): number {
  return [filters.reporterUid, filters.status, filters.investigation].filter(Boolean).length;
}

/** The loaded rows that match every chosen filter (no request). */
export function applyReportFilters(reports: readonly ReportSummary[], filters: ReportFilters): ReportSummary[] {
  return reports.filter(
    (r) =>
      (!filters.reporterUid || r.reporter.uid === filters.reporterUid) &&
      (!filters.status || r.status === filters.status) &&
      (!filters.investigation || r.investigationStatus === filters.investigation),
  );
}

/** The distinct reporters of the loaded rows, by name ("Unknown inspector" when the name is missing). */
export function reportersOf(reports: readonly ReportSummary[]): { uid: string; name: string }[] {
  const byUid = new Map<string, string>();
  for (const r of reports) if (!byUid.has(r.reporter.uid)) byUid.set(r.reporter.uid, r.reporter.name || 'Unknown inspector');
  return [...byUid.entries()].map(([uid, name]) => ({ uid, name })).sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

/** "12 reports · 5 new". */
export function countSummary(reports: readonly ReportSummary[]): string {
  const total = reports.length;
  const fresh = reports.filter((r) => r.investigationStatus === 'new').length;
  return `${total} ${total === 1 ? 'report' : 'reports'} · ${fresh} new`;
}
