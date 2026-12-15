/**
 * Web: downloads a data URI as `fileName` through a temporary `<a download>`. The bytes never go
 * to localStorage, sessionStorage or a server; the browser saves them where the officer chooses.
 */
export const SAVE_DATA_URI_SUPPORTED = true;

export function saveDataUri(dataUri: string, fileName: string): boolean {
  if (typeof document === 'undefined') return false;
  const link = document.createElement('a');
  link.href = dataUri;
  link.download = fileName;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  return true;
}
