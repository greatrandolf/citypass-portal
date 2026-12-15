/**
 * Business location map pin (business-location-map). A pin is stored as the string "lat,lng"
 * (6 decimals). Same parsing rule as the backend's `parseBusinessLocation`. The portal only shows the
 * pin (ci-location-live-view): it is set with CI Location in the inspector app.
 */

export type LatLngPoint = { lat: number; lng: number };

/** Philippine bounds for a business pin (catches swapped or garbage coordinates). */
export const PH_BOUNDS = { south: 4.5, north: 21.5, west: 116, east: 127 } as const;

/** Where the map opens when the vendor has no pin yet: Cebu City Hall. */
export const DEFAULT_CENTER: LatLngPoint = { lat: 10.2929, lng: 123.9021 };
export const DEFAULT_ZOOM = 15;
export const PIN_ZOOM = 17;

const LOCATION = /^\s*(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;

/** A valid pin as a point, or null when blank, malformed or outside the Philippines. */
export function parseBusinessLocation(raw: string | null | undefined): LatLngPoint | null {
  const match = LOCATION.exec(raw ?? '');
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  const b = PH_BOUNDS;
  if (!(lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east)) return null;
  return { lat, lng };
}

/** For people: "10.293400, 123.901200". */
export function displayBusinessLocation(point: LatLngPoint): string {
  return `${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}`;
}
