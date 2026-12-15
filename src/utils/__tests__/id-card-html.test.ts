import { CCFAVA_LOGO_DATA_URI } from '@/constants/ccfava-logo-data-uri';
import { CEBU_CITY_SEAL_DATA_URI } from '@/constants/cebu-city-seal-data-uri';
import { CARD_TINT_OPACITY, FRONT_FADE_STOPS } from '@/constants/id-card-layout';
import { FontFamilies, IdCardColors } from '@/constants/theme';
import {
  buildIdCardsHtml,
  cardEmergencyContact,
  cardName,
  cardTerms,
  escapeHtml,
  formatPhMobile,
  ID_CARD_BACK_SIGNATORY_OFFICE,
  ID_CARD_BACK_SIGNATORY_OFFICE_LONG,
  ID_CARD_EMERGENCY_LABEL,
  ID_CARD_ISSUER,
  ID_CARD_ISSUER_TITLE,
  ID_CARD_TERMS_TITLE,
  ID_CARD_TITLE_LINES,
  QR_PENDING_SAVE_TEXT,
  QR_PLACEHOLDER_TEXT,
  titleCase,
  type IdCardData,
} from '@/utils/id-card-html';
import { qrSvgMarkup } from '@packages/ui/QrCode';

const TOKEN = 'CP1.eyJ2IjoxLCJpZCI6IkNFQi1WTkQtMjAyNi0wNDE4In0.c2lnbmF0dXJl';

const card = (over: Partial<IdCardData> = {}): IdCardData => ({
  vendorId: 'CEB-VND-2026-0418',
  fullName: 'Alpha Testvendor',
  associationName: 'TEST VENDORS ASSOCIATION',
  associationCode: 'TVA',
  businessType: 'Dry goods',
  expiryDate: '2027-11-24',
  photoUri: null,
  qrToken: TOKEN,
  emergencyContactName: null,
  emergencyContactAddress: null,
  emergencyContactNumber: null,
  ...over,
});

const FRONT = 'data:image/webp;base64,UklGRFRONT+data==';
const BACK = 'data:image/jpeg;base64,/9j/BACK+data==';
const BACKGROUNDS = { frontBackgroundUri: FRONT, backBackgroundUri: BACK };

/** The CSS rule body for `selector` (first match). */
const rule = (html: string, selector: string) =>
  new RegExp(`\\n\\s*${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`).exec(html)?.[1] ?? '';

