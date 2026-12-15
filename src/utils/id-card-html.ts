/**
 * Standalone print HTML for 100 x 150 mm portrait ID cards (id-card-4x6): each face on its own 100 x 150 mm
 * page, front then back, for every vendor in order. A face is laid out in design mm
 * (`CARD_WIDTH_MM` x `CARD_HEIGHT_MM`) and printed with `zoom: PRINT_CARD_SCALE`, so it fills the
 * page exactly. Print on 100 x 150 mm paper, "Actual size" (100%).
 * Same layout as the on-screen `IdCard` / `IdCardBack`; colors come from `IdCardColors` so prints
 * look the same in both app themes.
 */
import { CCFAVA_LOGO_DATA_URI } from '@/constants/ccfava-logo-data-uri';
import { CEBU_CITY_SEAL_DATA_URI } from '@/constants/cebu-city-seal-data-uri';
import {
  BACK_TEXT_SHADOW_MM,
  CARD_TINT_OPACITY,
  cardNameSizePt,
  FRONT_FADE_STOPS,
  FRONT_TEXT_SHADOW_MM,
  IdCardBackLayout as B,
  IdCardFrontLayout as F,
  sealInsetPx,
  TITLE_SHADOW_LAYERS_MM,
  CARD_HEIGHT_MM,
  CARD_WIDTH_MM,
  CSS_PX_PER_MM,
  PRINT_CARD_HEIGHT_MM,
  PRINT_CARD_SCALE,
  PRINT_CARD_WIDTH_MM,
  ptToMm,
} from '@/constants/id-card-layout';
import { Colors, Fonts, IdCardColors as k } from '@/constants/theme';
import { formatDisplayDate } from '@/utils/dates';
import { getInitials } from '@/utils/initials';
import { vendorQrPayload } from '@/utils/vendor-link';
import { qrSvgMarkup } from '@packages/ui/QrCode';

export type IdCardData = {
  vendorId: string;
  fullName: string;
  /** Shown under the name (e.g. "ABC VENDORS ASSOCIATION"). */
  associationName: string;
  /** Used in the back's terms of use (e.g. "ABC"); '' for a draft without an association. */
  associationCode: string;
  /** The gold line, upper-cased (e.g. "DRY GOODS"). */
  businessType: string;
  expiryDate: string;
  photoUri: string | null;
  /** The vendor's signed pass token (the QR text). Null for an unsaved draft. */
  qrToken: string | null;
  /** Text in the QR tile while `qrToken` is null. Defaults to `QR_PLACEHOLDER_TEXT`. */
  qrPlaceholder?: string;
  /** Back of the card. Null (or blank) prints a write-in line instead. */
  emergencyContactName: string | null;
  emergencyContactAddress: string | null;
  emergencyContactNumber: string | null;
};

/** Shown instead of a QR until the backend issues the vendor's signed token. */
export const QR_PLACEHOLDER_TEXT = 'QR is generated when the ID is issued';
/** Shown instead of the QR while an issued vendor's expiry is edited but not saved (re-signed on save). */
export const QR_PENDING_SAVE_TEXT = 'New QR is generated when you save';

/** The QR tile text for a card without a token. */
export function cardQrPlaceholder(card: Pick<IdCardData, 'qrPlaceholder'>): string {
  return card.qrPlaceholder ?? QR_PLACEHOLDER_TEXT;
}

/**
 * White border inside the card's QR, in modules. The white tile's padding adds about 4 more, so the
 * total stays above the standard's 4. The thin border keeps the squares of a link code (which has more
 * of them) large enough to scan as well as a plain code with the usual border.
 */
export const ID_CARD_QR_BORDER = 1;

/** Fixed card text, shared with the on-screen card. */
/** The title's printed lines (Revision 11: fixed breaks, the same on the preview and in print). */
export const ID_CARD_TITLE_LINES = ['CEBU CITY FEDERATION', 'OF AMBULANT VENDORS', 'ASSOCIATION'] as const;
export const ID_CARD_TITLE = ID_CARD_TITLE_LINES.join(' ');
/** Printed on one line (`nowrap`), so OCR reads the issuer as a single line (no "Sr." since Revision 6). */
export const ID_CARD_ISSUER = 'Nestor Dionson Archival';
/** The signatory's title, printed under `ID_CARD_ISSUER` (the city's existing ID format). */
export const ID_CARD_ISSUER_TITLE = 'Cebu City Mayor';
/** Placeholders while a draft has no association / type of business yet. */
export const ID_CARD_ASSOCIATION_PLACEHOLDER = 'Vendor Association';
export const ID_CARD_BUSINESS_PLACEHOLDER = 'Type of Business';

