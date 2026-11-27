import { fontManifest, textStyles } from '@dom/tokens';
import { FONT_SOURCES, missingFonts } from '../fonts';

it('every font family the tokens use has a source to load (none missing)', () => {
  expect(missingFonts()).toEqual([]);
  for (const s of Object.values(textStyles)) expect(Object.keys(FONT_SOURCES)).toContain(s.fontFamily);
});

it('loads exactly the manifest — nothing extra shipped', () => {
  expect(Object.keys(FONT_SOURCES).sort()).toEqual([...new Set(Object.values(fontManifest).flat())].sort());
});
