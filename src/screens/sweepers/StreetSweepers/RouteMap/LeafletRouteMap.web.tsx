/**
 * The Street Sweepers route map on OpenStreetMap tiles (Leaflet + react-leaflet). With
 * `LeafletPolygonEditor.web.tsx`, the only modules that import `leaflet` / `react-leaflet`; it is
 * reached only through `load-leaflet-map.ts`'s dynamic `import()`, so it stays out of the entry
 * bundle, server renders and Jest.
 *
 * Each route is a polygon. It shows its own colour (solid stroke) only while the current shift has a
 * verified check-in; every other status is gray with a dashed stroke (plan D3, U4). Selecting a route
 * fits the map to its polygon and adds a permanent "Route N · <status>" label; every polygon is
 * named "Route N — label — <status>" (colour is never the only cue).
 */
import L from 'leaflet';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { AttributionControl, MapContainer, Marker, Polygon, TileLayer, Tooltip } from 'react-leaflet';

import { IconButton } from '@packages/ui/IconButton';

import { Colors, MapTokens } from '@/constants/theme';
import type { LatLng } from '@/services/sweepers';
import { boundsOf, polygonLabelPoint, type Bounds } from '@/utils/geo';
import { routeStatusStyle } from '@/utils/route-color';

import { bringToFrontKeepingFocus } from './bring-to-front';
import {
  MAX_ZOOM,
  MIN_ZOOM,
  ROUTE_LABEL_OFFSET,
  routeLabel,
  routeLabelDirection,
  selectedRouteLabel,
  selectionFitPadding,
  SELECTION_MAX_ZOOM,
  TILE_ATTRIBUTION,
  TILE_URL,
  zoomControlLayout,
} from './map-style';
import { mapContainerStyle, mapWrapperStyle, zoomOverlayStyle } from './styles';
import type { RouteMapProps, RouteMapRoute } from './types';

/** About 2 km of panning room around the district outline. */
const MAX_BOUNDS_PAD_DEG = 0.018;
const FIT_PADDING: [number, number] = [16, 16];

const toLeaflet = (b: Bounds) => L.latLngBounds([b.south, b.west], [b.north, b.east]);
const asLatLngs = (points: readonly LatLng[]) => points as unknown as L.LatLngTuple[];
const asLatLng = (point: LatLng) => point as unknown as L.LatLngTuple;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** A label-only marker (no icon image, nothing to click): the text lives in a permanent tooltip. */
const LABEL_ANCHOR = L.divIcon({ className: 'route-map-label-anchor', html: '', iconSize: [0, 0] });

/**
 * One route: a casing outline (separates the shape from the tiles' road colours) under the visible
 * polygon. The visible polygon takes clicks, owns the "Route N — label — status" tooltip and is a
 * keyboard button (Tab, then Enter or Space).
 */
