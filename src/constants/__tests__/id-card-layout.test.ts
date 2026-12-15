import {
  CARD_ASPECT_RATIO,
  CARD_HEIGHT_MM,
  CARD_WIDTH_MM,
  cardNameSizePt,
  cardScale,
  IdCardBackLayout as B,
  IdCardFrontLayout as F,
  NAME_MAX_PT,
  NAME_MIN_PT,
  nameWidthMm,
  PRINT_CARD_HEIGHT_MM,
  PRINT_CARD_SCALE,
  PRINT_CARD_WIDTH_MM,
  ptToMm,
  CSS_PX_PER_MM,
  sealInsetPx,
} from '@/constants/id-card-layout';
import { cardName } from '@/utils/id-card-html';

/**
 * Real bold advance widths (em, measured in Chrome): Wix Madefor Display (screen and web print) and
 * Helvetica Neue (the print fallback). Independent of the table inside `cardNameSizePt`.
 */
const FONT_EM: Record<string, Record<string, number>> = {
  wix: { A: 0.771, B: 0.675, C: 0.752, D: 0.755, E: 0.619, F: 0.592, G: 0.81, H: 0.753, I: 0.277, J: 0.676, K: 0.738, L: 0.576, M: 0.917, N: 0.758, O: 0.864, P: 0.657, Q: 0.864, R: 0.708, S: 0.699, T: 0.648, U: 0.74, V: 0.759, W: 1.072, X: 0.723, Y: 0.711, Z: 0.644, ' ': 0.195, '.': 0.262, ',': 0.262, '-': 0.336 },
  helveticaNeue: { A: 0.685, B: 0.704, C: 0.741, D: 0.741, E: 0.648, F: 0.593, G: 0.759, H: 0.741, I: 0.295, J: 0.556, K: 0.722, L: 0.593, M: 0.907, N: 0.741, O: 0.778, P: 0.667, Q: 0.778, R: 0.722, S: 0.649, T: 0.611, U: 0.741, V: 0.63, W: 0.944, X: 0.667, Y: 0.667, Z: 0.648, ' ': 0.278, '.': 0.278, ',': 0.278, '-': 0.407 },
};

/** Lines a browser makes when it wraps `name` at spaces in `widthMm` (greedy, like CSS). */
function wrappedLines(name: string, pt: number, widths: Record<string, number>, widthMm: number): number {
  const em = (text: string) => [...text].reduce((sum, ch) => sum + widths[ch], 0);
  const maxEm = widthMm / ptToMm(pt);
  let lines = 1;
  let line = '';
  for (const word of name.replace(/\u2060/g, '').split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && em(next) > maxEm) {
      lines += 1;
      line = word;
    } else line = next;
  }
  return lines;
}

/** Long real vendor names (21-30 characters), incl. those that once wrapped to 3 lines (QA Bug 1). */
const LONG_NAMES = [
  'MARIA VICTORIA F. GALLARDO OSM', 'JENALYN OMALSA BOAYABAN', 'RANDOLF OMALSA DINI-AY', 'ABAD, MARCIA CZARINA LABAJO',
  'CABRERA, CLEOFE LARUMBE', 'CORTEZ, WILMA LARUMBE', 'DUHILING, ROMANA DEMECILLO', 'EMPIALES, ROSENA LANGUIDO',
  'LANDONG, MELANIE CAPUYAN', 'LANGUIDO, ELENA CHAVEZ', 'LIM, TRANQUILINA ABARRI', 'MAGDADARO, EDILBERTA LAPINA',
  'MANCERA, NARISA TRAYA', 'MUTT DONAIRE CABILING', 'NARBASO, MARGARITA R.', 'OCHEA, MARIA GRACILLA',
  'PADRIGA, EVELYN REYES', 'PEREZ, BERNABE FUENTES', 'PUGOY, MARIA TERESA', 'RANIEL LORENZ S. PEREZ',
  'TABAR, MARIA JANET LIM', 'TAPDASAN, DANTE UNABIA', 'TUMULAK, PILAR CABAJAR', 'VILLEJO, CRISTINA ABELLA',
  'YAM-ID, JULIETA ANGA', 'ZAPANTA, JENIFER COMA', 'ZAPANTA, YVONNE PEARL COMA', 'ALONZO, ESPERANZA PERERA',
  'AMORA, CONSOLACION ABADIANO', 'MARIA CONCEPCION SALVADOR',
];

