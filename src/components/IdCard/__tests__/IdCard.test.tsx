import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { ID_CARD_FRONT_BACKGROUND, ID_CARD_LOGO, ID_CARD_SEAL } from '@/constants/id-card-assets';
import {
  CARD_ASPECT_RATIO,
  CARD_WIDTH_MM,
  cardScale,
  FRONT_FADE_STOPS,
  IdCardFrontLayout as F,
  NAME_MAX_PT,
  ptToMm,
  sealInsetPx,
} from '@/constants/id-card-layout';
import { FontFamilies, IdCardColors } from '@/constants/theme';
import { createQrMatrix, qrPathData } from '@packages/ui/QrCode';

import { ID_CARD_ISSUER, ID_CARD_ISSUER_TITLE, ID_CARD_TITLE, ID_CARD_TITLE_LINES, IdCard, QR_PENDING_SAVE_TEXT, QR_PLACEHOLDER_TEXT } from '..';

/** Signed-token shaped QR text (not a valid signature; the card only encodes it). */
const TOKEN = 'CP1.eyJ2IjoxLCJpZCI6IkNFQi1WTkQtMjAyNi0wNDE4In0.c2lnbmF0dXJl';

const data = {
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
};

const layout = (width: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height: width / CARD_ASPECT_RATIO } } });

/** Every text-shadowed element except the title (white shadow, Revision 3) must use the card's dark shadow. */
const SHADOW = {
  textShadowColor: IdCardColors.textShadow,
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 3,
};