function RoutePolygon({ item, selected, scheme, onSelect }: {
  item: RouteMapRoute;
  selected: boolean;
  scheme: RouteMapProps['scheme'];
  onSelect: (routeId: string) => void;
}) {
  const shapeRef = useRef<L.Polygon>(null);
  const casingRef = useRef<L.Polygon>(null);
  const { route, status, statusText } = item;
  const positions = asLatLngs(route.polygon);
  const label = routeLabel(route.number, route.label, statusText);
  const style = routeStatusStyle(status.kind, scheme, route.number, selected);
  const handlers = useMemo(() => ({ click: () => onSelect(route.id) }), [onSelect, route.id]);

  // The selected route draws above the others. Leaflet re-appends the paths to do it, which would
  // blur a polygon just selected with the keyboard: keep its focus.
  useEffect(() => {
    if (!selected) return;
    bringToFrontKeepingFocus([casingRef.current, shapeRef.current], shapeRef.current?.getElement() as SVGElement | undefined);
  }, [selected]);

  // Name the SVG path and make it a keyboard button.
  useEffect(() => {
    const path = shapeRef.current?.getElement();
    if (!path) return;
    path.setAttribute('role', 'button');
    path.setAttribute('tabindex', '0');
    path.setAttribute('aria-label', label);
    path.setAttribute('aria-pressed', String(selected));
    path.classList.add('route-line');
    casingRef.current?.getElement()?.setAttribute('aria-hidden', 'true');
    const onKey = (e: Event) => {
      const key = (e as KeyboardEvent).key;
      if (key !== 'Enter' && key !== ' ') return;
      e.preventDefault();
      onSelect(route.id);
    };
    path.addEventListener('keydown', onKey);
    return () => path.removeEventListener('keydown', onKey);
  }, [label, selected, onSelect, route.id]);

  return (
    <>
      <Polygon
        ref={casingRef}
        positions={positions}
        interactive={false}
        pathOptions={{ color: style.casingColor, weight: style.casingWeight, opacity: 1, fill: false, lineJoin: 'round', interactive: false }}
      />
      <Polygon
        ref={shapeRef}
        positions={positions}
        pathOptions={{
          color: style.color,
          weight: style.weight,
          opacity: 1,
          dashArray: style.dashArray,
          fillColor: style.fillColor,
          fillOpacity: style.fillOpacity,
          lineJoin: 'round',
        }}
        eventHandlers={handlers}>
        <Tooltip sticky direction="top" className="route-map-tooltip">
          {label}
        </Tooltip>
      </Polygon>
    </>
  );
}

