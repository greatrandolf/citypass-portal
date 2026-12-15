import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Print from 'expo-print';
import { Platform, StyleSheet } from 'react-native';
import { getAnimatedStyle as getAnimatedStyleUntyped } from 'react-native-reanimated';

import { Colors, MaxContentWidth, Spacing } from '@/constants/theme';
import { NEXT_ID_REFRESH_MS } from '@/hooks/use-vendors';
import { TopBar } from '@/navigations/PortalNavigator/TopBar';
import { authService, VENDOR_ERROR_MESSAGES, VendorError, vendorService, type Vendor, type VendorUpdateInput } from '@/services';
import { QR_PLACEHOLDER_TEXT } from '@/utils/id-card-html';

import { TEST_OFFICER, TEST_OFFICER_PASSWORD, type FakeVendorService } from '../../../../../jest/fakes';
import { AppProviders } from '../../../../../jest/providers';
import { VendorRegistrationScreen } from '..';
import { ADD_DIALOG_TITLE, DISCARD_TEXT } from '../AddVendorDialog';
import { EMPTY_QUEUE_TEXT } from '../BatchQueue';
import { FLIP_DURATION_MS } from '../IdCardPreviewPanel';
import { NEXT_ID_PREVIEW_LABEL, NO_ASSOCIATIONS_TEXT } from '../RegistrationForm';
import { SAVE_DISABLED_HINT, SAVE_TOAST_MS, SAVED_TOAST_TEXT } from '../VendorEditPanel';

// Reduced-motion switch for the card auto-flip tests; otherwise the real Reanimated (JS in Jest).
let mockReduceMotion = false;
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: () => mockReduceMotion,
}));

// The vendor service is a module singleton (in-memory fake with 4 synthetic vendors that share one
// import timestamp), so tests in this file run in order and share state: each successful create
// advances the ID and each edit persists. Jest resolves native modules, so this is the iOS/Android
// build (no spreadsheet import).
jest.useFakeTimers({ now: new Date(2026, 10, 25, 10), advanceTimers: true });

// The screen is only shown to a signed-in officer (signed-out clears the query cache).
beforeAll(async () => {
  await authService.signIn(TEST_OFFICER.email, TEST_OFFICER_PASSWORD);
});

afterEach(() => {
  jest.restoreAllMocks();
  // Drop any picker result a failed test left queued.
  (ImagePicker.launchImageLibraryAsync as jest.Mock).mockReset();
});

async function renderScreen() {
  await render(
    <AppProviders>
      <TopBar showActions />
      <VendorRegistrationScreen />
    </AppProviders>,
  );
  await waitFor(() => expect(screen.getAllByText('Alpha Testvendor').length).toBeGreaterThan(0));
}

const queueCount = () => screen.getByTestId('queue-count');
const previewName = () => screen.getByTestId('id-card-name');
const rowIds = () => screen.getAllByTestId(/^queue-row-/).map((n) => String(n.props.testID).replace('queue-row-', ''));
const dialog = () => within(screen.getByTestId('add-vendor-dialog'));
const editor = (id: string) => within(screen.getByTestId(`edit-panel-${id}`));
const hostStyle = () => StyleSheet.flatten(screen.getByTestId('edit-toast-host').props.style) ?? {};

