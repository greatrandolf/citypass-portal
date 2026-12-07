import { fireEvent, render, screen } from '@testing-library/react-native';

import { IconButton } from '../IconButton';

describe('IconButton', () => {
  it('has an accessible name, presses, and is a 44 x 44 target', async () => {
    const onPress = jest.fn();
    await render(<IconButton icon="print" label="Print ID Card" onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Print ID Card' });
    expect(button).toHaveStyle({ width: 44, height: 44 });
    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is busy and disabled while loading, named by loadingLabel', async () => {
    const onPress = jest.fn();
    await render(<IconButton icon="print" label="Print ID Card" loading loadingLabel="Preparing print…" onPress={onPress} />);
    const busy = screen.getByRole('button', { name: 'Preparing print…' });
    expect(busy).toBeBusy();
    expect(busy).toBeDisabled();
    await fireEvent.press(busy);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('supports the link role and a disabled hint', async () => {
    await render(<IconButton icon="open-in-new" label="Open Full Pass View" role="link" disabled accessibilityHint="Issue the ID first" />);
    const link = screen.getByRole('link', { name: 'Open Full Pass View' });
    expect(link).toBeDisabled();
    expect(link).toHaveProp('accessibilityHint', 'Issue the ID first');
  });
});
