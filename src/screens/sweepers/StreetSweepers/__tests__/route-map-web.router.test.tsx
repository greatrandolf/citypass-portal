/**
 * AC-17 (map part), AC-34: the web map shell (`RouteMap.web.tsx`) lazy-loads Leaflet and shows
 * loading and error states, while the roster keeps working.
 *
 * Runs in the `web-router` Jest project (`jest-expo/web`, jsdom), so `../RouteMap` resolves to
 * `RouteMap.web.tsx`. The Leaflet loader is mocked: Jest cannot run `import()`, and jsdom cannot run
 * Leaflet's layout. Leaflet itself is never loaded here. Rendered with `react-dom` because React
 * Native Testing Library cannot render react-native-web's DOM output.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { authService } from '@/services';

import { AppProviders } from '../../../../../jest/providers';
import { TEST_STAFF, type FakeAuthService } from '../../../../../jest/fakes';
import { loadLeafletMap, type LeafletMapModule } from '../RouteMap/load-leaflet-map';
import type { RouteMapProps } from '../RouteMap/types';
import { StreetSweepersScreen } from '../StreetSweepersScreen';

// The Street Sweepers module is hidden by default (`@/constants/modules`); this suite tests it switched on.
jest.mock('@/constants/modules', () => ({
  MODULE_ENABLED: { officer: true, inspector: true, streetSweeper: true, ccto: true },
}));

jest.mock('../RouteMap/load-leaflet-map', () => ({ loadLeafletMap: jest.fn() }));
// Not inside a router here; the title is covered by the native routing test.
jest.mock('expo-router/head', () => ({ __esModule: true, default: () => null }));
// Outside a navigator: no URL params; `setParams` is recorded.
const mockSetParams = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useLocalSearchParams: () => ({}),
  router: { setParams: (p: unknown) => mockSetParams(p) },
}));
jest.mock('@packages/responsive', () => {
  const actual = jest.requireActual('@packages/responsive');
  return { ...actual, useBreakpoint: () => actual.getBreakpoints(1440) };
});

const load = loadLeafletMap as jest.MockedFunction<typeof loadLeafletMap>;
const fakeAuth = authService as FakeAuthService;

const mapRenders = jest.fn<void, [RouteMapProps]>();
/** The props of the loaded map's latest render. */
const lastMapProps = (): RouteMapProps | undefined => mapRenders.mock.lastCall?.[0];
function MapStub(props: RouteMapProps) {
  mapRenders(props);
  return <div data-testid="leaflet-stub">{`stub selected ${props.selectedRouteId}`}</div>;
}
const STUB_MODULE = { LeafletRouteMap: MapStub } as unknown as LeafletMapModule;

async function wait(ms = 20) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

async function until(check: () => boolean, label: string) {
  for (let i = 0; i < 100; i++) {
    if (check()) return;
    await wait();
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const ROW_3 = 'Route 3, Colon Test, No cleaner assigned, Unassigned';

describe('RouteMap on web (AC-17, AC-34)', () => {
  let container: HTMLDivElement;
  let root: Root;

  const text = () => container.textContent ?? '';
  const byLabel = (label: string) => container.querySelector<HTMLElement>(`[aria-label="${label}"]`);
  const press = async (el: HTMLElement | null) => {
    if (!el) throw new Error('element not found');
    await act(async () => {
      el.click();
    });
  };

  beforeEach(async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    mapRenders.mockClear();
    load.mockReset();
    fakeAuth.__reset();
    fakeAuth.__signInAs(TEST_STAFF.streetSweeper);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  async function renderScreen() {
    await act(async () => {
      root.render(
        <AppProviders>
          <StreetSweepersScreen />
        </AppProviders>,
      );
    });
    await until(() => !!byLabel(ROW_3), 'the roster');
  }

  it('shows "Loading map…" at the map height while pending, then the loaded map with its props', async () => {
    let resolve: (mod: LeafletMapModule) => void = () => undefined;
    load.mockReturnValue(new Promise((r) => (resolve = r)));
    await renderScreen();

    const region = byLabel('District 2 route map');
    expect(region).not.toBeNull();
    expect(region?.getAttribute('role')).toBe('region');
    expect(text()).toContain('Loading map…');
    const loading = container.querySelector<HTMLElement>('[data-testid="route-map-loading"]');
    expect(loading?.style.height).toBe('460px');
    expect(load).toHaveBeenCalledTimes(1);

    // The roster works while the map loads.
    await press(byLabel(ROW_3));
    expect(text()).toContain('Route #3 • Colon Test');

    await act(async () => resolve(STUB_MODULE));
    await until(() => !!container.querySelector('[data-testid="leaflet-stub"]'), 'the map stub');
    expect(text()).not.toContain('Loading map…');
    const props = lastMapProps();
    expect(props?.district.id).toBe('district-2');
    expect(props?.routes.map((r) => r.route.number)).toEqual([1, 2, 3]);
    expect(props?.routes.every((r) => typeof r.statusText === 'string' && r.statusText.length > 0)).toBe(true);
    expect(props?.selectedRouteId).toBe('d2-r03');
    expect(props?.height).toBe(460);
    expect(props?.scheme).toBe('light');

    // onSelect from the map updates the roster and card.
    await act(async () => lastMapProps()?.onSelect('d2-r02'));
    expect(text()).toContain('stub selected d2-r02');
    expect(text()).toContain('Route #2 • Osmeña Test');
    expect(container.querySelector('[data-testid="route-row-2"]')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('shows an alert with Retry when the chunk fails to load; Retry loads it again', async () => {
    load.mockRejectedValueOnce(new Error('ChunkLoadError')).mockResolvedValueOnce(STUB_MODULE);
    await renderScreen();
    await until(() => text().includes('The map could not be loaded.'), 'the error banner');
    const alert = container.querySelector('[role="alert"]');
    expect(alert?.textContent).toBe('The map could not be loaded. Check your connection and try again.');

    // The roster still works in the error state.
    await press(byLabel(ROW_3));
    expect(text()).toContain('Route #3 • Colon Test');

    await press(byLabel('Retry'));
    await until(() => !!container.querySelector('[data-testid="leaflet-stub"]'), 'the map after retry');
    expect(load).toHaveBeenCalledTimes(2);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(lastMapProps()?.selectedRouteId).toBe('d2-r03');
  });
});
