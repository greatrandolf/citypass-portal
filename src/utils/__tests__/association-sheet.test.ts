/** Pure association-sheet mapping (no SheetJS). Synthetic data only. */
import { ImportError, MAX_FILE_IMPORT_ROWS, MAX_IMPORT_ROWS } from '@/services/import-error';
import {
  IMPORT_WARNINGS,
  normalizeBirthDate,
  normalizeContact,
  normalizeSex,
  parseAssociationTitle,
  parseAssociationWorkbook,
  parseOneWordTitle,
  isAssociationCode,
  SHEET_SKIP_REASONS,
  type SheetTable,
} from '@/utils/association-sheet';

const today = new Date(2026, 10, 25);

function sheet(name: string, cells: unknown[][], firstRow = 1): SheetTable {
  return { name, firstRow, cells };
}

const TITLE = ['(TVA) TEST VENDORS ASSOCIATION'];
const HEADER = ['NAME', '', 'AGE', 'SEX', 'DATE OF BIRTH', 'TYPE OF BUSINESS', 'BUSINESS ADDRESS', 'CONTACT #', 'RGSTD BRGY'];

describe('parseAssociationTitle', () => {
  it('reads "(CODE) NAME" and rejects anything else', () => {
    expect(parseAssociationTitle('  (tva)   TEST  VENDORS ASSOCIATION ')).toEqual({ code: 'TVA', name: 'TEST VENDORS ASSOCIATION' });
    expect(parseAssociationTitle('TEST VENDORS ASSOCIATION')).toBeNull();
    expect(parseAssociationTitle('(TVA)')).toEqual({ code: 'TVA', name: 'TVA' });
    expect(parseAssociationTitle('')).toBeNull();
  });

  it('reads dashed codes, keeps inner " - " in the name, and code-only titles (AC1)', () => {
    expect(parseAssociationTitle('(SAVE-A) SIDEWALK AREA VENDORS EMPOWERMENT - ASSOCIATION')).toEqual({
      code: 'SAVE-A',
      name: 'SIDEWALK AREA VENDORS EMPOWERMENT - ASSOCIATION',
    });
    expect(
      parseAssociationTitle('(CCSACTA-VA) CITY CENTRAL SCHOOL ABELLANA COLLEGE TRADE AND ARTS - VENDORS ASSOCIATION'),
    ).toEqual({
      code: 'CCSACTA-VA',
      name: 'CITY CENTRAL SCHOOL ABELLANA COLLEGE TRADE AND ARTS - VENDORS ASSOCIATION',
    });
    expect(parseAssociationTitle('(FFVA)')).toEqual({ code: 'FFVA', name: 'FFVA' });
    expect(parseAssociationTitle(' (ffva)  ')).toEqual({ code: 'FFVA', name: 'FFVA' });
  });

  it('strips one leading separator after the code', () => {
    expect(parseAssociationTitle('(TVA) - TEST VENDORS')).toEqual({ code: 'TVA', name: 'TEST VENDORS' });
    expect(parseAssociationTitle('(TVA) – TEST VENDORS')).toEqual({ code: 'TVA', name: 'TEST VENDORS' });
    expect(parseAssociationTitle('(TVA): TEST VENDORS')).toEqual({ code: 'TVA', name: 'TEST VENDORS' });
    expect(parseAssociationTitle('(TVA) -')).toEqual({ code: 'TVA', name: 'TVA' });
  });

  it('rejects bad codes (AC2)', () => {
    for (const title of ['(-AB) X', '(AB-) X', '(A--B) X', '(SAVE A) X', `(${'A'.repeat(21)}) X`, '(AB_C) X', '() X']) {
      expect(parseAssociationTitle(title)).toBeNull();
    }
    expect(parseAssociationTitle(`(${'A'.repeat(20)}) X`)).toEqual({ code: 'A'.repeat(20), name: 'X' });
  });
});

