import { Image } from 'expo-image';
import { useId, useMemo, useState } from 'react';
import { Text, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { InitialsAvatar } from '@packages/ui/InitialsAvatar';
import { QrCode } from '@packages/ui/QrCode';

import { ID_CARD_FRONT_BACKGROUND, ID_CARD_LOGO, ID_CARD_SEAL } from '@/constants/id-card-assets';
import { cardNameSizePt, cardScale, DEFAULT_CARD_WIDTH_PX, FRONT_FADE_STOPS } from '@/constants/id-card-layout';
import { Colors, IdCardColors } from '@/constants/theme';
import { formatDisplayDate } from '@/utils/dates';
import {
  cardAssociation,
  cardBusinessType,
  cardName,
  cardQrPlaceholder,
  ID_CARD_ISSUER,
  ID_CARD_ISSUER_TITLE,
  ID_CARD_QR_BORDER,
  ID_CARD_TITLE_LINES,
  QR_PENDING_SAVE_TEXT,
  QR_PLACEHOLDER_TEXT,
  type IdCardData,
} from '@/utils/id-card-html';
import { vendorQrPayload } from '@/utils/vendor-link';

import { frontSizes, styles } from './styles';

export type IdCardProps = {
  data: IdCardData;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** Reports the card's laid-out size, e.g. so the back can match the front's height. */
  onLayout?: (e: LayoutChangeEvent) => void;
};

export { ID_CARD_ISSUER_TITLE, QR_PENDING_SAVE_TEXT, QR_PLACEHOLDER_TEXT };

/**
 * Dark navy fade behind the lower part of the front only (react-native-svg; no gradient
 * dependency): transparent at `F.fadeStart` of the card height, a short ramp to `F.fadeRampOpacity`
 * just above the ID NO line, then `F.fadeOpacity` at the bottom (`FRONT_FADE_STOPS`, shared with print).
 */
function LowerFade() {
  // Unique per card so several cards on one web page do not share a gradient id.
  const gradientId = `idCardFade${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  return (
    <View style={styles.fade} pointerEvents="none" testID="id-card-fade">
      <Svg width="100%" height="100%" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
        <Defs>
          <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            {FRONT_FADE_STOPS.map((stop) => (
              <Stop key={stop.offset} offset={stop.offset} stopColor={IdCardColors.fade} stopOpacity={stop.opacity} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={1} height={1} fill={`url(#${gradientId})`} />
      </Svg>
    </View>
  );
}

/**
 * On-screen 100 x 150 mm vendor ID card front, laid out like the printed card (`buildIdCardsHtml`) and like
 * the pre-feature card that scans in the Verifier: seal + title, the centred gold-framed photo, then
 * full-width centred ID NO, NAME, association and business type, a divider, and the footer (issuer,
 * "Cebu City Mayor", Valid Until) beside the QR tile. The city's official front photo fills the card
 * with no tint over the upper part (seal, title, photo); a dark navy fade darkens only the lower part
 * (from just above the ID NO line down), behind the details, footer and QR (Revision 6). Every
 * size comes from `id-card-layout.ts`, scaled to the measured card width. Fixed colors, so it
 * matches the printed card in both app themes.
 *
 * Reading order (top to bottom) is what the Verifier OCR (`citypass/src/utils/card-ocr.ts`) expects:
 * ID NO, NAME, association, business type, then the issuer, "Cebu City Mayor" and Valid Until.
 */
export function IdCard({ data, style, testID, onLayout: onCardLayout }: IdCardProps) {
  const displayName = data.fullName.trim() || 'Vendor Name';
  const name = cardName(displayName);
  const association = cardAssociation(data);
  const businessType = cardBusinessType(data);
  const validUntil = formatDisplayDate(data.expiryDate) ?? '—';
  // Every size is proportional to the card width (before the first layout: a 360 px card).
  const [width, setWidth] = useState(DEFAULT_CARD_WIDTH_PX);
  const onLayout = (e: LayoutChangeEvent) => {
    const measured = e.nativeEvent.layout.width;
    if (measured > 0) setWidth(measured);
    onCardLayout?.(e);
  };
  const namePt = cardNameSizePt(name);
  const s = useMemo(() => frontSizes(cardScale(width), namePt), [width, namePt]);
  return (
    <View
      testID={testID}
      onLayout={onLayout}
      style={[styles.card, style]}
      accessibilityLabel={`ID card preview for ${displayName}`}>
      <Image
        source={ID_CARD_FRONT_BACKGROUND}
        contentFit="cover"
        contentPosition="top"
        style={styles.fill}
        accessible={false}
        testID="id-card-background"
      />
      <LowerFade />
      <View style={[styles.content, s.content]}>
        <View style={[styles.hero, s.hero]}>
          <View style={[styles.header, s.header]} testID="id-card-header">
            <View style={[styles.seal, s.seal]} testID="id-card-seal">
              <Image
                source={ID_CARD_SEAL}
                contentFit="contain"
                style={{ width: s.sealInnerPx, height: s.sealInnerPx, flexShrink: 0 }}
                accessible={false}
                testID="id-card-city-seal"
              />
            </View>
            <Text style={[styles.title, s.title]} testID="id-card-title">
              {ID_CARD_TITLE_LINES.join('\n')}
            </Text>
            <View style={[styles.seal, s.sealRight]} testID="id-card-logo-ring">
              <Image
                source={ID_CARD_LOGO}
                contentFit="contain"
                style={{ width: s.sealInnerPx, height: s.sealInnerPx, flexShrink: 0 }}
                accessible={false}
                testID="id-card-logo"
              />
            </View>
          </View>
          <View style={[styles.photoFrame, s.photoFrame]} testID="id-card-photo-frame">
            {data.photoUri ? (
              <Image
                source={{ uri: data.photoUri }}
                contentFit="cover"
                accessibilityLabel={`Photo of ${displayName}`}
                style={s.photo}
              />
            ) : (
              <InitialsAvatar name={data.fullName} size={s.photoInnerPx} palette={Colors.light} style={styles.initials} />
            )}
          </View>
        </View>
        <View style={[styles.identity, s.identity]} testID="id-card-identity">
          <Text style={[styles.idLine, s.idLine]} testID="id-card-id">
            ID NO:{' '}
            <Text testID="id-card-vendor-id" style={styles.idValue}>
              {data.vendorId}
            </Text>
          </Text>
          <Text style={[styles.name, s.name]} testID="id-card-name">
            {name}
          </Text>
          <Text style={[styles.association, s.association]} testID="id-card-association">
            {association}
          </Text>
          <Text style={[styles.businessType, s.businessType]} testID="id-card-business-type">
            {businessType}
          </Text>
        </View>
        <View style={[styles.divider, s.divider]} testID="id-card-divider" />
        <View style={[styles.footer, s.footer]} testID="id-card-footer">
          <View style={[styles.meta, s.meta]} testID="id-card-signatory">
            {/* One line, so OCR reads the issuer as a single line. */}
            <Text style={[styles.issuer, s.issuer]} numberOfLines={1} testID="id-card-issuer">
              {ID_CARD_ISSUER}
            </Text>
            <Text style={[styles.issuerTitle, s.issuerTitle]} testID="id-card-issuer-title">
              {ID_CARD_ISSUER_TITLE}
            </Text>
            <Text style={[styles.validLine, s.validLine]} testID="id-card-valid">
              Valid Until:{' '}
              <Text testID="id-card-valid-until" style={styles.validValue}>
                {validUntil}
              </Text>
            </Text>
          </View>
          <View style={[styles.qrTile, s.qrTile]} testID="id-card-qr-tile">
            {data.qrToken ? (
              <QrCode
                testID="id-card-qr"
                size={s.qrPx}
                payload={vendorQrPayload(data.qrToken)}
                quietZone={ID_CARD_QR_BORDER}
              />
            ) : (
              <View style={[styles.qrPlaceholder, s.qrPlaceholder]}>
                <Text style={[styles.qrPlaceholderText, s.qrPlaceholderText]}>{cardQrPlaceholder(data)}</Text>
              </View>
            )}
          </View>
        </View>
      </View>
    </View>
  );
}
