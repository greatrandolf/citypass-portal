/**
 * CityPass Cebu design tokens.
 *
 * Colors are the Material 3 roles from `ui-ux/vendor-management/code.html`, renamed to camelCase.
 * This is the only file in the app that may contain hex color literals (the ID-card print HTML
 * reads its colors from `Colors.light`).
 */

import '@/global.css';

import { Platform, type TextStyle } from 'react-native';

const light = {
  primary: '#00274A',
  onPrimary: '#FFFFFF',
  primaryContainer: '#0B3D6B',
  onPrimaryContainer: '#D3E4FF',
  secondary: '#845400',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#FEB64F',
  onSecondaryContainer: '#462B00',
  tertiary: '#3F1D00',
  onTertiary: '#FFFFFF',
  tertiaryContainer: '#5F2F00',
  onTertiaryContainer: '#FFDCC4',
  error: '#BA1A1A',
  onError: '#FFFFFF',
  errorContainer: '#FFDAD6',
  onErrorContainer: '#93000A',
  background: '#F9F9FD',
  onBackground: '#1A1C1F',
  surface: '#F9F9FD',
  surfaceDim: '#DADADE',
  surfaceBright: '#FFFFFF',
  surfaceContainerLowest: '#FFFFFF',
  surfaceContainerLow: '#F3F3F8',
  surfaceContainer: '#EEEDF2',
  surfaceContainerHigh: '#E8E8EC',
  surfaceContainerHighest: '#E2E2E6',
  onSurface: '#1A1C1F',
  surfaceVariant: '#DFE2EC',
  onSurfaceVariant: '#42474F',
  outline: '#737780',
  outlineVariant: '#C3C6D0',
  inverseSurface: '#2F3034',
  inverseOnSurface: '#F1F0F5',
  inversePrimary: '#A2C9FF',
  success: '#166534',
  onSuccess: '#FFFFFF',
  successContainer: '#DCFCE7',
  onSuccessContainer: '#14532D',
  warning: '#92400E',
  onWarning: '#FFFFFF',
  warningContainer: '#FEF3C7',
  onWarningContainer: '#78350F',
  /** Scrim behind modal sheets. */
  scrim: 'rgba(0, 0, 0, 0.45)',
  /** QR modules are always printed dark on white, in every theme. */
  qrDark: '#000000',
  qrLight: '#FFFFFF',
  /**
   * A deactivated vendor's queue row (vendor-deactivate AC12): light red rgb(255, 218, 214) with dark red
   * text, icons, borders and previewed bar (#93000A, 7.24:1; white was tried and was unreadable). A
   * previewed row keeps this base red (its left bar marks it); only a press deepens it (#FFC4BD,
   * 6.18:1). Same in both themes.
   */
  deactivatedRow: '#FFDAD6',
  deactivatedRowPressed: '#FFC4BD',
  onDeactivatedRow: '#93000A',
  /**
   * The open editor of a deactivated vendor (AC12): light red rgb(255, 218, 214), so the editor's
   * usual text roles stay readable on it: onSurface 13.21:1, onSurfaceVariant 7.24, primary 11.70,
   * error 5.00, warning 5.49.
   */
  deactivatedEditor: '#FFDAD6',
} as const;

export type ColorRole = keyof typeof light;
export type ColorPalette = Record<ColorRole, string>;

