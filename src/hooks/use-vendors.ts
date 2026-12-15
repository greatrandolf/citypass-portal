/** Vendor data hooks (TanStack Query) over `vendorService`. */
import { useCallback, useEffect, useState } from 'react';

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@packages/tanstack/query';

import { useAuth } from '@/hooks/use-auth';
import {
  IMPORT_PROGRESS_START,
  runBatchedImport,
  type ImportProgress,
  type ImportStop,
} from '@/hooks/import-orchestrator';
import {
  pickSpreadsheet,
  readWorkbook,
  VendorError,
  vendorService,
  type ImportResult,
  type NewVendorInput,
  type RowRef,
  type Vendor,
  type VendorLocationLive,
  type VendorLocationPhotoVariant,
  type VendorUpdateInput,
} from '@/services';
import { parseAssociationWorkbook, type SkippedSheet } from '@/utils/association-sheet';
import { planImportBatches, type BatchSheetRef } from '@/utils/import-batches';
import { hasRole } from '@/utils/roles';
import { sortNewestFirst } from '@/utils/vendor-order';

export const vendorKeys = {
  all: ['vendors'] as const,
  list: () => [...vendorKeys.all, 'list'] as const,
  detail: (id: string) => [...vendorKeys.all, 'detail', id] as const,
  nextId: () => [...vendorKeys.all, 'next-id'] as const,
  associations: () => [...vendorKeys.all, 'associations'] as const,
};

/**
 * Every vendor, newest first (also after cache updates from create, edit and import). Runs only for
 * officers: the shell renders this for every role, and Firestore denies vendor reads to everyone else.
 */
export function useVendorsQuery() {
  const { session } = useAuth();
  return useQuery({
    queryKey: vendorKeys.list(),
    queryFn: () => vendorService.list(),
    select: sortNewestFirst<Vendor>,
    enabled: hasRole(session?.roles, 'officer'),
  });
}

export function useVendorQuery(id: string | undefined) {
  return useQuery({
    queryKey: vendorKeys.detail(id ?? ''),
    queryFn: () => vendorService.get(id ?? ''),
    enabled: !!id,
  });
}

/** Associations created by imports (the registration form's association options). */
/**
 * The storefront photo of a vendor's on-site location verification (ci-location-verification), as a
 * data URI (null without one). Fetched once per verification and variant (`staleTime: Infinity`, like
 * `useReportPhoto`); a new verification (`verifiedAt`) is a new photo. Officers only.
 */
export function useVendorLocationPhoto(vendorId: string, verifiedAt: string, variant: VendorLocationPhotoVariant, enabled = true) {
  const { session } = useAuth();
  return useQuery({
    queryKey: vendorLocationPhotoKey(vendorId, verifiedAt, variant),
    queryFn: () => vendorService.locationPhoto(vendorId, variant),
    enabled: enabled && hasRole(session?.roles, 'officer'),
    staleTime: Infinity,
  });
}

/** Outside `vendorKeys.all`, so saving a vendor does not refetch a photo that cannot have changed. */
export function vendorLocationPhotoKey(vendorId: string, verifiedAt: string, variant: VendorLocationPhotoVariant) {
  return ['vendor-location-photo', vendorId, verifiedAt, variant] as const;
}

export type VendorLiveLocationStatus = 'loading' | 'ready' | 'missing' | 'error';

export type VendorLiveLocation = {
  status: VendorLiveLocationStatus;
  /** The latest snapshot (null until the first one, and for a missing vendor). */
  live: VendorLocationLive | null;
  /** True until the server confirms the data ("Connecting…"); false for a server snapshot ("Live"). */
  fromCache: boolean;
  /** Subscribes again (after a listen error, which ends the listener). */
  retry: () => void;
};

type LiveSnapshot = { key: string; status: Exclude<VendorLiveLocationStatus, 'loading'>; live: VendorLocationLive | null; fromCache: boolean };

/**
 * Puts a live location into the cached vendor (list and detail), so the row editor's badge, pin
 * helper and locked Business Address follow a CI Location save (the server writes the looked-up
 * address in the same save, Addendum B2). Only `businessAddress`, `businessLocation` and
 * `locationVerification` change; no refetch.
 */
export function patchCachedVendorLocation(client: QueryClient, vendorId: string, live: VendorLocationLive) {
  const patch = (v: Vendor): Vendor =>
    v.businessAddress === live.businessAddress &&
    (v.businessLocation ?? null) === live.businessLocation &&
    JSON.stringify(v.locationVerification ?? null) === JSON.stringify(live.locationVerification)
      ? v
      : {
          ...v,
          businessAddress: live.businessAddress,
          businessLocation: live.businessLocation,
          locationVerification: live.locationVerification,
        };
  client.setQueryData<Vendor[]>(vendorKeys.list(), (current) => {
    if (!current) return current;
    let changed = false;
    const next = current.map((v) => {
      if (v.id !== vendorId) return v;
      const patched = patch(v);
      if (patched !== v) changed = true;
      return patched;
    });
    return changed ? next : current;
  });
  client.setQueryData<Vendor | null>(vendorKeys.detail(vendorId), (current) => (current ? patch(current) : current));
}

