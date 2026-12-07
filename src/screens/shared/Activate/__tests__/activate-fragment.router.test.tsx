/**
 * UA54 / BUG-1: the activation token must leave the URL, not only `window.location.hash`.
 *
 * Runs in the `web-router` Jest project (`jest-expo/web`, jsdom, see package.json). That means:
 * - the REAL web module `read-activation-hash.web.ts` is used (no mock);
 * - Expo Router runs its web code path and writes jsdom's real `window.history` through its browser
 *   history adapter, as it does in a browser.
 *
 * The app is rendered with `react-dom` (already a dependency) instead of `renderRouter`, because
 * React Native Testing Library only knows the native host components and cannot render
 * react-native-web's DOM output. The router state is read the same way `renderRouter`'s
 * `getSearchParams()` / `getPathnameWithParams()` read it.
 *
 * Root cause: Expo Router parses `#token=…` into the focused route's `#` param and appends that param
 * on every state → URL sync, so stripping `window.location.hash` with `history.replaceState` alone
 * is undone by the router's next URL write.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { ExpoRoot } from 'expo-router';
import Head from 'expo-router/head';
// Internal router state accessors (the same ones `renderRouter` uses for getSearchParams()).
import { getRouteInfoFromState, type StrictState } from 'expo-router/build/global-state/getRouteInfoFromState';
import { navigationRef } from 'expo-router/build/global-state/navigationRef';
import { getMockContext } from 'expo-router/testing-library';

import { accountsService } from '@/services';

import { webRouterRoutes } from '../../../../../jest/app-routes';
import type { FakeAccountsService } from '../../../../../jest/fakes';

const fakeAccounts = accountsService as FakeAccountsService;

/** Lets React, the fake services and the router's queued history writes run for `ms`. */
async function wait(ms: number) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

async function waitFor(check: () => boolean, label: string, timeoutMs = 4000) {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > timeoutMs) throw new Error(`Timed out waiting for ${label}`);
    await wait(20);
  }
}

function routeInfo() {
  return getRouteInfoFromState(navigationRef.getRootState() as unknown as StrictState);
}

function assertNoToken() {
  const info = routeInfo();
  // 1. The router's navigation state has no `#` param.
  expect(Object.keys(info.params)).not.toContain('#');
  // 2. The router's current path (what it writes to the URL) carries no token.
  expect(info.pathnameWithParams).not.toContain('token=');
  expect(info.unstable_globalHref).not.toContain('token=');
  // 3. The real (jsdom) browser URL has no fragment.
  expect(window.location.href).not.toContain('#token=');
  expect(window.location.hash).toBe('');
}

/** Types into an RN-web TextInput (a DOM input) so React's onChange → onChangeText runs. */
function typeInto(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('activation fragment with the real router on web (UA54, BUG-1)', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeAll(() => {
    process.env.EXPO_ROUTER_IMPORT_MODE = 'sync';
    // React only enables act() checks when this flag is set.
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    // jsdom has no ResizeObserver (react-native-web layout uses it); layout is irrelevant here.
    const g = globalThis as { ResizeObserver?: unknown };
    g.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  });

  beforeEach(() => {
    fakeAccounts.__reset();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it('removes #token= from the router state and the browser URL, and still checks the token once', async () => {
    const token = fakeAccounts.__issueToken('pending-test-1');
    const check = jest.spyOn(accountsService, 'checkActivation');
    // A fresh page load of the activation link.
    window.history.replaceState(null, '', `/activate#token=${token}`);

    await act(async () => {
      // As in expo-router's web entry (qualified-entry): Head.Provider around ExpoRoot.
      root.render(
        <Head.Provider>
          <ExpoRoot context={getMockContext(webRouterRoutes())} location={new URL(window.location.href)} />
        </Head.Provider>,
      );
    });
    await waitFor(() => container.textContent?.includes('Alpha Pending') === true, 'the account preview');
    expect(routeInfo().pathname).toBe('/activate');
    // Let any later router URL writes (linking commit, focus, re-render) happen.
    await wait(300);
    assertNoToken();

    // A later re-render (typing in Password) must not write the fragment back.
    const password = container.querySelector<HTMLInputElement>('input[type="password"]');
    expect(password).not.toBeNull();
    await act(async () => typeInto(password as HTMLInputElement, 'typing1'));
    await wait(300);
    expect(password?.value).toBe('typing1');
    assertNoToken();

    // 4. The token was captured from the fragment and checked exactly once.
    expect(check).toHaveBeenCalledTimes(1);
    expect(check).toHaveBeenCalledWith(token);
    expect(container.textContent).toContain('Alpha Pending');
  });
});
