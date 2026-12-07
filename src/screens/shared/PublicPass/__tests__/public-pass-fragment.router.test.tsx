/**
 * qr-public-page AC14/AC15 with the real router on web (`web-router` project, jsdom): the token stays
 * in the address bar, a second link in the same tab shows the second vendor, and Back the first.
 * Rendered with `react-dom` for the reasons in `activate-fragment.router.test.tsx`.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { ExpoRoot } from 'expo-router';
import Head from 'expo-router/head';
import { getMockContext } from 'expo-router/testing-library';

import { publicPassService } from '@/services';

import { webRouterRoutes } from '../../../../../jest/app-routes';
import type { FakePublicPassService } from '../../../../../jest/fakes';

const fakePasses = publicPassService as FakePublicPassService;
const FIRST = 'CP1.first-payload.signature_1';
const SECOND = 'CP1.second-payload.signature-2';

async function wait(ms: number) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

describe('public page fragment with the real router on web', () => {
  let container: HTMLDivElement;
  let root: Root;

  async function waitForText(text: string) {
    const start = Date.now();
    while (!container.textContent?.includes(text)) {
      if (Date.now() - start > 4000) throw new Error(`Timed out waiting for ${text}`);
      await wait(20);
    }
    // Let any later router URL writes happen.
    await wait(200);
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

  beforeEach(async () => {
    fakePasses.__reset();
    fakePasses.__add(FIRST, { fullName: 'Alpha Testvendor' });
    fakePasses.__add(SECOND, { fullName: 'Bravo Testvendor' });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    window.history.replaceState(null, '', `/v#${FIRST}`);
    await act(async () => {
      root.render(
        <Head.Provider>
          <ExpoRoot context={getMockContext(webRouterRoutes())} location={new URL(window.location.href)} />
        </Head.Provider>,
      );
    });
    await waitForText('Alpha Testvendor');
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it('keeps the link in the address bar, adds noindex and keeps the name out of the title', () => {
    expect(window.location.pathname + window.location.hash).toBe(`/v#${FIRST}`);
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex');
    expect(document.title).toBe('Vendor ID — CityPass Cebu');
  });

  it('a second link in the same tab shows the second vendor; Back shows the first again', async () => {
    // What a browser does when only the fragment changes: a new entry without state, then popstate.
    await act(async () => {
      window.location.hash = SECOND;
    });
    await waitForText('Bravo Testvendor');
    expect(container.textContent).not.toContain('Alpha Testvendor');
    expect(window.location.pathname + window.location.hash).toBe(`/v#${SECOND}`);

    await act(async () => window.history.back());
    await waitForText('Alpha Testvendor');
    expect(container.textContent).not.toContain('Bravo Testvendor');
    expect(window.location.hash).toBe(`#${FIRST}`);
  });
});
