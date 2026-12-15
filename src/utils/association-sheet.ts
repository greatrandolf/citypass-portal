/**
 * Maps association vendor-list workbooks to import rows. Pure (no SheetJS): it takes each sheet's
 * cells as already read by `xls-import.web.ts`, so it runs and is tested on every platform.
 *
 * Expected sheet shape (one association per sheet):
 *   - an association title above the header, in one of these forms:
 *       `(CODE) FULL NAME`, e.g. `(ABC) ABC VENDORS ASSOCIATION` or
 *         `(SAVE-A) SIDEWALK AREA VENDORS EMPOWERMENT - ASSOCIATION` (one leading `-`, `–` or `:`
 *         after the `)` is dropped; dashes inside the name are kept);
 *       `(CODE)` alone, e.g. `(FFVA)`: the name is the code (the backend never overwrites an
 *         existing association name with it);
 *       a one-word code as the first non-blank cell above the header, e.g. `NAMASAJO`, used only
 *         when no cell has a `(CODE)` title.
 *     Codes are letters, digits and inner single dashes, at most 20 characters (same rule as the
 *     backend's `ASSOCIATION_CODE`);
 *   - a header row containing a `NAME` cell (often merged over a running-number column and the
 *     name column), plus columns such as SEX/GENDER, DATE OF BIRTH, CONTACT #, RGSTD BRGY and the
 *     optional EMERGENCY CONTACT / EMERGENCY ADDRESS / EMERGENCY CONTACT NO;
 *   - one vendor per row below it. Trailing empty rows are ignored.
 */
import { formatCount, ImportError, MAX_FILE_IMPORT_ROWS } from '@/services/import-error';
import type { Association, ImportRow, RowWarning, Sex, SkippedRow } from '@/services/vendors';
import { daysFromToday, formatIsoParts, parseIsoDate } from '@/utils/dates';
import { cleanText, isValidPhMobile } from '@/utils/validation';

/** One worksheet's cells by row; `firstRow` is the 1-based sheet row of `cells[0]`. */
export type SheetTable = { name: string; firstRow: number; cells: unknown[][] };

export type SkippedSheet = { sheet: string; reason: string };

export type ParsedWorkbook = {
  associations: Association[];
  rows: ImportRow[];
  /** Rows with data but no name. */
  skipped: SkippedRow[];
  /** Values that could not be read and were left empty (the row is still imported). */
  warnings: RowWarning[];
  /** Sheets without an association title, a NAME header, or vendor rows. */
  skippedSheets: SkippedSheet[];
};

/** Same texts as the backend's `IMPORT_WARNINGS`. */
export const IMPORT_WARNINGS = {
  contact: 'Contact number is not a PH mobile number — left empty',
  birthDate: 'Date of birth is not a valid date — left empty',
  sex: 'Sex is not F or M — left empty',
  emergencyContactNumber: 'Emergency contact number is not a PH mobile number — left empty',
} as const;

export const SHEET_SKIP_REASONS = {
  noTitle:
    'No association title above the header row. Use "(CODE) NAME", "(CODE)" or a one-word code such as "NAMASAJO"',
  noCode: 'Title has no association code. Write it as "(CODE) NAME"',
  noHeader: 'No header row with a NAME column',
  noRows: 'No vendor rows below the header',
} as const;

export const NAME_MISSING_REASON = 'Name is missing';

const TITLE = /^\(([A-Za-z0-9-]+)\)\s*(.*)$/;
/** Same pattern as the backend's `ASSOCIATION_CODE`; `--` is rejected separately. */
const ASSOCIATION_CODE = /^[A-Z0-9](?:[A-Z0-9-]{0,18}[A-Z0-9])?$/;
/** One separator between the `(CODE)` and the name, e.g. `(ABC) - NAME` or `(ABC): NAME`. */
const LEADING_SEPARATOR = /^[-–:]\s*/;
const MAX_ASSOCIATION_NAME = 120;

type ColumnKey =
  | 'sex'
  | 'birthDate'
  | 'civilStatus'
  | 'birthPlace'
  | 'residentialAddress'
  | 'businessAddress'
  | 'businessType'
  | 'contactNumber'
  | 'registeredBarangay'
  | 'emergencyContactName'
  | 'emergencyContactAddress'
  | 'emergencyContactNumber';