describe('buildIdCardsHtml (IC1-IC4)', () => {
  it('renders each face on its own 100 x 150 mm page (id-card-4x6), with an inline QR', () => {
    const html = buildIdCardsHtml([card(), card({ vendorId: 'CEB-VND-2026-0419', fullName: 'Bravo Testvendor' })]);
    expect(html).toContain('@page { size: 100mm 150mm; margin: 0; }');
    expect(html.match(/<div class="page">/g)).toHaveLength(4);
    expect(html).toContain('.card { width: 57.07mm; height: 85.6mm; zoom: 1.752336;');
    expect(html.match(/<section class="card">/g)).toHaveLength(2);
    expect(html).toContain('ALPHA TESTVENDOR');
    expect(html).toContain('BRAVO TESTVENDOR');
    expect(html).toContain('ID NO: <span class="id-value">CEB-VND-2026-0419</span>');
    expect(html.match(/<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/g)).toHaveLength(2);
    expect(html).toContain('break-after: page');
  });

  it('shows the reference text with its casing', () => {
    const html = buildIdCardsHtml([card()]);
    for (const text of [
      // Revision 11: the title prints on fixed lines.
      'CEBU CITY FEDERATION<br>OF AMBULANT VENDORS<br>ASSOCIATION',
      'ID NO: <span class="id-value">CEB-VND-2026-0418</span>',
      '<h1 class="name" style="font-size: 10pt">ALPHA TESTVENDOR</h1>',
      '<p class="association">TEST VENDORS ASSOCIATION</p>',
      '<p class="business">DRY GOODS</p>',
      ID_CARD_ISSUER,
      'Valid Until: <span class="valid-date">Nov 24, 2027</span>',
    ]) {
      expect(html).toContain(text);
    }
    // The title prints once: no duplicate subtitle.
    expect(html.split(ID_CARD_TITLE_LINES.join('<br>'))).toHaveLength(2);
    expect(html).not.toContain('class="subtitle"');
    for (const old of ['>VENDOR<', 'Accredited Vendor', 'CityPass Accreditation']) {
      expect(html).not.toContain(old);
    }
  });

  it('prints the front in the pre-feature Verifier reading order: ID, NAME, association, business, issuer, title, Valid Until', () => {
    const html = buildIdCardsHtml([card()]);
    const front = html.slice(html.indexOf('<section class="card">'), html.indexOf('<section class="card back">'));
    const order = [
      '<span class="title">',
      '<div class="photo-frame">',
      '<p class="id">ID NO: <span class="id-value">CEB-VND-2026-0418</span></p>',
      '<h1 class="name"',
      '<p class="association">',
      '<p class="business">',
      '<div class="divider"></div>',
      `<span class="issuer">${ID_CARD_ISSUER}</span>`,
      `<span class="issuer-title">${ID_CARD_ISSUER_TITLE}</span>`,
      '<span class="valid">Valid Until: <span class="valid-date">Nov 24, 2027</span></span>',
      '<div class="qr">',
    ].map((part) => front.indexOf(part));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // Centred photo under the header; full-width centred details; footer meta beside the QR.
    expect(front).toMatch(/<div class="hero">\s*<header class="head">[\s\S]*<\/header>\s*<div class="photo-frame">/);
    expect(front).toMatch(/<footer class="foot">\s*<div class="meta">/);
    expect(rule(html, '.hero')).toContain('align-items: center;');
    expect(rule(html, '.identity')).toContain('align-items: center; text-align: center;');
    expect(rule(html, '.name')).toContain('align-self: stretch;');
    expect(rule(html, '.foot')).toContain('margin-top: auto; display: flex; align-items: flex-end; justify-content: space-between;');
    expect(rule(html, '.divider')).toContain(`background: ${IdCardColors.divider};`);
    expect(front).not.toMatch(/class="(middle|details|lower)"/);
  });

  it('prints the issuer "Nestor Dionson Archival" (no "Sr.", Revision 6) on one line, in gold, above the white title', () => {
    const html = buildIdCardsHtml([card()]);
    expect(ID_CARD_ISSUER).toBe('Nestor Dionson Archival');
    expect(html).toContain('<span class="issuer">Nestor Dionson Archival</span>');
    expect(html).not.toContain('Sr.');
    expect(ID_CARD_ISSUER_TITLE).toBe('Cebu City Mayor');
    expect(rule(html, '.issuer')).toContain('white-space: nowrap;');
    expect(rule(html, '.issuer')).toContain(`color: ${IdCardColors.accent};`);
    expect(rule(html, '.issuer-title')).toContain(`color: ${IdCardColors.text};`);
    expect(rule(html, '.business')).toContain(`color: ${IdCardColors.accent};`);
    // The ID line and the Valid Until line never wrap.
    expect(rule(html, '.id')).toContain('white-space: nowrap;');
    expect(rule(html, '.valid')).toContain('white-space: nowrap;');
  });

  it('fades only the lower part of the front, in dark navy, with a short ramp just above the ID NO line (Revision 6)', () => {
    const html = buildIdCardsHtml([card()], 'x', BACKGROUNDS);
    expect(html).toContain('<div class="fade" aria-hidden="true"></div>');
    // Transparent at 44.5% of the card, 0.6 at 48.8% (7.75% of the fade box), 0.7 at the bottom edge.
    expect(rule(html, '.card > .fade')).toContain(
      'position: absolute; top: 44.5%; right: 0; bottom: 0; left: 0; background-image: linear-gradient(to bottom, rgba(0, 39, 74, 0) 0%, rgba(0, 39, 74, 0.6) 7.75%, rgba(0, 39, 74, 0.7) 100%);',
    );
    // Same stops as the on-screen SVG gradient.
    expect(FRONT_FADE_STOPS.map((stop) => stop.opacity)).toEqual([0, 0.6, 0.7]);
    // The fade is the only gradient that is not the flat tint, and the back has no fade.
    expect(html.match(/linear-gradient\(to bottom/g)).toHaveLength(1);
    expect(rule(html, '.back')).not.toContain('to bottom');
  });

  it('tints only the back with the navy layer above the image; the front has no tint (Revision 6)', () => {
    const html = buildIdCardsHtml([card(), card({ vendorId: 'CEB-VND-2026-0419' })], 'x', BACKGROUNDS);
    const tint = `rgba(0, 39, 74, ${CARD_TINT_OPACITY})`;
    // Same colour and opacity as the on-screen back: the theme's dark navy at the shared opacity.
    expect(IdCardColors.tint).toBe('#00274A');
    expect(CARD_TINT_OPACITY).toBe(0.5);
    const layer = `linear-gradient(${tint}, ${tint})`;
    expect(rule(html, '.card')).toContain('background-image: var(--card-front);');
    expect(rule(html, '.card')).not.toContain(layer);
    expect(rule(html, '.back')).toContain(`background-image: ${layer}, var(--card-back);`);
    // Declared once (the back) in the stylesheet, never per card.
    expect(html.split(layer)).toHaveLength(2);
    expect(html).not.toMatch(/<section[^>]*style=/);
  });

  it('gives every white or gold front text the dark text shadow (AC3)', () => {
    const html = buildIdCardsHtml([card()]);
    const shadow = `text-shadow: 0.1mm 0.15mm 0 ${IdCardColors.textShadow};`;
    for (const selector of ['.id', '.name', '.association', '.business', '.valid', '.issuer', '.issuer-title']) {
      expect(rule(html, selector)).toContain(shadow);
    }
  });

  it('prints the title near-black and extra bold with a soft, even white no-blur glow (Revisions 3-6), a larger logo, lower details and a larger "Cebu City Mayor" (Revision 2)', () => {
    const html = buildIdCardsHtml([card()]);
    expect(IdCardColors.title).toBe('#0B1424');
    expect(rule(html, '.title')).toContain('font-weight: 800;');
    expect(rule(html, '.title')).toContain('color: #0B1424;');
    // Revision 6: dense even rings that fade outward (a smooth halo, no 3D look, no hard outline): 6 rings x 16 layers,
    // none further than 0.36 mm, each faint, all zero blur.
    const layers = [...rule(html, '.title').matchAll(/(-?[\d.]+)mm (-?[\d.]+)mm (\d+) rgba\(255, 255, 255, ([\d.]+)\)/g)];
    expect(layers).toHaveLength(96);
    for (const [, x, y, blur, alpha] of layers) {
      expect(Math.hypot(Number(x), Number(y))).toBeLessThanOrEqual(0.361);
      expect(blur).toBe('0');
      expect(Number(alpha)).toBeLessThanOrEqual(0.2);
    }
    const sum = (axis: 1 | 2) => layers.reduce((acc, m) => acc + Number(m[axis]), 0);
    expect(Math.abs(sum(1))).toBeLessThan(0.001);
    expect(Math.abs(sum(2))).toBeLessThan(0.001);
    // Fades outward: an outer layer is never more opaque than an inner one.
    const byRadius = layers.map((m) => [Math.hypot(Number(m[1]), Number(m[2])), Number(m[4])]).sort((p, q) => p[0] - q[0]);
    for (let i = 1; i < byRadius.length; i += 1) expect(byRadius[i][1]).toBeLessThanOrEqual(byRadius[i - 1][1] + 1e-9);
    expect(rule(html, '.divider')).toContain('margin-top: 2.5mm;');
    // Revision 10: the footer text's bottom is aligned with the raised QR tile's bottom edge.
    expect(rule(html, '.meta')).toContain('padding-bottom: 0.8mm;');
    // Revision 8: more space between ID NO, NAME, association and business type.
    expect(rule(html, '.identity')).toContain('gap: 0.7mm;');
    expect(IdCardColors.titleShadow).toBe('rgba(255, 255, 255, 0.95)');
    expect(rule(html, '.seal')).toContain('top: -0.75mm; width: 10.5mm; height: 10.5mm; margin-left: -2.5mm;');
    expect(rule(html, '.identity')).toContain('margin-top: 2.75mm;');
    expect(rule(html, '.issuer-title')).toContain('font-size: 5.5pt;');
  });

  it('prints no blurred shadow: Apple\'s PDF engine draws one as a dark box', () => {
    const html = buildIdCardsHtml([card()], 'x', BACKGROUNDS);
    const shadows = [...html.matchAll(/(?:text|box)-shadow: ([^;]+);/g)].map((m) => m[1]);
    expect(shadows.length).toBeGreaterThan(0);
    // Every layer of every shadow: offset x, offset y, then a zero blur.
    const layers = shadows.flatMap((shadow) => shadow.split(/,\s*(?![^(]*\))/));
    expect(layers.length).toBeGreaterThan(shadows.length);
    for (const layer of layers) expect(layer.trim()).toMatch(/^-?[\d.]+(?:mm)? -?[\d.]+mm 0(?:mm)? /);
    expect(html).not.toMatch(/blur\(|drop-shadow\(/);
  });

  it('uses the shared layout table: 23 mm gold photo, 16 mm QR on a 17.2 mm tile raised 0.8 mm, 15 mm seal 2 mm further left, 10 pt name', () => {
    const html = buildIdCardsHtml([card()]);
    expect(rule(html, '.photo-frame')).toContain(`width: 23mm; height: 23mm; flex-shrink: 0; border: 0.8mm solid ${IdCardColors.accent}; border-radius: 2.2mm;`);
    expect(rule(html, '.qr')).toContain('margin-bottom: 0.8mm; padding: 0.6mm; border-radius: 1.5mm;');
    expect(rule(html, '.qr-placeholder')).toContain('width: 17.2mm; height: 17.2mm;');
    expect(rule(html, '.seal')).toContain('top: -0.75mm; width: 10.5mm; height: 10.5mm; margin-left: -2.5mm;');
    expect(buildIdCardsHtml([card({ fullName: 'Ana Cruz' })])).toContain('<h1 class="name" style="font-size: 10pt">ANA CRUZ</h1>');
    // Long real names keep 10 pt across the full card width; a hyphenated word stays together.
    expect(buildIdCardsHtml([card({ fullName: 'Amora, Consolacion Abadiano' })])).toContain(
      '<h1 class="name" style="font-size: 10pt">AMORA, CONSOLACION ABADIANO</h1>',
    );
    expect(buildIdCardsHtml([card({ fullName: 'Randolf Omalsa Dini-ay' })])).toContain(
      '<h1 class="name" style="font-size: 10pt">RANDOLF OMALSA DINI-\u2060AY</h1>',
    );
  });

  it('prints the same qrToken QR as the screen, on a white tile (AC22′)', () => {
    const html = buildIdCardsHtml([card()]);
    expect(html).toContain(`<div class="qr">${qrSvgMarkup(TOKEN, '16mm', IdCardColors.qrDark, IdCardColors.qrLight, 1)}</div>`);
    expect(rule(html, '.qr')).toContain(`background: ${IdCardColors.qrTile};`);
  });

  it('prints the public page link when the setting is on (qr-public-page AC5)', () => {
    process.env.EXPO_PUBLIC_VENDOR_LINK_ORIGIN = 'https://citypass-portal.expo.app';
    try {
      const link = `https://citypass-portal.expo.app/v#${TOKEN}`;
      expect(buildIdCardsHtml([card()])).toContain(qrSvgMarkup(link, '16mm', IdCardColors.qrDark, IdCardColors.qrLight, 1));
    } finally {
      delete process.env.EXPO_PUBLIC_VENDOR_LINK_ORIGIN;
    }
  });

  it('prints the issue placeholder instead of a QR for a draft (AC22′)', () => {
    const html = buildIdCardsHtml([card({ qrToken: null })]);
    expect(html).toContain(QR_PLACEHOLDER_TEXT);
    expect(html).not.toContain('<svg xmlns');
  });

  it('prints the pending-save placeholder for an edited expiry (AC6)', () => {
    const html = buildIdCardsHtml([card({ qrToken: null, qrPlaceholder: QR_PENDING_SAVE_TEXT })]);
    expect(html).toContain('New QR is generated when you save');
    expect(html).not.toContain(QR_PLACEHOLDER_TEXT);
  });

  it('embeds each official background exactly once, front on .card and back on .back (AC8)', () => {
    const html = buildIdCardsHtml([card(), card({ vendorId: 'CEB-VND-2026-0419' })], 'Batch', BACKGROUNDS);
    expect(html.split(FRONT)).toHaveLength(2);
    expect(html.split(BACK)).toHaveLength(2);
    expect(html.match(/--card-front:/g)).toHaveLength(1);
    expect(html.match(/--card-back:/g)).toHaveLength(1);
    expect(html).toContain(`:root { --card-front: url("${FRONT}"); --card-back: url("${BACK}"); }`);
    const cover = 'background-size: cover; background-position: top center; background-repeat: no-repeat;';
    const tint = `linear-gradient(rgba(0, 39, 74, ${CARD_TINT_OPACITY}), rgba(0, 39, 74, ${CARD_TINT_OPACITY}))`;
    expect(rule(html, '.card')).toContain(`background-color: ${IdCardColors.frontBase}; background-image: var(--card-front); ${cover}`);
    expect(rule(html, '.back')).toContain(`background-color: ${IdCardColors.backBase}; background-image: ${tint}, var(--card-back); ${cover}`);
    // The gradients are the back's tint (once) and the front's lower-part fade (Revision 6).
    expect(html.match(/linear-gradient/g)).toHaveLength(2);
    expect(html).not.toContain('CARD_FADE');
    expect(html).not.toContain('--card-photo');
  });

  it('prints a side without a usable background on its fallback color, never embedding a hostile URI (AC11)', () => {
    for (const html of [buildIdCardsHtml([card()]), buildIdCardsHtml([card()], 'x', { frontBackgroundUri: null, backBackgroundUri: null })]) {
      expect(html).not.toContain('url(');
      expect(rule(html, '.card')).toContain(`background-color: ${IdCardColors.frontBase}; background-image: none;`);
      expect(rule(html, '.back')).toContain(`background-color: ${IdCardColors.backBase}; background-image: none;`);
    }
    const frontOnly = buildIdCardsHtml([card()], 'x', { frontBackgroundUri: FRONT, backBackgroundUri: 'https://example.com/b.jpg' });
    expect(frontOnly).toContain(`:root { --card-front: url("${FRONT}"); }`);
    expect(rule(frontOnly, '.back')).toContain('background-image: none;');
    expect(frontOnly).not.toContain('example.com');
    const backOnly = buildIdCardsHtml([card()], 'x', { backBackgroundUri: BACK });
    expect(backOnly).toContain(`:root { --card-back: url("${BACK}"); }`);
    expect(rule(backOnly, '.card')).toContain('background-image: none;');
    const hostile = buildIdCardsHtml([card()], 'x', {
      frontBackgroundUri: 'https://example.com/a.jpg");}body{x:url(',
      backBackgroundUri: 'data:text/html;base64,PHNjcmlwdD4=',
    });
    expect(hostile).not.toContain('example.com');
    expect(hostile).not.toContain('data:text/html');
    expect(hostile).not.toContain('url(');
  });

  it('uses initials without a photo and embeds data-URI photos only', () => {
    expect(buildIdCardsHtml([card()])).toContain('>AT</div>');
    const withPhoto = buildIdCardsHtml([card({ photoUri: 'data:image/jpeg;base64,AAAA' })]);
    expect(withPhoto).toContain('<div class="photo-frame"><img class="photo" src="data:image/jpeg;base64,AAAA"');
    const remote = buildIdCardsHtml([card({ photoUri: 'https://example.com/x.jpg' })]);
    expect(remote).not.toContain('https://example.com');
  });

  it('uses placeholders and escapes user text; omits the QR without a token', () => {
    const empty = buildIdCardsHtml([card({ fullName: ' ', associationName: '', businessType: '' })]);
    expect(empty).toContain('VENDOR NAME');
    expect(empty).toContain('<p class="association">Vendor Association</p>');
    expect(empty).toContain('<p class="business">TYPE OF BUSINESS</p>');
    expect(buildIdCardsHtml([card({ associationName: 'A & B <X>' })])).toContain('A &amp; B &lt;X&gt;');
    const html = buildIdCardsHtml([card({ fullName: '<script>x</script>', expiryDate: 'bad', qrToken: null })]);
    expect(html).not.toContain('<script>x');
    expect(html).not.toContain('<SCRIPT>X');
    expect(html).toContain('&lt;SCRIPT&gt;X&lt;/SCRIPT&gt;');
    expect(html).toContain('Valid Until: <span class="valid-date">—</span>');
    expect(html.match(/<svg xmlns/g)).toBeNull();
    expect(escapeHtml(`"'&`)).toBe('&quot;&#39;&amp;');
  });
});

describe('cardName (Bug 1, Verifier name lines)', () => {
  it('upper-cases the name and keeps a trailing one-letter initial on the line of the word before it', () => {
    // The Verifier drops a line with fewer than 2 letters as noise: a lone "L." line loses the name.
    expect(cardName('Cueva, Cecil L.')).toBe('CUEVA, CECIL\u00A0L.');
    expect(cardName('ROMEO, ANNIE L')).toBe('ROMEO, ANNIE\u00A0L');
    expect(cardName('  Ople,  Lea Mae B.  ')).toBe('OPLE,  LEA MAE\u00A0B.');
    // Only a trailing single letter: a middle initial or a longer last word wraps normally.
    expect(cardName('Raniel Lorenz S. Perez')).toBe('RANIEL LORENZ S. PEREZ');
    expect(cardName('Consolacion Abadiano Jr.')).toBe('CONSOLACION ABADIANO JR.');
    expect(cardName('B.')).toBe('B.');
  });

  it('keeps a hyphenated word together with an invisible word joiner, so it wraps at a space', () => {
    expect(cardName('Randolf Omalsa Dini-ay')).toBe('RANDOLF OMALSA DINI-\u2060AY');
    expect(cardName('Yam-id, Julieta Anga')).toBe('YAM-\u2060ID, JULIETA ANGA');
    // A trailing or spaced hyphen is left alone.
    expect(cardName('Ana - Cruz')).toBe('ANA - CRUZ');
  });

  it('prints the joined name, so the printed and on-screen cards break it the same way', () => {
    expect(buildIdCardsHtml([card({ fullName: 'Cueva, Cecil L.' })])).toContain('>CUEVA, CECIL\u00A0L.</h1>');
  });
});

describe('print fonts (Bug 2)', () => {
  /** First family of a rule's font-family (the face the browser uses when it is loaded). */
  const firstFamily = (html: string, selector: string) => /font-family: ([^,;]+)/.exec(rule(html, selector))?.[1];

  it("asks first for the app's loaded faces, one family per weight, like the screen (web print renders in the app document)", () => {
    const html = buildIdCardsHtml([card()]);
    expect(firstFamily(html, 'body')).toBe(FontFamilies.bodyRegular);
    expect(firstFamily(html, '.title')).toBe(FontFamilies.displayExtraBold);
    expect(firstFamily(html, '.name')).toBe(FontFamilies.displayBold);
    expect(firstFamily(html, '.issuer')).toBe(FontFamilies.bodyBold);
    for (const selector of ['.association', '.business', '.issuer-title']) {
      expect(firstFamily(html, selector)).toBe(FontFamilies.bodySemiBold);
    }
    for (const selector of ['.id', '.valid']) expect(firstFamily(html, selector)).toBe(FontFamilies.monoRegular);
    for (const selector of ['.id-value', '.valid-date']) expect(firstFamily(html, selector)).toBe(FontFamilies.monoBold);
    // The back is Poppins, one registered family per weight (the user's sample).
    for (const selector of ['.back', '.ice-label', '.ice-line', '.terms li']) expect(firstFamily(html, selector)).toBe(FontFamilies.cardRegular);
    expect(firstFamily(html, '.ice-name')).toBe(FontFamilies.cardBold);
    for (const selector of ['.terms-title', '.sign-office']) expect(firstFamily(html, selector)).toBe(FontFamilies.cardSemiBold);
    expect(firstFamily(html, '.sign-office-long')).toBe(FontFamilies.cardItalic);
    expect(rule(html, '.terms li')).toContain('Poppins, "Helvetica Neue", Helvetica, Arial, sans-serif');
    // Each face is registered at normal weight: no synthetic bold on top of a bold face.
    expect(rule(html, '.card')).toContain('font-synthesis: style;');
    // Native print (no app fonts) still falls back to the system stack.
    expect(rule(html, '.name')).toContain('"Helvetica Neue", Helvetica, Arial, sans-serif');
  });
});

describe('back of the card (AC1, AC2, AC4)', () => {
  const plaza = (over: Partial<IdCardData> = {}) =>
    card({ associationName: 'PLAZA TESTA VENDORS ASSOCIATION', associationCode: 'PTVA', ...over });

  it('has the fixed back text', () => {
    expect(ID_CARD_EMERGENCY_LABEL).toBe('In case of emergency, please contact:');
    expect(ID_CARD_TERMS_TITLE).toBe('ID Terms of Use');
    expect(ID_CARD_BACK_SIGNATORY_OFFICE).toBe('OCM');
    expect(ID_CARD_BACK_SIGNATORY_OFFICE_LONG).toBe('(Office of the City Market)');
  });

  it('fills the terms with the title-cased association name, code and area', () => {
    expect(cardTerms(plaza())).toEqual([
      'This ID is valid only for the current membership period and must be renewed as required by the Plaza Testa Vendors Association (PTVA).',
      'This ID must be worn or displayed at all times while conducting vending activities within the designated Plaza Testa vending area.',
      'Lost, damaged, or stolen IDs must be reported immediately to the PTVA officers for proper documentation and replacement.',
    ]);
    // Not "... Vendors Association": the whole name is the area; the code stays upper case.
    const [first, second] = cardTerms({ associationName: 'TVA MARKET ASSOCIATION OF TEST CITY', associationCode: 'tva' });
    expect(first).toContain('by the TVA Market Association of Test City (TVA).');
    expect(second).toContain('within the designated TVA Market Association of Test City vending area.');
    expect(cardTerms({ associationName: "SAMPLE VENDOR'S ASSOCIATION", associationCode: 'SVA' })[1]).toContain(
      'designated Sample vending area.',
    );
    // A draft without an association still reads as a sentence.
    const draft = cardTerms({ associationName: '', associationCode: '' });
    expect(draft[0]).toContain('required by the Vendor Association.');
    expect(draft[2]).toContain('reported immediately to the association officers');
    expect(draft.join(' ')).not.toMatch(/undefined|\(\)|\s{2}/);
  });

  it('title-cases names, keeping minor words and listed acronyms', () => {
    expect(titleCase('  PLAZA   TESTA VENDORS ASSOCIATION ')).toBe('Plaza Testa Vendors Association');
    expect(titleCase('the market of SAN-TESTO', ['TVA'])).toBe('The Market of San-Testo');
    expect(titleCase('TVA (TEST) VENDORS', ['TVA'])).toBe('TVA (Test) Vendors');
  });

  it('keeps a dashed code upper case (AC7)', () => {
    expect(titleCase('SAVE-A MARKET', ['SAVE-A'])).toBe('SAVE-A Market');
    expect(titleCase('(SAVE-A) MARKET', ['save-a'])).toBe('(SAVE-A) Market');
    expect(titleCase('SIDEWALK AREA VENDORS EMPOWERMENT - ASSOCIATION', ['SAVE-A'])).toBe(
      'Sidewalk Area Vendors Empowerment - Association',
    );
    const [first, , third] = cardTerms({
      associationName: 'SIDEWALK AREA VENDORS EMPOWERMENT - ASSOCIATION',
      associationCode: 'save-a',
    });
    expect(first).toContain('the Sidewalk Area Vendors Empowerment - Association (SAVE-A).');
    expect(third).toContain('to the SAVE-A officers');
  });

  it('formats the emergency contact; blanks become null', () => {
    expect(formatPhMobile('09180001111')).toBe('0918-000-1111');
    expect(formatPhMobile('+639180001111')).toBe('+63 918-000-1111');
    expect(formatPhMobile(' 12 345 ')).toBe('12 345');
    expect(
      cardEmergencyContact({ emergencyContactName: ' testo  contacta ', emergencyContactAddress: 'Test Lane 3', emergencyContactNumber: '0918 000 1111' }),
    ).toEqual({ name: 'TESTO CONTACTA', address: 'Test Lane 3', number: '0918-000-1111' });
    expect(cardEmergencyContact({ emergencyContactName: ' ', emergencyContactAddress: null, emergencyContactNumber: '' })).toEqual({
      name: null,
      address: null,
      number: null,
    });
  });

  it('prints front then back per card, in order, each on a 100 x 150 mm page', () => {
    const html = buildIdCardsHtml([
      plaza({ fullName: 'Alpha Testvendor', emergencyContactName: 'Testo Contacta', emergencyContactAddress: 'Test Lane 3', emergencyContactNumber: '09180001111' }),
      card({ vendorId: 'CEB-VND-2026-0419', fullName: 'Bravo Testvendor' }),
    ]);
    expect(html.match(/@page/g)).toHaveLength(1);
    expect(html).toContain('@page { size: 100mm 150mm; margin: 0; }');
    const sides = [...html.matchAll(/<section class="card( back)?">/g)].map((m) => (m[1] ? 'back' : 'front'));
    expect(sides).toEqual(['front', 'back', 'front', 'back']);
    expect(html).toContain('.card { width: 57.07mm; height: 85.6mm; zoom: 1.752336;');
    // [document head, front 1, back 1, front 2, back 2]
    const [, , back1, , back2] = html.split(/(?=<section class="card)/);
    // Sample order: label, name, address, number, terms title, 3 bullets, signatory.
    const order = [
      ID_CARD_EMERGENCY_LABEL,
      '<h2 class="ice-name">TESTO CONTACTA</h2>',
      '<p class="ice-line">Test Lane 3</p>',
      '<p class="ice-line">0918-000-1111</p>',
      ID_CARD_TERMS_TITLE,
      'renewed as required by the Plaza Testa Vendors Association (PTVA).',
      'designated Plaza Testa vending area.',
      'to the PTVA officers',
          `<span class="sign-office">${ID_CARD_BACK_SIGNATORY_OFFICE}</span>`,
      `<em class="sign-office-long">${ID_CARD_BACK_SIGNATORY_OFFICE_LONG}</em>`,
    ].map((text) => back1.indexOf(text));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(back1.match(/<li>/g)).toHaveLength(3);
    expect(back1).not.toContain('write-in');
    // Empty emergency contact: three labelled write-in lines, no "undefined"/"null".
    expect(back2.match(/<span class="write-in" role="img" aria-label="[^"]+"><\/span>/g)).toHaveLength(3);
    expect(back2).not.toMatch(/undefined|null|ice-name/);
    expect(back2).toContain('required by the Test Vendors Association (TVA).');
  });

  it('escapes every back value', () => {
    const html = buildIdCardsHtml([
      card({
        associationName: 'A & B <i>VENDORS</i> ASSOCIATION',
        associationCode: '<B>',
        emergencyContactName: '<img src=x onerror=alert(1)>',
        emergencyContactAddress: '"Lane" & \'Road\'',
        emergencyContactNumber: '<script>1</script>',
      }),
    ]);
    const back = html.slice(html.indexOf('<section class="card back">'));
    expect(back).not.toMatch(/<img|<script|<i>|<b>/i);
    expect(back).toContain('&lt;IMG SRC=X ONERROR=ALERT(1)&gt;');
    expect(back).toContain('&quot;Lane&quot; &amp; &#39;Road&#39;');
    expect(back).toContain('&lt;script&gt;1&lt;/script&gt;');
    expect(back).toContain('(&lt;B&gt;)');
  });

  it('prints the back like the sample: white text, gold headings, a subtle dark shadow, white write-in lines', () => {
    const html = buildIdCardsHtml([card()]);
    expect(html).toContain('<section class="card back">');
    for (const selector of ['.ice-label', '.ice-name', '.ice-line', '.terms li', '.sign-office', '.sign-office-long']) {
      expect(rule(html, selector)).toContain(`color: ${IdCardColors.text};`);
    }
    expect(rule(html, '.terms-title')).toContain(`color: ${IdCardColors.accent};`);
    // id-card-4x6: the signatory's name is no longer printed, only the office.
    expect(html).not.toContain('sign-name');
    expect(html).not.toContain('Unique B. Enoc');
    expect(rule(html, '.terms li::marker')).toContain(`color: ${IdCardColors.text};`);
    expect(rule(html, '.back')).toContain(`color: ${IdCardColors.text};`);
    // No navy back text any more.
    for (const selector of ['.back', '.ice-label', '.ice-name', '.ice-line', '.terms-title', '.terms li', '.sign-office', '.sign-office-long']) {
      expect(rule(html, selector)).not.toContain('color: #00274A;');
    }
    expect(rule(html, '.back > *')).toContain(`text-shadow: 0.1mm 0.1mm 0 ${IdCardColors.backTextShadow};`);
    expect(rule(html, '.write-in')).toContain(`solid ${IdCardColors.writeInLine}`);
    expect(IdCardColors.writeInLine).toBe(IdCardColors.text);
    // The emergency block starts over the photo band; the label wraps like the sample.
    expect(rule(html, '.back')).toContain('padding: 5mm 3.5mm 3.5mm;');
    expect(rule(html, '.ice-label')).toContain('max-width: 85%;');
    expect(rule(html, '.terms ul')).toContain('text-align: left;');
  });

  it('spaces the printed terms bullets 2.2mm apart', () => {
    const html = buildIdCardsHtml([card()]);
    expect(html).toMatch(/\.terms ul \{[^}]*gap: 2\.2mm;/);
  });
});

describe('print layout (one 100 x 150 mm page per face, id-card-4x6)', () => {
  const batch = [
    card(),
    card({ vendorId: 'CEB-VND-2026-0419', fullName: 'Bravo Testvendor' }),
    card({ vendorId: 'CEB-VND-2026-0420', fullName: 'Charlie Testvendor' }),
  ];
  const pagesOf = (html: string) => html.split('<div class="page">').slice(1);

  it('uses a single 100 x 150 mm page rule with no A4 sheet or cut guides', () => {
    const html = buildIdCardsHtml(batch, 'Batch', BACKGROUNDS);
    expect(html.match(/@page \{[^}]*\}/g)).toEqual(['@page { size: 100mm 150mm; margin: 0; }']);
    // Embedded base64 images (the seal) can contain any letters, so check the markup without them.
    const markup = html.replace(/data:image\/png;base64,[A-Za-z0-9+/=]+/g, 'data:image/png;base64,…');
    expect(markup).not.toContain('A4');
    expect(markup).not.toContain('sheet');
    expect(markup).not.toContain('outline');
    expect(markup).not.toMatch(/transform/);
    // The face is scaled up uniformly by the one zoom: 57.07 x 85.6 design mm -> 100 x 150 mm.
    expect(markup.match(/zoom:/g)).toHaveLength(1);
    expect(html).toMatch(/\.card \{[^}]*print-color-adjust: exact;/);
    expect(html).toContain('.card { width: 57.07mm; height: 85.6mm; zoom: 1.752336;');
    expect(html.split(FRONT)).toHaveLength(2);
    expect(html.split(BACK)).toHaveLength(2);
    expect(html.match(/--card-front:/g)).toHaveLength(1);
    expect(html.match(/--card-back:/g)).toHaveLength(1);
  });

  it('centres the printed seal in its ring: flex-centred frame, block image, whole-px inset (Revision 7)', () => {
    const html = buildIdCardsHtml([card()]);
    const seal = rule(html, '.seal');
    expect(seal).toContain('width: 10.5mm; height: 10.5mm;');
    expect(seal).toContain('display: flex; align-items: center; justify-content: center;');
    expect(seal).toContain(`border: 0.4mm solid ${IdCardColors.ring};`);
    const img = rule(html, '.seal img');
    expect(img).toContain('display: block; flex-shrink: 0;');
    // 11.5 mm minus a whole-px inset each side after the print zoom (0.6 mm x 1.7523 = 3.97 px, rounded to 4 px,
    // so 2.2827 design px each side), so ring and image snap alike.
    expect(img).toContain('width: calc(10.5mm - 3.4240px); height: calc(10.5mm - 3.4240px);');
    // Revision 11: no inner padding (the logo fills its ring); the inset is still a whole 6 printed px.
    expect(Math.round(3.424 * 1.752336 * 1000) / 1000).toBe(6);
  });

  it('prints the City seal left, the CCFAVA name centred and the CCFAVA logo right, not the old "CP" mark (Revision 13)', () => {
    const html = buildIdCardsHtml(batch, 'Batch', BACKGROUNDS);
    const head = html.slice(html.indexOf('<header class="head">'), html.indexOf('</header>'));
    expect(head.indexOf(`<span class="seal"><img src="${CEBU_CITY_SEAL_DATA_URI}"`)).toBeGreaterThan(-1);
    expect(head.indexOf('<span class="title">')).toBeGreaterThan(head.indexOf(CEBU_CITY_SEAL_DATA_URI));
    expect(head.indexOf(`<span class="seal seal-right"><img src="${CCFAVA_LOGO_DATA_URI}"`)).toBeGreaterThan(head.indexOf('<span class="title">'));
    expect(rule(html, '.seal-right')).toContain('margin-right: -2.5mm;');
    expect(rule(html, '.title')).toContain('text-align: center;');
    expect(rule(html, '.title')).toMatch(/position: absolute; left: 0; right: 0; top: \d+(\.\d+)?mm;/);
    expect(rule(html, '.head')).toContain('position: relative;');
    expect(rule(html, '.head')).toContain('height: 15mm;');
    expect(html).not.toContain('>CP<');
  });

  it('lays each page out as a white 100 x 150 mm box holding one face', () => {
    const html = buildIdCardsHtml(batch);
    const rule = /\.page \{([^}]*)\}/.exec(html)?.[1] ?? '';
    expect(rule).toContain('width: 100mm; height: 150mm;');
    expect(rule).toContain('overflow: hidden;');
    expect(rule).toContain('background: #FFFFFF;');
    // The face is the page's only child and fills it after the zoom.
    expect(html).not.toContain('.page > .card');
  });

  it('gives N vendors 2N pages in order, front then back, one face per page', () => {
    const html = buildIdCardsHtml(batch);
    const pages = pagesOf(html);
    expect(pages).toHaveLength(6);
    const faces = pages.map((page) => {
      const found = [...page.matchAll(/<section class="card( back)?">/g)].map((m) => (m[1] ? 'back' : 'front'));
      expect(found).toHaveLength(1);
      return found[0];
    });
    expect(faces).toEqual(['front', 'back', 'front', 'back', 'front', 'back']);
    const ids = pages.filter((_, i) => i % 2 === 0).map((page) => /ID NO: <span class="id-value">([A-Z0-9-]+)</.exec(page)?.[1]);
    expect(ids).toEqual(['CEB-VND-2026-0418', 'CEB-VND-2026-0419', 'CEB-VND-2026-0420']);
    expect(html.match(/<section class="card/g)).toHaveLength(6);
  });

  it('breaks after every page but the last and never inside a page', () => {
    const html = buildIdCardsHtml(batch);
    const rule = /\.page \{([^}]*)\}/.exec(html)?.[1] ?? '';
    expect(rule).toContain('page-break-inside: avoid; break-inside: avoid;');
    expect(rule).toContain('page-break-after: always; break-after: page;');
    expect(html).toContain('.page:last-child { page-break-after: auto; break-after: auto; }');
    // Faces no longer break pages themselves.
    expect(html).not.toMatch(/\.card(:last-child)? \{[^}]*break-after/);
    // Every page is a direct child of <body>, so the last page is the last child.
    expect(html).toMatch(/<\/section>\n<\/div>\n<\/body>/);
  });
});
