import type { LatLngPoint } from '@/utils/business-location';

/** A view-only map of the business pin (ci-location-live-view): there is no way to change it. */
export type LocationMapProps = {
  /** The pin, or null for none (the map then opens on Cebu City Hall). Follows live updates. */
  value: LatLngPoint | null;
  height: number;
  /** Accessible name of the map region. */
  label: string;
};
