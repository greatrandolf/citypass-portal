import { Image } from 'expo-image';
import { ActivityIndicator, Text, View } from 'react-native';

import { Icon } from '@packages/ui/Icon';

import { Typography } from '@/constants/theme';
import { useReportPhoto } from '@/hooks/use-reports';
import { useTheme } from '@/hooks/use-theme';

import { styles, THUMB_SIZE } from './styles';

export type ReportThumbProps = { scanId: string; hasPhoto: boolean };

/** Shown in the 56 px frame; the soft hyphen lets "unavailable" break so it is not clipped. */
export const PHOTO_UNAVAILABLE = 'Photo un\u00ADavail\u00ADable';

/** True when the report has a photo but its thumbnail could not be loaded (shares the thumbnail query). */
export function useThumbUnavailable(scanId: string, hasPhoto: boolean): boolean {
  const photo = useReportPhoto(scanId, 'thumb', hasPhoto);
  return hasPhoto && (photo.isError || (photo.isSuccess && !photo.data));
}

/**
 * 56 px thumbnail of the captured ID-card photo. Loaded only when the row renders (the list is
 * virtualized), as a ≤ 240 px data URI from `getScanReportPhoto`. Decorative: the row's label says
 * whether a photo exists, or that it could not be loaded ("Photo unavailable", fix cycle 1 defect 8).
 */
export function ReportThumb({ scanId, hasPhoto }: ReportThumbProps) {
  const theme = useTheme();
  const photo = useReportPhoto(scanId, 'thumb', hasPhoto);
  const unavailable = useThumbUnavailable(scanId, hasPhoto);
  const frame = [styles.frame, { backgroundColor: theme.surfaceContainerHigh, borderColor: theme.outlineVariant }];

  if (!hasPhoto) {
    return (
      <View style={frame} testID={`report-thumb-${scanId}`} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text style={[Typography.labelSm, styles.placeholder, { color: theme.onSurfaceVariant }]}>No photo</Text>
      </View>
    );
  }
  return (
    <View style={frame} testID={`report-thumb-${scanId}`} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {photo.data ? (
        <Image source={{ uri: photo.data }} contentFit="cover" style={{ width: THUMB_SIZE, height: THUMB_SIZE }} />
      ) : unavailable ? (
        <Text style={[Typography.labelSm, styles.placeholder, { color: theme.onSurfaceVariant }]}>{PHOTO_UNAVAILABLE}</Text>
      ) : photo.isPending ? (
        <ActivityIndicator size="small" color={theme.primary} />
      ) : (
        <Icon name="photo" size={22} color={theme.onSurfaceVariant} />
      )}
    </View>
  );
}
