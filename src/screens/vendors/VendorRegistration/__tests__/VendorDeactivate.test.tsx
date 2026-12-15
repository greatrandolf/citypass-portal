/** vendor-deactivate AC2, AC5, AC7, AC15, AC16: deactivate / restore from the queue; editing locked while deactivated. Synthetic data only. */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import * as Print from 'expo-print';

import { Colors } from '@/constants/theme';
import { TopBar } from '@/navigations/PortalNavigator/TopBar';
import { authService, VendorError, vendorService } from '@/services';

import { TEST_OFFICER, TEST_OFFICER_PASSWORD } from '../../../../../jest/fakes';
import { AppProviders } from '../../../../../jest/providers';
import { VendorRegistrationScreen } from '..';
import { deactivatedSkippedText } from '../BatchQueue';
import { deactivateMessage, restoreMessage } from '../VendorStatusDialog';

// The fake vendor service is a module singleton: tests in this file run in order and share state.
jest.useFakeTimers({ now: new Date(2026, 10, 25, 10), advanceTimers: true });

const ALPHA = { id: 'CEB-VND-2026-0001', fullName: 'Alpha Testvendor' };
const BRAVO = { id: 'CEB-VND-2026-0002', fullName: 'Bravo Testvendor' };

beforeAll(async () => {
  await authService.signIn(TEST_OFFICER.email, TEST_OFFICER_PASSWORD);
});

afterEach(() => {
  jest.restoreAllMocks();
  (Print.printAsync as jest.Mock).mockClear();
  (Print.printToFileAsync as jest.Mock).mockClear();
});

async function renderScreen() {
  await render(
    <AppProviders>
      <TopBar showActions />
      <VendorRegistrationScreen />
    </AppProviders>,
  );
  await waitFor(() => expect(screen.getAllByText(ALPHA.fullName).length).toBeGreaterThan(0));
}

const deactivateDialog = () => within(screen.getByTestId('deactivate-dialog'));
const checkbox = (name: string) => screen.getByRole('checkbox', { name: `Select ${name}` });

describe('Deactivate from the queue (AC2)', () => {
  it('shows Deactivate only for checked, active rows; Cancel changes nothing', async () => {
    const setStatus = jest.spyOn(vendorService, 'setStatus');
    await renderScreen();
    expect(screen.queryByTestId(`deactivate-${ALPHA.id}`)).toBeNull();

    await fireEvent.press(checkbox(ALPHA.fullName));
    expect(screen.getByRole('button', { name: `Deactivate ${ALPHA.fullName}` })).toBeOnTheScreen();
    expect(screen.queryByTestId(`deactivate-${BRAVO.id}`)).toBeNull();

    await fireEvent.press(screen.getByTestId(`deactivate-${ALPHA.id}`));
    expect(deactivateDialog().getByText(`Deactivate ${ALPHA.fullName}?`)).toBeOnTheScreen();
    expect(deactivateDialog().getByText(deactivateMessage(ALPHA))).toBeOnTheScreen();
    // D2: the destructive confirm uses the danger (error-filled) button.
    expect(screen.getByTestId('deactivate-dialog-confirm')).toHaveStyle({ backgroundColor: Colors.light.error });
    await fireEvent.press(deactivateDialog().getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('deactivate-dialog')).toBeNull());
    expect(setStatus).not.toHaveBeenCalled();
    expect(screen.queryByTestId(`deactivated-label-${ALPHA.id}`)).toBeNull();
  });

  it('a failure shows in the dialog and the row stays active', async () => {
    jest.spyOn(vendorService, 'setStatus').mockRejectedValueOnce(new VendorError('not-found'));
    await renderScreen();
    await fireEvent.press(checkbox(ALPHA.fullName));
    await fireEvent.press(screen.getByTestId(`deactivate-${ALPHA.id}`));
    await fireEvent.press(screen.getByTestId('deactivate-dialog-confirm'));
    expect(await deactivateDialog().findByText('Vendor not found.')).toBeOnTheScreen();
    expect(screen.queryByTestId(`deactivated-label-${ALPHA.id}`)).toBeNull();
  });

  it('Confirm calls setStatus(id, false) and the row turns deactivated without a reload', async () => {
    const setStatus = jest.spyOn(vendorService, 'setStatus');
    await renderScreen();
    await fireEvent.press(checkbox(ALPHA.fullName));
    await fireEvent.press(screen.getByTestId(`deactivate-${ALPHA.id}`));
    await fireEvent.press(screen.getByTestId('deactivate-dialog-confirm'));
    await waitFor(() => expect(screen.getByTestId(`deactivated-label-${ALPHA.id}`)).toBeOnTheScreen());
    expect(setStatus).toHaveBeenCalledWith(ALPHA.id, false);
    expect(screen.queryByTestId('deactivate-dialog')).toBeNull();
    // A deactivated row offers no Deactivate, even while checked.
    expect(screen.queryByTestId(`deactivate-${ALPHA.id}`)).toBeNull();
    expect(screen.getByTestId('page-notice')).toHaveTextContent(`${ALPHA.fullName} was deactivated.`);
  });

  it('the card preview shows a "Deactivated" badge for the deactivated vendor (D1)', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId(`queue-row-${ALPHA.id}`)); // Deactivated by the previous test.
    await waitFor(() => expect(screen.getByTestId('card-status')).toHaveTextContent('Deactivated'));
    expect(screen.getByTestId('card-status')).not.toHaveTextContent('Active');

    await fireEvent.press(screen.getByTestId(`queue-row-${BRAVO.id}`));
    // ci-pending-status: Bravo's location is not verified on site, so its valid card reads "Pending CI".
    await waitFor(() => expect(screen.getByTestId('card-status')).toHaveTextContent('Pending CI', { exact: true }));
  });
});