/** Document order of two test IDs in the rendered tree. */
function comesBefore(a: string, b: string): boolean {
  const ids = (JSON.stringify(screen.toJSON()).match(/"testID":"[^"]+"/g) ?? []).map((m) => m.slice(10, -1));
  return ids.indexOf(a) !== -1 && ids.indexOf(a) < ids.indexOf(b);
}

/** The toast floats over the scroll view: in the host, outside the scroll view and the edit panel (AC20). */
function expectFloating(toastId: 'edit-toast' | 'edit-error-toast', panelId: string) {
  const toast = screen.getByTestId(toastId);
  expect(screen.getByTestId('edit-toast-host')).toContainElement(toast);
  expect(screen.getByTestId('registration-scroll')).not.toContainElement(toast);
  expect(screen.getByTestId(`edit-panel-${panelId}`)).not.toContainElement(toast);
  expect(comesBefore('registration-scroll', 'edit-toast-host')).toBe(true);
}

type HostNode = ReturnType<typeof screen.getByTestId>;

/** The Modal host around the dialog (the element that receives `onRequestClose`). */
function modalHost(): HostNode {
  let node: HostNode | null = screen.getByTestId('add-vendor-dialog');
  while (node && typeof node.props.onRequestClose !== 'function') node = node.parent;
  if (!node) throw new Error('Modal host not found');
  return node;
}

async function openAddDialog() {
  await fireEvent.press(screen.getByTestId('add-vendor'));
  expect(await screen.findByTestId('add-vendor-dialog')).toBeOnTheScreen();
}

type FormValues = { name: string; association: string; type: string; address: string; phone?: string; expiry?: string };

async function chooseAssociation(scope: ReturnType<typeof within>, label: string) {
  // The select is disabled until the associations have loaded.
  await waitFor(() => expect(scope.getByRole('button', { name: 'Association' })).toBeEnabled());
  await fireEvent.press(scope.getByRole('button', { name: 'Association' }));
  await fireEvent.press(await screen.findByRole('radio', { name: label }));
}

async function fillDialog(values: FormValues) {
  await fireEvent.changeText(dialog().getByLabelText('Vendor Full Name'), values.name);
  await chooseAssociation(dialog(), values.association);
  await fireEvent.changeText(dialog().getByLabelText('Type of Business'), values.type);
  await fireEvent.changeText(dialog().getByLabelText('Business Address'), values.address);
  if (values.phone !== undefined) await fireEvent.changeText(dialog().getByLabelText('Contact Number'), values.phone);
  if (values.expiry !== undefined) await fireEvent.changeText(dialog().getByLabelText('Accreditation Expiry Date'), values.expiry);
}

const TVA = '(TVA) TEST VENDORS ASSOCIATION';
const SVA = '(SVA) SAMPLE VENDORS ASSOCIATION';

describe('VendorRegistrationScreen', () => {
  it('shows the header and queue without an inline form; no Import on native (AC14, AI8)', async () => {
    await renderScreen();
    expect(screen.getByText('Vendor Registration & ID Issuance')).toBeOnTheScreen();
    expect(screen.getByText('Office of the City Market Administrator')).toBeOnTheScreen();
    // Import is a web-portal feature: absent (not just disabled) on iOS/Android.
    expect(screen.queryByRole('button', { name: 'Import Google XLS' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Export Print Batch' })).toBeDisabled();
    // The registration form lives in the dialog now.
    expect(screen.queryByLabelText('Vendor Full Name')).toBeNull();
    expect(screen.queryByTestId('add-vendor-dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Add vendor' })).toBeOnTheScreen();
  });

  it('lists newest first; the newest vendor is the default preview (VE1, AC25, AC27)', async () => {
    await renderScreen();
    expect(queueCount()).toHaveTextContent('4');
    // One import batch shares a timestamp: the last imported row (highest ID) leads.
    expect(rowIds()).toEqual(['CEB-VND-2026-0004', 'CEB-VND-2026-0003', 'CEB-VND-2026-0002', 'CEB-VND-2026-0001']);
    expect(previewName()).toHaveTextContent('DELTA TESTVENDOR');
    expect(screen.getByTestId('queue-row-CEB-VND-2026-0004')).toBeSelected();
    expect(screen.getAllByText('No photo')).toHaveLength(4);
    // No per-row Preview/Upload buttons (QS5): rows preview on press / Edit, photos go in the editor.
    expect(screen.queryByRole('button', { name: /^Upload photo for / })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Preview / })).toBeNull();
    const charlie = within(screen.getByTestId('queue-row-CEB-VND-2026-0003'));
    expect(charlie.getByText('SVA · SOUVENIRS')).toBeOnTheScreen();
    expect(charlie.getByText('Expiring soon')).toBeOnTheScreen();
    expect(screen.queryAllByRole('checkbox', { checked: true })).toHaveLength(0);
  });

  it('"Add vendor" opens a titled modal dialog with the full form (VE6, AC15, AI4)', async () => {
    await renderScreen();
    await openAddDialog();
    expect(dialog().getByRole('header', { name: ADD_DIALOG_TITLE })).toBeOnTheScreen();
    expect(screen.getByTestId('add-vendor-dialog')).toHaveProp('accessibilityLabel', ADD_DIALOG_TITLE);
    expect(screen.getByTestId('add-vendor-dialog')).toHaveProp('aria-modal', true);
    // The next ID shows in the form header and on the dialog's card preview (not only on the page's).
    await waitFor(() => expect(dialog().getByTestId('next-vendor-id')).toHaveTextContent('CEB-VND-2026-0005'));
    expect(dialog().getByTestId('id-card-vendor-id')).toHaveTextContent('CEB-VND-2026-0005');
    expect(dialog().getByRole('button', { name: 'Upload Photo' })).toBeOnTheScreen();
    expect(dialog().getByRole('button', { name: 'Reset photo' })).toBeOnTheScreen();
    for (const label of [
      'Vendor Full Name',
      'Type of Business',
      'Business Address',
      'Contact Number',
      'Accreditation Expiry Date',
      'Date of Birth',
      'Civil Status',
      'Place of Birth',
      'Residential Address',
      'Registered Barangay',
    ]) {
      expect(dialog().getByLabelText(label)).toBeOnTheScreen();
    }
    expect(dialog().getByRole('radio', { name: 'Not set' })).toBeChecked();
    // Expiry defaults to today + 1 year.
    expect(dialog().getByLabelText('Accreditation Expiry Date')).toHaveProp('value', '2027-11-25');
    await chooseAssociation(dialog(), TVA);
    expect(dialog().getByRole('button', { name: 'Association' })).toHaveTextContent(TVA);
    expect(dialog().getByRole('button', { name: 'Generate QR & Issue ID' })).toBeOnTheScreen();
  });

  it('closes without asking when untouched; asks before discarding changes (Escape/Cancel) (VE6)', async () => {
    await renderScreen();
    await openAddDialog();
    await fireEvent.press(dialog().getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('add-vendor-dialog')).toBeNull());

    await openAddDialog();
    await fireEvent.changeText(dialog().getByLabelText('Vendor Full Name'), 'Unsaved Person');
    // Escape on web and the Android back button both call onRequestClose.
    await fireEvent(modalHost(), 'requestClose');
    expect(await screen.findByText(DISCARD_TEXT)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Keep editing' }));
    expect(screen.queryByText(DISCARD_TEXT)).toBeNull();
    expect(dialog().getByLabelText('Vendor Full Name')).toHaveProp('value', 'Unsaved Person');

    await fireEvent.press(dialog().getByRole('button', { name: `Close ${ADD_DIALOG_TITLE}` }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(screen.queryByTestId('add-vendor-dialog')).toBeNull());
    await openAddDialog();
    expect(dialog().getByLabelText('Vendor Full Name')).toHaveProp('value', '');
  });

  it('shows inline errors and creates nothing for invalid input (AC17, AI4)', async () => {
    const create = jest.spyOn(vendorService, 'create');
    await renderScreen();
    await openAddDialog();
    await fireEvent.changeText(dialog().getByLabelText('Accreditation Expiry Date'), '');
    await fireEvent.press(dialog().getByRole('button', { name: 'Generate QR & Issue ID' }));
    expect(dialog().getByText("Enter the vendor's full name")).toBeOnTheScreen();
    expect(dialog().getByText('Select an association')).toBeOnTheScreen();
    expect(dialog().getByText('Enter the type of business')).toBeOnTheScreen();
    expect(dialog().getByText('Enter the business address')).toBeOnTheScreen();
    expect(dialog().getByText('Enter the accreditation expiry date')).toBeOnTheScreen();
    await fireEvent.changeText(dialog().getByLabelText('Contact Number'), '12345');
    await fireEvent.changeText(dialog().getByLabelText('Date of Birth'), '2030-01-01');
    await fireEvent.changeText(dialog().getByLabelText('Accreditation Expiry Date'), '2026-11-25');
    expect(dialog().getByText('Enter a PH mobile number (09XXXXXXXXX or +639XXXXXXXXX)')).toBeOnTheScreen();
    expect(dialog().getByText('Date of birth must be in the past')).toBeOnTheScreen();
    expect(dialog().getByText('Expiry date must be after today')).toBeOnTheScreen();
    expect(create).not.toHaveBeenCalled();
    expect(queueCount()).toHaveTextContent('4');
  });

  it('issuing closes the dialog; the new vendor is first and previewed (VE1, VE6, AC18)', async () => {
    const create = jest.spyOn(vendorService, 'create');
    await renderScreen();
    await openAddDialog();
    await fillDialog({ name: 'Echo Testvendor', association: TVA, type: 'Dry goods', address: 'Test Street 9', phone: '0917 000 5005' });
    await fireEvent.press(dialog().getByRole('radio', { name: 'F' }));
    await fireEvent.changeText(dialog().getByLabelText('Date of Birth'), '1990-02-03');
    await fireEvent.changeText(dialog().getByLabelText('Registered Barangay'), 'Test Barangay');
    // Emergency contact (AC3): optional; the number is normalized like the vendor's own.
    expect(dialog().getByRole('header', { name: 'Emergency contact (optional)' })).toBeOnTheScreen();
    await fireEvent.changeText(dialog().getByLabelText('Contact Person'), '  Echo   Testcontact ');
    await fireEvent.changeText(dialog().getByLabelText("Contact Person's Number"), '12345');
    await fireEvent.press(dialog().getByRole('button', { name: 'Generate QR & Issue ID' }));
    expect(dialog().getByText('Enter a PH mobile number (09XXXXXXXXX or +639XXXXXXXXX)')).toBeOnTheScreen();
    await fireEvent.changeText(dialog().getByLabelText("Contact Person's Number"), '0918 000 5006');
    await fireEvent.press(dialog().getByRole('button', { name: 'Generate QR & Issue ID' }));
    expect(await screen.findByText('ID CEB-VND-2026-0005 issued to Echo Testvendor.')).toBeOnTheScreen();
    expect(screen.queryByTestId('add-vendor-dialog')).toBeNull();
    expect(create).toHaveBeenCalledWith({
      fullName: 'Echo Testvendor',
      associationCode: 'TVA',
      businessType: 'Dry goods',
      businessAddress: 'Test Street 9',
      contactNumber: '09170005005',
      sex: 'F',
      birthDate: '1990-02-03',
      civilStatus: null,
      birthPlace: null,
      residentialAddress: null,
      registeredBarangay: 'Test Barangay',
      emergencyContactName: 'Echo Testcontact',
      emergencyContactAddress: null,
      emergencyContactNumber: '09180005006',
      expiryDate: '2027-11-25',
      photoUri: null,
    });
    // ci-location-live-view AC17: Add Vendor never sends a pin.
    expect(create.mock.calls[0][0]).not.toHaveProperty('businessLocation');
    await waitFor(() => expect(queueCount()).toHaveTextContent('5'));
    expect(rowIds()[0]).toBe('CEB-VND-2026-0005');
    expect(screen.getByTestId('queue-row-CEB-VND-2026-0005')).toBeSelected();
    expect(previewName()).toHaveTextContent('ECHO TESTVENDOR');
    expect(screen.getByTestId('id-card-association')).toHaveTextContent('TEST VENDORS ASSOCIATION');
    // The form was reset for the next vendor.
    await openAddDialog();
    expect(dialog().getByLabelText('Vendor Full Name')).toHaveProp('value', '');
    expect(dialog().getByLabelText('Accreditation Expiry Date')).toHaveProp('value', '2027-11-25');
    await waitFor(() => expect(dialog().getByTestId('next-vendor-id')).toHaveTextContent('CEB-VND-2026-0006'));
  });

  it('shows the duplicate error in the dialog and keeps the values (AC19)', async () => {
    await renderScreen();
    await openAddDialog();
    await waitFor(() => expect(dialog().getByTestId('next-vendor-id')).toHaveTextContent('CEB-VND-2026-0006'));
    // Every detail equals the stored Bravo (case and spacing aside): a duplicate.
    await fillDialog({ name: 'Bravo  Testvendor', association: TVA, type: 'Candles', address: 'Test Street 2' });
    await fireEvent.press(dialog().getByRole('button', { name: 'Generate QR & Issue ID' }));
    expect(await dialog().findByText('A vendor with the same details is already registered in this association.')).toBeOnTheScreen();
    expect(dialog().getByLabelText('Vendor Full Name')).toHaveProp('value', 'Bravo  Testvendor');
    expect(dialog().getByTestId('next-vendor-id')).toHaveTextContent('CEB-VND-2026-0006');
  });

  it('selection drives Print Selected and Export, with tri-state select all (AC26, AC34, AI5)', async () => {
    await renderScreen();
    const printSelected = () => screen.getByTestId('print-selected');
    expect(printSelected()).toHaveTextContent('Print Selected (0)');
    expect(printSelected()).toBeDisabled();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Select Alpha Testvendor' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Select Charlie Testvendor' }));
    expect(printSelected()).toHaveTextContent('Print Selected (2)');
    expect(screen.getByRole('button', { name: 'Export Print Batch' })).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: 'Select all rows' })).toBePartiallyChecked();

    await fireEvent.press(printSelected());
    await waitFor(() => expect(Print.printAsync).toHaveBeenCalledTimes(1));
    const html = (Print.printAsync as jest.Mock).mock.calls[0][0].html as string;
    expect(html.match(/<section class="card">/g)).toHaveLength(2);
    expect(html).toContain('ALPHA TESTVENDOR');
    expect(html).toContain('CHARLIE TESTVENDOR');
    expect(html).toContain('<p class="association">TEST VENDORS ASSOCIATION</p>');
    expect(html).toContain('<p class="business">SOUVENIRS</p>');
    // Print Selected: front then back per card, in order (AC4).
    const sides = [...html.matchAll(/<section class="card( back)?">[\s\S]*?<\/section>/g)].map((m) =>
      // Fronts carry the name, backs the association code (TVA: Alpha, SVA: Charlie).
      `${m[1] ? 'back' : 'front'}:${/ALPHA TESTVENDOR|\(TVA\)/.test(m[0]) ? 'alpha' : /CHARLIE TESTVENDOR|\(SVA\)/.test(m[0]) ? 'charlie' : '?'}`,
    );
    // Queue order (newest first): Charlie, then Alpha.
    expect(sides).toEqual(['front:charlie', 'back:charlie', 'front:alpha', 'back:alpha']);
    expect(html).toContain('<h2 class="ice-name">ECHO TESTCONTACT</h2>');

    await fireEvent.press(screen.getByRole('button', { name: 'Export Print Batch' }));
    await waitFor(() => expect(Print.printToFileAsync).toHaveBeenCalledTimes(1));
    // id-card-4x6 Revision 2: native print and PDF export use a 100 x 150 mm page (283.46 x 425.20 at 72 per inch), not US Letter.
    expect((Print.printAsync as jest.Mock).mock.calls[0][0]).toMatchObject({ width: expect.closeTo(283.46, 2), height: expect.closeTo(425.2, 2) });
    expect((Print.printToFileAsync as jest.Mock).mock.calls[0][0]).toMatchObject({ width: expect.closeTo(283.46, 2), height: expect.closeTo(425.2, 2) });

    await fireEvent.press(screen.getByRole('checkbox', { name: 'Select all rows' }));
    expect(screen.getByRole('checkbox', { name: 'Select all rows' })).toBeChecked();
    expect(printSelected()).toHaveTextContent('Print Selected (5)');
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Select all rows' }));
    expect(printSelected()).toHaveTextContent('Print Selected (0)');
    expect(screen.getByRole('button', { name: 'Export Print Batch' })).toBeDisabled();
  });

  it('while searching, Print Selected and Export Print Batch send only the matching selections (AC-A1–A3)', async () => {
    (Print.printAsync as jest.Mock).mockClear();
    (Print.printToFileAsync as jest.Mock).mockClear();
    await renderScreen();
    const printSelected = () => screen.getByTestId('print-selected');
    const exportBatch = () => screen.getByRole('button', { name: 'Export Print Batch' });
    const total = rowIds().length;
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Select all rows' }));
    expect(printSelected()).toHaveTextContent(`Print Selected (${total})`);

    await fireEvent.changeText(screen.getByRole('searchbox', { name: 'Search vendors' }), 'charlie');
    await waitFor(() => expect(rowIds()).toEqual(['CEB-VND-2026-0003']));
    // AC-A1: only the one match counts; the other selections are kept but not printed.
    expect(printSelected()).toHaveTextContent('Print Selected (1)');
    expect(screen.getByTestId('hidden-selected')).toHaveTextContent(
      `${total - 1} selected vendors hidden by the search won't be printed.`,
    );
    expect(screen.getByRole('checkbox', { name: 'Select all matching rows' })).toBeChecked();

    await fireEvent.press(printSelected());
    await waitFor(() => expect(Print.printAsync).toHaveBeenCalledTimes(1));
    const printed = (Print.printAsync as jest.Mock).mock.calls[0][0].html as string;
    expect(printed.match(/<section class="card">/g)).toHaveLength(1);
    expect(printed).toContain('CHARLIE TESTVENDOR');
    expect(printed).not.toContain('ALPHA TESTVENDOR');

    // The top bar export follows the same rule.
    await waitFor(() => expect(exportBatch()).toBeEnabled());
    await fireEvent.press(exportBatch());
    await waitFor(() => expect(Print.printToFileAsync).toHaveBeenCalledTimes(1));
    const exported = (Print.printToFileAsync as jest.Mock).mock.calls[0][0].html as string;
    expect(exported.match(/<section class="card">/g)).toHaveLength(1);
    expect(exported).toContain('CHARLIE TESTVENDOR');

    // AC-A3: select all while searching toggles only the match.
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Select all matching rows' })).toBeEnabled());
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Select all matching rows' }));
    expect(screen.getByRole('checkbox', { name: 'Select all matching rows' })).not.toBeChecked();
    expect(printSelected()).toHaveTextContent('Print Selected (0)');
    expect(exportBatch()).toBeDisabled();

    // AC-A2: clearing the search restores the rest of the selection.
    await fireEvent.press(screen.getByRole('button', { name: 'Clear search' }));
    expect(printSelected()).toHaveTextContent(`Print Selected (${total - 1})`);
    expect(screen.queryByTestId('hidden-selected')).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Select all rows' })).toBePartiallyChecked();
    expect(exportBatch()).toBeEnabled();

    // Leave the shared selection empty for the next tests.
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Select all rows' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Select all rows' }));
    expect(printSelected()).toHaveTextContent('Print Selected (0)');
  });

  it('under an association filter, Print Selected and Export Print Batch send only its selections (association-filter-tabs AC9)', async () => {
    (Print.printAsync as jest.Mock).mockClear();
    (Print.printToFileAsync as jest.Mock).mockClear();
    await renderScreen();
    const printSelected = () => screen.getByTestId('print-selected');
    const exportBatch = () => screen.getByRole('button', { name: 'Export Print Batch' });
    const total = rowIds().length;
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Select all rows' }));
    expect(printSelected()).toHaveTextContent(`Print Selected (${total})`);

    const chooseAssociation = async (value: string) => {
      await fireEvent.press(screen.getByRole('button', { name: 'Filter by association' }));
      await fireEvent.press(screen.getByTestId(`association-filter-option-${value}`));
    };
    await chooseAssociation('SVA');
    expect(screen.getByRole('button', { name: 'Filter by association' })).toHaveAccessibilityValue({ text: 'SVA' });
    const sva = rowIds();
    expect(sva).toEqual(expect.arrayContaining(['CEB-VND-2026-0003', 'CEB-VND-2026-0004']));
    expect(sva).not.toContain('CEB-VND-2026-0001');
    expect(printSelected()).toHaveTextContent(`Print Selected (${sva.length})`);
    expect(screen.getByTestId('hidden-selected')).toHaveTextContent(
      `${total - sva.length} selected vendors hidden by the filters won't be printed.`,
    );

    await fireEvent.press(printSelected());
    await waitFor(() => expect(Print.printAsync).toHaveBeenCalledTimes(1));
    const printed = (Print.printAsync as jest.Mock).mock.calls[0][0].html as string;
    expect(printed.match(/<section class="card">/g)).toHaveLength(sva.length);
    expect(printed).toContain('CHARLIE TESTVENDOR');
    expect(printed).not.toContain('ALPHA TESTVENDOR');

    // The top bar export follows the same filter.
    await waitFor(() => expect(exportBatch()).toBeEnabled());
    await fireEvent.press(exportBatch());
    await waitFor(() => expect(Print.printToFileAsync).toHaveBeenCalledTimes(1));
    const exported = (Print.printToFileAsync as jest.Mock).mock.calls[0][0].html as string;
    expect(exported.match(/<section class="card">/g)).toHaveLength(sva.length);
    expect(exported).not.toContain('ALPHA TESTVENDOR');

    // Clearing this filter's selection leaves nothing to export; the hint names the filters.
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Select all matching rows' }));
    expect(printSelected()).toHaveTextContent('Print Selected (0)');
    expect(exportBatch()).toBeDisabled();
    expect(exportBatch()).toHaveProp('accessibilityHint', 'The selected vendors are hidden by the filters');

    // Back to ALL: the other selections were kept.
    await chooseAssociation('all');
    expect(printSelected()).toHaveTextContent(`Print Selected (${total - sva.length})`);
    expect(screen.queryByTestId('hidden-selected')).toBeNull();

    // Leave the shared selection empty for the next tests.
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Select all rows' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Select all rows' }));
    expect(printSelected()).toHaveTextContent('Print Selected (0)');
  });

  it('row press and Edit load a vendor; checkboxes do not (AC28)', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId('queue-row-CEB-VND-2026-0002'));
    expect(screen.getByTestId('queue-row-CEB-VND-2026-0002')).toBeSelected();
    expect(previewName()).toHaveTextContent('BRAVO TESTVENDOR');
    expect(screen.getByTestId('id-card-vendor-id')).toHaveTextContent('CEB-VND-2026-0002');

    await fireEvent.press(screen.getByRole('checkbox', { name: 'Select Delta Testvendor' }));
    expect(previewName()).toHaveTextContent('BRAVO TESTVENDOR');

    // Edit is the accessible way to preview: it opens the editor and loads the card.
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Charlie Testvendor' }));
    expect(screen.getByTestId('queue-row-CEB-VND-2026-0003')).toBeSelected();
    expect(previewName()).toHaveTextContent('CHARLIE TESTVENDOR');
    expect(screen.getByTestId('card-status')).toHaveTextContent('Expiring Soon');
    expect(screen.getByRole('link', { name: 'Open Full Pass View' })).toBeEnabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Charlie Testvendor' }));
    expect(screen.queryByTestId('edit-panel-CEB-VND-2026-0003')).toBeNull();
    expect(previewName()).toHaveTextContent('CHARLIE TESTVENDOR');
  });

  it('Edit expands one prefilled row editor at a time and previews it live; Cancel discards (VE2, VE3)', async () => {
    const update = jest.spyOn(vendorService, 'update');
    await renderScreen();
    const alphaToggle = () => screen.getByRole('button', { name: 'Edit Alpha Testvendor' });
    expect(alphaToggle()).not.toBeExpanded();
    await fireEvent.press(alphaToggle());
    expect(alphaToggle()).toBeExpanded();
    const alpha = 'CEB-VND-2026-0001';
    expect(editor(alpha).getByLabelText('Vendor Full Name')).toHaveProp('value', 'Alpha Testvendor');
    expect(editor(alpha).getByLabelText('Contact Number')).toHaveProp('value', '09170000001');
    // Civil Status is a dropdown: the imported "SINGLE" shows as the Single option.
    expect(editor(alpha).getByRole('button', { name: 'Civil Status' })).toHaveTextContent('Single');
    expect(editor(alpha).getByLabelText('Date of Birth')).toHaveProp('value', '1980-03-04');
    expect(editor(alpha).getByLabelText('Accreditation Expiry Date')).toHaveProp('value', '2027-11-24');
    expect(editor(alpha).getByRole('radio', { name: 'F' })).toBeChecked();
    expect(editor(alpha).getByRole('button', { name: 'Association' })).toHaveTextContent(TVA);
    expect(editor(alpha).getByRole('button', { name: 'Upload Photo' })).toBeOnTheScreen();
    expect(editor(alpha).getByRole('button', { name: 'Remove photo' })).toBeDisabled();
    // Expanding loads the row into the preview.
    expect(previewName()).toHaveTextContent('ALPHA TESTVENDOR');
    expect(screen.getByTestId('queue-row-CEB-VND-2026-0001')).toBeSelected();

    // Unsaved edits show in the preview immediately.
    await fireEvent.changeText(editor(alpha).getByLabelText('Vendor Full Name'), 'Alpha Renamed');
    await fireEvent.changeText(editor(alpha).getByLabelText('Type of Business'), 'Rice');
    expect(previewName()).toHaveTextContent('ALPHA RENAMED');
    expect(screen.getByTestId('id-card-business-type')).toHaveTextContent('RICE');
    expect(screen.getByTestId('id-card-qr')).toBeOnTheScreen();

    // Only one row open at a time.
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Bravo Testvendor' }));
    expect(screen.queryByTestId(`edit-panel-${alpha}`)).toBeNull();
    expect(alphaToggle()).not.toBeExpanded();
    expect(screen.getByRole('button', { name: 'Edit Bravo Testvendor' })).toBeExpanded();
    expect(previewName()).toHaveTextContent('BRAVO TESTVENDOR');

    // Reopening Alpha starts from the saved values; Cancel discards and collapses.
    await fireEvent.press(alphaToggle());
    expect(editor(alpha).getByLabelText('Vendor Full Name')).toHaveProp('value', 'Alpha Testvendor');
    await fireEvent.changeText(editor(alpha).getByLabelText('Vendor Full Name'), 'Throwaway');
    await fireEvent.press(editor(alpha).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByTestId(`edit-panel-${alpha}`)).toBeNull();
    expect(within(screen.getByTestId(`queue-row-${alpha}`)).getByText('Alpha Testvendor')).toBeOnTheScreen();
    expect(previewName()).toHaveTextContent('ALPHA TESTVENDOR');
    expect(update).not.toHaveBeenCalled();
  });

  it('invalid edits show inline errors and save nothing (VE3)', async () => {
    const update = jest.spyOn(vendorService, 'update');
    await renderScreen();
    const bravo = 'CEB-VND-2026-0002';
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Bravo Testvendor' }));
    await fireEvent.changeText(editor(bravo).getByLabelText('Vendor Full Name'), '');
    await fireEvent.changeText(editor(bravo).getByLabelText('Contact Number'), '123');
    await fireEvent.press(editor(bravo).getByRole('button', { name: 'Save changes' }));
    expect(editor(bravo).getByText("Enter the vendor's full name")).toBeOnTheScreen();
    expect(editor(bravo).getByText('Enter a PH mobile number (09XXXXXXXXX or +639XXXXXXXXX)')).toBeOnTheScreen();
    expect(update).not.toHaveBeenCalled();
    // The server reports a duplicate (every detail equals another vendor's; the rule itself is
    // covered by vendor-duplicate-rule.test.ts and the backend tests).
    update.mockRejectedValueOnce(new VendorError('duplicate'));
    await fireEvent.changeText(editor(bravo).getByLabelText('Vendor Full Name'), 'Alpha Testvendor');
    await fireEvent.changeText(editor(bravo).getByLabelText('Contact Number'), '');
    await fireEvent.press(editor(bravo).getByRole('button', { name: 'Save changes' }));
    // A message-only server error shows in the floating error toast (no in-panel banner).
    const toast = await screen.findByTestId('edit-error-toast');
    expect(within(toast).getByRole('alert')).toHaveTextContent('A vendor with the same details is already registered in this association.');
    expect(editor(bravo).queryByText('A vendor with the same details is already registered in this association.')).toBeNull();
    expect(within(screen.getByTestId(`queue-row-${bravo}`)).getByText('Bravo Testvendor')).toBeOnTheScreen();
  });

  it('Save persists through update, shows the toast, keeps the panel open and updates the row and preview (VE3, VE5, AC7, AC8, AC10)', async () => {
    const update = jest.spyOn(vendorService, 'update');
    await renderScreen();
    const charlie = 'CEB-VND-2026-0003';
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Charlie Testvendor' }));
    await fireEvent.changeText(editor(charlie).getByLabelText('Vendor Full Name'), 'Charlie Renamed');
    await fireEvent.changeText(editor(charlie).getByLabelText('Accreditation Expiry Date'), '2028-01-31');
    // The back shows write-in lines until an emergency contact is typed, then updates live (AC2, AC3).
    await fireEvent.press(screen.getByRole('button', { name: 'Show back of card' }));
    expect(screen.getByTestId('id-card-back-write-in-name')).toBeOnTheScreen();
    expect(screen.getByTestId('id-card-back-write-in-number')).toBeOnTheScreen();
    expect(screen.getByTestId('id-card-back-term-1')).toHaveTextContent(/Sample Vendors Association \(SVA\)\.$/);
    await fireEvent.changeText(editor(charlie).getByLabelText('Contact Person'), 'Charlie Contact');
    await fireEvent.changeText(editor(charlie).getByLabelText("Contact Person's Number"), '09180005007');
    await fireEvent.changeText(editor(charlie).getByLabelText("Contact Person's Address"), 'Test Lane 7');
    expect(screen.getByTestId('id-card-back-contact-name')).toHaveTextContent('CHARLIE CONTACT');
    expect(screen.getByTestId('id-card-back-contact-number')).toHaveTextContent('0918-000-5007');
    expect(screen.getByTestId('id-card-back-contact-address')).toHaveTextContent('Test Lane 7');
    expect(screen.queryByTestId('id-card-back-write-in-name')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Show front of card' }));
    // A changed expiry has no signed QR until it is saved (AC6).
    expect(screen.queryByTestId('id-card-qr')).toBeNull();
    expect(screen.getByText('New QR is generated when you save')).toBeOnTheScreen();
    expect(screen.getByTestId('id-card-valid-until')).toHaveTextContent('Jan 31, 2028');
    await fireEvent.press(editor(charlie).getByRole('button', { name: 'Save changes' }));
    const toast = await screen.findByTestId('edit-toast');
    expect(toast).toHaveTextContent(SAVED_TOAST_TEXT);
    expectFloating('edit-toast', charlie);
    expect(StyleSheet.flatten(toast.props.style)).toMatchObject({ backgroundColor: Colors.light.success, width: '100%', maxWidth: MaxContentWidth });
    expect(toast).toHaveProp('accessibilityLiveRegion', 'polite');
    expect(within(toast).queryByRole('alert')).toBeNull();
    expect(within(toast).getByRole('button', { name: 'Dismiss message' })).toBeOnTheScreen();
    // The floating toast replaces the old page-level success banner.
    expect(screen.queryByTestId('page-notice')).toBeNull();
    expect(screen.queryByText(/^Saved changes to /)).toBeNull();
    expect(update).toHaveBeenCalledWith(charlie, {
      fullName: 'Charlie Renamed',
      associationCode: 'SVA',
      businessType: 'SOUVENIRS',
      contactNumber: null,
      sex: null,
      birthDate: null,
      civilStatus: null,
      birthPlace: null,
      residentialAddress: null,
      registeredBarangay: null,
      emergencyContactName: 'Charlie Contact',
      emergencyContactAddress: 'Test Lane 7',
      emergencyContactNumber: '09180005007',
      expiryDate: '2028-01-31',
    });
    // ci-location-live-view AC14/AC22: the locked address and pin are never sent.
    expect(update.mock.calls[0][1]).not.toHaveProperty('businessAddress');
    expect(update.mock.calls[0][1]).not.toHaveProperty('businessLocation');
    // The backend re-signed the token for the new expiry.
    const saved = await update.mock.results[0].value;
    expect(saved.qrToken).toBe('FAKE.CEB-VND-2026-0003.2028-01-31');
    // The panel stays open with the saved values, and Save is disabled again.
    expect(screen.getByTestId(`edit-panel-${charlie}`)).toBeOnTheScreen();
    expect(editor(charlie).getByLabelText('Vendor Full Name')).toHaveProp('value', 'Charlie Renamed');
    expect(editor(charlie).getByLabelText('Accreditation Expiry Date')).toHaveProp('value', '2028-01-31');
    expect(editor(charlie).getByRole('button', { name: 'Save changes' })).toBeDisabled();
    await waitFor(() => expect(within(screen.getByTestId(`queue-row-${charlie}`)).getByText('Charlie Renamed')).toBeOnTheScreen());
    expect(screen.getByRole('button', { name: 'Edit Charlie Renamed' })).toBeExpanded();
    expect(previewName()).toHaveTextContent('CHARLIE RENAMED');
    expect(screen.getByTestId('id-card-qr')).toBeOnTheScreen();
    expect(screen.queryByText('New QR is generated when you save')).toBeNull();
    // ci-pending-status: Charlie is not verified on site, so the valid card reads "Pending CI".
    expect(screen.getByTestId('card-status')).toHaveTextContent('Pending CI', { exact: true });
  });

  it('a failed save shows the error, keeps the edits and leaves Save enabled (AC12)', async () => {
    jest.spyOn(vendorService, 'update').mockRejectedValueOnce(new VendorError('unknown'));
    await renderScreen();
    const charlie = 'CEB-VND-2026-0003';
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Charlie Renamed' }));
    await fireEvent.changeText(editor(charlie).getByLabelText('Residential Address'), 'Failing Street 1');
    await fireEvent.press(editor(charlie).getByRole('button', { name: 'Save changes' }));
    const notice = await screen.findByTestId('edit-error-toast');
    expect(within(notice).getByRole('alert')).toHaveTextContent(VENDOR_ERROR_MESSAGES.unknown);
    expect(notice).toHaveProp('accessibilityLiveRegion', 'assertive');
    expect(StyleSheet.flatten(notice.props.style)).toMatchObject({ backgroundColor: Colors.light.error });
    expectFloating('edit-error-toast', charlie);
    expect(screen.queryByTestId('edit-toast')).toBeNull();
    expect(screen.getByTestId(`edit-panel-${charlie}`)).toBeOnTheScreen();
    expect(editor(charlie).getByLabelText('Residential Address')).toHaveProp('value', 'Failing Street 1');
    expect(editor(charlie).getByRole('button', { name: 'Save changes' })).toBeEnabled();
    expect(within(screen.getByTestId(`queue-row-${charlie}`)).getByText('Charlie Renamed')).toBeOnTheScreen();
    await fireEvent.press(editor(charlie).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByTestId('edit-error-toast')).toBeNull();
  });

  it('the toast host floats over the top of the scroll viewport, above the sticky queue header (AC20, AC21)', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    jest.spyOn(vendorService, 'update').mockRejectedValueOnce(new VendorError('unknown'));
    await renderScreen();
    const charlie = 'CEB-VND-2026-0003';
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Charlie Renamed' }));
    const save = () => editor(charlie).getByRole('button', { name: 'Save changes' });
    const headerZ = StyleSheet.flatten(screen.getByTestId('queue-sticky-header').props.style).zIndex;
    expect(typeof headerZ).toBe('number');
    const expectHost = () => {
      expect(hostStyle()).toMatchObject({ position: 'absolute', top: Spacing.sm, left: 0, right: 0, pointerEvents: 'box-none' });
      expect(hostStyle().zIndex).toBeGreaterThan(headerZ as number);
    };

    // A failure first (the mocked update), then a real save: both float in the same place.
    await fireEvent.changeText(editor(charlie).getByLabelText('Residential Address'), 'Float Street 1');
    await fireEvent.press(save());
    expect(await screen.findByTestId('edit-error-toast')).toBeOnTheScreen();
    expectFloating('edit-error-toast', charlie);
    expectHost();

    await fireEvent.press(save());
    expect(await screen.findByTestId('edit-toast')).toHaveTextContent(SAVED_TOAST_TEXT);
    expect(screen.queryByTestId('edit-error-toast')).toBeNull();
    expectFloating('edit-toast', charlie);
    expectHost();
    // Gutters match the page content padding (two-column layout in the test window).
    expect(hostStyle().paddingHorizontal).toBe(Spacing.lg);
    await fireEvent.press(editor(charlie).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByTestId('edit-toast-host')).toBeNull();
  });

  it('the error toast stays until X, the next Save, Cancel, collapsing the row or opening another row (AC22, AC23)', async () => {
    let reject!: (e: Error) => void;
    const realUpdate = vendorService.update.bind(vendorService);
    const update = jest
      .spyOn(vendorService, 'update')
      .mockRejectedValueOnce(new VendorError('unknown'))
      .mockImplementationOnce(
        () =>
          new Promise((_resolve, rej) => {
            reject = rej;
          }),
      )
      .mockRejectedValueOnce(new VendorError('unknown'))
      .mockRejectedValueOnce(new VendorError('unknown'))
      .mockRejectedValueOnce(new VendorError('unknown'))
      .mockImplementation(realUpdate);
    await renderScreen();
    const charlie = 'CEB-VND-2026-0003';
    const bravo = 'CEB-VND-2026-0002';
    const errorToast = () => screen.queryByTestId('edit-error-toast');
    const save = () => editor(charlie).getByRole('button', { name: 'Save changes' });
    const open = () => fireEvent.press(screen.getByRole('button', { name: 'Edit Charlie Renamed' }));
    await open();
    await fireEvent.changeText(editor(charlie).getByLabelText('Residential Address'), 'Error Street 1');
    await fireEvent.press(save());
    expect(await screen.findByTestId('edit-error-toast')).toBeOnTheScreen();

    // No auto-dismiss, and editing a field keeps it.
    await act(async () => {
      jest.advanceTimersByTime(SAVE_TOAST_MS * 2);
    });
    expect(errorToast()).toBeOnTheScreen();
    await fireEvent.changeText(editor(charlie).getByLabelText('Residential Address'), 'Error Street 2');
    expect(errorToast()).toBeOnTheScreen();

    // Save again: removed before the new request settles.
    await fireEvent.press(save());
    expect(errorToast()).toBeNull();
    await act(async () => {
      reject(new VendorError('unknown'));
    });
    expect(await screen.findByTestId('edit-error-toast')).toBeOnTheScreen();

    // Cancel removes it.
    await fireEvent.press(editor(charlie).getByRole('button', { name: 'Cancel' }));
    expect(errorToast()).toBeNull();

    // Its X removes it.
    await open();
    await fireEvent.changeText(editor(charlie).getByLabelText('Residential Address'), 'Error Street 3');
    await fireEvent.press(save());
    const toast = await screen.findByTestId('edit-error-toast');
    await fireEvent.press(within(toast).getByRole('button', { name: 'Dismiss message' }));
    expect(errorToast()).toBeNull();
    expect(screen.getByTestId(`edit-panel-${charlie}`)).toBeOnTheScreen();

    // Collapsing the row with its Edit toggle removes it.
    await fireEvent.press(save());
    expect(await screen.findByTestId('edit-error-toast')).toBeOnTheScreen();
    await open();
    expect(screen.queryByTestId(`edit-panel-${charlie}`)).toBeNull();
    expect(errorToast()).toBeNull();

    // Opening another row removes it.
    await open();
    await fireEvent.changeText(editor(charlie).getByLabelText('Residential Address'), 'Error Street 4');
    await fireEvent.press(save());
    expect(await screen.findByTestId('edit-error-toast')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Bravo Testvendor' }));
    expect(errorToast()).toBeNull();
    expect(screen.queryByTestId('edit-toast-host')).toBeNull();
    expect(update).toHaveBeenCalledTimes(5);
    await fireEvent.press(editor(bravo).getByRole('button', { name: 'Cancel' }));
  });

  it('the success toast closes when another row opens or the row collapses (AC23)', async () => {
    await renderScreen();
    const charlie = 'CEB-VND-2026-0003';
    const bravo = 'CEB-VND-2026-0002';
    const open = () => fireEvent.press(screen.getByRole('button', { name: 'Edit Charlie Renamed' }));
    await open();
    await fireEvent.changeText(editor(charlie).getByLabelText('Residential Address'), 'Session Street 1');
    await fireEvent.press(editor(charlie).getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByTestId('edit-toast')).toHaveTextContent(SAVED_TOAST_TEXT);
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Bravo Testvendor' }));
    expect(screen.queryByTestId('edit-toast')).toBeNull();
    expect(screen.getByTestId(`edit-panel-${bravo}`)).toBeOnTheScreen();

    await open();
    await fireEvent.changeText(editor(charlie).getByLabelText('Residential Address'), 'Session Street 2');
    await fireEvent.press(editor(charlie).getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByTestId('edit-toast')).toHaveTextContent(SAVED_TOAST_TEXT);
    await open();
    expect(screen.queryByTestId(`edit-panel-${charlie}`)).toBeNull();
    expect(screen.queryByTestId('edit-toast')).toBeNull();
  });

  it('the toast closes on X and by itself; later edits save again; Cancel then reopen shows the saved values (AC11, AC14, AC15)', async () => {
    const update = jest.spyOn(vendorService, 'update');
    await renderScreen();
    const charlie = 'CEB-VND-2026-0003';
    const save = () => editor(charlie).getByRole('button', { name: 'Save changes' });
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Charlie Renamed' }));
    await fireEvent.changeText(editor(charlie).getByLabelText('Residential Address'), 'Toast Street 1');
    await fireEvent.press(save());
    const toast = await screen.findByTestId('edit-toast');
    await fireEvent.press(within(toast).getByRole('button', { name: 'Dismiss message' }));
    expect(screen.queryByTestId('edit-toast')).toBeNull();
    expect(screen.getByTestId(`edit-panel-${charlie}`)).toBeOnTheScreen();
    expect(save()).toBeDisabled();

    // A second edit enables Save again and sends only the new state.
    await fireEvent.changeText(editor(charlie).getByLabelText('Residential Address'), 'Toast Street 2');
    expect(save()).toBeEnabled();
    await fireEvent.press(save());
    expect(await screen.findByTestId('edit-toast')).toHaveTextContent(SAVED_TOAST_TEXT);
    expect(update).toHaveBeenCalledTimes(2);
    expect(update).toHaveBeenLastCalledWith(charlie, expect.objectContaining({ residentialAddress: 'Toast Street 2' }));
    await act(async () => {
      jest.advanceTimersByTime(SAVE_TOAST_MS);
    });
    expect(screen.queryByTestId('edit-toast')).toBeNull();
    expect(screen.getByTestId(`edit-panel-${charlie}`)).toBeOnTheScreen();

    await fireEvent.press(editor(charlie).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByTestId(`edit-panel-${charlie}`)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Charlie Renamed' }));
    expect(editor(charlie).getByLabelText('Residential Address')).toHaveProp('value', 'Toast Street 2');
    expect(save()).toBeDisabled();
  });

  it('while a save is pending, Save shows "Saving…", is busy, and a second press sends nothing (AC13)', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const realUpdate = vendorService.update.bind(vendorService);
    const update = jest.spyOn(vendorService, 'update').mockImplementationOnce(async (...args: Parameters<typeof realUpdate>) => {
      await gate;
      return realUpdate(...args);
    });
    await renderScreen();
    const charlie = 'CEB-VND-2026-0003';
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Charlie Renamed' }));
    await fireEvent.changeText(editor(charlie).getByLabelText('Residential Address'), 'Pending Street 1');
    await fireEvent.press(editor(charlie).getByRole('button', { name: 'Save changes' }));
    const saving = editor(charlie).getByRole('button', { name: 'Saving…' });
    expect(saving).toHaveTextContent('Saving…');
    expect(saving).toBeBusy();
    expect(saving).toBeDisabled();
    await fireEvent.press(saving);
    await act(async () => {
      release();
      await gate;
    });
    expect(await screen.findByTestId('edit-toast')).toHaveTextContent(SAVED_TOAST_TEXT);
    expect(update).toHaveBeenCalledTimes(1);
    await fireEvent.press(editor(charlie).getByRole('button', { name: 'Cancel' }));
  });

  it('a save that resolves after another row was opened leaves that row untouched, but still updates the list (D1)', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const realUpdate = vendorService.update.bind(vendorService);
    const update = jest.spyOn(vendorService, 'update').mockImplementationOnce(async (...args: Parameters<typeof realUpdate>) => {
      await gate;
      return realUpdate(...args);
    });
    const consoleError = jest.spyOn(console, 'error');
    await renderScreen();
    const charlie = 'CEB-VND-2026-0003';
    const bravo = 'CEB-VND-2026-0002';
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Charlie Renamed' }));
    await fireEvent.changeText(editor(charlie).getByLabelText('Residential Address'), 'Race Street 1');
    await fireEvent.press(editor(charlie).getByRole('button', { name: 'Save changes' }));
    expect(update).toHaveBeenCalledTimes(1);

    // Open Bravo while Charlie's save is still in flight.
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Bravo Testvendor' }));
    expect(screen.queryByTestId(`edit-panel-${charlie}`)).toBeNull();
    const bravoAddress = String(editor(bravo).getByLabelText('Residential Address').props.value ?? '');
    await act(async () => {
      release();
      await update.mock.results[0].value;
    });
    // The saved data still reaches the list (React Query cache) ...
    await waitFor(() => expect(within(screen.getByTestId(`queue-row-${charlie}`)).getByText('Charlie Renamed')).toBeOnTheScreen());

    // ... but Bravo's panel keeps Bravo's values and baseline, with no toast and the preview kept.
    expect(editor(bravo).getByLabelText('Vendor Full Name')).toHaveProp('value', 'Bravo Testvendor');
    expect(editor(bravo).getByLabelText('Residential Address')).toHaveProp('value', bravoAddress);
    expect(editor(bravo).getByRole('button', { name: 'Save changes' })).toBeDisabled();
    await fireEvent.changeText(editor(bravo).getByLabelText('Residential Address'), `${bravoAddress} X`);
    expect(editor(bravo).getByRole('button', { name: 'Save changes' })).toBeEnabled();
    await fireEvent.changeText(editor(bravo).getByLabelText('Residential Address'), bravoAddress);
    expect(editor(bravo).getByRole('button', { name: 'Save changes' })).toBeDisabled();
    expect(screen.queryByTestId('edit-toast')).toBeNull();
    expect(screen.queryByTestId('edit-error-toast')).toBeNull();
    expect(previewName()).toHaveTextContent('BRAVO TESTVENDOR');
    await act(async () => {
      jest.advanceTimersByTime(SAVE_TOAST_MS);
    });
    expect(screen.queryByTestId('edit-toast')).toBeNull();
    expect(consoleError).not.toHaveBeenCalled();

    // Reopening Charlie shows what was saved.
    await fireEvent.press(editor(bravo).getByRole('button', { name: 'Cancel' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Charlie Renamed' }));
    expect(editor(charlie).getByLabelText('Residential Address')).toHaveProp('value', 'Race Street 1');
    await fireEvent.press(editor(charlie).getByRole('button', { name: 'Cancel' }));
  });

  it('a save that fails after another row was opened shows no error on that row (D1)', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const update = jest.spyOn(vendorService, 'update').mockImplementationOnce(async () => {
      await gate;
      throw new VendorError('validation', 'Check the highlighted fields.', { fullName: 'Server says no' });
    });
    await renderScreen();
    const charlie = 'CEB-VND-2026-0003';
    const bravo = 'CEB-VND-2026-0002';
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Charlie Renamed' }));
    await fireEvent.changeText(editor(charlie).getByLabelText('Residential Address'), 'Failing Race Street');
    await fireEvent.press(editor(charlie).getByRole('button', { name: 'Save changes' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Bravo Testvendor' }));
    await act(async () => {
      release();
      await update.mock.results[0].value.catch(() => undefined);
    });
    expect(screen.queryByTestId('edit-error-toast')).toBeNull();
    expect(screen.queryByText('Server says no')).toBeNull();
    expect(editor(bravo).getByLabelText('Vendor Full Name')).toHaveProp('value', 'Bravo Testvendor');
    expect(editor(bravo).getByRole('button', { name: 'Save changes' })).toBeDisabled();
    await fireEvent.press(editor(bravo).getByRole('button', { name: 'Cancel' }));
  });

  it('while a save is pending, that row cannot be collapsed and reopened onto stale values (N1)', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const realUpdate = vendorService.update.bind(vendorService);
    const update = jest.spyOn(vendorService, 'update').mockImplementationOnce(async (...args: Parameters<typeof realUpdate>) => {
      await gate;
      return realUpdate(...args);
    });
    await renderScreen();
    const charlie = 'CEB-VND-2026-0003';
    const toggle = () => screen.getByRole('button', { name: 'Edit Charlie Renamed' });
    await fireEvent.press(toggle());
    await fireEvent.changeText(editor(charlie).getByLabelText('Residential Address'), 'Same Row Street 1');
    await fireEvent.press(editor(charlie).getByRole('button', { name: 'Save changes' }));

    // The row's Edit toggle is disabled for the pending save: collapse + reopen does nothing.
    expect(toggle()).toBeDisabled();
    await fireEvent.press(toggle());
    await fireEvent.press(toggle());
    expect(editor(charlie).getByRole('button', { name: 'Saving…' })).toBeBusy();

    await act(async () => {
      release();
      await update.mock.results[0].value;
    });
    expect(await screen.findByTestId('edit-toast')).toHaveTextContent(SAVED_TOAST_TEXT);
    expect(toggle()).toBeEnabled();
    expect(editor(charlie).getByLabelText('Residential Address')).toHaveProp('value', 'Same Row Street 1');
    expect(editor(charlie).getByRole('button', { name: 'Save changes' })).toBeDisabled();

    // A later edit keeps the saved address instead of reverting it.
    await fireEvent.changeText(editor(charlie).getByLabelText('Type of Business'), 'Same Row Goods');
    await fireEvent.press(editor(charlie).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(update).toHaveBeenCalledTimes(2));
    expect(update.mock.calls[1][1]).toEqual(expect.objectContaining({ residentialAddress: 'Same Row Street 1', businessType: 'Same Row Goods' }));
    expect(await screen.findByTestId('edit-toast')).toHaveTextContent(SAVED_TOAST_TEXT);
    await fireEvent.press(editor(charlie).getByRole('button', { name: 'Cancel' }));
  });

  it('uploads, replaces and removes a photo from the edit panel (VE4)', async () => {
    const pick = ImagePicker.launchImageLibraryAsync as jest.Mock;
    const update = jest.spyOn(vendorService, 'update');
    const updatePhoto = jest.spyOn(vendorService, 'updatePhoto');
    await renderScreen();
    const delta = 'CEB-VND-2026-0004';
    const row = () => within(screen.getByTestId(`queue-row-${delta}`));
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Delta Testvendor' }));
    pick.mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///d.jpg', base64: 'DDDD', mimeType: 'image/jpeg' }] });
    await fireEvent.press(editor(delta).getByRole('button', { name: 'Upload Photo' }));
    expect(await editor(delta).findByTestId('edit-photo')).toBeOnTheScreen();
    // The unsaved photo is already on the card preview; the row changes after Save.
    expect(screen.getByLabelText('Photo of Delta Testvendor')).toBeOnTheScreen();
    expect(row().getByText('No photo')).toBeOnTheScreen();
    const save = () => editor(delta).getByRole('button', { name: 'Save changes' });
    expect(save()).toBeEnabled();
    await fireEvent.press(save());
    expect(await screen.findByTestId('edit-toast')).toHaveTextContent(SAVED_TOAST_TEXT);
    // Photo-only change: no details update.
    expect(update).not.toHaveBeenCalled();
    expect(updatePhoto).toHaveBeenLastCalledWith(delta, expect.stringMatching(/^data:image\/jpeg;base64,DDDD/));
    await waitFor(() => expect(row().queryByText('No photo')).toBeNull());
    // The panel stays open and keeps the picked image (no swap to the stored URL, so no reload) (AC9).
    expect(save()).toBeDisabled();
    expect(editor(delta).getByTestId('edit-photo')).toHaveProp('source', [{ uri: expect.stringMatching(/^data:image\/jpeg;base64,DDDD/) }]);
    // The row thumbnail and the card preview both show the saved photo.
    expect(screen.getAllByLabelText('Photo of Delta Testvendor').length).toBeGreaterThan(1);

    // Replace, then remove, without reopening the row (the Edit toggle would collapse it).
    pick.mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///e.jpg', base64: 'EEEE', mimeType: 'image/jpeg' }] });
    await fireEvent.press(editor(delta).getByRole('button', { name: 'Replace Photo' }));
    await waitFor(() => expect(editor(delta).getByTestId('edit-photo')).toHaveProp('source', [{ uri: expect.stringContaining('EEEE') }]));
    expect(save()).toBeEnabled();
    await fireEvent.press(save());
    await waitFor(() => expect(updatePhoto).toHaveBeenLastCalledWith(delta, expect.stringContaining('EEEE')));
    await waitFor(() => expect(save()).toBeDisabled());
    expect(screen.getByTestId('edit-toast')).toBeOnTheScreen();

    await fireEvent.press(editor(delta).getByRole('button', { name: 'Remove photo' }));
    expect(editor(delta).queryByTestId('edit-photo')).toBeNull();
    expect(save()).toBeEnabled();
    await fireEvent.press(save());
    await waitFor(() => expect(updatePhoto).toHaveBeenLastCalledWith(delta, null));
    await waitFor(() => expect(row().getByText('No photo')).toBeOnTheScreen());
    await waitFor(() => expect(save()).toBeDisabled());
    expect(screen.getByTestId('edit-toast')).toBeOnTheScreen();
    expect(updatePhoto).toHaveBeenCalledTimes(3);
    expect(update).not.toHaveBeenCalled();
  });

  it('Save is disabled until a detail or photo changes (AC1-AC5)', async () => {
    const update = jest.spyOn(vendorService, 'update');
    const updatePhoto = jest.spyOn(vendorService, 'updatePhoto');
    await renderScreen();
    const bravo = 'CEB-VND-2026-0002';
    const save = () => editor(bravo).getByRole('button', { name: 'Save changes' });
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Bravo Testvendor' }));
    expect(save()).toBeDisabled();
    expect(save()).toHaveProp('accessibilityHint', SAVE_DISABLED_HINT);
    // Pressing the disabled button sends nothing and shows nothing.
    await fireEvent.press(save());
    expect(screen.queryByTestId('edit-error-toast')).toBeNull();
    expect(screen.queryByTestId('edit-toast')).toBeNull();

    // A text edit enables it; reverting to the saved value disables it again.
    const address = editor(bravo).getByLabelText('Residential Address');
    const original = String(address.props.value);
    await fireEvent.changeText(address, `${original} B`);
    expect(save()).toBeEnabled();
    expect(save().props.accessibilityHint).toBeUndefined();
    await fireEvent.changeText(editor(bravo).getByLabelText('Residential Address'), original);
    expect(save()).toBeDisabled();

    // A picked photo enables it.
    (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///b.jpg', base64: 'BBBB', mimeType: 'image/jpeg' }],
    });
    await fireEvent.press(editor(bravo).getByRole('button', { name: 'Upload Photo' }));
    expect(await editor(bravo).findByTestId('edit-photo')).toBeOnTheScreen();
    expect(save()).toBeEnabled();
    await fireEvent.press(editor(bravo).getByRole('button', { name: 'Cancel' }));
    expect(update).not.toHaveBeenCalled();
    expect(updatePhoto).not.toHaveBeenCalled();
  });

  it('a photo added in the row editor clears the row\'s "No photo" label (AC29)', async () => {
    (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///p.jpg', base64: 'AAAA', mimeType: 'image/jpeg' }],
    });
    await renderScreen();
    const bravo = 'CEB-VND-2026-0002';
    const row = () => within(screen.getByTestId(`queue-row-${bravo}`));
    expect(row().getByText('No photo')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Upload photo for Bravo Testvendor' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Bravo Testvendor' }));
    await fireEvent.press(editor(bravo).getByRole('button', { name: 'Upload Photo' }));
    expect(await editor(bravo).findByTestId('edit-photo')).toBeOnTheScreen();
    await fireEvent.press(editor(bravo).getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByTestId('edit-toast')).toHaveTextContent(SAVED_TOAST_TEXT);
    await waitFor(() => expect(row().queryByText('No photo')).toBeNull());
    expect(row().getByLabelText('Photo of Bravo Testvendor')).toBeOnTheScreen();
  });

  it('dialog photo: cancel changes nothing; Reset clears it (AC20)', async () => {
    const pick = ImagePicker.launchImageLibraryAsync as jest.Mock;
    await renderScreen();
    await openAddDialog();
    pick.mockResolvedValueOnce({ canceled: true, assets: null });
    await fireEvent.press(dialog().getByRole('button', { name: 'Upload Photo' }));
    await waitFor(() => expect(dialog().getByRole('button', { name: 'Upload Photo' })).toBeEnabled());
    expect(dialog().queryByTestId('form-photo')).toBeNull();

    pick.mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///p.jpg', base64: 'BBBB', mimeType: 'image/jpeg' }] });
    await fireEvent.press(dialog().getByRole('button', { name: 'Upload Photo' }));
    expect(await dialog().findByTestId('form-photo')).toBeOnTheScreen();
    expect(pick).toHaveBeenLastCalledWith(expect.objectContaining({ allowsEditing: true, aspect: [1, 1], base64: true }));
    await fireEvent.press(dialog().getByRole('button', { name: 'Reset photo' }));
    expect(dialog().queryByTestId('form-photo')).toBeNull();
  });

  it('empty states: no vendors (with an Add vendor action) and no associations yet', async () => {
    jest.spyOn(vendorService, 'list').mockResolvedValue([]);
    jest.spyOn(vendorService, 'listAssociations').mockResolvedValue([]);
    await render(
      <AppProviders>
        <VendorRegistrationScreen />
      </AppProviders>,
    );
    expect(await screen.findByText(EMPTY_QUEUE_TEXT)).toBeOnTheScreen();
    // Nothing to preview yet: an empty card with no pass view.
    expect(screen.getByRole('link', { name: 'Open Full Pass View' })).toBeDisabled();
    await fireEvent.press(screen.getByTestId('empty-add-vendor'));
    const select = dialog().getByRole('button', { name: 'Association' });
    await waitFor(() => expect(select).toHaveTextContent(NO_ASSOCIATIONS_TEXT));
    expect(select).toBeDisabled();
  });

  it('shows a retry in the dialog when associations cannot be loaded', async () => {
    jest.spyOn(vendorService, 'listAssociations').mockRejectedValueOnce(new VendorError('unknown'));
    await renderScreen();
    await openAddDialog();
    await waitFor(() =>
      expect(dialog().getByRole('button', { name: 'Association' })).toHaveTextContent('Associations could not be loaded'),
    );
    await fireEvent.press(dialog().getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(dialog().getByRole('button', { name: 'Association' })).toHaveTextContent('Choose an association'));
  });

  // Last in the file: it saves a past expiry into the shared fake.
  it('emulators on: a past expiry warns, saves, and the row and card show Expired with a QR (AC3, AC4)', async () => {
    const previous = process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS;
    process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS = '1';
    try {
      const update = jest.spyOn(vendorService, 'update');
      await renderScreen();
      const bravo = 'CEB-VND-2026-0002';
      await fireEvent.press(screen.getByRole('button', { name: 'Edit Bravo Testvendor' }));
      await fireEvent.changeText(editor(bravo).getByLabelText('Accreditation Expiry Date'), '2026-11-24');
      expect(editor(bravo).getByText('This date has passed — the QR will scan as expired (testing only)')).toBeOnTheScreen();
      expect(editor(bravo).queryByText('Expiry date must be after today')).toBeNull();
      await fireEvent.press(editor(bravo).getByRole('button', { name: 'Save changes' }));
      expect(await screen.findByTestId('edit-toast')).toHaveTextContent(SAVED_TOAST_TEXT);
      expect(update).toHaveBeenCalledWith(bravo, expect.objectContaining({ expiryDate: '2026-11-24' }));
      await waitFor(() => expect(within(screen.getByTestId(`queue-row-${bravo}`)).getByText('Expired')).toBeOnTheScreen());
      expect(screen.getByTestId('id-card-qr')).toBeOnTheScreen();
      expect(screen.getByTestId('card-status')).toHaveTextContent('Expired');
    } finally {
      if (previous === undefined) delete process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS;
      else process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS = previous;
    }
  });
});

