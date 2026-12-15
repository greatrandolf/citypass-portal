import { Platform, StyleSheet, type TextStyle } from 'react-native';

import {
  CARD_ASPECT_RATIO,
  FRONT_TEXT_SHADOW_PX,
  IdCardFrontLayout as F,
  ptToMm,
  sealInsetPx,
  TITLE_SHADOW_PX,
} from '@/constants/id-card-layout';
import { Fonts, IdCardColors as c, Radius, Shadows } from '@/constants/theme';

/** Dark shadow under every white or gold text on the front (the official photo is pale). */
const shadow = {
  textShadowColor: c.textShadow,
  textShadowOffset: FRONT_TEXT_SHADOW_PX.offset,
  textShadowRadius: FRONT_TEXT_SHADOW_PX.radius,
} as const;

/**
 * Web only: the title's white glow as a CSS layer list (tight, medium, then the wide
 * `TITLE_SHADOW_PX` layer) so it reads as wide as in print (Revision 4). Native keeps the single
 * `textShadow*` layer.
 */
const titleGlowWeb = (Platform.OS === 'web'
  ? {
      textShadow: `0 0 2px ${c.titleShadow}, 0 1px 4px ${c.titleShadow}, ${TITLE_SHADOW_PX.offset.width}px ${TITLE_SHADOW_PX.offset.height}px ${TITLE_SHADOW_PX.radius}px ${c.titleShadow}`,
    }
  : {}) as TextStyle;

