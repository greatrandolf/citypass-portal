import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { Button } from '@packages/ui/Button';

import { vendorToFormValues, type VendorFormState } from '@/hooks/use-vendor-form';
import { useTheme } from '@/hooks/use-theme';
import { useUpdateVendor, useUpdateVendorPhoto, useVendorLiveLocation } from '@/hooks/use-vendors';
import { pickVendorPhoto, VENDOR_ERROR_MESSAGES, VendorError, type Association, type Vendor } from '@/services';
import { locationSource } from '@/utils/location-source';
import type { VendorFormField } from '@/utils/validation';

import { cardSideForField, PHOTO_CARD_SIDE, type CardSide } from '../IdCardPreviewPanel';
import { LocationSourceBadge } from '../LocationSourceBadge';
import { PhotoPickerRow } from '../PhotoPickerRow';
import { VendorFormFields } from '../VendorFormFields';
import { VendorLocationDialog } from '../VendorLocationDialog';
import { styles } from './styles';

export const SAVED_TOAST_TEXT = 'Successfully Saved';
/** How long the screen's toast host keeps the success toast before it closes by itself. Errors never auto-dismiss. */
export const SAVE_TOAST_MS = 5000;
export const SAVE_DISABLED_HINT = 'Edit a detail or the photo to enable saving';

/** A save result the panel reports to the screen, which renders it in its floating toast host. */
export type EditToast = { kind: 'success' } | { kind: 'error'; message: string };

export type VendorEditPanelProps = {
  vendor: Vendor;
  /** Prefilled with `vendor` by the screen when the row expands. */
  form: VendorFormState;
  twoColumn: boolean;
  associations: readonly Association[] | undefined;
  associationsError: boolean;
  onRetryAssociations: () => void;
  onSaved: (vendor: Vendor) => void;
  onCancel: () => void;
  /**
   * Shows (`EditToast`) or clears (`null`) the screen's save toast. Cleared when a save starts; never
   * called for a save that settles after this panel closed or switched vendors.
   */
  onToast: (toast: EditToast | null) => void;
  /**
   * Reports a save for `vendorId` starting (`true`) and settling (`false`), even if this panel has
   * closed meanwhile, so the screen can lock that row's Edit toggle until the save settles.
   */
  onSavingChange?: (vendorId: string, saving: boolean) => void;
  /**
   * Asks the screen to turn the card preview to the side the officer is editing: the field's side
   * (focus or change; fields printed on neither side ask nothing) or the front for the photo actions.
   */
  onCardSideRequest?: (side: CardSide) => void;
  /**
   * True while another location dialog for this vendor (the preview's "Store photo") is open: that
   * dialog has its own listener, so the panel's pauses (Addendum B3).
   */
  livePaused?: boolean;
};

/**
 * Inline row editor: photo (upload / replace / remove) and every field, prefilled. Save is disabled
 * until a detail or the photo differs from the saved vendor (and again if the edits are reverted).
 * Save sends the changed details through `updateVendor` and a changed photo through `setVendorPhoto`;
 * a photo-only change skips the field validation so imported vendors with incomplete data can still
 * get a photo. On success the form is re-baselined to the saved vendor (photo kept as the picked URI
 * so it does not reload), the panel reports a success toast through `onToast` (the screen floats it
 * at the top of the viewport), and the panel stays open. On failure it reports an error toast, shows
 * server field errors inline, and keeps the edits for a retry. The panel renders no toast itself.
 * The business address and pin are read-only (ci-location-live-view): they are never sent, and the
 * pin icon or "View store photo" opens the live, view-only location dialog.
 *
 * Live until verified (Addendum B1): while the vendor has no on-site verification, the panel listens
 * to the vendor document (`useVendorLiveLocation`). A CI Location save patches the cached vendor, so
 * the badge, pin helper and print preview follow, and the saved Business Address is moved into the
 * form (`syncSavedField`) without touching the officer's other unsaved edits. Once verified, the
 * listener stops. One listener per vendor: the panel's is paused while a location dialog for this
 * vendor (its own, or the preview's via `livePaused`; each has its own listener) is open, and resumes
 * when it closes if the vendor is still unverified.
 */
