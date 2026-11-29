/**
 * Cloudflare Worker for the live site (F4.2). Only /r/<CODE> runs code: it fetches the public share card from
 * Supabase (event_share_card RPC, public/unlisted rides only) and renders the ride page with Open Graph tags.
 * Everything else is served straight from the static assets (live location page, rescue tag page).
 */
import { renderRidePage, type ShareCard } from './ridePage.ts';

type Env = { ASSETS: { fetch: (req: Request | string) => Promise<Response> } };
type Cfg = { supabaseUrl: string; publishableKey: string; appEnv: string };

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/r\/([A-Za-z0-9]{6})\/?$/);
    if (!m) return env.ASSETS.fetch(req);
    const code = m[1]!.toUpperCase();
    let cfg: Cfg | null = null;
    try {
      cfg = (await (await env.ASSETS.fetch(new Request(new URL('/config.json', url)))).json()) as Cfg;
    } catch {
      cfg = null;
    }
    let card: ShareCard | null = null;
    if (cfg?.supabaseUrl && cfg.publishableKey && /^[A-Z2-9]{6}$/.test(code)) {
      try {
        const res = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/event_share_card`, {
          method: 'POST',
          headers: { apikey: cfg.publishableKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ p_code: code }),
        });
        if (res.ok) card = ((await res.json()) as ShareCard[])[0] ?? null;
      } catch {
        card = null;
      }
    }
    const html = renderRidePage({ card, code, origin: url.origin, supabaseUrl: cfg?.supabaseUrl ?? '', testMode: (cfg?.appEnv ?? 'dev') !== 'prod' });
    return new Response(html, {
      status: card ? 200 : 404,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' },
    });
  },
};
