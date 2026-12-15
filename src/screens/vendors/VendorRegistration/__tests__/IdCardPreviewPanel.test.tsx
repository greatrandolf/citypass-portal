import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { getAnimatedStyle as getAnimatedStyleUntyped } from 'react-native-reanimated';
import { StyleSheet } from 'react-native';

import { FLIP_DURATION_MS, IdCardPreviewPanel, type IdCardPreviewPanelProps } from '../IdCardPreviewPanel';
import { FLIP_BUTTON_INSET } from '../IdCardPreviewPanel/styles';
import { Colors } from '@/constants/theme';

// Reduced-motion switch for AC4; everything else is the real Reanimated (JS implementation in Jest).
let mockReduceMotion = false;
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: () => mockReduceMotion,
}));

const data = {
  vendorId: 'CEB-VND-2026-0418',
  fullName: 'Alpha Testvendor',
  associationName: 'TEST VENDORS ASSOCIATION',
  associationCode: 'TVA',
  businessType: 'Dry goods',
  expiryDate: '2027-11-24',
  photoUri: null,
  qrToken: null,
  emergencyContactName: null,
  emergencyContactAddress: null,
  emergencyContactNumber: null,
};

const renderPanel = (over: Partial<IdCardPreviewPanelProps> = {}) => {
  const props: IdCardPreviewPanelProps = {
    data,
    status: 'active',
    isDraft: false,
    onPrint: jest.fn(),
    isPrinting: false,
    onOpenPass: jest.fn(),
    ...over,
  };
  return render(<IdCardPreviewPanel {...props} />).then(() => props);
};

describe('IdCardPreviewPanel header actions (AC1, AC2)', () => {
  it('puts both icon actions in the header, beside the title, and none below the card', async () => {
    await renderPanel();
    const actions = screen.getByTestId('id-card-preview-actions');
    const header = actions.parent;
    expect(header).toHaveStyle({ flexDirection: 'row', justifyContent: 'space-between' });
    expect(header).toContainElement(screen.getByRole('header', { name: 'Printable ID Card Preview' }));
    expect(within(actions).getByRole('button', { name: 'Print ID Card' })).toBeOnTheScreen();
    expect(within(actions).getByRole('link', { name: 'Open Full Pass View' })).toBeOnTheScreen();
    // Only the two header actions exist in the panel, plus the floating flip button.
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual([
      'Print ID Card',
      'Show back of card',
    ]);
    expect(screen.getAllByRole('link')).toHaveLength(1);
    // Icon-only: the old text labels are gone.
    expect(screen.queryByText('Print ID Card')).toBeNull();
    expect(screen.queryByText('Full Pass View')).toBeNull();
  });

  it('labels the print size as 100 x 150 mm (id-card-4x6 Revision 2)', async () => {
    await renderPanel();
    expect(screen.getByText('100 × 150 mm • 300 DPI')).toBeOnTheScreen();
    expect(screen.queryByText(/4 × 6 in|CR80/)).toBeNull();
  });

  it('prints and opens the pass', async () => {
    const props = await renderPanel();
    await fireEvent.press(screen.getByRole('button', { name: 'Print ID Card' }));
    expect(props.onPrint).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('link', { name: 'Open Full Pass View' }));
    expect(props.onOpenPass).toHaveBeenCalledTimes(1);
  });

  it('shows the print loading state', async () => {
    await renderPanel({ isPrinting: true });
    const busy = screen.getByRole('button', { name: 'Preparing print…' });
    expect(busy).toBeBusy();
    expect(busy).toBeDisabled();
  });

  it('disables Full Pass View for a draft with a hint', async () => {
    const props = await renderPanel({ isDraft: true, status: null });
    const link = screen.getByRole('link', { name: 'Open Full Pass View' });
    expect(link).toBeDisabled();
    expect(link).toHaveProp('accessibilityHint', 'Issue the ID first');
    await fireEvent.press(link);
    expect(props.onOpenPass).not.toHaveBeenCalled();
    expect(screen.getByTestId('card-status')).toHaveTextContent('No expiry');
  });
});

