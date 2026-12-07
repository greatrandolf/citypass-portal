/**
 * Regression: closing the browser print dialog froze the portal (print button stuck on its spinner).
 * The hidden print iframe was removed while Chromium's print preview still rendered it. Printing now
 * runs from the main document and keeps the print container until the dialog has closed.
 */
import {
  IMAGE_DECODE_TIMEOUT_MS,
  PRINT_ROOT_ID,
  PRINT_SETTLE_TIMEOUT_MS,
  PRINT_STYLE_ID,
  printHtml,
} from '@/services/print.web';
import { buildIdCardsHtml, type IdCardData } from '@/utils/id-card-html';
import { JSDOM } from 'jsdom';

const card: IdCardData = {
  vendorId: 'CEB-VND-2026-0001',
  fullName: 'Alpha Testvendor',
  associationName: 'TEST VENDORS ASSOCIATION',
  associationCode: 'TVA',
  businessType: 'Dry goods',
  expiryDate: '2027-01-31',
  photoUri: null,
  qrToken: 'token',
  emergencyContactName: null,
  emergencyContactAddress: null,
  emergencyContactNumber: null,
};
const FRONT_BACKGROUND = 'data:image/webp;base64,UklG';
const BACK_BACKGROUND = 'data:image/jpeg;base64,QUJD';
const html = () =>
  buildIdCardsHtml([card], 'CityPass ID CEB-VND-2026-0001', {
    frontBackgroundUri: FRONT_BACKGROUND,
    backBackgroundUri: BACK_BACKGROUND,
  });

type Listener = (event: { matches: boolean }) => void;
let mediaListeners: Listener[];
let printSpy: jest.Mock;
let dom: JSDOM;

// The jest-expo (React Native) environment cannot switch to jsdom (`window` is the global and not
// redefinable), so a jsdom browser window is installed on the global for these tests.
const g = globalThis as unknown as Record<string, unknown>;
const INSTALLED = ['document', 'DOMParser', 'HTMLImageElement', 'addEventListener', 'removeEventListener', 'print', 'matchMedia'];
let saved: Record<string, unknown>;

const container = () => dom.window.document.getElementById(PRINT_ROOT_ID);
const style = () => dom.window.document.getElementById(PRINT_STYLE_ID);
const fire = (type: string) => dom.window.dispatchEvent(new dom.window.Event(type));

/** Tracks whether a promise has settled, without awaiting it. */
function track<T>(promise: Promise<T>) {
  const state: { settled: boolean; value?: T; error?: unknown } = { settled: false };
  promise.then(
    (value) => Object.assign(state, { settled: true, value }),
    (error: unknown) => Object.assign(state, { settled: true, error }),
  );
  return state;
}

const flush = () => jest.advanceTimersByTimeAsync(0);

beforeEach(() => {
  jest.useFakeTimers();
  dom = new JSDOM('<!DOCTYPE html><html><head><title>Vendors</title></head><body><div id="root"><button>Print ID Card</button></div></body></html>');
  mediaListeners = [];
  // Chromium-like: print() returns while the dialog may still be showing.
  printSpy = jest.fn();
  saved = Object.fromEntries(INSTALLED.map((key) => [key, g[key]]));
  Object.assign(g, {
    document: dom.window.document,
    DOMParser: dom.window.DOMParser,
    HTMLImageElement: dom.window.HTMLImageElement,
    addEventListener: dom.window.addEventListener.bind(dom.window),
    removeEventListener: dom.window.removeEventListener.bind(dom.window),
    print: printSpy,
    matchMedia: () => ({
      matches: false,
      addEventListener: (_type: string, fn: Listener) => mediaListeners.push(fn),
      removeEventListener: (_type: string, fn: Listener) => {
        mediaListeners = mediaListeners.filter((l) => l !== fn);
      },
    }),
  });
});

afterEach(() => {
  // Close any dialog left open by a test so the next one starts clean.
  fire('afterprint');
  Object.assign(g, saved);
  dom.window.close();
  jest.useRealTimers();
});

