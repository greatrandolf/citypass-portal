/**
 * vendor-dialog-preview fix cycle 1: web-only regressions for BUG-1 and BUG-2.
 *
 * Runs in the `web-router` Jest project (`jest-expo/web`, jsdom), so the REAL react-native-web
 * `ScrollView`, `Modal` and `ModalFocusTrap` are used. It renders with `react-dom` because React
 * Native Testing Library cannot render react-native-web's DOM output.
 *
 * BUG-1: react-native-web's ScrollView base style is `flexGrow: 1, flexShrink: 1`. The aside pane
 * only set `flexShrink: 0` and a width, so it kept `flexGrow: 1` and took half of the free space
 * (1440: body 399 / aside 799). The aside must not grow.
 *
 * BUG-2: the SelectField list is a Modal nested in the Add vendor dialog's Modal. When the list's
 * `onShow` fires, react-native-web has only *scheduled* the switch of the active modal. Focusing the
 * checked option at that moment is undone: the dialog's still-active focus trap pulls focus back,
 * and then the list's trap (once active) focuses its first focusable, the "Close … options" backdrop.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Text } from 'react-native';

import { Dialog } from '@packages/ui/Dialog';
import { SelectField } from '@packages/ui/SelectField';

async function wait(ms: number) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

/** jsdom never runs CSS animations: fire `animationend` on the Modal's animated wrapper (fade-in done). */
async function finishModalAnimation(inside: Element) {
  await act(async () => {
    for (let node: Element | null = inside; node; node = node.parentElement) {
      node.dispatchEvent(new Event('animationend', { bubbles: true }));
    }
  });
}

const OPTIONS = ['', 'Single', 'Married', 'Widowed'] as const;
type Option = (typeof OPTIONS)[number];

describe('Add vendor dialog on web (react-native-web)', () => {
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

  // The user-requested pane widths (fix cycle 1): 480 px at ≥ 1200 (form ≈ 720 in the 1200 dialog),
  // 400 px at 1024–1199 (form ≈ 576 in the 976 dialog). `AddVendorDialog` passing these is covered by
  // VendorRegistrationLayout.test.tsx (it cannot be imported here: Reanimated needs matchMedia).

  it.each([
    ['≥ 1200 px window', 480, '480px'],
    ['1024–1199 px window', 400, '400px'],
  ] as const)('BUG-1 (%s): the aside keeps its fixed width and does not grow; the body takes the rest', async (_label, asideWidth, expected) => {
    await act(async () => {
      root.render(
        <Dialog visible title="New Vendor Registration" onRequestClose={() => undefined} maxWidth={1200} aside={<Text>Preview</Text>} asideWidth={asideWidth} testID="dlg">
          <Text>Form</Text>
        </Dialog>,
      );
    });
    const body = document.querySelector('[data-testid="dlg-body"]')!;
    const aside = document.querySelector('[data-testid="dlg-aside"]')!;
    expect(body).not.toBeNull();
    expect(aside).not.toBeNull();
    const asideStyle = getComputedStyle(aside);
    expect(asideStyle.width).toBe(expected);
    expect(asideStyle.flexGrow).toBe('0');
    expect(asideStyle.flexShrink).toBe('0');
    expect(getComputedStyle(body).flexGrow).toBe('1');
  });

  function Harness({ initial }: { initial: Option }) {
    return (
      <Dialog visible title="New Vendor Registration" onRequestClose={() => undefined} testID="dlg">
        <SelectField<Option>
          label="Civil Status"
          value={initial}
          options={OPTIONS}
          optionLabel={(o) => (o === '' ? 'Not set' : o)}
          onChange={() => undefined}
          testID="civil-status"
        />
      </Dialog>
    );
  }

  async function openList() {
    // The outer dialog has finished fading in and is the active modal.
    await finishModalAnimation(document.querySelector('[data-testid="dlg"]')!);
    await wait(0);
    const trigger = document.querySelector<HTMLElement>('[data-testid="civil-status"]')!;
    await act(async () => trigger.focus());
    await act(async () => trigger.click());
    const list = document.querySelector('[data-testid="civil-status-options"]')!;
    expect(list).not.toBeNull();
    await finishModalAnimation(list);
    await wait(0);
    return { trigger, list };
  }

  it.each([
    ['Married', 'Married'],
    ['', 'Not set'],
  ] as const)('BUG-2: opening the list inside the dialog focuses the checked option (value %j)', async (initial, label) => {
    await act(async () => root.render(<Harness initial={initial} />));
    await openList();
    const active = document.activeElement as HTMLElement;
    expect(active.getAttribute('aria-label')).toBe(label);
    expect(active.getAttribute('role')).toBe('radio');
  });

  it('BUG-2: Escape still closes only the list and focus returns to the trigger', async () => {
    await act(async () => root.render(<Harness initial="Single" />));
    const { trigger } = await openList();
    expect((document.activeElement as HTMLElement).getAttribute('aria-label')).toBe('Single');
    await act(async () => {
      document.activeElement!.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', bubbles: true }));
    });
    // Let the list fade out.
    const list = document.querySelector('[data-testid="civil-status-options"]');
    if (list) await finishModalAnimation(list);
    await wait(0);
    expect(document.querySelector('[data-testid="civil-status-options"]')).toBeNull();
    expect(document.querySelector('[data-testid="dlg"]')).not.toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
