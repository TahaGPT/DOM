/**
 * Font loading (F0.2 Part B). Every family listed in @dom/tokens `fontManifest` is loaded before the first render;
 * the native splash stays up meanwhile (root layout). Font names match the @expo-google-fonts exports, which is how
 * `fontFamily: 'Inter_600SemiBold'` resolves on iOS, Android and web.
 */
import { useFonts } from 'expo-font';
import { fontManifest } from '@dom/tokens';
import { BarlowCondensed_600SemiBold, BarlowCondensed_700Bold } from '@expo-google-fonts/barlow-condensed';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { Michroma_400Regular } from '@expo-google-fonts/michroma';
import { NotoNastaliqUrdu_400Regular, NotoNastaliqUrdu_600SemiBold } from '@expo-google-fonts/noto-nastaliq-urdu';

export const FONT_SOURCES = {
  BarlowCondensed_600SemiBold,
  BarlowCondensed_700Bold,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Michroma_400Regular,
  NotoNastaliqUrdu_400Regular,
  NotoNastaliqUrdu_600SemiBold,
} as const;

/** Families the tokens expect but that have no source here (must stay empty — tested). */
export function missingFonts(): string[] {
  const loaded = new Set(Object.keys(FONT_SOURCES));
  return Object.values(fontManifest).flat().filter((f) => !loaded.has(f));
}

/** [loaded, error]. If a font fails, the app still starts with system fonts rather than hanging on the splash. */
export function useAppFonts(): [boolean, Error | null] {
  const [loaded, error] = useFonts(FONT_SOURCES);
  return [loaded || !!error, error];
}
