/**
 * One table of CR80 portrait ID card dimensions, shared by the printed card (`id-card-html.ts`,
 * emitted as `mm` / `pt`) and the on-screen card (`IdCard`, `IdCardBack`, scaled to px), so the
 * preview and the print match at any card width.
 *
 * Lengths are in mm, font sizes in pt, line heights are multipliers of the font size.
 * On screen: `px = mm * cardScale(widthPx)`, and a pt size is first converted to mm (`ptToMm`).
 */

export const CARD_WIDTH_MM = 54;
export const CARD_HEIGHT_MM = 85.6;
/** Width / height of a face (CR80 portrait). */
export const CARD_ASPECT_RATIO = CARD_WIDTH_MM / CARD_HEIGHT_MM;

/** 1 pt = 1/72 in = 0.3528 mm. */
export const PT_TO_MM = 0.3528;

/** On-screen card width used before the first layout measurement. */
export const DEFAULT_CARD_WIDTH_PX = 360;

/** On-screen px per card mm for a card `widthPx` wide (54 mm maps to `widthPx`). */
export function cardScale(widthPx: number): number {
  return widthPx / CARD_WIDTH_MM;
}

/** CSS px per mm (96 px per inch), for the printed card. */
export const CSS_PX_PER_MM = 96 / 25.4;

/**
 * Px between the seal frame's outer edge and the seal image (ring plus padding), for a card
 * `pxPerMm` px per mm. Rounded to a whole px: browsers pixel-snap the ring and the image
 * separately, so the image only stays centred in its ring when this inset is a whole number
 * (a fractional inset left the seal up to 0.5 px off-centre). The frame size itself is unchanged.
 */
export function sealInsetPx(pxPerMm: number): number {
  return Math.round((IdCardFrontLayout.sealRing + IdCardFrontLayout.sealPadding) * pxPerMm);
}

/** A pt font size in mm. */
export function ptToMm(pt: number): number {
  return pt * PT_TO_MM;
}

/** NAME size (pt) when it fits: the pre-feature printed card's 10 pt. */
export const NAME_MAX_PT = 10;
/** Smallest NAME size (pt). A name that needs less wraps at this size instead. */
export const NAME_MIN_PT = 6;
/** Share of the card's text width a name line may fill (screen card border, rounding, kerning). */
const NAME_FIT_SAFETY = 0.97;
/**
 * Advance width (em) of each upper-case name character: the widest of the bold faces the name
 * renders in (Wix Madefor Display on screen and in web print; Helvetica Neue, Helvetica or Arial
 * where print falls back), so the fit holds in every one of them.
 */
const NAME_GLYPH_EM: Readonly<Record<string, number>> = Object.fromEntries(
  (
    [
      ['\u2060', 0], [" \u00A0.,'", 0.28], ['I', 0.3], ['-', 0.41], ['1', 0.56], ['2', 0.6], ['7', 0.61], ['5FL', 0.62],
      ['3', 0.63], ['69', 0.64], ['8TZ', 0.65], ['0', 0.66], ['4EPÉ', 0.67], ['J', 0.68], ['S', 0.7],
      ['Y', 0.72], ['BRX', 0.73], ['K', 0.74], ['U', 0.75], ['CDHNVÑ', 0.76], ['A', 0.78], ['G', 0.81],
      ['OQ', 0.87], ['M', 0.92], ['W', 1.08],
    ] as const
  ).flatMap(([chars, em]) => [...chars].map((ch) => [ch, em] as const)),
);
/** Any other character (accented letters, symbols): as wide as an M. */
const NAME_GLYPH_EM_DEFAULT = 0.92;

function nameWidthEm(text: string): number {
  let em = 0;
  for (const ch of text) em += NAME_GLYPH_EM[ch] ?? NAME_GLYPH_EM_DEFAULT;
  return em;
}

/**
 * Width (em) of the wider line when `name` is split into at most 2 lines at a space, split evenly.
 * A no-break space (`cardName`) never splits.
 */
export function nameTwoLineWidthEm(name: string): number {
  const words = name.trim().toUpperCase().split(/ +/).filter(Boolean);
  let best = nameWidthEm(words.join(' '));
  for (let i = 1; i < words.length; i += 1) {
    best = Math.min(best, Math.max(nameWidthEm(words.slice(0, i).join(' ')), nameWidthEm(words.slice(i).join(' '))));
  }
  return best;
}

/** Width (mm) the NAME wraps in: the full card width inside the side padding. */
export function nameWidthMm(): number {
  return CARD_WIDTH_MM - 2 * IdCardFrontLayout.padX;
}

/**
 * The front NAME font size (pt), the same for the printed and the on-screen card: NAME_MAX_PT,
 * made smaller (in 0.25 pt steps, not below NAME_MIN_PT) only when the name's even 2-line split
 * does not fit the card width. A name on 3 lines can lose the NAME in the Verifier OCR
 * (`MAX_NAME_LINES = 2`).
 */
export function cardNameSizePt(name: string): number {
  const lineEm = nameTwoLineWidthEm(name);
  if (lineEm === 0) return NAME_MAX_PT;
  const fitPt = Math.floor(((nameWidthMm() * NAME_FIT_SAFETY) / (ptToMm(1) * lineEm)) * 4) / 4;
  return Math.max(NAME_MIN_PT, Math.min(NAME_MAX_PT, fitPt));
}

/**
 * Opacity of the dark navy tint (`IdCardColors.tint`) laid over the whole official BACK background,
 * on screen and in print, so the white and gold text reads clearly (also for the Verifier camera
 * OCR) while the photo band stays recognisable. Raised from 0.35 to 0.5 in Revision 5. Since
 * Revision 6 the front has no full-card tint: only its lower part is darkened, by the fade
 * (`IdCardFrontLayout.fade*`). See the feature plan, Revisions 3, 5 and 6, for the measured contrast.
 */