const dark: ColorPalette = {
  primary: '#A2C9FF',
  onPrimary: '#00315B',
  primaryContainer: '#0B3D6B',
  onPrimaryContainer: '#D3E4FF',
  secondary: '#FFB958',
  onSecondary: '#462B00',
  secondaryContainer: '#C3841F',
  onSecondaryContainer: '#140900',
  tertiary: '#FFB781',
  onTertiary: '#4E2600',
  tertiaryContainer: '#5F2F00',
  onTertiaryContainer: '#FFDCC4',
  error: '#FFB4AB',
  onError: '#690005',
  errorContainer: '#93000A',
  onErrorContainer: '#FFDAD6',
  background: '#121317',
  onBackground: '#E2E2E6',
  surface: '#121317',
  surfaceDim: '#121317',
  surfaceBright: '#38393D',
  surfaceContainerLowest: '#0C0E11',
  surfaceContainerLow: '#1A1C1F',
  surfaceContainer: '#1E2023',
  surfaceContainerHigh: '#282A2D',
  surfaceContainerHighest: '#333538',
  onSurface: '#E2E2E6',
  surfaceVariant: '#42474F',
  onSurfaceVariant: '#C3C6D0',
  outline: '#8D919A',
  outlineVariant: '#42474F',
  inverseSurface: '#E2E2E6',
  inverseOnSurface: '#2F3034',
  inversePrimary: '#386090',
  // Derived: the reference defines only one set of status roles.
  success: '#86EFAC',
  onSuccess: '#14532D',
  successContainer: '#14532D',
  onSuccessContainer: '#DCFCE7',
  warning: '#FCD34D',
  onWarning: '#78350F',
  warningContainer: '#78350F',
  onWarningContainer: '#FEF3C7',
  scrim: 'rgba(0, 0, 0, 0.6)',
  qrDark: '#000000',
  qrLight: '#FFFFFF',
  // The deactivated row is the same light red rgb(255, 218, 214) with dark red text in both themes (7.24:1; 6.18:1 pressed).
  deactivatedRow: '#FFDAD6',
  deactivatedRowPressed: '#FFC4BD',
  onDeactivatedRow: '#93000A',
  // The deactivated editor is the dark errorContainer red, so the dark theme's light text roles stay
  // readable on it: onSurface 7.24:1, onSurfaceVariant 5.48, primary 5.49, error 5.51, warning 6.49.
  deactivatedEditor: '#93000A',
};

export const Colors: { light: ColorPalette; dark: ColorPalette } = { light, dark };

export const Radius = {
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
  xxl: 24,
  full: 9999,
} as const;

export const Spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  /** 12 px: the reference's `gap-3` / `px-3`. */
  smd: 12,
  md: 16,
  /** 20 px: the reference's `p-5`. */
  mdl: 20,
  lg: 24,
  xl: 32,
  section: 48,
  pageMargin: 24,
} as const;

/** Minimum touch target for interactive elements. */
export const MinTouchTarget = 44;

/**
 * Loaded font family names. Each weight is its own family because Android does not synthesize
 * weights for custom fonts, so text styles set a weight-specific `fontFamily` instead of
 * `fontWeight`. On web a CSS fallback stack is appended.
 */
export const FontFamilies = {
  displaySemiBold: 'WixMadeforDisplay_600SemiBold',
  displayBold: 'WixMadeforDisplay_700Bold',
  /** ExtraBold: the ID card front title only (id-card-4x6 Revision 4). */
  displayExtraBold: 'WixMadeforDisplay_800ExtraBold',
  bodyRegular: 'RadioCanadaBig_400Regular',
  bodyMedium: 'RadioCanadaBig_500Medium',
  bodySemiBold: 'RadioCanadaBig_600SemiBold',
  bodyBold: 'RadioCanadaBig_700Bold',
  monoRegular: 'RedHatMono_400Regular',
  monoMedium: 'RedHatMono_500Medium',
  monoSemiBold: 'RedHatMono_600SemiBold',
  monoBold: 'RedHatMono_700Bold',
  /** Poppins: the ID card back only (the user's sample). */
  cardRegular: 'Poppins_400Regular',
  cardItalic: 'Poppins_400Regular_Italic',
  cardSemiBold: 'Poppins_600SemiBold',
  cardBold: 'Poppins_700Bold',
} as const;

type FontFamilyKey = keyof typeof FontFamilies;

