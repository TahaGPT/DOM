// Expo configures Metro for monorepos automatically (SDK 52+). Additions:
//  - wasm as an asset: expo-sqlite's web build ships wa-sqlite.wasm (web build / a11y scans, F8.2)
//  - COOP/COEP headers in dev: the web SQLite worker needs SharedArrayBuffer
//  - NativeWind
//  - @sentry/react-native 8.28 optionally requires an Expo Router internal that SDK 58 removed (inside try/catch);
//    resolve it to an empty module so Metro stops warning about expo-router's exports map on every bundle
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('wasm');
const EMPTY_MODULES = new Set(['expo-router/build/global-state/router-store']);
const upstreamResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (EMPTY_MODULES.has(moduleName)) return { type: 'empty' };
  return (upstreamResolve ?? context.resolveRequest)(context, moduleName, platform);
};
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  return middleware(req, res, next);
};

module.exports = withNativeWind(config, { input: './src/global.css' });
