/**
 * The browser's Web Share API (`navigator.share`, MDN), feature-detected. It is a browser API, not
 * an Expo one: it exists in Safari, Chrome on macOS/Windows/Android and mobile browsers, needs a
 * secure context (https or localhost) and a user gesture (call it from a button press). Firefox
 * desktop and React Native have no `navigator.share`, so `canShare` is false there and the UI shows
 * no Share button. Never throws. The instance lives in `instances.ts`, so Jest swaps in a fake.
 */

export type ShareData = { title: string; text: string; url: string };

export type ShareOutcome = 'shared' | 'cancelled' | 'failed';

export type ShareService = {
  /** Whether this browser can share `url` (false wherever the Web Share API is missing). */
  canShare(url: string): boolean;
  /** `cancelled` when the user closed the share sheet; `failed` for any other error. */
  share(data: ShareData): Promise<ShareOutcome>;
};

/** The part of `Navigator` this service uses (structural, so it also type-checks without the DOM lib). */
type ShareNavigator = {
  share?: (data: { title?: string; text?: string; url?: string }) => Promise<void>;
  canShare?: (data: { url?: string }) => boolean;
};

const currentNavigator = (): ShareNavigator | undefined =>
  (globalThis as { navigator?: ShareNavigator }).navigator;

export function createWebShareService(getNavigator: () => ShareNavigator | undefined = currentNavigator): ShareService {
  return {
    canShare(url) {
      try {
        const nav = getNavigator();
        if (typeof nav?.share !== 'function') return false;
        return typeof nav.canShare === 'function' ? nav.canShare({ url }) === true : true;
      } catch {
        return false;
      }
    },
    async share(data) {
      const nav = getNavigator();
      if (typeof nav?.share !== 'function') return 'failed';
      try {
        await nav.share({ title: data.title, text: data.text, url: data.url });
        return 'shared';
      } catch (error) {
        // The user dismissed the share sheet: not an error to report.
        return (error as { name?: unknown } | null)?.name === 'AbortError' ? 'cancelled' : 'failed';
      }
    },
  };
}

export const webShareService: ShareService = createWebShareService();
