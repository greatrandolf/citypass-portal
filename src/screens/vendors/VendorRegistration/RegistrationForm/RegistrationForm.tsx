import { useState } from 'react';
import { Text, View } from 'react-native';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';

import { Typography } from '@/constants/theme';
import type { VendorFormState } from '@/hooks/use-vendor-form';
import { useCreateVendor } from '@/hooks/use-vendors';
import { useTheme } from '@/hooks/use-theme';
import { pickVendorPhoto, VENDOR_ERROR_MESSAGES, VendorError, type Association, type IssuedVendor } from '@/services';
import type { VendorFormField } from '@/utils/validation';

import { cardSideForField, PHOTO_CARD_SIDE, type CardSide } from '../IdCardPreviewPanel';
import { PhotoPickerRow } from '../PhotoPickerRow';
import { VendorFormFields } from '../VendorFormFields';
import { styles } from './styles';

export type RegistrationFormProps = {
  form: VendorFormState;
  /** The ID the next vendor will get; null when exhausted, undefined while loading. */
  nextId: string | null | undefined;
  twoColumn: boolean;
  /** Associations from imports; undefined while loading. */
  associations: readonly Association[] | undefined;
  associationsError: boolean;
  onRetryAssociations: () => void;
  /** Called after the backend issued the ID (the form is already reset). */
  onIssued: (vendor: IssuedVendor) => void;
  onCancel: () => void;
  /**
   * Asks the dialog's card preview to show `side`: the side that prints the field being focused or
   * changed (`CARD_SIDE_BY_FIELD`), or the front for Upload/Replace and Reset photo. Fields
   * printed on neither side ask for nothing.
   */
  onCardSideRequest?: (side: CardSide) => void;
};

/** Visible caption above the next-ID chip: the ID is a preview, the server assigns the final one. */
export const NEXT_ID_PREVIEW_LABEL = 'Next ID (preview)';

/** The "Add vendor" dialog body: next ID, photo, every field, and "Generate QR & Issue ID". */
export function RegistrationForm({
  form,
  nextId,
  twoColumn,
  associations,
  associationsError,
  onRetryAssociations,
  onIssued,
  onCancel,
  onCardSideRequest,
}: RegistrationFormProps) {
  const theme = useTheme();
  const create = useCreateVendor();
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const onFieldEdit = (field: VendorFormField) => {
    const side = cardSideForField(field);
    if (side) onCardSideRequest?.(side);
  };

  const uploadPhoto = async () => {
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

  const issue = () => {
    if (create.isPending) return;
    setError(null);
    const input = form.submit();
    if (!input) return;
    create.mutate(input, {
      onSuccess: (vendor) => {
        form.reset();
        onIssued(vendor);
      },
      onError: (e) => {
        if (e instanceof VendorError) form.setServerErrors(e.fieldErrors);
        setError(e instanceof VendorError ? e.message || VENDOR_ERROR_MESSAGES[e.code] : VENDOR_ERROR_MESSAGES.unknown);
      },
    });
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={[Typography.bodyMd, styles.headerText, { color: theme.onSurfaceVariant }]}>
          Upload vendor photo and choose the association to issue a QR-verified ID
        </Text>
        <View style={styles.idPreview}>
          <Text style={[Typography.labelSm, { color: theme.onSurfaceVariant }]}>
            {NEXT_ID_PREVIEW_LABEL}
          </Text>
          {/* A preview only: the server assigns the real ID on save (it may differ if another officer saves first). */}
          <Text
            testID="next-vendor-id"
            accessibilityLabel={
              nextId === undefined
                ? 'Next vendor ID preview loading'
                : nextId
                  ? `Next vendor ID preview ${nextId}. The final ID is assigned when you save.`
                  : 'Next vendor ID preview: no IDs left'
            }
            style={[Typography.monoMd, styles.idChip, { backgroundColor: theme.surfaceContainer, color: theme.primary }]}>
            {nextId === undefined ? '…' : (nextId ?? 'No IDs left')}
          </Text>
        </View>
      </View>

      {error ? <Banner variant="error" message={error} onDismiss={() => setError(null)} testID="issue-error" /> : null}

      <PhotoPickerRow
        photoUri={form.photoUri}
        name={form.values.fullName}
        picking={picking}
        error={photoError}
        stacked={!twoColumn}
        onUpload={() => void uploadPhoto()}
        onReset={() => {
          onCardSideRequest?.(PHOTO_CARD_SIDE);
          form.setPhoto(null);
        }}
      />

      <VendorFormFields
        form={form}
        twoColumn={twoColumn}
        associations={associations}
        associationsError={associationsError}
        onRetryAssociations={onRetryAssociations}
        onFieldEdit={onFieldEdit}
      />

      <View style={[styles.footer, { borderTopColor: theme.outlineVariant }]}>
        <Text style={[Typography.labelSm, styles.footerNote, { color: theme.onSurfaceVariant }]}>
          QR payload updates automatically with Vendor ID & expiry
        </Text>
        <View style={styles.footerActions}>
          <Button label="Cancel" variant="text" onPress={onCancel} disabled={create.isPending} testID="add-cancel" />
          <Button
            label="Generate QR & Issue ID"
            loadingLabel="Issuing ID…"
            icon="qr"
            loading={create.isPending}
            disabled={nextId === null}
            onPress={issue}
            testID="issue-id"
          />
        </View>
      </View>
    </View>
  );
}
