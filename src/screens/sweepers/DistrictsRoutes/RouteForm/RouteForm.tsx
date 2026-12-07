import { useRef, useState } from 'react';

import { TextField } from '@packages/ui/TextField';

import { useSaveRoute } from '@/hooks/use-sweepers';
import { SweepersError, SWEEPERS_ERROR_MESSAGES, type District, type LatLng, type SweeperRoute } from '@/services';
import { cleanText, parseRouteNumber, validateRouteForm, type RouteFormErrors, type RouteFormValues } from '@/utils/sweeper-forms';

import { ShapeEditorPanel } from '../ShapeEditorPanel';
import { styles } from './styles';

export type RouteFormProps = {
  district: District;
  /** null: a new route. */
  route: SweeperRoute | null;
  /** The district's other routes (faint context on the map; next free number). */
  otherRoutes: readonly SweeperRoute[];
  onSaved: (route: SweeperRoute, created: boolean) => void;
  onCancel: () => void;
};

/** The next unused route number (1–99), or '' when all are used. */
export function nextRouteNumber(routes: readonly Pick<SweeperRoute, 'number'>[]): string {
  const used = new Set(routes.map((r) => r.number));
  for (let n = 1; n <= 99; n++) if (!used.has(n)) return String(n);
  return '';
}

/** Create or edit a route: number, label, street and its polygon. Mount with a `key` per route. */
export function RouteForm({ district, route, otherRoutes, onSaved, onCancel }: RouteFormProps) {
  const save = useSaveRoute();
  const initial: RouteFormValues = {
    number: route ? String(route.number) : nextRouteNumber(otherRoutes),
    label: route?.label ?? '',
    street: route?.street ?? '',
  };
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<RouteFormErrors>({});
  const [shapeError, setShapeError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const dirty = values.number !== initial.number || values.label !== initial.label || values.street !== initial.street;

  const set = (key: keyof RouteFormValues) => (v: string) => {
    setValues((s) => ({ ...s, [key]: v }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const submit = async (polygon: readonly LatLng[]) => {
    if (inFlight.current) return;
    const found = validateRouteForm(values);
    setErrors(found);
    setFormError(null);
    setShapeError(undefined);
    if (Object.values(found).some(Boolean)) return;
    inFlight.current = true;
    try {
      const saved = await save.mutateAsync({
        ...(route ? { id: route.id } : {}),
        districtId: district.id,
        number: parseRouteNumber(values.number) as number,
        label: cleanText(values.label),
        street: cleanText(values.street),
        polygon,
      });
      onSaved(saved, !route);
    } catch (e) {
      if (e instanceof SweepersError && e.fieldErrors && Object.keys(e.fieldErrors).length > 0) {
        const { polygon: p, ...rest } = e.fieldErrors;
        setErrors(rest as RouteFormErrors);
        setShapeError(p);
        if (!p && Object.keys(rest).length === 0) setFormError(e.message);
      } else {
        setFormError(e instanceof SweepersError ? e.message : SWEEPERS_ERROR_MESSAGES.unknown);
      }
    } finally {
      inFlight.current = false;
    }
  };

  return (
    <ShapeEditorPanel
      kind="route"
      title={route ? `Edit Route ${route.number}` : `New route in ${district.name}`}
      fieldsDirty={dirty}
      initialPoints={route?.polygon ?? []}
      outline={district.outline}
      contextPolygons={otherRoutes.map((r) => r.polygon)}
      saving={save.isPending}
      formError={formError}
      shapeServerError={shapeError}
      onSave={(points) => void submit(points)}
      onCancel={onCancel}
      testID="route-editor"
      fields={
        <>
          <TextField
            label="Number"
            value={values.number}
            onChangeText={set('number')}
            error={errors.number}
            inputMode="numeric"
            maxLength={2}
            style={styles.number}
            testID="route-number"
          />
          <TextField
            label="Label"
            value={values.label}
            onChangeText={set('label')}
            error={errors.label}
            maxLength={60}
            style={styles.field}
            testID="route-label"
          />
          <TextField
            label="Street (optional)"
            value={values.street}
            onChangeText={set('street')}
            error={errors.street}
            maxLength={120}
            style={styles.field}
            testID="route-street"
          />
        </>
      }
    />
  );
}