// card-auto-flip: the row editor turns the card preview to the side of the field being edited.
// These tests edit without saving, so they leave the shared fake as the tests above left it.
describe('card auto-flip', () => {
  const alpha = 'CEB-VND-2026-0001';
  const all = { includeHiddenElements: true } as const;
  type FaceAnimatedStyle = { opacity: number; transform: Record<string, string | number>[] };
  // TypeScript resolves Reanimated's web stub (no args, returns void); Jest runs the native jestUtils one.
  const getAnimatedStyle = getAnimatedStyleUntyped as unknown as (component: object) => FaceAnimatedStyle;
  /** Rotation of the card in degrees, read from the front face (0 = front up, 180 = back up). */
  const rotation = () => {
    const style = getAnimatedStyle(screen.getByTestId('id-card-front', all).parent!);
    return parseFloat(String(style.transform.find((t) => 'rotateY' in t)!.rotateY));
  };
  const flipButton = () => screen.getByTestId('id-card-flip', all);
  const showing = () => (flipButton().props.accessibilityLabel === 'Show back of card' ? 'front' : 'back');
  const finishFlip = () => act(() => void jest.advanceTimersByTime(FLIP_DURATION_MS + 50));
  const oneFrame = () => act(() => void jest.advanceTimersByTime(16));
  const field = (label: string) => editor(alpha).getByLabelText(label);
  const focus = (label: string) => fireEvent(field(label), 'focus');

  async function openAlpha() {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Alpha Testvendor' }));
    expect(previewName()).toHaveTextContent('ALPHA TESTVENDOR');
    expect(showing()).toBe('front');
  }

  /** Turns the card to the back by hand and lets it settle. */
  async function toBack() {
    await fireEvent.press(screen.getByRole('button', { name: 'Show back of card' }));
    await finishFlip();
    expect(showing()).toBe('back');
    expect(rotation()).toBe(180);
  }

  beforeEach(() => {
    mockReduceMotion = false;
  });

  it.each(['Contact Person', "Contact Person's Number", "Contact Person's Address"])(
    'focusing %s turns the front to the back at once (AC1, AC2)',
    async (label) => {
      await openAlpha();
      await focus(label);
      // The turn has started before anything is typed.
      await act(() => void jest.advanceTimersByTime(FLIP_DURATION_MS * 0.25));
      expect(rotation()).toBeGreaterThan(0);
      expect(rotation()).toBeLessThan(90);
      await finishFlip();
      expect(rotation()).toBe(180);
      expect(flipButton()).toHaveProp('accessibilityLabel', 'Show front of card');
      expect(flipButton()).toHaveProp('accessibilityHint', 'Showing back');
      expect(screen.getByTestId('id-card-back')).toBeOnTheScreen();
    },
  );

  it.each(['Contact Person', "Contact Person's Number", "Contact Person's Address"])(
    'changing %s without focus turns the front to the back (AC2)',
    async (label) => {
      await openAlpha();
      await fireEvent.changeText(field(label), 'X');
      await finishFlip();
      expect(showing()).toBe('back');
      expect(rotation()).toBe(180);
    },
  );

  it.each(['Vendor Full Name', 'Type of Business', 'Accreditation Expiry Date'])(
    'focusing or changing %s turns the back to the front (AC3)',
    async (label) => {
      await openAlpha();
      await toBack();
      await focus(label);
      await finishFlip();
      expect(showing()).toBe('front');
      expect(rotation()).toBe(0);
      await toBack();
      await fireEvent.changeText(field(label), String(field(label).props.value));
      await finishFlip();
      expect(showing()).toBe('front');
      expect(rotation()).toBe(0);
    },
  );

  it('choosing an association turns the back to the front (AC4)', async () => {
    await openAlpha();
    await toBack();
    await chooseAssociation(editor(alpha), SVA);
    await finishFlip();
    expect(editor(alpha).getByRole('button', { name: 'Association' })).toHaveTextContent(SVA);
    expect(showing()).toBe('front');
    expect(rotation()).toBe(0);
  });

  it('Upload Photo (even if cancelled) and Remove turn the back to the front (AC5)', async () => {
    const pick = ImagePicker.launchImageLibraryAsync as jest.Mock;
    await openAlpha();
    await toBack();
    pick.mockResolvedValueOnce({ canceled: true, assets: null });
    await fireEvent.press(editor(alpha).getByRole('button', { name: 'Upload Photo' }));
    await waitFor(() => expect(editor(alpha).getByRole('button', { name: 'Upload Photo' })).toBeEnabled());
    await finishFlip();
    expect(showing()).toBe('front');

    pick.mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///f.jpg', base64: 'FFFF', mimeType: 'image/jpeg' }] });
    await fireEvent.press(editor(alpha).getByRole('button', { name: 'Upload Photo' }));
    expect(await editor(alpha).findByTestId('edit-photo')).toBeOnTheScreen();
    await toBack();
    await fireEvent.press(editor(alpha).getByRole('button', { name: 'Remove photo' }));
    expect(editor(alpha).queryByTestId('edit-photo')).toBeNull();
    await finishFlip();
    expect(showing()).toBe('front');
    expect(rotation()).toBe(0);
  });

  it('fields printed on neither side keep the side, on the front and on the back (AC6)', async () => {
    // Civil Status is a dropdown (vendor-dialog-preview): it is picked below, not typed.
    const noneFields = [
      'Business Address',
      'Contact Number',
      'Date of Birth',
      'Place of Birth',
      'Residential Address',
      'Registered Barangay',
    ];
    await openAlpha();
    for (const side of ['front', 'back'] as const) {
      if (side === 'back') await toBack();
      const rest = side === 'back' ? 180 : 0;
      for (const label of noneFields) {
        await focus(label);
        await fireEvent.changeText(field(label), String(field(label).props.value ?? ''));
        await oneFrame();
        expect(showing()).toBe(side);
        expect(rotation()).toBe(rest);
      }
      await fireEvent.press(editor(alpha).getByRole('radio', { name: 'M' }));
      await oneFrame();
      expect(showing()).toBe(side);
      expect(rotation()).toBe(rest);
      await fireEvent.press(editor(alpha).getByRole('button', { name: 'Civil Status' }));
      await fireEvent.press(await screen.findByRole('radio', { name: side === 'front' ? 'Married' : 'Widowed' }));
      await oneFrame();
      expect(showing()).toBe(side);
      expect(rotation()).toBe(rest);
    }
  });

  it('editing a field on the side already showing starts no animation (AC7)', async () => {
    await openAlpha();
    for (const ch of ['A', 'Al', 'Alp']) {
      await focus('Vendor Full Name');
      await fireEvent.changeText(field('Vendor Full Name'), ch);
      await oneFrame();
      expect(rotation()).toBe(0);
    }
    await focus('Contact Person');
    await finishFlip();
    for (const ch of ['C', 'Co', 'Con']) {
      await fireEvent.changeText(field('Contact Person'), ch);
      await oneFrame();
      expect(rotation()).toBe(180);
    }
    expect(showing()).toBe('back');
  });

  it('keeps the edited input mounted with its value across an auto-flip (AC8)', async () => {
    await openAlpha();
    const input = field('Contact Person');
    const buttonFocusable = flipButton().props.focusable;
    await focus('Contact Person');
    await fireEvent.changeText(input, 'Typed');
    await finishFlip();
    expect(showing()).toBe('back');
    // Same host instance (not re-mounted), so the browser keeps focus, caret and selection in it.
    expect(field('Contact Person')).toBe(input);
    expect(field('Contact Person')).toHaveProp('value', 'Typed');
    // The auto-flip does not change the flip button's focusability or give it focus.
    expect(flipButton().props.focusable).toBe(buttonFocusable);
    expect(flipButton().props.autoFocus).toBeUndefined();
  });

  it('switches instantly with reduced motion on (AC9)', async () => {
    mockReduceMotion = true;
    await openAlpha();
    await focus('Contact Person');
    await oneFrame();
    expect(rotation()).toBe(180);
    await focus('Vendor Full Name');
    await oneFrame();
    expect(rotation()).toBe(0);
  });

  it('the flip button and card press still toggle after an auto-flip, and editing turns it back (AC10)', async () => {
    await openAlpha();
    await focus('Contact Person');
    await finishFlip();
    expect(showing()).toBe('back');
    await fireEvent.press(flipButton());
    await finishFlip();
    expect(showing()).toBe('front');
    expect(rotation()).toBe(0);
    // The next keystroke in the focused back field turns it back.
    await fireEvent.changeText(field('Contact Person'), 'Again');
    await finishFlip();
    expect(showing()).toBe('back');
    await fireEvent.press(screen.getByTestId('id-card-sides'));
    await finishFlip();
    expect(showing()).toBe('front');
  });

  it('does not flip the card of another previewed vendor (AC11)', async () => {
    await openAlpha();
    await fireEvent.press(screen.getByTestId('queue-row-CEB-VND-2026-0002'));
    expect(previewName()).toHaveTextContent('BRAVO TESTVENDOR');
    expect(screen.getByTestId(`edit-panel-${alpha}`)).toBeOnTheScreen();
    await focus('Contact Person');
    await fireEvent.changeText(field('Contact Person'), 'Alpha Contact');
    await oneFrame();
    expect(showing()).toBe('front');
    expect(rotation()).toBe(0);
    // Bravo on its back: Alpha's front fields leave it there too.
    await toBack();
    await focus('Vendor Full Name');
    await fireEvent.changeText(field('Vendor Full Name'), 'Alpha Other');
    await oneFrame();
    expect(showing()).toBe('back');
    expect(rotation()).toBe(180);
  });

  it('the Add Vendor dialog never turns the card (AC12)', async () => {
    await renderScreen();
    await openAddDialog();
    for (const label of ['Contact Person', "Contact Person's Number", "Contact Person's Address"]) {
      await fireEvent(dialog().getByLabelText(label), 'focus');
      await fireEvent.changeText(dialog().getByLabelText(label), 'X');
    }
    await oneFrame();
    expect(showing()).toBe('front');
    expect(rotation()).toBe(0);
  });
});

