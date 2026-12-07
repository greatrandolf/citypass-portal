import { render, screen } from '@testing-library/react-native';

import { TEST_VENDORS } from '../../../../../jest/fakes';
import { BatchQueueRow } from '../BatchQueue/BatchQueueRow';

// react-native-web reads `aria-expanded` from props (native folds it into `accessibilityState`).
// Pressable is rendered as a pass-through host element to see exactly what the row hands to it.
jest.mock('react-native/Libraries/Components/Pressable/Pressable', () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => jest.requireActual<typeof import('react')>('react').createElement('PressableProbe', props),
}));

const vendor = TEST_VENDORS[0];

function row(expanded: boolean) {
  return (
    <BatchQueueRow
      vendor={vendor}
      status="active"
      selected={false}
      previewed={false}
      compact={false}
      divider={false}
      onToggle={() => undefined}
      onPreview={() => undefined}
      expanded={expanded}
      onToggleEdit={() => undefined}
    />
  );
}

describe('BatchQueueRow edit toggle (VE2)', () => {
  it.each([[false], [true]])('passes aria-expanded=%p and accessibilityState.expanded', async (expanded) => {
    await render(row(expanded));
    const toggle = screen.getByTestId(`edit-toggle-${vendor.id}`);
    expect(toggle).toHaveProp('aria-expanded', expanded);
    expect(toggle).toHaveProp('accessibilityState', { expanded });
    expect(toggle).toHaveProp('accessibilityLabel', `Edit ${vendor.fullName}`);
  });
});
