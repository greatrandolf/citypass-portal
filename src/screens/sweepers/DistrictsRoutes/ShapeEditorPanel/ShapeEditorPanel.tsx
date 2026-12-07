import { useReducer, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { Card } from '@packages/ui/Card';
import { useBreakpoint } from '@packages/responsive';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Typography } from '@/constants/theme';
import { useTheme, useThemeName } from '@/hooks/use-theme';
import type { LatLng } from '@/services/sweepers';
import { polygonDraftReducer, validatePolygonDraft, type PolygonKind } from '@/utils/polygon-draft';

import { mapHeight } from '../../StreetSweepers/RouteMap/map-style';
import { PolygonEditor } from '../PolygonEditor';
import { VertexList } from '../VertexList';
import { styles } from './styles';

export const DISCARD_TITLE = 'Discard changes?';
export const DISCARD_MESSAGE = 'Your changes to this shape and its details will be lost.';

export type ShapeEditorPanelProps = {
  kind: PolygonKind;
  /** "New route", "Edit Route 3", "New district", "Edit District 2". */
  title: string;
  /** The form fields (route: Number, Label, Street; district: Name). */
  fields: ReactNode;
  /** Whether the fields differ from what was loaded (for the unsaved-changes prompt). */
  fieldsDirty: boolean;
  initialPoints: readonly LatLng[];
  outline: readonly LatLng[] | null;
  contextPolygons: readonly (readonly LatLng[])[];
  saving: boolean;
  /** A server error without a field (shown as an alert banner). */
  formError: string | null;
  /** Server message for the shape (`fieldErrors.polygon` / `fieldErrors.outline`). */
  shapeServerError?: string;
  onSave: (points: readonly LatLng[]) => void;
  onCancel: () => void;
  testID?: string;
};

/**
 * The editor panel shared by routes and districts: the map editor, the fields, the vertex list and
 * Save / Cancel. Save stays disabled while the shape breaks a rule (same rules as the server); Cancel
 * with unsaved changes asks first. Mount it with a `key` per record so its draft starts fresh.
 */
export function ShapeEditorPanel({
  kind,
  title,
  fields,
  fieldsDirty,
  initialPoints,
  outline,
  contextPolygons,
  saving,
  formError,
  shapeServerError,
  onSave,
  onCancel,
  testID,
}: ShapeEditorPanelProps) {
  const theme = useTheme();
  const scheme = useThemeName();
  const { width } = useBreakpoint();
  const [draft, dispatch] = useReducer(polygonDraftReducer, { points: [...initialPoints], history: [] });
  const [confirmLeave, setConfirmLeave] = useState(false);
  const shapeError = validatePolygonDraft(draft.points, kind);
  const shapeDirty = draft.history.length > 0;
  const shownError = shapeError ?? (shapeDirty ? null : (shapeServerError ?? null));

  const cancel = () => {
    if (shapeDirty || fieldsDirty) setConfirmLeave(true);
    else onCancel();
  };

  return (
    <Card style={styles.card} testID={testID}>
      <Text accessibilityRole="header" aria-level={2} style={[Typography.titleLgDisplay, { color: theme.onSurface }]}>
        {title}
      </Text>
      {formError ? <Banner variant="error" message={formError} testID="editor-error" /> : null}
      <View style={styles.fields}>{fields}</View>
      <PolygonEditor
        kind={kind}
        points={draft.points}
        onAdd={(point) => dispatch({ type: 'add', point })}
        onMove={(index, point) => dispatch({ type: 'move', index, point })}
        outline={outline}
        contextPolygons={contextPolygons}
        height={mapHeight(width)}
        scheme={scheme}
        label={kind === 'route' ? 'Route shape editor' : 'District outline editor'}
      />
      <VertexList
        points={draft.points}
        canUndo={draft.history.length > 0}
        onAdd={(point) => dispatch({ type: 'add', point })}
        onRemove={(index) => dispatch({ type: 'remove', index })}
        onUndo={() => dispatch({ type: 'undo' })}
        onClear={() => dispatch({ type: 'clear' })}
        error={shownError}
        showError={draft.points.length > 0 || shapeDirty || !!shapeServerError}
      />
      <View style={styles.actions}>
        <Button label="Cancel" variant="text" onPress={cancel} disabled={saving} testID="editor-cancel" />
        <Button
          label="Save"
          icon="check"
          loading={saving}
          loadingLabel="Saving"
          disabled={shapeError !== null}
          onPress={() => onSave(draft.points)}
          testID="editor-save"
        />
      </View>
      <ConfirmDialog
        visible={confirmLeave}
        title={DISCARD_TITLE}
        message={DISCARD_MESSAGE}
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        onConfirm={() => {
          setConfirmLeave(false);
          onCancel();
        }}
        onCancel={() => setConfirmLeave(false)}
        testID="discard-dialog"
      />
    </Card>
  );
}
