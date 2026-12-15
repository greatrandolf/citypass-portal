import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { WorkbookImportResult } from '@/hooks/use-vendors';

import { Colors } from '@/constants/theme';

import { setOsColorScheme } from '../../../../../jest/os-color-scheme';
import {
  batchLines,
  duplicateMatchText,
  ImportSummary,
  importStoppedMessage,
  importSummaryMessage,
  type DuplicateSkip,
} from '../ImportSummary';
import type { Vendor } from '@/services/vendors';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () =>
  jest.requireActual('../../../../../jest/os-color-scheme').colorSchemeModule,
);

const DUP_REASON = 'A vendor with the same details is already registered in this association';
// Synthetic rows: one matches a stored vendor, one an earlier row in the same file.
const storedDup: DuplicateSkip = {
  sheet: 'Sheet1',
  row: 6,
  reason: DUP_REASON,
  fullName: 'TEST VENDOR A',
  duplicateOf: { id: 'CEB-VND-2026-0001', fullName: 'Test Vendor A' },
};
const inFileDup: DuplicateSkip = {
  sheet: 'Sheet1',
  row: 9,
  reason: DUP_REASON,
  fullName: 'TEST VENDOR B',
  duplicateOf: { id: null, fullName: 'TEST VENDOR B', sheet: 'Sheet1', row: 7 },
};

const result = (over: Partial<WorkbookImportResult> = {}): WorkbookImportResult => ({
  created: [],
  skipped: [],
  warnings: [],
  associations: [{ code: 'TVA', name: 'TEST VENDORS ASSOCIATION' }],
  sourceName: 'list.xlsx',
  skippedSheets: [],
  ...over,
});