/**
 * Listens to one vendor's location while mounted (ci-location-live-view D6): Firestore `onSnapshot`
 * on `vendors/{id}`, so a CI Location save shows without a reload. Unsubscribes on unmount and when
 * the id changes (a late snapshot of the previous vendor is ignored). `null`, or a session without
 * the officer role, subscribes to nothing. Every snapshot patches the cached vendor.
 */
export function useVendorLiveLocation(vendorId: string | null): VendorLiveLocation {
  const { session } = useAuth();
  const client = useQueryClient();
  const isOfficer = hasRole(session?.roles, 'officer');
  const [attempt, setAttempt] = useState(0);
  const [snapshot, setSnapshot] = useState<LiveSnapshot | null>(null);
  const key = vendorId && isOfficer ? `${vendorId}\u0000${attempt}` : null;

  useEffect(() => {
    if (!vendorId || !key) return;
    let active = true;
    const unsubscribe = vendorService.watchLocation(
      vendorId,
      (live, meta) => {
        if (!active) return;
        if (!live) {
          setSnapshot({ key, status: 'missing', live: null, fromCache: meta.fromCache });
          return;
        }
        setSnapshot({ key, status: 'ready', live, fromCache: meta.fromCache });
        patchCachedVendorLocation(client, vendorId, live);
      },
      () => {
        if (active) setSnapshot({ key, status: 'error', live: null, fromCache: false });
      },
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [vendorId, key, client]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  // A snapshot of another vendor or an earlier attempt is not this one's: still loading.
  const current = snapshot && snapshot.key === key ? snapshot : null;
  return {
    status: current?.status ?? 'loading',
    live: current?.live ?? null,
    fromCache: current?.fromCache ?? true,
    retry,
  };
}

export function useAssociationsQuery() {
  return useQuery({ queryKey: vendorKeys.associations(), queryFn: () => vendorService.listAssociations() });
}

/** How often the next-ID preview refreshes while shown (other officers may issue IDs meanwhile). */
export const NEXT_ID_REFRESH_MS = 30_000;

/**
 * The next-ID preview. Only a preview: the server assigns the real ID when the vendor is saved, so
 * it refreshes after a save (`storeVendors`), on window focus, every 30 s, and after a busy or
 * duplicate create error (`useCreateVendor`).
 */
export function useNextVendorIdQuery() {
  return useQuery({
    queryKey: vendorKeys.nextId(),
    queryFn: () => vendorService.peekNextId(),
    refetchOnWindowFocus: true,
    refetchInterval: NEXT_ID_REFRESH_MS,
  });
}

/** Puts a changed vendor into the cached list and detail, then refreshes the next-ID preview. */
function storeVendors(client: QueryClient, vendors: readonly Vendor[]) {
  if (vendors.length === 0) return;
  client.setQueryData<Vendor[]>(vendorKeys.list(), (current) => {
    if (!current) return current;
    const byId = new Map(current.map((v) => [v.id, v]));
    for (const v of vendors) byId.set(v.id, v);
    return [...byId.values()];
  });
  for (const v of vendors) client.setQueryData(vendorKeys.detail(v.id), v);
  void client.invalidateQueries({ queryKey: vendorKeys.all });
}

export function useCreateVendor() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: NewVendorInput) => vendorService.create(input),
    // The photo warning is for the form's notice only; cache the plain vendor.
    onSuccess: ({ photoWarning: _photoWarning, ...vendor }) => storeVendors(client, [vendor]),
    // Another officer probably just took the previewed ID: refresh the preview.
    onError: (error) => {
      if (error instanceof VendorError && (error.code === 'busy' || error.code === 'duplicate')) {
        void client.invalidateQueries({ queryKey: vendorKeys.nextId() });
      }
    },
  });
}

export function useUpdateVendorPhoto() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, photoUri }: { id: string; photoUri: string | null }) => vendorService.updatePhoto(id, photoUri),
    onSuccess: (vendor) => storeVendors(client, [vendor]),
  });
}

/** Saves edited vendor details (`updateVendor`). */
export function useUpdateVendor() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: VendorUpdateInput }) => vendorService.update(id, input),
    onSuccess: (vendor) => storeVendors(client, [vendor]),
  });
}

/** Deactivates (`active: false`) or restores a vendor (`setVendorStatus`); the cached row updates in place. */
export function useSetVendorStatus() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => vendorService.setStatus(id, active),
    onSuccess: (vendor) => storeVendors(client, [vendor]),
  });
}

