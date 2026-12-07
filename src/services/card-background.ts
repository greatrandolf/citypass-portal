/**
 * Loads the ID card backgrounds (front webp, back jpg) as data URIs so the print HTML is
 * self-contained and prints offline. Native: expo-asset resolves the bundled file, expo-file-system
 * reads it, and the MIME type comes from the asset's file type.
 */
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';

import { CARD_BACKGROUND_SOURCES, createCardBackgroundLoader, imageMimeForType, type CardSide } from '@/services/card-background-sides';

export type { CardBackgroundDataUris } from '@/services/card-background-sides';

async function readDataUri(side: CardSide): Promise<string> {
  const source = CARD_BACKGROUND_SOURCES[side];
  const asset = await Asset.fromModule(source.module).downloadAsync();
  if (!asset.localUri) throw new Error(`The card ${side} background is not available.`);
  const mime = imageMimeForType(asset.type) ?? imageMimeForType(source.type);
  if (!mime) throw new Error(`The card ${side} background has an unknown image type.`);
  const base64 = await new File(asset.localUri).base64();
  return `data:${mime};base64,${base64}`;
}

/**
 * Resolves to `{ front, back }` data URIs; a side that cannot be read is null (it then prints on its
 * plain fallback color). Successful reads are cached per side; failures are retried on the next print.
 */
export const loadCardBackgroundDataUris = createCardBackgroundLoader(readDataUri);
