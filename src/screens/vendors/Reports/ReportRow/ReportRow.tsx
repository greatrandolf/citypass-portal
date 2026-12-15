import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Badge } from '@packages/ui/Badge';
import { Icon } from '@packages/ui/Icon';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ReportSummary } from '@/services';
import { formatManilaTime } from '@/utils/report-groups';
import { onLinkPress, webHref } from '@/utils/web-link';
import { INVESTIGATION_CONTENT, REPORT_STATUS_CONTENT, reportRowLabel, reporterName, vendorLine } from '@/utils/report-labels';

import { ReportThumb, useThumbUnavailable } from '../ReportThumb';
import { styles } from './styles';

export type ReportRowProps = {
  report: ReportSummary;
  /** >= 1024 px: one table-like line (time | result | vendor | reported by | note | photo | status). */
  wide: boolean;
};

/** One report in the log. The whole row is a link to the report's detail. */
export function ReportRow({ report, wide }: ReportRowProps) {
  const theme = useTheme();
  const status = REPORT_STATUS_CONTENT[report.status];
  const investigation = INVESTIGATION_CONTENT[report.investigationStatus];
  const time = formatManilaTime(report.scannedAt);
  const href = { pathname: '/vendors/reports/[scanId]', params: { scanId: report.scanId } } as const;
  // A real <a href> on web, so Enter opens it too (fix cycle 1, defect 1).
  const open = onLinkPress(() => router.push(href));
  // Fix cycle 1, defect 8: a photo that cannot be loaded is announced too.
  const photoUnavailable = useThumbUnavailable(report.scanId, report.hasPhoto);
  const label = `${reportRowLabel(report)}${report.hasPhoto ? (photoUnavailable ? ', photo unavailable' : '') : ', no photo'}`;

  const result = (
    <View style={styles.result}>
      <Icon name={status.icon} size={18} color={theme.error} />
      <Text style={[Typography.labelLg, { color: theme.error }]} numberOfLines={1}>
        {status.label}
      </Text>
    </View>
  );
  const badge = <Badge label={investigation.label} variant={investigation.badge} />;

  return (
    <Pressable
      {...webHref(href)}
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={open}
      testID={`report-row-${report.scanId}`}
      style={({ pressed, hovered }) => [
        styles.root,
        wide ? styles.wide : styles.compact,
        { backgroundColor: pressed || hovered ? theme.surfaceContainer : theme.surfaceContainerLowest, borderColor: theme.outlineVariant },
      ]}>
      {wide ? (
        <>
          <Text style={[Typography.monoMd, styles.colTime, { color: theme.onSurface }]}>{time}</Text>
          <View style={styles.colResult}>{result}</View>
          <Text style={[Typography.bodyMd, styles.colVendor, { color: theme.onSurface }]} numberOfLines={2}>
            {vendorLine(report)}
          </Text>
          <Text style={[Typography.bodyMd, styles.colReporter, { color: theme.onSurfaceVariant }]} numberOfLines={2}>
            {`Reported by ${reporterName(report)}`}
          </Text>
          <Text style={[Typography.bodyMd, styles.colNote, { color: theme.onSurfaceVariant }]} numberOfLines={2}>
            {report.notePreview ?? ''}
          </Text>
          <ReportThumb scanId={report.scanId} hasPhoto={report.hasPhoto} />
          <View style={styles.colStatus}>{badge}</View>
        </>
      ) : (
        <>
          <ReportThumb scanId={report.scanId} hasPhoto={report.hasPhoto} />
          <View style={styles.body}>
            <View style={styles.line}>
              <Text style={[Typography.monoMd, { color: theme.onSurface }]}>{time}</Text>
              {result}
            </View>
            <Text style={[Typography.titleMd, { color: theme.onSurface }]} numberOfLines={2}>
              {vendorLine(report)}
            </Text>
            <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{`Reported by ${reporterName(report)}`}</Text>
            {report.notePreview ? (
              <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]} numberOfLines={2}>
                {report.notePreview}
              </Text>
            ) : null}
            <View style={styles.line}>{badge}</View>
          </View>
        </>
      )}
    </Pressable>
  );
}
