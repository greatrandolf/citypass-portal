/**
 * inspector-reports-log fix cycle 1, defect 1 (AC11, AC17): on web, every navigation control of the
 * Inspection Reports screens is a real anchor (`<a href>`), so the keyboard opens it. Enter on a
 * focused `<a href>` makes the browser fire `click`; jsdom does not implement that activation, so
 * `pressEnter` emulates it (keydown, the browser's click on an anchor with an href, keyup).
 * A `div role="link"` gets no click from the browser, and react-native-web leaves role="link" to
 * the browser, so nothing happened. Real router, `web-router` project (jsdom). Synthetic data only.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { ExpoRoot } from 'expo-router';
import Head from 'expo-router/head';
import { getMockContext } from 'expo-router/testing-library';

import { authService, reportService } from '@/services';

import { webRouterRoutes } from '../../../../../jest/app-routes';
import { FAKE_REPORTS_NOW, seedReports, TEST_STAFF, type FakeAuthService, type FakeReportService } from '../../../../../jest/fakes';

const fakeAuth = authService as FakeAuthService;
const fakeReports = reportService as FakeReportService;

async function wait(ms: number) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

/** What a browser does for Enter on the focused element. */
async function pressEnter(el: HTMLElement) {
  await act(async () => el.focus());
  expect(document.activeElement).toBe(el);
  await act(async () => {
    const down = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    el.dispatchEvent(down);
    // Activation behaviour of a link: Enter on an <a href> fires click (not on a div role="link").
    if (!down.defaultPrevented && el.tagName === 'A' && el.hasAttribute('href')) el.click();
    el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true, cancelable: true }));
  });
  await wait(100);
}

describe('Inspection Reports keyboard navigation on web', () => {
  let container: HTMLDivElement;
  let root: Root;

  const byTestId = (id: string) => {
    const el = document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
    if (!el) throw new Error(`no element with testID ${id}`);
    return el;
  };

  async function waitFor(check: () => boolean, what: string) {
    const start = performance.now(); // Date is pinned below
    while (!check()) {
      if (performance.now() - start > 2000) throw new Error(`Timed out waiting for ${what}; at ${window.location.pathname}: ${container.textContent?.slice(0, 300)}`);
      await wait(20);
    }
    await wait(50);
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
    // Only the clock is pinned (the seed's "today"); timers stay real.
    jest.useFakeTimers({
      now: FAKE_REPORTS_NOW,
      doNotFake: [
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
        'setImmediate',
        'clearImmediate',
        'nextTick',
        'queueMicrotask',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'requestIdleCallback',
        'cancelIdleCallback',
        'hrtime',
        'performance',
      ],
    });
    fakeAuth.__reset();
    fakeReports.__reset();
    fakeAuth.__signInAs(TEST_STAFF.officer);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    jest.useRealTimers();
  });

  it('Enter on a focused report row opens the report', async () => {
    await render('/vendors/reports');
    await waitFor(() => !!document.querySelector('[data-testid="report-row-rpt0001"]'), 'the report row');
    const row = byTestId('report-row-rpt0001');
    expect(row.tagName).toBe('A');
    expect(row.getAttribute('href')).toBe('/vendors/reports/rpt0001');
    await pressEnter(row);
    await waitFor(() => window.location.pathname === '/vendors/reports/rpt0001', 'the detail URL');
    await waitFor(() => !!document.querySelector('[data-testid="report-summary"]'), 'the report detail');
  });

  it('Enter on "All reports" goes back to the log', async () => {
    await render('/vendors/reports/rpt0001');
    await waitFor(() => !!document.querySelector('[data-testid="report-summary"]'), 'the report detail');
    const back = byTestId('report-back');
    expect(back.getAttribute('href')).toBe('/vendors/reports');
    await pressEnter(back);
    await waitFor(() => window.location.pathname === '/vendors/reports', 'the log URL');
  });

  it('Enter on "Open vendor pass" opens the pass; the map link is an external anchor in a new tab', async () => {
    const withVendor = seedReports().find((r) => r.vendor && r.location);
    if (!withVendor?.vendor) throw new Error('the seed has no report with a vendor and a location');
    await render(`/vendors/reports/${withVendor.scanId}`);
    await waitFor(() => !!document.querySelector('[data-testid="report-open-pass"]'), 'the vendor pass link');

    const map = byTestId('report-open-map');
    expect(map.tagName).toBe('A');
    expect(map.getAttribute('href')).toMatch(/^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/);
    expect(map.getAttribute('target')).toBe('_blank');
    expect(map.getAttribute('rel')).toBe('noopener noreferrer');

    const pass = byTestId('report-open-pass');
    expect(pass.getAttribute('href')).toBe(`/vendors/${withVendor.vendor.id}`);
    await pressEnter(pass);
    await waitFor(() => window.location.pathname === `/vendors/${withVendor.vendor!.id}`, 'the pass URL');
    await waitFor(() => !!container.textContent?.includes('Vendor screen (stub)'), 'the pass screen');
  });

  it('Enter on the "Inspection Reports" sidebar item opens the log', async () => {
    await render('/vendors/CEB-VND-2026-0001');
    await waitFor(() => !!container.textContent?.includes('Vendor screen (stub)'), 'the pass screen');
    // jsdom has no window size: the narrow shell, so the items are in the nav sheet.
    const menu = document.querySelector('[aria-label="Open navigation menu"]') as HTMLElement | null;
    if (!menu) throw new Error('no navigation menu button');
    await act(async () => menu.click());
    await wait(100);
    const item = document.querySelector('[aria-label="Inspection Reports"]') as HTMLElement | null;
    if (!item) throw new Error('no Inspection Reports item');
    expect(item.getAttribute('href')).toBe('/vendors/reports');
    await pressEnter(item);
    await waitFor(() => window.location.pathname === '/vendors/reports', 'the log URL');
  });
});
