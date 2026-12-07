import { Text, View } from 'react-native';

import { Banner } from '@packages/ui/Banner';
import { Button, type ButtonVariant } from '@packages/ui/Button';
import { Dialog } from '@packages/ui/Dialog';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { styles } from './styles';

export type ConfirmDialogProps = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  confirmVariant?: ButtonVariant;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
  testID?: string;
};

/** A titled confirmation with Cancel / confirm buttons; an error shows as an alert banner. */
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  confirmVariant = 'primary',
  busy,
  error,
  onConfirm,
  onCancel,
  testID,
}: ConfirmDialogProps) {
  const theme = useTheme();
  return (
    <Dialog
      visible={visible}
      title={title}
      onRequestClose={onCancel}
      testID={testID}
      footer={
        <View style={styles.footer}>
          <Button label={cancelLabel} variant="text" onPress={onCancel} disabled={busy} />
          <Button
            label={confirmLabel}
            variant={confirmVariant}
            loading={busy}
            onPress={onConfirm}
            testID={testID ? `${testID}-confirm` : undefined}
          />
        </View>
      }>
      <View style={styles.body}>
        <Text style={[Typography.bodyLg, { color: theme.onSurface }]}>{message}</Text>
        {error ? <Banner variant="error" message={error} /> : null}
      </View>
    </Dialog>
  );
}