// queue-select-flip-front: selecting a vendor in the queue (row press, or the Edit toggle opening its
// editor) turns the page preview to the front (QF1–QF9). Nothing here saves to the shared fake: the
// save in QF7 goes through a stubbed `update` that returns the stored vendor unchanged.
describe('queue select flips to front', () => {
  const alpha = 'CEB-VND-2026-0001';
  const bravo = 'CEB-VND-2026-0002';
  const charlie = 'CEB-VND-2026-0003';
  const delta = 'CEB-VND-2026-0004';
  const all = { includeHiddenElements: true } as const;
  type FaceAnimatedStyle = { opacity: number; transform: Record<string, string | number>[] };
  // TypeScript resolves Reanimated's web stub (no args, returns void); Jest runs the native jestUtils one.
  const getAnimatedStyle = getAnimatedStyleUntyped as unknown as (component: object) => FaceAnimatedStyle;
  /** Rotation of the page card in degrees, read from the front face (0 = front up, 180 = back up). */
  const rotation = () => {
    const style = getAnimatedStyle(screen.getByTestId('id-card-front', all).parent!);
    return parseFloat(String(style.transform.find((t) => 'rotateY' in t)!.rotateY));
  };
  const flipButton = () => screen.getByTestId('id-card-flip', all);
  const showing = () => (flipButton().props.accessibilityLabel === 'Show back of card' ? 'front' : 'back');
  const finishFlip = () => act(() => void jest.advanceTimersByTime(FLIP_DURATION_MS + 50));
  const oneFrame = () => act(() => void jest.advanceTimersByTime(16));
  const previewId = () => screen.getByTestId('id-card-vendor-id', all);
  const row = (id: string) => screen.getByTestId(`queue-row-${id}`);
  const toggle = (id: string) => screen.getByTestId(`edit-toggle-${id}`);
  const pressRow = (id: string) => fireEvent.press(row(id));

  /** Turns the page card to the back with the flip button and lets it settle. */
  async function toBack() {
    await fireEvent.press(flipButton());
    await finishFlip();
    expect(showing()).toBe('back');
    expect(rotation()).toBe(180);
  }

  /** Renders the screen with `id` previewed on its front. */
  async function renderOn(id: string) {
    await renderScreen();
    await pressRow(id);
    await finishFlip();
    expect(previewId()).toHaveTextContent(id);
    expect(showing()).toBe('front');
    expect(rotation()).toBe(0);
  }

  /** Expects a single animated turn from the back to the front, ending on the front. */
  async function expectTurnToFront() {
    await act(() => void jest.advanceTimersByTime(FLIP_DURATION_MS * 0.25));
    expect(rotation()).toBeGreaterThan(90);
    expect(rotation()).toBeLessThan(180);
    await act(() => void jest.advanceTimersByTime(FLIP_DURATION_MS * 0.5));
    expect(rotation()).toBeGreaterThan(0);
    expect(rotation()).toBeLessThan(90);
    await finishFlip();
    expect(rotation()).toBe(0);
    expect(showing()).toBe('front');
    expect(flipButton()).toHaveProp('accessibilityLabel', 'Show back of card');
    expect(flipButton()).toHaveProp('accessibilityHint', 'Showing front');
  }

  beforeEach(() => {
    mockReduceMotion = false;
  });

  it('pressing another queue row while the back shows turns the new vendor to the front (QF1)', async () => {
    await renderOn(bravo);
    await toBack();
    await pressRow(charlie);
    expect(previewId()).toHaveTextContent(charlie);
    expect(row(charlie)).toBeSelected();
    await expectTurnToFront();
  });

  it('a card press or auto-flip to the back is also undone by a row press (QF1)', async () => {
    await renderOn(bravo);
    await fireEvent.press(screen.getByTestId('id-card-sides'));
    await finishFlip();
    expect(showing()).toBe('back');
    await pressRow(delta);
    expect(previewId()).toHaveTextContent(delta);
    await expectTurnToFront();

    // Auto-flip from the row editor, then another row.
    await fireEvent.press(toggle(alpha));
    await fireEvent(editor(alpha).getByLabelText('Contact Person'), 'focus');
    await finishFlip();
    expect(showing()).toBe('back');
    await pressRow(bravo);
    expect(previewId()).toHaveTextContent(bravo);
    await expectTurnToFront();
  });

  it('pressing the already selected row on its back turns it to the front (QF2)', async () => {
    await renderOn(bravo);
    await toBack();
    await pressRow(bravo);
    expect(previewId()).toHaveTextContent(bravo);
    await expectTurnToFront();
  });

  it('pressing a row while the front shows starts no animation (QF3)', async () => {
    await renderOn(bravo);
    for (const id of [bravo, charlie, charlie, delta]) {
      await pressRow(id);
      await oneFrame();
      expect(rotation()).toBe(0);
      await act(() => void jest.advanceTimersByTime(FLIP_DURATION_MS / 2));
      expect(rotation()).toBe(0);
      expect(showing()).toBe('front');
      expect(previewId()).toHaveTextContent(id);
    }
  });

  it('opening an editor with the Edit toggle turns to the front; collapsing it keeps the side (QF4)', async () => {
    await renderOn(bravo);
    await toBack();
    // fireEvent.press is what Enter/Space on the focused toggle (a button) fires on web.
    await fireEvent.press(toggle(charlie));
    expect(toggle(charlie)).toBeExpanded();
    expect(previewId()).toHaveTextContent(charlie);
    await expectTurnToFront();

    await toBack();
    await fireEvent.press(toggle(charlie));
    expect(toggle(charlie)).not.toBeExpanded();
    await oneFrame();
    expect(showing()).toBe('back');
    expect(rotation()).toBe(180);

    // Opening the editor of the vendor already on its back also shows its front.
    await fireEvent.press(toggle(charlie));
    expect(toggle(charlie)).toBeExpanded();
    await expectTurnToFront();
  });

  it('auto-flip still works in an opened editor; a press on its row summary turns to the front (QF5)', async () => {
    await renderOn(bravo);
    await fireEvent.press(toggle(alpha));
    await finishFlip();
    expect(showing()).toBe('front');
    await fireEvent(editor(alpha).getByLabelText('Contact Person'), 'focus');
    await finishFlip();
    expect(showing()).toBe('back');

    await pressRow(alpha);
    expect(screen.getByTestId(`edit-panel-${alpha}`)).toBeOnTheScreen();
    await expectTurnToFront();

    // The next emergency-field change turns it back again.
    await fireEvent.changeText(editor(alpha).getByLabelText('Contact Person'), 'Typed');
    await finishFlip();
    expect(showing()).toBe('back');
    expect(rotation()).toBe(180);
  });

  it.each([
    ['another row', async () => pressRow(charlie)],
    ['the selected row', async () => pressRow(bravo)],
    ['the Edit toggle', async () => fireEvent.press(toggle(delta))],
  ])('switches to the front instantly with reduced motion on: %s (QF6)', async (_name, select) => {
    mockReduceMotion = true;
    await renderOn(bravo);
    await fireEvent.press(flipButton());
    await oneFrame();
    expect(rotation()).toBe(180);
    await select();
    await oneFrame();
    expect(rotation()).toBe(0);
    expect(showing()).toBe('front');
  });

  /**
   * BUG-1: runs `select`, then `check`, with frame times like a slow browser's after a heavy update.
   * A real row press re-renders the queue and the card in one update (new vendor and new side
   * together). On a slow machine the main thread is blocked both by the update itself and by work
   * that follows it while the card is already turning. In frame-time terms:
   * - Frame callbacks queued during the update run with the start time of a frame from before it
   *   (`blockedMs` before the press), as a browser does after a long task.
   * - The next frame has the real time, so the turn can start.
   * - Then another task blocks the main thread for `blockedMs` while the card is turning, so every
   *   frame after that one has a time `blockedMs` ahead.
   * Both blocks are longer than the turn. A wall-clock animation (a bare or delayed `withTiming`, or one
   * started from a later frame) ends in one frame here.
   */
  async function withSlowSelection(select: () => Promise<unknown>, check: () => Promise<void>, blockedMs = FLIP_DURATION_MS + 250) {
    const realRaf = globalThis.requestAnimationFrame;
    const staleTs = performance.now() - blockedMs;
    let duringUpdate = true;
    let realFramesRun = 0;
    globalThis.requestAnimationFrame = ((callback: FrameRequestCallback) => {
      const queuedDuringUpdate = duringUpdate;
      const afterBlock = realFramesRun > 0; // Queued once a real-time frame ran: lands after the block.
      return realRaf((now) => {
        if (queuedDuringUpdate) return callback(staleTs);
        realFramesRun += 1;
        callback(afterBlock ? now + blockedMs : now);
      });
    }) as typeof globalThis.requestAnimationFrame;
    try {
      await select();
      duringUpdate = false;
      await check();
    } finally {
      globalThis.requestAnimationFrame = realRaf;
    }
  }

  it.each([
    ['another row', charlie, () => pressRow(charlie)],
    ['the selected row', bravo, () => pressRow(bravo)],
    ['the Edit toggle', delta, () => fireEvent.press(toggle(delta))],
  ])('still turns over when the main thread is blocked around the selection: %s (BUG-1)', async (_name, id, select) => {
    await renderOn(bravo);
    await toBack();
    await withSlowSelection(select, async () => {
      expect(previewId()).toHaveTextContent(id);
      await expectTurnToFront();
    });
  });

  it('with reduced motion a slow selection still switches to the front instantly (BUG-1, QF6)', async () => {
    mockReduceMotion = true;
    await renderOn(bravo);
    await fireEvent.press(flipButton());
    await oneFrame();
    expect(rotation()).toBe(180);
    await withSlowSelection(
      () => pressRow(charlie),
      async () => {
        await oneFrame();
        expect(rotation()).toBe(0);
        expect(showing()).toBe('front');
      },
    );
  });

  it('checkboxes, Select all, search and save keep the side (QF7)', async () => {
    const stored = async (id: string) => (await vendorService.get(id))!;
    const update = jest.spyOn(vendorService, 'update').mockImplementation(stored);
    await renderOn(bravo);
    await toBack();
    const keepsBack = async (id = bravo) => {
      await oneFrame();
      expect(showing()).toBe('back');
      expect(rotation()).toBe(180);
      expect(previewId()).toHaveTextContent(id);
    };

    await fireEvent.press(within(row(delta)).getByRole('checkbox'));
    await keepsBack();
    await fireEvent.press(within(row(bravo)).getByRole('checkbox'));
    await keepsBack();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Select all rows' }));
    await keepsBack();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Select all rows' }));
    await keepsBack();

    await fireEvent.changeText(screen.getByTestId('queue-search'), 'Testvendor');
    await finishFlip();
    await keepsBack();
    await fireEvent.changeText(screen.getByTestId('queue-search'), '');
    await finishFlip();
    await keepsBack();

    // Save in the row editor (opening it showed the front; turn to the back by hand first). Charlie:
    // an earlier test left Bravo with a past expiry, which the editor would reject.
    await fireEvent.press(toggle(charlie));
    await finishFlip();
    expect(showing()).toBe('front');
    await toBack();
    const address = editor(charlie).getByLabelText('Residential Address');
    await fireEvent.changeText(address, `${String(address.props.value)} X`);
    await fireEvent.press(editor(charlie).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(await screen.findByTestId('edit-toast')).toBeOnTheScreen();
    await keepsBack(charlie);
  });

  it('the Add Vendor dialog keeps its own side and closing it keeps the page side (QF8)', async () => {
    await renderOn(bravo);
    await toBack();
    await openAddDialog();
    const dialogFlip = () => screen.getByTestId('add-preview-flip', all);
    expect(dialogFlip()).toHaveProp('accessibilityLabel', 'Show back of card');
    await fireEvent.press(dialogFlip());
    await finishFlip();
    expect(dialogFlip()).toHaveProp('accessibilityLabel', 'Show front of card');
    expect(showing()).toBe('back');
    await fireEvent.press(dialog().getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('add-vendor-dialog')).toBeNull());
    await oneFrame();
    expect(showing()).toBe('back');
    expect(rotation()).toBe(180);
  });

  it('a selection that flips the card moves no focus and keeps the controls mounted (QF9)', async () => {
    await renderOn(bravo);
    await toBack();
    const buttonFocusable = flipButton().props.focusable;
    const charlieToggle = toggle(charlie);
    const deltaCheckbox = within(row(delta)).getByRole('checkbox');

    await fireEvent.press(charlieToggle);
    await finishFlip();
    expect(showing()).toBe('front');
    // Same host instances (not re-mounted), so the browser keeps focus on the pressed control.
    expect(toggle(charlie)).toBe(charlieToggle);
    expect(within(row(delta)).getByRole('checkbox')).toBe(deltaCheckbox);
    expect(flipButton().props.focusable).toBe(buttonFocusable);
    expect(flipButton().props.autoFocus).toBeUndefined();

    await toBack();
    await pressRow(delta);
    await finishFlip();
    expect(showing()).toBe('front');
    expect(toggle(charlie)).toBe(charlieToggle);
    expect(flipButton().props.focusable).toBe(buttonFocusable);
    expect(flipButton().props.autoFocus).toBeUndefined();
  });
});

