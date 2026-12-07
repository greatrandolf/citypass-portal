/** Shape editor reducer (AC-16) and shape validation shared with the server (AC-12). */
import type { LatLng } from '@/services/sweepers';
import { isSimplePolygon, polygonAreaM2, polygonCentroid, polygonLabelPoint } from '@/utils/geo';
import {
  EMPTY_DRAFT,
  formatLatLng,
  parseLatLngText,
  POLYGON_MESSAGES,
  polygonDraftReducer as reduce,
  validatePolygonDraft,
  type PolygonDraft,
} from '@/utils/polygon-draft';

const P = (lat: number, lng: number): LatLng => [lat, lng];
// ~110 m squares in Cebu City.
const SQUARE = [P(10.3, 123.89), P(10.3, 123.891), P(10.301, 123.891), P(10.301, 123.89)];
const BOW_TIE = [P(10.3, 123.89), P(10.301, 123.891), P(10.3, 123.891), P(10.301, 123.89)];
const L_SHAPE = [P(10.3, 123.89), P(10.3, 123.892), P(10.301, 123.892), P(10.301, 123.891), P(10.302, 123.891), P(10.302, 123.89)];

describe('polygonDraftReducer (AC-16)', () => {
  it('add, move, remove, undo (also after move and remove), clear (undoable), load', () => {
    let d: PolygonDraft = EMPTY_DRAFT;
    d = reduce(d, { type: 'add', point: SQUARE[0] });
    d = reduce(d, { type: 'add', point: SQUARE[1] });
    d = reduce(d, { type: 'add', point: SQUARE[2] });
    expect(d.points).toEqual(SQUARE.slice(0, 3));
    const moved = reduce(d, { type: 'move', index: 1, point: P(10.3005, 123.8915) });
    expect(moved.points[1]).toEqual([10.3005, 123.8915]);
    expect(reduce(moved, { type: 'undo' }).points).toEqual(d.points);
    const removed = reduce(d, { type: 'remove', index: 0 });
    expect(removed.points).toEqual(SQUARE.slice(1, 3));
    expect(reduce(removed, { type: 'undo' }).points).toEqual(d.points);
    const cleared = reduce(d, { type: 'clear' });
    expect(cleared.points).toEqual([]);
    expect(reduce(cleared, { type: 'undo' }).points).toEqual(d.points);
    expect(reduce(EMPTY_DRAFT, { type: 'undo' })).toBe(EMPTY_DRAFT);
    expect(reduce(d, { type: 'move', index: 9, point: SQUARE[0] })).toBe(d);
    const loaded = reduce(d, { type: 'load', points: SQUARE });
    expect(loaded).toEqual({ points: SQUARE, history: [] });
  });

  it('never mutates its input', () => {
    const d = Object.freeze({ points: Object.freeze([...SQUARE]), history: Object.freeze([]) }) as PolygonDraft;
    expect(() => {
      reduce(d, { type: 'add', point: P(10.3, 123.8905) });
      reduce(d, { type: 'move', index: 0, point: P(10.3, 123.8905) });
      reduce(d, { type: 'remove', index: 0 });
      reduce(d, { type: 'clear' });
    }).not.toThrow();
    expect(d.points).toEqual(SQUARE);
  });
});

describe('shape validation (AC-12)', () => {
  it('isSimplePolygon: bow-tie false, square and concave L true', () => {
    expect(isSimplePolygon(BOW_TIE)).toBe(false);
    expect(isSimplePolygon(SQUARE)).toBe(true);
    expect(isSimplePolygon(L_SHAPE)).toBe(true);
  });

  it('rejects each rule with the server messages', () => {
    const m = POLYGON_MESSAGES;
    expect(validatePolygonDraft(SQUARE.slice(0, 2), 'route')).toBe('Add at least 3 points.');
    const ring = (n: number) => Array.from({ length: n }, (_, i) => P(10.3 + 0.005 * Math.sin((2 * Math.PI * i) / n), 123.89 + 0.005 * Math.cos((2 * Math.PI * i) / n)));
    expect(validatePolygonDraft(ring(101), 'route')).toBe(m.tooManyRoute);
    expect(validatePolygonDraft(ring(101), 'district')).toBeNull();
    expect(validatePolygonDraft(ring(201), 'district')).toBe(m.tooManyDistrict);
    expect(validatePolygonDraft([...SQUARE.slice(0, 3), P(Number.NaN, 123.89)], 'route')).toBe(m.notFinite);
    expect(validatePolygonDraft([P(14.6, 121), P(14.6, 121.001), P(14.601, 121.001)], 'route')).toBe('Every point must be inside Cebu City.');
    expect(validatePolygonDraft(BOW_TIE, 'route')).toBe('The shape must not cross itself.');
    const tiny = [P(10.3, 123.89), P(10.3, 123.89005), P(10.30005, 123.89005)];
    expect(validatePolygonDraft(tiny, 'route')).toBe(m.tooSmallRoute);
    expect(validatePolygonDraft(SQUARE.map(([lat, lng]) => P(10.3 + (lat - 10.3) / 2, 123.89 + (lng - 123.89) / 2)), 'district')).toBe(m.tooSmallDistrict);
    const big = [P(10.25, 123.75), P(10.25, 123.95), P(10.45, 123.95), P(10.45, 123.75)];
    expect(validatePolygonDraft(big, 'route')).toBe(m.tooLargeRoute);
    expect(validatePolygonDraft(big, 'district')).toBe(m.tooLargeDistrict);
    expect(validatePolygonDraft(SQUARE, 'route')).toBeNull();
    expect(validatePolygonDraft(L_SHAPE, 'route')).toBeNull();
  });

  it('area, centroid and label point', () => {
    expect(polygonAreaM2(SQUARE)).toBeGreaterThan(11_000);
    expect(polygonAreaM2(SQUARE)).toBeLessThan(13_000);
    const c = polygonCentroid(SQUARE);
    expect(c[0]).toBeCloseTo(10.3005, 6);
    expect(c[1]).toBeCloseTo(123.8905, 6);
    expect(polygonLabelPoint(SQUARE)).toEqual(c);
    // A U shape whose centroid falls in the notch: the label goes to the first vertex.
    const U = [P(10.3, 123.89), P(10.3, 123.893), P(10.303, 123.893), P(10.303, 123.8925), P(10.3005, 123.8925), P(10.3005, 123.8905), P(10.303, 123.8905), P(10.303, 123.89)];
    expect(polygonLabelPoint(U)).toEqual(U[0]);
  });
});

describe('typed points', () => {
  it('parses "lat, lng" text and formats with 5 decimals', () => {
    expect(parseLatLngText('10.30123, 123.89456')).toEqual([10.30123, 123.89456]);
    expect(parseLatLngText(' 10.3 123.9 ')).toEqual([10.3, 123.9]);
    expect(parseLatLngText('10.3')).toBeNull();
    expect(parseLatLngText('91, 0')).toBeNull();
    expect(parseLatLngText('a, b')).toBeNull();
    expect(formatLatLng([10.3, 123.894561])).toBe('10.30000, 123.89456');
  });
});