/**
 * The NAME as printed and shown on the card: upper case, with a trailing one-letter initial ("L.")
 * joined to the word before it by a no-break space. The Verifier OCR drops a line with fewer than 2
 * letters as noise, so a lone "L." line would change the name's initials and lose the whole name.
 * A hyphen inside a word is followed by an invisible word joiner (U+2060), so "DINI-AY" wraps as
 * one word at a space and never as "DINI-" / "AY" (the same break `cardNameSizePt` assumes).
 */
export function cardName(fullName: string): string {
  return fullName
    .trim()
    .toUpperCase()
    .replace(/\s+([^\s.]\.?)$/, '\u00A0$1')
    .replace(/-(?=\S)/g, '-\u2060');
}

/** The association line as shown on the card. */
export function cardAssociation(card: Pick<IdCardData, 'associationName'>): string {
  return card.associationName.trim() || ID_CARD_ASSOCIATION_PLACEHOLDER;
}

/** The gold type-of-business line as shown on the card (upper case). */
export function cardBusinessType(card: Pick<IdCardData, 'businessType'>): string {
  return (card.businessType.trim() || ID_CARD_BUSINESS_PLACEHOLDER).toUpperCase();
}

/** Fixed back-of-card text (the city's existing ID back). */
export const ID_CARD_EMERGENCY_LABEL = 'In case of emergency, please contact:';
export const ID_CARD_TERMS_TITLE = 'ID Terms of Use';
// The signatory's name is not printed (id-card-4x6: removed at the signatory's request); only the office is.
export const ID_CARD_BACK_SIGNATORY_OFFICE = 'OCM';
export const ID_CARD_BACK_SIGNATORY_OFFICE_LONG = '(Office of the City Market)';
/** Accessible names of the blank write-in lines on the back. */
export const ID_CARD_WRITE_IN_LABELS = {
  name: 'Emergency contact name: blank line to write in',
  address: 'Emergency contact address: blank line to write in',
  number: 'Emergency contact number: blank line to write in',
} as const;

const MINOR_WORDS = new Set(['of', 'and', 'the', 'in', 'at', 'for', 'on', 'de', 'del', 'sa', 'ng']);

/**
 * "PLAZA SUGBO VENDORS ASSOCIATION" → "Plaza Sugbo Vendors Association". Minor words stay lower
 * case (except first); words in `keepUpper` (e.g. the association code) stay upper case. Words and
 * `keepUpper` entries are compared as bare letters/digits, so `SAVE-A` keeps "SAVE-A" (not "Save-A").
 */
