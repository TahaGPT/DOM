/**
 * AppText (F0.3): the only way to render text. Applies a @dom/tokens text style, switches to Noto Nastaliq with
 * taller lines when the app language is Urdu (HUD numerals stay Latin), honours the OS font scale up to 2× (HUD
 * excluded), and colours via theme tokens — never raw values.
 */
import { Text, type TextProps, type TextStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import { forLanguage, type TextStyleName } from '@dom/tokens';
import { useTheme } from '../theme';

/** Coloured text on plain backgrounds must use an *Ink tone (readable in Sun mode); on* tones go on fills. */
export type TextTone = 'text1' | 'text2' | 'text3' | 'onBrand' | 'onSos' | 'onCaution' | 'onOk' | 'onInfo' | 'brandInk' | 'sosInk' | 'cautionInk' | 'okInk' | 'infoInk';

export type AppTextProps = TextProps & {
  variant?: TextStyleName;
  tone?: TextTone;
  align?: TextStyle['textAlign'];
  /** gallery-only preview of larger OS text sizes (real devices use the system setting) */
  previewScale?: number;
};

export function AppText({ variant = 'body', tone = 'text1', align, previewScale = 1, style, ...rest }: AppTextProps) {
  const { colors } = useTheme();
  const { i18n } = useTranslation();
  const lang = i18n.language === 'ur' ? 'ur' : 'en';
  const t = forLanguage(variant, lang);
  return (
    <Text
      allowFontScaling={t.allowFontScaling}
      maxFontSizeMultiplier={t.maxFontSizeMultiplier}
      style={[
        {
          fontFamily: t.fontFamily,
          fontSize: t.fontSize * previewScale,
          lineHeight: t.lineHeight * previewScale,
          color: colors[tone],
          textAlign: align,
          ...(t.fontVariant ? { fontVariant: t.fontVariant } : null),
        },
        style,
      ]}
      {...rest}
    />
  );
}