describe('IdCard (front)', () => {
  it('shows the fixed text, the vendor details, initials and the QR', async () => {
    await render(<IdCard data={data} />);
    expect(ID_CARD_TITLE).toBe('CEBU CITY FEDERATION OF AMBULANT VENDORS ASSOCIATION');
    // Revision 11: fixed line breaks.
    expect(ID_CARD_TITLE_LINES).toEqual(['CEBU CITY FEDERATION', 'OF AMBULANT VENDORS', 'ASSOCIATION']);
    expect(ID_CARD_ISSUER).toBe('Nestor Dionson Archival');
    expect(ID_CARD_ISSUER).not.toContain('Sr.');
    expect(ID_CARD_ISSUER_TITLE).toBe('Cebu City Mayor');
    for (const text of [
      ID_CARD_TITLE,
      'ALPHA TESTVENDOR',
      'TEST VENDORS ASSOCIATION',
      'DRY GOODS',
      ID_CARD_ISSUER,
      ID_CARD_ISSUER_TITLE,
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    expect(screen.getByTestId('id-card-id')).toHaveTextContent('ID NO: CEB-VND-2026-0418');
    expect(screen.getByTestId('id-card-valid')).toHaveTextContent('Valid Until: Nov 24, 2027');
    expect(screen.getAllByText(ID_CARD_TITLE)).toHaveLength(1);
    expect(screen.getByText('AT')).toBeOnTheScreen();
    expect(screen.getByTestId('id-card-qr')).toBeOnTheScreen();
  });

  it('uses the official front image as a full-face cover, top-aligned, with a navy fade over the lower part only', async () => {
    await render(<IdCard data={data} testID="card" />);
    const background = screen.getByTestId('id-card-background');
    expect(background).toHaveProp('source', expect.arrayContaining([ID_CARD_FRONT_BACKGROUND]));
    expect(background).toHaveStyle({ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 });
    expect(background).toHaveProp('contentFit', 'cover');
    expect(background).toHaveProp('contentPosition', expect.objectContaining({ top: 0 }));
    // The fade starts at the photo's lower edge, so the seal, title and photo show untouched.
    expect(F.fadeStart).toBeGreaterThanOrEqual(0.4);
    expect(screen.getByTestId('id-card-fade')).toHaveStyle({ position: 'absolute', top: '44.5%', bottom: 0 });
    // Fallback color while the image is missing, so white text stays legible.
    expect(screen.getByTestId('card')).toHaveStyle({ backgroundColor: IdCardColors.frontBase, aspectRatio: 4 / 6 });
  });

  it('has no full-card tint on the front: only the lower part is darkened by the fade (Revision 6)', async () => {
    const { toJSON } = await render(<IdCard data={data} />);
    expect(screen.queryByTestId('id-card-tint')).toBeNull();
    expect(screen.getByTestId('id-card-fade')).toHaveProp('pointerEvents', 'none');
    // Paint order: image, fade, then the text.
    const json = JSON.stringify(toJSON());
    const at = (s: string) => json.indexOf(s);
    expect(at('"id-card-background"')).toBeLessThan(at('"id-card-fade"'));
    expect(at('"id-card-fade"')).toBeLessThan(at('"id-card-title"'));
    expect(json).not.toContain('id-card-tint');
  });

  it('ramps the dark navy fade quickly from transparent to dark just above the ID NO line (Revision 6)', async () => {
    // Transparent at 44.5% of the card height (the photo's lower edge, ~44.7% since Revision 7), 0.6 at
    // 48.8% (just above the ID NO line, ~49.4%), then 0.7 at the bottom edge.
    expect(F.fadeStart).toBe(0.445);
    expect(F.fadeRampEnd).toBe(0.488);
    expect(F.fadeRampOpacity).toBe(0.6);
    expect(F.fadeOpacity).toBe(0.7);
    expect(F.fadeRampEnd - F.fadeStart).toBeLessThanOrEqual(0.05);
    expect(IdCardColors.fade).toBe('#00274A');
    expect(FRONT_FADE_STOPS).toEqual([
      { offset: 0, opacity: 0 },
      { offset: 0.0775, opacity: 0.6 },
      { offset: 1, opacity: 0.7 },
    ]);
    // The bottom edge stays at most ~72% navy (the Revision 5 cap).
    expect(F.fadeOpacity).toBeLessThanOrEqual(0.72);
    const { toJSON } = await render(<IdCard data={data} />);
    // The on-screen SVG gradient uses exactly the shared stops (the print uses them too).
    // react-native-svg flattens the stops to [offset, ARGB int, offset, ARGB int, ...].
    const json = JSON.stringify(toJSON());
    const match = /"type":"RNSVGLinearGradient","props":\{[^}]*"gradient":\[([^\]]*)\]/.exec(json);
    expect(match).not.toBeNull();
    const flat = (match?.[1] ?? '').split(',').map(Number);
    const stops: [number, string, number][] = [];
    for (let i = 0; i < flat.length; i += 2) {
      const argb = flat[i + 1] >>> 0;
      const rgb = `#${(argb & 0xffffff).toString(16).padStart(6, '0').toUpperCase()}`;
      stops.push([flat[i], rgb, Math.round(((argb >>> 24) / 255) * 100) / 100]);
    }
    expect(stops).toEqual([
      [0, '#00274A', 0],
      [0.0775, '#00274A', 0.6],
      [1, '#00274A', 0.7],
    ]);
  });

  it('reads top to bottom in the Verifier order: header, ID, NAME, association, business type, issuer, title, Valid Until', async () => {
    const { toJSON } = await render(<IdCard data={data} />);
    const json = JSON.stringify(toJSON());
    const order = [
      ID_CARD_TITLE_LINES.join('\\n'),
      '"ID NO:"',
      'CEB-VND-2026-0418',
      'ALPHA TESTVENDOR',
      'TEST VENDORS ASSOCIATION',
      'DRY GOODS',
      ID_CARD_ISSUER,
      ID_CARD_ISSUER_TITLE,
      '"Valid Until:"',
      'Nov 24, 2027',
    ].map((text) => json.indexOf(text));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('restores the pre-feature layout: centred photo, full-width centred details, divider, footer beside the QR', async () => {
    await render(<IdCard data={data} />);
    const identity = screen.getByTestId('id-card-identity');
    expect(identity).toHaveStyle({ alignItems: 'center', alignSelf: 'stretch' });
    for (const id of ['id-card-id', 'id-card-name', 'id-card-association', 'id-card-business-type']) {
      expect(identity).toContainElement(screen.getByTestId(id));
      expect(screen.getByTestId(id)).toHaveStyle({ textAlign: 'center' });
    }
    expect(identity).not.toContainElement(screen.getByTestId('id-card-photo-frame'));
    expect(screen.getByTestId('id-card-divider')).toHaveStyle({ backgroundColor: IdCardColors.divider });
    const footer = screen.getByTestId('id-card-footer');
    expect(footer).toHaveStyle({ marginTop: 'auto', flexDirection: 'row', justifyContent: 'space-between' });
    const signatory = screen.getByTestId('id-card-signatory');
    for (const id of ['id-card-issuer', 'id-card-issuer-title', 'id-card-valid']) {
      expect(signatory).toContainElement(screen.getByTestId(id));
    }
    expect(footer.children[1]).toBe(screen.getByTestId('id-card-qr-tile'));
    expect(screen.getByTestId('id-card-issuer')).toHaveStyle({ color: IdCardColors.accent });
    expect(screen.getByTestId('id-card-issuer')).toHaveProp('numberOfLines', 1);
    expect(screen.getByTestId('id-card-issuer-title')).toHaveStyle({ color: IdCardColors.text });
    expect(screen.getByTestId('id-card-business-type')).toHaveStyle({ color: IdCardColors.accent });
  });

  it('sizes the photo and the QR from the shared mm table at any card width', async () => {
    for (const width of [280, 360, 420]) {
      await render(<IdCard data={data} testID="card" />);
      await act(async () => {
        fireEvent(screen.getByTestId('card'), 'layout', layout(width));
      });
      const scale = cardScale(width);
      const photo = StyleSheet.flatten(screen.getByTestId('id-card-photo-frame').props.style);
      const qr = StyleSheet.flatten(screen.getByTestId('id-card-qr-tile').props.style);
      expect(photo).toMatchObject({ width: F.photoSize * scale, borderColor: IdCardColors.accent, borderWidth: F.photoBorder * scale });
      expect(qr).toMatchObject({ backgroundColor: IdCardColors.qrTile, padding: F.qrTilePadding * scale });
      // Revision 9: a tighter tile raised 0.8 mm; Revision 10: the footer text's bottom aligns with the tile's.
      expect(qr.marginBottom).toBeCloseTo(F.qrBottom * scale);
      expect(StyleSheet.flatten(screen.getByTestId('id-card-signatory').props.style).paddingBottom).toBeCloseTo((F.qrBottom + F.metaBottom) * scale);
    }
  });

  it('centres the seal exactly in its ring at any card width (Revision 7)', async () => {
    await render(<IdCard data={data} testID="card" />);
    for (const width of [280, 360, 394.8, 420]) {
      await act(async () => {
        fireEvent(screen.getByTestId('card'), 'layout', layout(width));
      });
      const scale = cardScale(width);
      const seal = screen.getByTestId('id-card-seal');
      const frame = StyleSheet.flatten(seal.props.style);
      // The frame itself is unchanged: 8 mm with a 0.4 mm gold ring.
      expect(frame).toMatchObject({ width: F.sealSize * scale, height: F.sealSize * scale, borderWidth: F.sealRing * scale });
      expect(frame).toMatchObject({ borderColor: IdCardColors.ring, alignItems: 'center', justifyContent: 'center' });
      const image = StyleSheet.flatten(seal.children[0] && typeof seal.children[0] === 'object' ? seal.children[0].props.style : {});
      expect(image.width).toBe(image.height);
      // A whole-px inset each side, so the ring and the image pixel-snap alike.
      const inset = ((frame.width as number) - (image.width as number)) / 2;
      expect(inset).toBeCloseTo(sealInsetPx(scale), 9);
      expect(Number.isInteger(Math.round(inset * 1e6) / 1e6)).toBe(true);
      expect(inset).toBeGreaterThanOrEqual(F.sealRing * scale);
      expect(Math.abs((image.width as number) - (F.sealSize - 2 * F.sealRing - 2 * F.sealPadding) * scale)).toBeLessThanOrEqual(1);
    }
  });

  it('shows the City seal on the left, the CCFAVA name in the middle and the CCFAVA logo on the right (Revision 13)', async () => {
    await render(<IdCard data={data} testID="card" />);
    const seal = screen.getByTestId('id-card-city-seal');
    const logo = screen.getByTestId('id-card-logo');
    expect(seal).toHaveProp('source', expect.arrayContaining([ID_CARD_SEAL]));
    expect(logo).toHaveProp('source', expect.arrayContaining([ID_CARD_LOGO]));
    expect(screen.getByTestId('id-card-seal').children[0]).toBe(seal);
    expect(screen.getByTestId('id-card-logo-ring').children[0]).toBe(logo);
    const header = screen.getByTestId('id-card-header');
    expect(header.children.map((n) => (typeof n === 'object' ? n.props.testID : n))).toEqual(['id-card-seal', 'id-card-title', 'id-card-logo-ring']);
    // Revision 15: the title is absolutely centred across the header.
    expect(StyleSheet.flatten(screen.getByTestId('id-card-title').props.style)).toMatchObject({ textAlign: 'center', position: 'absolute', left: 0, right: 0 });
    // Both rings are the same size and mirrored into the side padding.
    const left = StyleSheet.flatten(screen.getByTestId('id-card-seal').props.style);
    const right = StyleSheet.flatten(screen.getByTestId('id-card-logo-ring').props.style);
    expect(right.width).toBe(left.width);
    expect(right.height).toBe(left.height);
    expect(right.marginRight).toBe(left.marginLeft);
    // Revision 17: both logos sit higher by the same amount.
    expect(left.top).toBeLessThan(0);
    expect(right.top).toBe(left.top);
  });

  it('scales every font with the card width, like the printed card', async () => {
    await render(<IdCard data={data} testID="card" />);
    await act(async () => {
      fireEvent(screen.getByTestId('card'), 'layout', layout(CARD_WIDTH_MM * 5));
    });
    // CARD_WIDTH_MM * 5 px wide = 5 px per mm.
    expect(screen.getByTestId('id-card-issuer')).toHaveStyle({ fontSize: ptToMm(F.issuerPt) * 5 });
    expect(screen.getByTestId('id-card-association')).toHaveStyle({ fontSize: ptToMm(F.associationPt) * 5 });
    expect(screen.getByTestId('id-card-name')).toHaveStyle({ fontSize: ptToMm(NAME_MAX_PT) * 5 });
  });

  it('shows the title near-black and extra bold with a wide white glow (id-card-4x6 Revisions 3-4)', async () => {
    await render(<IdCard data={data} />);
    const title = screen.getByTestId('id-card-title');
    expect(title).toHaveStyle({
      color: '#0B1424',
      fontFamily: FontFamilies.displayExtraBold,
      textShadowColor: 'rgba(255, 255, 255, 0.95)',
      textShadowRadius: 8,
    });
  });

  it('gives every white or gold text the dark text shadow', async () => {
    await render(<IdCard data={data} />);
    for (const id of [
      'id-card-id',
      'id-card-name',
      'id-card-association',
      'id-card-business-type',
      'id-card-valid',
      'id-card-issuer',
      'id-card-issuer-title',
    ]) {
      expect(screen.getByTestId(id)).toHaveStyle(SHADOW);
    }
  });

  it('drops the old labels and the issuer\'s former "Sr." (Revision 6)', async () => {
    await render(<IdCard data={data} />);
    for (const text of ['VENDOR', 'Accredited Vendor', 'CityPass Accreditation', 'CEBU CITY HALL', 'Nestor Dionson Archival Sr.']) {
      expect(screen.queryByText(text)).toBeNull();
    }
  });

  it('encodes exactly the vendor qrToken', async () => {
    await render(<IdCard data={data} />);
    const { d } = qrPathData(createQrMatrix(TOKEN), 1);
    expect(JSON.stringify(screen.toJSON())).toContain(JSON.stringify(d));
  });

  it('encodes the public page link when the setting is on (qr-public-page AC5)', async () => {
    process.env.EXPO_PUBLIC_VENDOR_LINK_ORIGIN = 'https://citypass-portal.expo.app';
    try {
      await render(<IdCard data={data} />);
    } finally {
      delete process.env.EXPO_PUBLIC_VENDOR_LINK_ORIGIN;
    }
    const { d } = qrPathData(createQrMatrix(`https://citypass-portal.expo.app/v#${TOKEN}`), 1);
    expect(JSON.stringify(screen.toJSON())).toContain(JSON.stringify(d));
  });

  it('shows the issue placeholder instead of a QR for a draft without a token', async () => {
    await render(<IdCard data={{ ...data, qrToken: null }} />);
    expect(QR_PLACEHOLDER_TEXT).toBe('QR is generated when the ID is issued');
    expect(screen.getByText(QR_PLACEHOLDER_TEXT)).toBeOnTheScreen();
    expect(screen.queryByTestId('id-card-qr')).toBeNull();
  });

  it('shows the pending-save placeholder while an edited expiry is unsaved', async () => {
    await render(<IdCard data={{ ...data, qrToken: null, qrPlaceholder: QR_PENDING_SAVE_TEXT }} />);
    expect(screen.getByText('New QR is generated when you save')).toBeOnTheScreen();
    expect(screen.queryByText(QR_PLACEHOLDER_TEXT)).toBeNull();
    expect(screen.queryByTestId('id-card-qr')).toBeNull();
  });

  it('uses placeholders for an empty draft', async () => {
    await render(
      <IdCard data={{ ...data, fullName: ' ', associationName: '', businessType: '', expiryDate: '2027-13-01', qrToken: null }} />,
    );
    expect(screen.getByText('VENDOR NAME')).toBeOnTheScreen();
    expect(screen.getByText('Vendor Association')).toBeOnTheScreen();
    expect(screen.getByText('TYPE OF BUSINESS')).toBeOnTheScreen();
    expect(screen.getByTestId('id-card-valid-until')).toHaveTextContent('—');
    expect(screen.getByText(QR_PLACEHOLDER_TEXT)).toBeOnTheScreen();
  });

  it('shows the ID number and the Valid Until date in bold mono (the labels stay regular)', async () => {
    await render(<IdCard data={data} />);
    expect(screen.getByTestId('id-card-vendor-id')).toHaveStyle({ fontFamily: FontFamilies.monoBold });
    expect(screen.getByTestId('id-card-id')).toHaveStyle({ fontFamily: FontFamilies.monoRegular });
    expect(screen.getByTestId('id-card-valid-until')).toHaveStyle({ fontFamily: FontFamilies.monoBold });
    expect(screen.getByTestId('id-card-valid')).toHaveStyle({ fontFamily: FontFamilies.monoRegular });
  });

  it('keeps long names at full size across the card width, and keeps a hyphenated word together', async () => {
    await render(
      <IdCard data={{ ...data, fullName: 'Randolf Omalsa Dini-ay', associationName: 'PLAZA SUGBO VENDORS ASSOCIATION' }} testID="card" />,
    );
    // Fits 2 lines of the full card width at 10 pt; the hyphen is followed by a word joiner.
    expect(screen.getByTestId('id-card-name')).toHaveTextContent('RANDOLF OMALSA DINI-⁠AY');
    expect(screen.getByTestId('id-card-name')).toHaveStyle({ fontSize: ptToMm(NAME_MAX_PT) * cardScale(360), alignSelf: 'stretch' });
    expect(screen.getByTestId('card')).toHaveStyle({ overflow: 'hidden', aspectRatio: CARD_ASPECT_RATIO });
  });

  it('shows a photo inside the gold frame when present', async () => {
    await render(<IdCard data={{ ...data, photoUri: 'data:image/jpeg;base64,AAAA' }} />);
    expect(screen.getByLabelText('Photo of Alpha Testvendor')).toBeOnTheScreen();
    expect(screen.queryByText('AT')).toBeNull();
  });

  it('reports its layout to the caller', async () => {
    const onLayout = jest.fn();
    await render(<IdCard data={data} onLayout={onLayout} testID="card" />);
    await act(async () => {
      fireEvent(screen.getByTestId('card'), 'layout', layout(300));
    });
    expect(onLayout).toHaveBeenCalledTimes(1);
  });
});
