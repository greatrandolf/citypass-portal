import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { StyleSheet } from 'react-native';

import { ID_CARD_BACK_BACKGROUND } from '@/constants/id-card-assets';
import {
  CARD_ASPECT_RATIO,
  CARD_HEIGHT_MM,
  CARD_TINT_OPACITY,
  cardScale,
  IdCardBackLayout as B,
  ptToMm,
} from '@/constants/id-card-layout';
import { FontFamilies, IdCardColors } from '@/constants/theme';

import {
  ID_CARD_BACK_SIGNATORY_OFFICE,
  ID_CARD_BACK_SIGNATORY_OFFICE_LONG,
  ID_CARD_EMERGENCY_LABEL,
  ID_CARD_TERMS_TITLE,
  ID_CARD_WRITE_IN_LABELS,
  IdCardBack,
} from '..';

// Synthetic test data only.
const data = {
  vendorId: 'CEB-VND-2026-0418',
  fullName: 'Alpha Testvendor',
  associationName: 'PLAZA TESTA VENDORS ASSOCIATION',
  associationCode: 'PTVA',
  businessType: 'Dry goods',
  expiryDate: '2027-11-24',
  photoUri: null,
  qrToken: null,
  emergencyContactName: 'Testo Contacta',
  emergencyContactAddress: 'Test Lane 3',
  emergencyContactNumber: '09180001111',
};

