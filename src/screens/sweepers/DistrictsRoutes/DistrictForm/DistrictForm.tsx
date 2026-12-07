import { useRef, useState } from 'react';

import { TextField } from '@packages/ui/TextField';

import { useSaveDistrict } from '@/hooks/use-sweepers';
import { SweepersError, SWEEPERS_ERROR_MESSAGES, type District, type LatLng, type SweeperRoute } from '@/services';
import { cleanText, validateDistrictName } from '@/utils/sweeper-forms';

import { ShapeEditorPanel } from '../ShapeEditorPanel';
import { styles } from './styles';

export type DistrictFormProps = {
  /** null: a new district. */
  district: District | null;
  /** The district's routes (faint context while editing its outline). */
  routes: readonly SweeperRoute[];
  onSaved: (district: District, created: boolean) => void;
  onCancel: () => void;
};

/** Create or edit a district: its name and outline. Mount with a `key` per district. */
export function DistrictForm({ district, routes, onSaved, onCancel }: DistrictFormProps) {
  const save = useSaveDistrict();
  const initialName = district?.name ?? '';
  const [name, setName] = useState(initialName);
  const [nameError, setNameError] = useState<string | undefined>();
  const [shapeError, setShapeError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const submit = async (outline: readonly LatLng[]) => {
    if (inFlight.current) return;
    const found = validateDistrictName(name);
    setNameError(found);
    setFormError(null);
    setShapeError(undefined);
    if (found) return;
    inFlight.current = true;
    try {
      const saved = await save.mutateAsync({ ...(district ? { id: district.id } : {}), name: cleanText(name), outline });
      onSaved(saved, !district);
    } catch (e) {
      const fields = e instanceof SweepersError ? e.fieldErrors : undefined;
      if (fields?.name || fields?.outline) {
        setNameError(fields.name);
        setShapeError(fields.outline);
      } else {
        setFormError(e instanceof SweepersError ? e.message : SWEEPERS_ERROR_MESSAGES.unknown);
      }
    } finally {
      inFlight.current = false;
    }
  };

  return (
    <ShapeEditorPanel
      kind="district"
      title={district ? `Edit ${district.name}` : 'New district'}
      fieldsDirty={name !== initialName}
      initialPoints={district?.outline ?? []}
      outline={null}
      contextPolygons={routes.map((r) => r.polygon)}
      saving={save.isPending}
      formError={formError}
      shapeServerError={shapeError}
      onSave={(points) => void submit(points)}
      onCancel={onCancel}
      testID="district-editor"
      fields={
        <TextField
          label="Name"
          value={name}
          onChangeText={(v) => {
            setName(v);
            if (nameError) setNameError(undefined);
          }}
          error={nameError}
          maxLength={60}
          style={styles.field}
          testID="district-name"
        />
      }
    />
  );
}
