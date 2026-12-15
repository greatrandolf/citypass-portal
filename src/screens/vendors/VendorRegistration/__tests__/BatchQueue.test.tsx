import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { Colors } from '@/constants/theme';
import type { Vendor } from '@/services';

import { TEST_VENDORS } from '../../../../../jest/fakes';
import {
  ASSOCIATION_FILTER_LABEL,
  BatchQueue,
  DEACTIVATED_LABEL,
  deactivatedSkippedText,
  EMPTY_QUEUE_TEXT,
  hiddenSelectedText,
  noMatchText,
  QUEUE_PAGE_SIZE,
  SEARCH_DEBOUNCE_MS,
  type BatchQueueProps,
} from '../BatchQueue';

jest.useFakeTimers({ now: new Date(2026, 10, 25, 10), advanceTimers: true });

function vendors(n: number): Vendor[] {
  return Array.from({ length: n }, (_, i) => ({
    ...TEST_VENDORS[i % 4],
    id: `CEB-VND-2026-${String(i + 1).padStart(4, '0')}`,
    fullName: `Vendor ${i + 1}`,
  }));
}

function props(over: Partial<BatchQueueProps> = {}): BatchQueueProps {
  return {
    vendors: vendors(4),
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

describe('BatchQueue', () => {
  it('renders 50 rows then "Show more" reveals the next 50 (AC31)', async () => {
    await render(<BatchQueue {...props({ vendors: vendors(120) })} />);
    expect(screen.getAllByTestId(/^queue-row-/)).toHaveLength(QUEUE_PAGE_SIZE);
    await fireEvent.press(screen.getByRole('button', { name: 'Show more (70 remaining)' }));
    expect(screen.getAllByTestId(/^queue-row-/)).toHaveLength(100);
    await fireEvent.press(screen.getByRole('button', { name: 'Show more (20 remaining)' }));
    expect(screen.getAllByTestId(/^queue-row-/)).toHaveLength(120);
    expect(screen.queryByRole('button', { name: /Show more/ })).toBeNull();
  });

  it('uses stacked cards below 640 px with the same actions (AC30)', async () => {
    await render(<BatchQueue {...props({ windowWidth: 375 })} />);
    expect(screen.getByText('Select all')).toBeOnTheScreen();
    expect(screen.queryByText('Action')).toBeNull();
    // The ID & QR column is gone (vendor-deactivate AC1); the ID is in the row editor instead.
    expect(screen.queryByText('ID & QR')).toBeNull();
    expect(screen.getAllByText('Expiry')).toHaveLength(4);
    expect(screen.getAllByRole('checkbox', { name: /^Select Vendor/ })).toHaveLength(4);
    expect(screen.getAllByRole('button', { name: /^Edit Vendor/ })).toHaveLength(4);
    // Rows preview on press / Edit; photos are added in the row editor (QS5).
    expect(screen.queryByRole('button', { name: /^Preview Vendor/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Upload photo for Vendor/ })).toBeNull();
  });

  it('uses the table header at 640 px and above', async () => {
    await render(<BatchQueue {...props()} />);
    for (const h of ['All Vendors', 'Expiry', 'Action']) expect(screen.getByText(h)).toBeOnTheScreen();
    expect(screen.queryByText('ID & QR')).toBeNull();
  });

  it('select all reports intent from the tri-state (AC26)', async () => {
    const onToggleAll = jest.fn();
    const ids = vendors(4).map((v) => v.id);
    const { rerender } = await render(<BatchQueue {...props({ onToggleAll, selectedIds: new Set([ids[0]]) })} />);
    expect(screen.getByRole('checkbox', { name: 'Select all rows' })).toBePartiallyChecked();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Select all rows' }));
    expect(onToggleAll).toHaveBeenLastCalledWith(ids, true);
    await rerender(<BatchQueue {...props({ onToggleAll, selectedIds: new Set(ids) })} />);
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Select all rows' }));
    expect(onToggleAll).toHaveBeenLastCalledWith(ids, false);
  });

  it('marks expired rows with text, not only color (AC27)', async () => {
    const list = vendors(1).map((v) => ({ ...v, expiryDate: '2026-01-01' }));
    await render(<BatchQueue {...props({ vendors: list })} />);
    expect(screen.getByText('Expired')).toBeOnTheScreen();
  });

  it('shows loading, error and empty states', async () => {
    const onRetry = jest.fn();
    const { rerender } = await render(<BatchQueue {...props({ vendors: undefined, isLoading: true })} />);
    expect(screen.getByLabelText('Loading vendors')).toBeOnTheScreen();
    await rerender(<BatchQueue {...props({ vendors: undefined, error: 'The vendor list could not be loaded.', onRetry })} />);
    expect(screen.getByRole('alert')).toHaveTextContent('The vendor list could not be loaded.');
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalled();
    await rerender(<BatchQueue {...props({ vendors: [] })} />);
    expect(EMPTY_QUEUE_TEXT).toBe('No vendors yet — import the association list or register a vendor.');
    expect(screen.getByText(EMPTY_QUEUE_TEXT)).toBeOnTheScreen();
    // Native: no import action, only a pointer to the web portal.
    expect(screen.queryByRole('button', { name: 'Import Google XLS' })).toBeNull();
    expect(screen.getByText('Association lists are imported from the web portal.')).toBeOnTheScreen();
  });

  it('offers Import in the empty state on the web portal', async () => {
    const onImport = jest.fn();
    await render(<BatchQueue {...props({ vendors: [], canImport: true, onImport })} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Import Google XLS' }));
    expect(onImport).toHaveBeenCalled();
  });

  it('shows the association code and type of business under each name', async () => {
    await render(<BatchQueue {...props()} />);
    expect(screen.getByText('TVA · DRY GOODS')).toBeOnTheScreen();
    expect(screen.getByText('SVA · SOUVENIRS')).toBeOnTheScreen();
  });

  it('each row has an Edit toggle with aria-expanded; only the editing row shows the editor (VE2)', async () => {
    const onToggleEdit = jest.fn();
    const { rerender } = await render(<BatchQueue {...props({ onToggleEdit })} />);
    const toggles = screen.getAllByRole('button', { name: /^Edit Vendor/ });
    expect(toggles).toHaveLength(4);
    for (const t of toggles) expect(t).not.toBeExpanded();
    expect(screen.queryByText(/^Editor for/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Vendor 2' }));
    expect(onToggleEdit).toHaveBeenCalledWith('CEB-VND-2026-0002');
    await rerender(<BatchQueue {...props({ onToggleEdit, editingId: 'CEB-VND-2026-0002' })} />);
    expect(screen.getByRole('button', { name: 'Edit Vendor 2' })).toBeExpanded();
    expect(screen.getByRole('button', { name: 'Edit Vendor 1' })).not.toBeExpanded();
    expect(screen.getAllByText(/^Editor for/)).toHaveLength(1);
    expect(screen.getByText('Editor for Vendor 2')).toBeOnTheScreen();
  });

  it('offers "Add vendor" in the header and in the empty state (VE6)', async () => {
    const onAdd = jest.fn();
    const { rerender } = await render(<BatchQueue {...props({ onAdd })} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Add vendor' }));
    await rerender(<BatchQueue {...props({ onAdd, vendors: [] })} />);
    expect(screen.getAllByRole('button', { name: 'Add vendor' })).toHaveLength(2);
    await fireEvent.press(screen.getByTestId('empty-add-vendor'));
    expect(onAdd).toHaveBeenCalledTimes(2);
  });
});

const search = () => screen.getByRole('searchbox', { name: 'Search vendors' });
const rowCount = () => screen.queryAllByTestId(/^queue-row-/).length;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Lets the search debounce elapse (the fake clock advances with real time here). Short act()
 * steps so React renders the debounced update as soon as the timer fires.
 */
async function settle() {
  for (let elapsed = 0; elapsed < SEARCH_DEBOUNCE_MS + 60; elapsed += 20) {
    await act(() => wait(20));
  }
}

async function typeSearch(text: string) {
  await fireEvent.changeText(search(), text);
  await settle();
}

/** Synthetic names and business types with distinct words, for the search tests. */
const NAMED: Vendor[] = vendors(4).map((v, i) => ({
  ...v,
  fullName: ['Ana Kalamansi', 'Ben Pearlmore', 'Cara Kalamansi', 'Dino Fishball'][i],
  businessType: ['BIKO', 'TURON', 'PUTO', 'BIKO'][i],
}));
const shownNames = () => screen.queryAllByTestId(/^queue-row-/).map((n) => String(n.props.testID).replace('queue-row-', ''));

describe('BatchQueue search (QS2–QS4)', () => {
  it('has a labelled search box with a placeholder', async () => {
    await render(<BatchQueue {...props()} />);
    expect(search()).toHaveProp('placeholder', 'Search here');
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
  });

  it('filters after a short debounce, needs every word in any order, and shows "matches / total"', async () => {
    await render(<BatchQueue {...props({ vendors: NAMED })} />);
    await fireEvent.changeText(search(), 'kalamansi');
    // Not yet: the list filters once typing settles.
    expect(rowCount()).toBe(4);
    await settle();
    expect(shownNames()).toEqual([NAMED[0].id, NAMED[2].id]);
    expect(screen.getByTestId('queue-count')).toHaveTextContent('2 / 4');
    expect(screen.getByTestId('queue-count')).toHaveProp('accessibilityLabel', '2 of 4 vendors match');

    await typeSearch('kalamansi PUTO');
    expect(shownNames()).toEqual([NAMED[2].id]);
    await typeSearch('puto Kalamansí');
    expect(shownNames()).toEqual([NAMED[2].id]);
    await typeSearch('biko');
    expect(shownNames()).toEqual([NAMED[0].id, NAMED[3].id]);
  });

  it('empty result: message with Clear search; × and Escape clear the box (QS3)', async () => {
    await render(<BatchQueue {...props({ vendors: NAMED })} />);
    await typeSearch('zzqx');
    expect(rowCount()).toBe(0);
    expect(screen.getByText(noMatchText('zzqx'))).toBeOnTheScreen();
    expect(noMatchText(' abc ')).toBe('No vendors match \u201cabc\u201d.');
    expect(screen.getByTestId('queue-count')).toHaveTextContent('0 / 4');
    await fireEvent.press(screen.getByTestId('no-match-clear'));
    expect(search()).toHaveProp('value', '');
    expect(rowCount()).toBe(4);
    expect(screen.getByTestId('queue-count')).toHaveTextContent('4');

    await typeSearch('pearlmore');
    expect(rowCount()).toBe(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Clear search' }));
    expect(search()).toHaveProp('value', '');
    expect(rowCount()).toBe(4);

    await typeSearch('pearlmore');
    expect(rowCount()).toBe(1);
    await fireEvent(search(), 'keyPress', { nativeEvent: { key: 'Escape' } });
    expect(search()).toHaveProp('value', '');
    expect(rowCount()).toBe(4);
  });

  it('select all acts on the visible rows; Print Selected counts only matching selections (QS4, AC-A1–A3)', async () => {
    const onToggleAll = jest.fn();
    const { rerender } = await render(<BatchQueue {...props({ vendors: NAMED, onToggleAll })} />);
    await typeSearch('kalamansi');
    const selectMatching = () => screen.getByRole('checkbox', { name: 'Select all matching rows' });
    expect(selectMatching()).not.toBeChecked();
    await fireEvent.press(selectMatching());
    expect(onToggleAll).toHaveBeenLastCalledWith([NAMED[0].id, NAMED[2].id], true);

    // Both matches plus one hidden vendor selected.
    const selectedIds = new Set([NAMED[0].id, NAMED[2].id, NAMED[3].id]);
    await rerender(<BatchQueue {...props({ vendors: NAMED, onToggleAll, selectedIds })} />);
    expect(selectMatching()).toBeChecked();
    // Amendment A: the hidden selection is kept but not counted or printed.
    expect(screen.getByTestId('print-selected')).toHaveTextContent('Print Selected (2)');
    expect(screen.getByTestId('hidden-selected')).toHaveTextContent("1 selected vendor hidden by the search won't be printed.");
    expect(screen.getByTestId('print-selected')).toHaveProp('accessibilityHint', hiddenSelectedText(1));
    await fireEvent.press(selectMatching());
    expect(onToggleAll).toHaveBeenLastCalledWith([NAMED[0].id, NAMED[2].id], false);

    // One of two matches selected: the header checkbox is mixed for the visible rows (AC-A3).
    await rerender(<BatchQueue {...props({ vendors: NAMED, onToggleAll, selectedIds: new Set([NAMED[0].id, NAMED[3].id]) })} />);
    expect(selectMatching()).toBePartiallyChecked();
    expect(screen.getByTestId('print-selected')).toHaveTextContent('Print Selected (1)');
    // Only hidden vendors selected: nothing to print, header unchecked.
    await rerender(<BatchQueue {...props({ vendors: NAMED, onToggleAll, selectedIds: new Set([NAMED[3].id]) })} />);
    expect(selectMatching()).not.toBeChecked();
    expect(screen.getByTestId('print-selected')).toHaveTextContent('Print Selected (0)');
    expect(screen.getByTestId('print-selected')).toBeDisabled();
    expect(screen.getByTestId('hidden-selected')).toHaveTextContent("1 selected vendor hidden by the search won't be printed.");

    // Clearing the search restores the full selection count (AC-A2).
    await rerender(<BatchQueue {...props({ vendors: NAMED, onToggleAll, selectedIds })} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.queryByTestId('hidden-selected')).toBeNull();
    expect(screen.getByTestId('print-selected')).toHaveTextContent('Print Selected (3)');
    expect(screen.getByRole('checkbox', { name: 'Select all rows' })).toBePartiallyChecked();
    expect(hiddenSelectedText(4)).toBe("4 selected vendors hidden by the search won't be printed.");
  });

  it('reports the applied search to the parent, and clears it on unmount', async () => {
    const onSearchChange = jest.fn();
    const { unmount } = await render(<BatchQueue {...props({ vendors: NAMED, onSearchChange })} />);
    await fireEvent.changeText(search(), 'kalamansi');
    // Debounced like the list itself.
    expect(onSearchChange).not.toHaveBeenCalled();
    await settle();
    expect(onSearchChange).toHaveBeenLastCalledWith('kalamansi');
    await fireEvent.press(screen.getByRole('button', { name: 'Clear search' }));
    expect(onSearchChange).toHaveBeenLastCalledWith('');
    await typeSearch('biko');
    expect(onSearchChange).toHaveBeenLastCalledWith('biko');
    await unmount();
    expect(onSearchChange).toHaveBeenLastCalledWith('');
  });

  it('pages the filtered list; a new query starts at the first page (QS4)', async () => {
    const many = vendors(130).map((v, i) => ({ ...v, businessType: i % 2 === 0 ? 'FISHBALL' : 'KWEK KWEK' }));
    await render(<BatchQueue {...props({ vendors: many })} />);
    await typeSearch('fishball');
    expect(rowCount()).toBe(QUEUE_PAGE_SIZE);
    expect(screen.getByTestId('queue-count')).toHaveTextContent('65 / 130');
    await fireEvent.press(screen.getByRole('button', { name: 'Show more (15 remaining)' }));
    expect(rowCount()).toBe(65);
    expect(screen.queryByRole('button', { name: /Show more/ })).toBeNull();
    await typeSearch('kwek');
    expect(rowCount()).toBe(QUEUE_PAGE_SIZE);
    expect(screen.getByRole('button', { name: 'Show more (15 remaining)' })).toBeOnTheScreen();
  });

  it('keeps the given (newest-first) order while filtering', async () => {
    const list = [...NAMED].reverse();
    await render(<BatchQueue {...props({ vendors: list })} />);
    await typeSearch('biko');
    expect(shownNames()).toEqual([NAMED[3].id, NAMED[0].id]);
  });
});

describe('BatchQueue sticky header (QS1)', () => {
  const headerStyle = () => StyleSheet.flatten(screen.getByTestId('queue-sticky-header').props.style) ?? {};

  it('on web the header block (title, buttons, search, column header) is sticky at the top', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await render(<BatchQueue {...props()} />);
    expect(headerStyle()).toMatchObject({ position: 'sticky', top: 0 });
    const header = screen.getByTestId('queue-sticky-header');
    for (const id of ['queue-count', 'print-selected', 'add-vendor', 'queue-search', 'queue-head-row']) {
      expect(header).toContainElement(screen.getByTestId(id));
    }
    jest.restoreAllMocks();
  });

  it('below 640 px the title, buttons and search stay sticky (no column header row)', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await render(<BatchQueue {...props({ windowWidth: 375 })} />);
    expect(headerStyle()).toMatchObject({ position: 'sticky', top: 0 });
    expect(screen.queryByTestId('queue-head-row')).toBeNull();
    expect(screen.getByTestId('queue-sticky-header')).toContainElement(screen.getByTestId('queue-search'));
    jest.restoreAllMocks();
  });

  it('is not sticky on native', async () => {
    await render(<BatchQueue {...props()} />);
    expect(headerStyle().position).toBeUndefined();
  });
});

describe('BatchQueue sticky expanded row (Amendment C)', () => {
  const ids = vendors(4).map((v) => v.id);
  const rowStyle = (id: string) => StyleSheet.flatten(screen.getByTestId(`queue-row-${id}`).props.style) ?? {};
  const layoutHeader = (height: number) =>
    fireEvent(screen.getByTestId('queue-sticky-header'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 900, height } },
    });

  afterEach(() => jest.restoreAllMocks());

  it.each([[1024], [375]])(
    'on web at %p px the expanded row is sticky right under the measured header; collapsed rows are not',
    async (windowWidth) => {
      jest.replaceProperty(Platform, 'OS', 'web');
      await render(<BatchQueue {...props({ windowWidth, editingId: ids[1] })} />);
      await layoutHeader(184);
      expect(rowStyle(ids[1])).toMatchObject({ position: 'sticky', top: 184, zIndex: 1, backgroundColor: '#FFFFFF', borderBottomWidth: 1 });
      // Just below the sticky header's zIndex.
      expect(rowStyle(ids[1]).zIndex).toBeLessThan(StyleSheet.flatten(screen.getByTestId('queue-sticky-header').props.style).zIndex);
      for (const id of [ids[0], ids[2], ids[3]]) {
        expect(rowStyle(id).position).toBeUndefined();
        expect(rowStyle(id).top).toBeUndefined();
        expect(rowStyle(id).backgroundColor).toBe('transparent');
      }
      // The summary row and its editor share one wrapper: the sticky containing block.
      const wrapper = screen.getByTestId(`queue-row-${ids[1]}`).parent;
      expect(wrapper).toContainElement(screen.getByText('Editor for Vendor 2'));
    },
  );

  it('follows the header height when it wraps, and un-sticks when the row collapses', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const { rerender } = await render(<BatchQueue {...props({ editingId: ids[0] })} />);
    await layoutHeader(120);
    expect(rowStyle(ids[0])).toMatchObject({ position: 'sticky', top: 120 });
    await layoutHeader(236);
    expect(rowStyle(ids[0])).toMatchObject({ position: 'sticky', top: 236 });
    await rerender(<BatchQueue {...props({ editingId: null })} />);
    expect(rowStyle(ids[0]).position).toBeUndefined();
    expect(rowStyle(ids[0]).top).toBeUndefined();
  });

  it('is not sticky on native', async () => {
    await render(<BatchQueue {...props({ editingId: ids[0] })} />);
    expect(screen.getByTestId('queue-sticky-header').props.onLayout).toBeUndefined();
    expect(rowStyle(ids[0]).position).toBeUndefined();
    expect(rowStyle(ids[0]).top).toBeUndefined();
  });
});

describe('BatchQueue scrolls a newly opened editor into view (web)', () => {
  const ids = vendors(4).map((v) => v.id);
  type Probe = { props: { testID?: string }; style: Record<string, string> };
  const proto = View.prototype as unknown as Record<string, unknown>;
  let calls: { testID?: string; marginTop: string; options: ScrollIntoViewOptions }[];
  let reduceMotion: boolean;

  beforeEach(() => {
    calls = [];
    reduceMotion = false;
    // jest-expo renders View as a class component, so the ref is a View instance; give it the DOM
    // methods the hook uses on web.
    proto.scrollIntoView = function (this: Probe, options: ScrollIntoViewOptions) {
      calls.push({ testID: this.props.testID, marginTop: this.style.scrollMarginTop, options });
    };
    Object.defineProperty(View.prototype, 'style', {
      configurable: true,
      get(this: { __style?: Record<string, string> }) {
        this.__style ??= {};
        return this.__style;
      },
    });
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (q: string) => ({ matches: reduceMotion && q === '(prefers-reduced-motion: reduce)' }),
    });
    jest.replaceProperty(Platform, 'OS', 'web');
  });

  afterEach(() => {
    delete proto.scrollIntoView;
    delete proto.style;
    jest.restoreAllMocks();
  });

  const layoutHeader = (height: number) =>
    fireEvent(screen.getByTestId('queue-sticky-header'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 900, height } },
    });
  const frames = () => act(() => jest.advanceTimersByTime(50));

  it('switching the editor from row A to row B scrolls row B under the sticky header; collapsing does not', async () => {
    const { rerender } = await render(<BatchQueue {...props({ editingId: ids[0] })} />);
    await layoutHeader(184);
    await frames();
    // Opening on the first render (or re-rendering) does not scroll.
    expect(calls).toEqual([]);

    await rerender(<BatchQueue {...props({ editingId: ids[1] })} />);
    await frames();
    expect(calls).toEqual([{ testID: `editor-block-${ids[1]}`, marginTop: '184px', options: { block: 'start', behavior: 'smooth' } }]);

    // An unrelated re-render does not scroll again.
    await rerender(<BatchQueue {...props({ editingId: ids[1], selectedIds: new Set([ids[2]]) })} />);
    await frames();
    expect(calls).toHaveLength(1);

    await rerender(<BatchQueue {...props({ editingId: null })} />);
    await frames();
    expect(calls).toHaveLength(1);
  });

  it('jumps without smooth scrolling when the user prefers reduced motion', async () => {
    reduceMotion = true;
    const { rerender } = await render(<BatchQueue {...props()} />);
    await layoutHeader(120);
    await rerender(<BatchQueue {...props({ editingId: ids[2] })} />);
    await frames();
    expect(calls).toEqual([{ testID: `editor-block-${ids[2]}`, marginTop: '120px', options: { block: 'start', behavior: 'auto' } }]);
  });

  it('does not scroll on native', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const { rerender } = await render(<BatchQueue {...props({ editingId: ids[0] })} />);
    await rerender(<BatchQueue {...props({ editingId: ids[1] })} />);
    await frames();
    expect(calls).toEqual([]);
  });
});

