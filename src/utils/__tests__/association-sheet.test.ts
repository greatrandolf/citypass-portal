/** Pure association-sheet mapping (no SheetJS). Synthetic data only. */
import { ImportError, MAX_IMPORT_ROWS } from '@/services/import-error';
import {
  IMPORT_WARNINGS,
  normalizeBirthDate,
  normalizeContact,
  normalizeSex,
  parseAssociationTitle,
  parseAssociationWorkbook,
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
    expect(parseAssociationTitle('(TVA)')).toBeNull();
    expect(parseAssociationTitle('')).toBeNull();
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
        sheet('NoTitle', [['Some heading'], HEADER, [1, 'Testa Vendor']]),
        sheet('NoHeader', [TITLE, ['VENDOR', 'AGE'], ['Testa Vendor', 40]]),
        sheet('Empty', [[], ['']]),
        sheet('Good', [TITLE, [], HEADER, [1, 'Testa Vendor', 40, 'F', '1/2/1980', 'Food', 'Test St', '0917-000-0001', 'X']]),
      ],
      today,
    );
    expect(parsed.skippedSheets).toEqual([
      { sheet: 'NoTitle', reason: SHEET_SKIP_REASONS.noTitle },
      { sheet: 'NoHeader', reason: SHEET_SKIP_REASONS.noHeader },
    ]);
    expect(parsed.rows.map((r) => [r.sheet, r.row, r.fullName, r.birthDate])).toEqual([['Good', 4, 'Testa Vendor', '1980-01-02']]);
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

  it(`limits the whole file to ${MAX_IMPORT_ROWS} vendor rows`, () => {
    const rows = (n: number, prefix: string) => Array.from({ length: n }, (_, i) => [i + 1, `${prefix} Vendor ${i}`]);
    const ok = parseAssociationWorkbook(
      [sheet('A', [TITLE, HEADER, ...rows(250, 'Alpha')]), sheet('B', [['(SVA) SAMPLE'], HEADER, ...rows(250, 'Bravo')])],
      today,
    );
    expect(ok.rows).toHaveLength(500);
    expect(() =>
      parseAssociationWorkbook(
        [sheet('A', [TITLE, HEADER, ...rows(250, 'Alpha')]), sheet('B', [['(SVA) SAMPLE'], HEADER, ...rows(251, 'Bravo')])],
        today,
      ),
    ).toThrow(expect.objectContaining({ code: 'too-many-rows' }));
  });
});
