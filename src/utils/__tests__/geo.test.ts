import { boundsOf, distanceMeters, distanceToPathMeters, fitZoom, inBounds, pathMidpoint, pointInPolygon } from '@/utils/geo';

const SQUARE = [
  [10.29, 123.89],
  [10.29, 123.9],
  [10.3, 123.9],
  [10.3, 123.89],
] as const;

describe('geo', () => {
  it('boundsOf and inBounds', () => {
    const b = boundsOf(SQUARE);
    expect(b).toEqual({ south: 10.29, west: 123.89, north: 10.3, east: 123.9 });
    expect(inBounds([10.295, 123.895], b)).toBe(true);
    expect(inBounds([10.29, 123.89], b)).toBe(true);
    expect(inBounds([10.31, 123.895], b)).toBe(false);
    expect(() => boundsOf([])).toThrow();
  });

  it('pointInPolygon', () => {
    expect(pointInPolygon([10.295, 123.895], SQUARE)).toBe(true);
    expect(pointInPolygon([10.305, 123.895], SQUARE)).toBe(false);
    expect(pointInPolygon([10.295, 123.885], SQUARE)).toBe(false);
  });

  it('distanceToPathMeters measures to the nearest segment', () => {
    const path = [
      [10.3, 123.89],
      [10.3, 123.9],
    ] as const;
    // 0.001 deg of latitude is about 111 m.
    expect(distanceToPathMeters([10.301, 123.895], path)).toBeCloseTo(111.2, 0);
    expect(distanceToPathMeters([10.3, 123.895], path)).toBeCloseTo(0, 5);
    // Beyond the end: distance to the end point.
    expect(distanceToPathMeters([10.3, 123.901], path)).toBeCloseTo(109.4, 0);
    expect(distanceToPathMeters([10.3, 123.9], [])).toBe(Infinity);
    expect(distanceMeters([10.3, 123.9], [10.301, 123.9])).toBeCloseTo(111.2, 0);
  });
});

describe('pathMidpoint', () => {
  it('returns the point halfway along the path by length', () => {
    const [lat, lng] = pathMidpoint([
      [10.3, 123.89],
      [10.3, 123.9],
    ]);
    expect(lat).toBeCloseTo(10.3, 6);
    expect(lng).toBeCloseTo(123.895, 6);
    // An L-shaped path: the first leg is 3x longer, so the middle is on it.
    const [mLat, mLng] = pathMidpoint([
      [10.3, 123.89],
      [10.3, 123.893],
      [10.301, 123.893],
    ]);
    expect(mLat).toBeCloseTo(10.3, 6);
    expect(mLng).toBeGreaterThan(123.891);
    expect(mLng).toBeLessThan(123.893);
    expect(pathMidpoint([[10.3, 123.9]])).toEqual([10.3, 123.9]);
    expect(() => pathMidpoint([])).toThrow();
  });
});

describe('fitZoom', () => {
  it('matches Web Mercator tile math and respects maxZoom', () => {
    // ~0.0275 deg of longitude spans 640 px at zoom 15 (360 / 2^15 / 256 * 640 = 0.0275).
    const b = { south: 10.3, north: 10.3001, west: 123.89, east: 123.9174 };
    expect(fitZoom(b, 640, 460, 0, 18)).toBe(15);
    expect(fitZoom(b, 640, 460, 0, 14)).toBe(14);
    // Smaller bounds fit a higher zoom.
    expect(fitZoom({ south: 10.3, north: 10.301, west: 123.89, east: 123.892 }, 640, 460, 32, 18)).toBeGreaterThan(15);
  });
});
