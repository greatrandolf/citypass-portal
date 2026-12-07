import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';
import { authService } from '@/services';

import { TEST_OFFICER, TEST_OFFICER_PASSWORD } from '../../../../../jest/fakes';
import { AppProviders } from '../../../../../jest/providers';
import { VendorRegistrationScreen } from '..';

// Window width per test (the breakpoint hook reads it).
let mockWidth = 1440;
jest.mock('@packages/responsive', () => {
  const actual = jest.requireActual('@packages/responsive');
  return { ...actual, useBreakpoint: () => actual.getBreakpoints(mockWidth) };
});
jest.useFakeTimers({ now: new Date(2026, 10, 25, 10), advanceTimers: true });

beforeAll(async () => {
  await authService.signIn(TEST_OFFICER.email, TEST_OFFICER_PASSWORD);
});
afterEach(() => jest.restoreAllMocks());

async function renderAt(width: number) {
  mockWidth = width;
  await render(
    <AppProviders>
      <VendorRegistrationScreen />
    </AppProviders>,
  );
  await waitFor(() => expect(screen.getAllByText('Alpha Testvendor').length).toBeGreaterThan(0));
}

const stickyHeaderStyle = () => StyleSheet.flatten(screen.getByTestId('queue-sticky-header').props.style) ?? {};
const previewStyle = () => StyleSheet.flatten(screen.getByTestId('preview-column').props.style) ?? {};

/** Document order of two test IDs in the rendered tree. */
function comesBefore(a: string, b: string): boolean {
  const ids = (JSON.stringify(screen.toJSON()).match(/"testID":"(preview-column|queue-count)"/g) ?? []).map((m) => m.slice(10, -1));
  return ids.indexOf(a) < ids.indexOf(b);
}

describe('Vendor registration layout (VE6, VE7)', () => {
  it('≥ 1200 px on web: queue left, sticky preview right, capped to the viewport so it scrolls inside', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await renderAt(1440);
    expect(comesBefore('queue-count', 'preview-column')).toBe(true);
    expect(previewStyle()).toMatchObject({ position: 'sticky', alignSelf: 'flex-start', overflowY: 'auto', flex: 2 });
    expect(previewStyle().top).toBe(Spacing.xs);
    // Once the scroll viewport (which starts below the top bar) is measured, the panel is capped to it.
    await fireEvent(screen.getByTestId('registration-scroll'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 1184, height: 800 } },
    });
    expect(previewStyle().maxHeight).toBe(800 - Spacing.sm);
    // The queue header is pinned too, in the left column (QS1).
    expect(stickyHeaderStyle()).toMatchObject({ position: 'sticky', top: 0 });
    expect(screen.getByTestId('queue-head-row')).toBeOnTheScreen();
  });

  it('native at ≥ 1200 px: two columns but not sticky', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await renderAt(1440);
    expect(previewStyle().position).toBeUndefined();
    expect(previewStyle().flex).toBe(2);
    expect(stickyHeaderStyle().position).toBeUndefined();
  });

  it('below 1200 px: preview above the queue, not sticky', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await renderAt(1024);
    expect(comesBefore('preview-column', 'queue-count')).toBe(true);
    expect(previewStyle().position).toBeUndefined();
    // The queue header (with the column header row) still sticks (QS1).
    expect(stickyHeaderStyle()).toMatchObject({ position: 'sticky', top: 0 });
    expect(screen.getByTestId('queue-head-row')).toBeOnTheScreen();
  });

  it('375 px: the Add vendor dialog is full-screen with a one-column form', async () => {
    await renderAt(375);
    await fireEvent.press(screen.getByTestId('add-vendor'));
    const panel = await screen.findByTestId('add-vendor-dialog');
    expect(StyleSheet.flatten(panel.props.style)).toMatchObject({ flex: 1, borderRadius: 0 });
    const field = within(panel).getByTestId('input-business-type');
    expect(field).toBeOnTheScreen();
    expect(within(panel).getByRole('button', { name: 'Generate QR & Issue ID' })).toBeOnTheScreen();
  });
});

