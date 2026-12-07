/**
 * Loads the ID card backgrounds (front webp, back jpg) as data URIs so the print HTML is
 * self-contained and prints offline. Web: fetch the bundled asset URL and convert the blob with
 * FileReader; the MIME type is forced from the file type (servers can report a generic type).
 */
import { Asset } from 'expo-asset';

import { withImageMime } from '@/services/photo-data-uri';
import { CARD_BACKGROUND_SOURCES, createCardBackgroundLoader, imageMimeForType, type CardSide } from '@/services/card-background-sides';

export type { CardBackgroundDataUris } from '@/services/card-background-sides';

function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Unexpected reader result.'));
    reader.onerror = () => reject(reader.error ?? new Error('The card background could not be read.'));
    reader.readAsDataURL(blob);
  });
}

async function readDataUri(side: CardSide): Promise<string> {
  const source = CARD_BACKGROUND_SOURCES[side];
  const asset = Asset.fromModule(source.module);
  const response = await fetch(asset.uri);
  if (!response.ok) throw new Error(`The card ${side} background could not be loaded (${response.status}).`);
  const dataUri = withImageMime(await blobToDataUri(await response.blob()), imageMimeForType(source.type));
  if (!dataUri) throw new Error(`The card ${side} background could not be read.`);
  return dataUri;
}

/**
 * Resolves to `{ front, back }` data URIs; a side that cannot be read is null (it then prints on its
 * plain fallback color). Successful reads are cached per side; failures are retried on the next print.
 */
export const loadCardBackgroundDataUris = createCardBackgroundLoader(readDataUri);
