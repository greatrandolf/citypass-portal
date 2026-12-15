# Feature plan: batched-import-progress

## Request
Workbooks with more than 500 vendor rows import in sequential batches (at most 10 sheets and 500 rows per `importVendors` call), and the portal shows a percentage while it imports.

## Open questions
- Sanity cap: 10,000 rows proposed. That is 20+ calls, about 10–20 min worst case at the backend's 120 s per-call deadline, and it keeps SheetJS parsing in the browser bounded. Confirm the number, or pick a lower one.
- Should a failed batch get an automatic retry? This plan says no: stop and resume by re-importing.

## Architecture notes
- Reuses: `parseAssociationWorkbook`, `vendorService.importRows` (one call per batch, unchanged), `ImportSummary`, the `import-timeout` / `busy` VendorError codes, and the TopBar `loadingLabel`.
- New: `src/utils/import-batches.ts` (pure `planImportBatches` + `mergeImportResults`), `src/hooks/import-orchestrator.ts` (sequential runner with an injected service and an `onProgress` callback), and an `ImportProgress` component.
- **Backend unchanged.** It keeps 500 rows per call, 100-row chunks and its 120 s deadline. No `citypass-backend/` files change.

## Affected areas
- Screens/components: VendorRegistrationScreen (renders the progress near the queue), ImportSummary (stopped banner and batch refs), TopBar (label only).
- Hooks/services: `use-vendors.ts` `useImportVendors`, `use-vendor-workspace.tsx` (exposes `importProgress`), `import-error.ts` (new cap constant), `xls-import.web.ts` (`sheetRows` cap), `association-sheet.ts` (cap check).
- Navigation / APIs: none. The `importVendors` contract is unchanged.

## Dependencies and risks
- Packages: none. Native / dev build: no. Web-first testing.
- `xls-import.web.ts:112` truncates each sheet at `MAX_IMPORT_ROWS + SHEET_ROW_ALLOWANCE`. It must use the new cap, or a 700-row sheet would be silently cut.
- Each batch must send only the associations its rows reference, and a sheet split across calls repeats its association.
- Cross-batch duplicates rely on each call committing before the next starts, so batches must never run in parallel.
- A busy-deadline partial result (busy-skipped rows) is not a failure. Merge it and continue. Busy-skipped rows are reported, and re-importing picks them up.
- Navigating away or reloading mid-import is out of scope. The server keeps what it committed, and re-importing resumes.
- Progressbar a11y: `accessibilityRole="progressbar"` + `accessibilityValue={{min:0,max:100,now}}`. Before coding, verify against the RN 0.88 / Expo SDK 58 docs (https://docs.expo.dev/versions/v58.0.0/) that react-native-web 0.21 emits `role="progressbar"` and `aria-valuenow`.

## Implementation steps
1. Add `MAX_FILE_IMPORT_ROWS = 10_000` and keep `MAX_IMPORT_ROWS = 500` as the per-call limit. Use the file cap in `association-sheet.ts` and in `xls-import.web.ts` `sheetRows`. Update the error text and tests.
2. Add a pure `planImportBatches(parsed, {maxSheets:10, maxRows:500})`. It works in sheet order, splits sheets larger than 500 rows, gives each batch only its referenced associations, and records batch sheet/row refs. Add unit tests.
3. Add a pure `mergeImportResults`: it concatenates created, skipped (including busy) and warnings, and dedupes associations. Add unit tests.
4. Add `runBatchedImport(batches, importRows, onProgress)`. It runs sequentially and calls `onProgress({percent, batch, total})` with percent = floor(processed rows / total rows × 100), 0 before the first call and 100 only after the last. On a batch error it returns `{partial, stoppedAt:{batch, total, percent}, cause}`. Add tests with a fake service, covering success, a mid-run failure and a busy partial.
5. Wire it into `useImportVendors`, with progress state in `use-vendor-workspace`. Invalidate/refresh the vendor list on success AND on a stop.
6. Add an `ImportProgress` component (determinate bar, "Batch 2 of 5", progressbar role) near the queue. The TopBar label becomes `Importing… 40%` (a one-line change; another session may be editing TopBar).
7. ImportSummary: show combined counts, batch refs and the stopped message: "Import stopped at 60% (batch 3 of 5). Rows already saved are kept — import the same file again to finish; saved rows are skipped as duplicates."

## Acceptance criteria
- AC1: Given a 1,200-row workbook with 25 sheets, when it is imported, then every call has at most 10 sheets and at most 500 rows, the calls run in sheet order one at a time, and the summary shows 1,200 created with each row created exactly once.
- AC2: Given any batched import, then the progress values reported are non-decreasing, start at 0 (including during parsing), and reach 100 only after the last batch resolves.
- AC3: Given one sheet with 700 rows, then exactly 2 calls are made (500 + 200), and both carry that sheet's association.
- AC4: Given a 300-row file, then exactly 1 `importVendors` call is made.
- AC5: Given batch 3 of 5 fails (network, timeout or busy error), then no later batch runs, the summary shows batches 1–2's results plus the stopped message with the percentage and batch number, and the vendor list refreshes. When the same file is re-imported, those rows are skipped as duplicates and the rest are created.
- AC6: In the web browser during an import, the TopBar button reads `Importing… N%` and a determinate bar with "Batch X of Y" is visible. The bar has `role="progressbar"` and `aria-valuenow=N`.
- AC7: Given a file with more than 10,000 rows, then no call is made and a clear error names the row count and the limit.
- AC8: The pure tests (plan and merge) and the orchestration tests (fake service) exist and pass.
- AC9: Portal native and web-router jest, `npx tsc --noEmit` and `npx expo lint` all pass. No `citypass-backend/` file changes.

## Expected changed files
- src/services/import-error.ts, src/services/index.ts, src/services/xls-import.web.ts
- src/utils/association-sheet.ts, src/utils/import-batches.ts (new)
- src/hooks/import-orchestrator.ts (new), src/hooks/use-vendors.ts, src/hooks/use-vendor-workspace.tsx
- src/screens/vendors/VendorRegistration/ImportProgress/ (new), ImportSummary/ImportSummary.tsx, VendorRegistrationScreen.tsx
- src/navigations/PortalNavigator/TopBar/TopBar.tsx (label only)
- Tests: src/utils/__tests__/{association-sheet,import-batches}.test.ts, src/hooks/__tests__/import-orchestrator.test.ts, VendorRegistration/__tests__/{ImportSummary,ImportProgress}.test.tsx