describe('id-card-layout', () => {
  it('is a 100 x 150 mm portrait face (id-card-4x6): the CR80 design height, widened to 2:3', () => {
    expect(CARD_HEIGHT_MM).toBe(85.6);
    expect(CARD_ASPECT_RATIO).toBeCloseTo(4 / 6, 10);
    expect(CARD_WIDTH_MM).toBeCloseTo(85.6 * (2 / 3), 10);
    expect(PRINT_CARD_WIDTH_MM).toBeCloseTo(100, 10);
    expect(PRINT_CARD_HEIGHT_MM).toBeCloseTo(150, 10);
    // The printed face is the design face scaled up uniformly, to exactly 100 x 150 mm.
    expect(CARD_WIDTH_MM * PRINT_CARD_SCALE).toBeCloseTo(100, 10);
    expect(CARD_HEIGHT_MM * PRINT_CARD_SCALE).toBeCloseTo(150, 10);
  });

  it('maps the card width in mm to the card width in px (cardScale) and pt to mm', () => {
    for (const width of [280, 360, 420]) {
      expect(cardScale(width) * CARD_WIDTH_MM).toBeCloseTo(width, 10);
    }
    expect(cardScale(CARD_WIDTH_MM * 5)).toBeCloseTo(5, 10);
    expect(ptToMm(10)).toBeCloseTo(3.528, 10);
  });

  it('prints the name at the pre-feature 10 pt when it fits 2 lines of the full card width', () => {
    expect(NAME_MAX_PT).toBe(10);
    expect(nameWidthMm()).toBe(CARD_WIDTH_MM - 2 * F.padX);
    for (const name of ['ALPHA', 'ANA CRUZ', '  ANA CRUZ  ', 'ALPHA TESTVENDOR', 'CONSOLACION ABADIANO JR.']) {
      expect(cardNameSizePt(cardName(name))).toBe(NAME_MAX_PT);
    }
  });

  it('fits every long real name (up to 30 characters) on at most 2 lines, at 6 pt or more, in the screen and print fonts', () => {
    for (const name of LONG_NAMES) {
      expect(name.length).toBeLessThanOrEqual(30);
      const shown = cardName(name);
      const pt = cardNameSizePt(shown);
      expect(pt).toBeGreaterThanOrEqual(NAME_MIN_PT);
      for (const widths of Object.values(FONT_EM)) {
        expect({ name, lines: wrappedLines(shown, pt, widths, nameWidthMm()) <= 2 }).toEqual({ name, lines: true });
      }
    }
    // The two names the user checks print at full size.
    expect(cardNameSizePt(cardName('AMORA, CONSOLACION ABADIANO'))).toBe(NAME_MAX_PT);
    expect(cardNameSizePt(cardName('RANDOLF OMALSA DINI-AY'))).toBe(NAME_MAX_PT);
  });

  it('shrinks only an extreme name, and never below NAME_MIN_PT (6 pt)', () => {
    expect(NAME_MIN_PT).toBe(6);
    const extreme = 'WWWWW MMMMMMM WWWWW MMMMMMMMMM';
    const pt = cardNameSizePt(extreme);
    expect(pt).toBeLessThan(NAME_MAX_PT);
    expect(pt).toBeGreaterThanOrEqual(NAME_MIN_PT);
    for (const widths of Object.values(FONT_EM)) expect(wrappedLines(extreme, pt, widths, nameWidthMm())).toBe(2);
    expect(cardNameSizePt('W'.repeat(60))).toBe(NAME_MIN_PT);
  });

  it('keeps the pre-feature front proportions and fits the stack in the CR80 height', () => {
    expect(F.photoSize).toBe(23);
    // Revision 12: the 2 mm the photo grew came out of the gaps above and below it.
    expect(F.heroGap + F.photoSize + F.identityTop).toBe(1.25 + 21 + 3.5);
    expect(F.qrSize).toBe(16);
    // Revision 13-17: two 10.5 mm logos, 0.75 mm above centre, in a header that keeps the one-logo 15 mm height.
    expect(F.sealSize).toBe(10.5);
    expect(F.sealDrop).toBe(-0.75);
    expect((F.headerHeight - F.sealSize) / 2 + F.sealDrop).toBeGreaterThanOrEqual(0);
    expect(F.titlePt).toBe(7.25);
    // The lowered logo still ends inside the header.
    expect((F.headerHeight + F.sealSize) / 2 + F.sealDrop).toBeLessThanOrEqual(F.headerHeight);
    expect(F.headerHeight).toBe(15);
    // Header, photo, a 2-line name, the other details, divider and the footer fit 85.6 mm.
    const pt = (size: number, lineHeight: number) => ptToMm(size) * lineHeight;
    expect(Math.max(F.sealSize, 3 * pt(F.titlePt, F.titleLineHeight))).toBeLessThanOrEqual(F.headerHeight);
    const header = F.headerHeight;
    // Both logos mirror each other, and the middle leaves room for the 3-line title.
    // OF AMBULANT VENDORS (~4.41 mm per pt in print) spans the space between the logos, zero gap.
    const middle = CARD_WIDTH_MM - 2 * (F.padX - F.sealShiftLeft) - 2 * F.sealSize;
    expect(4.41 * F.titlePt).toBeLessThanOrEqual(middle + 0.1);
    const identity =
      pt(F.idPt, F.detailLineHeight) +
      2 * pt(NAME_MAX_PT, F.nameLineHeight) +
      pt(F.associationPt, F.detailLineHeight) +
      pt(F.businessPt, F.detailLineHeight) +
      3 * F.identityGap;
    // Revision 9: a tighter QR tile (0.6 mm padding) raised 0.8 mm; the text beside it stays shorter.
    const footer = F.footerTop + F.qrSize + 2 * F.qrTilePadding + F.qrBottom;
    const total = F.padTop + header + F.heroGap + F.photoSize + F.identityTop + identity + F.dividerTop + F.dividerHeight + footer + F.padBottom;
    expect(total).toBeLessThan(CARD_HEIGHT_MM);
    // Worst case (id-card-4x6 Revisions 6-9; Revision 9 keeps the Revision 8 height): a 2-line name AND a 2-line association. Rendered in Chromium
    // it fits with ~0.2 design mm free (1.36 px at print size, Revisions 8-9); this formula counts full line boxes
    // and comes out ~0.24 mm taller than the render, hence the small tolerance. Any further vertical
    // growth breaks it, so a spacing increase needs a matching cut elsewhere.
    const worst = total + pt(F.associationPt, F.detailLineHeight);
    expect(worst).toBeLessThanOrEqual(CARD_HEIGHT_MM + 0.1);
    // The navy fade covers only the lower part, with a short ramp (Revision 6).
    expect(F.fadeStart).toBeGreaterThanOrEqual(0.4);
    expect(F.fadeRampEnd).toBeGreaterThan(F.fadeStart);
    expect(F.fadeRampEnd - F.fadeStart).toBeLessThanOrEqual(0.05);
  });

  it('starts the back emergency block over the photo band (top ~30%), like the sample', () => {
    expect(B.padTop / CARD_HEIGHT_MM).toBeLessThanOrEqual(0.1);
    expect(B.termsTitlePt).toBeGreaterThan(B.bulletPt);
    expect(B.iceNamePt).toBeGreaterThan(B.iceLinePt);
  });

  it('rounds the seal inset (ring + padding) to a whole px so the seal centres in its ring', () => {
    for (const pxPerMm of [280 / 54, 360 / 54, 420 / 54, CSS_PX_PER_MM, 2.5, 12]) {
      const inset = sealInsetPx(pxPerMm);
      expect(Number.isInteger(inset)).toBe(true);
      expect(Math.abs(inset - (F.sealRing + F.sealPadding) * pxPerMm)).toBeLessThanOrEqual(0.5);
    }
    expect(sealInsetPx(CSS_PX_PER_MM)).toBe(2);
  });
});
