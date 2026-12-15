/**
 * vendor-deactivate Amendment F: the "Vendor" column header is a status filter (All / Active /
 * Deactivated Vendors). AC18: plain header text, menu on hover / press / keyboard, choosing filters and
 * relabels. AC19: combines with search and association; selection and printing follow the visible rows;
 * the empty state offers All Vendors. ci-pending-status AC19, AC20, AC24: Active now means verified on
 * site, with a separate Pending CI Vendors option. Synthetic vendors only.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, StyleSheet, Text } from 'react-native';

import { Typography } from '@/constants/theme';
import type { Vendor } from '@/services';
import { selectedForPrint } from '@/utils/vendor-search';
import { matchesStatus, VENDOR_STATUS_FILTERS, vendorStatusLabel } from '@/utils/vendor-status-filter';

import { TEST_VENDORS } from '../../../../../jest/fakes';
import { BatchQueue, hiddenSelectedText, noMatchText, type BatchQueueProps } from '../BatchQueue';
import { STATUS_MENU_CLOSE_DELAY_MS } from '../BatchQueue/VendorStatusMenu';

jest.useFakeTimers({ now: new Date(2026, 10, 25, 10), advanceTimers: true });

/** A location verified on site (ci-pending-status: what makes a vendor "Active"). Synthetic. */
const VERIFIED_LOCATION = {
  businessLocation: '10.293400,123.901200',
  locationVerification: { byName: 'Test Inspector', at: '2026-11-20T02:00:00.000Z', accuracyM: 12, hasPhoto: true },
} satisfies Pick<Vendor, 'businessLocation' | 'locationVerification'>;

/**
 * 0, 2, 4 deactivated; 1, 3, 5 active and verified on site (so "Active Vendors" lists them).
 * Associations: even TVA, odd SVA, except 4 (SVA).
 */
const LIST: Vendor[] = Array.from({ length: 6 }, (_, i) => ({
  ...TEST_VENDORS[i % 4],
  id: `CEB-VND-2026-${String(i + 1).padStart(4, '0')}`,
  fullName: `Vendor ${i + 1}`,
  associationCode: i % 2 === 0 && i !== 4 ? 'TVA' : 'SVA',
  associationName: i % 2 === 0 && i !== 4 ? 'TVA NAME' : 'SVA NAME',
  businessType: i < 3 ? 'Kalamansi' : 'Fish',
  status: i % 2 === 0 ? 'revoked' : 'active',
  ...(i % 2 === 1 ? VERIFIED_LOCATION : {}),
}));
const idsAt = (...i: number[]) => i.map((n) => LIST[n].id);

function props(over: Partial<BatchQueueProps> = {}): BatchQueueProps {
  return {
    vendors: LIST,
    isLoading: false,
    error: null,
    onRetry: jest.fn(),
    sourceName: null,
    canImport: false,
    onImport: jest.fn(),
    isImporting: false,
    selectedIds: new Set(),
    onToggle: jest.fn(),
    onToggleAll: jest.fn(),
    previewId: null,
    onPreview: jest.fn(),
    onPrintSelected: jest.fn(),
    isPrinting: false,
    windowWidth: 1024,
    onAdd: jest.fn(),
    editingId: null,
    onToggleEdit: jest.fn(),
    renderEditor: (v: Vendor) => <Text>{`Editor for ${v.fullName}`}</Text>,
    ...over,
  };
}

const trigger = () => screen.getByTestId('vendor-status-filter');
const menu = () => screen.queryByTestId('vendor-status-filter-menu');
const option = (value: string) => screen.getByTestId(`vendor-status-filter-option-${value}`);
const shownIds = () => screen.getAllByTestId(/^queue-row-/).map((n) => String(n.props.testID).replace('queue-row-', ''));

async function chooseStatus(value: 'all' | 'active' | 'pending-ci' | 'deactivated') {
  await fireEvent.press(trigger());
  await fireEvent.press(option(value));
}

async function typeSearch(text: string) {
  await fireEvent.changeText(screen.getByTestId('queue-search'), text);
  await act(async () => {
    jest.advanceTimersByTime(500);
  });
}