// vendor-dialog-preview: the Add dialog's own live card preview with auto-flip (VD7–VD16), and the
// Date of Birth picker and Civil Status dropdown shared by the dialog and the row editor
// (VD17–VD24). Runs last: these tests issue a vendor and save edits to Alpha and Delta.
describe('add dialog preview', () => {
  const all = { includeHiddenElements: true } as const;
  type FaceAnimatedStyle = { opacity: number; transform: Record<string, string | number>[] };
  const getAnimatedStyle = getAnimatedStyleUntyped as unknown as (component: object) => FaceAnimatedStyle;
  const finishFlip = () => act(() => void jest.advanceTimersByTime(FLIP_DURATION_MS + 50));
  const oneFrame = () => act(() => void jest.advanceTimersByTime(16));

  /** The dialog's preview panel (its card IDs repeat the page card's, so always scope to it). */
  const preview = () => within(screen.getByTestId('add-preview-panel', all));
  const dialogFlip = () => screen.getByTestId('add-preview-flip', all);
  const dialogShowing = () => (dialogFlip().props.accessibilityLabel === 'Show back of card' ? 'front' : 'back');
  const dialogRotation = () => {
    const style = getAnimatedStyle(screen.getByTestId('add-preview-front', all).parent!);
    return parseFloat(String(style.transform.find((t) => 'rotateY' in t)!.rotateY));
  };
  // The page preview behind the modal (hidden from accessibility while the dialog is open).
  const page = () => within(screen.getByTestId('id-card-preview-panel', all));
  const pageShowing = () =>
    screen.getByTestId('id-card-flip', all).props.accessibilityLabel === 'Show back of card' ? 'front' : 'back';
  const field = (label: string) => dialog().getByLabelText(label);
  const focus = (label: string) => fireEvent(field(label), 'focus');

  async function toBack() {
    await fireEvent.press(dialogFlip());
    await finishFlip();
    expect(dialogShowing()).toBe('back');
  }

  /**
   * The open Civil Status list. Found by test ID: the radiogroup View is not an accessibility
   * element on native (that would hide its options from VoiceOver), so it has no queryable role.
   */
  async function civilStatusList() {
    const node = await screen.findByTestId(/-civil-status-options$/);
    expect(node).toHaveProp('role', 'radiogroup');
    expect(node).toHaveProp('aria-label', 'Civil Status');
    return within(node);
  }
  const civilStatusListClosed = () => expect(screen.queryByTestId(/-civil-status-options$/)).toBeNull();

  /** Opens a Civil Status list (dialog or row editor) and picks `option`. */
  async function pickCivilStatus(scope: ReturnType<typeof within>, option: string) {
    await fireEvent.press(scope.getByRole('button', { name: 'Civil Status' }));
    const list = await civilStatusList();
    await fireEvent.press(list.getByRole('radio', { name: option }));
    await waitFor(civilStatusListClosed);
  }

  function updateInput(v: Vendor, patch: Partial<VendorUpdateInput>): VendorUpdateInput {
    return {
      fullName: v.fullName,
      associationCode: v.associationCode,
      businessType: v.businessType,
      contactNumber: v.contactNumber,
      sex: v.sex,
      birthDate: v.birthDate,
      civilStatus: v.civilStatus,
      birthPlace: v.birthPlace,
      residentialAddress: v.residentialAddress,
      registeredBarangay: v.registeredBarangay,
      emergencyContactName: v.emergencyContactName,
      emergencyContactAddress: v.emergencyContactAddress,
      emergencyContactNumber: v.emergencyContactNumber,
      expiryDate: v.expiryDate,
      ...patch,
    };
  }

  beforeEach(() => {
    mockReduceMotion = false;
  });

  it('shows a draft card with the next ID, placeholders and default expiry, and no Print / Full Pass View (VD7)', async () => {
    await renderScreen();
    const pageName = page().getByTestId('id-card-name').props.children;
    await openAddDialog();
    expect(dialog().getByTestId('add-preview-panel')).toBeOnTheScreen();
    expect(preview().getByRole('header', { name: 'Printable ID Card Preview' })).toBeOnTheScreen();
    await waitFor(() => expect(dialog().getByTestId('next-vendor-id')).toHaveTextContent(/^CEB-VND-2026-\d{4}$/));
    const nextId = String(dialog().getByTestId('next-vendor-id').props.children);
    expect(preview().getByTestId('id-card-vendor-id')).toHaveTextContent(nextId);
    expect(preview().getByTestId('id-card-name')).toHaveTextContent('VENDOR NAME');
    expect(preview().getByTestId('id-card-valid-until')).toHaveTextContent('Nov 25, 2027');
    expect(preview().getByText(QR_PLACEHOLDER_TEXT)).toBeOnTheScreen();
    expect(preview().queryByTestId('id-card-qr')).toBeNull();
    // ci-pending-status AC22: a new vendor has no verified location yet.
    expect(screen.getByTestId('add-preview-status')).toHaveTextContent('Pending CI', { exact: true });
    expect(dialogShowing()).toBe('front');
    expect(dialogRotation()).toBe(0);
    // A draft cannot be printed or opened: no action buttons in the dialog.
    expect(dialog().queryByTestId('add-preview-actions')).toBeNull();
    expect(dialog().queryByRole('button', { name: 'Print ID Card' })).toBeNull();
    expect(dialog().queryByRole('link', { name: 'Open Full Pass View' })).toBeNull();
    // The page preview behind it keeps its own IDs, actions and vendor.
    expect(screen.getByTestId('id-card-print', all)).toBeOnTheScreen();
    expect(screen.getByTestId('card-status', all)).toBeOnTheScreen();
    expect(page().getByTestId('id-card-name').props.children).toBe(pageName);
  });

  it('shows each typed value on the dialog card at once; the page card is untouched (VD8, VD14)', async () => {
    const pick = ImagePicker.launchImageLibraryAsync as jest.Mock;
    await renderScreen();
    const pageName = page().getByTestId('id-card-name').props.children;
    await openAddDialog();
    await fireEvent.changeText(field('Vendor Full Name'), 'Golf Preview');
    expect(preview().getByTestId('id-card-name')).toHaveTextContent('GOLF PREVIEW');
    await chooseAssociation(dialog(), SVA);
    expect(preview().getByTestId('id-card-association')).toHaveTextContent('SAMPLE VENDORS ASSOCIATION');
    await fireEvent.changeText(field('Type of Business'), 'Lanterns');
    expect(preview().getByTestId('id-card-business-type')).toHaveTextContent('LANTERNS');
    // A new vendor's validity counts from today: a 1-day ID is expiring soon, a 25-day one is not.
    await fireEvent.changeText(field('Accreditation Expiry Date'), '2026-12-20');
    expect(preview().getByTestId('id-card-valid-until')).toHaveTextContent('Dec 20, 2026');
    expect(screen.getByTestId('add-preview-status')).toHaveTextContent('Pending CI', { exact: true });
    await fireEvent.changeText(field('Accreditation Expiry Date'), '2026-11-26');
    expect(screen.getByTestId('add-preview-status')).toHaveTextContent('Expiring Soon');
    await fireEvent.changeText(field('Accreditation Expiry Date'), '2026-12-20');
    pick.mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///g.jpg', base64: 'GGGG', mimeType: 'image/jpeg' }] });
    await fireEvent.press(dialog().getByRole('button', { name: 'Upload Photo' }));
    expect(await preview().findByLabelText('Photo of Golf Preview')).toBeOnTheScreen();
    // The page card still shows its own vendor, on its front.
    expect(page().getByTestId('id-card-name').props.children).toBe(pageName);
    expect(page().queryByLabelText('Photo of Golf Preview')).toBeNull();
    expect(pageShowing()).toBe('front');

    await fireEvent.press(dialog().getByRole('button', { name: 'Cancel' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(screen.queryByTestId('add-vendor-dialog')).toBeNull());
    expect(previewName().props.children).toBe(pageName);
    expect(pageShowing()).toBe('front');
  });

  it('emergency fields turn the dialog card to the back; front fields, association and photo turn it to the front (VD9, VD10, VD12, VD13)', async () => {
    const pick = ImagePicker.launchImageLibraryAsync as jest.Mock;
    await renderScreen();
    await openAddDialog();

    // Focus alone turns it, with the usual ~450 ms turn.
    await focus('Contact Person');
    await act(() => void jest.advanceTimersByTime(FLIP_DURATION_MS * 0.25));
    expect(dialogRotation()).toBeGreaterThan(0);
    expect(dialogRotation()).toBeLessThan(90);
    await finishFlip();
    expect(dialogShowing()).toBe('back');
    expect(dialogRotation()).toBe(180);
    expect(dialogFlip()).toHaveProp('accessibilityLabel', 'Show front of card');
    // The edited input stays mounted (focus and caret stay in it) and the value shows on the back.
    const input = field('Contact Person');
    await fireEvent.changeText(input, 'Hotel Contact');
    expect(field('Contact Person')).toBe(input);
    expect(preview().getByTestId('id-card-back-contact-name')).toHaveTextContent('HOTEL CONTACT');
    expect(dialogFlip().props.autoFocus).toBeUndefined();

    await focus('Vendor Full Name');
    await finishFlip();
    expect(dialogShowing()).toBe('front');
    await focus("Contact Person's Number");
    await finishFlip();
    expect(dialogShowing()).toBe('back');
    await fireEvent.changeText(field("Contact Person's Number"), '09180001111');
    expect(preview().getByTestId('id-card-back-contact-number')).toHaveTextContent('0918-000-1111');
    await fireEvent.changeText(field('Type of Business'), 'Kites');
    await finishFlip();
    expect(dialogShowing()).toBe('front');
    // A change without focus turns it too.
    await fireEvent.changeText(field("Contact Person's Address"), 'Lane 5');
    await finishFlip();
    expect(dialogShowing()).toBe('back');
    expect(preview().getByTestId('id-card-back-contact-address')).toHaveTextContent('Lane 5');
    await focus('Accreditation Expiry Date');
    await finishFlip();
    expect(dialogShowing()).toBe('front');

    // The flip button still toggles, and the next edit turns the card to that field's side (VD13).
    await toBack();
    await chooseAssociation(dialog(), TVA);
    await finishFlip();
    expect(dialogShowing()).toBe('front');
    await toBack();
    pick.mockResolvedValueOnce({ canceled: true, assets: null });
    await fireEvent.press(dialog().getByRole('button', { name: 'Upload Photo' }));
    await waitFor(() => expect(dialog().getByRole('button', { name: 'Upload Photo' })).toBeEnabled());
    await finishFlip();
    expect(dialogShowing()).toBe('front');
    pick.mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///h.jpg', base64: 'HHHH', mimeType: 'image/jpeg' }] });
    await fireEvent.press(dialog().getByRole('button', { name: 'Upload Photo' }));
    expect(await preview().findByLabelText(/^Photo of /, all)).toBeOnTheScreen();
    await toBack();
    await fireEvent.press(dialog().getByRole('button', { name: 'Reset photo' }));
    await finishFlip();
    expect(dialogShowing()).toBe('front');
    expect(dialogRotation()).toBe(0);

    // The page card never turned.
    expect(pageShowing()).toBe('front');
  });

  it('fields printed on neither side keep the dialog card where it is (VD11, Q1 default)', async () => {
    await renderScreen();
    await openAddDialog();
    for (const side of ['front', 'back'] as const) {
      if (side === 'back') await toBack();
      const rest = side === 'back' ? 180 : 0;
      for (const label of ['Business Address', 'Contact Number', 'Date of Birth', 'Place of Birth', 'Residential Address', 'Registered Barangay']) {
        await focus(label);
        await fireEvent.changeText(field(label), side === 'front' ? '' : 'x');
        await oneFrame();
        expect(dialogShowing()).toBe(side);
        expect(dialogRotation()).toBe(rest);
      }
      await fireEvent.press(dialog().getByRole('radio', { name: side === 'front' ? 'F' : 'M' }));
      await pickCivilStatus(dialog(), side === 'front' ? 'Married' : 'Annulled');
      await oneFrame();
      expect(dialogShowing()).toBe(side);
      expect(dialogRotation()).toBe(rest);
    }
    expect(pageShowing()).toBe('front');
  });

  it('switches the dialog card instantly with reduced motion on (VD12)', async () => {
    mockReduceMotion = true;
    await renderScreen();
    await openAddDialog();
    await focus('Contact Person');
    await oneFrame();
    expect(dialogRotation()).toBe(180);
    await focus('Vendor Full Name');
    await oneFrame();
    expect(dialogRotation()).toBe(0);
  });

  it('reopening the dialog after closing it on the back shows the front (VD15)', async () => {
    await renderScreen();
    await openAddDialog();
    await focus('Contact Person');
    await finishFlip();
    expect(dialogShowing()).toBe('back');
    // Focus alone leaves the form unchanged, so Cancel closes without asking.
    await fireEvent.press(dialog().getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('add-vendor-dialog')).toBeNull());
    await openAddDialog();
    expect(dialogShowing()).toBe('front');
    expect(dialogRotation()).toBe(0);
    expect(pageShowing()).toBe('front');
  });

  it('Civil Status is a dropdown; Date of Birth is a clearable date field; issuing still works and resets (VD16, VD17, VD19, VD21, VD22)', async () => {
    const create = jest.spyOn(vendorService, 'create');
    await renderScreen();
    await openAddDialog();
    await waitFor(() => expect(dialog().getByTestId('next-vendor-id')).toHaveTextContent(/^CEB-VND-2026-\d{4}$/));
    const nextId = String(dialog().getByTestId('next-vendor-id').props.children);
    await fillDialog({ name: 'India Preview', association: TVA, type: 'Fans', address: 'Test Street 12' });

    // Date of Birth: empty, "Optional", with a Clear button only while it has a value (VD17, VD19).
    expect(field('Date of Birth')).toHaveProp('value', '');
    expect(dialog().getByText('Optional')).toBeOnTheScreen();
    expect(dialog().queryByRole('button', { name: 'Clear Date of Birth' })).toBeNull();
    await fireEvent.changeText(field('Date of Birth'), '1990-02-03');
    await fireEvent.press(dialog().getByRole('button', { name: 'Clear Date of Birth' }));
    expect(field('Date of Birth')).toHaveProp('value', '');
    expect(dialog().queryByTestId('input-birth-date-clear')).toBeNull();

    // Civil Status: "Not set", then the five statuses in order, each a radio (VD21).
    const trigger = () => dialog().getByRole('button', { name: 'Civil Status' });
    expect(trigger()).toHaveTextContent('Not set');
    expect(trigger()).toHaveAccessibilityValue({ text: 'Not set' });
    expect(trigger()).toHaveProp('accessibilityState', expect.objectContaining({ expanded: false }));
    await fireEvent.press(trigger());
    expect(trigger()).toHaveProp('accessibilityState', expect.objectContaining({ expanded: true }));
    const list = await civilStatusList();
    expect(list.getAllByRole('radio').map((r) => r.props.accessibilityLabel)).toEqual([
      'Not set',
      'Single',
      'Married',
      'Widowed',
      'Separated',
      'Annulled',
    ]);
    expect(list.getByRole('radio', { name: 'Not set' })).toBeChecked();
    await fireEvent.press(list.getByRole('radio', { name: 'Married' }));
    expect(trigger()).toHaveTextContent('Married');
    expect(trigger()).toHaveAccessibilityValue({ text: 'Married' });

    await fireEvent.press(dialog().getByRole('button', { name: 'Generate QR & Issue ID' }));
    expect(await screen.findByText(`ID ${nextId} issued to India Preview.`)).toBeOnTheScreen();
    expect(screen.queryByTestId('add-vendor-dialog')).toBeNull();
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ fullName: 'India Preview', civilStatus: 'Married', birthDate: null }));
    await waitFor(() => expect(previewName()).toHaveTextContent('INDIA PREVIEW'));

    // The next dialog starts from a clean form and a front-facing blank card.
    await openAddDialog();
    expect(field('Vendor Full Name')).toHaveProp('value', '');
    expect(dialog().getByRole('button', { name: 'Civil Status' })).toHaveTextContent('Not set');
    expect(preview().getByTestId('id-card-name')).toHaveTextContent('VENDOR NAME');
    expect(dialogShowing()).toBe('front');
  });

  it('row editor: imported "SINGLE" shows as Single, re-picking it changes nothing, and other saves keep it (VD18, VD19, VD22, VD23)', async () => {
    const update = jest.spyOn(vendorService, 'update');
    await renderScreen();
    const alpha = 'CEB-VND-2026-0001';
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Alpha Testvendor' }));
    const save = () => editor(alpha).getByRole('button', { name: 'Save changes' });
    const trigger = () => editor(alpha).getByRole('button', { name: 'Civil Status' });
    expect(trigger()).toHaveTextContent('Single');
    await fireEvent.press(trigger());
    const list = await civilStatusList();
    expect(list.getAllByRole('radio')).toHaveLength(6);
    expect(list.getByRole('radio', { name: 'Single' })).toBeChecked();
    await fireEvent.press(list.getByRole('radio', { name: 'Single' }));
    civilStatusListClosed();
    expect(save()).toBeDisabled();

    // Date of Birth is prefilled, clearable, and a future date is rejected on Save (VD17, VD18).
    expect(editor(alpha).getByLabelText('Date of Birth')).toHaveProp('value', '1980-03-04');
    expect(editor(alpha).getByTestId('edit-birth-date-clear')).toBeOnTheScreen();
    await fireEvent.changeText(editor(alpha).getByLabelText('Date of Birth'), '2030-01-01');
    await fireEvent.press(save());
    expect(editor(alpha).getByText('Date of birth must be in the past')).toBeOnTheScreen();
    expect(update).not.toHaveBeenCalled();
    await fireEvent.changeText(editor(alpha).getByLabelText('Date of Birth'), '1980-03-04');

    // Saving another field sends the stored "SINGLE" unchanged (VD20: the date stays YYYY-MM-DD).
    await fireEvent.changeText(editor(alpha).getByLabelText('Residential Address'), 'Test Street 1B');
    await fireEvent.press(save());
    await screen.findByTestId('edit-toast');
    expect(update).toHaveBeenLastCalledWith(alpha, expect.objectContaining({ civilStatus: 'SINGLE', birthDate: '1980-03-04' }));

    // Clear and "Not set" save as null (VD19, VD22).
    await fireEvent.press(editor(alpha).getByRole('button', { name: 'Clear Date of Birth' }));
    await pickCivilStatus(editor(alpha), 'Not set');
    expect(trigger()).toHaveTextContent('Not set');
    await fireEvent.press(save());
    await waitFor(() => expect(update).toHaveBeenCalledTimes(2));
    expect(update).toHaveBeenLastCalledWith(alpha, expect.objectContaining({ civilStatus: null, birthDate: null }));
  });

  it('row editor: an unknown stored value shows as "(current value)", is kept on other saves, and can be replaced (VD24)', async () => {
    const delta = 'CEB-VND-2026-0004';
    const stored = await vendorService.get(delta);
    await vendorService.update(delta, updateInput(stored!, { civilStatus: 'LIVE-IN' }));
    const update = jest.spyOn(vendorService, 'update');
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Delta Testvendor' }));
    const save = () => editor(delta).getByRole('button', { name: 'Save changes' });
    const trigger = () => editor(delta).getByRole('button', { name: 'Civil Status' });
    expect(trigger()).toHaveTextContent('LIVE-IN (current value)');
    await fireEvent.press(trigger());
    const list = await civilStatusList();
    const radios = list.getAllByRole('radio');
    expect(radios).toHaveLength(7);
    expect(radios[6]).toHaveProp('accessibilityLabel', 'LIVE-IN (current value)');
    expect(radios[6]).toBeChecked();
    await fireEvent.press(radios[6]);
    expect(save()).toBeDisabled();

    await fireEvent.changeText(editor(delta).getByLabelText('Residential Address'), 'Test Street 4B');
    await fireEvent.press(save());
    await screen.findByTestId('edit-toast');
    expect(update).toHaveBeenLastCalledWith(delta, expect.objectContaining({ civilStatus: 'LIVE-IN' }));

    await pickCivilStatus(editor(delta), 'Widowed');
    expect(trigger()).toHaveTextContent('Widowed');
    await fireEvent.press(save());
    await waitFor(() => expect(update).toHaveBeenCalledTimes(2));
    expect(update).toHaveBeenLastCalledWith(delta, expect.objectContaining({ civilStatus: 'Widowed' }));
    await fireEvent.press(trigger());
    expect((await civilStatusList()).getAllByRole('radio')).toHaveLength(6);
  });
});

