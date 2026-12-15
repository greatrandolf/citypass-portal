/**
 * batched-import-progress AC6 on the real react-native-web DOM: react-native-web 0.21 ignores the
 * `accessibilityValue` object, so the bar uses `role` + `aria-value*`, which must reach the DOM.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { ImportProgress } from '../ImportProgress';

describe('ImportProgress on web (react-native-web)', () => {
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

  it('emits role="progressbar" and aria-valuenow', async () => {
    await act(async () => root.render(<ImportProgress progress={{ percent: 60, batch: 3, total: 5 }} />));
    const bar = container.querySelector<HTMLElement>('[data-testid="import-progress-bar"]')!;
    expect(bar.getAttribute('role')).toBe('progressbar');
    expect(bar.getAttribute('aria-valuenow')).toBe('60');
    expect(bar.getAttribute('aria-valuemin')).toBe('0');
    expect(bar.getAttribute('aria-valuemax')).toBe('100');
    expect(bar.getAttribute('aria-label')).toBe('Import progress');
    expect(container.querySelector('[data-testid="import-progress-batch"]')?.textContent).toBe('Batch 3 of 5');
    expect(container.querySelector('[data-testid="import-progress-percent"]')?.textContent).toBe('60%');
  });
});
