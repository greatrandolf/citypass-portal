import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import Head from 'expo-router/head';
import type { ReactNode } from 'react';
import { ActivityIndicator, Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner, type BannerVariant } from '@packages/ui/Banner';
import { BrandMark } from '@packages/ui/BrandMark';
import { Button } from '@packages/ui/Button';
import { InitialsAvatar } from '@packages/ui/InitialsAvatar';

import { DocumentTitle } from '@/components/DocumentTitle';
import { Typography } from '@/constants/theme';
import { usePublicPass } from '@/hooks/use-public-pass';
import { useTheme } from '@/hooks/use-theme';
import type { PublicPass, PublicPassStatus } from '@/services';
import { formatDisplayDate } from '@/utils/dates';

import { styles } from './styles';

export const NOT_FOUND_TEXT = 'This code is not valid or has been replaced.';

const PHOTO_SIZE = 184;

const STATUS: Record<PublicPassStatus, { variant: BannerVariant; title: string; message: string }> = {
  valid: { variant: 'success', title: 'Valid ID', message: 'Accredited by Cebu City.' },
  expired: { variant: 'error', title: 'Expired ID', message: 'This ID is past its expiry date.' },
  revoked: { variant: 'error', title: 'Revoked ID', message: 'This ID has been cancelled.' },
};

/**
 * `/v#<qrToken>`: the page a normal phone camera opens from a vendor's ID card. Open to everyone,
 * signed in or not. Expo Router keeps the URL fragment as the `#` param; unlike `/activate` it stays
 * in the address bar, so reload, back and share work.
 */
export function PublicPassScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { '#': token } = useLocalSearchParams<{ '#'?: string }>();
  const { status, pass, retry } = usePublicPass(token || null);

  let body: ReactNode;
  if (status === 'loading') {
    body = (
      <View style={styles.loading} accessible accessibilityRole="progressbar" accessibilityLabel="Loading vendor details">
        <ActivityIndicator color={theme.primary} />
        <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>Loading vendor details…</Text>
      </View>
    );
  } else if (status === 'ok') {
    body = <PassDetails pass={pass} />;
  } else if (status === 'not-found') {
    body = <Banner variant="error" message={NOT_FOUND_TEXT} testID="public-pass-not-found" />;
  } else {
    body = (
      <>
        <Banner
          variant="error"
          message="The vendor's details could not be loaded. Check your connection and try again."
          testID="public-pass-error"
        />
        <Button label="Try again" icon="refresh" variant="secondary" fullWidth onPress={retry} />
      </>
    );
  }

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      {/* The vendor's name stays out of the tab title, and the page out of search engines. */}
      <DocumentTitle title="Vendor ID" />
      {Platform.OS === 'web' ? (
        <Head>
          <meta name="robots" content="noindex" />
        </Head>
      ) : null}
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
        <View style={[styles.card, { backgroundColor: theme.surfaceContainerLowest, borderColor: theme.outlineVariant }]}>
          <View style={[styles.header, { backgroundColor: theme.primary }]}>
            <BrandMark size={44} accessibilityLabel="City of Cebu seal" />
            <View style={styles.headerText}>
              <Text accessibilityRole="header" aria-level={1} style={[Typography.titleLgDisplay, { color: theme.onPrimary }]}>
                Cebu City Vendor ID
              </Text>
              <Text style={[Typography.bodyMd, styles.subtitle, { color: theme.onPrimary }]}>CityPass Cebu</Text>
            </View>
          </View>
          <View style={[styles.rule, { backgroundColor: theme.secondaryContainer }]} />
          <View style={styles.body}>{body}</View>
        </View>
      </ScrollView>
    </View>
  );
}

function PassDetails({ pass }: { pass: PublicPass }) {
  const theme = useTheme();
  const rows = [
    ['Association', pass.associationName],
    ['Type of business', pass.businessType],
    ['Valid until', formatDisplayDate(pass.expiryDate)],
  ] as const;
  return (
    <>
      <Banner {...STATUS[pass.status]} testID="public-pass-status" />
      <View style={styles.identity}>
        <View style={[styles.photoFrame, { borderColor: theme.secondaryContainer }]}>
          {pass.photo ? (
            <Image
              source={{ uri: pass.photo }}
              contentFit="cover"
              accessibilityLabel={`Photo of ${pass.fullName}`}
              style={{ width: PHOTO_SIZE, height: PHOTO_SIZE }}
            />
          ) : (
            <InitialsAvatar name={pass.fullName} size={PHOTO_SIZE} style={styles.initials} />
          )}
        </View>
        <Text
          accessibilityRole="header"
          aria-level={2}
          style={[Typography.headlineMd, styles.center, styles.name, { color: theme.onSurface }]}>
          {pass.fullName}
        </Text>
        <Text selectable style={[Typography.monoMd, { color: theme.primary }]}>
          {pass.id}
        </Text>
      </View>
      <View style={[styles.details, { borderTopColor: theme.outlineVariant }]}>
        {rows.map(([label, value]) => (
          <View key={label} style={[styles.row, { borderBottomColor: theme.outlineVariant }]}>
            <Text style={[Typography.labelMd, { color: theme.onSurfaceVariant }]}>{label}</Text>
            <Text style={[Typography.bodyLg, { color: theme.onSurface }]}>{value || '—'}</Text>
          </View>
        ))}
      </View>
      <Text style={[Typography.bodyMd, styles.center, { color: theme.onSurfaceVariant }]}>
        Check that the photo and details match the ID card and the person wearing it.
      </Text>
    </>
  );
}
