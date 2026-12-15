/**
 * inspector-reports-log AC12 with the real router on web (`web-router` project, jsdom):
 * /vendors/reports renders the Inspection Reports screen (static route), not the vendor pass route
 * `/vendors/[id]` with id "reports", and "Profile & QR Pass View" is not the current page.
 * Rendered with `react-dom` like the other `*.router.test.tsx` files. Synthetic data only.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { ExpoRoot } from 'expo-router';
import Head from 'expo-router/head';
import { getMockContext } from 'expo-router/testing-library';

import { authService } from '@/services';

import { webRouterRoutes } from '../../../../../jest/app-routes';
import { TEST_STAFF, type FakeAuthService } from '../../../../../jest/fakes';

const fakeAuth = authService as FakeAuthService;

async function wait(ms: number) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

describe('Inspection Reports routes on web', () => {
  let container: HTMLDivElement;
  let root: Root;

  async function waitForText(text: string) {
    const start = Date.now();
    while (!container.textContent?.includes(text)) {
      if (Date.now() - start > 4000) throw new Error(`Timed out waiting for ${text}; page: ${container.textContent?.slice(0, 300)}`);
      await wait(20);
    }
    await wait(100);
  }

  /** jsdom reports no window size to react-native-web, so the shell is the narrow one: open the nav sheet. */
  async function currentNavItems(): Promise<(string | null)[]> {
    const menu = document.querySelector('[aria-label="Open navigation menu"]') as HTMLElement | null;
    if (!menu) throw new Error('no navigation menu button');
    await act(async () => menu.click());
    await wait(100);
    return [...document.querySelectorAll('[aria-current="page"]')].map((el) => el.getAttribute('aria-label'));
  }

  async function render(path: string) {
    window.history.replaceState(null, '', path);
    await act(async () => {
      root.render(
        <Head.Provider>
          <ExpoRoot context={getMockContext(webRouterRoutes())} location={new URL(window.location.href)} />
        </Head.Provider>,
      );
    });
  }

  beforeAll(() => {
    process.env.EXPO_ROUTER_IMPORT_MODE = 'sync';
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const g = globalThis as { ResizeObserver?: unknown };
    g.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  });

  beforeEach(() => {
    fakeAuth.__reset();
    fakeAuth.__signInAs(TEST_STAFF.officer);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it('/vendors/reports is the reports log, not the pass view', async () => {
    await render('/vendors/reports');
    await waitForText('Problems inspectors reported');
    expect(window.location.pathname).toBe('/vendors/reports');
    expect(container.textContent).not.toContain('Vendor screen (stub)');
    expect(document.title).toBe('Inspection Reports — CityPass Cebu');
    expect(await currentNavItems()).toEqual(['Vendor Management', 'Inspection Reports']);
  });

  it('/vendors/<id> still resolves to the pass route', async () => {
    await render('/vendors/CEB-VND-2026-0001');
    await waitForText('Vendor screen (stub)');
    expect(container.textContent).not.toContain('Problems inspectors reported');
    const current = await currentNavItems();
    expect(current).toContain('Profile & QR Pass View');
    expect(current).not.toContain('Inspection Reports');
  });
});
