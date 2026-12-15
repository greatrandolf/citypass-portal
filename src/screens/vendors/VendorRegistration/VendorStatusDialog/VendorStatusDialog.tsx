import { useState } from 'react';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useSetVendorStatus } from '@/hooks/use-vendors';
import { VENDOR_ERROR_MESSAGES, VendorError, type Vendor } from '@/services';

/** What the dialog asks to do: deactivate (`active: false`) or restore (`active: true`) `vendor`. */
export type VendorStatusRequest = { vendor: Pick<Vendor, 'id' | 'fullName'>; active: boolean };

export function deactivateMessage(vendor: Pick<Vendor, 'id' | 'fullName'>): string {
  return `${vendor.fullName}'s ID ${vendor.id} will scan as revoked in the Verifier until the vendor is restored.`;
}

export function restoreMessage(vendor: Pick<Vendor, 'id' | 'fullName'>): string {
  return `${vendor.fullName}'s ID ${vendor.id} will scan as valid again in the Verifier.`;
}

export type VendorStatusDialogProps = {
  /** Null keeps the dialog closed. */
  request: VendorStatusRequest | null;
  onClose: () => void;
  /** After the backend saved the change (the vendor list cache already holds `vendor`). */
  onDone?: (vendor: Vendor, active: boolean) => void;
  testID?: string;
};

/**
 * Confirms deactivating or restoring a vendor (`setVendorStatus`). Cancel changes nothing; while the
 * call runs the dialog is busy, and a failure shows in the dialog so the officer can retry.
 */
export function VendorStatusDialog({ request, onClose, onDone, testID = 'vendor-status-dialog' }: VendorStatusDialogProps) {
  const setStatus = useSetVendorStatus();
  const requestKey = request ? `${request.vendor.id}:${request.active}` : null;
  // Keyed by request, so a new request never shows the previous one's error.
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const error = failure && failure.key === requestKey ? failure.message : null;

  const busy = setStatus.isPending;
  const vendor = request?.vendor;
  const restoring = request?.active === true;

  const confirm = async () => {
    if (!request || !requestKey || busy) return;
    setFailure(null);
    try {
      const saved = await setStatus.mutateAsync({ id: request.vendor.id, active: request.active });
      onDone?.(saved, request.active);
      onClose();
    } catch (e) {
      const message = e instanceof VendorError ? e.message || VENDOR_ERROR_MESSAGES[e.code] : VENDOR_ERROR_MESSAGES.unknown;
      setFailure({ key: requestKey, message });
    }
  };

  return (
    <ConfirmDialog
      visible={request !== null}
      title={vendor ? `${restoring ? 'Restore' : 'Deactivate'} ${vendor.fullName}?` : ''}
      message={vendor ? (restoring ? restoreMessage(vendor) : deactivateMessage(vendor)) : ''}
      confirmLabel={restoring ? 'Restore' : 'Deactivate'}
      confirmVariant={restoring ? 'primary' : 'danger'}
      busy={busy}
      error={error}
      onConfirm={() => void confirm()}
      onCancel={() => {
        if (busy) return;
        setFailure(null);
        onClose();
      }}
      testID={testID}
    />
  );
}
