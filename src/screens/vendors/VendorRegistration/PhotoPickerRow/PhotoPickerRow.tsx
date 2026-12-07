import { Image } from 'expo-image';
import { Text, View } from 'react-native';

import { Button } from '@packages/ui/Button';
import { InitialsAvatar } from '@packages/ui/InitialsAvatar';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { styles } from './styles';

export type PhotoPickerRowProps = {
  photoUri: string | null;
  name: string;
  onUpload: () => void;
  onReset: () => void;
  picking: boolean;
  error?: string | null;
  stacked: boolean;
  /** Edit mode: "Replace Photo" / "Remove" for a vendor that already has a photo. */
  mode?: 'new' | 'edit';
  photoTestID?: string;
};

export function PhotoPickerRow({
  photoUri,
  name,
  onUpload,
  onReset,
  picking,
  error,
  stacked,
  mode = 'new',
  photoTestID = 'form-photo',
}: PhotoPickerRowProps) {
  const editing = mode === 'edit';
  const theme = useTheme();
  return (
    <View
      style={[
        styles.root,
        stacked ? styles.column : styles.row,
        { backgroundColor: theme.surfaceContainerLow, borderColor: theme.outlineVariant },
      ]}>
      {photoUri ? (
        <Image
          source={{ uri: photoUri }}
          contentFit="cover"
          accessibilityLabel="Vendor 2x2 ID photo"
          testID={photoTestID}
          style={[styles.photo, { borderColor: theme.outlineVariant }]}
        />
      ) : (
        <InitialsAvatar name={name} size={96} />
      )}
      <View style={styles.body}>
        <View style={styles.text}>
          <Text style={[Typography.titleMd, { color: theme.onSurface }]}>Vendor 2x2 ID Photo</Text>
          <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>
            JPG or PNG, front-facing on plain background for PVC card printing.
          </Text>
        </View>
        {error ? (
          <Text accessibilityRole="alert" style={[Typography.labelMd, { color: theme.error }]}>
            {error}
          </Text>
        ) : null}
        <View style={styles.actions}>
          <Button
            label={editing && photoUri ? 'Replace Photo' : 'Upload Photo'}
            loadingLabel="Choosing photo…"
            icon="add-photo"
            loading={picking}
            onPress={onUpload}
          />
          <Button
            label={editing ? 'Remove' : 'Reset'}
            variant="text"
            accessibilityLabel={editing ? 'Remove photo' : 'Reset photo'}
            disabled={!photoUri}
            onPress={onReset}
          />
        </View>
      </View>
    </View>
  );
}
