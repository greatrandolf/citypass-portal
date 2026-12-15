import { router, useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, Linking, Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge, type BadgeVariant } from '@packages/ui/Badge';
import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { Card } from '@packages/ui/Card';
import { Icon } from '@packages/ui/Icon';
import { useBreakpoint } from '@packages/responsive';

import { DocumentTitle } from '@/components/DocumentTitle';
import { Typography } from '@/constants/theme';
import { useReportQuery } from '@/hooks/use-reports';
import { useTheme } from '@/hooks/use-theme';
import { isValidScanId, ReportError, REPORT_ERROR_MESSAGES, type ReportDetail, type ReportVendor } from '@/services';
import { formatDisplayDate, formatManilaDateTime } from '@/utils/dates';
import {
  fieldCheckText,
  formatLocation,
  mapsUrl,
  offSiteText,
  METHOD_LABELS,
  ownerCaution,
  REPORT_STATUS_CONTENT,
  reporterName,
  vendorLine,
} from '@/utils/report-labels';
import { onLinkPress, webExternalHref, webHref } from '@/utils/web-link';

import { InvestigationPanel } from './InvestigationPanel';
import { NoteHistory } from './NoteHistory';
import { ReportPhoto } from './ReportPhoto';
import { styles } from './styles';

export const REPORT_DETAIL_TEXT = {
  title: 'Inspection Report',
  notAvailable: 'This report is no longer available.',
  loading: 'Loading report',
  loadError: 'The report could not be loaded.',
  back: 'All reports',
} as const;

// Real anchors on web, so the keyboard can activate these links (fix cycle 1, defect 1).
const REPORTS_HREF = '/vendors/reports';
const goBack = onLinkPress(() => router.navigate(REPORTS_HREF));

/**
 * One inspection report (inspector-reports-log step 9): the captured photo, the scan and report
 * details, the investigation workflow and its history. Two columns from 1024 px (photo left);
 * one column below (photo, summary, investigation, history).
 */
/** The QR owner's pass badge: Revoked pass, Pending CI (not verified on site; ci-pending-status) or Active pass. */
export function reportVendorBadge(vendor: Pick<ReportVendor, 'status' | 'locationVerified'>): { label: string; variant: BadgeVariant } {
  if (vendor.status === 'revoked') return { label: 'Revoked pass', variant: 'error' };
  if (vendor.locationVerified === false) return { label: 'Pending CI', variant: 'warning' };
  return { label: 'Active pass', variant: 'success' };
}

export function ReportDetailScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { isFormTwoCol, hasSidebar } = useBreakpoint();
  const { scanId } = useLocalSearchParams<{ scanId: string }>();
  const valid = isValidScanId(scanId);
  const query = useReportQuery(scanId);

  const notFound = !valid || (query.error instanceof ReportError && query.error.code === 'not-found');

  let body: ReactNode;
  if (notFound) {
    body = (
      <View style={styles.state} testID="report-not-available">
        <Icon name="report" size={32} color={theme.onSurfaceVariant} />
        <Text accessibilityRole="header" aria-level={1} style={[Typography.titleLg, styles.center, { color: theme.onSurface }]}>
          {REPORT_DETAIL_TEXT.notAvailable}
        </Text>
      </View>
    );
  } else if (query.isError && !query.data) {
    const message = query.error instanceof ReportError ? query.error.message : REPORT_ERROR_MESSAGES.unknown;
    body = (
      <Banner variant="error" message={`${REPORT_DETAIL_TEXT.loadError} ${message}`} testID="report-error">
        <Button label="Retry" variant="outline" size="sm" icon="refresh" onPress={() => void query.refetch()} style={styles.retry} />
      </Banner>
    );
  } else if (!query.data) {
    body = (
      <View style={styles.state} accessible accessibilityRole="progressbar" accessibilityLabel={REPORT_DETAIL_TEXT.loading} aria-busy testID="report-loading">
        <ActivityIndicator color={theme.primary} />
      </View>
    );
  } else {
    body = <ReportBody report={query.data} wide={hasSidebar} />;
  }

  const title = query.data ? `${REPORT_STATUS_CONTENT[query.data.status].label} — Report` : notFound ? 'Report not found' : REPORT_DETAIL_TEXT.title;

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={[isFormTwoCol ? styles.content : styles.contentCompact, { paddingBottom: insets.bottom + 24 }]}>
      <DocumentTitle title={title} />
      <View style={styles.page}>
        <Button
          label={REPORT_DETAIL_TEXT.back}
          role="link"
          linkProps={webHref(REPORTS_HREF)}
          variant="text"
          icon="arrow-back"
          onPress={goBack}
          style={styles.back}
          testID="report-back"
        />
        {body}
      </View>
    </ScrollView>
  );
}

function ReportBody({ report, wide }: { report: ReportDetail; wide: boolean }) {
  const status = REPORT_STATUS_CONTENT[report.status];
  const photo = <ReportPhoto scanId={report.scanId} hasPhoto={report.hasPhoto} resultTitle={status.title} wide={wide} />;
  const summary = <SummaryCard report={report} />;
  const investigation = (
    <Card>
      <InvestigationPanel report={report} />
    </Card>
  );
  const history = (
    <Card>
      <NoteHistory notes={report.notes} />
    </Card>
  );
  if (wide) {
    return (
      <View style={styles.columns} testID="report-two-columns">
        <View style={styles.photoColumn}>{photo}</View>
        <View style={styles.detailColumn}>
          {summary}
          {investigation}
          {history}
        </View>
      </View>
    );
  }
  return (
    <View style={styles.stack} testID="report-one-column">
      {photo}
      {summary}
      {investigation}
      {history}
    </View>
  );
}