describe('status filter helpers', () => {
  it('labels and matches', () => {
    expect(vendorStatusLabel('all')).toBe('All Vendors');
    expect(vendorStatusLabel('active')).toBe('Active Vendors');
    expect(vendorStatusLabel('deactivated')).toBe('Deactivated Vendors');
    expect(matchesStatus({ status: 'revoked' }, 'deactivated')).toBe(true);
    expect(matchesStatus({ status: 'active' }, 'deactivated')).toBe(false);
    expect(matchesStatus({ status: 'active', ...VERIFIED_LOCATION }, 'active')).toBe(true);
    // Vendors without a status (older docs) count as active (here: verified on site).
    expect(matchesStatus({ ...VERIFIED_LOCATION }, 'active')).toBe(true);
    expect(matchesStatus({ status: 'revoked' }, 'all')).toBe(true);
  });

  it('selectedForPrint drops selections the status filter hides (AC19)', () => {
    const all = new Set(LIST.map((v) => v.id));
    expect(selectedForPrint(LIST, all, '', 'all', 'all').map((v) => v.id)).toEqual(idsAt(1, 3, 5));
    expect(selectedForPrint(LIST, all, '', 'all', 'active').map((v) => v.id)).toEqual(idsAt(1, 3, 5));
    expect(selectedForPrint(LIST, all, '', 'all', 'deactivated')).toEqual([]);
    expect(selectedForPrint(LIST, all, 'fish', 'SVA', 'active').map((v) => v.id)).toEqual(idsAt(3, 5));
  });

  it('noMatchText names the status, with or without a search', () => {
    expect(noMatchText('', undefined, 'deactivated')).toBe('No deactivated vendors.');
    expect(noMatchText('x', undefined, 'active')).toBe('No active vendors match “x”.');
    expect(noMatchText('x', { value: 'SVA', label: 'SVA' }, 'deactivated')).toBe('No deactivated SVA vendors match “x”.');
    expect(noMatchText('', { value: '__none__', label: 'No association' }, 'active')).toBe(
      'No active vendors without an association.',
    );
    // Unchanged wording without a status filter.
    expect(noMatchText('x', undefined, 'all')).toBe(noMatchText('x'));
  });
});

