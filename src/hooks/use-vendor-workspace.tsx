/**
 * UI state shared by the Vendor Management navigator (top bar, sidebar) and its screens:
 * batch selection, which card the preview shows, import results, and print/export status.
 * Server data itself lives in TanStack Query (`use-vendors.ts`).
 */
import { createContext, use, useCallback, useMemo, useState, type ReactNode } from 'react';

import type { ImportProgress } from '@/hooks/import-orchestrator';
import { useImportVendors, type WorkbookImportResult } from '@/hooks/use-vendors';
import { exportPdf, loadCardBackgroundDataUris, loadPhotoDataUri, printHtml, SPREADSHEET_IMPORT_SUPPORTED } from '@/services';
import { ALL_ASSOCIATIONS } from '@/utils/association-filter';
import { buildIdCardsHtml, type IdCardData } from '@/utils/id-card-html';
import { ALL_STATUSES, type VendorStatusFilter } from '@/utils/vendor-status-filter';

export type PreviewSource = { kind: 'draft' } | { kind: 'vendor'; id: string };

export type Notice = { variant: 'success' | 'error'; message: string };

export type PrintMode = 'print' | 'export';

export type VendorWorkspace = {
  selectedIds: ReadonlySet<string>;
  toggleSelected: (id: string, selected: boolean) => void;
  /** Selects every id in `ids`, or clears them all. */
  setAllSelected: (ids: readonly string[], selected: boolean) => void;
  /**
   * The batch queue's applied (debounced) search. While non-empty, Print Selected and Export Print
   * Batch send only the selected vendors that match it (see `selectedForPrint`).
   */
  queueSearch: string;
  setQueueSearch: (query: string) => void;
  /**
   * The batch queue's association filter (`ALL_ASSOCIATIONS`, a code, or `NO_ASSOCIATION`). Like the
   * search, Print Selected and Export Print Batch send only the selected vendors it shows.
   */
  queueAssociation: string;
  setQueueAssociation: (association: string) => void;
  /**
   * The batch queue's status filter (All / Active / Deactivated, vendor-deactivate Amendment F). Like
   * the search, Print Selected and Export Print Batch send only the selected vendors it shows.
   */
  queueStatus: VendorStatusFilter;
  setQueueStatus: (status: VendorStatusFilter) => void;
  /** null until the user picks something; screens default to the first vendor. */
  preview: PreviewSource | null;
  showVendor: (id: string) => void;
  showDraft: () => void;

  /** Spreadsheet import exists on the web portal only; iOS/Android never show the action. */
  canImport: boolean;
  importFile: () => void;
  isImporting: boolean;
  /** Progress of the running import once a file is picked; null otherwise (and while the picker is open). */
  importProgress: ImportProgress | null;
  /** The Import button's label while importing: `Importing… 40%` (just `Importing…` before a file is picked). */
  importLabel: string;
  importResult: WorkbookImportResult | null;
  importError: string | null;
  dismissImport: () => void;

  printCards: (cards: readonly IdCardData[], mode: PrintMode) => Promise<void>;
  isPrinting: boolean;
  notice: Notice | null;
  setNotice: (notice: Notice | null) => void;
};

/** `Importing… N%` once a file is picked, `Importing…` before. */
export function importLoadingLabel(progress: ImportProgress | null): string {
  return progress ? `Importing… ${progress.percent}%` : 'Importing…';
}