/** Fixed card colors (`IdCardColors`), identical in light and dark app themes. Sizes: `frontSizes`. */
export const styles = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    aspectRatio: CARD_ASPECT_RATIO,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: c.border,
    /** Shown only while the official photo is missing, so the white text stays legible. */
    backgroundColor: c.frontBase,
    overflow: 'hidden',
    boxShadow: Shadows.card,
  },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  /** The lower-part fade: from `F.fadeStart` of the card height to the bottom edge (no full-card tint). */
  fade: { position: 'absolute', top: `${Math.round(F.fadeStart * 10000) / 100}%`, right: 0, bottom: 0, left: 0 },
  content: { flex: 1 },
  hero: { alignItems: 'center' },
  /** The logos sit at the two edges; the title is absolutely centred over the header (Revision 15). */
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch' },
  /**
   * Flex-centred so the seal stays centred in its ring: browsers snap the ring's border width down
   * to whole device pixels (2.67 px -> 2 px), which leaves the padding box larger than the image.
   */
  seal: { borderRadius: Radius.full, borderColor: c.ring, backgroundColor: c.seal, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  title: { position: 'absolute', left: 0, right: 0, fontFamily: Fonts.displayExtraBold, color: c.title, textAlign: 'center', textShadowColor: c.titleShadow, textShadowOffset: TITLE_SHADOW_PX.offset, textShadowRadius: TITLE_SHADOW_PX.radius, ...titleGlowWeb },
  photoFrame: { borderColor: c.accent, backgroundColor: c.seal, overflow: 'hidden', flexShrink: 0 },
  initials: { borderWidth: 0, borderRadius: 0 },
  /** ID NO, NAME, association and business type: centred, full card width. */
  identity: { alignItems: 'center', alignSelf: 'stretch', minWidth: 0 },
  idLine: { fontFamily: Fonts.monoRegular, color: c.text, textAlign: 'center', ...shadow },
  idValue: { fontFamily: Fonts.monoBold, fontVariant: ['tabular-nums'] },
  name: { alignSelf: 'stretch', fontFamily: Fonts.display, color: c.text, textAlign: 'center', ...shadow },
  association: { fontFamily: Fonts.bodySemiBold, color: c.text, textAlign: 'center', ...shadow },
  businessType: { fontFamily: Fonts.bodySemiBold, color: c.accent, textAlign: 'center', ...shadow },
  divider: { backgroundColor: c.divider, flexShrink: 0 },
  footer: { marginTop: 'auto', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  meta: { flexShrink: 1, minWidth: 0 },
  issuer: { fontFamily: Fonts.bodyBold, color: c.accent, ...shadow },
  issuerTitle: { fontFamily: Fonts.bodySemiBold, color: c.text, ...shadow },
  validLine: { fontFamily: Fonts.monoRegular, color: c.text, ...shadow },
  /** The expiry date itself is bold (the "Valid Until:" label stays regular). */
  validValue: { fontFamily: Fonts.monoBold, fontVariant: ['tabular-nums'] },
  qrTile: { backgroundColor: c.qrTile, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  qrPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  qrPlaceholderText: { fontFamily: Fonts.bodyMedium, color: c.qrPlaceholderText, textAlign: 'center' },
});

/**
 * Every front size for a card `scale` px per mm wide (`cardScale(width)`), from the shared mm/pt
 * table in `id-card-layout.ts`, so the preview matches the printed card at any width.
 */
export function frontSizes(scale: number, namePt: number) {
  const mm = (value: number) => value * scale;
  const font = (pt: number, lineHeight: number) => ({ fontSize: mm(ptToMm(pt)), lineHeight: mm(ptToMm(pt) * lineHeight) });
  const photoInner = F.photoSize - 2 * F.photoBorder;
  return {
    /** Frame size minus a whole-px inset each side, so the seal centres exactly in its ring. */
    sealInnerPx: mm(F.sealSize) - 2 * sealInsetPx(scale),
    photoInnerPx: mm(photoInner),
    qrPx: mm(F.qrSize),
    ...StyleSheet.create({
      content: { paddingHorizontal: mm(F.padX), paddingTop: mm(F.padTop), paddingBottom: mm(F.padBottom) },
      hero: { gap: mm(F.heroGap) },
      header: { height: mm(F.headerHeight) },
      seal: { width: mm(F.sealSize), height: mm(F.sealSize), top: mm(F.sealDrop), marginLeft: -mm(F.sealShiftLeft), borderWidth: mm(F.sealRing), padding: mm(F.sealPadding) },
      /** The right logo mirrors the left one. */
      sealRight: { width: mm(F.sealSize), height: mm(F.sealSize), top: mm(F.sealDrop), marginRight: -mm(F.sealShiftLeft), borderWidth: mm(F.sealRing), padding: mm(F.sealPadding) },
      /** Vertically centred in the header: three lines of the title. */
      title: { ...font(F.titlePt, F.titleLineHeight), top: mm((F.headerHeight - 3 * ptToMm(F.titlePt) * F.titleLineHeight) / 2) },
      photoFrame: {
        width: mm(F.photoSize),
        height: mm(F.photoSize),
        borderWidth: mm(F.photoBorder),
        borderRadius: mm(F.photoRadius),
      },
      photo: { width: mm(photoInner), height: mm(photoInner) },
      identity: { marginTop: mm(F.identityTop), gap: mm(F.identityGap) },
      idLine: { ...font(F.idPt, F.detailLineHeight), letterSpacing: mm(ptToMm(F.idLetterSpacingPt)) },
      name: font(namePt, F.nameLineHeight),
      association: font(F.associationPt, F.detailLineHeight),
      businessType: font(F.businessPt, F.detailLineHeight),
      divider: { height: Math.max(1, mm(F.dividerHeight)), marginTop: mm(F.dividerTop) },
      footer: { paddingTop: mm(F.footerTop), gap: mm(F.footerGap) },
      issuer: font(F.issuerPt, F.footerLineHeight),
      issuerTitle: font(F.issuerTitlePt, F.footerLineHeight),
      validLine: { ...font(F.validPt, F.footerLineHeight), marginTop: mm(F.validTop) },
      meta: { paddingBottom: mm(F.qrBottom + F.metaBottom) },
      qrTile: { marginBottom: mm(F.qrBottom), padding: mm(F.qrTilePadding), borderRadius: mm(F.qrTileRadius) },
      qrPlaceholder: { width: mm(F.qrSize), height: mm(F.qrSize) },
      qrPlaceholderText: font(F.qrPlaceholderPt, 1.25),
    }),
  };
}
