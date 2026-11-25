// Expo configures Metro for monorepos automatically (SDK 52+). Additions:
//  - wasm as an asset: expo-sqlite's web build ships wa-sqlite.wasm (web build / a11y scans, F8.2)
//  - COOP/COEP headers in dev: the web SQLite worker needs SharedArrayBuffer
//  - NativeWind
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('wasm');
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  return middleware(req, res, next);
};

module.exports = withNativeWind(config, { input: './src/global.css' });
