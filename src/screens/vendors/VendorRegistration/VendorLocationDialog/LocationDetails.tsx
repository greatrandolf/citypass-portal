import { Linking, Platform, Text, View } from 'react-native';

import { Badge } from '@packages/ui/Badge';
import { Button } from '@packages/ui/Button';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { VendorLocationLive } from '@/services';
import { displayBusinessLocation, parseBusinessLocation } from '@/utils/business-location';
import { locationSource, verifiedDateTime } from '@/utils/location-source';
import { mapsUrl } from '@/utils/report-labels';
import { webExternalHref } from '@/utils/web-link';

import { LOCATION_BADGE_TEXT } from '../LocationSourceBadge';
import { styles } from './styles';

export const LOCATION_DETAILS_TEXT = {
  live: 'Live',
  connecting: 'Connecting…',
  openMaps: 'Open in Google Maps',
  noAddress: 'No business address',
} as const;

export type LocationDetailsProps = {
  vendorId: string;
  vendorName: string;
  live: VendorLocationLive;
  /** True until the server confirms the data. */
  fromCache: boolean;
  testID?: string;
};

/** Under the map and photo: who and where, the source, the verification and the live status. */
export function LocationDetails({ vendorId, vendorName, live, fromCache, testID = 'location-details' }: LocationDetailsProps) {
  const theme = useTheme();
  const pin = parseBusinessLocation(live.businessLocation);
  const source = locationSource(live);
  const verification = source === 'on-site' ? live.locationVerification : null;
  const muted = [Typography.bodyMd, { color: theme.onSurfaceVariant }];
  const strong = [Typography.bodyMd, { color: theme.onSurface }];
  const when = verification ? verifiedDateTime(verification.at) : null;

  return (
    <View style={styles.details} testID={testID}>
      <View style={styles.detailsHeader}>
        <View style={styles.detailsTitle}>
          <Text style={[Typography.titleMd, { color: theme.onSurface }]}>{vendorName}</Text>
          <Text style={muted} testID={`${testID}-id`}>
            {vendorId}
          </Text>
        </View>
        <View
          style={styles.status}
          accessible
          accessibilityLabel={fromCache ? LOCATION_DETAILS_TEXT.connecting : LOCATION_DETAILS_TEXT.live}
          testID={`${testID}-status`}>
          <View style={[styles.statusDot, { backgroundColor: fromCache ? theme.outline : theme.success }]} />
          <Text style={muted}>{fromCache ? LOCATION_DETAILS_TEXT.connecting : LOCATION_DETAILS_TEXT.live}</Text>
        </View>
      </View>
      <Text style={strong} testID={`${testID}-address`}>
        {live.businessAddress.trim() || LOCATION_DETAILS_TEXT.noAddress}
      </Text>
      {source !== 'none' ? (
        <View style={styles.detailsRow}>
          <Badge
            label={verification ? LOCATION_BADGE_TEXT.onSite : LOCATION_BADGE_TEXT.portal}
            variant={verification ? 'success' : 'neutral'}
            dot={!!verification}
            style={styles.badgeInRow}
            testID={`${testID}-badge`}
          />
        </View>
      ) : null}
      {verification ? (
        <View style={styles.detailsRow} testID={`${testID}-verification`}>
          <Text style={strong}>{`Verified on site by ${verification.byName.trim() || 'an inspector'}`}</Text>
          {when ? <Text style={muted}>{when}</Text> : null}
          <Text style={muted}>{`Accuracy ±${Math.ceil(verification.accuracyM)} m`}</Text>
        </View>
      ) : null}
      {pin ? (
        <View style={styles.detailsRow}>
          <Text style={[Typography.bodyMd, styles.mono, { color: theme.onSurface }]} testID={`${testID}-coords`}>
            {displayBusinessLocation(pin)}
          </Text>
          <Button
            label={LOCATION_DETAILS_TEXT.openMaps}
            role="link"
            variant="outline"
            size="sm"
            icon="open-in-new"
            accessibilityHint="Opens Google Maps in a new tab"
            // Web: an <a target="_blank"> the browser opens itself (click or Enter); native: the maps app.
            linkProps={webExternalHref(mapsUrl(pin))}
            onPress={Platform.OS === 'web' ? undefined : () => void Linking.openURL(mapsUrl(pin))}
            style={styles.inlineAction}
            testID={`${testID}-maps`}
          />
        </View>
      ) : null}
    </View>
  );
}