describe('IdCardPreviewPanel deactivated badge (vendor-deactivate D1)', () => {
  it('shows a "Deactivated" error badge for a revoked vendor instead of the expiry badge', async () => {
    await renderPanel({ status: 'active', revoked: true });
    const badge = screen.getByTestId('card-status');
    expect(badge).toHaveTextContent('Deactivated');
    await screen.rerender(<IdCardPreviewPanel data={data} status="pending-ci" revoked isDraft={false} isPrinting={false} />);
    expect(screen.getByTestId('card-status')).toHaveTextContent('Deactivated', { exact: true });
    expect(badge).not.toHaveTextContent('Active');
    expect(badge).toHaveStyle({ backgroundColor: Colors.light.errorContainer });
  });

  it.each([
    ['active', 'Active', Colors.light.successContainer],
    // ci-pending-status AC21: an active expiry without an on-site verification.
    ['pending-ci', 'Pending CI', Colors.light.warningContainer],
    ['expiring-soon', 'Expiring Soon', Colors.light.warningContainer],
    ['expired', 'Expired', Colors.light.errorContainer],
  ] as const)('keeps the %s expiry badge for an active vendor', async (status, label, bg) => {
    await renderPanel({ status, revoked: false });
    const badge = screen.getByTestId('card-status');
    expect(badge).toHaveTextContent(label);
    expect(badge).toHaveStyle({ backgroundColor: bg });
  });
});

const all = { includeHiddenElements: true } as const;
/** The animated wrapper (face) around a card side. */
const face = (testID: 'id-card-front' | 'id-card-back') => screen.getByTestId(testID, all).parent!;
/**
 * A face's current animated style. Reanimated updates animated styles off the React render, so
 * `toHaveStyle` / `toBeVisible` only see the initial values; read the live ones instead.
 */
type FaceAnimatedStyle = { opacity: number; transform: Record<string, string | number>[] };
// TypeScript resolves Reanimated's web stub (no args, returns void); Jest runs the native jestUtils one.
const getAnimatedStyle = getAnimatedStyleUntyped as unknown as (component: object) => FaceAnimatedStyle;
const animated = (testID: 'id-card-front' | 'id-card-back') => getAnimatedStyle(face(testID));
const rotateY = (testID: 'id-card-front' | 'id-card-back') =>
  parseFloat(String(animated(testID).transform.find((t) => 'rotateY' in t)!.rotateY));
const opacity = (testID: 'id-card-front' | 'id-card-back') => animated(testID).opacity;
const finishFlip = () => act(() => void jest.advanceTimersByTime(FLIP_DURATION_MS + 50));
const FLIP_LABEL = { Back: 'Show back of card', Front: 'Show front of card' } as const;
/** Turns the card to `name` with the floating flip button (it toggles, so only valid from the other side). */
const pressSide = (name: 'Front' | 'Back') => fireEvent.press(screen.getByRole('button', { name: FLIP_LABEL[name] }));

