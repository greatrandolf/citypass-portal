/**
 * ci-location-live-view AC18 [U]: the portal's location picker and its reverse-geocoding lookup are
 * gone from `src/` and `jest/` (the names are built from parts so this file does not match itself),
 * and the shared Leaflet chunk still re-exports the view-only map.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(__dirname, '../../..');
const FORBIDDEN = [
  ['Location', 'PickerDialog'],
  ['reverse', 'Geocode'],
  ['short', 'Address'],
  ['REVERSE_', 'GEOCODE_URL'],
  ['nomin', 'atim'],
  ['PICK_', 'LOCATION_LABEL'],
  ['LOOKUP_', 'FAILED_TEXT'],
].map((parts) => parts.join(''));

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.(tsx?|js)$/.test(name) ? [path] : [];
  });
}

describe('no location picker code (AC18)', () => {
  it.each(FORBIDDEN)('nothing in src/ or jest/ mentions %s', (name) => {
    const hits = [...files(join(ROOT, 'src')), ...files(join(ROOT, 'jest'))].filter((path) =>
      readFileSync(path, 'utf8').toLowerCase().includes(name.toLowerCase()),
    );
    expect(hits).toEqual([]);
  });

  it('the shared Leaflet chunk still re-exports LeafletLocationMap', () => {
    const chunk = readFileSync(join(ROOT, 'src/screens/sweepers/StreetSweepers/RouteMap/leaflet-chunk.web.ts'), 'utf8');
    expect(chunk).toContain("export { LeafletLocationMap } from '../../../vendors/VendorRegistration/LocationPicker/LeafletLocationMap.web';");
  });
});
