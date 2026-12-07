import { ID_CARD_BACK_BACKGROUND, ID_CARD_FRONT_BACKGROUND } from '@/constants/id-card-assets';
import { imageMimeForType } from '@/services/card-background-sides';

const mockDownloadAsync = jest.fn();
const mockBase64 = jest.fn();
const mockFromModule = jest.fn((module: unknown) => ({ downloadAsync: () => mockDownloadAsync(module) }));
const mockFile = jest.fn((uri: string) => ({ base64: () => mockBase64(uri) }));

jest.mock('expo-asset', () => ({ Asset: { fromModule: (module: unknown) => mockFromModule(module) } }));
jest.mock('expo-file-system', () => ({ File: jest.fn().mockImplementation((uri: string) => mockFile(uri)) }));

/** A fresh module per test: the loader caches per side at module level. */
function loader(): typeof import('@/services/card-background').loadCardBackgroundDataUris {
  let load!: typeof import('@/services/card-background').loadCardBackgroundDataUris;
  jest.isolateModules(() => {
    load = jest.requireActual<typeof import('@/services/card-background')>('@/services/card-background').loadCardBackgroundDataUris;
  });
  return load;
}

/** The asset modules are recreated per isolated module registry, so compare by file name. */
const isFront = (module: unknown) => JSON.stringify(module).includes('card-front.webp');

const asset = (module: unknown) =>
  isFront(module)
    ? { localUri: 'file:///cache/card-front.webp', type: 'webp' }
    : { localUri: 'file:///cache/card-back.jpg', type: 'jpg' };

beforeEach(() => {
  jest.clearAllMocks();
  mockDownloadAsync.mockImplementation(async (module: unknown) => asset(module));
  mockBase64.mockImplementation(async (uri: string) => (uri.endsWith('.webp') ? 'UklGRg==' : '/9j/AAAA'));
});

describe('loadCardBackgroundDataUris (native)', () => {
  it('reads the front as image/webp and the back as image/jpeg, then caches both (AC13)', async () => {
    const load = loader();
    await expect(load()).resolves.toEqual({
      front: 'data:image/webp;base64,UklGRg==',
      back: 'data:image/jpeg;base64,/9j/AAAA',
    });
    expect(mockFromModule).toHaveBeenCalledWith(ID_CARD_FRONT_BACKGROUND);
    expect(mockFromModule).toHaveBeenCalledWith(ID_CARD_BACK_BACKGROUND);
    expect(mockFile).toHaveBeenCalledWith('file:///cache/card-front.webp');
    expect(mockFile).toHaveBeenCalledWith('file:///cache/card-back.jpg');
    await load();
    expect(mockDownloadAsync).toHaveBeenCalledTimes(2);
    expect(mockBase64).toHaveBeenCalledTimes(2);
  });

  it('returns null for a failed side only, and retries just that side on the next call (AC13)', async () => {
    const load = loader();
    mockDownloadAsync.mockImplementation(async (module: unknown) => {
      if (isFront(module)) throw new Error('missing');
      return asset(module);
    });
    await expect(load()).resolves.toEqual({ front: null, back: 'data:image/jpeg;base64,/9j/AAAA' });

    // An asset without a local file is a failure too.
    mockDownloadAsync.mockImplementation(async (module: unknown) =>
      isFront(module) ? { localUri: null, type: 'webp' } : asset(module),
    );
    await expect(load()).resolves.toEqual({ front: null, back: 'data:image/jpeg;base64,/9j/AAAA' });

    mockDownloadAsync.mockImplementation(async (module: unknown) => asset(module));
    await expect(load()).resolves.toEqual({
      front: 'data:image/webp;base64,UklGRg==',
      back: 'data:image/jpeg;base64,/9j/AAAA',
    });
    // The back was read once; the front three times (two failures, one success).
    const calls = mockDownloadAsync.mock.calls.map(([module]) => module);
    expect(calls.filter((m) => !isFront(m))).toHaveLength(1);
    expect(calls.filter((m) => isFront(m))).toHaveLength(3);
  });

  it('falls back to the known file type when the asset reports none', async () => {
    const load = loader();
    mockDownloadAsync.mockImplementation(async (module: unknown) => ({ ...asset(module), type: '' }));
    await expect(load()).resolves.toEqual({
      front: 'data:image/webp;base64,UklGRg==',
      back: 'data:image/jpeg;base64,/9j/AAAA',
    });
  });
});

describe('imageMimeForType', () => {
  it('maps file types to image MIME types', () => {
    expect(imageMimeForType('webp')).toBe('image/webp');
    expect(imageMimeForType('.JPG')).toBe('image/jpeg');
    expect(imageMimeForType('jpeg')).toBe('image/jpeg');
    expect(imageMimeForType('png')).toBe('image/png');
    expect(imageMimeForType('svg')).toBeNull();
    expect(imageMimeForType(null)).toBeNull();
  });
});
