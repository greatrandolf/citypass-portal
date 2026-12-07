/** Pure map helpers: map height, route names and labels with the status (AC-24), OSM tiles. */
import { mapHeight, routeLabel, routeLabelDirection, selectedRouteLabel, TILE_ATTRIBUTION, TILE_URL } from '../RouteMap/map-style';

describe('mapHeight (AC-33)', () => {
  it.each([
    [320, 260],
    [399, 260],
    [375, 260],
    [400, 300],
    [639, 300],
    [640, 400],
    [1024, 400],
    [1199, 400],
    [1200, 460],
    [1440, 460],
  ])('%i px -> %i', (width, height) => {
    expect(mapHeight(width)).toBe(height);
  });
});

describe('route names (AC-24)', () => {
  it('names a polygon "Route N — label — status" and labels the selected one "Route N · status"', () => {
    expect(routeLabel(9, 'Sanciangko Test', 'Off shift')).toBe('Route 9 — Sanciangko Test — Off shift');
    expect(selectedRouteLabel(1, 'Checked in 4:12 AM')).toBe('Route 1 · Checked in 4:12 AM');
  });

  it('puts the selected label left of its anchor unless it is near the left edge', () => {
    expect(routeLabelDirection(20)).toBe('right');
    expect(routeLabelDirection(600)).toBe('left');
  });
});

describe('tiles (AC-21)', () => {
  it('uses OSM tiles with OSM attribution', () => {
    expect(TILE_URL).toBe('https://tile.openstreetmap.org/{z}/{x}/{y}.png');
    expect(TILE_ATTRIBUTION).toContain('href="https://www.openstreetmap.org/copyright"');
    expect(TILE_ATTRIBUTION).toContain('OpenStreetMap</a> contributors');
  });
});
