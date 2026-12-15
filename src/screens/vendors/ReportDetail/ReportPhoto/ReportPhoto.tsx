import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Text, useWindowDimensions, View } from 'react-native';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { Icon } from '@packages/ui/Icon';

import { Typography } from '@/constants/theme';
import { useReportPhoto } from '@/hooks/use-reports';
import { useTheme } from '@/hooks/use-theme';
import { SAVE_DATA_URI_SUPPORTED, saveDataUri } from '@/services';

import { styles } from './styles';

export const REPORT_PHOTO_TEXT = {
  none: 'No photo was sent with this report.',
  failed: 'The photo could not be loaded.',
  loading: 'Loading photo',
} as const;

export type ReportPhotoProps = {
  scanId: string;
  hasPhoto: boolean;
  /** Result title for the image's accessible name. */
  resultTitle: string;
  /** Two-column layout: the photo is at most 70% of the window height. */
  wide: boolean;
};

/**
 * The captured ID-card photo at full size (≤ 1600 px data URI from `getScanReportPhoto`; each view is
 * audit-logged on the server). Fits inside its frame. "Download for case file" saves it on the web.
 */
export function ReportPhoto({ scanId, hasPhoto, resultTitle, wide }: ReportPhotoProps) {
  const theme = useTheme();
  const { height } = useWindowDimensions();
  const photo = useReportPhoto(scanId, 'full', hasPhoto);
  const [broken, setBroken] = useState(false);
  const frameHeight = wide ? Math.max(320, Math.round(height * 0.7)) : 420;
  const frame = [styles.frame, { height: frameHeight, backgroundColor: theme.surfaceContainer, borderColor: theme.outlineVariant }];

  if (!hasPhoto) {
    return (
      <View style={[styles.frame, styles.none, { backgroundColor: theme.surfaceContainer, borderColor: theme.outlineVariant }]} testID="report-photo-none">
        <Icon name="photo" size={28} color={theme.onSurfaceVariant} />
        <Text style={[Typography.bodyMd, styles.center, { color: theme.onSurfaceVariant }]}>{REPORT_PHOTO_TEXT.none}</Text>
      </View>
    );
  }

  if (photo.isError || broken || (photo.isSuccess && !photo.data)) {
    return (
      <Banner variant="error" message={REPORT_PHOTO_TEXT.failed} testID="report-photo-error">
        <Button
          label="Retry"
          variant="outline"
          size="sm"
          icon="refresh"
          onPress={() => {
            setBroken(false);
            void photo.refetch();
          }}
          style={styles.retry}
        />
      </Banner>
    );
  }

  if (!photo.data) {
    return (
      <View style={frame} accessible accessibilityRole="progressbar" accessibilityLabel={REPORT_PHOTO_TEXT.loading} aria-busy testID="report-photo-loading">
        <ActivityIndicator color={theme.primary} />
      </View>
    );
  }

  const uri = photo.data;
  return (
    <View style={styles.root}>
      <View
        style={frame}
        accessible
        accessibilityRole="image"
        role="img"
        accessibilityLabel={`Captured photo of the ID card. Result: ${resultTitle}`}
        testID="report-photo">
        <Image source={{ uri }} contentFit="contain" style={styles.image} onError={() => setBroken(true)} />
      </View>
      {SAVE_DATA_URI_SUPPORTED ? (
        <Button
          label="Download for case file"
          variant="secondary"
          size="sm"
          icon="download"
          onPress={() => saveDataUri(uri, `report-${scanId}.jpg`)}
          style={styles.download}
          testID="report-photo-download"
        />
      ) : null}
    </View>
  );
}
