/**
 * One table of 100 x 150 mm portrait ID card dimensions (id-card-4x6, Revision 2), shared by the printed card (`id-card-html.ts`,
 * emitted as `mm` / `pt`) and the on-screen card (`IdCard`, `IdCardBack`, scaled to px), so the
 * preview and the print match at any card width.
 *
 * Lengths are in mm, font sizes in pt, line heights are multipliers of the font size.
 * On screen: `px = mm * cardScale(widthPx)`, and a pt size is first converted to mm (`ptToMm`).
 */

/**
 * The face in design mm. The layout below was drawn for a CR80 card (54 x 85.6 mm); the face is
 * widened to the 2:3 shape of a 100 x 150 mm card (id-card-4x6) so every block keeps its height and
 * position, then printed scaled up to 100 x 150 mm (`PRINT_CARD_SCALE`).
 */
export const CARD_HEIGHT_MM = 85.6;
/** Width / height of a face: 2:3 portrait (100 x 150 mm). */
export const CARD_ASPECT_RATIO = 4 / 6;
export const CARD_WIDTH_MM = CARD_HEIGHT_MM * CARD_ASPECT_RATIO;

/** The printed face (and page): 100 x 150 mm portrait (Revision 2; was 4 x 6 in). */
export const PRINT_CARD_WIDTH_MM = 100;
export const PRINT_CARD_HEIGHT_MM = 150;
/** Print size / design size: the CSS `zoom` that makes a design face exactly 100 x 150 mm. */
export const PRINT_CARD_SCALE = PRINT_CARD_HEIGHT_MM / CARD_HEIGHT_MM;

/** 1 pt = 1/72 in = 0.3528 mm. */
export const PT_TO_MM = 0.3528;

/** On-screen card width used before the first layout measurement. */
export const DEFAULT_CARD_WIDTH_PX = 360;

/** On-screen px per card mm for a card `widthPx` wide (`CARD_WIDTH_MM` maps to `widthPx`). */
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
 * Soft white glow around the near-black front title, printed to match the on-screen glow
 * (`TITLE_SHADOW_PX` plus the web layers in `IdCard/styles.ts`). Print has no blur (see
 * FRONT_TEXT_SHADOW_MM), so the glow is approximated by dense rings of faint no-blur white layers,
 * even on every side and fading outward, which blend into a smooth halo instead of a hard outline
 * (Revision 6; Revision 4 read as 3D text, Revision 5 as a jagged outline).
 * Each entry is [x mm, y mm, white opacity].
 */
export const TITLE_SHADOW_LAYERS_MM: readonly (readonly [number, number, number])[] = (() => {
  const round = (v: number) => Math.round(v * 1000) / 1000 + 0;
  const layers: [number, number, number][] = [];
  const RINGS = 6;
  const STEPS = 16;
  for (let ring = 1; ring <= RINGS; ring += 1) {
    const r = ring * 0.06;
    const opacity = round(0.2 * (1 - (ring - 1) / RINGS));
    for (let step = 0; step < STEPS; step += 1) {
      const rad = (step * 2 * Math.PI) / STEPS;
      layers.push([round(r * Math.cos(rad)), round(r * Math.sin(rad)), opacity]);
    }
  }
  return layers;
})();
/** The soft wide white glow under the title on screen, in px. */
export const TITLE_SHADOW_PX = { offset: { width: 0, height: 1 }, radius: 8 } as const;

/**
 * Front face (mm / pt): the pre-feature layout that scans in the Verifier. Top to bottom: seal +
 * title, the centred gold-framed photo, then full-width centred ID NO, NAME, association and
 * business type, a divider, and the footer (issuer, "Cebu City Mayor", Valid Until) beside the QR.
 */
