import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { Text, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';

import { ID_CARD_BACK_BACKGROUND } from '@/constants/id-card-assets';
import { cardScale, DEFAULT_CARD_WIDTH_PX } from '@/constants/id-card-layout';
import {
  cardEmergencyContact,
  cardTerms,
  ID_CARD_BACK_SIGNATORY,
  ID_CARD_BACK_SIGNATORY_OFFICE,
  ID_CARD_BACK_SIGNATORY_OFFICE_LONG,
  ID_CARD_EMERGENCY_LABEL,
  ID_CARD_TERMS_TITLE,
  ID_CARD_WRITE_IN_LABELS,
  type IdCardData,
} from '@/utils/id-card-html';

import { backSizes, styles } from './styles';

export type IdCardBackProps = {
  data: IdCardData;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** A blank line for officers to hand-write a missing emergency detail. */
function WriteIn({ label, style, testID }: { label: string; style: StyleProp<ViewStyle>; testID: string }) {
  return <View role="img" accessibilityLabel={label} testID={testID} style={[styles.writeIn, style]} />;
}

/**
 * On-screen back of the CR80 vendor ID card: emergency contact over the photo band, "ID Terms of
 * Use" for the vendor's association, and the City Market signatory, on the city's official back
 * image (photo band at the top, flat light blue below) under the same dark navy tint as the front
 * (`CARD_TINT_OPACITY`), no fade. Styled like the user's sample: Poppins, white text and gold
 * headings with a subtle dark shadow. Every size comes from `id-card-layout.ts`, scaled to the
 * measured card width. Fixed colors, so it matches the printed back in both app themes.
 */
export function IdCardBack({ data, style, testID }: IdCardBackProps) {
  const displayName = data.fullName.trim() || 'Vendor Name';
  const contact = cardEmergencyContact(data);
  const terms = cardTerms(data);
  // Every size is proportional to the card width (before the first layout: a 360 px card).
  const [width, setWidth] = useState(DEFAULT_CARD_WIDTH_PX);
  const onLayout = (e: LayoutChangeEvent) => {
    const measured = e.nativeEvent.layout.width;
    if (measured > 0) setWidth(measured);
  };
  const s = useMemo(() => backSizes(cardScale(width)), [width]);
  return (
    <View
      testID={testID}
      onLayout={onLayout}
      style={[styles.card, style]}
      accessibilityLabel={`ID card back for ${displayName}`}>
      <Image
        source={ID_CARD_BACK_BACKGROUND}
        contentFit="cover"
        contentPosition="top"
        style={styles.fill}
        accessible={false}
        testID="id-card-back-background"
      />
      <View style={styles.tint} pointerEvents="none" testID="id-card-back-tint" />
      <View style={[styles.content, s.content]}>
        <View style={[styles.ice, s.ice]} testID="id-card-back-emergency">
          <Text style={[styles.iceLabel, s.iceLabel]}>{ID_CARD_EMERGENCY_LABEL}</Text>
          {contact.name ? (
            <Text style={[styles.iceName, s.iceName]} testID="id-card-back-contact-name">
              {contact.name}
            </Text>
          ) : (
            <WriteIn label={ID_CARD_WRITE_IN_LABELS.name} style={s.writeIn} testID="id-card-back-write-in-name" />
          )}
          {contact.address ? (
            <Text style={[styles.iceLine, s.iceLine]} testID="id-card-back-contact-address">
              {contact.address}
            </Text>
          ) : (
            <WriteIn label={ID_CARD_WRITE_IN_LABELS.address} style={s.writeIn} testID="id-card-back-write-in-address" />
          )}
          {contact.number ? (
            <Text style={[styles.iceLine, s.iceLine]} testID="id-card-back-contact-number">
              {contact.number}
            </Text>
          ) : (
            <WriteIn label={ID_CARD_WRITE_IN_LABELS.number} style={s.writeIn} testID="id-card-back-write-in-number" />
          )}
        </View>
        <View style={[styles.terms, s.terms]} testID="id-card-back-terms">
          <Text accessibilityRole="header" style={[styles.termsTitle, s.termsTitle]} testID="id-card-back-terms-title">
            {ID_CARD_TERMS_TITLE}
          </Text>
          <View style={[styles.bullets, s.bullets]} role="list" testID="id-card-back-terms-list">
            {terms.map((term, index) => (
              <View key={index} style={[styles.bulletRow, s.bulletRow]} role="listitem" testID={`id-card-back-term-${index + 1}`}>
                <Text style={[styles.bulletMark, s.bullet]} aria-hidden>
                  •
                </Text>
                <Text style={[styles.bulletText, s.bullet]}>{term}</Text>
              </View>
            ))}
          </View>
        </View>
        <View style={styles.sign} testID="id-card-back-signatory">
          <Text style={[styles.signName, s.signName]} testID="id-card-back-signatory-name">
            {ID_CARD_BACK_SIGNATORY}
          </Text>
          <Text style={[styles.signOffice, s.signOffice]}>{ID_CARD_BACK_SIGNATORY_OFFICE}</Text>
          <Text style={[styles.signOfficeLong, s.signOfficeLong]}>{ID_CARD_BACK_SIGNATORY_OFFICE_LONG}</Text>
        </View>
      </View>
    </View>
  );
}
