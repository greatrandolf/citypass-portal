/** Web-only spreadsheet import: SheetJS reading + association parsing, on a synthetic workbook. */
import * as XLSX from 'xlsx';

import { ImportError, MAX_IMPORT_BYTES } from '@/services/import-error';
import {
  isSupportedFileName,
  pickSpreadsheet,
  readPickedFile,
  readWorkbook,
  SPREADSHEET_IMPORT_SUPPORTED,
  type PickerDocument,
} from '@/services/xls-import.web';
import * as nativeImport from '@/services/xls-import';
import { IMPORT_WARNINGS, NAME_MISSING_REASON, parseAssociationWorkbook } from '@/utils/association-sheet';

import { buildAssociationWorkbook, EXPECTED } from '../../../jest/fixtures/association-workbook';

// Jest cannot run dynamic import(); load SheetJS synchronously instead.
jest.mock('@/services/sheetjs', () => ({ loadSheetJs: async () => jest.requireActual('xlsx') }));

const today = new Date(2026, 10, 25);
const workbook = () => ({ name: 'association-list.xlsx', bytes: buildAssociationWorkbook(XLSX) });

describe('readWorkbook + parseAssociationWorkbook (synthetic 4-sheet list, AI1/AI2)', () => {
  it('reads every sheet and imports one row per named vendor', async () => {
    const sheets = await readWorkbook(workbook());
    expect(sheets.map((s) => s.name)).toEqual(['Sheet1', 'Sheet2', 'Sheet3', 'Sheet4']);
    const parsed = parseAssociationWorkbook(sheets, today);
    expect(parsed.associations.map((a) => a.code)).toEqual(EXPECTED.associations);
    expect(parsed.associations[0]).toEqual({ code: 'TVA', name: 'TEST VENDORS and PHOTOGRAPHERS ASSOCIATION' });
    expect(parsed.rows).toHaveLength(EXPECTED.total);
    for (const [sheet, count] of Object.entries(EXPECTED.namedRows)) {
      expect(parsed.rows.filter((r) => r.sheet === sheet)).toHaveLength(count);
    }
    expect(parsed.skippedSheets).toEqual([]);
    expect(parsed.skipped).toEqual([{ sheet: 'Sheet4', row: 7, reason: NAME_MISSING_REASON }]);
  });

  it('normalizes names, contacts, dates, sex and the merged NAME column', async () => {
    const parsed = parseAssociationWorkbook(await readWorkbook(workbook()), today);
    const bySheetRow = (sheet: string, row: number) => parsed.rows.find((r) => r.sheet === sheet && r.row === row);
    expect(bySheetRow('Sheet1', 4)).toEqual({
      sheet: 'Sheet1',
      row: 4,
      associationCode: 'TVA',
      fullName: 'TESTER, ALPHA ONE',
      businessType: 'DRY GOODS',
      businessAddress: 'TEST MARKET STALL 1',
      contactNumber: '09170000001',
      sex: 'F',
      birthDate: '1970-01-15',
      civilStatus: 'SINGLE',
      birthPlace: 'TEST TOWN',
      residentialAddress: 'TEST ROAD 1',
      registeredBarangay: 'TEST BARANGAY',
      // The synthetic workbook has no emergency columns: they are simply empty.
      emergencyContactName: null,
      emergencyContactAddress: null,
      emergencyContactNumber: null,
    });
    expect(bySheetRow('Sheet1', 5)).toMatchObject({ contactNumber: '09170000002', birthDate: '1985-12-03', sex: 'M' });
    expect(bySheetRow('Sheet1', 6)).toMatchObject({ contactNumber: null, birthDate: '1990-03-07', businessType: 'PHOTOGRAPHY' });
    expect(bySheetRow('Sheet1', 7)).toMatchObject({ fullName: 'TESTER, DELTA FOUR', birthDate: '1991-03-07' });
    // REGISTERED BRGY header variant, "?" placeholders read as empty.
    expect(bySheetRow('Sheet2', 5)).toMatchObject({ birthDate: null, contactNumber: null, registeredBarangay: null });
    // GENDER header variant.
    expect(bySheetRow('Sheet3', 4)).toMatchObject({ associationCode: 'OTVA', sex: 'M', birthDate: '1975-02-28' });
    expect(bySheetRow('Sheet3', 5)).toMatchObject({ birthDate: '1980-11-02' });
    expect(bySheetRow('Sheet3', 7)).toMatchObject({ fullName: 'JULIET E. EXAMPLE', sex: null });
    expect(bySheetRow('Sheet4', 4)).toMatchObject({ civilStatus: null, residentialAddress: null, contactNumber: '09200003001' });
    expect(bySheetRow('Sheet4', 5)).toMatchObject({ sex: null, birthDate: '1977-04-05', contactNumber: '09200003002' });
  });

  it('reports bad values as warnings with sheet + row and leaves them empty', async () => {
    const parsed = parseAssociationWorkbook(await readWorkbook(workbook()), today);
    expect(parsed.warnings).toEqual([
      { sheet: 'Sheet2', row: 6, message: IMPORT_WARNINGS.contact },
      { sheet: 'Sheet2', row: 6, message: IMPORT_WARNINGS.birthDate },
      { sheet: 'Sheet3', row: 7, message: IMPORT_WARNINGS.sex },
      { sheet: 'Sheet4', row: 6, message: IMPORT_WARNINGS.birthDate },
    ]);
  });

  it('rejects unsupported files and unreadable bytes', async () => {
    await expect(readWorkbook({ name: 'notes.pdf', bytes: new Uint8Array([1]) })).rejects.toMatchObject({ code: 'unsupported-type' });
    await expect(readWorkbook({ name: 'broken.xlsx', bytes: new Uint8Array([0x50, 0x4b, 1, 2, 3]) })).rejects.toBeInstanceOf(ImportError);
    expect(isSupportedFileName('LIST.XLSX')).toBe(true);
    expect(isSupportedFileName('list.numbers')).toBe(false);
  });
});