describe('IdCardPreviewPanel floating flip button (AC1, Amendment A)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockReduceMotion = false;
  });
  afterEach(() => jest.useRealTimers());

  it('defaults to the front and switches to the back and again', async () => {
    const props = await renderPanel();
    // The Front / Back segmented control is gone.
    expect(screen.queryByTestId('id-card-side')).toBeNull();
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(screen.queryByRole('radiogroup')).toBeNull();
    const flipButton = screen.getByTestId('id-card-flip');
    expect(flipButton).toHaveProp('accessibilityLabel', 'Show back of card');
    expect(flipButton).toHaveProp('accessibilityHint', 'Showing front');
    expect(screen.getByTestId('id-card-front')).toBeOnTheScreen();
    expect(screen.queryByTestId('id-card-back')).toBeNull();

    await pressSide('Back');
    await finishFlip();
    expect(flipButton).toHaveProp('accessibilityLabel', 'Show front of card');
    expect(flipButton).toHaveProp('accessibilityHint', 'Showing back');
    expect(screen.getByTestId('id-card-back')).toBeOnTheScreen();
    expect(screen.queryByTestId('id-card-front')).toBeNull();
    expect(screen.getByText('ID Terms of Use')).toBeOnTheScreen();
    expect(screen.getByTestId('id-card-back-term-1')).toHaveTextContent(/Test Vendors Association \(TVA\)\.$/);
    // Print is the same action on either side (it always prints both).
    await fireEvent.press(screen.getByRole('button', { name: 'Print ID Card' }));
    expect(props.onPrint).toHaveBeenCalledTimes(1);

    await pressSide('Front');
    await finishFlip();
    expect(screen.getByTestId('id-card-front')).toBeOnTheScreen();
    expect(flipButton).toHaveProp('accessibilityLabel', 'Show back of card');
  });

  it('sits inside the card top-right corner, outside the rotating faces (Bug 3)', async () => {
    await renderPanel();
    const flipButton = screen.getByTestId('id-card-flip');
    const sides = screen.getByTestId('id-card-sides');
    // A sibling of the card stack (not inside a face), so it never rotates or clips with the card.
    expect(flipButton.parent).toBe(sides.parent);
    expect(sides).not.toContainElement(flipButton);
    // Floating, anchored to the card's box (the card's own width cap and centring).
    expect(StyleSheet.flatten(sides.parent?.props.style)).toMatchObject({
      position: 'relative',
      maxWidth: 420,
      alignSelf: 'center',
    });
    const style = StyleSheet.flatten(flipButton.props.style);
    // Inside the card's top-right corner: inset from the right edge and below the top edge.
    expect(style).toMatchObject({
      position: 'absolute',
      right: FLIP_BUTTON_INSET / 4,
      top: FLIP_BUTTON_INSET - 44,
    });
    expect(style.alignSelf).toBeUndefined();
    expect(flipButton).toHaveStyle({
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: 'rgba(0, 0, 0, 0.45)',
      borderWidth: 1,
    });
    // Hover darkens it (web); pressed uses the same style.
    await fireEvent(flipButton, 'hoverIn');
    expect(flipButton).toHaveStyle({ backgroundColor: 'rgba(0, 0, 0, 0.62)' });
    await fireEvent(flipButton, 'hoverOut');
    expect(flipButton).toHaveStyle({ backgroundColor: 'rgba(0, 0, 0, 0.45)' });
  });

  it('keeps the card click-to-flip for pointers without exposing the card as a control', async () => {
    await renderPanel();
    const sides = screen.getByTestId('id-card-sides');
    expect(sides).toHaveProp('accessible', false);
    expect(sides).toHaveProp('focusable', false);
    expect(sides).not.toHaveProp('accessibilityRole', 'button');
    // The flip button is the only flip control for assistive tech.
    expect(screen.getAllByRole('button', { name: /of card$/ })).toHaveLength(1);
    // The visible face's content is readable again (not swallowed by a button label).
    expect(screen.getByText('Alpha Testvendor', { exact: false })).toBeOnTheScreen();

    await fireEvent.press(sides);
    await finishFlip();
    expect(screen.getByTestId('id-card-back')).toBeOnTheScreen();
    expect(screen.getByTestId('id-card-flip')).toHaveProp('accessibilityLabel', 'Show front of card');
    await fireEvent.press(sides);
    await finishFlip();
    expect(screen.getByTestId('id-card-front')).toBeOnTheScreen();
  });

  // Regression: the back was shorter than the front (458 vs 545 px), so the panel jumped on toggle.
  it('renders the back at the front\'s height and keeps the hidden side laid out but inert', async () => {
    await renderPanel();
    // The inactive side is hidden from assistive tech, so default queries skip it.
    const layout = (width: number, height: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height } } });
    await fireEvent(screen.getByTestId('id-card-front'), 'layout', layout(395, 545));
    expect(screen.getByTestId('id-card-back', all)).toHaveStyle({ minHeight: 545 });
    expect(opacity('id-card-back')).toBe(0);

    await pressSide('Back');
    await finishFlip();
    expect(opacity('id-card-back')).toBe(1);
    // The front stays mounted (so it keeps reporting its height) and follows width changes.
    const front = screen.getByTestId('id-card-front', all);
    expect(opacity('id-card-front')).toBe(0);
    await fireEvent(front, 'layout', layout(300, 470));
    expect(screen.getByTestId('id-card-back')).toHaveStyle({ minHeight: 470 });
    // The hidden side overlays the active one and is hidden from assistive tech and touches.
    const hiddenFace = front.parent!;
    expect(hiddenFace).toHaveStyle({ position: 'absolute', top: 0, left: 0, right: 0 });
    expect(hiddenFace).not.toHaveStyle({ minHeight: expect.anything() });
    expect(hiddenFace).toHaveProp('aria-hidden', true);
    expect(hiddenFace).toHaveProp('importantForAccessibility', 'no-hide-descendants');
    expect(hiddenFace).toHaveProp('pointerEvents', 'none');
  });
});