/** Same vectors as the backend's validation.test.ts (code rule must not drift). */
describe('isAssociationCode', () => {
  it.each(['SAVE-A', 'CCSACTA-VA', 'FFVA', 'NAMASAJO', 'A', 'A1', 'A-B-C', '12345678901234567890'])('accepts %s', (code) => {
    expect(isAssociationCode(code)).toBe(true);
  });
  it.each(['-AB', 'AB-', 'A--B', 'SAVE A', '123456789012345678901', '', '-', 'AB_C', 'save-a'])('rejects %j', (code) => {
    expect(isAssociationCode(code)).toBe(false);
  });
});

describe('parseOneWordTitle', () => {
  it('reads a one-word code (AC1)', () => {
    expect(parseOneWordTitle('NAMASAJO')).toEqual({ code: 'NAMASAJO', name: 'NAMASAJO' });
    expect(parseOneWordTitle('  namasajo ')).toEqual({ code: 'NAMASAJO', name: 'NAMASAJO' });
    expect(parseOneWordTitle('SAVE-A')).toEqual({ code: 'SAVE-A', name: 'SAVE-A' });
    for (const code of ['CCSACTA-VA', 'NAMASAJO', 'PLAZAVA', 'KSMCVA', 'MAYAVA', 'DEC-VA', 'JAN-A']) {
      expect(parseOneWordTitle(code)).toEqual({ code, name: code });
    }
  });

  it('rejects dates typed as text and bare month names (AC2)', () => {
    for (const cell of [
      '15-JAN-2024',
      'JAN-2024',
      'DEC-11-2026',
      'dec-11-2026',
      '2024-01-15',
      '01-15-2024',
      '15-01-24',
      'JANUARY-15-2024',
      '15-SEPT-2024',
      'SEPTEMBER-2024',
      '2024-MAR',
      'JAN',
      'MAY',
      'DECEMBER',
      'Sept',
    ]) {
      expect(parseOneWordTitle(cell)).toBeNull();
    }
  });

  it('rejects numbers, placeholders, dates, multi-word text and bad codes (AC2)', () => {
    for (const cell of ['2024', 2024, 'N/A', 'NA', 'NONE', '1/2/2024', '2024-01-02', new Date(2024, 0, 2), 'LIST OF MEMBERS', '-AB', 'A--B', 'A'.repeat(21), '', null]) {
      expect(parseOneWordTitle(cell)).toBeNull();
    }
  });
});

describe('normalizers (AI2)', () => {
  it('contact: strips spaces/dashes, keeps PH mobiles, N/A -> empty, invalid -> warning', () => {
    expect(normalizeContact('0917 - 000 - 0000')).toEqual({ value: '09170000000' });
    expect(normalizeContact('0917-000-0001')).toEqual({ value: '09170000001' });
    expect(normalizeContact('+63 917 000 0001')).toEqual({ value: '+639170000001' });
    expect(normalizeContact(9170000001)).toEqual({ value: '09170000001' });
    expect(normalizeContact('N/A')).toEqual({ value: null });
    expect(normalizeContact('')).toEqual({ value: null });
    expect(normalizeContact('0917-000-001')).toEqual({ value: null, warning: IMPORT_WARNINGS.contact });
    expect(normalizeContact(12345)).toEqual({ value: null, warning: IMPORT_WARNINGS.contact });
  });

  it('birth date: Excel dates/serials, M/D/YYYY and MM/DD/YYYY text; invalid or future -> warning', () => {
    expect(normalizeBirthDate(new Date(Date.UTC(1980, 2, 4)), today)).toEqual({ value: '1980-03-04' });
    // Float noise just before midnight still lands on the right day.
    expect(normalizeBirthDate(new Date(Date.UTC(1980, 2, 4) - 500), today)).toEqual({ value: '1980-03-04' });
    expect(normalizeBirthDate(29284, today)).toEqual({ value: '1980-03-04' });
    expect(normalizeBirthDate('3/4/1980', today)).toEqual({ value: '1980-03-04' });
    expect(normalizeBirthDate('03/04/1980', today)).toEqual({ value: '1980-03-04' });
    expect(normalizeBirthDate('1980-03-04', today)).toEqual({ value: '1980-03-04' });
    expect(normalizeBirthDate('?', today)).toEqual({ value: null });
    for (const bad of ['02/30/1980', '13/01/1980', '05/05/____', '1/2/80', '12/31/2030']) {
      expect(normalizeBirthDate(bad, today)).toEqual({ value: null, warning: IMPORT_WARNINGS.birthDate });
    }
  });

  it('sex: F/M/FEMALE/MALE; blank -> empty; other -> warning', () => {
    expect(normalizeSex(' f ')).toEqual({ value: 'F' });
    expect(normalizeSex('MALE')).toEqual({ value: 'M' });
    expect(normalizeSex('')).toEqual({ value: null });
    expect(normalizeSex('X')).toEqual({ value: null, warning: IMPORT_WARNINGS.sex });
  });
});