// vendor-concurrent-create: officers saving at the same moment from different browsers. Runs last:
// it issues vendors into the shared fake service.
describe('VendorRegistrationScreen concurrent creates (vendor-concurrent-create)', () => {
  const field = (label: string) => dialog().getByLabelText(label);
  const nextIdChip = () => dialog().getByTestId('next-vendor-id');
  const BUSY = 'Many vendors are being registered right now. Please try again.';

  it('labels the next-ID chip as a preview (AC8)', async () => {
    await renderScreen();
    await openAddDialog();
    await waitFor(() => expect(nextIdChip()).toHaveTextContent(/^CEB-VND-2026-\d{4}$/));
    const nextId = String(nextIdChip().props.children);
    expect(dialog().getByText(NEXT_ID_PREVIEW_LABEL)).toBeOnTheScreen();
    expect(NEXT_ID_PREVIEW_LABEL).toBe('Next ID (preview)');
    expect(nextIdChip()).toHaveProp('accessibilityLabel', `Next vendor ID preview ${nextId}. The final ID is assigned when you save.`);
  });

  it('a busy error keeps every value and the photo, refreshes the preview, and Save resubmits (AC6, AC8)', async () => {
    await renderScreen();
    await openAddDialog();
    await waitFor(() => expect(nextIdChip()).toHaveTextContent(/^CEB-VND-2026-\d{4}$/));
    await fillDialog({ name: 'Juliet Busytest', association: SVA, type: 'Snacks', address: 'Stall 21', phone: '0917 000 2121' });
    await fireEvent.changeText(field('Registered Barangay'), 'Test Barangay');
    (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///j.jpg', base64: 'JJJJ', mimeType: 'image/jpeg' }],
    });
    await fireEvent.press(dialog().getByRole('button', { name: 'Upload Photo' }));
    await waitFor(() => expect(dialog().getByRole('button', { name: 'Upload Photo' })).toBeEnabled());

    const peek = jest.spyOn(vendorService, 'peekNextId');
    const create = jest
      .spyOn(vendorService, 'create')
      .mockRejectedValueOnce(new VendorError('busy'));
    await fireEvent.press(dialog().getByRole('button', { name: 'Generate QR & Issue ID' }));
    expect(await dialog().findByText(BUSY)).toBeOnTheScreen();
    expect(VENDOR_ERROR_MESSAGES.busy).toBe(BUSY);
    // Nothing was lost: every field and the photo are still there.
    expect(field('Vendor Full Name')).toHaveProp('value', 'Juliet Busytest');
    expect(field('Type of Business')).toHaveProp('value', 'Snacks');
    expect(field('Business Address')).toHaveProp('value', 'Stall 21');
    expect(field('Registered Barangay')).toHaveProp('value', 'Test Barangay');
    expect(dialog().getByRole('button', { name: 'Association' })).toHaveTextContent(/SAMPLE VENDORS ASSOCIATION/);
    const firstInput = create.mock.calls[0][0];
    expect(firstInput.photoUri).toEqual(expect.any(String));
    // Another officer probably took the previewed ID: the preview is refetched.
    await waitFor(() => expect(peek).toHaveBeenCalled());

    // Save again resubmits the same input and issues the ID.
    await fireEvent.press(dialog().getByRole('button', { name: 'Generate QR & Issue ID' }));
    expect(await screen.findByText(/^ID CEB-VND-2026-\d{4} issued to Juliet Busytest\.$/)).toBeOnTheScreen();
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[1][0]).toEqual(firstInput);
  });

  it('shows the server-assigned ID when another officer saved first (AC7)', async () => {
    await renderScreen();
    await openAddDialog();
    await waitFor(() => expect(nextIdChip()).toHaveTextContent(/^CEB-VND-2026-\d{4}$/));
    const preview = String(nextIdChip().props.children);
    await fillDialog({ name: 'Kilo Racetest', association: TVA, type: 'Fruit', address: 'Stall 22' });

    // A second browser saves first and takes the previewed ID.
    const other = await vendorService.create({
      fullName: 'Lima Otherbrowser',
      associationCode: 'TVA',
      businessType: 'Fish',
      businessAddress: 'Stall 23',
      contactNumber: null,
      sex: null,
      birthDate: null,
      civilStatus: null,
      birthPlace: null,
      residentialAddress: null,
      registeredBarangay: null,
      emergencyContactName: null,
      emergencyContactAddress: null,
      emergencyContactNumber: null,
      expiryDate: '2027-11-25',
      photoUri: null,
    });
    expect(other.id).toBe(preview);

    const create = jest.spyOn(vendorService, 'create');
    await fireEvent.press(dialog().getByRole('button', { name: 'Generate QR & Issue ID' }));
    const issued = (await create.mock.results[0].value) as { id: string };
    expect(issued.id).not.toBe(preview);
    expect(await screen.findByText(`ID ${issued.id} issued to Kilo Racetest.`)).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByTestId(`queue-row-${issued.id}`)).toBeOnTheScreen());
    expect(within(screen.getByTestId(`queue-row-${issued.id}`)).getByText('Kilo Racetest')).toBeOnTheScreen();
    await waitFor(() => expect(rowIds()).toContain(preview));
  });

  it('refreshes the preview every 30 s while the dialog is open (AC8)', async () => {
    await renderScreen();
    await openAddDialog();
    await waitFor(() => expect(nextIdChip()).toHaveTextContent(/^CEB-VND-2026-\d{4}$/));
    const peek = jest.spyOn(vendorService, 'peekNextId');
    await act(() => void jest.advanceTimersByTime(NEXT_ID_REFRESH_MS + 50));
    await waitFor(() => expect(peek).toHaveBeenCalled());
  });
});

