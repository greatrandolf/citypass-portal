import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import { Dialog } from '../Dialog';

describe('Dialog', () => {
  it('renders a titled modal panel only while visible', async () => {
    const onClose = jest.fn();
    const { rerender } = await render(
      <Dialog visible={false} title="Test Dialog" onRequestClose={onClose} testID="dlg">
        <Text>Body</Text>
      </Dialog>,
    );
    expect(screen.queryByText('Body')).toBeNull();
    await rerender(
      <Dialog visible title="Test Dialog" onRequestClose={onClose} testID="dlg" footer={<Text>Footer</Text>}>
        <Text>Body</Text>
      </Dialog>,
    );
    expect(screen.getByRole('header', { name: 'Test Dialog' })).toBeOnTheScreen();
    expect(screen.getByTestId('dlg')).toHaveProp('accessibilityLabel', 'Test Dialog');
    expect(screen.getByTestId('dlg')).toHaveProp('aria-modal', true);
    expect(screen.getByText('Body')).toBeOnTheScreen();
    expect(screen.getByText('Footer')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Close Test Dialog' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('fills the screen when fullScreen', async () => {
    await render(
      <Dialog visible fullScreen title="Test Dialog" onRequestClose={() => undefined} testID="dlg">
        <Text>Body</Text>
      </Dialog>,
    );
    expect(StyleSheet.flatten(screen.getByTestId('dlg').props.style)).toMatchObject({ flex: 1, borderRadius: 0, maxWidth: '100%' });
  });

  it('defaults to a 760 px panel and takes a wider maxWidth (VD1, VD4)', async () => {
    const { rerender } = await render(
      <Dialog visible title="Test Dialog" onRequestClose={() => undefined} testID="dlg">
        <Text>Body</Text>
      </Dialog>,
    );
    expect(StyleSheet.flatten(screen.getByTestId('dlg').props.style)).toMatchObject({ maxWidth: 760, width: '100%', maxHeight: '100%' });
    await rerender(
      <Dialog visible title="Test Dialog" onRequestClose={() => undefined} maxWidth={1200} testID="dlg">
        <Text>Body</Text>
      </Dialog>,
    );
    expect(StyleSheet.flatten(screen.getByTestId('dlg').props.style)).toMatchObject({ maxWidth: 1200 });
  });

  it('renders the aside beside the scrolling body, in its own scroll view (VD1–VD3)', async () => {
    await render(
      <Dialog visible title="Test Dialog" onRequestClose={() => undefined} aside={<Text>Aside</Text>} asideWidth={400} testID="dlg">
        <Text>Body</Text>
      </Dialog>,
    );
    const body = screen.getByTestId('dlg-body');
    const aside = screen.getByTestId('dlg-aside');
    expect(body).toHaveTextContent('Body');
    expect(aside).toHaveTextContent('Aside');
    expect(body).not.toContainElement(screen.getByText('Aside'));
    // Same row: body first (it takes the rest), then the fixed-width aside with a divider.
    expect(body.parent).toBe(aside.parent);
    expect(StyleSheet.flatten(body.parent!.props.style)).toMatchObject({ flexDirection: 'row', flexShrink: 1, minHeight: 0 });
    expect(StyleSheet.flatten(body.props.style)).toMatchObject({ flex: 1, minWidth: 0 });
    expect(StyleSheet.flatten(aside.props.style)).toMatchObject({ width: 400, borderLeftWidth: 1, flexGrow: 0, flexShrink: 0 });
  });

  it('ignores the aside when full screen (the caller stacks it in the body)', async () => {
    await render(
      <Dialog visible fullScreen title="Test Dialog" onRequestClose={() => undefined} aside={<Text>Aside</Text>} testID="dlg">
        <Text>Body</Text>
      </Dialog>,
    );
    expect(screen.queryByTestId('dlg-aside')).toBeNull();
    expect(screen.queryByText('Aside')).toBeNull();
    expect(screen.getByTestId('dlg-body')).toHaveTextContent('Body');
  });
});