const WorkspaceContext = createContext<VendorWorkspace | null>(null);

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function VendorWorkspaceProvider({ children }: { children: ReactNode }) {
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [queueSearch, setQueueSearch] = useState('');
  const [queueAssociation, setQueueAssociation] = useState<string>(ALL_ASSOCIATIONS);
  const [queueStatus, setQueueStatus] = useState<VendorStatusFilter>(ALL_STATUSES);
  const [preview, setPreview] = useState<PreviewSource | null>(null);
  const [importResult, setImportResult] = useState<WorkbookImportResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importProgress, setImportProgress] = useState<ImportProgress | null>(null);
  const [isPrinting, setPrinting] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const importMutation = useImportVendors();

  const toggleSelected = useCallback((id: string, selected: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (selected) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const setAllSelected = useCallback((ids: readonly string[], selected: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (selected) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }, []);

  const showVendor = useCallback((id: string) => setPreview({ kind: 'vendor', id }), []);
  const showDraft = useCallback(() => setPreview((p) => (p?.kind === 'draft' ? p : { kind: 'draft' })), []);

  const { mutate: runImport, isPending: isImporting } = importMutation;
  const importFile = useCallback(() => {
    if (!SPREADSHEET_IMPORT_SUPPORTED) return;
    setImportProgress(null);
    runImport(
      // The runner reports 0 once a file is picked, then per batch (never decreasing), then 100.
      { onProgress: setImportProgress },
      {
        onSettled: () => setImportProgress(null),
        onSuccess: (result) => {
          if (!result) return; // Picker cancelled: change nothing.
          setImportError(null);
          setImportResult(result);
        },
        onError: (error) => {
          setImportResult(null);
          setImportError(errorMessage(error, 'The file could not be imported. Please try again.'));
        },
      },
    );
  }, [runImport]);

  const dismissImport = useCallback(() => {
    setImportResult(null);
    setImportError(null);
  }, []);

  const printCards = useCallback(async (cards: readonly IdCardData[], mode: PrintMode) => {
    if (cards.length === 0) return;
    setPrinting(true);
    setNotice(null);
    try {
      // Each background is embedded once per document; an unreadable side prints on its plain color.
      // Photos (Storage download URLs) are fetched now and inlined; an unreadable photo prints initials.
      const [backgrounds, embedded] = await Promise.all([
        loadCardBackgroundDataUris(),
        Promise.all(cards.map(async (card) => ({ ...card, photoUri: await loadPhotoDataUri(card.photoUri) }))),
      ]);
      const html = buildIdCardsHtml(
        embedded,
        cards.length === 1 ? `CityPass ID ${cards[0].vendorId}` : 'CityPass print batch',
        { frontBackgroundUri: backgrounds.front, backBackgroundUri: backgrounds.back },
      );
      // A cancelled dialog resolves as "cancelled" and is not an error.
      await (mode === 'export' ? exportPdf(html) : printHtml(html));
    } catch (error) {
      setNotice({
        variant: 'error',
        message: errorMessage(error, mode === 'export' ? 'Could not export the print batch.' : 'Could not print.'),
      });
    } finally {
      setPrinting(false);
    }
  }, []);

  const value = useMemo<VendorWorkspace>(
    () => ({
      selectedIds,
      toggleSelected,
      setAllSelected,
      queueSearch,
      setQueueSearch,
      queueAssociation,
      setQueueAssociation,
      queueStatus,
      setQueueStatus,
      preview,
      showVendor,
      showDraft,
      canImport: SPREADSHEET_IMPORT_SUPPORTED,
      importFile,
      isImporting,
      importProgress: isImporting ? importProgress : null,
      importLabel: importLoadingLabel(isImporting ? importProgress : null),
      importResult,
      importError,
      dismissImport,
      printCards,
      isPrinting,
      notice,
      setNotice,
    }),
    [
      selectedIds,
      toggleSelected,
      setAllSelected,
      queueSearch,
      queueAssociation,
      queueStatus,
      preview,
      showVendor,
      showDraft,
      importFile,
      isImporting,
      importProgress,
      importResult,
      importError,
      dismissImport,
      printCards,
      isPrinting,
      notice,
    ],
  );
  return <WorkspaceContext value={value}>{children}</WorkspaceContext>;
}

export function useVendorWorkspace(): VendorWorkspace {
  const ctx = use(WorkspaceContext);
  if (!ctx) throw new Error('useVendorWorkspace must be used inside <VendorWorkspaceProvider>.');
  return ctx;
}

/** Card data for print and preview. */
export function toIdCardData(v: {
  id: string;
  fullName: string;
  associationName: string;
  associationCode: string;
  businessType: string;
  expiryDate: string;
  photoUri: string | null;
  qrToken: string | null;
  emergencyContactName: string | null;
  emergencyContactAddress: string | null;
  emergencyContactNumber: string | null;
}): IdCardData {
  return {
    vendorId: v.id,
    fullName: v.fullName,
    associationName: v.associationName,
    associationCode: v.associationCode,
    emergencyContactName: v.emergencyContactName,
    emergencyContactAddress: v.emergencyContactAddress,
    emergencyContactNumber: v.emergencyContactNumber,
    businessType: v.businessType,
    expiryDate: v.expiryDate,
    photoUri: v.photoUri,
    qrToken: v.qrToken,
  };
}
