/** Vendor data hooks (TanStack Query) over `vendorService`. */
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@packages/tanstack/query';

import { useAuth } from '@/hooks/use-auth';
import {
  pickSpreadsheet,
  readWorkbook,
  vendorService,
  type ImportResult,
  type NewVendorInput,
  type RowRef,
  type Vendor,
  type VendorUpdateInput,
} from '@/services';
import { parseAssociationWorkbook, type SkippedSheet } from '@/utils/association-sheet';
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
export function useAssociationsQuery() {
  return useQuery({ queryKey: vendorKeys.associations(), queryFn: () => vendorService.listAssociations() });
}

export function useNextVendorIdQuery() {
  return useQuery({ queryKey: vendorKeys.nextId(), queryFn: () => vendorService.peekNextId() });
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

/** Import result shown in the summary banner: server outcome plus file-level findings. */
export type WorkbookImportResult = ImportResult & { skippedSheets: SkippedSheet[] };

const refKey = (r: RowRef) => `${r.sheet}\u0000${r.row}`;

/** Orders row refs by sheet (in file order) then row. */
function byRef<T extends RowRef>(items: T[], sheetOrder: readonly string[]): T[] {
  const order = new Map(sheetOrder.map((s, i) => [s, i]));
  return [...items].sort((a, b) => (order.get(a.sheet) ?? 0) - (order.get(b.sheet) ?? 0) || a.row - b.row);
}

/**
 * Picks a spreadsheet (web portal only), parses every association sheet and imports the named
 * rows. Resolves with null when the user cancels the picker. Rejects with `ImportError` for
 * file-level problems. The backend sets each vendor's expiry (import date + 1 year).
 */
export function useImportVendors() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<WorkbookImportResult | null> => {
      const file = await pickSpreadsheet();
      if (!file) return null;
      const sheets = await readWorkbook(file);
      const parsed = parseAssociationWorkbook(sheets, new Date());
      const sheetOrder = sheets.map((s) => s.name);
      const result =
        parsed.rows.length > 0
          ? await vendorService.importRows({ sourceName: file.name, associations: parsed.associations, rows: parsed.rows })
          : { created: [], skipped: [], warnings: [], associations: parsed.associations, sourceName: file.name };
      // Parse warnings only matter for rows the server stored (not ones it skipped as duplicates).
      const serverSkipped = new Set(result.skipped.map(refKey));
      const warnings = [...parsed.warnings.filter((w) => !serverSkipped.has(refKey(w))), ...result.warnings];
      return {
        ...result,
        skipped: byRef([...parsed.skipped, ...result.skipped], sheetOrder),
        warnings: byRef(warnings, sheetOrder),
        skippedSheets: parsed.skippedSheets,
      };
    },
    onSuccess: (result) => {
      if (!result) return;
      storeVendors(client, result.created);
      void client.invalidateQueries({ queryKey: vendorKeys.associations() });
    },
  });
}
