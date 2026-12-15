/** batched-import-progress AC6: the determinate import bar (native renderer). */
import { render, screen } from '@testing-library/react-native';

import { ImportProgress, importProgressText } from '../ImportProgress';

describe('ImportProgress', () => {
  it('renders nothing without progress', async () => {
    await render(<ImportProgress progress={null} />);
    expect(screen.queryByTestId('import-progress')).toBeNull();
  });

  it('shows the batch, the percent and a progressbar with its value', async () => {
    await render(<ImportProgress progress={{ percent: 40, batch: 2, total: 5 }} />);
    expect(screen.getByTestId('import-progress-batch')).toHaveTextContent('Batch 2 of 5');
    expect(screen.getByTestId('import-progress-percent')).toHaveTextContent('40%');
    const bar = screen.getByTestId('import-progress-bar');
    expect(bar.props.role).toBe('progressbar');
    expect(bar.props['aria-valuemin']).toBe(0);
    expect(bar.props['aria-valuemax']).toBe(100);
    expect(bar.props['aria-valuenow']).toBe(40);
    expect(screen.getByRole('progressbar')).toBe(bar);
  });

  it('reads "Reading file…" at 0% before the batches are known, and clamps the value', async () => {
    expect(importProgressText({ percent: 0, batch: 0, total: 0 })).toBe('Reading file…');
    await render(<ImportProgress progress={{ percent: 140, batch: 1, total: 1 }} />);
    expect(screen.getByTestId('import-progress-bar').props['aria-valuenow']).toBe(100);
  });
});