describe('BatchQueue status filter (AC18)', () => {
  afterEach(() => jest.restoreAllMocks());

  it('shows "All Vendors" as plain column-header text, as a collapsed button', async () => {
    await render(<BatchQueue {...props()} />);
    expect(screen.queryByText('Vendor')).toBeNull();
    const text = screen.getByText('All Vendors');
    const style = StyleSheet.flatten(text.props.style);
    // Same typography as the "Expiry" header; no border or background on the trigger.
    expect(style).toMatchObject(Typography.labelMd);
    expect(StyleSheet.flatten(screen.getByText('Expiry').props.style)).toMatchObject({ color: style.color });
    const triggerStyle = StyleSheet.flatten(trigger().props.style);
    expect(triggerStyle.borderWidth ?? 0).toBe(0);
    expect(triggerStyle.backgroundColor).toBeUndefined();
    expect(trigger()).toHaveProp('accessibilityRole', 'button');
    expect(trigger()).toBeCollapsed();
    expect(screen.getByTestId('queue-head-row')).toContainElement(trigger());
    expect(menu()).toBeNull();
  });

  it('press opens All / Active / Pending CI / Deactivated with the current one checked; choosing filters and relabels', async () => {
    await render(<BatchQueue {...props()} />);
    await fireEvent.press(trigger());
    expect(trigger()).toBeExpanded();
    expect(screen.getAllByRole('radio').map((n) => screen.getByTestId(n.props.testID)).length).toBe(4);
    expect(option('all')).toBeChecked();
    expect(option('active')).not.toBeChecked();
    expect(option('all')).toHaveTextContent('All Vendors');
    expect(option('deactivated')).toHaveTextContent('Deactivated Vendors');
    await fireEvent.press(option('deactivated'));
    expect(menu()).toBeNull();
    expect(shownIds()).toEqual(idsAt(0, 2, 4));
    expect(trigger()).toHaveTextContent('Deactivated Vendors');
    expect(screen.getByTestId('queue-count')).toHaveTextContent('3 / 6');
    await chooseStatus('active');
    expect(shownIds()).toEqual(idsAt(1, 3, 5));
    expect(trigger()).toHaveTextContent('Active Vendors');
    await fireEvent.press(trigger());
    expect(option('active')).toBeChecked();
    await fireEvent.press(option('all'));
    expect(shownIds()).toEqual(idsAt(0, 1, 2, 3, 4, 5));
  });

  const hoverArea = () => screen.getByTestId('vendor-status-filter-hover-area');
  const bridge = () => screen.getByTestId('vendor-status-filter-hover-bridge');
  /** The single hover region wrapping the label, the bridge and the menu. */
  const region = () => screen.getByTestId('vendor-status-filter-root');
  const mouse = { nativeEvent: { pointerType: 'mouse' } };
  const enter = () => fireEvent(region(), 'pointerEnter', mouse);
  const leave = () => fireEvent(region(), 'pointerLeave', mouse);
  const wait = (ms: number) =>
    act(async () => {
      jest.advanceTimersByTime(ms);
    });

  it('on web, the label, the bridge and the menu are one hover region', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await render(<BatchQueue {...props()} />);
    await enter();
    expect(region()).toContainElement(trigger());
    expect(region()).toContainElement(bridge());
    expect(region()).toContainElement(hoverArea());
    expect(hoverArea()).toContainElement(menu());
    // No dead gap: the hover area starts flush under the label; the bridge spans the label's height
    // at the menu's width, under the label (which paints above it).
    expect(StyleSheet.flatten(hoverArea().props.style)).toMatchObject({ position: 'absolute', top: '100%' });
    expect(StyleSheet.flatten(bridge().props.style)).toMatchObject({ position: 'absolute', top: 0, bottom: 0, zIndex: 0 });
    expect(StyleSheet.flatten(trigger().props.style).zIndex).toBe(1);
  });

  it('on web, hovering opens the menu and it stays open, without a click, while the pointer is in the region', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await render(<BatchQueue {...props()} />);
    const chevron = () => StyleSheet.flatten(screen.getByTestId('vendor-status-filter-chevron').props.style);
    expect(chevron().opacity).toBe(0);
    await enter();
    await fireEvent(trigger(), 'hoverIn');
    expect(menu()).toBeOnTheScreen();
    expect(menu()).toHaveProp('role', 'radiogroup');
    expect(chevron().opacity).toBeUndefined();
    // Moving from the label into the menu: the label's own hover ends, the region's does not.
    await fireEvent(trigger(), 'hoverOut');
    await wait(STATUS_MENU_CLOSE_DELAY_MS * 10);
    expect(menu()).toBeOnTheScreen();
    await fireEvent.press(option('deactivated'));
    expect(trigger()).toHaveTextContent('Deactivated Vendors');
  });

  it('on web, leaving the region closes the menu only after the grace delay (300-400 ms)', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await render(<BatchQueue {...props()} />);
    expect(STATUS_MENU_CLOSE_DELAY_MS).toBeGreaterThanOrEqual(300);
    expect(STATUS_MENU_CLOSE_DELAY_MS).toBeLessThanOrEqual(400);
    await enter();
    await leave();
    await wait(STATUS_MENU_CLOSE_DELAY_MS - 50);
    expect(menu()).toBeOnTheScreen();
    await wait(60);
    expect(menu()).toBeNull();
  });

  it('on web, re-entering the region within the delay cancels the close (quick diagonal moves)', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await render(<BatchQueue {...props()} />);
    await enter();
    for (let i = 0; i < 3; i++) {
      await leave();
      await wait(STATUS_MENU_CLOSE_DELAY_MS - 50);
      await enter();
    }
    await wait(STATUS_MENU_CLOSE_DELAY_MS * 3);
    expect(menu()).toBeOnTheScreen();
    // Touch pointers do not drive hover.
    await fireEvent(region(), 'pointerLeave', { nativeEvent: { pointerType: 'touch' } });
    await wait(STATUS_MENU_CLOSE_DELAY_MS * 3);
    expect(menu()).toBeOnTheScreen();
    await leave();
    await wait(STATUS_MENU_CLOSE_DELAY_MS + 10);
    expect(menu()).toBeNull();
  });

  it('on web, touch does not open on pointer enter; a tap opens it', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await render(<BatchQueue {...props()} />);
    await fireEvent(region(), 'pointerEnter', { nativeEvent: { pointerType: 'touch' } });
    expect(menu()).toBeNull();
    await fireEvent.press(trigger());
    expect(menu()).toBeOnTheScreen();
  });

  it('on web, a menu opened by press or key ignores leaving the region', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await render(<BatchQueue {...props()} />);
    await fireEvent.press(trigger());
    await leave();
    await wait(STATUS_MENU_CLOSE_DELAY_MS * 3);
    expect(menu()).toBeOnTheScreen();
    await fireEvent.press(option('active'));
    expect(menu()).toBeNull();
    // Keyboard-opened, likewise.
    await fireEvent(trigger(), 'keyDown', { nativeEvent: { key: 'ArrowDown' }, preventDefault: jest.fn() });
    await leave();
    await wait(STATUS_MENU_CLOSE_DELAY_MS * 3);
    expect(menu()).toBeOnTheScreen();
  });

  it('on web, a press pins a hover-opened menu; a second press closes it', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await render(<BatchQueue {...props()} />);
    await enter();
    await fireEvent.press(trigger());
    await leave();
    await wait(STATUS_MENU_CLOSE_DELAY_MS * 3);
    expect(menu()).toBeOnTheScreen();
    await fireEvent.press(trigger());
    expect(menu()).toBeNull();
  });

  it('on web, Escape closes the menu; Space on an option chooses it', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await render(<BatchQueue {...props()} />);
    await fireEvent.press(trigger());
    expect(menu()).toBeOnTheScreen();
    await fireEvent(screen.getByTestId('vendor-status-filter-root'), 'keyDown', { nativeEvent: { key: 'Escape' }, preventDefault: jest.fn() });
    expect(menu()).toBeNull();
    await fireEvent(trigger(), 'keyDown', { nativeEvent: { key: 'ArrowDown' }, preventDefault: jest.fn() });
    expect(menu()).toBeOnTheScreen();
    await fireEvent(option('active'), 'keyDown', { nativeEvent: { key: ' ' }, preventDefault: jest.fn() });
    expect(menu()).toBeNull();
    expect(trigger()).toHaveTextContent('Active Vendors');
  });

  it('compact layout: the same control sits above the cards', async () => {
    await render(<BatchQueue {...props({ windowWidth: 375 })} />);
    expect(screen.queryByTestId('queue-head-row')).toBeNull();
    expect(screen.getByTestId('queue-status-row')).toContainElement(trigger());
    await chooseStatus('deactivated');
    expect(shownIds()).toEqual(idsAt(0, 2, 4));
  });

  it('is not rendered while loading, on error, or for an empty queue', async () => {
    const { rerender } = await render(<BatchQueue {...props({ vendors: undefined, isLoading: true })} />);
    expect(screen.queryByTestId('vendor-status-filter')).toBeNull();
    await rerender(<BatchQueue {...props({ error: 'The vendor list could not be loaded.' })} />);
    expect(screen.queryByTestId('vendor-status-filter')).toBeNull();
    await rerender(<BatchQueue {...props({ vendors: [] })} />);
    expect(screen.queryByTestId('vendor-status-filter')).toBeNull();
  });
});