describe('BatchQueue association filter (association-filter-tabs, Revision 2)', () => {
  // Three codes (one written in lower case with spaces) plus one blank code. Synthetic data only.
  const CODES = ['TVA', 'SVA', ' tva ', 'MVA', '', 'SVA', 'TVA', 'MVA'];
  const ASSOC: Vendor[] = vendors(8).map((v, i) => ({
    ...v,
    associationCode: CODES[i],
    associationName: CODES[i].trim() ? `${CODES[i].trim().toUpperCase()} NAME` : '',
    fullName: ['Ana Kalamansi', 'Ben Pearlmore', 'Cara Kalamansi', 'Dino Fishball', 'Eli Kalamansi', 'Fe Turon', 'Gil Puto', 'Hana Kalamansi'][i],
  }));
  const idsAt = (...idx: number[]) => idx.map((i) => ASSOC[i].id);
  const filter = () => screen.getByTestId('association-filter');
  const open = async () => fireEvent.press(filter());
  const close = async () => fireEvent.press(screen.getByRole('button', { name: `Close ${ASSOCIATION_FILTER_LABEL} options` }));
  const option = (value: string) => screen.getByTestId(`association-filter-option-${value}`);
  const choose = async (value: string) => {
    await open();
    await fireEvent.press(option(value));
  };
  /** The open list's options: accessible names, in order. */
  const optionNames = () => screen.getAllByRole('radio').map((r) => String(r.props.accessibilityLabel));
  /** The closed field shows (and announces) the current choice. */
  const expectChosen = (text: string) => {
    expect(filter()).toHaveTextContent(text);
    expect(filter()).toHaveAccessibilityValue({ text });
  };

  it('is a dropdown named "Filter by association" in the header, showing the current choice (R2-AC1)', async () => {
    await render(<BatchQueue {...props({ vendors: ASSOC })} />);
    expect(ASSOCIATION_FILTER_LABEL).toBe('Filter by association');
    expect(screen.getByRole('button', { name: 'Filter by association' })).toBe(filter());
    expectChosen('All associations');
    // No visible label above it (the toolbar has none); the name comes from the label prop.
    expect(screen.queryByText('Filter by association')).toBeNull();
    // In the sticky header, with the other header actions; no tab list remains (R2-AC4).
    expect(screen.getByTestId('queue-sticky-header')).toContainElement(filter());
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(screen.queryByRole('tablist')).toBeNull();
    await choose('TVA');
    expectChosen('TVA');
  });

  it('lists All first, then the codes A→Z with totals and full names, then "No association" (AC1, AC2, AC4)', async () => {
    await render(<BatchQueue {...props({ vendors: ASSOC })} />);
    await open();
    const list = screen.getByTestId('association-filter-options');
    expect(list).toHaveProp('role', 'radiogroup');
    expect(list).toHaveProp('aria-label', ASSOCIATION_FILTER_LABEL);
    expect(optionNames()).toEqual([
      'All associations (8)',
      'MVA (2), MVA NAME',
      'SVA (2), SVA NAME',
      'TVA (3), TVA NAME',
      'No association (1)',
    ]);
    expect(option('TVA')).toHaveTextContent('TVA (3)TVA NAME');
    expect(option('all')).toBeChecked();
    expect(option('TVA')).not.toBeChecked();
  });

  it('has no "No association" option when every vendor has a code (AC4)', async () => {
    await render(<BatchQueue {...props({ vendors: ASSOC.filter((v) => v.associationCode) })} />);
    await open();
    expect(screen.queryByTestId('association-filter-option-__none__')).toBeNull();
    expect(optionNames()).toHaveLength(4);
  });

  it('"No association" lists only the vendors with a blank code (AC4)', async () => {
    await render(<BatchQueue {...props({ vendors: ASSOC })} />);
    await choose('__none__');
    expectChosen('No association');
    expect(shownNames()).toEqual(idsAt(4));
  });

  it('a choice shows only its vendors in list order and closes the list; All shows everyone again (AC5)', async () => {
    await render(<BatchQueue {...props({ vendors: ASSOC })} />);
    await choose('TVA');
    expect(screen.queryByTestId('association-filter-options')).toBeNull();
    expect(shownNames()).toEqual(idsAt(0, 2, 6));
    await open();
    expect(option('TVA')).toBeChecked();
    expect(option('all')).not.toBeChecked();
    expect(screen.getAllByRole('radio', { checked: true })).toHaveLength(1);
    await fireEvent.press(option('all'));
    expect(rowCount()).toBe(8);
    expectChosen('All associations');
  });

  it('combines the filter and the search (AND); each keeps its value when the other changes (AC6)', async () => {
    await render(<BatchQueue {...props({ vendors: ASSOC })} />);
    await choose('TVA');
    await typeSearch('kalamansi');
    expect(shownNames()).toEqual(idsAt(0, 2));
    await fireEvent.press(screen.getByRole('button', { name: 'Clear search' }));
    expectChosen('TVA');
    expect(shownNames()).toEqual(idsAt(0, 2, 6));
    await typeSearch('kalamansi');
    await choose('all');
    expect(search()).toHaveProp('value', 'kalamansi');
    expect(shownNames()).toEqual(idsAt(0, 2, 4, 7));
  });

  it('option totals stay put while searching; the badge shows filtered / total (AC8)', async () => {
    await render(<BatchQueue {...props({ vendors: ASSOC })} />);
    expect(screen.getByTestId('queue-count')).toHaveTextContent('8');
    await choose('SVA');
    expect(screen.getByTestId('queue-count')).toHaveTextContent('2 / 8');
    expect(screen.getByTestId('queue-count')).toHaveProp('accessibilityLabel', '2 of 8 vendors match');
    await choose('all');
    await typeSearch('kalamansi');
    expect(screen.getByTestId('queue-count')).toHaveTextContent('4 / 8');
    await open();
    expect(optionNames()[0]).toBe('All associations (8)');
    expect(option('TVA')).toHaveTextContent('TVA (3)TVA NAME');
    await fireEvent.press(option('TVA'));
    expect(screen.getByTestId('queue-count')).toHaveTextContent('2 / 8');
  });

  it('Print Selected counts only the filtered selections; the note says "filters" (AC9, AC11)', async () => {
    const all = new Set(ASSOC.map((v) => v.id));
    await render(<BatchQueue {...props({ vendors: ASSOC, selectedIds: all })} />);
    expect(screen.getByTestId('print-selected')).toHaveTextContent('Print Selected (8)');
    await choose('TVA');
    expect(screen.getByTestId('print-selected')).toHaveTextContent('Print Selected (3)');
    expect(screen.getByTestId('hidden-selected')).toHaveTextContent("5 selected vendors hidden by the filters won't be printed.");
    expect(screen.getByTestId('print-selected')).toHaveProp('accessibilityHint', hiddenSelectedText(5, 'filters'));
    await choose('all');
    expect(screen.getByTestId('print-selected')).toHaveTextContent('Print Selected (8)');
    expect(screen.queryByTestId('hidden-selected')).toBeNull();
    // Search only (filter = All): the existing wording is unchanged.
    await typeSearch('kalamansi');
    expect(screen.getByTestId('hidden-selected')).toHaveTextContent("4 selected vendors hidden by the search won't be printed.");
    expect(hiddenSelectedText(1, 'filters')).toBe("1 selected vendor hidden by the filters won't be printed.");
  });

  it("select all acts on the filtered rows only, with its own tri-state (AC10)", async () => {
    const onToggleAll = jest.fn();
    const { rerender } = await render(<BatchQueue {...props({ vendors: ASSOC, onToggleAll })} />);
    await choose('SVA');
    const selectMatching = () => screen.getByRole('checkbox', { name: 'Select all matching rows' });
    expect(selectMatching()).not.toBeChecked();
    await fireEvent.press(selectMatching());
    expect(onToggleAll).toHaveBeenLastCalledWith(idsAt(1, 5), true);
    // Other associations' selections do not count for this header checkbox.
    await rerender(<BatchQueue {...props({ vendors: ASSOC, onToggleAll, selectedIds: new Set(idsAt(0, 2, 1)) })} />);
    expect(selectMatching()).toBePartiallyChecked();
    await rerender(<BatchQueue {...props({ vendors: ASSOC, onToggleAll, selectedIds: new Set(idsAt(0, 1, 5)) })} />);
    expect(selectMatching()).toBeChecked();
    await fireEvent.press(selectMatching());
    expect(onToggleAll).toHaveBeenLastCalledWith(idsAt(1, 5), false);
  });

  it('no match under a filter names it, with Clear search and Show all associations (AC12)', async () => {
    await render(<BatchQueue {...props({ vendors: ASSOC })} />);
    await choose('SVA');
    await typeSearch('kalamansi');
    expect(screen.getByTestId('queue-no-match')).toBeOnTheScreen();
    expect(screen.getByText('No SVA vendors match “kalamansi”.')).toBeOnTheScreen();
    expect(noMatchText('x', { value: 'SVA', label: 'SVA' })).toBe('No SVA vendors match “x”.');
    expect(noMatchText('x', { value: '__none__', label: 'No association' })).toBe('No vendors without an association match “x”.');
    expect(noMatchText('x', { value: 'all', label: 'All associations' })).toBe(noMatchText('x'));
    // The filter stays visible in the no-match state.
    expect(filter()).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('no-match-all-associations'));
    expectChosen('All associations');
    expect(search()).toHaveProp('value', 'kalamansi');
    expect(shownNames()).toEqual(idsAt(0, 2, 4, 7));
    // With All selected there is no "Show all associations".
    await typeSearch('zzqx');
    expect(screen.getByTestId('no-match-clear')).toBeOnTheScreen();
    expect(screen.queryByTestId('no-match-all-associations')).toBeNull();
  });

  it('pages within the filter; changing it returns to the first page (AC7)', async () => {
    const many = vendors(130).map((v, i) => ({ ...v, associationCode: i % 2 === 0 ? 'TVA' : 'SVA' }));
    await render(<BatchQueue {...props({ vendors: many })} />);
    await choose('TVA');
    expect(rowCount()).toBe(QUEUE_PAGE_SIZE);
    await fireEvent.press(screen.getByRole('button', { name: 'Show more (15 remaining)' }));
    expect(rowCount()).toBe(65);
    await choose('SVA');
    expect(rowCount()).toBe(QUEUE_PAGE_SIZE);
    expect(screen.getByRole('button', { name: 'Show more (15 remaining)' })).toBeOnTheScreen();
  });

  it('new codes add an option; a chosen code that leaves the data falls back to All (AC3, R2-AC2)', async () => {
    const onAssociationChange = jest.fn();
    const { rerender } = await render(<BatchQueue {...props({ vendors: ASSOC, onAssociationChange })} />);
    await choose('SVA');
    expect(onAssociationChange).toHaveBeenLastCalledWith('SVA');
    const added = [{ ...ASSOC[0], id: 'CEB-VND-2026-0999', associationCode: 'NEW' }, ...ASSOC];
    await rerender(<BatchQueue {...props({ vendors: added, onAssociationChange })} />);
    await open();
    expect(option('NEW')).toHaveTextContent('NEW (1)TVA NAME');
    expect(option('SVA')).toBeChecked();
    await close();
    // Both SVA vendors moved to another association.
    const moved = added.map((v) => (v.associationCode === 'SVA' ? { ...v, associationCode: 'MVA' } : v));
    await rerender(<BatchQueue {...props({ vendors: moved, onAssociationChange })} />);
    expectChosen('All associations');
    await open();
    expect(screen.queryByTestId('association-filter-option-SVA')).toBeNull();
    await close();
    expect(rowCount()).toBe(9);
    expect(onAssociationChange).toHaveBeenLastCalledWith('all');
  });

  it('the fallback to All also returns to the first page (R2-AC2, review defect 2)', async () => {
    // 60 TVA + 120 SVA (synthetic). Page through TVA, then every TVA vendor moves to SVA.
    const many = vendors(180).map((v, i) => ({ ...v, associationCode: i < 60 ? 'TVA' : 'SVA' }));
    const { rerender } = await render(<BatchQueue {...props({ vendors: many })} />);
    await choose('TVA');
    await fireEvent.press(screen.getByRole('button', { name: 'Show more (10 remaining)' }));
    expect(rowCount()).toBe(60);
    const moved = many.map((v) => ({ ...v, associationCode: 'SVA' }));
    await rerender(<BatchQueue {...props({ vendors: moved })} />);
    expectChosen('All associations');
    expect(rowCount()).toBe(QUEUE_PAGE_SIZE);
    expect(screen.getByRole('button', { name: 'Show more (130 remaining)' })).toBeOnTheScreen();
  });

  it('reports the filter to the parent, and resets it to All on unmount', async () => {
    const onAssociationChange = jest.fn();
    const { unmount } = await render(<BatchQueue {...props({ vendors: ASSOC, onAssociationChange })} />);
    await choose('MVA');
    expect(onAssociationChange).toHaveBeenLastCalledWith('MVA');
    await unmount();
    expect(onAssociationChange).toHaveBeenLastCalledWith('all');
  });

  it('an open editor survives switching to a filter that hides its row and back (AC13)', async () => {
    await render(<BatchQueue {...props({ vendors: ASSOC, editingId: ASSOC[1].id })} />);
    expect(screen.getByText('Editor for Ben Pearlmore')).toBeOnTheScreen();
    await choose('TVA');
    expect(screen.queryByText('Editor for Ben Pearlmore')).toBeNull();
    await choose('SVA');
    expect(screen.getByText('Editor for Ben Pearlmore')).toBeOnTheScreen();
  });

  it('is not rendered while loading, on error, or for an empty queue (AC17)', async () => {
    const { rerender } = await render(<BatchQueue {...props({ vendors: undefined, isLoading: true })} />);
    expect(screen.queryByTestId('association-filter')).toBeNull();
    await rerender(<BatchQueue {...props({ vendors: ASSOC, error: 'The vendor list could not be loaded.' })} />);
    expect(screen.queryByTestId('association-filter')).toBeNull();
    await rerender(<BatchQueue {...props({ vendors: [] })} />);
    expect(screen.getByTestId('queue-empty')).toBeOnTheScreen();
    expect(screen.queryByTestId('association-filter')).toBeNull();
    await rerender(<BatchQueue {...props({ vendors: ASSOC })} />);
    expect(filter()).toBeOnTheScreen();
  });

  it('sits in the top header row, right of the title block, not in the buttons + Search row (Revision 3)', async () => {
    await render(<BatchQueue {...props({ vendors: ASSOC, windowWidth: 1440 })} />);
    const top = screen.getByTestId('queue-header-top');
    const actions = screen.getByTestId('queue-header-actions');
    expect(top).toContainElement(filter());
    expect(top).toContainElement(screen.getByTestId('queue-subtitle'));
    expect(actions).not.toContainElement(filter());
    for (const id of ['print-selected', 'add-vendor', 'queue-search']) {
      expect(actions).toContainElement(screen.getByTestId(id));
      expect(top).not.toContainElement(screen.getByTestId(id));
    }
    // Title block first, filter last: the filter is the right-hand item of a space-between row.
    const root = filter().parent;
    expect(top.children[top.children.length - 1]).toBe(root);
    expect(StyleSheet.flatten(top.props.style)).toMatchObject({ flexDirection: 'row', justifyContent: 'space-between' });
    expect(StyleSheet.flatten(root?.props.style)).toMatchObject({ flexBasis: 360, maxWidth: 360 });
    // Search fills the rest of the second row.
    expect(StyleSheet.flatten(screen.getByTestId('queue-search').parent?.props.style)).toMatchObject({ flexGrow: 1 });
    // Still in the sticky header.
    expect(screen.getByTestId('queue-sticky-header')).toContainElement(top);
  });

  it('on narrow screens takes its own full-width line under the title, above the buttons (R2-AC3, Revision 3)', async () => {
    const { rerender } = await render(<BatchQueue {...props({ vendors: ASSOC, windowWidth: 360 })} />);
    const top = () => screen.getByTestId('queue-header-top');
    expect(StyleSheet.flatten(top().props.style)).toMatchObject({ flexDirection: 'column', alignItems: 'stretch' });
    expect(StyleSheet.flatten(filter().parent?.props.style)).toMatchObject({ width: '100%' });
    expect(top()).toContainElement(filter());
    expect(screen.getByTestId('queue-header-actions')).not.toContainElement(filter());
    await rerender(<BatchQueue {...props({ vendors: ASSOC, windowWidth: 1440 })} />);
    expect(StyleSheet.flatten(top().props.style)).toMatchObject({ flexDirection: 'row' });
    expect(StyleSheet.flatten(filter().parent?.props.style)).toMatchObject({ maxWidth: 360 });
  });

  it('with 22 associations, the menu lists all of them in a height-capped list that scrolls (R2-AC1)', async () => {
    // 22 synthetic codes (AS01…AS22), one vendor each, plus a second AS07 vendor. No real data.
    const codes = Array.from({ length: 22 }, (_, i) => `AS${String(i + 1).padStart(2, '0')}`);
    const many = vendors(23).map((v, i) => ({
      ...v,
      associationCode: i < 22 ? codes[21 - i] : 'as07 ',
      associationName: `Synthetic Association ${i < 22 ? 22 - i : 7}`,
    }));
    await render(<BatchQueue {...props({ vendors: many })} />);
    await open();
    const names = optionNames();
    expect(names).toHaveLength(23);
    expect(names[0]).toBe('All associations (23)');
    expect(names.slice(1).map((n) => n.split(' ')[0])).toEqual(codes);
    expect(names[7]).toBe('AS07 (2), Synthetic Association 7');
    // Every option sits inside the scroll view, whose height is capped below 23 rows.
    const scroll = screen.getByTestId('association-filter-scroll');
    for (const r of screen.getAllByRole('radio')) expect(scroll).toContainElement(r);
    const { maxHeight } = StyleSheet.flatten(scroll.props.style) as { maxHeight: number };
    expect(maxHeight).toBeLessThan(23 * 48);
    expect(maxHeight).toBeGreaterThan(0);
    await fireEvent.press(option('AS22'));
    expectChosen('AS22');
    expect(rowCount()).toBe(1);
  });
});