describe('IdCardPreviewPanel flip animation (AC1-AC5)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockReduceMotion = false;
  });
  afterEach(() => jest.useRealTimers());


  it('turns the card over around the Y axis with perspective, showing one face at a time', async () => {
    await renderPanel();
    // At rest on the front: front unrotated and shown, back turned away and transparent.
    expect(face('id-card-front')).toHaveStyle({ backfaceVisibility: 'hidden' });
    expect(face('id-card-back')).toHaveStyle({ backfaceVisibility: 'hidden' });
    expect(opacity('id-card-front')).toBe(1);
    expect(opacity('id-card-back')).toBe(0);
    expect(animated('id-card-front').transform).toEqual([{ perspective: 1200 }, { rotateY: '0deg' }]);
    expect(rotateY('id-card-back')).toBe(-180);

    await pressSide('Back');
    // First quarter of the turn: still the front, partly rotated; the back is not drawn yet.
    await act(() => void jest.advanceTimersByTime(FLIP_DURATION_MS * 0.25));
    const early = rotateY('id-card-front');
    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(90);
    expect(opacity('id-card-front')).toBe(1);
    expect(opacity('id-card-back')).toBe(0);
    // Past the edge-on midpoint: only the back is drawn, coming round to face the viewer.
    await act(() => void jest.advanceTimersByTime(FLIP_DURATION_MS * 0.5));
    expect(rotateY('id-card-front')).toBeGreaterThan(90);
    expect(opacity('id-card-front')).toBe(0);
    expect(opacity('id-card-back')).toBe(1);
    // At rest on the back: no residual rotation, so its text is not mirrored.
    await finishFlip();
    expect(rotateY('id-card-back')).toBe(0);
    expect(rotateY('id-card-front')).toBe(180);

    await pressSide('Front');
    await act(() => void jest.advanceTimersByTime(FLIP_DURATION_MS * 0.25));
    expect(rotateY('id-card-front')).toBeGreaterThan(90);
    expect(rotateY('id-card-front')).toBeLessThan(180);
    await finishFlip();
    expect(rotateY('id-card-front')).toBe(0);
    expect(opacity('id-card-front')).toBe(1);
    expect(opacity('id-card-back')).toBe(0);
  });

  it('flips with the floating button and with a card press, both driving the same animation (AC2)', async () => {
    await renderPanel();
    await pressSide('Back');
    await finishFlip();
    expect(opacity('id-card-back')).toBe(1);
    expect(opacity('id-card-front')).toBe(0);
    expect(rotateY('id-card-front')).toBe(180);

    await fireEvent.press(screen.getByTestId('id-card-sides'));
    await finishFlip();
    expect(opacity('id-card-front')).toBe(1);
    expect(opacity('id-card-back')).toBe(0);
    expect(rotateY('id-card-front')).toBe(0);
  });

  it('hides the turned-away face from assistive tech and touches on either side (AC5)', async () => {
    await renderPanel();
    expect(face('id-card-back')).toHaveProp('aria-hidden', true);
    expect(face('id-card-back')).toHaveProp('importantForAccessibility', 'no-hide-descendants');
    expect(face('id-card-back')).toHaveProp('pointerEvents', 'none');
    expect(face('id-card-front')).toHaveProp('aria-hidden', false);
    await pressSide('Back');
    expect(face('id-card-front')).toHaveProp('aria-hidden', true);
    expect(face('id-card-front')).toHaveProp('pointerEvents', 'none');
    expect(face('id-card-back')).toHaveProp('aria-hidden', false);
    expect(face('id-card-back')).toHaveProp('importantForAccessibility', 'auto');
  });

  it('switches instantly with reduced motion on (AC4)', async () => {
    mockReduceMotion = true;
    await renderPanel();
    // A single frame: style updates land on the next frame, with no tween in between.
    const oneFrame = () => act(() => void jest.advanceTimersByTime(16));
    await pressSide('Back');
    await oneFrame();
    expect(rotateY('id-card-back')).toBe(0);
    expect(opacity('id-card-back')).toBe(1);
    expect(opacity('id-card-front')).toBe(0);
    await pressSide('Front');
    await oneFrame();
    expect(rotateY('id-card-front')).toBe(0);
    expect(opacity('id-card-front')).toBe(1);
  });

  it('is still mid-turn after one frame with motion on (contrast for AC4)', async () => {
    await renderPanel();
    await pressSide('Back');
    await act(() => void jest.advanceTimersByTime(16));
    expect(rotateY('id-card-front')).toBeLessThan(90);
    expect(opacity('id-card-back')).toBe(0);
  });
});