const WEB_FALLBACK: Record<'display' | 'body' | 'mono', string> = {
  display: 'var(--font-display)',
  body: 'var(--font-body)',
  mono: 'var(--font-mono)',
};

function family(key: FontFamilyKey): string {
  const name = FontFamilies[key];
  if (Platform.OS !== 'web') return name;
  const group = key.startsWith('display') ? 'display' : key.startsWith('mono') ? 'mono' : 'body';
  return `${name}, ${WEB_FALLBACK[group]}`;
}

const PRINT_SANS_FALLBACK = '"Radio Canada Big", "Helvetica Neue", Helvetica, Arial, sans-serif';
const PRINT_CARD_FALLBACK = 'Poppins, "Helvetica Neue", Helvetica, Arial, sans-serif';
const PRINT_MONO_FALLBACK = '"Red Hat Mono", ui-monospace, Menlo, Consolas, monospace';

export const Fonts = {
  display: family('displayBold'),
  displaySemiBold: family('displaySemiBold'),
  displayExtraBold: family('displayExtraBold'),
  body: family('bodyRegular'),
  bodyMedium: family('bodyMedium'),
  bodySemiBold: family('bodySemiBold'),
  bodyBold: family('bodyBold'),
  mono: family('monoMedium'),
  monoRegular: family('monoRegular'),
  monoSemiBold: family('monoSemiBold'),
  monoBold: family('monoBold'),
  /** ID card back (Poppins). */
  card: family('cardRegular'),
  cardItalic: family('cardItalic'),
  cardSemiBold: family('cardSemiBold'),
  cardBold: family('cardBold'),
  /**
   * Print HTML stacks. Web print renders in the app document, so the app's loaded faces come first
   * (one family per weight, like on screen); native print falls back to the system fonts.
   */
  printSans: `${FontFamilies.bodyRegular}, ${PRINT_SANS_FALLBACK}`,
  printSansSemiBold: `${FontFamilies.bodySemiBold}, ${PRINT_SANS_FALLBACK}`,
  printSansBold: `${FontFamilies.bodyBold}, ${PRINT_SANS_FALLBACK}`,
  printDisplay: `${FontFamilies.displayBold}, "Wix Madefor Display", "Helvetica Neue", Helvetica, Arial, sans-serif`,
  printDisplayExtraBold: `${FontFamilies.displayExtraBold}, "Wix Madefor Display", "Helvetica Neue", Helvetica, Arial, sans-serif`,
  printMono: `${FontFamilies.monoRegular}, ${PRINT_MONO_FALLBACK}`,
  printMonoBold: `${FontFamilies.monoBold}, ${PRINT_MONO_FALLBACK}`,
  printCard: `${FontFamilies.cardRegular}, ${PRINT_CARD_FALLBACK}`,
  printCardItalic: `${FontFamilies.cardItalic}, ${PRINT_CARD_FALLBACK}`,
  printCardSemiBold: `${FontFamilies.cardSemiBold}, ${PRINT_CARD_FALLBACK}`,
  printCardBold: `${FontFamilies.cardBold}, ${PRINT_CARD_FALLBACK}`,
} as const;

type TypeStyle = Pick<TextStyle, 'fontFamily' | 'fontSize' | 'lineHeight' | 'letterSpacing'>;

