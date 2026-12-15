import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, Text, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge, type BadgeVariant } from '@packages/ui/Badge';
import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { Card } from '@packages/ui/Card';
import { QrCode } from '@packages/ui/QrCode';
import { useBreakpoint } from '@packages/responsive';

import { DocumentTitle } from '@/components/DocumentTitle';
import { IdCard } from '@/components/IdCard';
import { IdCardBack } from '@/components/IdCardBack';
import { Colors, Typography } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { toIdCardData, useVendorWorkspace } from '@/hooks/use-vendor-workspace';
import { useVendorQuery } from '@/hooks/use-vendors';
import type { Vendor } from '@/services';
import { ageOn, formatDisplayDate, formatDisplayTimestamp } from '@/utils/dates';
import { getExpiryStatus } from '@/utils/expiry';
import { CARD_STATUS_LABEL, cardStatus, isPendingCi, type CardStatus } from '@/utils/vendor-display-status';
import { QR_PLACEHOLDER_TEXT } from '@/utils/id-card-html';
import { vendorQrPayload } from '@/utils/vendor-link';

import { styles } from './styles';

const STATUS_VARIANT: Record<CardStatus, BadgeVariant> = {
  active: 'success',
  'pending-ci': 'warning',
  'expiring-soon': 'warning',
  expired: 'error',
};

/** Pass QR size; at least 200 px so it scans from a phone at arm's length. */
export const PASS_QR_SIZE = 220;

const NOT_RECORDED = '—';

export function formatPhone(n: string | null): string {
  if (!n) return NOT_RECORDED;
  return /^09\d{9}$/.test(n) ? `${n.slice(0, 4)} ${n.slice(4, 7)} ${n.slice(7)}` : n;
}

/** "Mar 04, 1985 (age 41)", or "—" when not recorded. */
export function formatBirthDate(birthDate: string | null, today: Date): string {
  if (!birthDate) return NOT_RECORDED;
  const shown = formatDisplayDate(birthDate) ?? birthDate;
  const age = ageOn(birthDate, today);
  return age === null ? shown : `${shown} (age ${age})`;
}

const SEX_LABEL = { F: 'Female', M: 'Male' } as const;

