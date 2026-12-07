/** UA22: the web fragment reader returns the token and strips it from the URL. */
type HashModule = typeof import('../read-activation-hash.web');

const TOKEN = 'webTok'.padEnd(43, 'y');
const OTHER = 'webTwo'.padEnd(43, 'z');

type FakeLocation = { hash: string; pathname: string; search: string };

/** A fresh module (its in-memory token resets) and a stubbed window. */
function setup(location: FakeLocation) {
  const replaceState = jest.fn((_state: unknown, _title: string, url: string) => {
    location.hash = '';
    location.search = url.includes('?') ? url.slice(url.indexOf('?')) : '';
  });
  const listeners = new Set<() => void>();
  const g = globalThis as unknown as { window?: unknown };
  const previous = g.window;
  g.window = {
    location,
    history: { state: { s: 1 }, replaceState },
    addEventListener: (_: string, l: () => void) => listeners.add(l),
    removeEventListener: (_: string, l: () => void) => listeners.delete(l),
  };
  let mod!: HashModule;
  jest.isolateModules(() => {
    mod = jest.requireActual('../read-activation-hash.web');
  });
  return { mod, replaceState, listeners, restore: () => (g.window = previous) };
}

describe('read-activation-hash (web)', () => {
  it('reads #token=… and replaces the URL without the fragment', () => {
    const t = setup({ hash: `#token=${TOKEN}`, pathname: '/activate', search: '' });
    try {
      expect(t.mod.takeActivationToken()).toBe(TOKEN);
      expect(t.replaceState).toHaveBeenCalledWith({ s: 1 }, '', '/activate');
      // The token stays available to the page after the URL was cleaned.
      expect(t.mod.activationTokenSnapshot()).toBe(TOKEN);
      expect(t.replaceState).toHaveBeenCalledTimes(1);
    } finally {
      t.restore();
    }
  });

  it('strips a malformed fragment too, and returns null', () => {
    const t = setup({ hash: '#token=nope', pathname: '/activate', search: '?x=1' });
    try {
      expect(t.mod.activationTokenSnapshot()).toBeNull();
      expect(t.replaceState).toHaveBeenCalledWith({ s: 1 }, '', '/activate?x=1');
    } finally {
      t.restore();
    }
  });

  it('does nothing without a fragment', () => {
    const t = setup({ hash: '', pathname: '/activate', search: '' });
    try {
      expect(t.mod.activationTokenSnapshot()).toBeNull();
      expect(t.replaceState).not.toHaveBeenCalled();
    } finally {
      t.restore();
    }
  });

  it('a link pasted on the same page (hashchange) is read and stripped', () => {
    const location = { hash: `#token=${TOKEN}`, pathname: '/activate', search: '' };
    const t = setup(location);
    try {
      expect(t.mod.activationTokenSnapshot()).toBe(TOKEN);
      const onChange = jest.fn();
      const unsubscribe = t.mod.subscribeActivationToken(onChange);
      location.hash = `#token=${OTHER}`;
      t.listeners.forEach((l) => l());
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(t.mod.activationTokenSnapshot()).toBe(OTHER);
      expect(t.replaceState).toHaveBeenCalledTimes(2);
      unsubscribe();
      expect(t.listeners.size).toBe(0);
    } finally {
      t.restore();
    }
  });
});
