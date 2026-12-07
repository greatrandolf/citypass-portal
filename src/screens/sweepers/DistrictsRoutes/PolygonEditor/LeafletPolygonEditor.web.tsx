/**
 * The shape editor for district outlines and route polygons (Leaflet + react-leaflet). With
 * `LeafletRouteMap.web.tsx`, the only modules that import `leaflet` / `react-leaflet`; reached only
 * through `load-polygon-editor.ts`'s dynamic `import()`.
 *
 * Click the map to add a point; drag a numbered point to move it. Points are keyboard-focusable
 * markers named "Point N". Without a mouse, "Add point at map centre" adds the point under the
 * crosshair (pan with the arrow keys first), and the vertex list beside the map edits every point.
 */
import L from 'leaflet';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { AttributionControl, MapContainer, Marker, Polygon, Polyline, TileLayer, useMapEvents } from 'react-leaflet';

import { Button } from '@packages/ui/Button';
import { Icon } from '@packages/ui/Icon';
import { IconButton } from '@packages/ui/IconButton';

import { Colors, MapTokens } from '@/constants/theme';
import type { LatLng } from '@/services/sweepers';
import { boundsOf, CEBU_BOUNDS, type Bounds } from '@/utils/geo';
import { idleContextStyle } from '@/utils/route-color';

import { MAX_ZOOM, TILE_ATTRIBUTION, TILE_URL } from '../../StreetSweepers/RouteMap/map-style';
import { crosshairStyle, editorContainerStyle, editorWrapperStyle, overlayStyle } from './styles';
import type { PolygonEditorProps } from './types';

/** The editor may zoom out to the whole city (a new district starts there). */
const EDITOR_MIN_ZOOM = 11;
const FIT_PADDING: [number, number] = [24, 24];
/** 6 decimals ≈ 0.1 m: enough precision, short numbers in the list. */
const round = (n: number) => Math.round(n * 1e6) / 1e6;
const toPoint = (ll: L.LatLng): LatLng => [round(ll.lat), round(ll.lng)];
const toLeaflet = (b: Bounds) => L.latLngBounds([b.south, b.west], [b.north, b.east]);
const asLatLngs = (points: readonly LatLng[]) => points as unknown as L.LatLngTuple[];
const asLatLng = (point: LatLng) => point as unknown as L.LatLngTuple;

/** The first view: the draft, else the district outline, else Cebu City. */
function initialBounds(points: readonly LatLng[], outline: readonly LatLng[] | null): L.LatLngBounds {
  if (points.length >= 2) return toLeaflet(boundsOf(points));
  if (outline && outline.length >= 2) return toLeaflet(boundsOf(outline));
  return toLeaflet(CEBU_BOUNDS);
}