export function titleCase(text: string, keepUpper: readonly string[] = []): string {
  const upper = new Set(
    keepUpper.map((w) => w.replace(/[^A-Za-z0-9]/g, '').toUpperCase()).filter(Boolean),
  );
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word, index) => {
      const bare = word.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      if (upper.has(bare)) return word.toUpperCase();
      const lower = word.toLowerCase();
      if (index > 0 && MINOR_WORDS.has(lower)) return lower;
      // Capitalize after the start, a hyphen, a slash, an opening bracket or a quote.
      return lower.replace(/(^|[-/("'])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase());
    })
    .join(' ');
}

const VENDORS_ASSOCIATION_SUFFIX = /\s+vendor'?s?'?\s+association$/i;

/**
 * The three "ID Terms of Use" bullets for the vendor's association (title-cased name, upper-case
 * code). The area in the second bullet is the name without a trailing "Vendors Association"
 * (e.g. "Plaza Sugbo"), otherwise the whole name.
 */
export function cardTerms(card: Pick<IdCardData, 'associationName' | 'associationCode'>): [string, string, string] {
  const code = card.associationCode.trim().toUpperCase();
  const name = titleCase(cardAssociation(card), [code]);
  const area = name.replace(VENDORS_ASSOCIATION_SUFFIX, '').trim() || name;
  const named = code ? `the ${name} (${code})` : `the ${name}`;
  const officers = code ? `the ${code} officers` : 'the association officers';
  return [
    `This ID is valid only for the current membership period and must be renewed as required by ${named}.`,
    `This ID must be worn or displayed at all times while conducting vending activities within the designated ${area} vending area.`,
    `Lost, damaged, or stolen IDs must be reported immediately to ${officers} for proper documentation and replacement.`,
  ];
}

/** "09180001111" → "0918-000-1111", "+639180001111" → "+63 918-000-1111"; anything else as typed. */
export function formatPhMobile(raw: string): string {
  const compact = raw.replace(/[\s-]/g, '');
  let m = /^(09\d{2})(\d{3})(\d{4})$/.exec(compact);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^\+63(9\d{2})(\d{3})(\d{4})$/.exec(compact);
  if (m) return `+63 ${m[1]}-${m[2]}-${m[3]}`;
  return raw.trim().replace(/\s+/g, ' ');
}

export type CardEmergencyContact = { name: string | null; address: string | null; number: string | null };

/** The back's emergency lines as shown (name upper-cased); null where a write-in line goes. */
export function cardEmergencyContact(
  card: Pick<IdCardData, 'emergencyContactName' | 'emergencyContactAddress' | 'emergencyContactNumber'>,
): CardEmergencyContact {
  const text = (value: string | null | undefined) => {
    const t = (value ?? '').trim().replace(/\s+/g, ' ');
    return t ? t : null;
  };
  const name = text(card.emergencyContactName);
  const address = text(card.emergencyContactAddress);
  const number = text(card.emergencyContactNumber);
  return { name: name && name.toUpperCase(), address, number: number && formatPhMobile(number) };
}

export type IdCardHtmlOptions = {
  /** Front background as an inline image data URI (see `loadCardBackgroundDataUris`). Null or
   * anything else prints the front on the plain `IdCardColors.frontBase`. */
  frontBackgroundUri?: string | null;
  /** Back background as an inline image data URI. Null or anything else prints the back on the
   * plain `IdCardColors.backBase`. */
  backBackgroundUri?: string | null;
};

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Only inline image data is embedded (no network fetches, no CSS/HTML injection). */
function isEmbeddableImage(uri: string | null | undefined): uri is string {
  return !!uri && /^data:image\/(png|jpe?g|gif|webp|heic|heif);base64,[A-Za-z0-9+/=\s]+$/i.test(uri);
}

const c = Colors.light;

/** Header logos (Revision 13): the Cebu City Seal on the left, the CCFAVA logo on the right. */
const SEAL_IMG = `<img src="${CEBU_CITY_SEAL_DATA_URI}" alt="" aria-hidden="true"/>`;
const LOGO_IMG = `<img src="${CCFAVA_LOGO_DATA_URI}" alt="" aria-hidden="true"/>`;

function cardHtml(card: IdCardData): string {
  const displayName = escapeHtml(card.fullName.trim() || 'Vendor Name');
  const rawName = cardName(card.fullName.trim() || 'Vendor Name');
  const name = escapeHtml(rawName);
  const association = escapeHtml(cardAssociation(card));
  const business = escapeHtml(cardBusinessType(card));
  const expiry = escapeHtml(formatDisplayDate(card.expiryDate) ?? '—');
  const photo = isEmbeddableImage(card.photoUri)
    ? `<img class="photo" src="${escapeHtml(card.photoUri)}" alt="${displayName}"/>`
    : `<div class="photo initials" aria-label="${displayName}">${escapeHtml(getInitials(card.fullName) || '?')}</div>`;
  const qr = card.qrToken
    ? `<div class="qr">${qrSvgMarkup(vendorQrPayload(card.qrToken), `${F.qrSize}mm`, k.qrDark, k.qrLight, ID_CARD_QR_BORDER)}</div>`
    : `<div class="qr qr-placeholder">${escapeHtml(cardQrPlaceholder(card))}</div>`;
  // Reading order (top to bottom) is what the Verifier OCR expects: ID NO, then NAME, association,
  // business type; the issuer and "Cebu City Mayor" end the details, then "Valid Until".
  return `
<section class="card">
  <div class="fade" aria-hidden="true"></div>
  <div class="hero">
    <header class="head">
      <span class="seal">${SEAL_IMG}</span>
      <span class="title">${ID_CARD_TITLE_LINES.map(escapeHtml).join('<br>')}</span>
      <span class="seal seal-right">${LOGO_IMG}</span>
    </header>
    <div class="photo-frame">${photo}</div>
  </div>
  <div class="identity">
    <p class="id">ID NO: <span class="id-value">${escapeHtml(card.vendorId)}</span></p>
    <h1 class="name" style="font-size: ${cardNameSizePt(rawName)}pt">${name}</h1>
    <p class="association">${association}</p>
    <p class="business">${business}</p>
  </div>
  <div class="divider"></div>
  <footer class="foot">
    <div class="meta">
      <span class="issuer">${escapeHtml(ID_CARD_ISSUER)}</span>
      <span class="issuer-title">${escapeHtml(ID_CARD_ISSUER_TITLE)}</span>
      <span class="valid">Valid Until: <span class="valid-date">${expiry}</span></span>
    </div>
    ${qr}
  </footer>
</section>`;
}

function writeInOr(value: string | null, html: (text: string) => string, label: string): string {
  return value ? html(escapeHtml(value)) : `<span class="write-in" role="img" aria-label="${escapeHtml(label)}"></span>`;
}

function cardBackHtml(card: IdCardData): string {
  const contact = cardEmergencyContact(card);
  const terms = cardTerms(card)
    .map((t) => `<li>${escapeHtml(t)}</li>`)
    .join('');
  return `
<section class="card back">
  <div class="ice">
    <p class="ice-label">${escapeHtml(ID_CARD_EMERGENCY_LABEL)}</p>
    ${writeInOr(contact.name, (t) => `<h2 class="ice-name">${t}</h2>`, ID_CARD_WRITE_IN_LABELS.name)}
    ${writeInOr(contact.address, (t) => `<p class="ice-line">${t}</p>`, ID_CARD_WRITE_IN_LABELS.address)}
    ${writeInOr(contact.number, (t) => `<p class="ice-line">${t}</p>`, ID_CARD_WRITE_IN_LABELS.number)}
  </div>
  <div class="terms">
    <h3 class="terms-title">${escapeHtml(ID_CARD_TERMS_TITLE)}</h3>
    <ul>${terms}</ul>
  </div>
  <footer class="sign">
    <span class="sign-office">${escapeHtml(ID_CARD_BACK_SIGNATORY_OFFICE)}</span>
    <em class="sign-office-long">${escapeHtml(ID_CARD_BACK_SIGNATORY_OFFICE_LONG)}</em>
  </footer>
</section>`;
}

/** CSS variable declaring an embeddable image once (whitespace removed), or '' for anything else. */
function imageVar(name: string, uri: string | null | undefined): string {
  return isEmbeddableImage(uri) ? `--${name}: url("${uri.replace(/\s/g, '')}");` : '';
}

/** Dark shadow under white and gold front text (the front photo is pale). */
const FRONT_SHADOW = `text-shadow: ${FRONT_TEXT_SHADOW_MM.x}mm ${FRONT_TEXT_SHADOW_MM.y}mm 0 ${k.textShadow};`;
/** Wide white no-blur glow under the near-black title (Revision 4). */
const TITLE_SHADOW = `text-shadow: ${TITLE_SHADOW_LAYERS_MM.map(([x, y, a]) => `${x}mm ${y}mm 0 ${rgba('#FFFFFF', a)}`).join(', ')};`;
/** Subtle dark shadow under the back's white and gold text (the user's sample). */
const BACK_SHADOW = `text-shadow: ${BACK_TEXT_SHADOW_MM.x}mm ${BACK_TEXT_SHADOW_MM.y}mm 0 ${k.backTextShadow};`;
/**
 * Dark navy tint over the whole background image of the BACK (the same colour and opacity as the
 * on-screen back): a flat gradient layer listed above the image in `background-image`. The front has
 * no full-card tint since Revision 6, only the lower-part fade.
 */
const CARD_TINT = `linear-gradient(${rgba(k.tint, CARD_TINT_OPACITY)}, ${rgba(k.tint, CARD_TINT_OPACITY)})`;
/** CSS percentage of a 0..1 share, rounded so float noise (0.44 * 100) never reaches the CSS. */
const pct = (share: number) => `${Math.round(share * 10000) / 100}%`;
/**
 * Dark navy fade behind the lower part of the front only: the same stops as the on-screen SVG
 * gradient (`FRONT_FADE_STOPS`, relative to the fade box from `F.fadeStart` to the bottom edge).
 */
const FRONT_FADE = `linear-gradient(to bottom, ${FRONT_FADE_STOPS.map((stop) => `${rgba(k.fade, stop.opacity)} ${pct(stop.offset)}`).join(', ')})`;

/** The frame size minus a whole-px inset each side (see `sealInsetPx`), so the seal centres in its ring. */
// The face is printed with `zoom: PRINT_CARD_SCALE`, so the inset is whole px after the zoom.
/** Three title lines, vertically centred in the header (no transform: printers rasterize it). */
const TITLE_TOP_MM = Number(((F.headerHeight - 3 * ptToMm(F.titlePt) * F.titleLineHeight) / 2).toFixed(4));
const SEAL_INNER = `calc(${F.sealSize}mm - ${((2 * sealInsetPx(CSS_PX_PER_MM * PRINT_CARD_SCALE)) / PRINT_CARD_SCALE).toFixed(4)}px)`;
const PHOTO_INNER = F.photoSize - 2 * F.photoBorder;
/** mm, rounded for readable CSS. */
const mm = (value: number) => `${Math.round(value * 100) / 100}mm`;

/** `#RRGGBB` plus alpha as CSS `rgba()`. */
function rgba(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export function buildIdCardsHtml(
  cards: readonly IdCardData[],
  title = 'CityPass Vendor ID',
  { frontBackgroundUri, backBackgroundUri }: IdCardHtmlOptions = {},
): string {
  // Each background is declared once in the stylesheet, so a batch embeds it once, not per card.
  const front = imageVar('card-front', frontBackgroundUri);
  const back = imageVar('card-back', backBackgroundUri);
  const rootVars = front || back ? `:root { ${[front, back].filter(Boolean).join(' ')} }` : '';
  const cover = 'background-size: cover; background-position: top center; background-repeat: no-repeat;';
  // The back's tint layer sits above the image; it is only drawn over an official background. The
  // front has no tint (Revision 6): its upper part shows the official image as is.
  const frontImage = front ? `background-image: var(--card-front); ${cover}` : 'background-image: none;';
  const backImage = back ? `background-image: ${CARD_TINT}, var(--card-back); ${cover}` : 'background-image: none;';
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${escapeHtml(title)}</title>
<style>
  ${rootVars}
  @page { size: ${PRINT_CARD_WIDTH_MM}mm ${PRINT_CARD_HEIGHT_MM}mm; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { background: ${c.surfaceContainerLowest}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: ${Fonts.printSans}; color: ${k.text}; }
  .card { width: ${mm(CARD_WIDTH_MM)}; height: ${mm(CARD_HEIGHT_MM)}; zoom: ${PRINT_CARD_SCALE.toFixed(6)}; position: relative; overflow: hidden; display: flex; flex-direction: column; -webkit-print-color-adjust: exact; print-color-adjust: exact; background-color: ${k.frontBase}; ${frontImage} color: ${k.text}; padding: ${F.padTop}mm ${F.padX}mm ${F.padBottom}mm; font-synthesis: style; }
  .card > * { position: relative; }
  .card > .fade { position: absolute; top: ${pct(F.fadeStart)}; right: 0; bottom: 0; left: 0; background-image: ${FRONT_FADE}; }
  .page { width: ${mm(PRINT_CARD_WIDTH_MM)}; height: ${mm(PRINT_CARD_HEIGHT_MM)}; overflow: hidden; background: ${c.surfaceContainerLowest}; page-break-inside: avoid; break-inside: avoid; page-break-after: always; break-after: page; }
  .page:last-child { page-break-after: auto; break-after: auto; }
  .hero { display: flex; flex-direction: column; align-items: center; gap: ${F.heroGap}mm; flex-shrink: 0; }
  .head { position: relative; display: flex; align-items: center; justify-content: space-between; align-self: stretch; height: ${F.headerHeight}mm; }
  .seal { position: relative; top: ${F.sealDrop}mm; width: ${F.sealSize}mm; height: ${F.sealSize}mm; margin-left: -${F.sealShiftLeft}mm; flex-shrink: 0; display: flex; align-items: center; justify-content: center; padding: ${F.sealPadding}mm; border-radius: 50%; border: ${F.sealRing}mm solid ${k.ring}; background: ${k.seal}; }
  .seal img { display: block; flex-shrink: 0; width: ${SEAL_INNER}; height: ${SEAL_INNER}; object-fit: contain; }
  .seal-right { margin-left: 0; margin-right: -${F.sealShiftLeft}mm; }
  .title { position: absolute; left: 0; right: 0; top: ${TITLE_TOP_MM}mm; font-family: ${Fonts.printDisplayExtraBold}; font-weight: 800; font-size: ${F.titlePt}pt; line-height: ${F.titleLineHeight}; text-align: center; color: ${k.title}; ${TITLE_SHADOW} }
  .photo-frame { width: ${F.photoSize}mm; height: ${F.photoSize}mm; flex-shrink: 0; border: ${F.photoBorder}mm solid ${k.accent}; border-radius: ${F.photoRadius}mm; background: ${k.seal}; overflow: hidden; }
  .photo { display: block; width: 100%; height: 100%; object-fit: cover; }
  .initials { display: flex; align-items: center; justify-content: center; background: ${c.surfaceContainer}; color: ${c.primary}; font-family: ${Fonts.printDisplay}; font-weight: 700; font-size: ${mm(PHOTO_INNER * F.initialsScale)}; }
  .identity { display: flex; flex-direction: column; align-items: center; text-align: center; gap: ${F.identityGap}mm; margin-top: ${F.identityTop}mm; min-width: 0; flex-shrink: 0; }
  .id { font-family: ${Fonts.printMono}; font-size: ${F.idPt}pt; line-height: ${F.detailLineHeight}; letter-spacing: ${F.idLetterSpacingPt}pt; white-space: nowrap; color: ${k.text}; ${FRONT_SHADOW} }
  .id-value { font-family: ${Fonts.printMonoBold}; font-weight: 700; }
  .name { align-self: stretch; font-family: ${Fonts.printDisplay}; font-weight: 700; line-height: ${F.nameLineHeight}; color: ${k.text}; overflow-wrap: anywhere; ${FRONT_SHADOW} }
  .association { font-family: ${Fonts.printSansSemiBold}; font-weight: 600; font-size: ${F.associationPt}pt; line-height: ${F.detailLineHeight}; color: ${k.text}; overflow-wrap: anywhere; ${FRONT_SHADOW} }
  .business { font-family: ${Fonts.printSansSemiBold}; font-weight: 600; font-size: ${F.businessPt}pt; line-height: ${F.detailLineHeight}; color: ${k.accent}; overflow-wrap: anywhere; ${FRONT_SHADOW} }
  .divider { height: ${F.dividerHeight}mm; margin-top: ${F.dividerTop}mm; background: ${k.divider}; flex-shrink: 0; }
  .foot { margin-top: auto; display: flex; align-items: flex-end; justify-content: space-between; gap: ${F.footerGap}mm; padding-top: ${F.footerTop}mm; }
  .meta { display: flex; flex-direction: column; min-width: 0; padding-bottom: ${F.qrBottom + F.metaBottom}mm; }
  .issuer { white-space: nowrap; font-family: ${Fonts.printSansBold}; font-weight: 700; font-size: ${F.issuerPt}pt; line-height: ${F.footerLineHeight}; color: ${k.accent}; ${FRONT_SHADOW} }
  .issuer-title { font-family: ${Fonts.printSansSemiBold}; font-weight: 600; font-size: ${F.issuerTitlePt}pt; line-height: ${F.footerLineHeight}; color: ${k.text}; ${FRONT_SHADOW} }
  .valid { margin-top: ${F.validTop}mm; font-family: ${Fonts.printMono}; font-size: ${F.validPt}pt; line-height: ${F.footerLineHeight}; white-space: nowrap; color: ${k.text}; ${FRONT_SHADOW} }
  .valid-date { font-family: ${Fonts.printMonoBold}; font-weight: 700; }
  .qr { flex-shrink: 0; margin-bottom: ${F.qrBottom}mm; padding: ${F.qrTilePadding}mm; border-radius: ${F.qrTileRadius}mm; background: ${k.qrTile}; }
  .qr svg { display: block; }
  .qr-placeholder { width: ${mm(F.qrSize + 2 * F.qrTilePadding)}; height: ${mm(F.qrSize + 2 * F.qrTilePadding)}; display: flex; align-items: center; justify-content: center; text-align: center; font-size: ${F.qrPlaceholderPt}pt; line-height: 1.25; color: ${k.qrPlaceholderText}; }
  .back { align-items: center; text-align: center; padding: ${B.padTop}mm ${B.padX}mm ${B.padBottom}mm; gap: ${B.sectionGap}mm; background-color: ${k.backBase}; ${backImage} color: ${k.text}; font-family: ${Fonts.printCard}; }
  .back > * { ${BACK_SHADOW} }
  .ice { display: flex; flex-direction: column; align-items: center; gap: ${B.iceGap}mm; width: 100%; min-width: 0; }
  .ice-label { max-width: ${B.iceLabelWidthPct}%; font-family: ${Fonts.printCard}; font-weight: 400; font-size: ${B.iceLabelPt}pt; line-height: ${B.bodyLineHeight}; color: ${k.text}; }
  .ice-name { margin-top: ${B.iceGap}mm; font-family: ${Fonts.printCardBold}; font-weight: 700; font-size: ${B.iceNamePt}pt; line-height: ${B.iceNameLineHeight}; color: ${k.text}; overflow-wrap: anywhere; }
  .ice-line { font-family: ${Fonts.printCard}; font-weight: 400; font-size: ${B.iceLinePt}pt; line-height: ${B.bodyLineHeight}; color: ${k.text}; overflow-wrap: anywhere; }
  .write-in { display: block; width: ${B.writeInWidthPct}%; height: ${B.writeInHeight}mm; border-bottom: ${B.writeInStroke}mm solid ${k.writeInLine}; box-shadow: 0 ${BACK_TEXT_SHADOW_MM.y}mm 0 ${k.backTextShadow}; }
  .terms { display: flex; flex-direction: column; align-items: center; gap: ${B.termsGap}mm; width: 100%; min-width: 0; }
  .terms-title { font-family: ${Fonts.printCardSemiBold}; font-weight: 600; font-size: ${B.termsTitlePt}pt; line-height: ${B.titleLineHeight}; color: ${k.accent}; }
  .terms ul { list-style: disc; padding-left: ${B.bulletIndent}mm; text-align: left; display: flex; flex-direction: column; gap: ${B.bulletsGap}mm; }
  .terms li { font-family: ${Fonts.printCard}; font-weight: 400; font-size: ${B.bulletPt}pt; line-height: ${B.bulletLineHeight}; color: ${k.text}; overflow-wrap: anywhere; }
  .terms li::marker { color: ${k.text}; }
  .sign { margin-top: auto; display: flex; flex-direction: column; align-items: center; }
  .sign-office { font-family: ${Fonts.printCardSemiBold}; font-weight: 600; font-size: ${B.signOfficePt}pt; line-height: ${B.bodyLineHeight}; color: ${k.text}; }
  .sign-office-long { font-family: ${Fonts.printCardItalic}; font-style: italic; font-weight: 400; font-size: ${B.signOfficeLongPt}pt; line-height: ${B.bodyLineHeight}; color: ${k.text}; }
</style></head>
<body>${cards.map((card) => `<div class="page">${cardHtml(card)}\n</div>\n<div class="page">${cardBackHtml(card)}\n</div>`).join('\n')}
</body></html>`;
}