// vendor-dialog-preview: the Add dialog's width and where its card preview goes (VD1–VD5).
describe('Add vendor dialog layout with the card preview (VD1–VD5, VD29)', () => {
  const dialogStyle = () => StyleSheet.flatten(screen.getByTestId('add-vendor-dialog').props.style) ?? {};
  const styleOf = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style) ?? {};

  /** Document order of two test IDs anywhere in the rendered tree. */
  function before(a: string, b: string): boolean {
    const ids = (JSON.stringify(screen.toJSON()).match(/"testID":"[^"]+"/g) ?? []).map((m) => m.slice(10, -1));
    return ids.indexOf(a) !== -1 && ids.indexOf(b) !== -1 && ids.indexOf(a) < ids.indexOf(b);
  }

  /** The style of the form field wrapping `testID` (the nearest ancestor sized as a full or half column). */
  function fieldStyle(testID: string) {
    let node: ReturnType<typeof screen.getByTestId> | null = screen.getByTestId(testID);
    while (node) {
      const style = StyleSheet.flatten(node.props.style) ?? {};
      if (style.width === '100%' || style.flexBasis === '45%') return style;
      node = node.parent;
    }
    throw new Error(`No field wrapper around ${testID}`);
  }

  async function openAt(width: number) {
    await renderAt(width);
    await fireEvent.press(screen.getByTestId('add-vendor'));
    return within(await screen.findByTestId('add-vendor-dialog'));
  }

  it('1440 px: 1200 px wide, preview in a 480 px pane beside a two-column form (VD1, user-widened)', async () => {
    const dlg = await openAt(1440);
    expect(dialogStyle()).toMatchObject({ maxWidth: 1200, width: '100%', borderRadius: 16 });
    const aside = dlg.getByTestId('add-vendor-dialog-aside');
    expect(StyleSheet.flatten(aside.props.style)).toMatchObject({ width: 480, borderLeftWidth: 1, flexGrow: 0, flexShrink: 0 });
    expect(within(aside).getByTestId('add-preview-panel')).toBeOnTheScreen();
    // The card scales to the pane (fills it, capped at 420 px), so it never overflows or clips.
    expect(StyleSheet.flatten(within(aside).getByTestId('add-preview-front').props.style)).toMatchObject({ width: '100%', maxWidth: 420 });
    // The preview is not in the scrolling form body, so the form scrolls without moving it (VD3).
    expect(within(dlg.getByTestId('add-vendor-dialog-body')).queryByTestId('add-preview-panel')).toBeNull();
    expect(dlg.queryByTestId('add-preview-stacked')).toBeNull();
    expect(fieldStyle('input-business-type')).toMatchObject({ flexBasis: '45%' });
    // Tab order: the form first, then the preview pane (VD29).
    expect(before('input-name', 'add-preview-flip')).toBe(true);
  });

  it('1024 px: the preview pane is 400 px (VD2, user-widened)', async () => {
    const dlg = await openAt(1024);
    expect(dialogStyle()).toMatchObject({ maxWidth: 1200, width: '100%' });
    expect(StyleSheet.flatten(dlg.getByTestId('add-vendor-dialog-aside').props.style)).toMatchObject({ width: 400, flexGrow: 0 });
    expect(fieldStyle('input-business-type')).toMatchObject({ flexBasis: '45%' });
  });

  it('800 px: a centered 760 px panel with the preview stacked above the form, at most 360 px (VD4)', async () => {
    const dlg = await openAt(800);
    expect(dialogStyle()).toMatchObject({ maxWidth: 760, borderRadius: 16 });
    expect(dlg.queryByTestId('add-vendor-dialog-aside')).toBeNull();
    const stacked = dlg.getByTestId('add-preview-stacked');
    expect(within(stacked).getByTestId('add-preview-panel')).toBeOnTheScreen();
    expect(styleOf('add-preview-stacked')).toMatchObject({ maxWidth: 360, alignSelf: 'center', width: '100%' });
    expect(before('add-preview-panel', 'input-name')).toBe(true);
    expect(fieldStyle('input-business-type')).toMatchObject({ flexBasis: '45%' });
  });

  it.each([375, 320])('%i px: full screen, preview stacked full width at the top, one-column form (VD5)', async (width) => {
    const dlg = await openAt(width);
    expect(dialogStyle()).toMatchObject({ flex: 1, borderRadius: 0, maxWidth: '100%' });
    expect(dlg.queryByTestId('add-vendor-dialog-aside')).toBeNull();
    expect(styleOf('add-preview-stacked')).toEqual({ width: '100%' });
    expect(before('add-preview-panel', 'input-name')).toBe(true);
    expect(fieldStyle('input-business-type')).toMatchObject({ width: '100%' });
    expect(fieldStyle('input-birth-date')).toMatchObject({ width: '100%' });
    expect(dlg.getByRole('button', { name: 'Show back of card' })).toBeOnTheScreen();
    expect(dlg.getByRole('button', { name: 'Generate QR & Issue ID' })).toBeOnTheScreen();
  });
});