describe('printHtml (web)', () => {
  it('prints the cards from a print-only container that stays until afterprint, then settles', async () => {
    const result = track(printHtml(html()));
    await flush();

    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(dom.window.document.querySelector('iframe')).toBeNull();
    expect(container()?.querySelectorAll('section.card')).toHaveLength(2);
    // The front and the back side by side in one pair page.
    expect(container()?.querySelectorAll(':scope > div.pair')).toHaveLength(1);
    expect(container()?.querySelectorAll(':scope > div.pair > section.card')).toHaveLength(2);
    expect(dom.window.document.getElementById('root')).not.toBeNull();

    // The dialog is still open: well past the old 1 s removal, nothing is torn down or settled.
    await jest.advanceTimersByTimeAsync(5000);
    expect(container()).not.toBeNull();
    expect(style()).not.toBeNull();
    expect(result.settled).toBe(false);

    fire('afterprint');
    await flush();
    expect(result).toEqual({ settled: true, value: 'done' });
    expect(container()).toBeNull();
    expect(style()).toBeNull();
  });

  it('keeps the card styles print-only and embeds the background photo once', async () => {
    printHtml(html());
    await flush();
    const css = style()?.textContent ?? '';
    // The pair-size page rule is hoisted out of the media block (at-rule `@page` is top-level only).
    expect(css).toMatch(/^@page \{ size: 110mm 85\.6mm; margin: 0; \}\n/);
    expect(css.match(/@page/g)).toHaveLength(1);
    expect(css).toContain(`#${PRINT_ROOT_ID} { display: none; }`);
    // Everything from the card stylesheet sits inside the print media block.
    const media = css.slice(css.indexOf('@media print {'));
    expect(media).toContain(`body > *:not(#${PRINT_ROOT_ID}) { display: none !important; }`);
    expect(media).toContain('* { box-sizing: border-box; margin: 0; padding: 0; }');
    expect(media).toContain('.card { width: 54mm; height: 85.6mm;');
    expect(media).toContain('.pair { display: flex; flex-direction: row; width: 110mm; height: 85.6mm; gap: 2mm;');
    expect(media).toContain('.pair:last-child { page-break-after: auto; break-after: auto; }');
    expect(media).not.toContain('.sheet');
    expect(media).not.toContain('@page');
    expect(css.slice(0, css.indexOf('@media print {'))).not.toContain('.card');
    // Each background is declared once in the print stylesheet and never repeated in the markup.
    for (const background of [FRONT_BACKGROUND, BACK_BACKGROUND]) {
      expect(css.split(background)).toHaveLength(2);
      expect(container()?.innerHTML).not.toContain(background);
    }
    // The back image sits under the navy tint layer (0.5 since Revision 5); the front has no tint
    // (Revision 6), only the lower-part fade.
    const tint = 'linear-gradient(rgba(0, 39, 74, 0.5), rgba(0, 39, 74, 0.5))';
    expect(media).toContain('background-image: var(--card-front);');
    expect(media).not.toContain(`background-image: ${tint}, var(--card-front);`);
    expect(media).toContain(`background-image: ${tint}, var(--card-back);`);
    expect(media).toContain('rgba(0, 39, 74, 0) 0%, rgba(0, 39, 74, 0.6) 5.36%, rgba(0, 39, 74, 0.7) 100%');
  });

  it('uses the card title while printing and restores the page title afterwards', async () => {
    printHtml(html());
    await flush();
    expect(dom.window.document.title).toBe('CityPass ID CEB-VND-2026-0001');
    fire('afterprint');
    await flush();
    expect(dom.window.document.title).toBe('Vendors');
  });

  it('settles and cleans up on page activity when afterprint never fires', async () => {
    const result = track(printHtml(html()));
    await flush();
    expect(result.settled).toBe(false);
    fire('pointermove');
    await flush();
    expect(result).toEqual({ settled: true, value: 'done' });
    expect(container()).toBeNull();
  });

  it('settles when print media switches off and afterprint never fires', async () => {
    const result = track(printHtml(html()));
    await flush();
    mediaListeners.forEach((l) => l({ matches: true }));
    await flush();
    expect(container()).not.toBeNull();
    mediaListeners.forEach((l) => l({ matches: false }));
    await flush();
    expect(result).toEqual({ settled: true, value: 'done' });
    expect(container()).toBeNull();
  });

  it('always settles (no stuck busy state) even with no afterprint and no activity', async () => {
    const result = track(printHtml(html()));
    await jest.advanceTimersByTimeAsync(PRINT_SETTLE_TIMEOUT_MS);
    expect(result).toEqual({ settled: true, value: 'done' });
    // The container is kept until there is a sign the dialog has closed.
    expect(container()).not.toBeNull();
    fire('focus');
    expect(container()).toBeNull();
  });

  it('does not wait forever for an image that never decodes', async () => {
    const proto = dom.window.HTMLImageElement.prototype as unknown as { decode?: () => Promise<void> };
    const originalDecode = proto.decode;
    const complete = jest.spyOn(dom.window.HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false);
    proto.decode = () => new Promise<void>(() => undefined);
    try {
      const withPhoto = buildIdCardsHtml([{ ...card, photoUri: 'data:image/jpeg;base64,QUJD' }]);
      printHtml(withPhoto);
      await jest.advanceTimersByTimeAsync(IMAGE_DECODE_TIMEOUT_MS - 1);
      expect(printSpy).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(1);
      expect(printSpy).toHaveBeenCalledTimes(1);
    } finally {
      complete.mockRestore();
      proto.decode = originalDecode;
    }
  });

  it('prints again after a previous print, with one container at a time', async () => {
    const first = track(printHtml(html()));
    await flush();
    fire('afterprint');
    await flush();
    expect(first.settled).toBe(true);

    const second = track(printHtml(html()));
    await flush();
    expect(printSpy).toHaveBeenCalledTimes(2);
    expect(dom.window.document.querySelectorAll(`#${PRINT_ROOT_ID}`)).toHaveLength(1);
    fire('afterprint');
    await flush();
    expect(second).toEqual({ settled: true, value: 'done' });
    expect(container()).toBeNull();
  });

  it('rejects and cleans up when print() throws', async () => {
    printSpy.mockImplementation(() => {
      throw new Error('blocked');
    });
    const result = track(printHtml(html()));
    await flush();
    expect(result.settled).toBe(true);
    expect((result.error as Error).message).toBe('blocked');
    expect(container()).toBeNull();
    expect(style()).toBeNull();
  });
});
