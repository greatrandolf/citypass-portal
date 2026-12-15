import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, useWindowDimensions, View } from 'react-native';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { Dialog } from '@packages/ui/Dialog';
import { useBreakpoint } from '@packages/responsive';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useVendorLiveLocation } from '@/hooks/use-vendors';
import type { VendorLocationLive } from '@/services';
import { parseBusinessLocation } from '@/utils/business-location';

import { LocationMap } from '../LocationPicker';
import { LocationDetails } from './LocationDetails';
import { StorePhotoView } from './StorePhotoView';
import { styles } from './styles';

export const VENDOR_LOCATION_TEXT = {
  title: 'Business location',
  loading: 'Loading location…',
  failed: 'The location could not be loaded.',
  missing: 'Vendor not found.',
  noPin: 'No location yet. An inspector sets it with CI Location in the app.',
  noPhoto: 'No store photo yet',
  updated: 'Location updated',
} as const;

/** Widest the dialog gets on a desktop browser (D5). */
export const LOCATION_DIALOG_MAX_WIDTH = 1100;
/** At this window width and up, the map and the photo sit side by side; below, they stack. */
export const LOCATION_DIALOG_ROW_MIN_WIDTH = 900;

/** Pane height: the window height minus the dialog chrome and details, between 280 and 520. */
export function locationPaneHeight(windowHeight: number): number {
  return Math.min(520, Math.max(280, windowHeight - 360));
}

export type VendorLocationDialogProps = {
  vendorId: string;
  vendorName: string;
  onClose: () => void;
  testID?: string;
};

/** What a change worth announcing looks like: the pin or the verification. */
function changeKey(live: VendorLocationLive | null): string | null {
  if (!live) return null;
  return `${live.businessLocation ?? ''}|${live.locationVerification?.at ?? ''}`;
}

/**
 * The vendor's business location, view-only and live (ci-location-live-view): the map and the
 * storefront photo side by side (stacked on narrow widths), the details below. Mount it only while
 * open: it listens to `vendors/{id}` from mount to unmount, so a CI Location save moves the marker,
 * updates the details and loads the new photo without a reload, and closing it stops listening.
 */
export function VendorLocationDialog({ vendorId, vendorName, onClose, testID = 'vendor-location-dialog' }: VendorLocationDialogProps) {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const { isFormTwoCol } = useBreakpoint();
  const location = useVendorLiveLocation(vendorId);
  const sideBySide = width >= LOCATION_DIALOG_ROW_MIN_WIDTH;
  const paneHeight = locationPaneHeight(height);

  // "Location updated" for screen readers when the pin or the verification changes while open.
  const [announcement, setAnnouncement] = useState('');
  const lastKey = useRef<string | null>(null);
  const key = location.status === 'ready' ? changeKey(location.live) : null;
  useEffect(() => {
    if (key === null) return;
    const previous = lastKey.current;
    lastKey.current = key;
    if (previous !== null && previous !== key) setAnnouncement(VENDOR_LOCATION_TEXT.updated);
  }, [key]);

  const muted = [Typography.bodyMd, { color: theme.onSurfaceVariant }];
  let body;
  if (location.status === 'loading') {
    body = (
      <View style={styles.state} testID={`${testID}-loading`}>
        <ActivityIndicator color={theme.primary} />
        <Text style={muted}>{VENDOR_LOCATION_TEXT.loading}</Text>
      </View>
    );
  } else if (location.status === 'error') {
    body = (
      <Banner variant="error" message={VENDOR_LOCATION_TEXT.failed} testID={`${testID}-error`}>
        <Button label="Retry" variant="outline" size="sm" icon="refresh" onPress={location.retry} style={styles.retry} testID={`${testID}-retry`} />
      </Banner>
    );
  } else if (location.status === 'missing' || !location.live) {
    body = (
      <View style={styles.state} testID={`${testID}-missing`}>
        <Text style={muted}>{VENDOR_LOCATION_TEXT.missing}</Text>
      </View>
    );
  } else {
    const { live } = location;
    const pin = parseBusinessLocation(live.businessLocation);
    const verification = live.locationVerification;
    body = (
      <View style={styles.content}>
        {pin ? (
          <View style={sideBySide ? styles.panesRow : styles.panesColumn} testID={`${testID}-panes`}>
            <View style={styles.paneSlot} testID={`${testID}-map`}>
              <LocationMap value={pin} height={paneHeight} label={`Map of ${vendorName}'s business location`} />
            </View>
            <View style={styles.paneSlot} testID={`${testID}-photo-pane`}>
              {verification?.hasPhoto ? (
                <StorePhotoView
                  vendorId={vendorId}
                  vendorName={vendorName}
                  verifiedAt={verification.at}
                  height={paneHeight}
                  testID={`${testID}-store-photo`}
                />
              ) : (
                <View
                  style={[styles.pane, styles.centered, { height: paneHeight, backgroundColor: theme.surfaceContainerLow, borderColor: theme.outlineVariant }]}
                  testID={`${testID}-no-photo`}>
                  <Text style={muted}>{VENDOR_LOCATION_TEXT.noPhoto}</Text>
                </View>
              )}
            </View>
          </View>
        ) : (
          <View style={[styles.state, styles.noPin, { backgroundColor: theme.surfaceContainerLow, borderColor: theme.outlineVariant }]} testID={`${testID}-no-pin`}>
            <Text style={muted}>{VENDOR_LOCATION_TEXT.noPin}</Text>
          </View>
        )}
        <LocationDetails vendorId={vendorId} vendorName={vendorName} live={live} fromCache={location.fromCache} testID={`${testID}-details`} />
      </View>
    );
  }

  return (
    <Dialog
      visible
      title={VENDOR_LOCATION_TEXT.title}
      onRequestClose={onClose}
      maxWidth={LOCATION_DIALOG_MAX_WIDTH}
      fullScreen={!isFormTwoCol}
      testID={testID}>
      {body}
      <Text accessibilityLiveRegion="polite" aria-live="polite" style={styles.srOnly} testID={`${testID}-announcer`}>
        {announcement}
      </Text>
    </Dialog>
  );
}
