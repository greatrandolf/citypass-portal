/**
 * AC-17, AC-14 (map part): the web shape editor shell lazy-loads Leaflet, shows "Loading map…" and an
 * error alert with Retry, and points added on the (stubbed) map appear in the vertex list; dragging
 * a point (onMove) updates its coordinates.
 *
 * `web-router` Jest project (jsdom), so `../PolygonEditor` resolves to `PolygonEditor.web.tsx`. The
 * loader is mocked (Jest cannot run `import()`; jsdom cannot run Leaflet). Rendered with react-dom.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { authService } from '@/services';

import { AppProviders } from '../../../../../jest/providers';
import { TEST_STAFF, type FakeAuthService } from '../../../../../jest/fakes';
import { loadPolygonEditor, type LeafletPolygonEditorModule } from '../PolygonEditor/load-polygon-editor';
import type { PolygonEditorProps } from '../PolygonEditor/types';
import { DistrictsRoutesScreen } from '../DistrictsRoutesScreen';

// The Street Sweepers module is hidden by default (`@/constants/modules`); this suite tests it switched on.
jest.mock('@/constants/modules', () => ({
  MODULE_ENABLED: { officer: true, inspector: true, streetSweeper: true, ccto: true },
}));

jest.mock('../PolygonEditor/load-polygon-editor', () => ({ loadPolygonEditor: jest.fn() }));
jest.mock('expo-router/head', () => ({ __esModule: true, default: () => null }));
jest.mock('@packages/responsive', () => {
  const actual = jest.requireActual('@packages/responsive');
  return { ...actual, useBreakpoint: () => actual.getBreakpoints(1440) };
});

const load = loadPolygonEditor as jest.MockedFunction<typeof loadPolygonEditor>;
const fakeAuth = authService as FakeAuthService;

const renders = jest.fn<void, [PolygonEditorProps]>();
const last = () => renders.mock.lastCall?.[0];
function EditorStub(props: PolygonEditorProps) {
  renders(props);
  return <div data-testid="editor-stub">{`points ${props.points.length}`}</div>;
}
const STUB = { LeafletPolygonEditor: EditorStub } as unknown as LeafletPolygonEditorModule;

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

describe('PolygonEditor on web (AC-17)', () => {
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

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    renders.mockClear();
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

  async function openNewRoute() {
    await act(async () => {
      root.render(
        <AppProviders>
          <DistrictsRoutesScreen />
        </AppProviders>,
      );
    });
    await until(() => !!byLabel('Edit Route 3'), 'the route list');
    await press(byLabel('New route'));
  }

  it('shows "Loading map…" while pending, then the editor; map clicks and drags edit the vertex list', async () => {
    let resolve: (mod: LeafletPolygonEditorModule) => void = () => undefined;
    load.mockReturnValue(new Promise((r) => (resolve = r)));
    await openNewRoute();
    expect(byLabel('Route shape editor')?.getAttribute('role')).toBe('region');
    expect(text()).toContain('Loading map…');

    await act(async () => resolve(STUB));
    await until(() => !!container.querySelector('[data-testid="editor-stub"]'), 'the editor stub');
    expect(last()).toMatchObject({ kind: 'route', points: [] });
    expect(last()?.outline).toHaveLength(4);
    expect(last()?.contextPolygons).toHaveLength(3);

    for (const p of [
      [10.306, 123.89],
      [10.306, 123.891],
      [10.3068, 123.891],
      [10.3068, 123.89],
    ] as const) {
      await act(async () => last()?.onAdd(p));
    }
    expect(text()).toContain('points 4');
    expect(text()).toContain('Point 1 — 10.30600, 123.89000');
    expect(text()).toContain('Point 4 — 10.30680, 123.89000');
    await act(async () => last()?.onMove(1, [10.3061, 123.8912]));
    expect(text()).toContain('Point 2 — 10.30610, 123.89120');
  });

  it('shows an alert with Retry when the chunk fails; Retry loads it', async () => {
    load.mockRejectedValueOnce(new Error('ChunkLoadError')).mockResolvedValueOnce(STUB);
    await openNewRoute();
    await until(() => text().includes('The map could not be loaded.'), 'the error');
    expect(container.querySelector('[role="alert"]')?.textContent).toBe('The map could not be loaded. Check your connection and try again.');
    // The vertex list still works without the map.
    expect(byLabel('Add point (lat, lng)')).not.toBeNull();
    await press(byLabel('Retry'));
    await until(() => !!container.querySelector('[data-testid="editor-stub"]'), 'the editor after retry');
    expect(load).toHaveBeenCalledTimes(2);
  });
});