describe('IdCardPreviewPanel controlled side (card-auto-flip AC9, AC14)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockReduceMotion = false;
  });
  afterEach(() => jest.useRealTimers());

  const baseProps = (over: Partial<IdCardPreviewPanelProps> = {}): IdCardPreviewPanelProps => ({
    data,
    status: 'active',
    isDraft: false,
    onPrint: jest.fn(),
    isPrinting: false,
    onOpenPass: jest.fn(),
    ...over,
  });

  it('the button and a card press report the opposite side and do not flip by themselves', async () => {
    const onSideChange = jest.fn();
    await render(<IdCardPreviewPanel {...baseProps({ side: 'front', onSideChange })} />);
    await pressSide('Back');
    expect(onSideChange).toHaveBeenLastCalledWith('back');
    await fireEvent.press(screen.getByTestId('id-card-sides'));
    expect(onSideChange).toHaveBeenLastCalledWith('back');
    await finishFlip();
    // Still the front: the parent did not change `side`.
    expect(screen.getByTestId('id-card-flip')).toHaveProp('accessibilityLabel', 'Show back of card');
    expect(rotateY('id-card-front')).toBe(0);
    expect(opacity('id-card-front')).toBe(1);
  });

  it('reports "front" from the back', async () => {
    const onSideChange = jest.fn();
    await render(<IdCardPreviewPanel {...baseProps({ side: 'back', onSideChange })} />);
    // Mounted on the back: at rest there, with no turn on mount.
    expect(rotateY('id-card-back')).toBe(0);
    expect(opacity('id-card-back')).toBe(1);
    await pressSide('Front');
    expect(onSideChange).toHaveBeenCalledWith('front');
  });

  it('animates a full turn when the side prop changes', async () => {
    const { rerender } = await render(<IdCardPreviewPanel {...baseProps({ side: 'front' })} />);
    await rerender(<IdCardPreviewPanel {...baseProps({ side: 'back' })} />);
    await act(() => void jest.advanceTimersByTime(FLIP_DURATION_MS * 0.25));
    const early = rotateY('id-card-front');
    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(90);
    await finishFlip();
    expect(rotateY('id-card-back')).toBe(0);
    expect(rotateY('id-card-front')).toBe(180);
    expect(opacity('id-card-back')).toBe(1);
    expect(screen.getByTestId('id-card-flip')).toHaveProp('accessibilityLabel', 'Show front of card');
    expect(screen.getByTestId('id-card-flip')).toHaveProp('accessibilityHint', 'Showing back');
  });

  it('switches instantly on a side prop change with reduced motion on', async () => {
    mockReduceMotion = true;
    const { rerender } = await render(<IdCardPreviewPanel {...baseProps({ side: 'front' })} />);
    await rerender(<IdCardPreviewPanel {...baseProps({ side: 'back' })} />);
    await act(() => void jest.advanceTimersByTime(16));
    expect(rotateY('id-card-back')).toBe(0);
    expect(opacity('id-card-back')).toBe(1);
    expect(opacity('id-card-front')).toBe(0);
  });

  it('re-rendering with the same side starts no animation', async () => {
    const { rerender } = await render(<IdCardPreviewPanel {...baseProps({ side: 'back' })} />);
    for (let i = 0; i < 3; i++) {
      await rerender(<IdCardPreviewPanel {...baseProps({ side: 'back' })} />);
      await act(() => void jest.advanceTimersByTime(16));
      expect(rotateY('id-card-front')).toBe(180);
      expect(rotateY('id-card-back')).toBe(0);
    }
  });
});

