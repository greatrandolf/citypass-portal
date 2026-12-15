import { Text, View } from 'react-native';

import { Typography } from '@/constants/theme';
import type { ImportProgress as Progress } from '@/hooks/import-orchestrator';
import { useTheme } from '@/hooks/use-theme';

import { styles } from './styles';

export type ImportProgressProps = {
  /** Null hides the component (no import running, or the file picker is still open). */
  progress: Progress | null;
  testID?: string;
};

/** "Batch 2 of 5", or "Reading file…" before the batches are known. */
export function importProgressText(progress: Progress): string {
  return progress.total > 0 ? `Batch ${progress.batch} of ${progress.total}` : 'Reading file…';
}

/**
 * Determinate import progress bar. `role="progressbar"` with `aria-value*` props: react-native-web
 * 0.21 passes `role` and `aria-valuenow` to the DOM but ignores the `accessibilityValue` object,
 * and React Native maps the same `aria-value*` props to `accessibilityValue` on iOS/Android.
 */
export function ImportProgress({ progress, testID = 'import-progress' }: ImportProgressProps) {
  const theme = useTheme();
  if (!progress) return null;
  const percent = Math.max(0, Math.min(100, Math.round(progress.percent)));
  const text = importProgressText(progress);
  return (
    <View
      testID={testID}
      style={[styles.root, { backgroundColor: theme.surfaceContainerLow, borderColor: theme.outlineVariant }]}>
      <View style={styles.header}>
        <Text style={[Typography.labelLg, { color: theme.onSurface }]} testID={`${testID}-batch`}>
          {text}
        </Text>
        <Text style={[Typography.labelLg, { color: theme.onSurfaceVariant }]} testID={`${testID}-percent`}>
          {percent}%
        </Text>
      </View>
      <View
        // One accessibility element on iOS/Android (react-native-web does not forward `accessible`).
        accessible
        role="progressbar"
        aria-label="Import progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent}%, ${text}`}
        testID={`${testID}-bar`}
        style={[styles.track, { backgroundColor: theme.surfaceContainerHighest }]}>
        <View style={[styles.fill, { width: `${percent}%`, backgroundColor: theme.primary }]} />
      </View>
    </View>
  );
}
