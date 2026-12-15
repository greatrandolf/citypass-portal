/**
 * The business location map on OpenStreetMap tiles (Leaflet + react-leaflet), view-only
 * (ci-location-live-view): no click-to-pin, no drag, no change callback. Reached only through
 * `load-location-map.ts`'s dynamic `import()` (the shared Leaflet chunk re-exports it under this name).
 * The marker follows the `value` prop, so a live CI Location save moves it while the dialog is open.
 */
import L from 'leaflet';
import { useEffect, useRef, useState } from 'react';
import { AttributionControl, MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';

import { MAX_ZOOM, TILE_ATTRIBUTION, TILE_URL } from '../../../sweepers/StreetSweepers/RouteMap/map-style';
import { DEFAULT_CENTER, DEFAULT_ZOOM, PIN_ZOOM, type LatLngPoint } from '@/utils/business-location';

import type { LocationMapProps } from './types';

const PIN_COLOR = '#C62828';

/** A drop pin drawn in SVG (Leaflet's default marker images do not survive bundling). */
const PIN_ICON = L.divIcon({
  className: 'business-location-pin',
  html:
    `<svg width="32" height="44" viewBox="0 0 32 44" aria-hidden="true">` +
    `<path d="M16 1C7.7 1 1 7.6 1 15.8 1 27 16 43 16 43s15-16 15-27.2C31 7.6 24.3 1 16 1z" fill="${PIN_COLOR}" stroke="#fff" stroke-width="2"/>` +
    `<circle cx="16" cy="16" r="5.5" fill="#fff"/></svg>`,
  iconSize: [32, 44],
  iconAnchor: [16, 43],
});

/**
 * Keeps the map on the pin: `setView` at pin zoom when the first pin arrives, `panTo` when it moves.
 * Exported for tests.
 */
export function FollowPin({ value }: { value: LatLngPoint | null }) {
  const map = useMap();
  const last = useRef<LatLngPoint | null>(value);
  const lat = value?.lat;
  const lng = value?.lng;
  useEffect(() => {
    if (lat === undefined || lng === undefined) {
      last.current = null;
      return;
    }
    const previous = last.current;
    if (previous && previous.lat === lat && previous.lng === lng) return;
    if (previous) map.panTo([lat, lng]);
    else map.setView([lat, lng], PIN_ZOOM);
    last.current = { lat, lng };
  }, [map, lat, lng]);
  return null;
}

export function LeafletLocationMap({ value, height }: LocationMapProps) {
  const [map, setMap] = useState<L.Map | null>(null);
  const frame = useRef<HTMLDivElement | null>(null);
  // Where the map first opens: the saved pin, or Cebu City Hall.
  const [start] = useState(() => ({ center: value ?? DEFAULT_CENTER, zoom: value ? PIN_ZOOM : DEFAULT_ZOOM }));

  // The dialog animates in: repaint the tiles once it has its final size.
  useEffect(() => {
    if (!map) return;
    const id = setTimeout(() => map.invalidateSize(), 250);
    return () => clearTimeout(id);
  }, [map]);

  // The pane's width changes when the dialog layout switches between side-by-side and stacked.
  useEffect(() => {
    const node = frame.current;
    if (!map || !node || typeof ResizeObserver === 'undefined') return;
    let width = node.getBoundingClientRect().width;
    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width ?? width;
      if (next !== width) {
        width = next;
        map.invalidateSize();
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [map]);

  return (
    <div ref={frame} style={{ position: 'relative', zIndex: 0, isolation: 'isolate', width: '100%', height }} data-testid="location-map">
      <MapContainer
        ref={setMap}
        center={[start.center.lat, start.center.lng]}
        zoom={start.zoom}
        maxZoom={MAX_ZOOM}
        attributionControl={false}
        style={{ height: '100%', width: '100%' }}>
        <TileLayer url={TILE_URL} maxZoom={MAX_ZOOM} />
        <AttributionControl position="bottomleft" prefix={false} />
        <TileAttribution />
        <FollowPin value={value} />
        {value ? <Marker position={[value.lat, value.lng]} icon={PIN_ICON} keyboard={false} title="Business location" /> : null}
      </MapContainer>
    </div>
  );
}

/** Adds the OpenStreetMap credit once (TileLayer's own attribution prop would duplicate on remount). */
function TileAttribution() {
  const map = useMapEvents({});
  useEffect(() => {
    map.attributionControl?.addAttribution(TILE_ATTRIBUTION);
    return () => {
      map.attributionControl?.removeAttribution(TILE_ATTRIBUTION);
    };
  }, [map]);
  return null;
}