/** Header text (upper-cased, punctuation except `#` turned into spaces) → column. */
function columnFor(header: string): ColumnKey | null {
  // Emergency columns first: "EMERGENCY CONTACT NO" must not read as the vendor's own contact.
  if (/^EMERGENCY( CONTACT)?( PERSON)?( #| NO| NOS| NUMBER| MOBILE NO| MOBILE NUMBER)$/.test(header)) {
    return 'emergencyContactNumber';
  }
  if (/^EMERGENCY( CONTACT)?( PERSON)? ADDRESS$/.test(header)) return 'emergencyContactAddress';
  if (/^EMERGENCY CONTACT( PERSON| NAME)?$/.test(header) || header === 'CONTACT PERSON' || header === 'IN CASE OF EMERGENCY') {
    return 'emergencyContactName';
  }
  if (header === 'SEX' || header === 'GENDER') return 'sex';
  if (/^(DATE OF BIRTH|BIRTH ?DATE|DOB)\b/.test(header)) return 'birthDate';
  if (header === 'CIVIL STATUS') return 'civilStatus';
  if (header === 'PLACE OF BIRTH' || header === 'BIRTHPLACE' || header === 'BIRTH PLACE') return 'birthPlace';
  if (header === 'RESIDENTIAL ADDRESS' || header === 'HOME ADDRESS') return 'residentialAddress';
  if (header === 'BUSINESS ADDRESS') return 'businessAddress';
  if (header === 'TYPE OF BUSINESS' || header === 'BUSINESS TYPE' || header === 'KIND OF BUSINESS') return 'businessType';
  if (/^CONTACT( #| NO| NUMBER| NOS)?$/.test(header) || header === 'MOBILE NUMBER' || header === 'MOBILE NO') {
    return 'contactNumber';
  }
  if (/^(RGSTD|REGISTERED|REG) (BRGY|BARANGAY)$/.test(header) || header === 'BARANGAY' || header === 'BRGY') {
    return 'registeredBarangay';
  }
  return null;
}

function headerText(value: unknown): string {
  return String(value ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9#]+/g, ' ')
    .trim();
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString();
  return cleanText(String(value));
}

const EMPTY_MARKERS = new Set(['N/A', 'NA', 'NONE', '-', '--', '?', 'NIL']);

/** Trimmed text, or '' for blanks and placeholders such as `N/A`. */
export function optionalText(value: unknown): string {
  const text = cellText(value);
  return EMPTY_MARKERS.has(text.toUpperCase()) ? '' : text;
}

function isBlank(value: unknown): boolean {
  return cellText(value) === '';
}

function isNumberCell(value: unknown): boolean {
  return typeof value === 'number' || /^\d+\.?$/.test(cellText(value));
}

/** True for an upper-cased association code: letters/digits/inner single dashes, max 20. */
export function isAssociationCode(code: string): boolean {
  return ASSOCIATION_CODE.test(code) && !code.includes('--');
}

/**
 * `(CODE) NAME` or `(CODE)` → association (a code-only title uses the code as the name); null when
 * the text does not match or the code is invalid.
 */
export function parseAssociationTitle(value: unknown): Association | null {
  const match = TITLE.exec(cellText(value));
  if (!match) return null;
  const code = match[1].toUpperCase();
  if (!isAssociationCode(code)) return null;
  const name = cleanText(match[2].replace(LEADING_SEPARATOR, '')) || code;
  if (name.length > MAX_ASSOCIATION_NAME) return null;
  return { code, name };
}

const MONTH = /^(JAN(UARY)?|FEB(RUARY)?|MAR(CH)?|APR(IL)?|MAY|JUNE?|JULY?|AUG(UST)?|SEPT?(EMBER)?|OCT(OBER)?|NOV(EMBER)?|DEC(EMBER)?)$/;

/**
 * True for a date typed as text: dash-joined parts that are all month names or 1–4 digit groups,
 * e.g. `15-JAN-2024`, `JAN-2024`, `2024-01-15`, or a bare month name such as `JAN` / `DECEMBER`.
 */
function isDateLike(text: string): boolean {
  return text.split('-').every((part) => MONTH.test(part) || /^\d{1,4}$/.test(part));
}

/**
 * A one-word title such as `NAMASAJO` → `{ code, name: code }` (upper-cased). Null unless the cell
 * is a single token that is a valid code with at least one letter, not a placeholder (`N/A`) and
 * not a date typed as text or a bare month name (such a code can still be written as `(CODE)`).
 */
export function parseOneWordTitle(value: unknown): Association | null {
  if (typeof value !== 'string') return null;
  const text = cellText(value).toUpperCase();
  if (!text || /\s/.test(text) || EMPTY_MARKERS.has(text)) return null;
  if (!isAssociationCode(text) || !/[A-Z]/.test(text) || isDateLike(text)) return null;
  return { code: text, name: text };
}

export type NormalizedValue<T> = { value: T | null; warning?: string };

/**
 * Contact → `09XXXXXXXXX` / `+639XXXXXXXXX` with spaces and dashes removed; blank or `N/A` → null;
 * anything else → null with a warning.
 */
export function normalizeContact(
  value: unknown,
  invalidWarning: string = IMPORT_WARNINGS.contact,
): NormalizedValue<string> {
  if (typeof value === 'number' && Number.isInteger(value)) {
    // Spreadsheet apps store phone numbers as numbers, dropping the leading 0 or +.
    const digits = String(value);
    if (/^9\d{9}$/.test(digits)) return { value: `0${digits}` };
    if (/^639\d{9}$/.test(digits)) return { value: `+${digits}` };
    return { value: null, warning: invalidWarning };
  }
  const text = optionalText(value);
  if (!text) return { value: null };
  const compact = text.replace(/[\s-]/g, '');
  return isValidPhMobile(compact) ? { value: compact } : { value: null, warning: invalidWarning };
}

const DAY_MS = 86_400_000;
/** Excel serial day 25569 is 1970-01-01. */
const EXCEL_EPOCH_OFFSET = 25569;

function isoFromUtcDate(date: Date): string | null {
  if (Number.isNaN(date.getTime())) return null;
  // Date cells are midnights; round so float noise (23:59:59.9) never shifts the day.
  const rounded = new Date(Math.round(date.getTime() / DAY_MS) * DAY_MS);
  return formatIsoParts({
    year: rounded.getUTCFullYear(),
    month: rounded.getUTCMonth() + 1,
    day: rounded.getUTCDate(),
  });
}

const MDY = /^(\d{1,2})\s*[/-]+\s*(\d{1,2})\s*[/-]+\s*(\d{4})$/;

/**
 * Date of birth → `YYYY-MM-DD` from an Excel date (Date or serial number), `M/D/YYYY` /
 * `MM/DD/YYYY` text, or `YYYY-MM-DD`. Blank → null; invalid or in the future → null + warning.
 */
export function normalizeBirthDate(value: unknown, today: Date): NormalizedValue<string> {
  let iso: string | null = null;
  if (value instanceof Date) {
    iso = isoFromUtcDate(value);
  } else if (typeof value === 'number' && Number.isFinite(value)) {
    iso = value > 0 ? isoFromUtcDate(new Date((value - EXCEL_EPOCH_OFFSET) * DAY_MS)) : null;
  } else {
    const text = optionalText(value);
    if (!text) return { value: null };
    const mdy = MDY.exec(text);
    if (mdy) {
      iso = formatIsoParts({ year: Number(mdy[3]), month: Number(mdy[1]), day: Number(mdy[2]) });
    } else if (parseIsoDate(text)) {
      iso = text;
    }
  }
  if (!iso || !parseIsoDate(iso) || (daysFromToday(iso, today) ?? 1) > 0) {
    return { value: null, warning: IMPORT_WARNINGS.birthDate };
  }
  return { value: iso };
}

export function normalizeSex(value: unknown): NormalizedValue<Sex> {
  const text = optionalText(value).toUpperCase();
  if (!text) return { value: null };
  if (text === 'F' || text === 'FEMALE') return { value: 'F' };
  if (text === 'M' || text === 'MALE') return { value: 'M' };
  return { value: null, warning: IMPORT_WARNINGS.sex };
}

type SheetLayout = { association: Association; headerIndex: number; nameColumn: number; numberColumn: number | null; columns: Map<ColumnKey, number> };

function findLayout(table: SheetTable): SheetLayout | SkippedSheet {
  const headerIndex = table.cells.findIndex((row) => row.some((cell) => headerText(cell) === 'NAME'));
  if (headerIndex === -1) return { sheet: table.name, reason: SHEET_SKIP_REASONS.noHeader };

  const above = table.cells.slice(0, headerIndex).flat().filter((cell) => !isBlank(cell));
  // Pass 1: the first `(CODE) NAME` / `(CODE)` cell anywhere above the header.
  let association: Association | null = null;
  for (const cell of above) {
    association = parseAssociationTitle(cell);
    if (association) break;
  }
  // Pass 2: only the first non-blank cell, and only as a one-word code.
  if (!association && above.length > 0) {
    association = parseOneWordTitle(above[0]);
    if (!association && /\s/.test(cellText(above[0]))) {
      return { sheet: table.name, reason: SHEET_SKIP_REASONS.noCode };
    }
  }
  if (!association) return { sheet: table.name, reason: SHEET_SKIP_REASONS.noTitle };

  const header = table.cells[headerIndex];
  const headerColumn = header.findIndex((cell) => headerText(cell) === 'NAME');
  const columns = new Map<ColumnKey, number>();
  header.forEach((cell, index) => {
    const key = columnFor(headerText(cell));
    if (key && !columns.has(key)) columns.set(key, index);
  });

  // `NAME` merged over a running-number column and the name column: names are one column right.
  const data = table.cells.slice(headerIndex + 1);
  const numbersOnly = data.every((row) => isBlank(row[headerColumn]) || isNumberCell(row[headerColumn]));
  const nextHasText = data.some((row) => !isBlank(row[headerColumn + 1]) && !isNumberCell(row[headerColumn + 1]));
  const shifted = numbersOnly && nextHasText && isBlank(header[headerColumn + 1]);
  return {
    association,
    headerIndex,
    nameColumn: shifted ? headerColumn + 1 : headerColumn,
    numberColumn: shifted ? headerColumn : null,
    columns,
  };
}

/**
 * Maps every sheet. Throws `ImportError` when no sheet is usable or there are more than
 * `MAX_FILE_IMPORT_ROWS` vendor rows in total (the import sends them in batches). Row-level problems become skipped rows or warnings.
 */
export function parseAssociationWorkbook(sheets: readonly SheetTable[], today: Date): ParsedWorkbook {
  const result: ParsedWorkbook = { associations: [], rows: [], skipped: [], warnings: [], skippedSheets: [] };

  for (const table of sheets) {
    if (table.cells.every((row) => row.every(isBlank))) continue; // Empty sheet: nothing to report.
    const layout = findLayout(table);
    if (!('association' in layout)) {
      result.skippedSheets.push(layout);
      continue;
    }
    const { association, headerIndex, nameColumn, numberColumn, columns } = layout;
    const at = (row: unknown[], key: ColumnKey) => {
      const index = columns.get(key);
      return index === undefined ? undefined : row[index];
    };

    let sheetRows = 0;
    table.cells.slice(headerIndex + 1).forEach((cells, offset) => {
      const ref = { sheet: table.name, row: table.firstRow + headerIndex + 1 + offset };
      const fullName = cellText(cells[nameColumn]);
      if (!fullName) {
        // A pre-numbered empty row is not a problem; other data without a name is.
        const hasData = cells.some((cell, index) => index !== numberColumn && !isBlank(cell));
        if (hasData) result.skipped.push({ ...ref, reason: NAME_MISSING_REASON });
        return;
      }
      const contact = normalizeContact(at(cells, 'contactNumber'));
      const birth = normalizeBirthDate(at(cells, 'birthDate'), today);
      const sex = normalizeSex(at(cells, 'sex'));
      const emergency = normalizeContact(at(cells, 'emergencyContactNumber'), IMPORT_WARNINGS.emergencyContactNumber);
      for (const warning of [contact.warning, birth.warning, sex.warning, emergency.warning]) {
        if (warning) result.warnings.push({ ...ref, message: warning });
      }
      const text = (key: ColumnKey) => optionalText(at(cells, key)) || null;
      result.rows.push({
        ...ref,
        associationCode: association.code,
        fullName,
        businessType: cellText(at(cells, 'businessType')),
        businessAddress: cellText(at(cells, 'businessAddress')),
        contactNumber: contact.value,
        sex: sex.value,
        birthDate: birth.value,
        civilStatus: text('civilStatus'),
        birthPlace: text('birthPlace'),
        residentialAddress: text('residentialAddress'),
        registeredBarangay: text('registeredBarangay'),
        emergencyContactName: text('emergencyContactName'),
        emergencyContactAddress: text('emergencyContactAddress'),
        emergencyContactNumber: emergency.value,
      });
      sheetRows++;
    });

    if (sheetRows === 0 && !result.skipped.some((s) => s.sheet === table.name)) {
      result.skippedSheets.push({ sheet: table.name, reason: SHEET_SKIP_REASONS.noRows });
      continue;
    }
    const known = result.associations.findIndex((a) => a.code === association.code);
    if (known === -1) result.associations.push(association);
    // A real name from another sheet beats a code-only placeholder (name === code).
    else if (result.associations[known].name === association.code) result.associations[known] = association;
  }

  if (result.rows.length === 0) {
    if (result.skippedSheets.length > 0 && result.skipped.length === 0) {
      const reasons = result.skippedSheets.map((s) => `${s.sheet}: ${s.reason}`).join('; ');
      throw new ImportError('missing-headers', `No association vendor list found in this file. ${reasons}.`);
    }
    if (result.skipped.length === 0) throw new ImportError('empty', 'This file has no vendor rows to import.');
  }
  if (result.rows.length > MAX_FILE_IMPORT_ROWS) {
    throw new ImportError(
      'too-many-rows',
      `This file has ${formatCount(result.rows.length)} vendor rows; the limit is ${formatCount(MAX_FILE_IMPORT_ROWS)} per file. Split it and try again.`,
    );
  }
  return result;
}
