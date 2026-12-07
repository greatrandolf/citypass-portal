/**
 * Web printing: copies the card document's styles and markup into a print-only container in the
 * main document and calls `window.print()`. Print styles hide the app and show only the container,
 * so the dialog never contains the sidebar or form. "Save as PDF" in the dialog covers export.
 *
 * Why not a hidden iframe: Chromium's print preview for an iframe can run asynchronously, and
 * removing the iframe while the preview still renders it froze the tab (the print button stayed
 * on its spinner). The container here is removed only after the dialog has closed.
 */
export type PrintOutcome = 'done' | 'cancelled';

export function isUserCancellation(_error: unknown): boolean {
  // Browsers do not report print-dialog cancellation.
  return false;
}

/** Id of the print-only container; unique so the app and the card styles do not collide. */
export const PRINT_ROOT_ID = 'citypass-print-root';
export const PRINT_STYLE_ID = 'citypass-print-style';
/** An image that has not decoded by then prints as it is, instead of blocking the print. */
export const IMAGE_DECODE_TIMEOUT_MS = 3000;
/**
 * The returned promise settles by then even if the browser reports nothing (no afterprint and no
 * page activity), so the caller's busy state cannot stick. The container is still kept until the
 * dialog has closed.
 */
export const PRINT_SETTLE_TIMEOUT_MS = 60_000;

/** Fallback signals that the dialog has closed, for browsers that never fire `afterprint`. */
const ACTIVITY_EVENTS = ['focus', 'pointermove', 'pointerdown', 'keydown'] as const;

/** Removes the previous print job's container (it can outlive its promise; see above). */
let removePreviousJob: (() => void) | null = null;

function waitForImages(root: ParentNode): Promise<void> {
  const images = Array.from(root.querySelectorAll('img'));
  return Promise.all(
    images.map((img) => {
      if (img.complete || typeof img.decode !== 'function') return Promise.resolve();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, IMAGE_DECODE_TIMEOUT_MS);
      });
      return Promise.race([img.decode().catch(() => undefined), timeout]).finally(() => clearTimeout(timer));
    }),
  ).then(() => undefined);
}

/** Card CSS applies only while printing; on screen the container is hidden and nothing leaks. */
function printStylesheet(cardCss: string): string {
  // `@page` is hoisted out of the media block; it only affects printing anyway.
  const pageRules = cardCss.match(/@page\s*\{[^}]*\}/g) ?? [];
  const rules = cardCss.replace(/@page\s*\{[^}]*\}/g, '');
  return `${pageRules.join('\n')}
#${PRINT_ROOT_ID} { display: none; }
@media print {
  html, body { height: auto !important; min-height: 0 !important; overflow: visible !important; }
  body > *:not(#${PRINT_ROOT_ID}) { display: none !important; }
  #${PRINT_ROOT_ID} { display: block !important; }
${rules}
}`;
}

export function printHtml(html: string): Promise<PrintOutcome> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || typeof document === 'undefined' || typeof window.print !== 'function') {
      reject(new Error('Printing is only available in the browser.'));
      return;
    }
    removePreviousJob?.();

    const source = new DOMParser().parseFromString(html, 'text/html');
    const cardCss = Array.from(source.querySelectorAll('style'))
      .map((s) => s.textContent ?? '')
      .join('\n');

    const style = document.createElement('style');
    style.id = PRINT_STYLE_ID;
    style.textContent = printStylesheet(cardCss);
    const container = document.createElement('div');
    container.id = PRINT_ROOT_ID;
    container.setAttribute('aria-hidden', 'true');
    container.innerHTML = source.body.innerHTML;

    // The dialog's "Save as PDF" file name and page header use the document title.
    const previousTitle = document.title;
    if (source.title) document.title = source.title;
    document.head.appendChild(style);
    document.body.appendChild(container);

    let settled = false;
    let removed = false;
    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    const printMedia = typeof window.matchMedia === 'function' ? window.matchMedia('print') : null;

    const settle = (outcome: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(settleTimer);
      outcome();
    };
    const onPrintMediaChange = (event: MediaQueryListEvent) => {
      if (!event.matches) remove();
    };
    // Called only once the dialog has closed (or printing failed): never while it shows the cards.
    function remove() {
      if (removed) return;
      removed = true;
      window.removeEventListener('afterprint', remove);
      ACTIVITY_EVENTS.forEach((type) => window.removeEventListener(type, remove));
      printMedia?.removeEventListener?.('change', onPrintMediaChange);
      container.remove();
      style.remove();
      if (document.title === source.title) document.title = previousTitle;
      if (removePreviousJob === remove) removePreviousJob = null;
      settle(() => resolve('done'));
    }
    removePreviousJob = remove;
    window.addEventListener('afterprint', remove);

    waitForImages(container)
      .then(() => {
        if (removed) return;
        window.print();
        if (removed) return;
        // print() has returned. Browsers that never fire afterprint: the first sign of the page being
        // used again (or print media switching off) means the dialog has closed.
        ACTIVITY_EVENTS.forEach((type) => window.addEventListener(type, remove));
        printMedia?.addEventListener?.('change', onPrintMediaChange);
        settleTimer = setTimeout(() => settle(() => resolve('done')), PRINT_SETTLE_TIMEOUT_MS);
      })
      .catch((error: unknown) => {
        settle(() => reject(error instanceof Error ? error : new Error('Could not print.')));
        remove();
      });
  });
}

export function exportPdf(html: string): Promise<PrintOutcome> {
  return printHtml(html);
}