describe('BatchQueue status filter with search, association and selection (AC19)', () => {
  it('combines with the search and the association filter (AND)', async () => {
    await render(<BatchQueue {...props()} />);
    await chooseStatus('active');
    await typeSearch('fish');
    expect(shownIds()).toEqual(idsAt(3, 5));
    await fireEvent.press(screen.getByTestId('association-filter'));
    await fireEvent.press(screen.getByTestId('association-filter-option-TVA'));
    expect(screen.getByTestId('queue-no-match')).toBeOnTheScreen();
    expect(screen.getByText('No active TVA vendors match “fish”.')).toBeOnTheScreen();
    // Status keeps its value while the others change.
    expect(trigger()).toHaveTextContent('Active Vendors');
  });

  it('select all acts on the visible rows only', async () => {
    const onToggleAll = jest.fn();
    await render(<BatchQueue {...props({ onToggleAll })} />);
    await chooseStatus('deactivated');
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Select all matching rows' }));
    expect(onToggleAll).toHaveBeenLastCalledWith(idsAt(0, 2, 4), true);
  });

  it('selected vendors hidden by the status filter are not counted, with the "filters" note', async () => {
    const all = new Set(LIST.map((v) => v.id));
    await render(<BatchQueue {...props({ selectedIds: all })} />);
    // All: 3 active printable, 3 deactivated skipped.
    expect(screen.getByTestId('print-selected')).toHaveTextContent('Print Selected (3)');
    await chooseStatus('deactivated');
    expect(screen.getByTestId('print-selected')).toHaveTextContent('Print Selected (0)');
    expect(screen.getByTestId('hidden-selected')).toHaveTextContent(hiddenSelectedText(3, 'filters'));
    // Deactivated vendors are still skipped (AC7).
    expect(screen.getByTestId('deactivated-skipped')).toBeOnTheScreen();
    await chooseStatus('active');
    expect(screen.getByTestId('print-selected')).toHaveTextContent('Print Selected (3)');
    expect(screen.getByTestId('hidden-selected')).toHaveTextContent(hiddenSelectedText(3, 'filters'));
    expect(screen.queryByTestId('deactivated-skipped')).toBeNull();
  });

  it('empty result names the status and offers All Vendors; the header stays to change it', async () => {
    const activeOnly = LIST.map((v) => ({ ...v, status: 'active' as const }));
    await render(<BatchQueue {...props({ vendors: activeOnly })} />);
    await chooseStatus('deactivated');
    expect(screen.getByText('No deactivated vendors.')).toBeOnTheScreen();
    expect(screen.queryByTestId('no-match-clear')).toBeNull();
    expect(screen.getByTestId('queue-head-row')).toContainElement(trigger());
    await fireEvent.press(screen.getByTestId('no-match-all-statuses'));
    expect(trigger()).toHaveTextContent('All Vendors');
    expect(shownIds()).toHaveLength(6);
  });

  it('reports the filter to the parent, and resets it to all on unmount', async () => {
    const onStatusChange = jest.fn();
    const { unmount } = await render(<BatchQueue {...props({ onStatusChange })} />);
    await chooseStatus('deactivated');
    expect(onStatusChange).toHaveBeenLastCalledWith('deactivated');
    await unmount();
    expect(onStatusChange).toHaveBeenLastCalledWith('all');
  });
});

