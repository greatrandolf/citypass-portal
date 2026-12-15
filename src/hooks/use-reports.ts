/**
 * Inspection Reports data hooks (TanStack Query) over `reportService` (inspector-reports-log).
 * Officers only: every query stays idle for other roles. Photos are kept in memory only (never in
 * localStorage or sessionStorage), and dropped 5 minutes after the last screen using them unmounts.
 */
import { useMutation, useQuery, useQueryClient } from '@packages/tanstack/query';

import { useAuth } from '@/hooks/use-auth';
import {
  isValidScanId,
  ReportError,
  reportService,
  type ReportErrorCode,
  type ReportDetail,
  type ReportPhotoVariant,
  type ReportRange,
  type ReportUpdateInput,
} from '@/services';
import { hasRole } from '@/utils/roles';

export const reportKeys = {
  all: ['reports'] as const,
  lists: () => [...reportKeys.all, 'list'] as const,
  list: (range: ReportRange) => [...reportKeys.lists(), range.from, range.to] as const,
  detail: (scanId: string) => [...reportKeys.all, 'detail', scanId] as const,
  photo: (scanId: string, variant: ReportPhotoVariant) => [...reportKeys.all, 'photo', scanId, variant] as const,
};

/** The log refreshes every minute while it is open. */
export const REPORTS_REFETCH_MS = 60_000;
/** How long an unused photo stays in memory (AC18: at most 5 minutes). */
export const REPORT_PHOTO_GC_MS = 5 * 60_000;

/** Answers that a retry cannot change (fix cycle 1, defect 6). */
const FINAL_ERRORS: ReadonlySet<ReportErrorCode> = new Set(['not-found', 'not-authorized', 'invalid']);

/**
 * The client's retry policy (one retry in the app, none under Jest), except that a final answer
 * (`not-found`, `not-authorized`, `invalid`) is never retried.
 */
function useReportRetry() {
  const fallback = useQueryClient().getDefaultOptions().queries?.retry ?? 3;
  return (failureCount: number, error: Error): boolean => {
    if (error instanceof ReportError && FINAL_ERRORS.has(error.code)) return false;
    if (typeof fallback === 'function') return fallback(failureCount, error);
    if (typeof fallback === 'boolean') return fallback;
    return failureCount < fallback;
  };
}

function useIsOfficer(): boolean {
  const { session } = useAuth();
  return hasRole(session?.roles, 'officer');
}

/** Reports in `range` (null = an invalid custom range: no request). */
export function useReportsQuery(range: ReportRange | null) {
  const officer = useIsOfficer();
  return useQuery({
    queryKey: range ? reportKeys.list(range) : [...reportKeys.lists(), 'none'],
    queryFn: () => reportService.list(range as ReportRange),
    enabled: officer && !!range,
    refetchInterval: REPORTS_REFETCH_MS,
    // Keep showing the previous range's rows while a new range loads (no flash of the empty state).
    placeholderData: (previous) => previous,
  });
}

/** One report. An unknown scan ID format sends no request (the screen shows "not available"). */
export function useReportQuery(scanId: string | undefined) {
  const officer = useIsOfficer();
  const valid = isValidScanId(scanId);
  const retry = useReportRetry();
  return useQuery({
    queryKey: reportKeys.detail(valid ? scanId : ''),
    queryFn: () => reportService.get(scanId as string),
    enabled: officer && valid,
    retry,
  });
}

/** The report's photo as a data URI (null without one). Fetched once per screen visit and variant. */
export function useReportPhoto(scanId: string, variant: ReportPhotoVariant, enabled = true) {
  const officer = useIsOfficer();
  const retry = useReportRetry();
  return useQuery({
    queryKey: reportKeys.photo(scanId, variant),
    queryFn: () => reportService.photo(scanId, variant),
    enabled: officer && enabled && isValidScanId(scanId),
    retry,
    staleTime: Infinity,
    gcTime: REPORT_PHOTO_GC_MS,
  });
}

/** Changes the investigation status and/or adds a note; the detail is replaced and the lists refetch. */
export function useUpdateReport() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ scanId, input }: { scanId: string; input: ReportUpdateInput }) => reportService.update(scanId, input),
    onSuccess: (detail: ReportDetail) => {
      client.setQueryData(reportKeys.detail(detail.scanId), detail);
      void client.invalidateQueries({ queryKey: reportKeys.lists() });
    },
  });
}