export const CARD_TINT_OPACITY = 0.5;

/**
 * Dark text shadow under every white or gold front text (print: CSS lengths in mm). Printed shadows
 * have no blur: Apple's PDF engine (Preview, Mac printing) draws a blurred one as a dark box.
 */
export const FRONT_TEXT_SHADOW_MM = { x: 0.1, y: 0.15 } as const;
/** The soft shadow on screen, in px (React Native `textShadow*`). */
export const FRONT_TEXT_SHADOW_PX = { offset: { width: 0, height: 1 }, radius: 3 } as const;
/** Subtle dark shadow under the white and gold back text (print, mm), like the user's sample. */
export const BACK_TEXT_SHADOW_MM = { x: 0.1, y: 0.1 } as const;
/** The soft back shadow on screen, in px. */
export const BACK_TEXT_SHADOW_PX = { offset: { width: 0, height: 1 }, radius: 2 } as const;

/**
 * Front face (mm / pt): the pre-feature layout that scans in the Verifier. Top to bottom: seal +
 * title, the centred gold-framed photo, then full-width centred ID NO, NAME, association and
 * business type, a divider, and the footer (issuer, "Cebu City Mayor", Valid Until) beside the QR.
 */
export const IdCardFrontLayout = {
  padX: 3,
  padTop: 3,
  padBottom: 3,
  /** Header: the seal (outer size, ring and inner padding) and the title beside it. */
  sealSize: 8,
  sealRing: 0.4,
  sealPadding: 0.3,
  headerGap: 2,
  titlePt: 6.5,
  titleLineHeight: 1.2,
  /** Space between the header and the photo. */
  heroGap: 2.5,
  /** Gold-framed photo, centred: outer size including the border. */
  photoSize: 24,
  photoBorder: 0.8,
  photoRadius: 2.2,
  /** Space between the photo and the ID NO line. */
  identityTop: 2.8,
  /** Space between the identity lines. */
  identityGap: 0.5,
  idPt: 5.5,
  idLetterSpacingPt: 0.4,
  nameLineHeight: 1.15,
  associationPt: 6,
  businessPt: 6,
  detailLineHeight: 1.25,
  /** Divider between the identity block and the footer. */
  dividerTop: 2,
  dividerHeight: 0.2,
  /** Footer: issuer, title and Valid Until on the left, the QR tile on the right. */
  footerTop: 2,
  footerGap: 2,
  issuerPt: 5,
  issuerTitlePt: 4.5,
  footerLineHeight: 1.2,
  validTop: 1.2,
  validPt: 5,
  qrSize: 16,
  qrTilePadding: 1,
  qrTileRadius: 1.5,
  qrPlaceholderPt: 4.5,
  /** Photo-box initials size as a share of the inner photo size (same as `InitialsAvatar`). */
  initialsScale: 0.36,
  /**
   * Dark navy fade (`IdCardColors.fade`) behind the lower part of the front only (Revision 6: no
   * full-card tint, so the seal, title and photo show the official background undarkened). Fully
   * transparent above `fadeStart` (just above the photo's lower edge, ~44% of the card height), a
   * short ramp to `fadeRampOpacity` at `fadeRampEnd` (just above the ID NO line, ~47.5%), then on to
   * `fadeOpacity` at the bottom edge, so the details, footer and QR sit on a dark background.
   */
  fadeStart: 0.44,
  fadeRampEnd: 0.47,
  fadeRampOpacity: 0.6,
  fadeOpacity: 0.7,
} as const;

/** One colour stop of the front fade, relative to the fade box (`fadeStart` to the bottom edge). */
export type FadeStop = { readonly offset: number; readonly opacity: number };

/**
 * The front fade's stops, shared by the on-screen SVG gradient and the printed CSS gradient. The fade
 * box spans `fadeStart` to the bottom edge, so the ramp end is re-expressed relative to that box.
 */
export const FRONT_FADE_STOPS: readonly FadeStop[] = [
  { offset: 0, opacity: 0 },
  {
    offset: Math.round(((IdCardFrontLayout.fadeRampEnd - IdCardFrontLayout.fadeStart) / (1 - IdCardFrontLayout.fadeStart)) * 10000) / 10000,
    opacity: IdCardFrontLayout.fadeRampOpacity,
  },
  { offset: 1, opacity: IdCardFrontLayout.fadeOpacity },
];

/**
 * Back face (mm / pt), styled like the user's sample: Poppins, white text with a subtle dark
 * shadow, gold headings. The emergency block sits over the photo band (top ~30%), the terms and
 * the signatory on the flat light blue.
 */
export const IdCardBackLayout = {
  padX: 3.5,
  padTop: 5,
  padBottom: 3.5,
  /** Space between the emergency block, the terms and the signatory. */
  sectionGap: 3,
  iceGap: 0.6,
  iceLabelPt: 7.5,
  /** The label's width (% of the text width), so it wraps to 2 lines like the sample. */
  iceLabelWidthPct: 85,
  iceNamePt: 10,
  iceNameLineHeight: 1.15,
  iceLinePt: 5.5,
  bodyLineHeight: 1.3,
  /** Write-in lines (blank emergency contact). */
  writeInWidthPct: 70,
  writeInHeight: 4,
  writeInStroke: 0.25,
  termsGap: 1.6,
  termsTitlePt: 9,
  /** Generous space between the bullets, like the sample. */
  bulletsGap: 2.2,
  bulletIndent: 3,
  bulletPt: 5.3,
  bulletLineHeight: 1.35,
  signNamePt: 7.5,
  signOfficePt: 5.5,
  signOfficeLongPt: 5,
  titleLineHeight: 1.2,
} as const;
