import { Text, View } from 'react-native';

import { Badge } from '@packages/ui/Badge';
import { Button } from '@packages/ui/Button';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Vendor } from '@/services';
import { locationSource, verifiedText } from '@/utils/location-source';
import { isPendingCi } from '@/utils/vendor-display-status';

import { styles } from './styles';

export const LOCATION_BADGE_TEXT = {
  onSite: 'Verified on site',
  portal: 'Set in portal',
  viewPhoto: 'View store photo',
  pendingCi: 'Pending CI',
} as const;

export type LocationSourceBadgeProps = {
  /** The saved vendor (kept current by the live location dialog's cache patch). */
  vendor: Pick<Vendor, 'status' | 'businessLocation' | 'locationVerification'>;
  /** "View store photo": opens the live location dialog (ci-location-live-view Q7). */
  onViewPhoto?: () => void;
  testID?: string;
};

/**
 * Where the saved pin came from (ci-location-verification), under Business Address in the row
 * editor: "Verified on site" with who, when and the accuracy, or "Set in portal" (pins set before
 * ci-location-live-view). A vendor that is not deactivated and not verified on site also gets a
 * "Pending CI" badge in the same row (ci-pending-status D9); without a pin that badge is all there is.
 * Nothing for a deactivated vendor without a pin. The badges and "View store photo" share one row,
 * vertically centred (D9); the button wraps under the badges on narrow widths.
 */
export function LocationSourceBadge({ vendor, onViewPhoto, testID = 'location-source' }: LocationSourceBadgeProps) {
  const theme = useTheme();
  const source = locationSource(vendor);
  const pending = isPendingCi(vendor);
  if (source === 'none' && !pending) return null;
  const verification = vendor.locationVerification ?? null;
  const onSite = source === 'on-site' && verification !== null;
  return (
    <View style={styles.root} testID={testID}>
      <View style={styles.row} testID={`${testID}-row`}>
        {source !== 'none' ? (
          <Badge
            label={onSite ? LOCATION_BADGE_TEXT.onSite : LOCATION_BADGE_TEXT.portal}
            variant={onSite ? 'success' : 'neutral'}
            dot={onSite}
            style={styles.badgeInRow}
            testID={`${testID}-badge`}
          />
        ) : null}
        {pending ? (
          <Badge label={LOCATION_BADGE_TEXT.pendingCi} variant="warning" style={styles.badgeInRow} testID={`${testID}-pending`} />
        ) : null}
        {onSite && verification.hasPhoto && onViewPhoto ? (
          <Button
            label={LOCATION_BADGE_TEXT.viewPhoto}
            icon="photo"
            variant="text"
            size="sm"
            onPress={onViewPhoto}
            style={styles.inlineAction}
            testID={`${testID}-photo`}
          />
        ) : null}
      </View>
      {onSite ? (
        <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]} testID={`${testID}-text`}>
          {verifiedText(verification)}
        </Text>
      ) : null}
    </View>
  );
}
