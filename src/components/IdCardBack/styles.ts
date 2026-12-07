import { StyleSheet } from 'react-native';

import {
  BACK_TEXT_SHADOW_PX,
  CARD_ASPECT_RATIO,
  CARD_TINT_OPACITY,
  IdCardBackLayout as B,
  ptToMm,
} from '@/constants/id-card-layout';
import { Fonts, IdCardColors as c, Radius, Shadows } from '@/constants/theme';

/** Subtle dark shadow under every white or gold back text (white alone is faint on the light blue). */
const shadow = {
  textShadowColor: c.backTextShadow,
  textShadowOffset: BACK_TEXT_SHADOW_PX.offset,
  textShadowRadius: BACK_TEXT_SHADOW_PX.radius,
} as const;

/**
 * Fixed card colors (`IdCardColors`), identical in light and dark app themes, styled like the user's
 * sample: Poppins, white text and gold headings, each with the subtle dark shadow. Sizes: `backSizes`.
 */
export const styles = StyleSheet.create({
  /** Same size, radius, border and shadow as the front (`IdCard`); the aspect ratio is the minimum. */
  card: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    aspectRatio: CARD_ASPECT_RATIO,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.backBase,
    overflow: 'hidden',
    boxShadow: Shadows.card,
  },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  /** Dark navy tint over the whole background image, the same as the front and the print. */
  tint: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: c.tint, opacity: CARD_TINT_OPACITY },
  content: { flexGrow: 1, alignItems: 'center', minWidth: 0 },
  ice: { alignItems: 'center', alignSelf: 'stretch', minWidth: 0 },
  iceLabel: { maxWidth: `${B.iceLabelWidthPct}%`, fontFamily: Fonts.card, color: c.text, textAlign: 'center', ...shadow },
  iceName: { fontFamily: Fonts.cardBold, color: c.text, textAlign: 'center', ...shadow },
  iceLine: { fontFamily: Fonts.card, color: c.text, textAlign: 'center', ...shadow },
  writeIn: { width: `${B.writeInWidthPct}%`, borderBottomColor: c.writeInLine },
  terms: { alignItems: 'center', alignSelf: 'stretch', minWidth: 0 },
  termsTitle: { fontFamily: Fonts.cardSemiBold, color: c.accent, textAlign: 'center', ...shadow },
  bullets: { alignSelf: 'stretch', minWidth: 0 },
  bulletRow: { flexDirection: 'row', minWidth: 0 },
  bulletMark: { fontFamily: Fonts.card, color: c.text, ...shadow },
  bulletText: {
    fontFamily: Fonts.card,
    color: c.text,
    textAlign: 'left',
    flexShrink: 1,
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 0,
    ...shadow,
  },
  sign: { marginTop: 'auto', alignItems: 'center' },
  signName: { fontFamily: Fonts.cardSemiBold, color: c.accent, textAlign: 'center', ...shadow },
  signOffice: { fontFamily: Fonts.cardSemiBold, color: c.text, textAlign: 'center', ...shadow },
  signOfficeLong: { fontFamily: Fonts.cardItalic, color: c.text, textAlign: 'center', ...shadow },
});

/**
 * Every back size for a card `scale` px per mm wide (`cardScale(width)`), from the shared mm/pt
 * table in `id-card-layout.ts`, so the preview matches the printed back at any width.
 */
export function backSizes(scale: number) {
  const mm = (value: number) => value * scale;
  const font = (pt: number, lineHeight: number) => ({ fontSize: mm(ptToMm(pt)), lineHeight: mm(ptToMm(pt) * lineHeight) });
  return StyleSheet.create({
    content: {
      gap: mm(B.sectionGap),
      paddingHorizontal: mm(B.padX),
      paddingTop: mm(B.padTop),
      paddingBottom: mm(B.padBottom),
    },
    ice: { gap: mm(B.iceGap) },
    iceLabel: font(B.iceLabelPt, B.bodyLineHeight),
    iceName: { ...font(B.iceNamePt, B.iceNameLineHeight), marginTop: mm(B.iceGap) },
    iceLine: font(B.iceLinePt, B.bodyLineHeight),
    writeIn: { height: mm(B.writeInHeight), borderBottomWidth: mm(B.writeInStroke) },
    terms: { gap: mm(B.termsGap) },
    termsTitle: font(B.termsTitlePt, B.titleLineHeight),
    bullets: { gap: mm(B.bulletsGap) },
    bulletRow: { gap: mm(B.bulletIndent / 2) },
    bullet: font(B.bulletPt, B.bulletLineHeight),
    signName: font(B.signNamePt, B.titleLineHeight),
    signOffice: font(B.signOfficePt, B.bodyLineHeight),
    signOfficeLong: font(B.signOfficeLongPt, B.bodyLineHeight),
  });
}