/** WCAG 2 contrast ratio of two `#RRGGBB` colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('vendor-deactivate (AC1-AC3, AC7)', () => {
  const list = () => {
    const vs = vendors(4);
    vs[1] = { ...vs[1], status: 'revoked', fullName: 'Vendor Two With A Very Long Full Name That Must Wrap Not Truncate' };
    return vs;
  };
  const rowStyle = (id: string) => StyleSheet.flatten(screen.getByTestId(`queue-row-${id}`).props.style) ?? {};
  const ID1 = 'CEB-VND-2026-0001';
  const ID2 = 'CEB-VND-2026-0002';

  it('the deactivated row is light red rgb(255, 218, 214) with dark red text in both themes, at least 4.5:1 (AC12)', () => {
    for (const palette of [Colors.light, Colors.dark]) {
      expect(palette.deactivatedRow).toBe('#FFDAD6');
      expect(palette.deactivatedRowPressed).toBe('#FFC4BD');
      expect(palette.onDeactivatedRow).toBe('#93000A');
      expect(contrast(palette.deactivatedRow, palette.onDeactivatedRow)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(palette.deactivatedRowPressed, palette.onDeactivatedRow)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each([
    ['light', Colors.light, '#FFDAD6'],
    ['dark', Colors.dark, '#93000A'],
  ] as const)('%s theme: every text colour in the deactivated editor is at least 4.5:1 on it (AC10)', (_, palette, editor) => {
    expect(palette.deactivatedEditor).toBe(editor);
    // Labels, headings, helper / warning / error text and the text button sit on the editor background.
    for (const role of ['onSurface', 'onSurfaceVariant', 'primary', 'error', 'warning'] as const) {
      expect([role, contrast(palette.deactivatedEditor, palette[role]) >= 4.5]).toEqual([role, true]);
    }
  });

  it.each([1024, 375])('no ID column at %i px; long names wrap without a line limit (AC1)', async (windowWidth) => {
    await render(<BatchQueue {...props({ vendors: list(), windowWidth })} />);
    expect(screen.queryByText('ID & QR')).toBeNull();
    expect(screen.queryByText(ID1)).toBeNull();
    const name = screen.getByTestId(`queue-name-${ID2}`);
    expect(name).toHaveTextContent('Vendor Two With A Very Long Full Name That Must Wrap Not Truncate');
    expect(name.props.numberOfLines).toBeUndefined();
  });

  it.each([1024, 375])('at %i px, Deactivate replaces the Edit toggle only on checked, active rows and reports the ID (AC2, AC11)', async (windowWidth) => {
    const onDeactivate = jest.fn();
    await render(<BatchQueue {...props({ vendors: list(), selectedIds: new Set([ID1, ID2]), onDeactivate, windowWidth })} />);
    expect(screen.getByTestId(`deactivate-${ID1}`)).toBeOnTheScreen();
    expect(screen.queryByTestId(`edit-toggle-${ID1}`)).toBeNull(); // checked + active: Deactivate in place of Edit
    expect(screen.queryByTestId(`deactivate-${ID2}`)).toBeNull(); // checked but deactivated
    expect(screen.queryByTestId(`edit-toggle-${ID2}`)).toBeNull(); // deactivated: no Edit (Amendment E)
    expect(screen.queryByTestId('deactivate-CEB-VND-2026-0003')).toBeNull(); // active but unchecked
    expect(screen.getByTestId('edit-toggle-CEB-VND-2026-0003')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Deactivate Vendor 1' }));
    expect(onDeactivate).toHaveBeenCalledWith(ID1);
  });

  it.each([1024, 375])(
    'at %i px, a deactivated row has no Edit toggle; checked, it shows an orange check-icon Restore (AC15)',
    async (windowWidth) => {
      const onRestore = jest.fn();
      const { rerender } = await render(<BatchQueue {...props({ vendors: list(), onRestore, windowWidth })} />);
      // Unchecked deactivated row: no action at all.
      expect(screen.queryByTestId(`edit-toggle-${ID2}`)).toBeNull();
      expect(screen.queryByTestId(`restore-${ID2}`)).toBeNull();
      expect(screen.getByTestId(`edit-toggle-${ID1}`)).toBeOnTheScreen();

      await rerender(<BatchQueue {...props({ vendors: list(), onRestore, windowWidth, selectedIds: new Set([ID1, ID2]) })} />);
      const restore = screen.getByRole('button', { name: `Restore ${list()[1].fullName}` });
      expect(restore).toHaveProp('testID', `restore-${ID2}`);
      expect(screen.queryByTestId(`edit-toggle-${ID2}`)).toBeNull();
      expect(screen.queryByTestId(`restore-${ID1}`)).toBeNull(); // active rows never show Restore
      // The tonal Button's orange (the former "Restore vendor"), a 32 px square.
      expect(restore).toHaveStyle({ backgroundColor: Colors.light.secondaryContainer, width: 32, height: 32 });
      await fireEvent.press(restore);
      expect(onRestore).toHaveBeenCalledWith(ID2);
    },
  );

  it('the Restore icon reaches at least 3:1 on its orange in both themes (AC15)', () => {
    for (const palette of [Colors.light, Colors.dark]) {
      expect(contrast(palette.secondaryContainer, palette.onSecondaryContainer)).toBeGreaterThanOrEqual(3);
    }
  });

  it('a deactivated row is medium red with white text and a "Deactivated" label; previewed stays visible (AC3)', async () => {
    const { rerender } = await render(<BatchQueue {...props({ vendors: list() })} />);
    expect(rowStyle(ID2).backgroundColor).toBe(Colors.light.deactivatedRow);
    expect(rowStyle(ID1).backgroundColor).not.toBe(Colors.light.deactivatedRow);
    expect(screen.getByTestId(`deactivated-label-${ID2}`)).toHaveTextContent(DEACTIVATED_LABEL);
    expect(screen.queryByTestId(`deactivated-label-${ID1}`)).toBeNull();
    expect(StyleSheet.flatten(screen.getByTestId(`queue-name-${ID2}`).props.style).color).toBe(Colors.light.onDeactivatedRow);

    await rerender(<BatchQueue {...props({ vendors: list(), previewId: ID2 })} />);
    expect(rowStyle(ID2).backgroundColor).toBe(Colors.light.deactivatedRow); // previewed keeps the base red; the white bar marks it
    expect(String(rowStyle(ID2).boxShadow)).toContain(Colors.light.onDeactivatedRow);
  });

  it('Print Selected skips selected deactivated vendors, with a note (AC7)', async () => {
    await render(<BatchQueue {...props({ vendors: list(), selectedIds: new Set([ID1, ID2]) })} />);
    expect(screen.getByTestId('print-selected')).toHaveTextContent('Print Selected (1)');
    expect(screen.getByTestId('deactivated-skipped')).toHaveTextContent(deactivatedSkippedText(1));
    expect(deactivatedSkippedText(2)).toBe("2 selected vendors are deactivated and won't be printed.");
  });
});