describe('ImportSummary', () => {
  it('summarizes counts with plurals', () => {
    expect(importSummaryMessage(result())).toBe('Imported 0 vendors from 1 association. Skipped 0 rows. 0 warnings.');
    expect(
      importSummaryMessage(
        result({
          skipped: [{ sheet: 'S', row: 4, reason: 'x' }],
          warnings: [{ sheet: 'S', row: 5, message: 'y' }],
          associations: [],
        }),
      ),
    ).toBe('Imported 0 vendors from 0 associations. Skipped 1 row. 1 warning.');
  });

  it('expands to list skipped sheets, skipped rows and warnings with sheet + row', async () => {
    await render(
      <ImportSummary
        result={result({
          skippedSheets: [{ sheet: 'Notes', reason: 'No header row with a NAME column' }],
          skipped: [{ sheet: 'Sheet1', row: 9, reason: 'Name is missing' }],
          warnings: [{ sheet: 'Sheet2', row: 4, message: 'Date of birth is not a valid date — left empty' }],
        })}
        error={null}
        onDismiss={jest.fn()}
      />,
    );
    expect(screen.queryByText('Sheet1, row 9: Name is missing')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Show details' }));
    expect(screen.getByText('Notes: No header row with a NAME column')).toBeOnTheScreen();
    expect(screen.getByText('Sheet1, row 9: Name is missing')).toBeOnTheScreen();
    expect(screen.getByText('Sheet2, row 4: Date of birth is not a valid date — left empty')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Hide details' }));
    expect(screen.queryByText('Sheet1, row 9: Name is missing')).toBeNull();
  });

  it('counts duplicates in the summary message only when there are some', () => {
    expect(
      importSummaryMessage(result({ skipped: [storedDup, inFileDup, { sheet: 'S', row: 4, reason: 'x' }] })),
    ).toBe('Imported 0 vendors from 1 association. Skipped 3 rows (2 duplicates). 0 warnings.');
  });

  it('counts busy-skipped rows in the summary message (import again)', () => {
    const busy = { sheet: 'S', row: 7, reason: 'Many vendors were being registered at the same time. Import this row again' };
    expect(importSummaryMessage(result({ skipped: [storedDup, busy, { ...busy, row: 8 }] }))).toBe(
      'Imported 0 vendors from 1 association. Skipped 3 rows (1 duplicate, 2 not imported — busy, import again). 0 warnings.',
    );
    expect(importSummaryMessage(result({ skipped: [busy] }))).toBe(
      'Imported 0 vendors from 1 association. Skipped 1 row (1 not imported — busy, import again). 0 warnings.',
    );
  });

  it('describes the match: a stored vendor ID, or the earlier row (with its sheet if different)', () => {
    expect(duplicateMatchText(storedDup)).toBe('matches CEB-VND-2026-0001 (Test Vendor A)');
    expect(duplicateMatchText(inFileDup)).toBe('matches row 7 in this file');
    expect(
      duplicateMatchText({ ...inFileDup, duplicateOf: { id: null, fullName: 'TEST VENDOR B', sheet: 'Sheet2', row: 4 } }),
    ).toBe('matches Sheet2, row 4 in this file');
    expect(duplicateMatchText({ ...inFileDup, duplicateOf: { id: null, fullName: 'TEST VENDOR B' } })).toBe(
      'matches an earlier row in this file (TEST VENDOR B)',
    );
  });

  it('lists duplicates in red without expanding; View previews the stored match (AC3, AC4)', async () => {
    const onViewVendor = jest.fn();
    await render(
      <ImportSummary
        result={result({ skipped: [storedDup, { sheet: 'Sheet1', row: 8, reason: 'Name is missing' }, inFileDup] })}
        error={null}
        onDismiss={jest.fn()}
        onViewVendor={onViewVendor}
      />,
    );
    expect(screen.getByRole('header', { name: 'Duplicates (2)' })).toBeOnTheScreen();
    const stored = screen.getByTestId('import-duplicate-Sheet1-6');
    // Not colour-only: the word "Duplicate" is in the text.
    expect(stored).toHaveTextContent(/Duplicate: TEST VENDOR A/);
    expect(stored).toHaveTextContent(/Sheet1, row 6 · matches CEB-VND-2026-0001 \(Test Vendor A\)/);
    expect(stored).toHaveStyle({ backgroundColor: Colors.light.errorContainer, borderLeftColor: Colors.light.error });
    const inFile = screen.getByTestId('import-duplicate-Sheet1-9');
    expect(inFile).toHaveTextContent(/Sheet1, row 9 · matches row 7 in this file/);
    // Only stored matches can be viewed.
    expect(screen.getAllByRole('button', { name: /^View / })).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: 'View CEB-VND-2026-0001' }));
    expect(onViewVendor).toHaveBeenCalledWith('CEB-VND-2026-0001');
    // Other skips stay under details; duplicates are not repeated there.
    expect(screen.queryByText('Sheet1, row 8: Name is missing')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Show details' }));
    expect(screen.getByText('Sheet1, row 8: Name is missing')).toBeOnTheScreen();
    expect(screen.queryByText(/Sheet1, row 6: /)).toBeNull();
  });

  it('uses the dark error tokens in dark mode (AC5)', async () => {
    await act(async () => setOsColorScheme('dark'));
    try {
      await render(<ImportSummary result={result({ skipped: [storedDup] })} error={null} onDismiss={jest.fn()} />);
      const row = screen.getByTestId('import-duplicate-Sheet1-6');
      expect(row).toHaveStyle({ backgroundColor: Colors.dark.errorContainer, borderLeftColor: Colors.dark.error });
      expect(screen.getByText('Duplicate: TEST VENDOR A')).toHaveStyle({ color: Colors.dark.onErrorContainer });
    } finally {
      await act(async () => setOsColorScheme('light'));
    }
  });

  it('older responses without duplicateOf still list the row under Skipped rows', async () => {
    await render(
      <ImportSummary
        result={result({ skipped: [{ sheet: 'Sheet1', row: 6, reason: DUP_REASON }] })}
        error={null}
        onDismiss={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('import-duplicates')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Show details' }));
    expect(screen.getByText(`Sheet1, row 6: ${DUP_REASON}`)).toBeOnTheScreen();
  });

  it('shows import errors', async () => {
    await render(<ImportSummary result={null} error="This file is larger than 5 MB." onDismiss={jest.fn()} />);
    expect(screen.getByTestId('import-error')).toHaveTextContent(/This file is larger than 5 MB\./);
  });

  describe('batched imports (batched-import-progress)', () => {
    const created = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `V${i}` }) as Vendor); // Only counts matter.
    const batches = [
      { sheets: [{ sheet: 'Sheet1', firstRow: 4, lastRow: 503, count: 500 }], status: 'imported' as const },
      { sheets: [{ sheet: 'Sheet2', firstRow: 4, lastRow: 503, count: 500 }], status: 'imported' as const },
      { sheets: [{ sheet: 'Sheet3', firstRow: 4, lastRow: 503, count: 500 }], status: 'failed' as const },
      { sheets: [{ sheet: 'Sheet4', firstRow: 4, lastRow: 503, count: 500 }], status: 'not-run' as const },
      { sheets: [{ sheet: 'Sheet5', firstRow: 4, lastRow: 9, count: 6 }, { sheet: 'Sheet6', firstRow: 4, lastRow: 4, count: 1 }], status: 'not-run' as const },
    ];

    it('words the stop exactly as planned', () => {
      expect(importStoppedMessage({ batch: 3, total: 5, percent: 60 })).toBe(
        'Import stopped at 60% (batch 3 of 5). Rows already saved are kept — import the same file again to finish; saved rows are skipped as duplicates.',
      );
      expect(batchLines(batches)).toEqual([
        'Batch 1 of 5 (imported): Sheet1 rows 4–503',
        'Batch 2 of 5 (imported): Sheet2 rows 4–503',
        'Batch 3 of 5 (failed): Sheet3 rows 4–503',
        'Batch 4 of 5 (not run): Sheet4 rows 4–503',
        'Batch 5 of 5 (not run): Sheet5 rows 4–9, Sheet6 row 4',
      ]);
    });

    it('AC5: shows the combined counts, the stopped message with the reason, and the batch list', async () => {
      await render(
        <ImportSummary
          result={result({
            created: created(1000),
            batches,
            stopped: { batch: 3, total: 5, percent: 40, reason: 'Many vendors are being registered right now. Please try again.' },
          })}
          error={null}
          onDismiss={jest.fn()}
        />,
      );
      expect(screen.getByTestId('import-summary')).toHaveTextContent(/Imported 1000 vendors from 1 association\./);
      expect(screen.getByTestId('import-stopped')).toHaveTextContent(
        /Import stopped at 40% \(batch 3 of 5\)\. Rows already saved are kept — import the same file again to finish; saved rows are skipped as duplicates\./,
      );
      expect(screen.getByTestId('import-stopped-reason')).toHaveTextContent(
        'Batch 3 failed: Many vendors are being registered right now. Please try again.',
      );
      await fireEvent.press(screen.getByRole('button', { name: 'Show details' }));
      expect(screen.getByText('Batch 3 of 5 (failed): Sheet3 rows 4–503')).toBeOnTheScreen();
    });

    it('a completed batched import has no stopped message', async () => {
      await render(
        <ImportSummary
          result={result({ created: created(1200), batches: batches.map((b) => ({ ...b, status: 'imported' as const })), stopped: null })}
          error={null}
          onDismiss={jest.fn()}
        />,
      );
      expect(screen.queryByTestId('import-stopped')).toBeNull();
      expect(screen.getByTestId('import-summary')).toHaveTextContent(/Imported 1200 vendors/);
    });
  });
});