export function VendorPassScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { isFormTwoCol, isTwoColumn } = useBreakpoint();
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useVendorQuery(id);
  const { printCards, isPrinting, notice, setNotice } = useVendorWorkspace();
  // The portal is officer-only, but personal details stay behind the signed-in officer check.
  const { session } = useAuth();
  const vendor = query.data;
  // Both sides of one physical card: the back takes the front's measured height.
  const [frontHeight, setFrontHeight] = useState<number>();
  const onFrontLayout = (e: LayoutChangeEvent) => setFrontHeight(e.nativeEvent.layout.height);

  const back = (
    <Button
      label="Back to Registration"
      icon="arrow-back"
      variant="outline"
      role="link"
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/vendors'))}
    />
  );

  let body: ReactNode;
  if (query.isPending) {
    body = (
      <View style={styles.state} accessibilityRole="progressbar" accessibilityLabel="Loading vendor pass">
        <ActivityIndicator color={theme.primary} />
      </View>
    );
  } else if (query.isError) {
    body = (
      <Banner variant="error" message="This vendor pass could not be loaded.">
        <Button label="Retry" icon="refresh" size="sm" variant="outline" onPress={() => void query.refetch()} />
      </Banner>
    );
  } else if (!vendor) {
    body = (
      <Card style={styles.state}>
        <Text accessibilityRole="header" style={[Typography.headlineMd, { color: theme.onSurface }]}>
          Vendor not found
        </Text>
        <Text style={[Typography.bodyMd, styles.centerText, { color: theme.onSurfaceVariant }]}>
          No vendor has the ID {id ?? ''}. Check the ID or go back to the registration queue.
        </Text>
      </Card>
    );
  } else {
    // ci-pending-status: Active only once verified on site; a deactivated vendor is never Pending CI (D2).
    const status = cardStatus(getExpiryStatus(vendor.expiryDate, new Date(), vendor.issuedAt), !isPendingCi(vendor));
    const cardData = toIdCardData(vendor);
    // Front and back: side by side when the column fits both, otherwise the back below the front.
    const card = (
      <View style={styles.cardPair} testID="pass-card-sides">
        <View style={styles.cardSide}>
          <IdCard data={cardData} onLayout={onFrontLayout} testID="pass-card-front" />
        </View>
        <View style={styles.cardSide}>
          <IdCardBack
            data={cardData}
            style={[styles.cardBack, frontHeight ? { minHeight: frontHeight } : null]}
            testID="pass-card-back"
          />
        </View>
      </View>
    );
    const details = (
      <Card>
        <View style={styles.qrBlock}>
          <View style={[styles.qrFrame, { borderColor: theme.outlineVariant, backgroundColor: Colors.light.qrLight }]}>
            {vendor.qrToken ? (
              <QrCode
                testID="pass-qr"
                size={PASS_QR_SIZE}
                payload={vendorQrPayload(vendor.qrToken)}
                accessibilityLabel={`Verification QR code for ${vendor.id}`}
              />
            ) : (
              <View style={[styles.qrPlaceholder, { width: PASS_QR_SIZE, height: PASS_QR_SIZE }]}>
                <Text style={[Typography.bodyMd, styles.centerText, { color: theme.onSurfaceVariant }]}>
                  {QR_PLACEHOLDER_TEXT}
                </Text>
              </View>
            )}
          </View>
          <Text style={[Typography.monoMd, { color: theme.primary }]}>{vendor.id}</Text>
        </View>
        <View style={styles.details}>
          <Detail label="Status">
            {status ? <Badge variant={STATUS_VARIANT[status]} label={CARD_STATUS_LABEL[status]} testID="pass-status" /> : null}
          </Detail>
          <Detail label="Association" value={vendor.associationName || vendor.associationCode || NOT_RECORDED} />
          <Detail label="Type of business" value={vendor.businessType || NOT_RECORDED} />
          <Detail label="Business address" value={vendor.businessAddress || NOT_RECORDED} />
          <Detail label="Contact number" value={formatPhone(vendor.contactNumber)} />
          <Detail label="Issued" value={formatDisplayTimestamp(vendor.issuedAt) ?? NOT_RECORDED} />
        </View>
        {session ? <VendorDetails vendor={vendor} /> : null}
        <Button
          label="Print ID Card"
          icon="print"
          loading={isPrinting}
          loadingLabel="Preparing print…"
          onPress={() => void printCards([cardData], 'print')}
        />
      </Card>
    );
    body = isTwoColumn ? (
      <View style={styles.columns}>
        <View style={styles.column}>{card}</View>
        <View style={styles.column}>{details}</View>
      </View>
    ) : (
      <>
        {card}
        {details}
      </>
    );
  }

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[isFormTwoCol ? styles.content : styles.contentCompact, { paddingBottom: insets.bottom + 24 }]}>
      <DocumentTitle
        title={vendor ? `${vendor.fullName} — Pass` : query.isPending || query.isError ? 'Vendor pass' : 'Vendor not found'}
      />
      <View style={styles.page}>
        <View style={styles.header}>
          {back}
          <Text accessibilityRole="header" aria-level={1} style={[Typography.headlineLg, { color: theme.onSurface }]}>
            Profile & QR Pass View
          </Text>
          {vendor ? (
            <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>
              {[vendor.fullName, vendor.associationName, vendor.businessType].filter(Boolean).join(' · ')}
            </Text>
          ) : null}
        </View>
        {notice ? <Banner variant={notice.variant} message={notice.message} onDismiss={() => setNotice(null)} /> : null}
        {body}
      </View>
    </ScrollView>
  );
}

function Detail({ label, value, children }: { label: string; value?: string; children?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.detailRow}>
      <Text style={[Typography.labelSm, { color: theme.onSurfaceVariant }]}>{label}</Text>
      {value !== undefined ? <Text style={[Typography.bodyLg, { color: theme.onSurface }]}>{value}</Text> : children}
    </View>
  );
}

/** Personal details from the association list (officers only; never sent to the scanner). */
function VendorDetails({ vendor }: { vendor: Vendor }) {
  const theme = useTheme();
  return (
    <View style={[styles.personal, { borderTopColor: theme.outlineVariant }]} testID="vendor-details">
      <Text accessibilityRole="header" style={[Typography.titleMd, { color: theme.onSurface }]}>
        Vendor details
      </Text>
      <View style={styles.details}>
        <Detail label="Date of birth" value={formatBirthDate(vendor.birthDate, new Date())} />
        <Detail label="Sex" value={vendor.sex ? SEX_LABEL[vendor.sex] : NOT_RECORDED} />
        <Detail label="Civil status" value={vendor.civilStatus ?? NOT_RECORDED} />
        <Detail label="Place of birth" value={vendor.birthPlace ?? NOT_RECORDED} />
        <Detail label="Residential address" value={vendor.residentialAddress ?? NOT_RECORDED} />
        <Detail label="Registered barangay" value={vendor.registeredBarangay ?? NOT_RECORDED} />
      </View>
    </View>
  );
}
