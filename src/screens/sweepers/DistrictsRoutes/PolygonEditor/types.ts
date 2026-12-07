import type { ThemeName } from '@/hooks/use-theme';
import type { LatLng } from '@/services/sweepers';
import type { PolygonKind } from '@/utils/polygon-draft';

/** Props shared by the web editor (Leaflet) and the native fallback. */
export type PolygonEditorProps = {
  kind: PolygonKind;
  /** The draft's vertices, in order (open ring). */
  points: readonly LatLng[];
  onAdd: (point: LatLng) => void;
  onMove: (index: number, point: LatLng) => void;
  /** Faint, non-interactive context: the district outline (route editing). */
  outline: readonly LatLng[] | null;
  /** Faint, non-interactive context: the district's other routes. */
  contextPolygons: readonly (readonly LatLng[])[];
  /** Editor height in px. */
  height: number;
  scheme: ThemeName;
  /** Accessible name of the map region, e.g. "Route shape editor". */
  label: string;
};
