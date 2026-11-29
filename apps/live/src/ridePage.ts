/**
 * Web page for a shared ride link, <live>/r/<CODE> (F4.2). Rendered per request by the Worker so WhatsApp's link
 * preview (Open Graph tags) shows the ride's title, time and cover. People without DOM see the basics and how to
 * join with the code. Every value from the database is HTML-escaped.
 */
export type ShareCard = {
  title: string;
  starts_at: string;
  meet_label: string;
  dest_label: string | null;
  distance_m: number | null;
  cover_path: string | null;
  cover_preset: string | null;
  status: string;
  share_code: string;
};

export const esc = (s: string) => s.replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]!);

export function whenText(iso: string, timeZone = 'Asia/Karachi'): string {
  return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone }).format(new Date(iso));
}

export function describe(c: ShareCard): string {
  const parts = [whenText(c.starts_at), `Meet: ${c.meet_label}`];
  if (c.dest_label) parts.push(`To ${c.dest_label}`);
  if (c.distance_m) parts.push(`${Math.round(c.distance_m / 1000)} km`);
  return parts.join(' · ');
}

export function renderRidePage(opts: { card: ShareCard | null; code: string; origin: string; supabaseUrl: string; testMode: boolean }): string {
  const { card, code, origin, supabaseUrl, testMode } = opts;
  const head = (title: string, desc: string, image: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(title)}</title>
<meta property="og:type" content="website"><meta property="og:site_name" content="DOM">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(image)}"><meta property="og:url" content="${esc(`${origin}/r/${code}`)}">
<meta name="twitter:card" content="summary_large_image"><link rel="stylesheet" href="/styles.css"></head><body>
<header><span class="brand">DOM · Group ride</span></header>${testMode ? '<div class="test-flag">TEST — not a real ride</div>' : ''}<main>`;
  const foot = '</main></body></html>';
  if (!card) {
    return `${head('DOM group ride', 'This ride link is not valid or the ride is private.', `${origin}/og-default.png`)}
<div class="card"><h1>Ride not found</h1><p class="muted">This link is not valid, or the ride is private. Ask the organiser for a new link.</p></div>${foot}`;
  }
  const image = card.cover_path ? `${supabaseUrl}/storage/v1/object/public/covers/${encodeURI(card.cover_path)}` : `${origin}/og-default.png`;
  const desc = describe(card);
  const closed = card.status === 'cancelled' ? 'This ride was cancelled.' : card.status === 'ended' ? 'This ride has ended.' : null;
  return `${head(card.title, desc, image)}
<div class="card"><h1>${esc(card.title)}</h1><p>${esc(whenText(card.starts_at))}</p><p class="muted">Meet at ${esc(card.meet_label)}${card.dest_label ? ` · riding to ${esc(card.dest_label)}` : ''}${card.distance_m ? ` · ${Math.round(card.distance_m / 1000)} km` : ''}</p>
${closed ? `<p class="warn">${closed}</p>` : ''}</div>
<a class="btn primary" href="dom://r/${esc(card.share_code)}">Open in DOM</a>
<div class="card"><h2>Don't have DOM yet?</h2><p class="muted">DOM is in testing. Once you have it, open <b>Rides → Discover</b> and enter the ride code:</p><p class="code">${esc(card.share_code)}</p></div>${foot}`;
}
