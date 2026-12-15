import { useState } from 'react';
import { View } from 'react-native';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { Dialog } from '@packages/ui/Dialog';
import { Breakpoints, useBreakpoint } from '@packages/responsive';

import type { VendorFormState } from '@/hooks/use-vendor-form';
import type { Association, IssuedVendor } from '@/services';
import { getExpiryStatus } from '@/utils/expiry';
import { cardStatus } from '@/utils/vendor-display-status';

import { IdCardPreviewPanel, type CardSide } from '../IdCardPreviewPanel';
import { RegistrationForm } from '../RegistrationForm';
import { draftCardData } from './draft-card-data';
import { styles } from './styles';

export const ADD_DIALOG_TITLE = 'New Vendor Registration';
export const DISCARD_TEXT = 'Discard this new vendor? The details you entered will be lost.';

/** Widest the dialog gets with the preview beside the form. */
export const ADD_DIALOG_WIDE_MAX_WIDTH = 1200;
/**
 * Preview pane width beside the form: ≥ 1200 px window (form ≈ 720 px), and 1024–1199 px (form ≈ 576
 * px). Widened from the plan's 400 / 340 at the user's request; the card scales to the pane.
 */
export const ADD_PREVIEW_PANE_WIDE = 480;
export const ADD_PREVIEW_PANE_NARROW = 400;

export type AddVendorDialogProps = {
  visible: boolean;
  onClose: () => void;
  form: VendorFormState;
  nextId: string | null | undefined;
  /** Phones (< 640 px): full-screen dialog with a one-column form. */
  fullScreen: boolean;
  /** Wide windows (≥ 1024 px): the card preview sits in a pane beside the form instead of above it. */
  previewBeside: boolean;
  associations: readonly Association[] | undefined;
  associationsError: boolean;
  onRetryAssociations: () => void;
  onIssued: (vendor: IssuedVendor) => void;
};

/**
 * "Add vendor": the registration form in a modal dialog, with a live preview of the printable card
 * that turns to the side printing the field being edited. Escape, the close button, the backdrop
 * and Cancel close it; when the form has changes they ask to discard them first.
 */
export function AddVendorDialog({
  visible,
  onClose,
  form,
  nextId,
  fullScreen,
  previewBeside,
  associations,
  associationsError,
  onRetryAssociations,
  onIssued,
}: AddVendorDialogProps) {
  const { width } = useBreakpoint();
  const [confirming, setConfirming] = useState(false);
  // The dialog card's own side; the page preview behind the dialog is never turned from here.
  const [cardSide, setCardSide] = useState<CardSide>('front');
  // Each opening starts on the front (set while rendering, so the card never mounts on the back).
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setCardSide('front');
  }

  const close = () => {
    setConfirming(false);
    onClose();
  };
  const requestClose = () => {
    if (form.isDirty) setConfirming(true);
    else close();
  };
  const discard = () => {
    form.reset();
    close();
  };

  const beside = previewBeside && !fullScreen;
  const preview = (
    <IdCardPreviewPanel
      data={draftCardData(form.values, form.photoUri, nextId, associations)}
      // A new vendor has no verified location yet: a valid expiry previews as Pending CI.
      status={cardStatus(getExpiryStatus(form.values.expiryDate, new Date()), false)}
      isDraft
      side={cardSide}
      onSideChange={setCardSide}
      testIDPrefix="add-preview"
    />
  );

  return (
    <Dialog
      visible={visible}
      title={ADD_DIALOG_TITLE}
      onRequestClose={requestClose}
      fullScreen={fullScreen}
      maxWidth={beside ? ADD_DIALOG_WIDE_MAX_WIDTH : undefined}
      aside={beside ? preview : undefined}
      asideWidth={width >= Breakpoints.twoColumn ? ADD_PREVIEW_PANE_WIDE : ADD_PREVIEW_PANE_NARROW}
      testID="add-vendor-dialog"
      footer={
        confirming ? (
          <Banner variant="info" message={DISCARD_TEXT} testID="discard-confirm">
            <View style={styles.confirmActions}>
              <Button label="Keep editing" variant="outline" size="sm" onPress={() => setConfirming(false)} />
              <Button label="Discard" size="sm" onPress={discard} testID="discard-new-vendor" />
            </View>
          </Banner>
        ) : undefined
      }>
      {beside ? null : (
        <View style={fullScreen ? styles.previewStackedFull : styles.previewStacked} testID="add-preview-stacked">
          {preview}
        </View>
      )}
      <RegistrationForm
        form={form}
        nextId={nextId}
        twoColumn={!fullScreen}
        associations={associations}
        associationsError={associationsError}
        onRetryAssociations={onRetryAssociations}
        onCancel={requestClose}
        onCardSideRequest={setCardSide}
        onIssued={(vendor) => {
          setConfirming(false);
          onIssued(vendor);
        }}
      />
    </Dialog>
  );
}
