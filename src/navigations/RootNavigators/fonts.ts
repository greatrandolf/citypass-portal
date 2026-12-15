import { Poppins_400Regular } from '@expo-google-fonts/poppins/400Regular';
import { Poppins_400Regular_Italic } from '@expo-google-fonts/poppins/400Regular_Italic';
import { Poppins_600SemiBold } from '@expo-google-fonts/poppins/600SemiBold';
import { Poppins_700Bold } from '@expo-google-fonts/poppins/700Bold';
import { RadioCanadaBig_400Regular } from '@expo-google-fonts/radio-canada-big/400Regular';
import { RadioCanadaBig_500Medium } from '@expo-google-fonts/radio-canada-big/500Medium';
import { RadioCanadaBig_600SemiBold } from '@expo-google-fonts/radio-canada-big/600SemiBold';
import { RadioCanadaBig_700Bold } from '@expo-google-fonts/radio-canada-big/700Bold';
import { RedHatMono_400Regular } from '@expo-google-fonts/red-hat-mono/400Regular';
import { RedHatMono_500Medium } from '@expo-google-fonts/red-hat-mono/500Medium';
import { RedHatMono_600SemiBold } from '@expo-google-fonts/red-hat-mono/600SemiBold';
import { RedHatMono_700Bold } from '@expo-google-fonts/red-hat-mono/700Bold';
import { WixMadeforDisplay_600SemiBold } from '@expo-google-fonts/wix-madefor-display/600SemiBold';
import { WixMadeforDisplay_700Bold } from '@expo-google-fonts/wix-madefor-display/700Bold';
import { WixMadeforDisplay_800ExtraBold } from '@expo-google-fonts/wix-madefor-display/800ExtraBold';

import { FontFamilies } from '@/constants/theme';

/** Font assets keyed by the weight-specific family names used in `Typography`. */
export const APP_FONTS = {
  [FontFamilies.displaySemiBold]: WixMadeforDisplay_600SemiBold,
  [FontFamilies.displayBold]: WixMadeforDisplay_700Bold,
  [FontFamilies.displayExtraBold]: WixMadeforDisplay_800ExtraBold,
  [FontFamilies.bodyRegular]: RadioCanadaBig_400Regular,
  [FontFamilies.bodyMedium]: RadioCanadaBig_500Medium,
  [FontFamilies.bodySemiBold]: RadioCanadaBig_600SemiBold,
  [FontFamilies.bodyBold]: RadioCanadaBig_700Bold,
  [FontFamilies.monoRegular]: RedHatMono_400Regular,
  [FontFamilies.monoMedium]: RedHatMono_500Medium,
  [FontFamilies.monoSemiBold]: RedHatMono_600SemiBold,
  [FontFamilies.monoBold]: RedHatMono_700Bold,
  [FontFamilies.cardRegular]: Poppins_400Regular,
  [FontFamilies.cardItalic]: Poppins_400Regular_Italic,
  [FontFamilies.cardSemiBold]: Poppins_600SemiBold,
  [FontFamilies.cardBold]: Poppins_700Bold,
};
