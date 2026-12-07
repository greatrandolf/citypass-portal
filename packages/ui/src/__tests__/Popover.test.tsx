import { fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { StyleSheet, Text, useWindowDimensions, type HostInstance } from 'react-native';

import { Spacing } from '@/constants/theme';

import { POPOVER_FALLBACK_ANCHOR, Popover, popoverPosition } from '../Popover';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(() => ({ width: 1440, height: 900, scale: 1, fontScale: 1 })),
}));
const windowSize = useWindowDimensions as jest.Mock;

type HostNode = ReturnType<typeof screen.getByTestId>;

function modalHost(): HostNode {
  let node: HostNode | null = screen.getByTestId('pop');
  while (node && typeof node.props.onRequestClose !== 'function') node = node.parent;
  if (!node) throw new Error('Modal host not found');
  return node;
}

function renderPopover(props: { visible: boolean; onRequestClose?: () => void; width?: number }) {
  return render(
    <Popover
      visible={props.visible}
      onRequestClose={props.onRequestClose ?? (() => undefined)}
      anchorRef={createRef<HostInstance>()}
      width={props.width ?? 288}
      role="menu"
      accessibilityLabel="Account"
      testID="pop">
      <Text>Panel body</Text>
    </Popover>,
  );
}

beforeEach(() => windowSize.mockReturnValue({ width: 1440, height: 900, scale: 1, fontScale: 1 }));

describe('Popover', () => {
  it('renders nothing while hidden', async () => {
    await renderPopover({ visible: false });
    expect(screen.queryByText('Panel body')).toBeNull();
    expect(screen.queryByTestId('pop')).toBeNull();
  });

  it('shows a labelled panel with the given role while visible', async () => {
    await renderPopover({ visible: true });
    expect(screen.getByText('Panel body')).toBeOnTheScreen();
    // Not `accessible` (that would merge the items into one element on native), so query by testID.
    const panel = screen.getByTestId('pop');
    expect(panel).toHaveProp('role', 'menu');
    expect(panel).toHaveProp('accessibilityLabel', 'Account');
    // Only a dialog is modal for assistive tech; a menu is not.
    expect(panel.props['aria-modal']).toBeUndefined();
  });

  it('a press outside the panel (the backdrop) requests close', async () => {
    const onClose = jest.fn();
    await renderPopover({ visible: true, onRequestClose: onClose });
    const backdrop = screen.getByTestId('pop-backdrop', { includeHiddenElements: true });
    expect(backdrop.props.onStartShouldSetResponder()).toBe(true);
    await fireEvent(backdrop, 'responderRelease');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('wires onRequestClose to the Modal (Escape on web, Android back)', async () => {
    const onClose = jest.fn();
    await renderPopover({ visible: true, onRequestClose: onClose });
    await fireEvent(modalHost(), 'requestClose');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('clamps the panel to the window at 320 px', async () => {
    windowSize.mockReturnValue({ width: 320, height: 640, scale: 1, fontScale: 1 });
    await renderPopover({ visible: true, width: 400 });
    const style = StyleSheet.flatten(screen.getByTestId('pop').props.style);
    expect(style.width).toBe(320 - 2 * Spacing.sm);
    expect(style.right).toBe(Spacing.sm);
    expect(style.top).toBe(POPOVER_FALLBACK_ANCHOR.top);
  });
});

describe('popoverPosition', () => {
  it('right-aligns the panel to the trigger', () => {
    expect(popoverPosition(1440, 288, 1416)).toEqual({ width: 288, right: 24 });
  });

  it('keeps Spacing.sm from both window edges', () => {
    // Trigger flush with the right edge.
    expect(popoverPosition(1440, 288, 1440)).toEqual({ width: 288, right: Spacing.sm });
    // Trigger near the left edge: the panel shifts right so its left edge stays inside.
    expect(popoverPosition(375, 288, 60)).toEqual({ width: 288, right: 375 - 288 - Spacing.sm });
    // Narrower window than the panel.
    expect(popoverPosition(300, 288, 290)).toEqual({ width: 300 - 2 * Spacing.sm, right: Spacing.sm });
  });

  it('falls back to Spacing.sm from the right before the trigger is measured', () => {
    expect(popoverPosition(1024, 288, null)).toEqual({ width: 288, right: Spacing.sm });
  });
});
