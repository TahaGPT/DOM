/**
 * Typography tokens.
 *
 * Font family names match the files registered by the @expo-google-fonts/* packages (loaded in F0.2 Part B), so
 * `fontFamily: 'Inter_600SemiBold'` works the same on iOS, Android and web.
 *
 * IMPORTANT (verified 2026-11-24): Barlow Condensed ships a `tnum` feature but its digits are PROPORTIONAL by
 * default (advance widths 284–484 units). HUD and stat numbers therefore MUST set `fontVariant: ['tabular-nums']`,
 * otherwise a changing speed readout jitters sideways.
 */

export const fontFamily = {
  hudBold: 'BarlowCondensed_700Bold',
  hudSemiBold: 'BarlowCondensed_600SemiBold',
  uiRegular: 'Inter_400Regular',
  uiMedium: 'Inter_500Medium',
  uiSemiBold: 'Inter_600SemiBold',
  wordmark: 'Michroma_400Regular',
  urduRegular: 'NotoNastaliqUrdu_400Regular',
  urduSemiBold: 'NotoNastaliqUrdu_600SemiBold',
} as const;
export type FontFamilyToken = keyof typeof fontFamily;

/** What Part B must load with expo-font (package → exported font names). */
export const fontManifest = {
  '@expo-google-fonts/barlow-condensed': [fontFamily.hudSemiBold, fontFamily.hudBold],
  '@expo-google-fonts/inter': [fontFamily.uiRegular, fontFamily.uiMedium, fontFamily.uiSemiBold],
  '@expo-google-fonts/michroma': [fontFamily.wordmark],
  '@expo-google-fonts/noto-nastaliq-urdu': [fontFamily.urduRegular, fontFamily.urduSemiBold],
} as const;

export type TextStyleToken = {
  fontFamily: (typeof fontFamily)[FontFamilyToken];
  fontSize: number;
  lineHeight: number;
  letterSpacing?: number;
  fontVariant?: Array<'tabular-nums'>;
  /** false = ignore the OS font scale (RideMode HUD has a fixed, already-huge layout). */
  allowFontScaling: boolean;
  /** cap for Dynamic Type; DOM honours up to 2.0× */
  maxFontSizeMultiplier: number;
};

export const MAX_FONT_SCALE = 2;
export const MIN_FONT_SIZE = 12;

export const textStyles = {
  hudXl: { fontFamily: fontFamily.hudBold, fontSize: 140, lineHeight: 140, fontVariant: ['tabular-nums'], allowFontScaling: false, maxFontSizeMultiplier: 1 },
  hudL: { fontFamily: fontFamily.hudSemiBold, fontSize: 56, lineHeight: 60, fontVariant: ['tabular-nums'], allowFontScaling: false, maxFontSizeMultiplier: 1 },
  display: { fontFamily: fontFamily.hudBold, fontSize: 40, lineHeight: 44, fontVariant: ['tabular-nums'], allowFontScaling: true, maxFontSizeMultiplier: MAX_FONT_SCALE },
  h1: { fontFamily: fontFamily.uiSemiBold, fontSize: 28, lineHeight: 34, allowFontScaling: true, maxFontSizeMultiplier: MAX_FONT_SCALE },
  h2: { fontFamily: fontFamily.uiSemiBold, fontSize: 22, lineHeight: 28, allowFontScaling: true, maxFontSizeMultiplier: MAX_FONT_SCALE },
  body: { fontFamily: fontFamily.uiRegular, fontSize: 16, lineHeight: 24, allowFontScaling: true, maxFontSizeMultiplier: MAX_FONT_SCALE },
  label: { fontFamily: fontFamily.uiMedium, fontSize: 15, lineHeight: 20, allowFontScaling: true, maxFontSizeMultiplier: MAX_FONT_SCALE },
  caption: { fontFamily: fontFamily.uiRegular, fontSize: 13, lineHeight: 18, allowFontScaling: true, maxFontSizeMultiplier: MAX_FONT_SCALE },
} as const satisfies Record<string, TextStyleToken>;
export type TextStyleName = keyof typeof textStyles;

/** Sizes at or above this count as WCAG "large text" (18pt ≈ 24px regular; 14pt bold ≈ 18.66px). */
export const LARGE_TEXT = { regular: 24, bold: 18.66 } as const;

/**
 * Urdu (Noto Nastaliq) needs a larger size and much taller line height, or ascenders/descenders clip.
 * Applied when the app language is `ur`. HUD numerals stay Latin (Barlow) — digits read the same in Urdu UI.
 */
export const URDU_SCALE = { fontSize: 1.1, lineHeight: 1.3 } as const;

export function forLanguage(name: TextStyleName, language: 'en' | 'ur'): TextStyleToken {
  const base: TextStyleToken = textStyles[name];
  if (language === 'en' || base.fontVariant?.includes('tabular-nums')) return base;
  const semi = base.fontFamily === fontFamily.uiSemiBold || base.fontFamily === fontFamily.uiMedium;
  return {
    ...base,
    fontFamily: semi ? fontFamily.urduSemiBold : fontFamily.urduRegular,
    fontSize: Math.round(base.fontSize * URDU_SCALE.fontSize),
    lineHeight: Math.round(base.lineHeight * URDU_SCALE.lineHeight * URDU_SCALE.fontSize),
  };
}
