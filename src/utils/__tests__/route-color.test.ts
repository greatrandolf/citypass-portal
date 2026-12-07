/** Route colours, status styles and palette contrast (AC-24, AC-36). */
import { MapTokens, SweeperRouteColors } from '@/constants/theme';
import { contrastRatio, hexToRgb, relativeLuminance, rgbDistance } from '@/utils/color-contrast';
import { idleContextStyle, isColoured, routeColor, routeStatusStyle, statusDotColor } from '@/utils/route-color';

describe('routeColor (AC-24)', () => {
  it('is SweeperRouteColors[(n − 1) % 16]: 16 distinct, stable colours', () => {
    const colours = Array.from({ length: 16 }, (_, i) => routeColor(i + 1));
    expect(colours).toEqual([...SweeperRouteColors]);
    expect(new Set(colours).size).toBe(16);
    expect(routeColor(17)).toBe(routeColor(1));
    expect(routeColor(3)).toBe(routeColor(3));
  });
});

describe('routeStatusStyle (AC-24)', () => {
  it('checked-in: route colour, solid stroke; gray states: idle gray, dashed', () => {
    const on = routeStatusStyle('checked-in', 'light', 2);
    expect(on).toMatchObject({ color: routeColor(2), fillColor: routeColor(2), dashArray: undefined, fillOpacity: MapTokens.fillOpacity });
    for (const kind of ['unassigned', 'off-shift', 'awaiting-check-in'] as const) {
      expect(routeStatusStyle(kind, 'dark', 2)).toMatchObject({
        color: MapTokens.idleStroke.dark,
        dashArray: MapTokens.idleDash,
        fillOpacity: MapTokens.idleFillOpacity,
        casingColor: MapTokens.casing.dark,
      });
      expect(isColoured(kind)).toBe(false);
      expect(statusDotColor(kind, 2)).toBe(MapTokens.routeIdle);
    }
    expect(statusDotColor('checked-in', 2)).toBe(routeColor(2));
  });

  it('selection adds stroke weight', () => {
    expect(routeStatusStyle('checked-in', 'light', 1, true).weight).toBe(MapTokens.polygonWeight + MapTokens.selectedExtra);
    expect(routeStatusStyle('off-shift', 'light', 1, true).weight).toBe(MapTokens.idlePolygonWeight + MapTokens.selectedExtra);
  });
});

describe('palette contrast (AC-36)', () => {
  it.each([...SweeperRouteColors, MapTokens.routeIdle])('%s has ≥ 3:1 against both casings', (hex) => {
    expect(contrastRatio(hex, MapTokens.casing.light)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(hex, MapTokens.casing.dark)).toBeGreaterThanOrEqual(3);
  });

  it('all 16 values are unique and every pair is ≥ 40 apart in RGB', () => {
    expect(new Set(SweeperRouteColors.map((c) => c.toUpperCase())).size).toBe(16);
    for (let i = 0; i < SweeperRouteColors.length; i++) {
      for (let j = i + 1; j < SweeperRouteColors.length; j++) {
        expect(rgbDistance(SweeperRouteColors[i], SweeperRouteColors[j])).toBeGreaterThanOrEqual(40);
      }
    }
  });
});

/**
 * Representative map tile backgrounds per theme (SSV2-UI-1). Light: OSM land (#F2EFE9). Dark: the
 * mid-tone the dark tile filter (`MapTokens.darkTileFilter`) produces over OSM land and buildings
 * (land → #1C1915, buildings → #38312B; #2A2D31 is the representative value).
 */
const TILE_BACKDROP = { light: '#F2EFE9', dark: '#2A2D31' } as const;

describe('gray routes stay visible on the tiles (SSV2-UI-1)', () => {
  it.each(['light', 'dark'] as const)('%s: the idle stroke has ≥ 3:1 against the tiles and the casing, dashed, ≥ 3 px', (scheme) => {
    for (const kind of ['unassigned', 'off-shift', 'awaiting-check-in'] as const) {
      const style = routeStatusStyle(kind, scheme, 1);
      expect(style.color).toBe(MapTokens.idleStroke[scheme]);
      expect(contrastRatio(style.color, TILE_BACKDROP[scheme])).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(style.color, style.casingColor)).toBeGreaterThanOrEqual(3);
      expect(style.dashArray).toBe(MapTokens.idleDash);
      expect(style.weight).toBeGreaterThanOrEqual(3);
    }
  });

  it.each(['light', 'dark'] as const)('%s: the polygon editor draws the other routes in the same visible gray', (scheme) => {
    const style = idleContextStyle(scheme);
    expect(style.color).toBe(MapTokens.idleStroke[scheme]);
    expect(style.fillColor).toBe(MapTokens.idleStroke[scheme]);
    expect(style.dashArray).toBe(MapTokens.idleDash);
    expect(contrastRatio(style.color, TILE_BACKDROP[scheme])).toBeGreaterThanOrEqual(3);
    expect(style.weight).toBeGreaterThanOrEqual(2);
  });

  it('the idle gray stays a neutral gray, unlike every route colour', () => {
    for (const gray of Object.values(MapTokens.idleStroke)) {
      const [r, g, b] = hexToRgb(gray);
      expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(24);
      for (const c of SweeperRouteColors) expect(rgbDistance(gray, c)).toBeGreaterThanOrEqual(40);
    }
  });
});

describe('color-contrast', () => {
  it('computes WCAG luminance and ratios', () => {
    expect(hexToRgb('#ff8000')).toEqual([255, 128, 0]);
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1);
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21);
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21);
    expect(rgbDistance('#000000', '#030404')).toBeCloseTo(Math.sqrt(9 + 16 + 16));
  });
});