/** One `importVendors` call of a batched import, for the summary's batch list. */
export type ImportBatchRef = { sheets: BatchSheetRef[]; status: 'imported' | 'failed' | 'not-run' };

/** A batched import that stopped at a failed batch; `reason` is the failed call's error message. */
export type ImportStopped = ImportStop & { reason: string };

/** Import result shown in the summary banner: server outcome plus file-level findings. */
export type WorkbookImportResult = ImportResult & {
  skippedSheets: SkippedSheet[];
  /** Set when the file needed more than one call. */
  batches?: ImportBatchRef[];
  /** Set when a batch failed: the rows of earlier batches are saved, later batches never ran. */
  stopped?: ImportStopped | null;
};

export type ImportVendorsOptions = {
  /** Called with 0 once a file is picked (while it is read), then per batch, then 100 at the end. */
  onProgress?: (progress: ImportProgress) => void;
};

function causeMessage(cause: unknown): string {
  return cause instanceof Error && cause.message ? cause.message : 'The import could not be completed.';
}

const refKey = (r: RowRef) => `${r.sheet}\u0000${r.row}`;

/** Orders row refs by sheet (in file order) then row. */
function byRef<T extends RowRef>(items: T[], sheetOrder: readonly string[]): T[] {
  const order = new Map(sheetOrder.map((s, i) => [s, i]));
  return [...items].sort((a, b) => (order.get(a.sheet) ?? 0) - (order.get(b.sheet) ?? 0) || a.row - b.row);
}

/**
 * Picks a spreadsheet (web portal only), parses every association sheet and imports the named
 * rows in sequential batches (at most 10 sheets and 500 rows per `importVendors` call). Resolves
 * with null when the user cancels the picker. Rejects with `ImportError` for file-level problems
 * and with the call's error when a single-call import fails. When a later batch of a multi-call
 * import fails, it resolves with the earlier batches' results and `stopped` set (no retry: importing
 * the same file again skips the saved rows as duplicates). The backend sets each vendor's expiry
 * (import date + 1 year).
 */
export function useImportVendors() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (options?: ImportVendorsOptions): Promise<WorkbookImportResult | null> => {
      const onProgress = options?.onProgress ?? (() => {});
      const file = await pickSpreadsheet();
      if (!file) return null;
      onProgress(IMPORT_PROGRESS_START);
      const sheets = await readWorkbook(file);
      const parsed = parseAssociationWorkbook(sheets, new Date());
      const sheetOrder = sheets.map((s) => s.name);
      const batches = planImportBatches(parsed);
      const outcome = await runBatchedImport(
        batches,
        (batch) => vendorService.importRows({ sourceName: file.name, associations: batch.associations, rows: batch.rows }),
        onProgress,
        file.name,
      );
      // A one-call import fails as before (the error banner); only a multi-call run reports a stop.
      if (outcome.status === 'stopped' && batches.length === 1) throw outcome.cause;
      const server = outcome.status === 'complete' ? outcome.result : outcome.partial;
      // No named rows (only skipped ones): no call was made; report the file's associations.
      const result = batches.length > 0 ? server : { ...server, associations: parsed.associations };
      // Parse warnings only matter for rows the server stored: not ones it skipped (duplicates, busy)
      // and not rows of batches that never ran.
      const sentRows = new Set(batches.slice(0, outcome.completedBatches).flatMap((b) => b.rows.map(refKey)));
      const serverSkipped = new Set(result.skipped.map(refKey));
      const warnings = [
        ...parsed.warnings.filter((w) => sentRows.has(refKey(w)) && !serverSkipped.has(refKey(w))),
        ...result.warnings,
      ];
      const failedIndex = outcome.status === 'stopped' ? outcome.stoppedAt.batch - 1 : -1;
      return {
        ...result,
        skipped: byRef([...parsed.skipped, ...result.skipped], sheetOrder),
        warnings: byRef(warnings, sheetOrder),
        skippedSheets: parsed.skippedSheets,
        batches:
          batches.length > 1
            ? batches.map((b, i): ImportBatchRef => ({
                sheets: b.sheets,
                status: i < outcome.completedBatches ? 'imported' : i === failedIndex ? 'failed' : 'not-run',
              }))
            : undefined,
        stopped: outcome.status === 'stopped' ? { ...outcome.stoppedAt, reason: causeMessage(outcome.cause) } : null,
      };
    },
    onSuccess: (result) => {
      if (!result) return;
      storeVendors(client, result.created);
      // Also after a stopped run (and when nothing was created): earlier batches may have saved rows
      // the cache does not know about (e.g. a timed-out call that kept committing).
      void client.invalidateQueries({ queryKey: vendorKeys.all });
    },
  });
}
