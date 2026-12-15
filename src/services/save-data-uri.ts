/**
 * Saves a data URI as a file. The portal is used on the web (`save-data-uri.web.ts`); on iOS and
 * Android there is no download, so this reports `false` and the screens hide the action.
 */
export const SAVE_DATA_URI_SUPPORTED = false;

export function saveDataUri(_dataUri: string, _fileName: string): boolean {
  return false;
}
