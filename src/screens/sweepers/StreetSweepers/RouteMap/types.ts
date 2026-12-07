import type { ThemeName } from '@/hooks/use-theme';
import type { District, SweeperRoute } from '@/services/sweepers';
import type { RouteStatus } from '@/utils/sweeper-schedule';

/** One route on the map: its shape, its status at the screen's clock, the status text and its own colour. */
export type RouteMapRoute = {
  route: SweeperRoute;
  status: RouteStatus;
  /** "Unassigned", "Off shift", "Awaiting check-in" or "Checked in 4:12 AM" (the non-colour cue). */
  statusText: string;
  /** `routeColor(route.number)`; drawn only while the status is `checked-in`. */
  color: string;
};

/** Props shared by the web map (Leaflet) and the native fallback, so the screen is platform-agnostic. */
export type RouteMapProps = {
  district: District;
  /** Every route in the district (search filters only the roster; the map always draws them all). */
  routes: readonly RouteMapRoute[];
  /** The highlighted route's ID, or null when nothing is selected. */
  selectedRouteId: string | null;
  onSelect: (routeId: string) => void;
  /** Map height in px (`mapHeight(width)`). */
  height: number;
  scheme: ThemeName;
};
