/**
 * Spreadsheet import (WEB PORTAL ONLY): pick an .xlsx/.xls/.csv file with the browser file picker,
 * read every sheet with SheetJS (lazy-loaded so it stays out of the initial bundle and the server
 * render), and hand the cells to `parseAssociationWorkbook`. iOS/Android resolve `xls-import.ts`
 * instead, so the native bundle never contains SheetJS.
 */
import { loadSheetJs, type SheetJs } from '@/services/sheetjs';
import { ImportError, MAX_FILE_IMPORT_ROWS, MAX_IMPORT_BYTES } from '@/services/import-error';
import type { SheetTable } from '@/utils/association-sheet';
import { decodeUtf8 } from '@/utils/utf8';

/** Import is offered on the web portal only. */
export const SPREADSHEET_IMPORT_SUPPORTED = true;

const ACCEPT = [
  '.xlsx',
  '.xls',
  '.csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
].join(',');
const SUPPORTED_EXTENSIONS = ['xlsx', 'xls', 'csv'] as const;
/** Header + title rows allowed per sheet on top of the file's data-row limit. */
const SHEET_ROW_ALLOWANCE = 50;

export type PickedSpreadsheet = { name: string; bytes: Uint8Array };

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot === -1 ? '' : name.slice(dot + 1).toLowerCase();
}

export function isSupportedFileName(name: string): boolean {
  return (SUPPORTED_EXTENSIONS as readonly string[]).includes(extensionOf(name));
}

const tooLarge = () => new ImportError('too-large', 'This file is larger than 5 MB. Split it into smaller files and try again.');
const unsupported = (name: string) =>
  new ImportError('unsupported-type', `“${name}” is not a supported file. Choose an .xlsx, .xls or .csv file.`);

/** The parts of a picked browser `File` the import reads. */
export type PickedFile = { name: string; size: number; arrayBuffer(): Promise<ArrayBuffer> };

/** Checks type and size, then reads the bytes. */
export async function readPickedFile(file: PickedFile): Promise<PickedSpreadsheet> {
  if (!isSupportedFileName(file.name)) throw unsupported(file.name);
  if (file.size > MAX_IMPORT_BYTES) throw tooLarge();
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    throw new ImportError('unreadable', `“${file.name}” could not be read. Check the file and try again.`);
  }
  if (bytes.byteLength > MAX_IMPORT_BYTES) throw tooLarge();
  return { name: file.name, bytes };
}

/** Minimal DOM surface used by the picker (injectable for tests). */
export type PickerDocument = {
  createElement(tag: 'input'): HTMLInputElement;
  body: { appendChild(node: HTMLInputElement): unknown; removeChild(node: HTMLInputElement): unknown };
};

/** Opens the browser file picker. Resolves null if the user cancels. */
export function pickSpreadsheet(doc: PickerDocument | undefined = globalThis.document): Promise<PickedSpreadsheet | null> {
  if (!doc) return Promise.resolve(null); // Server render: no DOM.
  const input = doc.createElement('input');
  input.type = 'file';
  input.accept = ACCEPT;
  input.style.display = 'none';
  doc.body.appendChild(input);
  return new Promise<PickedSpreadsheet | null>((resolve, reject) => {
    let settled = false;
    const finish = (run: () => void) => {
      if (settled) return;
      settled = true;
      try {
        doc.body.removeChild(input);
      } catch {
        // Already detached.
      }
      run();
    };
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) {
        finish(() => resolve(null));
        return;
      }
      readPickedFile(file).then(
        (picked) => finish(() => resolve(picked)),
        (error: unknown) => finish(() => reject(error)),
      );
    });
    input.addEventListener('cancel', () => finish(() => resolve(null)));
    input.click();
  });
}

/** Reads every sheet's cells. SheetJS is loaded on demand. */
export async function readWorkbook({ name, bytes }: PickedSpreadsheet): Promise<SheetTable[]> {
  if (!isSupportedFileName(name)) throw unsupported(name);
  const unreadable = new ImportError('unreadable', `“${name}” could not be read. Check that it is a valid spreadsheet.`);
  let XLSX: SheetJs;
  try {
    XLSX = await loadSheetJs();
  } catch {
    throw unreadable;
  }
  try {
    // The file cap, not the per-call limit: a 700-row sheet is read whole and split into batches.
    const sheetRows = MAX_FILE_IMPORT_ROWS + SHEET_ROW_ALLOWANCE;
    const workbook =
      extensionOf(name) === 'csv'
        ? // CSV: keep every value as text so phone numbers keep their leading zero.
          XLSX.read(decodeUtf8(bytes).replace(/^﻿/, ''), { type: 'string', raw: true, sheetRows })
        : XLSX.read(bytes, { type: 'array', cellDates: true, sheetRows });
    return workbook.SheetNames.map((sheetName): SheetTable => {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet || !sheet['!ref']) return { name: sheetName, firstRow: 1, cells: [] };
      const range = XLSX.utils.decode_range(sheet['!ref']);
      const cells = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        raw: true,
        defval: '',
        blankrows: true,
        UTC: true,
      });
      return { name: sheetName, firstRow: range.s.r + 1, cells };
    });
  } catch (error) {
    if (error instanceof ImportError) throw error;
    throw unreadable;
  }
}