describe('Pending CI filter (ci-pending-status AC19, AC20, AC24)', () => {
  /** LIST plus two active vendors that are not verified on site: one with no pin, one with a portal pin. */
  const PENDING: Vendor[] = [
    { ...TEST_VENDORS[0], id: 'CEB-VND-2026-0007', fullName: 'Vendor 7', associationCode: 'TVA', associationName: 'TVA NAME', businessType: 'Fish', status: 'active', businessLocation: null, locationVerification: null },
    { ...TEST_VENDORS[1], id: 'CEB-VND-2026-0008', fullName: 'Vendor 8', associationCode: 'SVA', associationName: 'SVA NAME', businessType: 'Kalamansi', status: 'active', businessLocation: '10.293400,123.901200', locationVerification: null },
  ];
  const MIXED = [...LIST, ...PENDING];
  const pendingIds = PENDING.map((v) => v.id);

  it('AC19: four filters in menu order, with the Pending CI label', () => {
    expect(VENDOR_STATUS_FILTERS).toEqual(['all', 'active', 'pending-ci', 'deactivated']);
    expect(vendorStatusLabel('pending-ci')).toBe('Pending CI Vendors');
  });

  it('AC19: active = verified, pending-ci = unverified, deactivated = revoked; exactly one matches each vendor', () => {
    const revokedVerified = { status: 'revoked' as const, ...VERIFIED_LOCATION };
    const cases: Partial<Vendor>[] = [
      {},
      { status: 'active' },
      { status: 'active', ...VERIFIED_LOCATION },
      { ...VERIFIED_LOCATION },
      { status: 'active', businessLocation: '10.293400,123.901200', locationVerification: null },
      { status: 'active', businessLocation: null, locationVerification: VERIFIED_LOCATION.locationVerification },
      { status: 'revoked' },
      revokedVerified,
    ];
    for (const v of cases) {
      const groups = (['active', 'pending-ci', 'deactivated'] as const).filter((f) => matchesStatus(v, f));
      expect(groups).toHaveLength(1);
      expect(matchesStatus(v, 'all')).toBe(true);
    }
    expect(matchesStatus({}, 'pending-ci')).toBe(true);
    expect(matchesStatus({ status: 'active' }, 'active')).toBe(false);
    expect(matchesStatus({ status: 'active', businessLocation: '10.293400,123.901200', locationVerification: null }, 'pending-ci')).toBe(true);
    expect(matchesStatus(revokedVerified, 'deactivated')).toBe(true);
    expect(matchesStatus(revokedVerified, 'active')).toBe(false);
    expect(matchesStatus({ status: 'revoked' }, 'pending-ci')).toBe(false);
    // The whole mixed list splits into three separate groups.
    const by = (f: 'active' | 'pending-ci' | 'deactivated') => MIXED.filter((v) => matchesStatus(v, f)).map((v) => v.id);
    expect(by('active')).toEqual(idsAt(1, 3, 5));
    expect(by('pending-ci')).toEqual(pendingIds);
    expect(by('deactivated')).toEqual(idsAt(0, 2, 4));
  });

  it('AC20: printing follows the Pending CI filter; all is unchanged; revoked is never printed', () => {
    const all = new Set(MIXED.map((v) => v.id));
    expect(selectedForPrint(MIXED, all, '', 'all', 'pending-ci').map((v) => v.id)).toEqual(pendingIds);
    expect(selectedForPrint(MIXED, all, 'fish', 'all', 'pending-ci').map((v) => v.id)).toEqual(['CEB-VND-2026-0007']);
    expect(selectedForPrint(MIXED, all, '', 'SVA', 'pending-ci').map((v) => v.id)).toEqual(['CEB-VND-2026-0008']);
    expect(selectedForPrint(MIXED, new Set(['CEB-VND-2026-0008']), '', 'all', 'pending-ci').map((v) => v.id)).toEqual(['CEB-VND-2026-0008']);
    // 'all': every selected, non-revoked vendor shown, as before.
    expect(selectedForPrint(MIXED, all, '', 'all', 'all').map((v) => v.id)).toEqual([...idsAt(1, 3, 5), ...pendingIds]);
    for (const filter of ['all', 'active', 'pending-ci', 'deactivated'] as const) {
      expect(selectedForPrint(MIXED, all, '', 'all', filter).some((v) => v.status === 'revoked')).toBe(false);
    }
  });

  it('AC24: noMatchText names pending CI, with search and association', () => {
    expect(noMatchText('', undefined, 'pending-ci')).toBe('No pending CI vendors.');
    expect(noMatchText('x', undefined, 'pending-ci')).toBe('No pending CI vendors match “x”.');
    expect(noMatchText('', { value: 'SVA', label: 'SVA' }, 'pending-ci')).toBe('No pending CI SVA vendors.');
    expect(noMatchText('', { value: '__none__', label: 'No association' }, 'pending-ci')).toBe('No pending CI vendors without an association.');
  });

  it('AC24: the menu lists All, Active, Pending CI, Deactivated; choosing Pending CI shows only pending rows', async () => {
    await render(<BatchQueue {...props({ vendors: MIXED })} />);
    expect(trigger()).toHaveProp('accessibilityHint', 'Choose All, Active, Pending CI or Deactivated vendors');
    await fireEvent.press(trigger());
    expect(screen.getAllByRole('radio').map((n) => n.props.testID)).toEqual([
      'vendor-status-filter-option-all',
      'vendor-status-filter-option-active',
      'vendor-status-filter-option-pending-ci',
      'vendor-status-filter-option-deactivated',
    ]);
    expect(option('pending-ci')).toHaveTextContent('Pending CI Vendors');
    await fireEvent.press(option('pending-ci'));
    expect(shownIds()).toEqual(pendingIds);
    expect(trigger()).toHaveTextContent('Pending CI Vendors');
    // The row marker agrees with the filter.
    for (const id of pendingIds) expect(screen.getByTestId(`pending-ci-label-${id}`)).toHaveTextContent('Pending CI');
    await chooseStatus('active');
    expect(shownIds()).toEqual(idsAt(1, 3, 5));
  });

  it('AC24: with no pending vendors, "No pending CI vendors." and the all-statuses reset', async () => {
    await render(<BatchQueue {...props()} />);
    await chooseStatus('pending-ci');
    expect(screen.getByText('No pending CI vendors.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('no-match-all-statuses'));
    expect(trigger()).toHaveTextContent('All Vendors');
    expect(shownIds()).toHaveLength(6);
  });
});
