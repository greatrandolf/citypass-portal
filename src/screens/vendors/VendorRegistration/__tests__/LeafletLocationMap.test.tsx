/**
 * ci-location-live-view AC27: the business location map is view-only. With `react-leaflet` mocked:
 * the marker cannot be dragged and has no event handlers, the map registers no click handler, and
 * `FollowPin` re-centres when the `value` prop changes. Plus a code check of the module source.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { LocationMapProps } from '../LocationPicker/types';

const mockMap = { setView: jest.fn(), panTo: jest.fn(), invalidateSize: jest.fn(), attributionControl: null };
const mockMarkers: Record<string, unknown>[] = [];
const mockEventMaps: unknown[] = [];

jest.mock('leaflet', () => ({ __esModule: true, default: { divIcon: () => ({}) } }));
jest.mock('react-leaflet', () => ({
  MapContainer: ({ children }: { children: ReactNode }) => children,
  TileLayer: () => null,
  AttributionControl: () => null,
  Marker: (props: Record<string, unknown>) => {
    mockMarkers.push(props);
    return null;
  },
  useMap: () => mockMap,
  useMapEvents: (handlers: unknown) => {
    mockEventMaps.push(handlers);
    return mockMap;
  },
}));

// eslint-disable-next-line import/first -- after the mocks above
import { LeafletLocationMap } from '../LocationPicker/LeafletLocationMap.web';

beforeEach(() => {
  mockMap.setView.mockClear();
  mockMap.panTo.mockClear();
  mockMarkers.length = 0;
  mockEventMaps.length = 0;
});

describe('LeafletLocationMap is view-only (AC27)', () => {
  it('has no onChange in its props type', () => {
    // @ts-expect-error -- `onChange` is not a LocationMapProps key any more.
    const props: LocationMapProps = { value: null, height: 200, label: 'Map', onChange: () => undefined };
    expect(props).toBeTruthy();
  });

  it('the marker is not draggable and has no event handlers; the map registers no click handler', async () => {
    await render(<LeafletLocationMap value={{ lat: 10.2934, lng: 123.9012 }} height={300} label="Map" />);
    const marker = mockMarkers[mockMarkers.length - 1];
    expect(marker).toMatchObject({ position: [10.2934, 123.9012], title: 'Business location' });
    expect(marker.draggable).toBeFalsy();
    expect(marker.eventHandlers).toBeUndefined();
    for (const handlers of mockEventMaps) expect(handlers).toEqual({});
  });

  it('FollowPin: setView on the first pin, panTo when the value moves', async () => {
    const r = await render(<LeafletLocationMap value={null} height={300} label="Map" />);
    expect(mockMap.setView).not.toHaveBeenCalled();
    await r.rerender(<LeafletLocationMap value={{ lat: 10.2934, lng: 123.9012 }} height={300} label="Map" />);
    expect(mockMap.setView).toHaveBeenCalledWith([10.2934, 123.9012], 17);
    await r.rerender(<LeafletLocationMap value={{ lat: 10.2961, lng: 123.9012 }} height={300} label="Map" />);
    expect(mockMap.panTo).toHaveBeenCalledWith([10.2961, 123.9012]);
    // The same pin again does not move the map.
    await r.rerender(<LeafletLocationMap value={{ lat: 10.2961, lng: 123.9012 }} height={300} label="Map" />);
    expect(mockMap.panTo).toHaveBeenCalledTimes(1);
  });

  it('code check: no click-to-pin, drag or change callback in the source', () => {
    const source = readFileSync(resolve(__dirname, '../LocationPicker/LeafletLocationMap.web.tsx'), 'utf8');
    expect(source).not.toMatch(/\bclick\s*:/);
    expect(source).not.toMatch(/dragend/);
    expect(source).not.toMatch(/\bdraggable\b(?!\s*=\s*\{false\})/);
    expect(source).not.toMatch(/onChange/);
    expect(source).not.toMatch(/ClickToPin/);
  });
});
