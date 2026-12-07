import { loadCardBackgroundDataUris } from '@/services/card-background.web';

jest.mock('expo-asset', () => ({
  Asset: { fromModule: (module: unknown) => ({ uri: JSON.stringify(module).includes('card-front.webp') ? '/front.webp' : '/back.jpg' }) },
}));

/** Minimal FileReader for the Jest environment (the app uses the browser one). */
class TestFileReader {
  result: string | null = null;
  error: Error | null = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readAsDataURL(blob: Blob) {
    void blob.arrayBuffer().then((buffer) => {
      this.result = `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(buffer).toString('base64')}`;
      this.onload?.();
    });
  }
}

describe('loadCardBackgroundDataUris (web)', () => {
  const realFetch = global.fetch;
  const realReader = global.FileReader;
  beforeEach(() => {
    global.FileReader = TestFileReader as unknown as typeof FileReader;
  });
  afterEach(() => {
    global.fetch = realFetch;
    global.FileReader = realReader;
  });

  it('forces image/webp for the front and image/jpeg for the back; a failed side is null and retried alone (AC13)', async () => {
    let frontOk = false;
    const fetchMock = jest.fn(async (url: string) => {
      if (url === '/front.webp' && !frontOk) return { ok: false, status: 404 };
      // Servers can report a generic type: the MIME type comes from the file type.
      return { ok: true, blob: async () => new Blob([new Uint8Array([1, 2, 3])], { type: '' }) };
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    await expect(loadCardBackgroundDataUris()).resolves.toEqual({ front: null, back: 'data:image/jpeg;base64,AQID' });

    frontOk = true;
    await expect(loadCardBackgroundDataUris()).resolves.toEqual({
      front: 'data:image/webp;base64,AQID',
      back: 'data:image/jpeg;base64,AQID',
    });
    // The back was fetched once (cached); the front twice (one failure, one success).
    expect(fetchMock.mock.calls.map(([url]) => url).sort()).toEqual(['/back.jpg', '/front.webp', '/front.webp']);

    await loadCardBackgroundDataUris();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
