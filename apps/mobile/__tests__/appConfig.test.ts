/** F1.1 / F0.1 Part B: app.config.ts points at brand assets that exist, per environment. */
import fs from 'node:fs';
import path from 'node:path';

const load = (env?: string) => {
  jest.resetModules();
  if (env === undefined) delete process.env.EXPO_PUBLIC_APP_ENV;
  else process.env.EXPO_PUBLIC_APP_ENV = env;
  const fn = require('../app.config').default;
  return fn({ config: {} });
};

describe('app.config.ts', () => {
  afterAll(() => delete process.env.EXPO_PUBLIC_APP_ENV);

  it('every referenced asset file exists', () => {
    const c = load('dev');
    const files = [c.icon, c.ios.icon, c.android.adaptiveIcon.foregroundImage, c.android.adaptiveIcon.monochromeImage, c.web.favicon,
      c.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-splash-screen')[1].image,
      c.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-notifications')[1].icon];
    for (const f of files) expect(fs.existsSync(path.resolve(__dirname, '..', f))).toBe(true);
  });

  it('configures universal and app links for dom.app', () => {
    const c = load('dev');
    expect(c.ios.associatedDomains).toContain('applinks:dom.app');
    expect(c.android.intentFilters).toEqual(
      expect.arrayContaining([expect.objectContaining({ action: 'VIEW', autoVerify: true })]),
    );
  });

  it('non-prod builds get a distinct name and bundle id so they can sit next to the store app', () => {
    const dev = load('dev');
    expect(dev.name).toBe('DOM DEV');
    expect(dev.android.package).toBe('app.dom.rider.dev');
    expect(load('study').ios.bundleIdentifier).toBe('app.dom.rider.study');
    const prod = load('prod');
    expect(prod.name).toBe('DOM');
    expect(prod.android.package).toBe('app.dom.rider');
  });

  it('an unknown environment is treated as local (never prod)', () => {
    expect(load('production').extra.appEnv).toBe('local');
    expect(load(undefined).extra.appEnv).toBe('local');
  });

  it('uses the dom:// scheme, black backgrounds and the measured brand orange', () => {
    const c = load('dev');
    expect(c.scheme).toBe('dom');
    expect(c.android.adaptiveIcon.backgroundColor).toBe('#000000');
    expect(c.extra.brandOrange).toBe('#FC6B05');
  });

  it('splash imageWidth matches the AnimatedSplash frame so the hand-off is seamless', () => {
    const splash = load('dev').plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-splash-screen')[1];
    const { SPLASH_SIZE } = jest.requireActual('../src/design/splashGeometry');
    expect(splash.imageWidth).toBe(SPLASH_SIZE);
    expect(splash.backgroundColor).toBe('#000000');
  });
});
