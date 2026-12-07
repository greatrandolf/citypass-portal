import { useRef, useState } from 'react';
import { View } from 'react-native';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { Dialog } from '@packages/ui/Dialog';
import { TextField } from '@packages/ui/TextField';

import { useCreateCleaner, useUpdateCleaner } from '@/hooks/use-sweepers';
import { SweepersError, SWEEPERS_ERROR_MESSAGES, type Cleaner } from '@/services';
import { cleanText, validateCleanerName } from '@/utils/sweeper-forms';

import { styles } from './styles';

export const NAME_HINT = 'LAST, FIRST MIDDLE';

export type CleanerFormDialogProps = {
  visible: boolean;
  /** null: add a new cleaner; otherwise edit this one. */
  cleaner: Cleaner | null;
  onClose: () => void;
  onSaved: (cleaner: Cleaner, created: boolean) => void;
};

/** Add / edit a cleaner (name only, plan D5). Server field errors show under the field; the typed value is kept. */
export function CleanerFormDialog({ visible, cleaner, onClose, onSaved }: CleanerFormDialogProps) {
  const create = useCreateCleaner();
  const update = useUpdateCleaner();
  const [name, setName] = useState(cleaner?.fullName ?? '');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const busy = create.isPending || update.isPending;

  const submit = async () => {
    if (inFlight.current) return;
    const found = validateCleanerName(name);
    setError(found);
    if (found) return;
    inFlight.current = true;
    setFormError(null);
    try {
      const saved = cleaner
        ? await update.mutateAsync({ id: cleaner.id, fullName: cleanText(name) })
        : await create.mutateAsync({ fullName: cleanText(name) });
      onSaved(saved, !cleaner);
    } catch (e) {
      if (e instanceof SweepersError && e.fieldErrors?.fullName) setError(e.fieldErrors.fullName);
      else setFormError(e instanceof SweepersError ? e.message : SWEEPERS_ERROR_MESSAGES.unknown);
    } finally {
      inFlight.current = false;
    }
  };

  return (
    <Dialog
      visible={visible}
      title={cleaner ? `Edit ${cleaner.fullName}` : 'Add cleaner'}
      onRequestClose={onClose}
      testID="cleaner-dialog"
      footer={
        <View style={styles.footer}>
          <Button label="Cancel" variant="text" onPress={onClose} disabled={busy} />
          <Button label="Save" icon="check" loading={busy} loadingLabel="Saving" onPress={() => void submit()} testID="cleaner-save" />
        </View>
      }>
      <View style={styles.form}>
        {formError ? <Banner variant="error" message={formError} /> : null}
        <TextField
          label="Full name"
          value={name}
          onChangeText={(v) => {
            setName(v);
            if (error) setError(undefined);
          }}
          error={error}
          helperText={NAME_HINT}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect={false}
          editable={!busy}
          onSubmitEditing={() => void submit()}
          testID="cleaner-name"
        />
      </View>
    </Dialog>
  );
}