export const Typography = {
  displayMd: { fontFamily: Fonts.display, fontSize: 36, lineHeight: 44, letterSpacing: -0.5 },
  displayMdMobile: { fontFamily: Fonts.display, fontSize: 28, lineHeight: 34, letterSpacing: -0.25 },
  headlineLg: { fontFamily: Fonts.display, fontSize: 28, lineHeight: 36, letterSpacing: -0.25 },
  headlineMd: { fontFamily: Fonts.displaySemiBold, fontSize: 22, lineHeight: 28, letterSpacing: 0 },
  titleLg: { fontFamily: Fonts.bodySemiBold, fontSize: 18, lineHeight: 24, letterSpacing: 0 },
  /** Section titles in the reference use the headline face at title size. */
  titleLgDisplay: { fontFamily: Fonts.displaySemiBold, fontSize: 18, lineHeight: 24, letterSpacing: 0 },
  titleMd: { fontFamily: Fonts.bodySemiBold, fontSize: 16, lineHeight: 22, letterSpacing: 0 },
  titleMdDisplay: { fontFamily: Fonts.displaySemiBold, fontSize: 16, lineHeight: 22, letterSpacing: 0 },
  bodyLg: { fontFamily: Fonts.body, fontSize: 16, lineHeight: 24, letterSpacing: 0 },
  bodyMd: { fontFamily: Fonts.body, fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  labelLg: { fontFamily: Fonts.bodySemiBold, fontSize: 14, lineHeight: 20, letterSpacing: 0.1 },
  labelMd: { fontFamily: Fonts.bodySemiBold, fontSize: 12, lineHeight: 16, letterSpacing: 0.2, },
  labelSm: { fontFamily: Fonts.bodyMedium, fontSize: 11, lineHeight: 14, letterSpacing: 0.3 },
  monoMd: { fontFamily: Fonts.mono, fontSize: 13, lineHeight: 18, letterSpacing: 0 },
  monoSm: { fontFamily: Fonts.mono, fontSize: 11, lineHeight: 16, letterSpacing: 0.2 },
} as const satisfies Record<string, TypeStyle>;

export type TypographyVariant = keyof typeof Typography;

export const Motion = {
  stateChange: 100,
  surfaceEnter: 200,
  surfaceExit: 150,
} as const;

/** Layout breakpoints live in `@packages/responsive`; re-exported here as tokens. */
export { Breakpoints } from '@packages/responsive';

export const MaxContentWidth = 1280;
export const SidebarWidth = 256;

/**
 * The physical ID card: fixed light-palette colors (identical in light and dark app themes) shared
 * by the on-screen card and the print HTML.
 */
export const IdCardColors = {
  seal: light.surfaceContainerLowest,
  ring: light.secondaryContainer,
  /** Gold text on the front (issuer) and the photo frame. */
  accent: light.secondaryContainer,
  /** White text on the front. */
  text: light.onPrimary,
  /** The front title (association name): near-black, extra bold, with a white glow (id-card-4x6 Revisions 3-4). */
  title: '#0B1424',
  /** White shadow under the near-black title (Revision 3, like the user's sample). */
  titleShadow: 'rgba(255, 255, 255, 0.95)',
  qrTile: light.qrLight,
  qrDark: light.qrDark,
  qrLight: light.qrLight,
  qrPlaceholderText: light.onSurfaceVariant,
  border: light.outlineVariant,
  /** Front divider between the details and the footer. */
  divider: 'rgba(255, 255, 255, 0.6)',
  /** Front fallback while the official photo is missing. */
  frontBase: '#0F3F7C',
  /**
   * Dark navy tint over the whole official back background (the theme's dark navy, at
   * `CARD_TINT_OPACITY`), so the white and gold text stands out. The front has no full-card tint.
   */
  tint: light.primary,
  /** The front's lower-part fade colour (`IdCardFrontLayout.fade*`): the same dark navy. */
  fade: light.primary,
  /** Back fallback: the flat blue of the official back image. */
  backBase: '#87CEF5',
  /**
   * Dark shadow under every white or gold front text (the front photo is pale). Over the lower part,
   * the dark navy fade (`fade`, `IdCardFrontLayout.fade*`) adds contrast too; the upper part (seal,
   * title, photo) has no darkening, so the title relies on this shadow.
   */
  textShadow: 'rgba(0, 0, 0, 0.6)',
  /**
   * Subtle dark shadow under the back's white and gold text (the user's sample). White alone is
   * low contrast on the light blue; the shadow outlines each glyph so it stays readable.
   */
  backTextShadow: 'rgba(0, 0, 0, 0.5)',
  /** White write-in lines where the emergency contact is blank. */
  writeInLine: light.onPrimary,
} as const;

/** Elevation shadows (CSS `boxShadow` syntax, supported on every platform by React Native). */
export const Shadows = {
  /** The physical ID card mockup (the reference's `shadow-lg`). */
  card: '0 10px 15px -3px rgba(0, 0, 0, 0.12), 0 4px 6px -4px rgba(0, 0, 0, 0.1)',
  /** Under a sticky header while content scrolls beneath it (bottom edge only). */
  stuck: '0 8px 8px -8px rgba(0, 0, 0, 0.28)',
} as const;

/**
 * Street Sweepers: one route colour per route number, `routeColor(n) = SweeperRouteColors[(n − 1) % 16]`
 * (plan D4). Retuned in v2 so every value has at least 3:1 contrast against both map casings
 * (`MapTokens.casing.light` / `.dark`) and every pair differs by an RGB distance of at least 40
 * (AC-36). The same in light and dark themes. A route shows its colour only while its current
 * shift has a verified check-in; colour is never the only cue (status text and route numbers are
 * always shown).
 */
export const SweeperRouteColors = [
  '#E70CE7',
  '#1D743A',
  '#D90B0B',
  '#228AF3',
  '#A77D2A',
  '#078873',
  '#A56AF7',
  '#DE5B19',
  '#469C1B',
  '#F31282',
  '#2B95AB',
  '#6F6706',
  '#4754DF',
  '#EC526C',
  '#089908',
  '#9A25D4',
] as const;

/** Route map (Leaflet) tokens. Route lines keep their colors in dark mode; only tiles are filtered. */
export const MapTokens = {
  /** CSS filter on Leaflet's tile pane in dark mode (darkens the OSM tiles). */
  darkTileFilter: 'invert(1) hue-rotate(180deg) brightness(0.9) contrast(0.9)',
  /** District outline stroke dash (SVG `dashArray`). */
  outlineDash: '8 6',
  /**
   * Opacity of the routes that are not selected (Amendment A4: still clearly visible; "dimmed" means
   * thinner and slightly lower opacity).
   */
  dimOpacity: 0.75,
  selectedWeight: 7,
  routeWeight: 4,
  /** Every route is drawn over a casing line this many px wider (1.5 px each side), in the casing color. */
  casingExtra: 3,
  /** Casing opacity of the routes that are not selected (the selected route's casing is opaque). */
  dimCasingOpacity: 0.9,
  /** Casing color per theme: white on the light tiles, near-black on the darkened tiles. */
  casing: { light: '#FFFFFF', dark: '#0C0E11' },
  /** Invisible, wider line under each route so it is easy to click or tap. */
  hitWeight: 18,
  /** Gray for routes that are unassigned, off shift or awaiting check-in (≥ 3:1 on both casings). */
  routeIdle: '#6B7280',
  /**
   * Stroke and fill of gray routes on the map, per theme (SSV2-UI-1). Light uses `routeIdle`; dark uses
   * a lighter gray, because `routeIdle` is under 3:1 on the darkened tiles. Both are ≥ 3:1 on their
   * theme's tiles and casing.
   */
  idleStroke: { light: '#6B7280', dark: '#9CA3AF' },
  /** Dashed stroke of gray routes (SVG `dashArray`), so the state shows by pattern as well as colour. */
  idleDash: '6 5',
  /** Polygon fill opacity: checked-in routes vs gray routes. */
  fillOpacity: 0.35,
  idleFillOpacity: 0.15,
  /** Polygon stroke weights: checked-in (solid) and gray (dashed); selection adds `selectedExtra`. */
  polygonWeight: 3,
  idlePolygonWeight: 3,
  /** Other routes drawn for context in the polygon editor (thinner than the draft, same gray). */
  contextPolygonWeight: 2,
  contextFillOpacity: 0.08,
  selectedExtra: 2,
} as const;
