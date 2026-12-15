import { renderRouter, fireEvent, screen, waitFor, within } from 'expo-router/testing-library';
import * as XLSX from 'xlsx';

import { authService, ImportError } from '@/services';
import { pickSpreadsheet } from '@/services/xls-import';

import { appRoutes } from '../../../jest/app-routes';
import { TEST_OFFICER, TEST_OFFICER_PASSWORD } from '../../../jest/fakes';
import { buildAssociationWorkbook } from '../../../jest/fixtures/association-workbook';

// Desktop width: persistent sidebar and two-column layout.
jest.mock('@packages/responsive', () => {
  const actual = jest.requireActual('@packages/responsive');
  return { ...actual, useBreakpoint: () => actual.getBreakpoints(1440) };
});
jest.mock('@/services/sheetjs', () => ({ loadSheetJs: async () => jest.requireActual('xlsx') }));
// The web portal build: import is available; the browser file picker is stubbed.
jest.mock('@/services/xls-import', () => ({
  ...jest.requireActual('@/services/xls-import.web'),
  pickSpreadsheet: jest.fn(),
}));
jest.useFakeTimers({ now: new Date(2026, 10, 25, 10), advanceTimers: true });

const demo = { ...TEST_OFFICER, password: TEST_OFFICER_PASSWORD };
const pick = pickSpreadsheet as jest.Mock;

beforeEach(async () => {
  await authService.signIn(demo.username, demo.password);
});