export function VendorEditPanel({
  vendor,
  form,
  twoColumn,
  associations,
  associationsError,
  onRetryAssociations,
  onSaved,
  onCancel,
  onToast,
  onSavingChange,
  onCardSideRequest,
  livePaused = false,
}: VendorEditPanelProps) {
  const theme = useTheme();
  const update = useUpdateVendor();
  const updatePhoto = useUpdateVendorPhoto();
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  // The live location dialog: mounted (and listening) only while open.
  const [locationOpen, setLocationOpen] = useState(false);
  const deactivated = vendor.status === 'revoked';
  const verified = locationSource(vendor) === 'on-site';
  useVendorLiveLocation(!verified && !deactivated && !locationOpen && !livePaused ? vendor.id : null);
  // The saved Business Address (cached vendor, patched by either listener) is the locked field's value.
  const { syncSavedField } = form;
  useEffect(() => {
    syncSavedField('businessAddress', vendor.businessAddress);
  }, [vendor.id, vendor.businessAddress, syncSavedField]);
  // `form` is the screen's shared edit form: a save that settles after this panel closed (or now
  // shows another vendor) must not touch it, the toast or the screen.
  const activeVendorId = useRef<string | null>(null);

  useEffect(() => {
    activeVendorId.current = vendor.id;
    return () => {
      activeVendorId.current = null;
    };
  }, [vendor.id]);

  const hasChanges = form.hasFieldChanges || form.hasPhotoChange;

  const onFieldEdit = (field: VendorFormField) => {
    const side = cardSideForField(field);
    if (side) onCardSideRequest?.(side);
  };

  const pick = async () => {
    onCardSideRequest?.(PHOTO_CARD_SIDE);
    setPicking(true);
    setPhotoError(null);
    try {
      const uri = await pickVendorPhoto();
      if (uri) form.setPhoto(uri);
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : 'The photo could not be loaded.');
    } finally {
      setPicking(false);
    }
  };

  const save = async () => {
    if (saving) return;
    const fieldsChanged = form.hasFieldChanges;
    const photoChanged = form.hasPhotoChange;
    if (!fieldsChanged && !photoChanged) return; // Save is disabled; nothing to send.
    onToast(null);
    // The picked URI is what the server now stores; keeping it as the baseline avoids a reload.
    const photoAtSave = form.photoUri;
    const input = fieldsChanged ? form.submit() : null;
    if (fieldsChanged && !input) return; // Inline errors are now visible.
    setSaving(true);
    const savingId = vendor.id;
    const isStale = () => activeVendorId.current !== savingId;
    onSavingChange?.(savingId, true);
    try {
      let saved = vendor;
      if (input) {
        // The address and pin are locked (ci-location-live-view Q5): the server keeps the stored values.
        const { photoUri: _photoUri, businessAddress: _address, ...details } = input;
        saved = await update.mutateAsync({ id: vendor.id, input: details });
      }
      if (photoChanged) saved = await updatePhoto.mutateAsync({ id: vendor.id, photoUri: photoAtSave });
      if (isStale()) return; // The mutation hooks already stored the saved vendor in the list.
      form.reset({ values: vendorToFormValues(saved), photoUri: photoAtSave });
      onToast({ kind: 'success' });
      onSaved(saved);
    } catch (e) {
      if (isStale()) return;
      if (e instanceof VendorError) form.setServerErrors(e.fieldErrors);
      onToast({
        kind: 'error',
        message: e instanceof VendorError ? e.message || VENDOR_ERROR_MESSAGES[e.code] : VENDOR_ERROR_MESSAGES.unknown,
      });
    } finally {
      setSaving(false);
      onSavingChange?.(savingId, false);
    }
  };

  return (
    <View
      testID={`edit-panel-${vendor.id}`}
      accessibilityLabel={`Edit ${vendor.fullName}`}
      style={[styles.root, { borderTopColor: theme.outlineVariant, backgroundColor: deactivated ? theme.deactivatedEditor : theme.surfaceContainerLow }]}>
      <PhotoPickerRow
        mode="edit"
        photoUri={form.photoUri}
        name={form.values.fullName}
        picking={picking}
        error={photoError}
        stacked={!twoColumn}
        onUpload={() => void pick()}
        onReset={() => {
          onCardSideRequest?.(PHOTO_CARD_SIDE);
          form.setPhoto(null);
        }}
        photoTestID="edit-photo"
      />
      <VendorFormFields
        form={form}
        twoColumn={twoColumn}
        associations={associations}
        associationsError={associationsError}
        onRetryAssociations={onRetryAssociations}
        testIDPrefix="edit"
        onFieldEdit={onFieldEdit}
        vendorId={vendor.id}
        lockedLocation={{ businessLocation: vendor.businessLocation, onView: () => setLocationOpen(true) }}
        locationBadge={<LocationSourceBadge vendor={vendor} onViewPhoto={() => setLocationOpen(true)} testID="edit-location-source" />}
      />
      {locationOpen ? (
        <VendorLocationDialog
          vendorId={vendor.id}
          vendorName={vendor.fullName}
          onClose={() => setLocationOpen(false)}
          testID="edit-location-dialog"
        />
      ) : null}
      {/* Cancel and Save changes on the right. Restore is on the row (Amendment E): a deactivated
          vendor's editor cannot be opened. */}
      <View style={styles.footer}>
        <View style={styles.footerEnd}>
          <Button label="Cancel" variant="text" onPress={onCancel} disabled={saving} testID="edit-cancel" />
          <Button
            label="Save changes"
            loadingLabel="Saving…"
            icon="check"
            loading={saving}
            disabled={!hasChanges}
            accessibilityHint={hasChanges ? undefined : SAVE_DISABLED_HINT}
            onPress={() => void save()}
            testID="edit-save"
          />
        </View>
      </View>
    </View>
  );
}
