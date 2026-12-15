import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, View, type StyleProp, type ViewStyle } from 'react-native';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';

import { useTheme } from '@/hooks/use-theme';
import { useVendorLocationPhoto } from '@/hooks/use-vendors';

import { styles } from './styles';

export const STORE_PHOTO_TEXT = {
  failed: 'The photo could not be loaded.',
  loading: 'Loading photo',
} as const;

export type StorePhotoViewProps = {
  vendorId: string;
  vendorName: string;
  /** The verification's time: a new verification is a new photo (one fetch each). */
  verifiedAt: string;
  /** Pane height. */
  height: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * The storefront photo of an on-site verification, whole (`contain`), at full size (≤ 1600 px data
 * URI from `getVendorLocationPhoto`; each full view is logged on the server). Loading, and an error
 * with Retry (also for a missing photo). Replaces `StorePhotoDialog` (ci-location-live-view Q7).
 */
export function StorePhotoView({ vendorId, vendorName, verifiedAt, height, style, testID = 'store-photo' }: StorePhotoViewProps) {
  const theme = useTheme();
  const photo = useVendorLocationPhoto(vendorId, verifiedAt, 'full');
  // Keyed by the verification, so a new photo is not shown as broken because the previous one was.
  const [brokenAt, setBrokenAt] = useState<string | null>(null);
  const broken = brokenAt === verifiedAt;
  const frame = [styles.pane, { height, backgroundColor: theme.surfaceContainer, borderColor: theme.outlineVariant }, style];

  if (photo.isError || broken || (photo.isSuccess && !photo.data)) {
    return (
      <View style={[frame, styles.centered]} testID={`${testID}-error`}>
        <Banner variant="error" message={STORE_PHOTO_TEXT.failed}>
          <Button
            label="Retry"
            variant="outline"
            size="sm"
            icon="refresh"
            onPress={() => {
              setBrokenAt(null);
              void photo.refetch();
            }}
            style={styles.retry}
            testID={`${testID}-retry`}
          />
        </Banner>
      </View>
    );
  }
  if (!photo.data) {
    return (
      <View
        style={[frame, styles.centered]}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={STORE_PHOTO_TEXT.loading}
        aria-busy
        testID={`${testID}-loading`}>
        <ActivityIndicator color={theme.primary} />
      </View>
    );
  }
  return (
    <View style={frame} accessible accessibilityRole="image" role="img" accessibilityLabel={`Storefront of ${vendorName}`} testID={`${testID}-photo`}>
      <Image source={{ uri: photo.data }} contentFit="contain" style={styles.image} onError={() => setBrokenAt(verifiedAt)} />
    </View>
  );
}