describe('IdCardBack (AC1, AC2, AC6)', () => {
  it('shows the sample layout in order with the vendor association and emergency contact', async () => {
    const { toJSON } = await render(<IdCardBack data={data} />);
    const json = JSON.stringify(toJSON());
    const order = [
      ID_CARD_EMERGENCY_LABEL,
      'TESTO CONTACTA',
      'Test Lane 3',
      '0918-000-1111',
      ID_CARD_TERMS_TITLE,
      'renewed as required by the Plaza Testa Vendors Association (PTVA).',
      'within the designated Plaza Testa vending area.',
      'reported immediately to the PTVA officers for proper documentation and replacement.',
      ID_CARD_BACK_SIGNATORY_OFFICE,
      ID_CARD_BACK_SIGNATORY_OFFICE_LONG,
    ].map((text) => json.indexOf(text));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(screen.getByRole('header', { name: ID_CARD_TERMS_TITLE })).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^id-card-back-term-\d$/)).toHaveLength(3);
    expect(screen.queryByTestId('id-card-back-write-in-name')).toBeNull();
    expect(screen.getByLabelText('ID card back for Alpha Testvendor')).toBeOnTheScreen();
  });

  it('styles the back like the sample: Poppins, white text, gold headings, all with a subtle dark shadow', async () => {
    const { toJSON } = await render(<IdCardBack data={data} />);
    // Every rendered Text node's color and font.
    const texts: { color?: unknown; fontFamily?: unknown; textShadowColor?: unknown }[] = [];
    const walk = (node: unknown): void => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) return node.forEach(walk);
      const n = node as { type?: string; props?: { style?: unknown }; children?: unknown };
      if (n.type === 'Text') texts.push(StyleSheet.flatten(n.props?.style as never) ?? {});
      walk(n.children);
    };
    walk(toJSON());
    expect(texts.length).toBeGreaterThan(10);
    // No navy text: white, and gold for the two headings.
    expect(new Set(texts.map((t) => t.color))).toEqual(new Set([IdCardColors.text, IdCardColors.accent]));
    expect(IdCardColors.text).toBe('#FFFFFF');
    expect(IdCardColors.backBase).toBe('#87CEF5');
    // Poppins only.
    for (const t of texts) expect(String(t.fontFamily)).toMatch(/^Poppins_/);
    // The subtle dark shadow on every text.
    expect(new Set(texts.map((t) => t.textShadowColor))).toEqual(new Set([IdCardColors.backTextShadow]));
    expect(screen.getByText(ID_CARD_EMERGENCY_LABEL)).toHaveStyle({ fontFamily: FontFamilies.cardRegular, color: IdCardColors.text });
    expect(screen.getByTestId('id-card-back-contact-name')).toHaveStyle({ fontFamily: FontFamilies.cardBold, color: IdCardColors.text });
    expect(screen.getByTestId('id-card-back-contact-address')).toHaveStyle({ fontFamily: FontFamilies.cardRegular });
    expect(screen.getByTestId('id-card-back-contact-number')).toHaveStyle({ fontFamily: FontFamilies.cardRegular });
    expect(screen.getByTestId('id-card-back-terms-title')).toHaveStyle({
      fontFamily: FontFamilies.cardSemiBold,
      color: IdCardColors.accent,
      textAlign: 'center',
    });
    // id-card-4x6: the signatory's name is no longer shown, only the office.
    expect(screen.queryByTestId('id-card-back-signatory-name')).toBeNull();
    expect(screen.queryByText('Unique B. Enoc')).toBeNull();
    expect(screen.getByText(ID_CARD_BACK_SIGNATORY_OFFICE)).toHaveStyle({ fontFamily: FontFamilies.cardSemiBold, color: IdCardColors.text });
    expect(screen.getByText(ID_CARD_BACK_SIGNATORY_OFFICE_LONG)).toHaveStyle({ fontFamily: FontFamilies.cardItalic });
    // Bullets: left-aligned white text with white dots.
    const term = screen.getByTestId('id-card-back-term-1');
    expect(term).toHaveStyle({ flexDirection: 'row' });
    expect(screen.getAllByText('•', { includeHiddenElements: true })[0]).toHaveStyle({ color: IdCardColors.text });
  });

  it('shows write-in lines for a blank emergency contact, never "undefined" or "null"', async () => {
    const { toJSON } = await render(
      <IdCardBack data={{ ...data, emergencyContactName: null, emergencyContactAddress: '  ', emergencyContactNumber: '' }} />,
    );
    expect(screen.getByLabelText(ID_CARD_WRITE_IN_LABELS.name)).toBeOnTheScreen();
    expect(screen.getByLabelText(ID_CARD_WRITE_IN_LABELS.address)).toBeOnTheScreen();
    expect(screen.getByLabelText(ID_CARD_WRITE_IN_LABELS.number)).toBeOnTheScreen();
    expect(screen.getByTestId('id-card-back-write-in-name')).toHaveStyle({ borderBottomColor: IdCardColors.writeInLine });
    // White write-in lines, like the white text.
    expect(IdCardColors.writeInLine).toBe(IdCardColors.text);
    expect(screen.queryByTestId('id-card-back-contact-name')).toBeNull();
    const json = JSON.stringify(toJSON());
    expect(json).not.toMatch(/undefined|"null"/);
    expect(screen.getByText(ID_CARD_EMERGENCY_LABEL)).toBeOnTheScreen();
  });

  it('keeps a readable draft without an association', async () => {
    await render(<IdCardBack data={{ ...data, fullName: '', associationName: '', associationCode: '' }} />);
    expect(screen.getByTestId('id-card-back-term-1')).toHaveTextContent(/required by the Vendor Association\.$/);
    expect(screen.getByTestId('id-card-back-term-3')).toHaveTextContent(/to the association officers/);
    expect(screen.getByLabelText('ID card back for Vendor Name')).toBeOnTheScreen();
  });

  it('uses the official back image as a cover, with no fade, and the front card size (AC5, AC7)', async () => {
    const { toJSON } = await render(<IdCardBack data={data} testID="back" />);
    expect(screen.getByTestId('back')).toHaveStyle({
      backgroundColor: IdCardColors.backBase,
      borderColor: IdCardColors.border,
      aspectRatio: CARD_ASPECT_RATIO,
      maxWidth: 420,
      width: '100%',
      overflow: 'hidden',
    });
    const background = screen.getByTestId('id-card-back-background');
    expect(background).toHaveProp('source', expect.arrayContaining([ID_CARD_BACK_BACKGROUND]));
    expect(background).toHaveProp('contentFit', 'cover');
    expect(JSON.stringify(toJSON())).not.toMatch(/LinearGradient|linearGradient|idCardFade/);
  });

  it('darkens the whole back a little with the same navy tint as the front, under the text (Revision 3)', async () => {
    const { toJSON } = await render(<IdCardBack data={data} />);
    const tint = screen.getByTestId('id-card-back-tint');
    expect(tint).toHaveStyle({
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: IdCardColors.tint,
      opacity: CARD_TINT_OPACITY,
    });
    expect(tint).toHaveProp('pointerEvents', 'none');
    const json = JSON.stringify(toJSON());
    expect(json.indexOf('"id-card-back-background"')).toBeLessThan(json.indexOf('"id-card-back-tint"'));
    expect(json.indexOf('"id-card-back-tint"')).toBeLessThan(json.indexOf('"id-card-back-emergency"'));
  });

  it('scales with the card width and starts the emergency block over the photo band, in the top 10%', async () => {
    for (const width of [280, 360, 420]) {
      await render(<IdCardBack data={data} testID="back" />);
      await act(async () => {
        fireEvent(screen.getByTestId('back'), 'layout', { nativeEvent: { layout: { width, height: width / CARD_ASPECT_RATIO, x: 0, y: 0 } } });
      });
      const scale = cardScale(width);
      const content = StyleSheet.flatten(screen.getByTestId('id-card-back-emergency').parent!.props.style);
      expect(content.paddingTop / (CARD_HEIGHT_MM * scale)).toBeLessThanOrEqual(0.1);
      expect(screen.getByTestId('id-card-back-terms-title')).toHaveStyle({ fontSize: ptToMm(B.termsTitlePt) * scale });
      expect(screen.getByTestId('id-card-back-contact-name')).toHaveStyle({ fontSize: ptToMm(B.iceNamePt) * scale });
      expect(screen.getByTestId('id-card-back-terms-list')).toHaveStyle({ gap: B.bulletsGap * scale });
    }
  });
});