// ci-location-live-view AC17, AC36 and AC31 (screen unmount): the preview's "Store photo" button opens
// the live location dialog; Add Vendor issues no pin. Runs last: it issues a vendor into the shared fake.
describe('live location dialog from the card preview (ci-location-live-view)', () => {
  const fakeVendors = vendorService as FakeVendorService;

  it('AC36: "Store photo" next to Print ID Card opens the dialog for the previewed vendor; closing ends the listener', async () => {
    await renderScreen();
    const actions = within(screen.getByTestId('id-card-preview-actions'));
    expect(actions.getByRole('button', { name: 'Print ID Card' })).toBeEnabled();
    const store = actions.getByRole('button', { name: 'Store photo' });
    expect(store).toBeEnabled();
    expect(fakeVendors.__activeWatches()).toBe(0);
    await fireEvent.press(store);
    const dialogEl = await screen.findByTestId('preview-location-dialog');
    expect(within(dialogEl).getByText('Business location')).toBeOnTheScreen();
    const shownId = await within(dialogEl).findByTestId('preview-location-dialog-details-id');
    expect(fakeVendors.__activeWatches(String(shownId.props.children))).toBe(1);
    expect(fakeVendors.__activeWatches()).toBe(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Close Business location' }));
    expect(screen.queryByTestId('preview-location-dialog')).toBeNull();
    expect(fakeVendors.__activeWatches()).toBe(0);
    // Printing is still there and enabled.
    expect(within(screen.getByTestId('id-card-preview-actions')).getByRole('button', { name: 'Print ID Card' })).toBeEnabled();
  });

  it('AC31: unmounting the screen while the dialog is open ends the listener', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId('id-card-location'));
    expect(await screen.findByTestId('preview-location-dialog')).toBeOnTheScreen();
    expect(fakeVendors.__activeWatches()).toBe(1);
    await screen.unmount();
    expect(fakeVendors.__activeWatches()).toBe(0);
  });

  it('AC17: Add Vendor has no map action; the issued vendor has no pin and its editor says so', async () => {
    const create = jest.spyOn(vendorService, 'create');
    await renderScreen();
    await openAddDialog();
    expect(dialog().getByLabelText('Business Address')).not.toHaveProp('editable', false);
    expect(dialog().queryByLabelText('View business location')).toBeNull();
    for (const text of ['Pick location on map', 'Use this location', 'Remove pin']) expect(screen.queryByText(text)).toBeNull();
    await fillDialog({ name: 'Kilo Nopintest', association: TVA, type: 'Snacks', address: 'Stall 31' });
    await fireEvent.press(dialog().getByRole('button', { name: 'Generate QR & Issue ID' }));
    await waitFor(() => expect(screen.queryByTestId('add-vendor-dialog')).toBeNull());
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0][0]).not.toHaveProperty('businessLocation');
    const issued = await create.mock.results[0].value;
    expect((await vendorService.get(issued.id))?.businessLocation ?? null).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Kilo Nopintest' }));
    expect(editor(issued.id).getByText('No location yet · set with CI Location')).toBeOnTheScreen();
    expect(editor(issued.id).getByLabelText('Business Address')).toHaveProp('editable', false);
  });
});
