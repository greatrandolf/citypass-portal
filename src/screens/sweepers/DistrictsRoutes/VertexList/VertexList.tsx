import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@packages/ui/Button';
import { TextField } from '@packages/ui/TextField';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { LatLng } from '@/services/sweepers';
import { formatLatLng, parseLatLngText } from '@/utils/polygon-draft';

import { styles } from './styles';

export const POINT_FORMAT_ERROR = 'Enter latitude and longitude, e.g. 10.30123, 123.89456';

export type VertexListProps = {
  points: readonly LatLng[];
  canUndo: boolean;
  onAdd: (point: LatLng) => void;
  onRemove: (index: number) => void;
  onUndo: () => void;
  onClear: () => void;
  /** The shape's first problem (`validatePolygonDraft`), announced politely; null when valid. */
  error: string | null;
  /** Whether to show `error` yet (after the first edit or a save attempt). */
  showError: boolean;
};

/** The draft's points as a list (keyboard and screen-reader access to the shape), with Undo / Clear. */
export function VertexList({ points, canUndo, onAdd, onRemove, onUndo, onClear, error, showError }: VertexListProps) {
  const theme = useTheme();
  const [text, setText] = useState('');
  const [textError, setTextError] = useState<string | undefined>();

  const add = () => {
    const point = parseLatLngText(text);
    if (!point) {
      setTextError(POINT_FORMAT_ERROR);
      return;
    }
    onAdd(point);
    setText('');
    setTextError(undefined);
  };

  return (
    <View style={styles.root} testID="vertex-list">
      <View style={styles.header}>
        <Text accessibilityRole="header" aria-level={3} style={[Typography.titleMd, { color: theme.onSurface }]}>
          {`Points (${points.length})`}
        </Text>
        <View style={styles.tools}>
          <Button label="Undo" variant="outline" size="sm" icon="undo" disabled={!canUndo} onPress={onUndo} testID="vertex-undo" />
          <Button label="Clear" variant="outline" size="sm" icon="close" disabled={points.length === 0} onPress={onClear} testID="vertex-clear" />
        </View>
      </View>

      {points.length === 0 ? (
        <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>
          No points yet. Click the map, use “Add point at map centre”, or type a point below.
        </Text>
      ) : (
        <View style={styles.list}>
          {points.map((p, i) => (
            <View key={i} style={[styles.row, { borderColor: theme.outlineVariant }]} testID={`vertex-${i + 1}`}>
              <Text style={[Typography.bodyMd, styles.rowText, { color: theme.onSurface }]}>
                {`Point ${i + 1} — `}
                <Text style={Typography.monoSm}>{formatLatLng(p)}</Text>
              </Text>
              <Button
                label="Remove"
                variant="text"
                size="sm"
                accessibilityLabel={`Remove point ${i + 1}`}
                onPress={() => onRemove(i)}
                testID={`vertex-remove-${i + 1}`}
              />
            </View>
          ))}
        </View>
      )}

      <View style={styles.addRow}>
        <TextField
          label="Add point (lat, lng)"
          value={text}
          onChangeText={(v) => {
            setText(v);
            if (textError) setTextError(undefined);
          }}
          placeholder="10.30123, 123.89456"
          error={textError}
          autoCapitalize="none"
          autoCorrect={false}
          inputMode="decimal"
          onSubmitEditing={add}
          style={styles.addField}
          testID="vertex-input"
        />
        <Button label="Add" variant="outline" icon="add" onPress={add} style={styles.addButton} testID="vertex-add" />
      </View>

      <View accessibilityLiveRegion="polite" aria-live="polite">
        {showError && error ? (
          <Text role="alert" style={[Typography.labelMd, { color: theme.error }]} testID="shape-error">
            {error}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
