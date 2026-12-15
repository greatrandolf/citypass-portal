/**
 * vendor-deactivate Amendment E (WCAG 2.1.1): the row Pressable is not focusable, so a keyboard user
 * previews a deactivated vendor by checking its checkbox or pressing Restore. Active rows are unchanged
 * (the Edit toggle previews them). Synthetic data only.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { Vendor } from '@/services';

import { TEST_VENDORS } from '../../../../../jest/fakes';
import { BatchQueueRow } from '../BatchQueue/BatchQueueRow';

const active: Vendor = { ...TEST_VENDORS[0], status: 'active' };
const deactivated: Vendor = { ...TEST_VENDORS[0], status: 'revoked' };

function setup(vendor: Vendor, selected: boolean) {
  const calls: string[] = [];
  const onToggle = jest.fn((id: string, next: boolean) => calls.push(`toggle:${id}:${next}`));
  const onPreview = jest.fn((id: string) => calls.push(`preview:${id}`));
  const onRestore = jest.fn((id: string) => calls.push(`restore:${id}`));
  const onDeactivate = jest.fn();
  const element = (
    <BatchQueueRow
      vendor={vendor}
      status="active"
      selected={selected}
      previewed={false}
      compact={false}
      divider={false}
      onToggle={onToggle}
      onPreview={onPreview}
      expanded={false}
      onToggleEdit={() => undefined}
      onDeactivate={onDeactivate}
      onRestore={onRestore}
    />
  );
  return { calls, onToggle, onPreview, onRestore, element };
}

const checkbox = (vendor: Vendor) => screen.getByLabelText(`Select ${vendor.fullName}`);

describe('BatchQueueRow keyboard preview (Amendment E, WCAG 2.1.1)', () => {
  it('checking a deactivated row previews it', async () => {
    const { calls, onPreview, element } = setup(deactivated, false);
    await render(element);
    await fireEvent.press(checkbox(deactivated));
    expect(onPreview).toHaveBeenCalledWith(deactivated.id);
    expect(calls).toEqual([`toggle:${deactivated.id}:true`, `preview:${deactivated.id}`]);
  });

  it('unchecking a deactivated row does not preview it', async () => {
    const { onToggle, onPreview, element } = setup(deactivated, true);
    await render(element);
    await fireEvent.press(checkbox(deactivated));
    expect(onToggle).toHaveBeenCalledWith(deactivated.id, false);
    expect(onPreview).not.toHaveBeenCalled();
  });

  it('Restore previews the vendor before asking to restore it', async () => {
    const { calls, element } = setup(deactivated, true);
    await render(element);
    await fireEvent.press(screen.getByRole('button', { name: `Restore ${deactivated.fullName}` }));
    expect(calls).toEqual([`preview:${deactivated.id}`, `restore:${deactivated.id}`]);
  });

  it('checking an active row does not preview it (unchanged)', async () => {
    const { onToggle, onPreview, element } = setup(active, false);
    await render(element);
    await fireEvent.press(checkbox(active));
    expect(onToggle).toHaveBeenCalledWith(active.id, true);
    expect(onPreview).not.toHaveBeenCalled();
  });
});