describe('parseAssociationWorkbook', () => {
  it('maps the optional emergency contact columns (AC7); a file without them still imports', () => {
    const parsed = parseAssociationWorkbook(
      [
        sheet('A', [
          TITLE,
          ['NAME', 'CONTACT #', 'EMERGENCY CONTACT', 'EMERGENCY ADDRESS', 'EMERGENCY CONTACT NO.'],
          ['Testa Vendor', '0917 000 0001', ' Testo  Contacta ', 'Test Lane 3', '0918-000-1111'],
          ['Testb Vendor', '', 'N/A', '', '12345'],
          ['Testc Vendor', '', '', '', 9180002222],
        ]),
        sheet('B', [['(SVA) SAMPLE'], ['NAME', 'CONTACT PERSON', 'EMERGENCY NUMBER'], ['Testd Vendor', 'Testd Contact', '+63 918 000 3333']]),
        sheet('C', [['(OVA) OTHER'], ['NAME', 'CONTACT NO'], ['Teste Vendor', '0917 000 0005']]),
      ],
      today,
    );
    const by = (name: string) => parsed.rows.find((r) => r.fullName === name);
    expect(by('Testa Vendor')).toMatchObject({
      contactNumber: '09170000001',
      emergencyContactName: 'Testo Contacta',
      emergencyContactAddress: 'Test Lane 3',
      emergencyContactNumber: '09180001111',
    });
    expect(by('Testb Vendor')).toMatchObject({ emergencyContactName: null, emergencyContactAddress: null, emergencyContactNumber: null });
    expect(by('Testc Vendor')).toMatchObject({ emergencyContactNumber: '09180002222' });
    expect(by('Testd Vendor')).toMatchObject({ emergencyContactName: 'Testd Contact', emergencyContactNumber: '+639180003333' });
    expect(by('Teste Vendor')).toMatchObject({
      contactNumber: '09170000005',
      emergencyContactName: null,
      emergencyContactAddress: null,
      emergencyContactNumber: null,
    });
    expect(parsed.warnings).toEqual([{ sheet: 'A', row: 4, message: IMPORT_WARNINGS.emergencyContactNumber }]);
  });

  it('uses the header column itself when it holds names (no merged number column)', () => {
    const parsed = parseAssociationWorkbook(
      [sheet('List', [TITLE, ['Name', 'Type of Business', 'Contact No.'], ['Testa Vendor', 'Food', '0917 000 0001']])],
      today,
    );
    expect(parsed.rows).toEqual([
      expect.objectContaining({ sheet: 'List', row: 3, fullName: 'Testa Vendor', businessType: 'Food', contactNumber: '09170000001' }),
    ]);
  });

  it('reports sheets without a title or a NAME header, and still imports the good sheets', () => {
    const parsed = parseAssociationWorkbook(
      [
        sheet('NoTitle', [HEADER, [1, 'Testa Vendor']]),
        sheet('NoCode', [['Some heading'], HEADER, [1, 'Testa Vendor']]),
        sheet('NoHeader', [TITLE, ['VENDOR', 'AGE'], ['Testa Vendor', 40]]),
        sheet('Empty', [[], ['']]),
        sheet('Good', [TITLE, [], HEADER, [1, 'Testa Vendor', 40, 'F', '1/2/1980', 'Food', 'Test St', '0917-000-0001', 'X']]),
      ],
      today,
    );
    expect(parsed.skippedSheets).toEqual([
      { sheet: 'NoTitle', reason: SHEET_SKIP_REASONS.noTitle },
      { sheet: 'NoCode', reason: SHEET_SKIP_REASONS.noCode },
      { sheet: 'NoHeader', reason: SHEET_SKIP_REASONS.noHeader },
    ]);
    expect(parsed.rows.map((r) => [r.sheet, r.row, r.fullName, r.birthDate])).toEqual([['Good', 4, 'Testa Vendor', '1980-01-02']]);
  });

  it('imports the four title forms with no skipped sheets (AC1, AC4)', () => {
    const vendorRow = [1, 'Testa Vendor', 40, 'F', '1/2/1980', 'Food', 'Test St', '0917-000-0001', 'X'];
    const parsed = parseAssociationWorkbook(
      [
        sheet('SAVE-A', [['(SAVE-A) SIDEWALK AREA VENDORS EMPOWERMENT - ASSOCIATION'], HEADER, vendorRow]),
        sheet('CCSACTA', [
          ['(CCSACTA-VA) CITY CENTRAL SCHOOL ABELLANA COLLEGE TRADE AND ARTS - VENDORS ASSOCIATION'],
          [],
          HEADER,
          vendorRow,
        ]),
        sheet('NAMASAJO', [['', 'NAMASAJO'], ['LIST OF MEMBERS'], HEADER, vendorRow]),
        sheet('FFVA', [['(FFVA)'], HEADER, vendorRow]),
      ],
      today,
    );
    expect(parsed.skippedSheets).toEqual([]);
    expect(parsed.associations).toEqual([
      { code: 'SAVE-A', name: 'SIDEWALK AREA VENDORS EMPOWERMENT - ASSOCIATION' },
      { code: 'CCSACTA-VA', name: 'CITY CENTRAL SCHOOL ABELLANA COLLEGE TRADE AND ARTS - VENDORS ASSOCIATION' },
      { code: 'NAMASAJO', name: 'NAMASAJO' },
      { code: 'FFVA', name: 'FFVA' },
    ]);
    expect(parsed.rows.map((r) => r.associationCode)).toEqual(['SAVE-A', 'CCSACTA-VA', 'NAMASAJO', 'FFVA']);
  });

  it('a (CODE) title below a one-word cell wins (AC3)', () => {
    const parsed = parseAssociationWorkbook(
      [sheet('S', [['MEMBERS'], ['(TVA) TEST VENDORS ASSOCIATION'], HEADER, [1, 'Testa Vendor']])],
      today,
    );
    expect(parsed.associations).toEqual([{ code: 'TVA', name: 'TEST VENDORS ASSOCIATION' }]);
  });

  it('pass 2 uses only the first non-blank cell and skips non-code cells (AC2)', () => {
    const parsed = parseAssociationWorkbook(
      [
        sheet('Year', [['2024'], HEADER, [1, 'Testa Vendor']]),
        sheet('Na', [['N/A'], HEADER, [1, 'Testa Vendor']]),
        sheet('Date', [[new Date(2024, 0, 2)], HEADER, [1, 'Testa Vendor']]),
        sheet('List', [['LIST OF MEMBERS'], ['NAMASAJO'], HEADER, [1, 'Testa Vendor']]),
        sheet('Spaced', [['(SAVE A) SIDEWALK VENDORS'], HEADER, [1, 'Testa Vendor']]),
        sheet('Good', [['NAMASAJO'], HEADER, [1, 'Testa Vendor']]),
      ],
      today,
    );
    expect(parsed.skippedSheets).toEqual([
      { sheet: 'Year', reason: SHEET_SKIP_REASONS.noTitle },
      { sheet: 'Na', reason: SHEET_SKIP_REASONS.noTitle },
      { sheet: 'Date', reason: SHEET_SKIP_REASONS.noTitle },
      { sheet: 'List', reason: SHEET_SKIP_REASONS.noCode },
      { sheet: 'Spaced', reason: SHEET_SKIP_REASONS.noCode },
    ]);
    expect(parsed.associations).toEqual([{ code: 'NAMASAJO', name: 'NAMASAJO' }]);
  });

  it('a real name from another sheet replaces a code-only placeholder for the same code', () => {
    const parsed = parseAssociationWorkbook(
      [
        sheet('A', [['(FFVA)'], HEADER, [1, 'Testa Vendor']]),
        sheet('B', [['(FFVA) FRUIT FRESH VENDORS ASSOC'], HEADER, [1, 'Testb Vendor']]),
        sheet('C', [['(FFVA)'], HEADER, [1, 'Testc Vendor']]),
      ],
      today,
    );
    expect(parsed.associations).toEqual([{ code: 'FFVA', name: 'FRUIT FRESH VENDORS ASSOC' }]);
  });

  it('skip texts', () => {
    expect(SHEET_SKIP_REASONS.noTitle).toBe(
      'No association title above the header row. Use "(CODE) NAME", "(CODE)" or a one-word code such as "NAMASAJO"',
    );
    expect(SHEET_SKIP_REASONS.noCode).toBe('Title has no association code. Write it as "(CODE) NAME"');
  });

  it('throws missing-headers when no sheet is an association list, empty for a blank file', () => {
    expect(() => parseAssociationWorkbook([sheet('A', [['x', 'y'], [1, 2]])], today)).toThrow(ImportError);
    try {
      parseAssociationWorkbook([sheet('A', [['x', 'y'], [1, 2]])], today);
    } catch (error) {
      expect((error as ImportError).code).toBe('missing-headers');
    }
    expect(() => parseAssociationWorkbook([sheet('A', [])], today)).toThrow(expect.objectContaining({ code: 'empty' }));
  });

  it(`accepts more than ${MAX_IMPORT_ROWS} rows (batched later) and limits the file to ${MAX_FILE_IMPORT_ROWS}`, () => {
    expect(MAX_IMPORT_ROWS).toBe(500);
    expect(MAX_FILE_IMPORT_ROWS).toBe(10_000);
    const rows = (n: number, prefix: string) => Array.from({ length: n }, (_, i) => [i + 1, `${prefix} Vendor ${i}`]);
    // A 700-row sheet is no longer an error.
    const big = parseAssociationWorkbook([sheet('A', [TITLE, HEADER, ...rows(700, 'Alpha')])], today);
    expect(big.rows).toHaveLength(700);
    const ok = parseAssociationWorkbook(
      [sheet('A', [TITLE, HEADER, ...rows(5000, 'Alpha')]), sheet('B', [['(SVA) SAMPLE'], HEADER, ...rows(5000, 'Bravo')])],
      today,
    );
    expect(ok.rows).toHaveLength(10_000);
    const over = () =>
      parseAssociationWorkbook(
        [sheet('A', [TITLE, HEADER, ...rows(5000, 'Alpha')]), sheet('B', [['(SVA) SAMPLE'], HEADER, ...rows(5001, 'Bravo')])],
        today,
      );
    expect(over).toThrow(expect.objectContaining({ code: 'too-many-rows' }));
    // AC7: the message names the row count and the limit.
    expect(over).toThrow('This file has 10,001 vendor rows; the limit is 10,000 per file. Split it and try again.');
  });
});
