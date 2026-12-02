// ESLint (F1.1). Expo's flat config + two DOM rules:
//  1. No raw hex colours outside @dom/tokens (F0.2) — use tokens / Tailwind token classes.
//  2. No hard-coded user-facing text in JSX — use i18n `t()` (en + ur).
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/*', 'dist-a11y/*', '.expo/*', 'node_modules/*'] },
  // jest.mock() must run before the imports it affects
  // Jest setup / mock files run in the Jest environment
  { files: ['jest.setup.js', 'test/**/*.js'], languageOptions: { globals: { jest: 'readonly' } } },
  // re-requiring modules after jest.resetModules() is intentional in tests
  { files: ['**/__tests__/**'], rules: { 'import/first': 'off', '@typescript-eslint/no-require-imports': 'off' } },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/__tests__/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[value=/^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/]',
          message: 'Raw hex colour. Use a token from @dom/tokens (colors[theme].x) or a token class (bg-brand, text-text1).',
        },
        {
          selector: 'JSXText[value=/[A-Za-z\\u0600-\\u06FF]/]',
          message: 'Hard-coded UI text. Put it in src/locales/{en,ur} and use t().',
        },
      ],
      // F1.7: features read GPS / motion only through src/sim/sensors.ts, so simulation can replace them
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'expo-location', message: 'Use useCurrentLocation() / locationHub from @/sim/sensors (F1.7).' },
            { name: 'expo-sensors', message: 'Use useCurrentMotion() / motionHub from @/sim/sensors (F1.7).' },
          ],
        },
      ],
    },
  },
  { files: ['src/sim/sources/real*.ts'], rules: { 'no-restricted-imports': 'off' } },
  // F2.1: locationTask and PreRideSheet use expo-location directly (background task / foreground accuracy).
  // The sensor hub (F1.7) has no React context in background tasks; this is an intentional, documented exception.
  {
    files: ['src/features/ride/locationTask.ts', 'src/features/ride/PreRideSheet.tsx', 'src/features/parking/heading.ts'],
    rules: { 'no-restricted-imports': 'off' },
  },
  // F1.7: dev-only code is pulled in with require() inside `EXPO_PUBLIC_APP_ENV !== 'prod'` so release builds drop it
  {
    files: ['src/app/dev/**', 'src/app/_layout.tsx', 'src/sim/sensors.ts', 'src/sim/fixtures.ts'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
]);