describe('readPickedFile / pickSpreadsheet', () => {
  const file = (name: string, size: number) => ({ name, size, arrayBuffer: async () => new ArrayBuffer(size) });

  it('checks type and the 5 MB limit before reading', async () => {
    await expect(readPickedFile(file('a.pdf', 10))).rejects.toMatchObject({ code: 'unsupported-type' });
    await expect(readPickedFile(file('a.xlsx', MAX_IMPORT_BYTES + 1))).rejects.toMatchObject({ code: 'too-large' });
    expect((await readPickedFile(file('a.xlsx', 8))).bytes.byteLength).toBe(8);
  });

  /** A minimal stand-in for `document` + `<input type=file>`. */
  function fakeDocument() {
    const listeners: Record<string, () => void> = {};
    const input = {
      type: '',
      accept: '',
      style: { display: '' },
      files: null as unknown as FileList | null,
      addEventListener: (event: string, fn: () => void) => void (listeners[event] = fn),
      click: jest.fn(),
    };
    const body = { appendChild: jest.fn(), removeChild: jest.fn() };
    const doc = { createElement: () => input as unknown as HTMLInputElement, body } as PickerDocument;
    return { doc, input, body, fire: (event: string) => listeners[event]?.() };
  }

  it('resolves null on cancel and the picked file on change', async () => {
    const a = fakeDocument();
    const cancelled = pickSpreadsheet(a.doc);
    expect(a.input.accept).toContain('.xlsx');
    expect(a.input.click).toHaveBeenCalled();
    a.fire('cancel');
    await expect(cancelled).resolves.toBeNull();
    expect(a.body.removeChild).toHaveBeenCalled();

    const b = fakeDocument();
    const picked = pickSpreadsheet(b.doc);
    b.input.files = [file('list.xlsx', 4)] as unknown as FileList;
    b.fire('change');
    await expect(picked).resolves.toMatchObject({ name: 'list.xlsx' });
  });

  it('resolves null without a DOM (server render)', async () => {
    await expect(pickSpreadsheet(undefined)).resolves.toBeNull();
  });
});

describe('platform gate (AI8)', () => {
  it('is supported on web and stubbed on native', async () => {
    expect(SPREADSHEET_IMPORT_SUPPORTED).toBe(true);
    expect(nativeImport.SPREADSHEET_IMPORT_SUPPORTED).toBe(false);
    await expect(nativeImport.pickSpreadsheet()).rejects.toMatchObject({ code: 'unsupported-platform' });
    await expect(nativeImport.readWorkbook({ name: 'a.xlsx', bytes: new Uint8Array() })).rejects.toMatchObject({
      code: 'unsupported-platform',
    });
  });
});
