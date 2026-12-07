import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { ariaChecked, SegmentedControl, type SegmentedOption } from '../SegmentedControl';

type Size = 's' | 'm' | 'l';
const OPTIONS: readonly SegmentedOption<Size>[] = [
  { value: 's', label: 'Small', description: 'Fits more', icon: 'remove' },
  { value: 'm', label: 'Medium' },
  { value: 'l', label: 'Large', icon: 'check' },
];

describe.each(['segmented', 'list'] as const)('SegmentedControl (%s)', (layout) => {
  it('is a labelled radio group with exactly one checked radio', async () => {
    await render(<SegmentedControl label="Size" options={OPTIONS} value="m" onChange={() => undefined} layout={layout} />);
    // The group is not itself focusable (its radios must stay reachable), so query it by label.
    const group = screen.getByLabelText('Size');
    expect(group).toHaveProp('role', 'radiogroup');
    expect(group).toHaveProp('accessibilityRole', 'radiogroup');
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(3);
    expect(screen.getByRole('radio', { name: 'Medium' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Small' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Large' })).not.toBeChecked();
    expect(screen.getAllByRole('radio', { checked: true })).toHaveLength(1);
  });

  it('exposes accessibilityState.checked and role="radio" on every option', async () => {
    await render(<SegmentedControl label="Size" options={OPTIONS} value="l" onChange={() => undefined} layout={layout} />);
    for (const [name, checked] of [
      ['Small', false],
      ['Medium', false],
      ['Large', true],
    ] as const) {
      const radio = screen.getByRole('radio', { name });
      expect(radio).toHaveProp('role', 'radio');
      expect(radio).toHaveProp('accessibilityState', expect.objectContaining({ checked }));
    }
  });

  it('calls onChange with the chosen value, not for the current one', async () => {
    const onChange = jest.fn();
    await render(<SegmentedControl label="Size" options={OPTIONS} value="m" onChange={onChange} layout={layout} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Large' }));
    expect(onChange).toHaveBeenCalledWith('l');
    await fireEvent.press(screen.getByRole('radio', { name: 'Medium' }));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('meets the 44 px touch target and ignores presses when disabled', async () => {
    const onChange = jest.fn();
    await render(<SegmentedControl label="Size" options={OPTIONS} value="m" onChange={onChange} layout={layout} disabled />);
    const small = screen.getByRole('radio', { name: 'Small' });
    expect(small).toBeDisabled();
    await fireEvent.press(small);
    expect(onChange).not.toHaveBeenCalled();
    const style = (small.props.style ?? []) as object;
    const flat = Object.assign({}, ...[style].flat(3).filter(Boolean)) as { minHeight?: number };
    expect(flat.minHeight).toBeGreaterThanOrEqual(44);
  });
});

describe.each(['segmented', 'list'] as const)('SegmentedControl per-option disabled (%s)', (layout) => {
  type MapType = 'map' | 'satellite';
  const MAP_OPTIONS: readonly SegmentedOption<MapType>[] = [
    { value: 'map', label: 'Map' },
    { value: 'satellite', label: 'Satellite', disabled: true, accessibilityLabel: 'Satellite, coming soon' },
  ];

  it('disables only that option, uses its accessible name and ignores its presses (AC-22)', async () => {
    const onChange = jest.fn();
    await render(<SegmentedControl label="Map type" options={MAP_OPTIONS} value="map" onChange={onChange} layout={layout} />);
    const satellite = screen.getByRole('radio', { name: 'Satellite, coming soon' });
    expect(satellite).toBeDisabled();
    expect(satellite).toHaveProp('accessibilityState', expect.objectContaining({ disabled: true, checked: false }));
    await fireEvent.press(satellite);
    expect(onChange).not.toHaveBeenCalled();
    const map = screen.getByRole('radio', { name: 'Map' });
    expect(map).toBeEnabled();
    expect(map).toBeChecked();
  });

  it('other options still work', async () => {
    const onChange = jest.fn();
    await render(
      <SegmentedControl label="Size" options={[...OPTIONS.slice(0, 2), { ...OPTIONS[2], disabled: true }]} value="l" onChange={onChange} layout={layout} />,
    );
    await fireEvent.press(screen.getByRole('radio', { name: 'Small' }));
    expect(onChange).toHaveBeenCalledWith('s');
  });
});

it('shows descriptions only in the list layout', async () => {
  const { rerender } = await render(
    <SegmentedControl label="Size" options={OPTIONS} value="m" onChange={() => undefined} layout="list" />,
  );
  expect(screen.getByText('Fits more')).toBeOnTheScreen();
  await rerender(<SegmentedControl label="Size" options={OPTIONS} value="m" onChange={() => undefined} />);
  expect(screen.queryByText('Fits more')).toBeNull();
});

describe('ariaChecked', () => {
  afterEach(() => jest.restoreAllMocks());

  it('emits aria-checked on web', () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    expect(ariaChecked(true)).toEqual({ 'aria-checked': true });
    expect(ariaChecked(false)).toEqual({ 'aria-checked': false });
  });

  it('emits nothing on native (accessibilityState carries it)', () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    expect(ariaChecked(true)).toEqual({});
  });
});