function vertexIcon(n: number, color: string, text: string, ring: string): L.DivIcon {
  return L.divIcon({
    className: 'polygon-editor-vertex',
    html: `<span style="display:flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:50%;background:${color};color:${text};border:2px solid ${ring};font:600 9px/1 system-ui,sans-serif;box-sizing:content-box">${n}</span>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
}

/** Map clicks add a point. */
function ClickToAdd({ onAdd }: { onAdd: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onAdd(toPoint(e.latlng)) });
  return null;
}

function Vertex({ index, point, icon, onMove }: { index: number; point: LatLng; icon: L.DivIcon; onMove: (i: number, p: LatLng) => void }) {
  const ref = useRef<L.Marker>(null);
  const name = `Point ${index + 1}`;
  const handlers = useMemo(
    () => ({
      dragend: () => {
        const m = ref.current;
        if (m) onMove(index, toPoint(m.getLatLng()));
      },
    }),
    [index, onMove],
  );
  // Leaflet makes keyboard markers focusable buttons; give each one its name.
  useEffect(() => {
    ref.current?.getElement()?.setAttribute('aria-label', name);
  }, [name, icon]);
  return <Marker ref={ref} position={asLatLng(point)} icon={icon} draggable keyboard title={name} eventHandlers={handlers} />;
}

export function LeafletPolygonEditor({ points, onAdd, onMove, outline, contextPolygons, height, scheme }: PolygonEditorProps) {
  const theme = Colors[scheme];
  const [map, setMap] = useState<L.Map | null>(null);
  const [zoom, setZoom] = useState(EDITOR_MIN_ZOOM);
  // Fixed on mount: later edits never move the view under the user.
  const [bounds] = useState(() => initialBounds(points, outline));
  const icons = useMemo(
    () => points.map((_, i) => vertexIcon(i + 1, theme.primary, theme.onPrimary, theme.surfaceContainerLowest)),
    [points, theme.primary, theme.onPrimary, theme.surfaceContainerLowest],
  );

  useEffect(() => {
    if (!map) return;
    const update = () => setZoom(map.getZoom());
    update();
    map.on('zoomend', update);
    return () => {
      map.off('zoomend', update);
    };
  }, [map]);

  // Repaint tiles after the layout changes size.
  const wrapperRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = wrapperRef.current;
    if (!map || !el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(el);
    return () => observer.disconnect();
  }, [map]);

  useEffect(() => {
    const pane = map?.getPane('tilePane');
    if (pane) pane.style.filter = scheme === 'dark' ? MapTokens.darkTileFilter : '';
  }, [map, scheme]);

  const draftStyle = { color: theme.primary, weight: 3, fillColor: theme.primary, fillOpacity: 0.2, interactive: false } as const;
  const cssVars = {
    height,
    '--map-surface': theme.surfaceContainerLowest,
    '--map-on-surface': theme.onSurface,
    '--map-outline': theme.outlineVariant,
    '--map-link': theme.primary,
    '--map-focus': theme.primary,
  } as CSSProperties;

  return (
    <div ref={wrapperRef} className="route-map" style={{ ...editorWrapperStyle, ...cssVars }}>
      <MapContainer
        ref={setMap}
        bounds={bounds}
        boundsOptions={{ padding: FIT_PADDING }}
        minZoom={EDITOR_MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        zoomControl={false}
        attributionControl={false}
        scrollWheelZoom={false}
        // A double click would add two points and zoom; while editing it only adds points.
        doubleClickZoom={false}
        keyboard
        style={editorContainerStyle}>
        <AttributionControl position="bottomleft" prefix={false} />
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} minZoom={EDITOR_MIN_ZOOM} maxZoom={MAX_ZOOM} />
        <ClickToAdd onAdd={onAdd} />
        {outline && outline.length >= 3 ? (
          <Polygon
            positions={asLatLngs(outline)}
            interactive={false}
            pathOptions={{ color: theme.primary, weight: 2, dashArray: MapTokens.outlineDash, fill: false, interactive: false }}
          />
        ) : null}
        {contextPolygons.map((p, i) => (
          <Polygon
            // Context shapes never reorder while the editor is open.
            key={i}
            positions={asLatLngs(p)}
            interactive={false}
            pathOptions={{ ...idleContextStyle(scheme), interactive: false }}
          />
        ))}
        {points.length >= 3 ? (
          <Polygon positions={asLatLngs(points)} interactive={false} pathOptions={draftStyle} />
        ) : points.length === 2 ? (
          <Polyline positions={asLatLngs(points)} interactive={false} pathOptions={draftStyle} />
        ) : null}
        {points.map((p, i) => (
          <Vertex key={i} index={i} point={p} icon={icons[i]} onMove={onMove} />
        ))}
      </MapContainer>
      <div style={crosshairStyle} aria-hidden>
        <Icon name="my-location" size={24} color={theme.primary} />
      </div>
      <div style={overlayStyle({ left: 8, top: 8 })}>
        <Button
          label="Add point at map centre"
          variant="secondary"
          size="sm"
          icon="add"
          disabled={!map}
          onPress={() => map && onAdd(toPoint(map.getCenter()))}
          testID="add-centre-point"
        />
      </div>
      <div style={overlayStyle({ right: 12, bottom: 24 })}>
        <IconButton icon="add" label="Zoom in" variant="secondary" disabled={!map || zoom >= MAX_ZOOM} onPress={() => map?.zoomIn()} />
        <IconButton icon="remove" label="Zoom out" variant="secondary" disabled={!map || zoom <= EDITOR_MIN_ZOOM} onPress={() => map?.zoomOut()} />
      </div>
    </div>
  );
}
