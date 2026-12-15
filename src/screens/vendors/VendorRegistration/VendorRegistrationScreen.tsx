import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@packages/ui/Badge';
import { Banner } from '@packages/ui/Banner';
import { useBreakpoint } from '@packages/responsive';

import { DocumentTitle } from '@/components/DocumentTitle';
import { Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { useVendorForm, vendorToFormValues } from '@/hooks/use-vendor-form';
import { toIdCardData, useVendorWorkspace } from '@/hooks/use-vendor-workspace';
import { useAssociationsQuery, useNextVendorIdQuery, useVendorsQuery } from '@/hooks/use-vendors';
import type { IssuedVendor, Vendor } from '@/services';
import { getExpiryStatus } from '@/utils/expiry';
import { cardStatus, isLocationVerified } from '@/utils/vendor-display-status';
import { QR_PENDING_SAVE_TEXT, type IdCardData } from '@/utils/id-card-html';
import { selectedForPrint } from '@/utils/vendor-search';

import { AddVendorDialog } from './AddVendorDialog';
import { BatchQueue } from './BatchQueue';
import { IdCardPreviewPanel, type CardSide } from './IdCardPreviewPanel';
import { ImportProgress } from './ImportProgress';
import { ImportSummary } from './ImportSummary';
import { styles } from './styles';
import { SAVE_TOAST_MS, SAVED_TOAST_TEXT, VendorEditPanel, type EditToast } from './VendorEditPanel';
import { VendorLocationDialog } from './VendorLocationDialog';
import { VendorStatusDialog } from './VendorStatusDialog';

/** Shown instead of printing a deactivated vendor's card from the preview (AC7). */
export function deactivatedPrintText(name: string): string {
  return `${name} is deactivated, so their ID card is not printed. Restore the vendor to print it.`;
}

/** Shown before any vendor exists: the card's own placeholders fill in the blanks. */
const EMPTY_CARD: IdCardData = {
  vendorId: '—',
  fullName: '',
  associationName: '',
  associationCode: '',
  businessType: '',
  expiryDate: '',
  photoUri: null,
  qrToken: null,
  emergencyContactName: null,
  emergencyContactAddress: null,
  emergencyContactNumber: null,
};

export function VendorRegistrationScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, isFormTwoCol, hasSidebar, isTwoColumn } = useBreakpoint();
  const { session } = useAuth();
  const ws = useVendorWorkspace();
  const addForm = useVendorForm();
  // The row editor's Business Address is read-only (ci-location-live-view Q3): its rules are waived.
  const editForm = useVendorForm(undefined, undefined, { lockedAddress: true });
  const vendorsQuery = useVendorsQuery();
  const nextIdQuery = useNextVendorIdQuery();
  const associationsQuery = useAssociationsQuery();
  const [adding, setAdding] = useState(false);
  // The previewed vendor whose live location dialog ("Store photo" next to Print ID Card) is open.
  const [locationVendor, setLocationVendor] = useState<{ id: string; name: string } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  // Vendors with a save in flight: their Edit toggle is locked so the row cannot be collapsed and
  // reopened onto the pre-save values (N1).
  const [savingIds, setSavingIds] = useState<ReadonlySet<string>>(() => new Set());
  // The vendor whose row Deactivate (`active: false`) or Restore (`active: true`) was pressed: the
  // confirmation dialog is open for it.
  const [statusChange, setStatusChange] = useState<{ id: string; active: boolean } | null>(null);
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);
  // The edit panel's save toast, floated over the scroll view so it is seen wherever Save was pressed.
  const [editToast, setEditToast] = useState<EditToast | null>(null);
  const editToastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Shows or clears the save toast. Success closes itself after `SAVE_TOAST_MS`; errors stay. */
  const showEditToast = useCallback((toast: EditToast | null) => {
    if (editToastTimer.current) {
      clearTimeout(editToastTimer.current);
      editToastTimer.current = null;
    }
    setEditToast(toast);
    if (toast?.kind === 'success') {
      editToastTimer.current = setTimeout(() => {
        editToastTimer.current = null;
        setEditToast(null);
      }, SAVE_TOAST_MS);
    }
  }, []);

  // No late timer may fire after the screen unmounts.
  useEffect(
    () => () => {
      if (editToastTimer.current) clearTimeout(editToastTimer.current);
    },
    [],
  );

  // Newest first (see `useVendorsQuery`).
  const vendors = vendorsQuery.data;
  const { showVendor, setNotice } = ws;
  const associations = associationsQuery.data;

  // Preview source: the chosen vendor, or the newest vendor by default.
  const chosenId = ws.preview?.kind === 'vendor' ? ws.preview.id : null;
  const previewVendor: Vendor | undefined = (chosenId ? vendors?.find((v) => v.id === chosenId) : undefined) ?? vendors?.[0];
  const isEditingPreview = !!previewVendor && previewVendor.id === editingId;

  let previewData: IdCardData = previewVendor ? toIdCardData(previewVendor) : EMPTY_CARD;
  if (previewVendor && isEditingPreview) {
    // Unsaved edits show live. A changed expiry gets a new signed QR only when saved.
    const values = editForm.values;
    const expiryChanged = values.expiryDate.trim() !== previewVendor.expiryDate;
    const association = associations?.find((a) => a.code === values.associationCode);
    previewData = {
      ...previewData,
      fullName: values.fullName,
      associationName: association?.name ?? (values.associationCode === previewVendor.associationCode ? previewVendor.associationName : ''),
      associationCode: values.associationCode,
      // The back shows the emergency contact as typed (the card trims and formats it).
      emergencyContactName: values.emergencyContactName,
      emergencyContactAddress: values.emergencyContactAddress,
      emergencyContactNumber: values.emergencyContactNumber,
      businessType: values.businessType,
      expiryDate: values.expiryDate,
      photoUri: editForm.photoUri,
      qrToken: expiryChanged ? null : previewVendor.qrToken,
      qrPlaceholder: expiryChanged ? QR_PENDING_SAVE_TEXT : undefined,
    };
  }
  // ci-pending-status: Active only once the location was verified on site (live through the cache patch).
  const status = cardStatus(
    getExpiryStatus(previewData.expiryDate, new Date(), previewVendor?.issuedAt),
    previewVendor ? isLocationVerified(previewVendor) : false,
  );

  // The preview's side, owned here so the row editor can turn the card to the side being edited.
  // It is reset to the front when a queue row is selected or its editor opens; it is kept on save,
  // close and other preview changes.
  const [cardSide, setCardSide] = useState<CardSide>('front');

  /** Queue selection (row press): shows the vendor's front, even when that vendor is already shown. */
  const onSelectVendor = useCallback(
    (id: string) => {
      setCardSide('front');
      showVendor(id);
    },
    [showVendor],
  );

  const { reset: resetEditForm } = editForm;
  const onToggleEdit = useCallback(
    (id: string) => {
      if (editingId === id) {
        showEditToast(null); // The edit session ends: a toast never outlives its row's panel.
        setEditingId(null);
        return;
      }
      const vendor = vendors?.find((v) => v.id === id);
      // Amendment E: a deactivated vendor is restored before it can be edited.
      if (!vendor || vendor.status === 'revoked') return;
      showEditToast(null); // Another row opens: an earlier vendor's toast must not float over it.
      resetEditForm({ values: vendorToFormValues(vendor), photoUri: vendor.photoUri });
      setEditingId(id);
      setCardSide('front'); // Opening an editor is a queue selection: it shows the front first.
      showVendor(id);
    },
    [editingId, vendors, resetEditForm, showVendor, showEditToast],
  );

  // The panel stays open with the saved values; the screen's toast host shows "Successfully Saved".
  const onSaved = useCallback(
    (vendor: Vendor) => {
      showVendor(vendor.id);
    },
    [showVendor],
  );

  const onSavingChange = useCallback((id: string, saving: boolean) => {
    setSavingIds((prev) => {
      if (prev.has(id) === saving) return prev;
      const next = new Set(prev);
      if (saving) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  /** Auto-flip from the row editor: only while the preview shows the vendor being edited. */
  const onCardSideRequest = useCallback(
    (side: CardSide) => {
      if (isEditingPreview) setCardSide(side);
    },
    [isEditingPreview],
  );

  const onIssued = useCallback(
    (vendor: IssuedVendor) => {
      setAdding(false);
      const issued = `ID ${vendor.id} issued to ${vendor.fullName}.`;
      setNotice({ variant: 'success', message: vendor.photoWarning ? `${issued} ${vendor.photoWarning}` : issued });
      showVendor(vendor.id);
    },
    [setNotice, showVendor],
  );

  const printSelected = () => {
    // Only the selected vendors the queue shows (tab + status + search), the same rule as Export Print Batch.
    const selected = selectedForPrint(vendors, ws.selectedIds, ws.queueSearch, ws.queueAssociation, ws.queueStatus);
    void ws.printCards(selected.map(toIdCardData), 'print');
  };

  const retryAssociations = () => void associationsQuery.refetch();

  // AC16: the open editor closes as soon as its vendor is deactivated (here or from another session).
  // State adjusted during render (React's "storing information from previous renders" pattern), so
  // the deactivated vendor's editor is never shown. A pending success-toast timer only clears it again.
  const editingDeactivated = !!editingId && vendors?.find((v) => v.id === editingId)?.status === 'revoked';
  if (editingDeactivated) {
    setEditingId(null);
    setEditToast(null);
  }

  const statusVendor = statusChange ? vendors?.find((v) => v.id === statusChange.id) : undefined;
  const onDeactivate = useCallback((id: string) => setStatusChange({ id, active: false }), []);
  const onRestore = useCallback((id: string) => setStatusChange({ id, active: true }), []);
  const { toggleSelected } = ws;
  const onStatusChanged = useCallback(
    (vendor: Vendor, active: boolean) => {
      setNotice({ variant: 'success', message: `${vendor.fullName} was ${active ? 'restored' : 'deactivated'}.` });
      // A restored row goes back to a plain, unchecked row (its Restore button only shows while checked).
      if (active) toggleSelected(vendor.id, false);
    },
    [setNotice, toggleSelected],
  );

  const printPreview = () => {
    if (previewVendor?.status === 'revoked') {
      setNotice({ variant: 'error', message: deactivatedPrintText(previewVendor.fullName) });
      return;
    }
    void ws.printCards([previewData], 'print');
  };

  // Wide web: the preview stays pinned while the queue scrolls, and scrolls inside itself if taller
  // than the scroll viewport (which already starts below the top bar).
  const sticky = Platform.OS === 'web' && isTwoColumn;
  const preview$ = (
    <View
      key="preview"
      testID="preview-column"
      style={
        isTwoColumn
          ? [
              styles.previewColumn,
              sticky && styles.stickyWeb,
              sticky && viewportHeight !== null && { maxHeight: Math.max(viewportHeight - Spacing.sm, 0) },
            ]
          : undefined
      }>
      <IdCardPreviewPanel
        data={previewData}
        status={status}
        revoked={previewVendor?.status === 'revoked'}
        isDraft={!previewVendor}
        isPrinting={ws.isPrinting}
        onPrint={printPreview}
        onOpenPass={() => previewVendor && router.push({ pathname: '/vendors/[id]', params: { id: previewVendor.id } })}
        onOpenLocation={() => previewVendor && setLocationVendor({ id: previewVendor.id, name: previewVendor.fullName })}
        side={cardSide}
        onSideChange={setCardSide}
      />
    </View>
  );
  const queue$ = (
    <View key="queue" style={[styles.queueStack, isTwoColumn && styles.queueColumn]}>
      {/* While importing: the determinate bar sits right above the queue the rows land in. */}
      <ImportProgress progress={ws.importProgress} />
      <BatchQueue
        vendors={vendors}
        isLoading={vendorsQuery.isPending}
        error={vendorsQuery.isError ? 'The vendor list could not be loaded.' : null}
        onRetry={() => void vendorsQuery.refetch()}
        sourceName={ws.importResult?.sourceName ?? null}
        canImport={ws.canImport}
        onImport={ws.importFile}
        isImporting={ws.isImporting}
        selectedIds={ws.selectedIds}
        onToggle={ws.toggleSelected}
        onToggleAll={ws.setAllSelected}
        previewId={previewVendor?.id ?? null}
        onPreview={onSelectVendor}
        onPrintSelected={printSelected}
        onSearchChange={ws.setQueueSearch}
        onAssociationChange={ws.setQueueAssociation}
        onStatusChange={ws.setQueueStatus}
        isPrinting={ws.isPrinting}
        windowWidth={width}
        onAdd={() => setAdding(true)}
        // Never render a deactivated vendor's editor, even for the frame before the effect closes it.
        editingId={editingDeactivated ? null : editingId}
        savingIds={savingIds}
        onToggleEdit={onToggleEdit}
        onDeactivate={onDeactivate}
        onRestore={onRestore}
        renderEditor={(vendor) => (
          <VendorEditPanel
            vendor={vendor}
            form={editForm}
            twoColumn={isFormTwoCol}
            associations={associations}
            associationsError={associationsQuery.isError}
            onRetryAssociations={retryAssociations}
            onSaved={onSaved}
            onSavingChange={onSavingChange}
            onCardSideRequest={onCardSideRequest}
            livePaused={locationVendor?.id === vendor.id}
            onToast={showEditToast}
            onCancel={() => {
              showEditToast(null);
              editForm.reset();
              setEditingId(null);
            }}
          />
        )}
      />
    </View>
  );

  return (
    <View style={styles.screen}>
      <ScrollView
        testID="registration-scroll"
        style={styles.scroll}
        onLayout={(e) => setViewportHeight(e.nativeEvent.layout.height)}
        contentContainerStyle={[isFormTwoCol ? styles.content : styles.contentCompact, { paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled">
        <DocumentTitle title="Vendor Registration" />
        <View style={styles.page}>
          <View style={styles.pageHeader}>
            <View style={styles.pageTitle}>
              <Text accessibilityRole="header" aria-level={1} style={[isFormTwoCol ? Typography.headlineLg : Typography.displayMdMobile, { color: theme.onSurface }]}>
                Vendor Registration & ID Issuance
              </Text>
              <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>
                {ws.canImport
                  ? 'Register individual vendors with photo upload or import association vendor lists (Google XLS) to auto-generate Vendor IDs and QR codes for printing.'
                  : 'Register individual vendors with photo upload to auto-generate Vendor IDs and QR codes for printing. Import association lists from the web portal.'}
              </Text>
            </View>
            {session ? (
              <Badge variant="success" dot label={`Printer Ready: ${session.officer.deskPrinter}`} testID="printer-badge" />
            ) : null}
          </View>

          {ws.notice ? (
            <Banner variant={ws.notice.variant} message={ws.notice.message} onDismiss={() => setNotice(null)} testID="page-notice" />
          ) : null}
          <ImportSummary
            result={ws.importResult}
            error={ws.importError}
            onDismiss={ws.dismissImport}
            onViewVendor={showVendor}
          />

          {/* One parent type in both layouts, with keyed children, so a resize across the breakpoint
              reorders the queue and preview instead of remounting them (the open editor, its dialog
              and the queue search survive). */}
          <View style={isTwoColumn ? styles.columns : styles.stacked}>
            {isTwoColumn ? [queue$, preview$] : [preview$, queue$]}
          </View>
        </View>

        <AddVendorDialog
          visible={adding}
          onClose={() => setAdding(false)}
          form={addForm}
          nextId={nextIdQuery.isPending ? undefined : (nextIdQuery.data ?? null)}
          fullScreen={!isFormTwoCol}
          previewBeside={hasSidebar}
          associations={associations}
          associationsError={associationsQuery.isError}
          onRetryAssociations={retryAssociations}
          onIssued={onIssued}
        />
        {locationVendor ? (
          <VendorLocationDialog
            vendorId={locationVendor.id}
            vendorName={locationVendor.name}
            onClose={() => setLocationVendor(null)}
            testID="preview-location-dialog"
          />
        ) : null}
        <VendorStatusDialog
          request={statusChange && statusVendor ? { vendor: statusVendor, active: statusChange.active } : null}
          onClose={() => setStatusChange(null)}
          onDone={onStatusChanged}
          testID={statusChange?.active ? 'restore-dialog' : 'deactivate-dialog'}
        />
      </ScrollView>

      {/* After the scroll view, so it floats over the viewport top whatever the scroll position. */}
      {editToast ? (
        <View testID="edit-toast-host" style={[styles.toastHost, isFormTwoCol ? styles.toastHostWide : styles.toastHostCompact]}>
          {/* Mirrors the page grid above, so the toast spans exactly the queue's width. */}
          <View style={[styles.page, styles.toastPassThrough]}>
            <View style={[isTwoColumn ? styles.columns : undefined, styles.toastPassThrough]}>
              <View style={[isTwoColumn ? styles.queueColumn : undefined, styles.toastPassThrough]}>
                {editToast.kind === 'success' ? (
                  <Banner
                    variant="success"
                    appearance="solid"
                    message={SAVED_TOAST_TEXT}
                    onDismiss={() => showEditToast(null)}
                    style={styles.toast}
                    testID="edit-toast"
                  />
                ) : (
                  <Banner
                    variant="error"
                    appearance="solid"
                    message={editToast.message}
                    onDismiss={() => showEditToast(null)}
                    style={styles.toast}
                    testID="edit-error-toast"
                  />
                )}
              </View>
              {isTwoColumn ? <View style={[styles.previewColumn, styles.toastPassThrough]} /> : null}
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}
