/** Calendar-date helpers. All dates are plain `YYYY-MM-DD` strings in the device's local calendar. */

export type IsoDateParts = { year: number; month: number; day: number };

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Parses a strict `YYYY-MM-DD` string. Returns null for bad format or impossible dates (e.g. 2026-02-30). */
export function parseIsoDate(value: string): IsoDateParts | null {
  const match = ISO_DATE.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || month < 1 || month > 12 || day < 1) return null;
  if (day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

export function isValidIsoDate(value: string): boolean {
  return parseIsoDate(value) !== null;
}

function pad(n: number, width = 2): string {
  return String(n).padStart(width, '0');
}

/** Formats a Date as `YYYY-MM-DD` in local time. */
export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Formats parts as `YYYY-MM-DD`. */
export function formatIsoParts(parts: IsoDateParts): string {
  return `${pad(parts.year, 4)}-${pad(parts.month)}-${pad(parts.day)}`;
}

/** "Nov 24, 2027". Deterministic (own month table, not Intl) so server and client render match. */
export function formatDisplayDate(value: string): string | null {
  const parts = parseIsoDate(value);
  if (!parts) return null;
  return `${MONTHS_SHORT[parts.month - 1]} ${pad(parts.day)}, ${parts.year}`;
}

/** Formats an ISO timestamp's local date for display ("Nov 25, 2026"). */
export function formatDisplayTimestamp(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return formatDisplayDate(toIsoDate(date));
}

function dayNumber(parts: IsoDateParts): number {
  return Math.round(Date.UTC(parts.year, parts.month - 1, parts.day) / 86_400_000);
}

/** Whole calendar days from `today` (local date) to `value`. Null if `value` is invalid. */
export function daysFromToday(value: string, today: Date): number | null {
  const target = parseIsoDate(value);
  if (!target) return null;
  const now = { year: today.getFullYear(), month: today.getMonth() + 1, day: today.getDate() };
  return dayNumber(target) - dayNumber(now);
}

/** `today`'s local date one year later, as `YYYY-MM-DD` (Feb 29 becomes Feb 28). */
export function oneYearFrom(today: Date): string {
  const year = today.getFullYear() + 1;
  const month = today.getMonth() + 1;
  return formatIsoParts({ year, month, day: Math.min(today.getDate(), daysInMonth(year, month)) });
}

/** Whole years from `birthDate` (`YYYY-MM-DD`) to `today`'s local date; null if invalid or in the future. */
export function ageOn(birthDate: string, today: Date): number | null {
  const birth = parseIsoDate(birthDate);
  if (!birth) return null;
  const month = today.getMonth() + 1;
  const day = today.getDate();
  let age = today.getFullYear() - birth.year;
  if (month < birth.month || (month === birth.month && day < birth.day)) age -= 1;
  return age >= 0 ? age : null;
}

/** Asia/Manila is UTC+8 all year (no daylight saving time). */
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

/** "Dec 01, 2026, 9:05 AM" in Asia/Manila, or null for an invalid timestamp. */
export function formatManilaDateTime(iso: string): string | null {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  const d = new Date(ms + MANILA_OFFSET_MS);
  const hours = d.getUTCHours();
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  const date = formatDisplayDate(`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`);
  return `${date}, ${h12}:${pad(d.getUTCMinutes())} ${hours < 12 ? 'AM' : 'PM'}`;
}
