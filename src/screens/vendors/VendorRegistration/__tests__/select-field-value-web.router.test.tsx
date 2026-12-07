/**
 * Web-only regression: the closed SelectField must announce its chosen option. react-native-web drops
 * `accessibilityValue`, and the trigger's `aria-label` replaces its text, so the value has to be part
 * of the label. Runs with the real react-native-web (see add-vendor-dialog-web.router.test.tsx).
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { SelectField } from '@packages/ui/SelectField';

describe('SelectField on web (react-native-web)', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  const triggerName = () => container.querySelector('[data-testid="f"]')!.getAttribute('aria-label');

  it('names the closed field with its label and the chosen option', async () => {
    const field = (value: 'all' | 'AA' | '', placeholder?: string) => (
      <SelectField<'all' | 'AA'>
        label="Filter by test"
        hideLabel
        value={value}
        options={['all', 'AA']}
        optionLabel={(o) => (o === 'all' ? 'All (3)' : 'AA (2)')}
        valueLabel={(o) => (o === 'all' ? 'All' : o)}
        placeholder={placeholder}
        onChange={() => undefined}
        testID="f"
      />
    );
    await act(async () => root.render(field('all')));
    expect(triggerName()).toBe('Filter by test, All');
    await act(async () => root.render(field('AA')));
    expect(triggerName()).toBe('Filter by test, AA');
    await act(async () => root.render(field('', 'Choose one')));
    expect(triggerName()).toBe('Filter by test, Choose one');
    await act(async () => root.render(field('')));
    expect(triggerName()).toBe('Filter by test, Not selected');
  });
});
