/**
 * Native (iOS/Android) stub: spreadsheet import is a web-portal-only feature. The UI hides the
 * Import action when `SPREADSHEET_IMPORT_SUPPORTED` is false, and this module never imports SheetJS,
 * so it stays out of the native bundle. The web build resolves `xls-import.web.ts`.
 */
import { ImportError } from '@/services/import-error';
import type { SheetTable } from '@/utils/association-sheet';

export const SPREADSHEET_IMPORT_SUPPORTED = false;

export type PickedSpreadsheet = { name: string; bytes: Uint8Array };

function unsupported(): ImportError {
  return new ImportError('unsupported-platform', 'Spreadsheet import is available on the web portal only.');
}

export function isSupportedFileName(_name: string): boolean {
  return false;
}

export async function pickSpreadsheet(): Promise<PickedSpreadsheet | null> {
  throw unsupported();
}

export async function readWorkbook(_file: PickedSpreadsheet): Promise<SheetTable[]> {
  throw unsupported();
}