// vendor-dialog-preview (D4): the Add dialog's panel has no actions and its own test IDs.
describe('IdCardPreviewPanel without actions, with a test ID prefix (VD7, VD30)', () => {
  it('renders no action row when neither onPrint nor onOpenPass is passed', async () => {
    await renderPanel({ onPrint: undefined, onOpenPass: undefined, isPrinting: undefined, isDraft: true });
    expect(screen.queryByTestId('id-card-preview-actions')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Print ID Card' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Open Full Pass View' })).toBeNull();
    // The card and the flip button are still there.
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(['Show back of card']);
    expect(screen.getByTestId('id-card-front')).toBeOnTheScreen();
  });

  it('renders only the action that is passed', async () => {
    await renderPanel({ onOpenPass: undefined });
    expect(screen.getByRole('button', { name: 'Print ID Card' })).toBeOnTheScreen();
    expect(screen.queryByRole('link', { name: 'Open Full Pass View' })).toBeNull();
  });

  it('prefixes the panel-level test IDs and leaves the page IDs unused', async () => {
    await renderPanel({ testIDPrefix: 'add-preview', onPrint: undefined, onOpenPass: undefined });
    for (const id of ['add-preview-panel', 'add-preview-status', 'add-preview-flip', 'add-preview-sides', 'add-preview-front']) {
      expect(screen.getByTestId(id)).toBeOnTheScreen();
    }
    expect(screen.getByTestId('add-preview-back', { includeHiddenElements: true })).toBeOnTheScreen();
    for (const id of ['id-card-preview-panel', 'card-status', 'id-card-flip', 'id-card-sides', 'id-card-front']) {
      expect(screen.queryByTestId(id, { includeHiddenElements: true })).toBeNull();
    }
    expect(screen.getByTestId('add-preview-status')).toHaveTextContent('Active');
    // Inner card IDs are the card's own and stay fixed.
    expect(screen.getByTestId('id-card-name')).toHaveTextContent('ALPHA TESTVENDOR');
  });

  it('prefixed action IDs follow the prefix too', async () => {
    await renderPanel({ testIDPrefix: 'x' });
    expect(screen.getByTestId('x-actions')).toBeOnTheScreen();
    expect(screen.getByTestId('x-print')).toBeOnTheScreen();
    expect(screen.getByTestId('x-open-pass')).toBeOnTheScreen();
  });
});

/** ci-location-live-view AC36–AC37: "Store photo" next to Print ID Card opens the location dialog. */
describe('IdCardPreviewPanel "Store photo" (AC36, AC37)', () => {
  it('sits next to Print ID Card with the storefront icon and calls onOpenLocation', async () => {
    const onOpenLocation = jest.fn();
    await renderPanel({ onOpenLocation });
    const actions = screen.getByTestId('id-card-preview-actions');
    const ids = (actions.children as { props: { testID?: string } }[]).map((c) => c.props.testID);
    expect(ids.indexOf('id-card-location')).toBe(ids.indexOf('id-card-print') + 1);
    const button = within(actions).getByRole('button', { name: 'Store photo' });
    expect(button).toBeEnabled();
    // The decorative icon (SymbolView is a plain View in Jest) is the Material "storefront" symbol.
    expect(JSON.stringify(screen.toJSON())).toMatch(/"testID":"id-card-location"[^]*?"web":"storefront"/);
    await fireEvent.press(button);
    expect(onOpenLocation).toHaveBeenCalledTimes(1);
  });

  it('is disabled with "Issue the ID first" on the empty card', async () => {
    const onOpenLocation = jest.fn();
    await renderPanel({ onOpenLocation, isDraft: true, status: null });
    const button = screen.getByTestId('id-card-location');
    expect(button).toBeDisabled();
    expect(button).toHaveProp('accessibilityHint', 'Issue the ID first');
    await fireEvent.press(button);
    expect(onOpenLocation).not.toHaveBeenCalled();
  });

  it('is absent without onPrint (the Add Vendor preview) and follows the test ID prefix', async () => {
    const r = await render(<IdCardPreviewPanel data={data} status="active" isDraft onOpenLocation={jest.fn()} testIDPrefix="add-preview" />);
    expect(screen.queryByRole('button', { name: 'Store photo' })).toBeNull();
    expect(screen.queryByTestId('add-preview-location')).toBeNull();
    await r.unmount();
    await renderPanel({ onOpenLocation: jest.fn(), testIDPrefix: 'x' });
    expect(screen.getByTestId('x-location')).toBeOnTheScreen();
  });
});
