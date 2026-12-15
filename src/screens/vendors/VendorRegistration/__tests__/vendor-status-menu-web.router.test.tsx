/**
 * vendor-deactivate Amendment F on the real react-native-web DOM: the status header's ARIA, keyboard
 * opening (focus on the checked option), Escape back to the header, and a hover-opened menu that stays
 * open while the mouse moves into it. Runs with the real react-native-web (see
 * select-field-value-web.router.test.tsx).
 */
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import type { VendorStatusFilter } from '@/utils/vendor-status-filter';

import { STATUS_MENU_CLOSE_DELAY_MS, VendorStatusMenu } from '../BatchQueue/VendorStatusMenu';

function Harness() {
  const [value, setValue] = useState<VendorStatusFilter>('all');
  return <VendorStatusMenu value={value} onChange={setValue} testID="f" />;
}

describe('VendorStatusMenu on web (react-native-web)', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    jest.useFakeTimers();
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    jest.useRealTimers();
  });

  const q = (id: string) => container.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const trigger = () => q('f')!;
  const key = (el: Element, type: 'keydown' | 'keyup', k: string) =>
    el.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true }));
  /** Mouse moves onto `to` from `from` (pointerout on `from`, pointerover on `to`). */
  const over = (to: Element, from: Element) => {
    const make = (type: string, related: Element) => {
      const event = new MouseEvent(type, { bubbles: true, relatedTarget: related });
      Object.defineProperty(event, 'pointerType', { value: 'mouse' });
      return event;
    };
    from.dispatchEvent(make('pointerout', to));
    to.dispatchEvent(make('pointerover', from));
  };

  it('is a collapsed button with plain header text; a click or Arrow Down opens it on the checked option; Escape returns', async () => {
    await act(async () => root.render(<Harness />));
    expect(trigger().getAttribute('role')).toBe('button');
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    expect(trigger().textContent).toBe('All Vendors');
    await act(async () => trigger().click());
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    expect(q('f-menu')!.getAttribute('role')).toBe('radiogroup');
    expect(q('f-option-all')!.getAttribute('aria-checked')).toBe('true');
    expect(q('f-option-active')!.getAttribute('aria-checked')).toBe('false');
    await act(async () => trigger().click());
    expect(q('f-menu')).toBeNull();
    trigger().focus();
    await act(async () => key(trigger(), 'keydown', 'ArrowDown'));
    expect(document.activeElement).toBe(q('f-option-all'));
    await act(async () => key(document.activeElement!, 'keydown', 'ArrowDown'));
    expect(document.activeElement).toBe(q('f-option-active'));
    await act(async () => key(document.activeElement!, 'keydown', 'Escape'));
    expect(q('f-menu')).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it('Space on an option chooses it and relabels the header', async () => {
    await act(async () => root.render(<Harness />));
    trigger().focus();
    await act(async () => key(trigger(), 'keydown', 'ArrowDown'));
    await act(async () => key(q('f-option-deactivated')!, 'keydown', ' '));
    expect(q('f-menu')).toBeNull();
    expect(trigger().textContent).toBe('Deactivated Vendors');
  });

  it('one hover region: label -> bridge -> menu never closes it; leaving everything closes it after the delay', async () => {
    await act(async () => root.render(<Harness />));
    // React derives pointerenter/leave from pointerover/out with relatedTarget.
    await act(async () => over(trigger(), document.body));
    expect(q('f-menu')).not.toBeNull();
    // Label -> bridge -> menu item: every move stays inside the region.
    await act(async () => {
      over(q('f-hover-bridge')!, trigger());
      over(q('f-option-active')!, q('f-hover-bridge')!);
      jest.advanceTimersByTime(STATUS_MENU_CLOSE_DELAY_MS * 3);
    });
    expect(q('f-menu')).not.toBeNull();
    // Out of the region, back within the delay: still open.
    await act(async () => {
      over(document.body, q('f-option-active')!);
      jest.advanceTimersByTime(STATUS_MENU_CLOSE_DELAY_MS - 50);
      over(q('f-option-all')!, document.body);
      jest.advanceTimersByTime(STATUS_MENU_CLOSE_DELAY_MS * 3);
    });
    expect(q('f-menu')).not.toBeNull();
    await act(async () => {
      over(document.body, q('f-option-all')!);
      jest.advanceTimersByTime(STATUS_MENU_CLOSE_DELAY_MS + 10);
    });
    expect(q('f-menu')).toBeNull();
  });

  it('a press outside closes a pinned menu', async () => {
    await act(async () => root.render(<Harness />));
    await act(async () => trigger().click());
    expect(q('f-menu')).not.toBeNull();
    await act(async () => {
      document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    });
    expect(q('f-menu')).toBeNull();
  });
});