describe('Printing skips deactivated vendors (AC7)', () => {
  it('Print Selected and Export Print Batch leave them out, with a note', async () => {
    await renderScreen();
    await fireEvent.press(checkbox(ALPHA.fullName)); // Deactivated by the previous test.
    await fireEvent.press(checkbox(BRAVO.fullName));
    expect(screen.getByTestId('print-selected')).toHaveTextContent('Print Selected (1)');
    expect(screen.getByTestId('deactivated-skipped')).toHaveTextContent(deactivatedSkippedText(1));

    await fireEvent.press(screen.getByTestId('print-selected'));
    await waitFor(() => expect(Print.printAsync).toHaveBeenCalledTimes(1));
    const html = (Print.printAsync as jest.Mock).mock.calls[0][0].html as string;
    expect(html).toContain('BRAVO TESTVENDOR');
    expect(html).not.toContain('ALPHA TESTVENDOR');

    await fireEvent.press(screen.getByRole('button', { name: 'Export Print Batch' }));
    await waitFor(() => expect(Print.printToFileAsync).toHaveBeenCalledTimes(1));
    const exported = (Print.printToFileAsync as jest.Mock).mock.calls[0][0].html as string;
    expect(exported).not.toContain('ALPHA TESTVENDOR');

    // Only deactivated vendors selected: nothing to print.
    await fireEvent.press(checkbox(BRAVO.fullName));
    expect(screen.getByTestId('print-selected')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Export Print Batch' })).toBeDisabled();
  });
});

describe('Row editor (AC5) and restore first, then edit (AC15, AC16)', () => {
  it('shows the read-only Vendor ID first, and no Restore in the footer', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: `Edit ${BRAVO.fullName}` }));
    const panel = within(screen.getByTestId(`edit-panel-${BRAVO.id}`));
    const idField = panel.getByLabelText('Vendor ID');
    expect(idField).toHaveProp('value', BRAVO.id);
    expect(idField).toHaveProp('editable', false);
    const labels = panel.getAllByLabelText(/^(Vendor ID|Vendor Full Name)$/).map((n) => n.props.accessibilityLabel);
    expect(labels).toEqual(['Vendor ID', 'Vendor Full Name']);
    expect(panel.queryByRole('button', { name: `Restore ${BRAVO.fullName}` })).toBeNull();
    expect(panel.queryByTestId('edit-restore')).toBeNull();
    // The active vendor's editor keeps the usual grey.
    expect(screen.getByTestId(`edit-panel-${BRAVO.id}`)).toHaveStyle({ backgroundColor: Colors.light.surfaceContainerLow });
  });

  it('a deactivated vendor has no Edit toggle, so its editor cannot be opened (AC16)', async () => {
    await renderScreen();
    // ALPHA was deactivated earlier in this file.
    expect(screen.getByTestId(`deactivated-label-${ALPHA.id}`)).toBeOnTheScreen();
    expect(screen.queryByTestId(`edit-toggle-${ALPHA.id}`)).toBeNull();
    expect(screen.queryByTestId(`restore-${ALPHA.id}`)).toBeNull(); // unchecked: no action
    await fireEvent.press(screen.getByTestId(`queue-row-${ALPHA.id}`)); // a row press only previews
    expect(screen.queryByTestId(`edit-panel-${ALPHA.id}`)).toBeNull();
  });

  it('the row Restore confirms, calls setStatus(id, true), unchecks the row and the Edit toggle returns (AC15)', async () => {
    const setStatus = jest.spyOn(vendorService, 'setStatus');
    await renderScreen();
    await fireEvent.press(checkbox(ALPHA.fullName));
    const restore = screen.getByRole('button', { name: `Restore ${ALPHA.fullName}` });

    await fireEvent.press(restore);
    const dialog = within(screen.getByTestId('restore-dialog'));
    expect(dialog.getByText(`Restore ${ALPHA.fullName}?`)).toBeOnTheScreen();
    expect(dialog.getByText(restoreMessage(ALPHA))).toBeOnTheScreen();
    // D2: Restore keeps the primary button.
    expect(screen.getByTestId('restore-dialog-confirm')).toHaveStyle({ backgroundColor: Colors.light.primary });
    await fireEvent.press(dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('restore-dialog')).toBeNull());
    expect(setStatus).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: `Restore ${ALPHA.fullName}` }));
    await fireEvent.press(screen.getByTestId('restore-dialog-confirm'));
    await waitFor(() => expect(screen.queryByTestId(`deactivated-label-${ALPHA.id}`)).toBeNull());
    expect(setStatus).toHaveBeenCalledWith(ALPHA.id, true);
    expect(screen.getByTestId('page-notice')).toHaveTextContent(`${ALPHA.fullName} was restored.`);
    // Restored: the row is unchecked and plain again (no Restore, no Deactivate; the Edit toggle returns).
    expect(checkbox(ALPHA.fullName)).not.toBeChecked();
    expect(screen.queryByTestId(`restore-${ALPHA.id}`)).toBeNull();
    expect(screen.queryByTestId(`deactivate-${ALPHA.id}`)).toBeNull();
    expect(screen.getByTestId(`edit-toggle-${ALPHA.id}`)).toBeOnTheScreen();
  });

  it('an open editor closes when its vendor is deactivated (AC16)', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: `Edit ${ALPHA.fullName}` }));
    expect(screen.getByTestId(`edit-panel-${ALPHA.id}`)).toBeOnTheScreen();
    await fireEvent.press(checkbox(ALPHA.fullName));
    await fireEvent.press(screen.getByTestId(`deactivate-${ALPHA.id}`));
    await fireEvent.press(screen.getByTestId('deactivate-dialog-confirm'));
    await waitFor(() => expect(screen.getByTestId(`deactivated-label-${ALPHA.id}`)).toBeOnTheScreen());
    await waitFor(() => expect(screen.queryByTestId(`edit-panel-${ALPHA.id}`)).toBeNull());
    expect(screen.queryByTestId(`edit-toggle-${ALPHA.id}`)).toBeNull();
  });
});
