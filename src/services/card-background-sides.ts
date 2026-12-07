/**
 * Shared by `card-background.ts` (native) and `card-background.web.ts`: the two card sides, their
 * MIME types, and a per-side cache so a failure of one side never blocks the other.
 */
import { ID_CARD_BACK_BACKGROUND, ID_CARD_FRONT_BACKGROUND } from '@/constants/id-card-assets';

export type CardSide = 'front' | 'back';

/** Both card backgrounds as inline image data URIs; null for a side that could not be read. */
export type CardBackgroundDataUris = { front: string | null; back: string | null };

/** The bundled asset module of each side and its file type (used when the runtime reports none). */
export const CARD_BACKGROUND_SOURCES: Readonly<Record<CardSide, { module: number; type: string }>> = {
  front: { module: ID_CARD_FRONT_BACKGROUND, type: 'webp' },
  back: { module: ID_CARD_BACK_BACKGROUND, type: 'jpg' },
};

const MIME_BY_TYPE: Readonly<Record<string, string>> = {
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

/** `webp` → `image/webp`, `jpg` → `image/jpeg` (case-insensitive, leading dot allowed); null if unknown. */
export function imageMimeForType(type: string | null | undefined): string | null {
  return MIME_BY_TYPE[(type ?? '').trim().replace(/^\./, '').toLowerCase()] ?? null;
}

/**
 * Loads both sides with `read`. Each side is cached on success; a failed side resolves to null
 * and is retried on the next call, without re-reading the other side.
 */
export function createCardBackgroundLoader(read: (side: CardSide) => Promise<string>): () => Promise<CardBackgroundDataUris> {
  const pending: Partial<Record<CardSide, Promise<string | null>>> = {};
  const load = (side: CardSide): Promise<string | null> => {
    let promise = pending[side];
    if (!promise) {
      promise = read(side).catch(() => {
        delete pending[side];
        return null;
      });
      pending[side] = promise;
    }
    return promise;
  };
  return async () => {
    const [front, back] = await Promise.all([load('front'), load('back')]);
    return { front, back };
  };
}
