/**
 * Deep links & universal/app links (F1.6):
 *   https://dom.app/r/:code  | dom://r/:code         → /event/by-code/:code
 *   https://dom.app/e/:id    | dom://e/:id           → /event/:id
 *   dom://event/:id          | dom://event/by-code/x → /event/:id | /event/by-code/x
 *   https://dom.app/l/:token | dom://l/:token        → live tracking web page (apps/live)
 *   dom://sos/manual                                 → /sos/manual
 *   dom://notifications                              → /notifications
 *   dom://auth/callback                              → /auth/callback
 *   anything unknown                                 → / (Home)
 *
 * Also stores/consumes deferred links (`pending_link` in kv) so a signed-out rider or first-time installer can
 * land on their intended ride right after signing in.
 */
import { Linking, Platform } from 'react-native';
import { kv } from './kv';
import { APP_ENV, config } from './env';

const parseDevLinkFn: typeof import('@/sim/devLinks').parseDevLink | null =
  process.env.EXPO_PUBLIC_APP_ENV !== 'prod'
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require('@/sim/devLinks') as typeof import('@/sim/devLinks')).parseDevLink
    : null;

export const UNIVERSAL_HOST = 'dom.app';
/** dom://l/:token opens the live page (apps/live) at the configured origin; see config.liveBaseUrl. */
export const LIVE_WEB_BASE = config.liveBaseUrl;
const PENDING_LINK_KEY = 'linking.pending_link';
const SAFE_SEGMENT = /^[A-Za-z0-9_-]{1,128}$/;

export type LinkTarget =
  | { kind: 'route'; route: string }
  | { kind: 'external'; url: string }
  | { kind: 'dev'; raw: string };

/** Pure link resolver: maps universal links, custom-scheme URIs and relative paths to app targets. */
export function resolveAppLink(raw: string): LinkTarget {
  const trimmed = raw.trim();
  if (!trimmed) return { kind: 'route', route: '/' };

  let parsed: URL;
  try {
    if (trimmed.startsWith('/')) {
      parsed = new URL(trimmed, `https://${UNIVERSAL_HOST}`);
    } else if (/^dom:\/\//i.test(trimmed)) {
      parsed = new URL(trimmed.replace(/^dom:\/\//i, `https://${UNIVERSAL_HOST}/`));
    } else {
      parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return { kind: 'route', route: '/' };
      const host = parsed.hostname.toLowerCase();
      if (host !== UNIVERSAL_HOST && host !== `www.${UNIVERSAL_HOST}`) return { kind: 'route', route: '/' };
    }
  } catch {
    return { kind: 'route', route: '/' };
  }

  const parts = parsed.pathname.split('/').filter(Boolean);
  if (parts.length === 0) return { kind: 'route', route: '/' };

  const [head, second, third] = parts;
  if (head === 'dev' && parseDevLinkFn && APP_ENV !== 'prod') {
    if (parseDevLinkFn(trimmed, APP_ENV)) return { kind: 'dev', raw: trimmed };
    return { kind: 'route', route: '/' };
  }
  if (head === 'r' && second && SAFE_SEGMENT.test(second)) {
    return { kind: 'route', route: `/event/by-code/${encodeURIComponent(second)}` };
  }
  if (head === 'e' && second && SAFE_SEGMENT.test(second)) {
    return { kind: 'route', route: `/event/${encodeURIComponent(second)}` };
  }
  if (head === 'event') {
    if (second === 'by-code' && third && SAFE_SEGMENT.test(third)) {
      return { kind: 'route', route: `/event/by-code/${encodeURIComponent(third)}` };
    }
    if (second && SAFE_SEGMENT.test(second)) {
      return { kind: 'route', route: `/event/${encodeURIComponent(second)}` };
    }
  }
  if (head === 'l' && second && SAFE_SEGMENT.test(second)) {
    if (!LIVE_WEB_BASE) return { kind: 'route', route: '/' };
    return { kind: 'external', url: `${LIVE_WEB_BASE}/?t=${encodeURIComponent(second)}` };
  }
  if (head === 'sos' && second === 'manual') {
    return { kind: 'route', route: '/sos/manual' };
  }
  if (head === 'notifications') {
    return { kind: 'route', route: '/notifications' };
  }
  if (head === 'auth' && second === 'callback') {
    return { kind: 'route', route: '/auth/callback' };
  }
  return { kind: 'route', route: '/' };
}

export function savePendingLink(raw: string) {
  const target = resolveAppLink(raw);
  if (target.kind === 'route' && target.route !== '/' && target.route !== '/auth/callback') {
    kv.set(PENDING_LINK_KEY, target.route);
  }
}

export function peekPendingLink(): string | null {
  const v = kv.get(PENDING_LINK_KEY);
  return v && v.startsWith('/') ? v : null;
}

export function consumePendingLink(): string | null {
  const v = peekPendingLink();
  if (v) kv.remove(PENDING_LINK_KEY);
  return v;
}

export async function openResolvedLink(target: LinkTarget): Promise<void> {
  if (target.kind === 'external') {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(target.url, '_blank', 'noopener,noreferrer');
      return;
    }
    await Linking.openURL(target.url);
    return;
  }
  if (target.kind === 'route') {
    // Lazy-require router so this module loads in Jest without pulling in expo-router's ESM-only deps.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { router } = require('expo-router') as typeof import('expo-router');
    router.push(target.route as never);
  }
}