function Row({ label, children, testID }: { label: string; children: ReactNode; testID?: string }) {
  const theme = useTheme();
  return (
    <View style={styles.row} testID={testID}>
      <Text style={[Typography.labelMd, styles.rowLabel, { color: theme.onSurfaceVariant }]}>{label}</Text>
      <View style={styles.rowValue}>
        {typeof children === 'string' ? <Text style={[Typography.bodyMd, { color: theme.onSurface }]}>{children}</Text> : children}
      </View>
    </View>
  );
}

function SummaryCard({ report }: { report: ReportDetail }) {
  const theme = useTheme();
  const status = REPORT_STATUS_CONTENT[report.status];
  const vendor = report.vendor;
  const location = report.location;
  const caution = ownerCaution(report.status);
  return (
    <Card style={styles.card} testID="report-summary">
      <View style={styles.resultRow}>
        <View style={[styles.resultIcon, { backgroundColor: theme.errorContainer }]}>
          <Icon name={status.icon} size={24} color={theme.onErrorContainer} />
        </View>
        <View style={styles.resultText}>
          <Text accessibilityRole="header" aria-level={1} style={[Typography.titleLg, { color: theme.onSurface }]}>
            {status.title}
          </Text>
          <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{vendorLine(report)}</Text>
        </View>
      </View>
      {caution ? (
        <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]} testID="report-owner-caution">
          {caution}
        </Text>
      ) : null}
      <Row label="Scanned at">{`${formatManilaDateTime(report.scannedAt) ?? ''} (Manila)`}</Row>
      <Row label="Reported at">{`${formatManilaDateTime(report.reportedAt) ?? ''} (Manila)`}</Row>
      <Row label="Checked ID">{report.checkedId ?? 'None (QR could not be read)'}</Row>
      <Row label="Printed ID">{report.printedId ?? 'Not entered'}</Row>
      <Row label="Method">{METHOD_LABELS[report.method]}</Row>
      {report.fieldChecks && report.fieldChecks.length > 0 ? (
        <Row label="Card check" testID="report-field-checks">
          <View style={styles.checks}>
            {report.fieldChecks.map((check) => (
              <Text key={check.field} style={[Typography.bodyMd, { color: check.status === 'mismatch' ? theme.error : theme.onSurface }]}>
                {fieldCheckText(check)}
              </Text>
            ))}
          </View>
        </Row>
      ) : null}
      <Row label="QR code owner" testID="report-vendor">
        {vendor ? (
          <View style={styles.vendor}>
            <Text style={[Typography.titleMd, { color: theme.onSurface }]}>{vendor.fullName}</Text>
            <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{`${vendor.associationName} · ${vendor.businessType}`}</Text>
            <View style={styles.inline}>
              <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{`Expires ${formatDisplayDate(vendor.expiryDate) ?? vendor.expiryDate}`}</Text>
              <Badge {...reportVendorBadge(vendor)} />
            </View>
            <Button
              label="Open vendor pass"
              role="link"
              linkProps={webHref({ pathname: '/vendors/[id]', params: { id: vendor.id } })}
              variant="outline"
              size="sm"
              icon="qr"
              onPress={onLinkPress(() => router.navigate({ pathname: '/vendors/[id]', params: { id: vendor.id } }))}
              style={styles.inlineButton}
              testID="report-open-pass"
            />
          </View>
        ) : (
          'No registered vendor'
        )}
      </Row>
      <Row label="Reported by">{reporterName(report)}</Row>
      <Row label="Inspector's note" testID="report-note">
        {report.note ?? 'No note'}
      </Row>
      {report.offSite ? (
        <Row label="Designated location" testID="report-off-site">
          <View style={styles.vendor}>
            <Text style={[Typography.bodyMd, { color: theme.onSurface }]}>{offSiteText(report.offSite)}</Text>
            <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>
              {`Pinned at ${formatLocation({ ...report.offSite.designated, accuracyM: null })}`}
            </Text>
            <Button
              label="Open pinned location"
              role="link"
              variant="outline"
              size="sm"
              icon="open-in-new"
              accessibilityHint="Opens Google Maps in a new tab"
              linkProps={webExternalHref(mapsUrl(report.offSite.designated))}
              onPress={Platform.OS === 'web' ? undefined : () => void Linking.openURL(mapsUrl(report.offSite!.designated))}
              style={styles.inlineButton}
              testID="report-open-pin"
            />
          </View>
        </Row>
      ) : null}
      <Row label="Location" testID="report-location">
        {location ? (
          <View style={styles.vendor}>
            <Text style={[Typography.bodyMd, { color: theme.onSurface }]}>{formatLocation(location)}</Text>
            <Button
              label="Open in Google Maps"
              role="link"
              variant="outline"
              size="sm"
              icon="open-in-new"
              accessibilityHint="Opens Google Maps in a new tab"
              // Web: an <a target="_blank"> the browser opens itself (click or Enter); native: the maps app.
              linkProps={webExternalHref(mapsUrl(location))}
              onPress={Platform.OS === 'web' ? undefined : () => void Linking.openURL(mapsUrl(location))}
              style={styles.inlineButton}
              testID="report-open-map"
            />
          </View>
        ) : (
          'Not recorded'
        )}
      </Row>
    </Card>
  );
}