export function LeafletRouteMap({ district, routes, selectedRouteId, onSelect, height, scheme }: RouteMapProps) {
  const theme = Colors[scheme];
  const [map, setMap] = useState<L.Map | null>(null);
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [mapWidth, setMapWidth] = useState(0);
  const [labelSide, setLabelSide] = useState<'left' | 'right'>('left');
  const wrapperRef = useRef<HTMLDivElement>(null);
  const lastSelected = useRef<string | null>(null);
  const selected = routes.find((r) => r.route.id === selectedRouteId) ?? null;
  const labelPoint = useMemo(() => (selected ? polygonLabelPoint(selected.route.polygon) : null), [selected]);

  const outlineBounds = useMemo(() => toLeaflet(boundsOf(district.outline)), [district.outline]);
  const maxBounds = useMemo(() => {
    const b = boundsOf(district.outline);
    return toLeaflet({
      south: b.south - MAX_BOUNDS_PAD_DEG,
      west: b.west - MAX_BOUNDS_PAD_DEG,
      north: b.north + MAX_BOUNDS_PAD_DEG,
      east: b.east + MAX_BOUNDS_PAD_DEG,
    });
  }, [district.outline]);

  // Track the zoom level for the zoom buttons' disabled state.
  useEffect(() => {
    if (!map) return;
    const update = () => setZoom(map.getZoom());
    update();
    map.on('zoomend', update);
    return () => {
      map.off('zoomend', update);
    };
  }, [map]);

  // Selecting a route (row or polygon) fits the map to its polygon. The first selection keeps the district view.
  useEffect(() => {
    if (!map || selectedRouteId === null) return;
    const previous = lastSelected.current;
    lastSelected.current = selectedRouteId;
    if (previous === null || previous === selectedRouteId) return;
    const item = routes.find((r) => r.route.id === selectedRouteId);
    if (!item || item.route.polygon.length === 0) return;
    const target = toLeaflet(boundsOf(item.route.polygon));
    // The padding keeps the route clear of the zoom controls (bottom right).
    const padding = selectionFitPadding(map.getSize().x);
    const options = { paddingTopLeft: padding.topLeft, paddingBottomRight: padding.bottomRight, maxZoom: SELECTION_MAX_ZOOM };
    if (prefersReducedMotion()) map.fitBounds(target, options);
    else map.flyToBounds(target, options);
  }, [map, selectedRouteId, routes]);

  // Repaint tiles after the layout changes size (one <-> two columns, window resize).
  useEffect(() => {
    const el = wrapperRef.current;
    if (!map || !el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      map.invalidateSize();
      setMapWidth(el.clientWidth);
    });
    setMapWidth(el.clientWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, [map]);

  // The selected route's label goes on the side of its anchor that keeps it clear of the controls.
  useEffect(() => {
    if (!map || !labelPoint) return;
    const anchor = asLatLng(labelPoint);
    const update = () => setLabelSide(routeLabelDirection(map.latLngToContainerPoint(anchor).x));
    update();
    map.on('moveend zoomend resize', update);
    return () => {
      map.off('moveend zoomend resize', update);
    };
  }, [map, labelPoint]);

  // Dark mode darkens only the tiles; route polygons and the outline keep their colours.
  useEffect(() => {
    const pane = map?.getPane('tilePane');
    if (pane) pane.style.filter = scheme === 'dark' ? MapTokens.darkTileFilter : '';
  }, [map, scheme]);

  const cssVars = {
    height,
    '--map-surface': theme.surfaceContainerLowest,
    '--map-on-surface': theme.onSurface,
    '--map-outline': theme.outlineVariant,
    '--map-link': theme.primary,
    '--map-focus': theme.primary,
  } as CSSProperties;

  return (
    <div ref={wrapperRef} className="route-map" style={{ ...mapWrapperStyle, ...cssVars }}>
      <MapContainer
        ref={setMap}
        // The district has no stored centre or zoom: the first view fits its outline.
        bounds={outlineBounds}
        boundsOptions={{ padding: FIT_PADDING }}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        maxBounds={maxBounds}
        maxBoundsViscosity={0.8}
        zoomControl={false}
        attributionControl={false}
        scrollWheelZoom={false}
        keyboard
        style={mapContainerStyle}>
        <AttributionControl position="bottomleft" prefix={false} />
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} minZoom={MIN_ZOOM} maxZoom={MAX_ZOOM} />
        <Polygon
          positions={asLatLngs(district.outline)}
          interactive={false}
          pathOptions={{
            color: theme.primary,
            weight: 2,
            dashArray: MapTokens.outlineDash,
            fillColor: theme.primary,
            fillOpacity: 0.04,
            interactive: false,
          }}
        />
        {district.landmarks.map((l) => (
          <Marker key={l.name} position={asLatLng(l.position)} icon={LABEL_ANCHOR} interactive={false} keyboard={false}>
            <Tooltip permanent direction="top" className="route-map-landmark" interactive={false}>
              {l.name}
            </Tooltip>
          </Marker>
        ))}
        {routes.map((r) => (
          <RoutePolygon key={r.route.id} item={r} selected={r.route.id === selectedRouteId} scheme={scheme} onSelect={onSelect} />
        ))}
        {selected && labelPoint ? (
          // Non-colour cue on the map: the selected route's number and status as text.
          <Marker
            key={`label-${selected.route.id}-${labelSide}`}
            position={asLatLng(labelPoint)}
            icon={LABEL_ANCHOR}
            interactive={false}
            keyboard={false}
            zIndexOffset={1000}>
            <Tooltip
              permanent
              direction={labelSide}
              offset={[labelSide === 'left' ? -ROUTE_LABEL_OFFSET : ROUTE_LABEL_OFFSET, 0]}
              className="route-map-route-label"
              interactive={false}>
              {selectedRouteLabel(selected.route.number, selected.statusText)}
            </Tooltip>
          </Marker>
        ) : null}
      </MapContainer>
      <div style={zoomOverlayStyle(zoomControlLayout(mapWidth))}>
        <IconButton icon="add" label="Zoom in" variant="secondary" disabled={!map || zoom >= MAX_ZOOM} onPress={() => map?.zoomIn()} />
        <IconButton icon="remove" label="Zoom out" variant="secondary" disabled={!map || zoom <= MIN_ZOOM} onPress={() => map?.zoomOut()} />
      </div>
    </div>
  );
}