export const IdCardFrontLayout = {
  padX: 3,
  /** Revision 2: 3 -> 2 mm; Revision 3: 1.5 mm, room for the larger logo and the lower details. */
  padTop: 1.5,
  /** Bottom padding: 3 -> 2.5 mm (Revision 5) -> 2 mm (Revision 6) -> 1.5 mm (Revision 8). */
  padBottom: 1.5,
  /**
   * Header (Revision 13, Mayor's request): the Cebu City Seal on the left, the CCFAVA name centred,
   * the CCFAVA logo on the right. Both logos share this size, ring and padding.
   * Logo size: 8 -> 9.5 mm (Revision 2) -> 10.5 mm (Revision 3) -> 11.5 mm (Revision 5) -> 15 mm
   * (Revision 11, one logo) -> 12 mm (Revision 13, two logos) -> 11.5 mm (Revision 14, room for a larger title) -> 10.5 mm (Revision 16).
   */
  sealSize: 10.5,
  /** Revision 13: the header keeps the 15 mm height it had with one logo, so the photo and details stay put. */
  headerHeight: 15,
  sealRing: 0.4,
  /** Revision 11: the logo sits 2 mm further out (into the side padding); Revision 13: both logos, mirrored. */
  sealShiftLeft: 2.5,
  /** Vertical offset of both logos from the header centre (+ lower, - higher). Revision 14: 1 mm lower; Revision 16: 0.25 mm lower; Revision 17: 0.75 mm higher. */
  sealDrop: -0.75,
  sealPadding: 0,
  /**
   * Revision 11: 6.5 -> 8 pt; Revision 13: 6 pt; Revision 14: 7 pt; Revision 15: 7.25 pt (7.5 pt ran under the logo on screen). The title is
   * absolutely centred on the card (three fixed lines), and OF AMBULANT VENDORS spans the whole
   * space between the two logos (zero gap, as requested; ~4.41 mm per pt measured in print).
   */
  titlePt: 7.25,
  /** Revision 11: 1.2 -> 1.05. */
  titleLineHeight: 1.05,
  /** Space between the header and the photo (Revision 5: 1.5 -> 2 mm; Revision 7: 1.25 mm, photo back up a little; Revision 12: 0, the photo sits right under the logo). */
  heroGap: 0,
  /** Gold-framed photo, centred: outer size including the border. */
  /** Revision 11: 24 -> 21 mm; Revision 12: 23 mm, paid for by heroGap and identityTop so the header and details stay put. */
  photoSize: 23,
  photoBorder: 0.8,
  photoRadius: 2.2,
  /** Space between the photo and the ID NO line (Revision 2: 2.8 -> 4 mm, the details sit lower). */
  /** Revision 11: 4 -> 3.5 mm; Revision 12: 2.75 mm (the photo grew 2 mm). */
  identityTop: 2.75,
  /** Space between ID NO, NAME, association and business type (Revision 6: 0.33 mm; Revision 8: 0.7 mm, a little more room). */
  identityGap: 0.7,
  idPt: 5.5,
  idLetterSpacingPt: 0.4,
  nameLineHeight: 1.15,
  associationPt: 6,
  businessPt: 6,
  detailLineHeight: 1.25,
  /** Divider between the identity block and the footer. */
  /** The white line under the business type: 1 -> 2 mm (Revision 6) -> 2.75 mm (Revision 7) -> 2.5 mm (Revision 8; the line still sits lower, the identity gaps grew). */
  dividerTop: 2.5,
  dividerHeight: 0.2,
  /** Footer: issuer, title and Valid Until on the left, the QR tile on the right. */
  /** Revision 8: 1 -> 0.6 mm, room for the larger identity gaps. */
  footerTop: 0.6,
  footerGap: 2,
  issuerPt: 5,
  /** "Cebu City Mayor" (Revision 2: 4.5 -> 5.5 pt). */
  issuerTitlePt: 5.5,
  footerLineHeight: 1.2,
  validTop: 1.2,
  /** Revision 9: the QR tile sits 0.8 mm higher (space under it). */
  qrBottom: 0.8,
  /** Gap between the QR tile's bottom edge and the footer text's bottom (Revision 9: 1.5 mm; Revision 10: 0, Valid Until aligned with the QR tile's bottom). */
  metaBottom: 0,
  validPt: 5,
  qrSize: 16,
  /** White around the QR (plus its 1-module quiet zone): 1 -> 0.6 mm (Revision 9, a tighter tile). */
  qrTilePadding: 0.6,
  qrTileRadius: 1.5,
  qrPlaceholderPt: 4.5,
  /** Photo-box initials size as a share of the inner photo size (same as `InitialsAvatar`). */
  initialsScale: 0.36,
  /**
   * Dark navy fade (`IdCardColors.fade`) behind the lower part of the front only (Revision 6: no
   * full-card tint, so the seal, title and photo show the official background undarkened). Fully
   * transparent above `fadeStart` (near the photo's lower edge, ~44% of the card height), a
   * short ramp to `fadeRampOpacity` at `fadeRampEnd` (just above the ID NO line, ~48%), then on to
   * `fadeOpacity` at the bottom edge, so the details, footer and QR sit on a dark background.
   */
  fadeStart: 0.445,
  fadeRampEnd: 0.488,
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
  signOfficePt: 5.5,
  signOfficeLongPt: 5,
  titleLineHeight: 1.2,
} as const;
