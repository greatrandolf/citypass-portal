import { loadPhotoDataUri, withImageMime } from '@/services/photo-data-uri';

/** Minimal FileReader for the Jest environment (the app uses the browser / React Native one). */
class TestFileReader {
  result: string | null = null;
  error: Error | null = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readAsDataURL(blob: Blob) {
    void blob.arrayBuffer().then((buffer) => {
      this.result = `data:${blob.type};base64,${Buffer.from(buffer).toString('base64')}`;
      this.onload?.();
    });
  }
}

describe('loadPhotoDataUri (print-time photo embedding)', () => {
  const realFetch = global.fetch;
  const realReader = global.FileReader;
  beforeEach(() => {
    global.FileReader = TestFileReader as unknown as typeof FileReader;
  });
  afterEach(() => {
    global.fetch = realFetch;
    global.FileReader = realReader;
  });

  it('passes data URIs through and returns null without a photo', async () => {
    expect(await loadPhotoDataUri(null)).toBeNull();
    expect(await loadPhotoDataUri('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
  });

  it('fetches a download URL and inlines it as an image data URI', async () => {
    const blob = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' });
    global.fetch = jest.fn(async () => ({ ok: true, blob: async () => blob, headers: { get: () => 'image/jpeg' } })) as unknown as typeof fetch;
    expect(await loadPhotoDataUri('https://storage.example/a.jpg')).toBe('data:image/jpeg;base64,/9j/');
  });

  it('returns null (initials) when the photo cannot be fetched', async () => {
    global.fetch = jest.fn(async () => ({ ok: false })) as unknown as typeof fetch;
    expect(await loadPhotoDataUri('https://storage.example/a.jpg')).toBeNull();
    global.fetch = jest.fn(async () => Promise.reject(new Error('offline'))) as unknown as typeof fetch;
    expect(await loadPhotoDataUri('https://storage.example/a.jpg')).toBeNull();
  });

  it('forces an image MIME type', () => {
    expect(withImageMime('data:application/octet-stream;base64,AAAA', 'application/octet-stream', '', 'image/png')).toBe(
      'data:image/png;base64,AAAA',
    );
    expect(withImageMime('data:;base64,AAAA')).toBe('data:image/jpeg;base64,AAAA');
    expect(withImageMime('not a data uri')).toBeNull();
  });
});
