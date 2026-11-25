// NativeWind (F1.1/F0.2). Colours, spacing, radius, fonts and type sizes come from @dom/tokens —
// never add raw values here. Colours are CSS variables, applied at the root with vars(themeVars(theme)).
const { tailwindPreset } = require('@dom/tokens');

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset'), tailwindPreset()],
};
