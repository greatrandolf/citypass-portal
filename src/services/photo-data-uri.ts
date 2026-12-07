/**
 * Converts a displayable vendor photo (Storage download URL) into an inline `data:` URI at print
 * time, so print HTML is self-contained. Works on web and native (fetch + FileReader). Failures
 * resolve to null and the card prints the initials placeholder.
 */

function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Unexpected reader result.'));
    reader.onerror = () => reject(reader.error ?? new Error('The photo could not be read.'));
    reader.readAsDataURL(blob);
  });
}

/** Forces an image MIME type on the data URI (some runtimes report an empty or generic blob type). */
export function withImageMime(dataUri: string, ...candidates: (string | null | undefined)[]): string | null {
  const comma = dataUri.indexOf(',');
  if (!dataUri.startsWith('data:') || comma < 0 || !dataUri.slice(0, comma).endsWith(';base64')) return null;
  const mime = candidates.map((c) => c?.split(';')[0].trim().toLowerCase()).find((c) => !!c && /^image\/[a-z0-9.+-]+$/.test(c));
  return `data:${mime ?? 'image/jpeg'};base64,${dataUri.slice(comma + 1)}`;
}

export async function loadPhotoDataUri(uri: string | null): Promise<string | null> {
  if (!uri) return null;
  if (uri.startsWith('data:')) return uri;
  try {
    const response = await fetch(uri);
    if (!response.ok) return null;
    const blob = await response.blob();
    const dataUri = await blobToDataUri(blob);
    const declared = dataUri.slice(5, dataUri.indexOf(';'));
    return withImageMime(dataUri, declared, blob.type, response.headers.get('content-type'));
  } catch {
    return null;
  }
}
