/**
 * TEST-ONLY synthetic association vendor-list workbook. Reproduces the structure of the real
 * association lists (which contain personal data and are never copied into the repo) with
 * invented values:
 *   - 4 sheets ("Sheet1".."Sheet4"), one association each;
 *   - A1 title "(CODE) NAME" merged over A1:L2, row 2 blank;
 *   - row 3 header with NAME merged over A:B (A = running number, B = name);
 *   - SEX vs GENDER and RGSTD BRGY vs REGISTERED BRGY header variants;
 *   - birth dates as Excel date cells and as M/D/YYYY / MM/DD/YYYY text (plus a few bad ones);
 *   - contacts written "0917-000-0001", "0917 - 000 - 0002", "0917 000 0003", and "N/A";
 *   - trailing empty rows (sheet range down to row 1000) on three sheets.
 */
import type * as XLSXType from 'xlsx';

type Cell = string | number | Date;

export const HEADER_SEX = [
  'NAME',
  '',
  'AGE',
  'SEX',
  'DATE OF BIRTH (month/date/year)',
  'CIVIL STATUS',
  'PLACE OF BIRTH',
  'RESIDENTIAL ADDRESS',
  'BUSINESS ADDRESS',
  'TYPE OF BUSINESS',
  'CONTACT #',
  'RGSTD BRGY',
];
const HEADER_GENDER = HEADER_SEX.map((h) => (h === 'SEX' ? 'GENDER' : h === 'RGSTD BRGY' ? 'REGISTERED BRGY' : h));
const HEADER_REG = HEADER_SEX.map((h) => (h === 'RGSTD BRGY' ? 'REGISTERED BRGY' : h));

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));

/** One synthetic data row: [no, name, age, sex, dob, civil, birthplace, residence, business addr, type, contact, brgy]. */
function row(no: number, name: string, sex: string, dob: Cell, contact: string, extra: Partial<Record<'type' | 'brgy' | 'civil' | 'res', string>> = {}): Cell[] {
  return [
    no,
    name,
    40,
    sex,
    dob,
    extra.civil ?? 'SINGLE',
    'TEST TOWN',
    extra.res ?? `TEST ROAD ${no}`,
    `TEST MARKET STALL ${no}`,
    extra.type ?? 'DRY GOODS',
    contact,
    extra.brgy ?? 'TEST BARANGAY',
  ];
}

export type SheetSpec = { name: string; title: string; header: string[]; rows: Cell[][]; trailingTo?: number };

export const WORKBOOK_SPEC: SheetSpec[] = [
  {
    name: 'Sheet1',
    title: '(TVA) TEST VENDORS and PHOTOGRAPHERS ASSOCIATION',
    header: HEADER_SEX,
    rows: [
      row(1, 'TESTER, ALPHA ONE', 'F', utc(1970, 1, 15), '0917-000-0001'),
      row(2, 'TESTER, BRAVO TWO', 'M', utc(1985, 12, 3), '0917 - 000 - 0002'),
      row(3, 'TESTER, CHARLIE THREE', 'F', '3/7/1990', 'N/A', { type: 'PHOTOGRAPHY' }),
      row(4, 'TESTER,  DELTA   FOUR ', 'F', '03/07/1991', '0917 000 0004'),
    ],
    trailingTo: 1000,
  },
  {
    name: 'Sheet2',
    title: '(SCTA) SAMPLE CANDLE TRADERS ASSOCIATION',
    header: HEADER_REG,
    rows: [
      row(1, 'SAMPLE, ECHO', 'F', utc(1962, 6, 30), '0918-000-1001', { type: 'CANDLES' }),
      row(2, 'SAMPLE, FOXTROT', 'F', '?', 'N/A', { type: 'CANDLES', brgy: '?' }),
      row(3, 'SAMPLE, GOLF', 'F', '12/345/1970', '0918-000-103', { type: 'CANDLES' }),
    ],
    trailingTo: 1000,
  },
  {
    name: 'Sheet3',
    title: '(OTVA) OTHER TEST UNITED VENDORS ASSOCIATION',
    header: HEADER_GENDER,
    rows: [
      row(1, 'HOTEL T. EXAMPLE', 'M', utc(1975, 2, 28), '0919-000-2001', { type: 'SOUVENIRS' }),
      row(2, 'INDIA E. EXAMPLE', 'F', '11/02/1980', '0919-000-2002', { type: 'SOUVENIRS' }),
      // A gap row in the middle, then one more vendor.
      ['', '', '', '', '', '', '', '', '', '', '', ''],
      row(4, 'JULIET E. EXAMPLE', 'X', utc(1999, 9, 9), '0919-000-2004', { type: 'SOUVENIRS' }),
    ],
  },
  {
    name: 'Sheet4',
    title: '(PTVA) PLAZA TEST VENDORS ASSOCIATION',
    header: HEADER_SEX,
    rows: [
      row(1, 'KILO PLACEHOLDER', 'M', utc(1968, 4, 1), '0920 000 3001', { civil: '', res: '' }),
      row(2, 'LIMA PLACEHOLDER', '', '04//05/1977', '0920 -000 - 3002'),
      row(3, 'MIKE PLACEHOLDER', 'F', '05/05/____', '0920-000-3003'),
      // Data without a name: skipped with a reason.
      [4, '', 40, 'F', '', '', '', '', '', 'FOOD', '0920-000-3004', ''],
      // Pre-numbered empty row: ignored.
      [5, '', '', '', '', '', '', '', '', '', '', ''],
    ],
    trailingTo: 1000,
  },
];

/** Expected aggregate parse results for `WORKBOOK_SPEC` (as of 2026-11-25). */
export const EXPECTED = {
  associations: ['TVA', 'SCTA', 'OTVA', 'PTVA'],
  namedRows: { Sheet1: 4, Sheet2: 3, Sheet3: 3, Sheet4: 3 } as Record<string, number>,
  total: 13,
};

/** Builds the synthetic workbook as .xlsx bytes with SheetJS. */
export function buildAssociationWorkbook(XLSX: typeof XLSXType, spec: SheetSpec[] = WORKBOOK_SPEC): Uint8Array {
  const wb = XLSX.utils.book_new();
  for (const sheet of spec) {
    const aoa: Cell[][] = [[sheet.title], [], sheet.header, ...sheet.rows];
    const ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true, UTC: true });
    ws['!merges'] = [XLSX.utils.decode_range('A1:L2'), XLSX.utils.decode_range('A3:B3')];
    if (sheet.trailingTo) ws['!ref'] = `A1:L${sheet.trailingTo}`;
    XLSX.utils.book_append_sheet(wb, ws, sheet.name);
  }
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new Uint8Array(out);
}
