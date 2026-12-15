/** AC-9 (browser part): the Web Share API wrapper is feature-detected and never throws. */
import { createWebShareService } from '@/services/web-share';

const URL = 'https://portal.example.test/activate#token=abc';
const DATA = { title: 'CityPass account activation', text: 'Activate your CityPass account.', url: URL };

function abortError(): Error {
  const error = new Error('Share canceled');
  error.name = 'AbortError';
  return error;
}

describe('web share service', () => {
  it('cannot share without navigator.share, or without a navigator', async () => {
    const noShare = createWebShareService(() => ({}));
    expect(noShare.canShare(URL)).toBe(false);
    await expect(noShare.share(DATA)).resolves.toBe('failed');

    const noNavigator = createWebShareService(() => undefined);
    expect(noNavigator.canShare(URL)).toBe(false);
    await expect(noNavigator.share(DATA)).resolves.toBe('failed');
  });

  it('uses navigator.canShare when present', () => {
    const share = jest.fn(async () => undefined);
    expect(createWebShareService(() => ({ share, canShare: () => false })).canShare(URL)).toBe(false);
    const canShare = jest.fn(() => true);
    expect(createWebShareService(() => ({ share, canShare })).canShare(URL)).toBe(true);
    expect(canShare).toHaveBeenCalledWith({ url: URL });
    // Without canShare (older browsers), navigator.share alone is enough.
    expect(createWebShareService(() => ({ share })).canShare(URL)).toBe(true);
  });

  it('a throwing canShare means no sharing', () => {
    const service = createWebShareService(() => ({
      share: async () => undefined,
      canShare: () => {
        throw new Error('boom');
      },
    }));
    expect(service.canShare(URL)).toBe(false);
  });

  it('resolves shared, cancelled for AbortError, and failed for anything else', async () => {
    const share = jest.fn(async () => undefined);
    const nav = { share };
    const service = createWebShareService(() => nav);
    await expect(service.share(DATA)).resolves.toBe('shared');
    expect(share).toHaveBeenCalledWith(DATA);

    share.mockRejectedValueOnce(abortError());
    await expect(service.share(DATA)).resolves.toBe('cancelled');

    share.mockRejectedValueOnce(new Error('NotAllowedError'));
    await expect(service.share(DATA)).resolves.toBe('failed');

    share.mockRejectedValueOnce('not an error object');
    await expect(service.share(DATA)).resolves.toBe('failed');
  });

  it('reads globalThis.navigator by default', async () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    const share = jest.fn(async () => undefined);
    Object.defineProperty(globalThis, 'navigator', { value: { share }, configurable: true, writable: true });
    try {
      const service = createWebShareService();
      expect(service.canShare(URL)).toBe(true);
      await expect(service.share(DATA)).resolves.toBe('shared');
      // `this` is the navigator (browsers throw "Illegal invocation" otherwise).
      expect(share.mock.contexts[0]).toEqual({ share });
    } finally {
      if (original) Object.defineProperty(globalThis, 'navigator', original);
      else delete (globalThis as { navigator?: unknown }).navigator;
    }
  });
});