describe('portal shell at 1440 px', () => {
  it('shows the sidebar with modules and workflows, and the account menu in the top bar (AC12, AM1, AM12)', async () => {
    await renderRouter(appRoutes(), { initialUrl: '/vendors' });
    expect(await screen.findByText('Vendor Registration & ID Issuance')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Open navigation menu' })).toBeNull();
    expect(screen.getByText('Accreditation Modules')).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: 'Vendor Management' })).toBeSelected();
    // An officer without the streetSweeper role does not see the Street Sweepers module.
    expect(screen.queryByRole('link', { name: /Street Sweepers/ })).toBeNull();
    expect(screen.queryByText('Sweeper Workflows')).toBeNull();
    // CCTO Personnel is hidden by the module switch (`@/constants/modules`), so nothing is "coming soon".
    expect(screen.queryByRole('link', { name: /CCTO Personnel/ })).toBeNull();
    expect(screen.queryByText('Coming soon')).toBeNull();
    expect(screen.getByRole('link', { name: 'Registration & Issuance' })).toBeSelected();
    expect(screen.getByRole('link', { name: 'Profile & QR Pass View' })).not.toBeSelected();
    // AM12: the sidebar footer (Settings, profile, Sign out) is gone.
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull();
    // AM1: the account button at the top right shows the name and desk.
    const trigger = screen.getByTestId('topbar-account-menu');
    expect(trigger).toHaveAccessibleName('Account menu for Test Officer');
    expect(within(trigger).getByText('Test Officer')).toBeOnTheScreen();
    expect(within(trigger).getByText('Test Desk')).toBeOnTheScreen();
    expect(within(screen.getByTestId('topbar-actions')).getByTestId('topbar-account-menu')).toBeOnTheScreen();
    await fireEvent.press(trigger);
    const menu = within(await screen.findByTestId('account-menu'));
    expect(menu.getByText('officer@example.test')).toBeOnTheScreen();
    expect(menu.getByRole('menuitem', { name: 'Sign out' })).toBeOnTheScreen();
  });

  it('Profile & QR Pass View opens the previewed vendor and becomes active (AC12, AC24)', async () => {
    const r = await renderRouter(appRoutes(), { initialUrl: '/vendors' });
    await fireEvent.press(await screen.findByTestId('queue-row-CEB-VND-2026-0002'));
    await fireEvent.press(screen.getByRole('link', { name: 'Open Full Pass View' }));
    await waitFor(() => expect(r.getPathname()).toBe('/vendors/CEB-VND-2026-0002'));
    expect(await screen.findByRole('link', { name: 'Profile & QR Pass View' })).toBeSelected();
    await fireEvent.press(screen.getByRole('link', { name: 'Registration & Issuance' }));
    await waitFor(() => expect(r.getPathname()).toBe('/vendors'));
    await fireEvent.press(screen.getByRole('link', { name: 'Profile & QR Pass View' }));
    await waitFor(() => expect(r.getPathname()).toBe('/vendors/CEB-VND-2026-0002'));
  });

  it('imports an association workbook; re-importing adds nothing (AI1, AI3)', async () => {
    await renderRouter(appRoutes(), { initialUrl: '/vendors' });
    await screen.findByText('Vendor Registration & ID Issuance');
    await waitFor(() => expect(screen.getByTestId('queue-count')).toHaveTextContent('4'));
    const importButton = () => screen.getByRole('button', { name: 'Import Google XLS' });

    // Cancel: nothing changes.
    pick.mockResolvedValueOnce(null);
    await fireEvent.press(importButton());
    await waitFor(() => expect(importButton()).toBeEnabled());
    expect(screen.queryByTestId('import-summary')).toBeNull();
    expect(screen.queryByTestId('import-error')).toBeNull();

    // Unsupported file: error banner, nothing imported.
    pick.mockRejectedValueOnce(new ImportError('unsupported-type', '“notes.pdf” is not a supported file.'));
    await fireEvent.press(importButton());
    expect(await screen.findByText(/is not a supported file/)).toBeOnTheScreen();
    expect(screen.getByTestId('queue-count')).toHaveTextContent('4');

    // The synthetic 4-sheet association list.
    const file = { name: 'association-list.xlsx', bytes: buildAssociationWorkbook(XLSX) };
    pick.mockResolvedValueOnce(file);
    await fireEvent.press(importButton());
    const summary = await screen.findByTestId('import-summary');
    expect(
      within(summary).getByText('Imported 13 vendors from 4 associations. Skipped 1 row. 4 warnings.'),
    ).toBeOnTheScreen();
    await fireEvent.press(within(summary).getByRole('button', { name: 'Show details' }));
    expect(within(summary).getByText('Sheet4, row 7: Name is missing')).toBeOnTheScreen();
    expect(within(summary).getByText('Sheet2, row 6: Contact number is not a PH mobile number — left empty')).toBeOnTheScreen();
    expect(within(summary).getByText('Sheet3, row 7: Sex is not F or M — left empty')).toBeOnTheScreen();
    expect(screen.getByTestId('queue-subtitle')).toHaveTextContent(/Imported from association-list\.xlsx/);
    await waitFor(() => expect(screen.getByTestId('queue-count')).toHaveTextContent('17'));
    // New rows show the association code and type of business.
    const first = within(screen.getByTestId('queue-row-CEB-VND-2026-0005'));
    expect(first.getByText('TVA · DRY GOODS')).toBeOnTheScreen();
    // VE1: newest first; the batch shares a timestamp, so the last imported row leads and is previewed.
    const rowIds = screen.getAllByTestId(/^queue-row-/).map((n) => n.props.testID as string);
    expect(rowIds[0]).toBe('queue-row-CEB-VND-2026-0017');
    expect(rowIds.slice(-4)).toEqual(['0004', '0003', '0002', '0001'].map((n) => `queue-row-CEB-VND-2026-${n}`));
    expect(screen.getByTestId('id-card-vendor-id')).toHaveTextContent('CEB-VND-2026-0017');

    // The association select (in the "Add vendor" dialog) now lists the imported associations.
    await fireEvent.press(screen.getByTestId('add-vendor'));
    const dialog = within(await screen.findByTestId('add-vendor-dialog'));
    await fireEvent.press(dialog.getByRole('button', { name: 'Association' }));
    for (const label of [
      '(OTVA) OTHER TEST UNITED VENDORS ASSOCIATION',
      '(PTVA) PLAZA TEST VENDORS ASSOCIATION',
      '(SCTA) SAMPLE CANDLE TRADERS ASSOCIATION',
      '(TVA) TEST VENDORS and PHOTOGRAPHERS ASSOCIATION',
    ]) {
      expect(await screen.findByRole('radio', { name: label })).toBeOnTheScreen();
    }
    await fireEvent.press(screen.getByRole('radio', { name: '(PTVA) PLAZA TEST VENDORS ASSOCIATION' }));
    // The form now has changes: closing asks first.
    await fireEvent.press(dialog.getByRole('button', { name: 'Cancel' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(screen.queryByTestId('add-vendor-dialog')).toBeNull());

    // Same file again: every named row is a duplicate.
    pick.mockResolvedValueOnce(file);
    await fireEvent.press(importButton());
    expect(
      await within(screen.getByTestId('import-summary')).findByText(
        'Imported 0 vendors from 4 associations. Skipped 14 rows (13 duplicates). 0 warnings.',
      ),
    ).toBeOnTheScreen();
    // A new result starts collapsed.
    expect(within(screen.getByTestId('import-summary')).getByRole('button', { name: 'Show details' })).toBeOnTheScreen();
    expect(screen.getByTestId('queue-count')).toHaveTextContent('17');

    // Import duplicates: a red list, visible without expanding, naming the stored match (AC3).
    const duplicates = within(screen.getByTestId('import-duplicates'));
    expect(duplicates.getByRole('header', { name: 'Duplicates (13)' })).toBeOnTheScreen();
    const firstDuplicate = within(screen.getByTestId('import-duplicate-Sheet1-4'));
    expect(firstDuplicate.getByText('Duplicate: TESTER, ALPHA ONE')).toBeOnTheScreen();
    expect(firstDuplicate.getByText('Sheet1, row 4 · matches CEB-VND-2026-0005 (TESTER, ALPHA ONE)')).toBeOnTheScreen();
    // The details list keeps only the other skip reasons.
    await fireEvent.press(within(screen.getByTestId('import-summary')).getByRole('button', { name: 'Show details' }));
    expect(within(screen.getByTestId('import-summary')).getByText('Sheet4, row 7: Name is missing')).toBeOnTheScreen();
    expect(within(screen.getByTestId('import-summary')).queryByText(/Sheet1, row 4: /)).toBeNull();
    // AC4: View previews the matched stored vendor.
    expect(screen.getByTestId('id-card-vendor-id')).toHaveTextContent('CEB-VND-2026-0017');
    await fireEvent.press(firstDuplicate.getByRole('button', { name: 'View CEB-VND-2026-0005' }));
    expect(screen.getByTestId('id-card-vendor-id')).toHaveTextContent('CEB-VND-2026-0005');
  });
});
