# Deploying the live-location & rescue-tag pages (`apps/live`)

> **Deployed 2026-11-29:** https://dom.activelang72.workers.dev (Cloudflare Workers static assets, auto-deploys from `main`). Backend secret `LIVE_BASE_URL` is set. Still to do: `EXPO_PUBLIC_LIVE_BASE_URL` in each developer's `.env.local`, and switch `DOM_APP_ENV` to `prod` at release.

## Why it has to be on the internet (and why Wi-Fi or Bluetooth can't do it)
When a rider crashes, presses SOS or uses Help Circle, DOM texts their contacts a link. The people opening that link are usually **somewhere else**: at home, at work, in another city. Most of them **don't have DOM installed**. A rescue-tag sticker is scanned by a **stranger's** phone.

So the page must be:
- reachable from any phone,
- reachable from any distance,
- opened with nothing but a browser.

That rules out local radio:

| Option | Range | Needs DOM installed on the other phone? | Works for family at home? |
|---|---|---|---|
| Bluetooth (BLE) | ~10–100 m | yes | no |
| Wi-Fi Direct / local hotspot | ~50–200 m | yes | no |
| **A web page on the internet** | anywhere with mobile data | **no** (any browser) | **yes** |

Bluetooth only fits the "riders within sight of each other" case. That was the Bluetooth group-tether idea, which the team skipped. The live link is for people far away, so it needs a public web address.

**What actually needs hosting:**
- The location data already lives in Supabase (`live_tracks`, read through the `live-track` function).
- The page is only **static files**: HTML, CSS and a little JavaScript, built by `apps/live/build.mjs`.
- Any free static host works. No server, no database.

Supabase can't host the page itself. Its Storage and Edge Functions deliberately won't serve HTML as a web page, to block phishing.

## Free hosting options
| Host | Free tier | Private GitHub repo | Notes |
|---|---|---|---|
| **Cloudflare (Workers static assets / Pages)** (recommended) | Unlimited bandwidth and requests; 500 builds/month | ✅ | Fast global CDN (good in Pakistan); reads our `_headers` file (no-index, no-referrer) |
| Netlify | 100 GB bandwidth/month; 300 build minutes | ✅ | Also reads `_headers` |
| GitHub Pages | Free | ❌ for private repos (needs GitHub Pro) | Ignores `_headers` |
| Vercel (Hobby) | Free | ✅ | Hobby plan is for non-commercial use only |

## Steps (Cloudflare, about 10 minutes)
Cloudflare's "connect a Git repo" screen is now the **Workers** flow (not "Pages"). The repo already contains what it needs (`apps/live/wrangler.jsonc`, `apps/live/.node-version`).
1. **Connect the repo.** Create a free account at https://dash.cloudflare.com, then **Workers & Pages → Create → Import a repository** and pick `TahaGPT/DOM`.
2. **Settings on the setup screen:**
   - Project/Worker name: `dom` (must match `name` in `apps/live/wrangler.jsonc`; if you pick another name, change the file to match)
   - Production branch: `main`
   - Root directory (under Advanced settings): `/apps/live`
   - Build command: `node build.mjs`
   - Deploy command: `npx wrangler deploy` (the default)
   - Non-production branch command: `npx wrangler preview`, or switch off "Enable Preview builds"
3. **Build variables.** These are public values only; never use the secret/service-role key or the DB password. Add each name and value separately:
   - `DOM_SUPABASE_URL` = `https://<project-ref>.supabase.co`
   - `DOM_SUPABASE_PUBLISHABLE_KEY` = the `sb_publishable_…` key (the same one as in `apps/mobile/.env.local`)
   - `DOM_APP_ENV` = `dev`. Pages built with anything other than `prod` show a yellow "TEST — not a real emergency" banner.
   - `NODE_VERSION` = `22` (optional; `.node-version` already says 22)
4. **Deploy.** The address is `https://dom.<your-account>.workers.dev` (shown on the Worker's page).
5. **Tell the backend.** This makes SMS links point to the page:
   ```bash
   pnpm exec supabase secrets set LIVE_BASE_URL=https://dom.<your-account>.workers.dev --project-ref yzejwrpxgirjgtfmtizw
   ```
6. **Tell the app.** This makes "Share again", rescue-tag QR codes and `dom://l/…` links use the page.
   - In `apps/mobile/.env.local`, add `EXPO_PUBLIC_LIVE_BASE_URL=https://dom.<your-account>.workers.dev`.
   - Restart with `pnpm start:clear`.
7. **Check it:**
   - Open `<address>/?t=nonexistent`. It should say "This link is not valid".
   - Send a test SOS from a dev build and open the link in the SMS.

**Until steps 5 and 6 are done, nothing breaks:**
- SMS carry a Google Maps pin instead of a live page.
- The app never shows a dead link.
- Rescue-tag stickers stay disabled, with the reason shown.

## Related backend settings (`supabase secrets set …`)
| Secret | Purpose |
|---|---|
| `LIVE_BASE_URL` | The page address above |
| `DOM_APP_ENV` | Set to `prod` **only** on the production project. Anything else = TEST backend: SMS start with `[TEST]` and never tell anyone to call 1122. |
| `TEST_EMERGENCY_NUMBER` | Optional: the number TEST alerts name instead of 1122 |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | Server SMS. Without an SMS provider, the app falls back to the phone's own SMS app (labelled honestly). Vonage, Textbelt or a generic gateway also work (`supabase/functions/_shared/sms.ts`). |

## How the page behaves
- **Updates:** it polls the `live-track` function every 10 s while the position is fresh, and every 30 s once the signal is lost. No login is needed; the 2-hour random token in the link is the only credential.
- **What it shows:**
  - the map (OpenStreetMap tiles);
  - "Updated N s ago" or "Signal lost — last seen 14:32";
  - battery level;
  - Call the rider, Call 1122, Open in Google Maps;
  - three reply buttons (On my way / Call me / Can't come), which the rider sees in the app.
- **When the link ends:** after "I'm safe" or the 2-hour expiry, it says so ("Ali marked themselves safe at 14:30").
- **Privacy:**
  - no name or location in the page title or link previews;
  - `noindex`, `no-referrer` and `no-store`, so search engines and link previews never keep it.
- **Language:** English and Urdu (right-to-left), switched with the toggle.

## SMS providers (Pakistan)
No provider sends SMS to Pakistani numbers for free at scale. These are the options, cheapest first:

| Option | Cost | Good for | Notes |
|---|---|---|---|
| **Twilio trial** | Free trial credit | Development and team testing | Sends only to numbers you verify in the Twilio console. Messages carry a "Sent from your Twilio trial account" prefix. Works with SOS SMS, the contact test SMS **and** Supabase phone sign-in with no code change: set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`. |
| **Android phone as an SMS gateway** (open-source gateway apps on a spare phone with a local SIM and an SMS bundle) | Only the SIM's SMS bundle | D5 study and a small pilot | Sends from a real Pakistani number. Needs a small adapter in `_shared/sms.ts` for the app's API, and Supabase Auth's "Send SMS" hook for sign-in codes. The phone must stay online and charged. |
| **Local aggregator** (PTA-registered, branded sender ID) | Paid per SMS, usually the cheapest per message in Pakistan | Launch | Branded sender IDs need registration; check delivery to all networks (Jazz, Zong, Telenor/Ufone). |
| Vonage trial | Small trial credit | Testing only | Supported already (`VONAGE_API_KEY`, `VONAGE_API_SECRET`). |

Textbelt's free key is not useful here (about 1 message a day, no reliable international delivery).
Whatever you choose, SOS never depends on it alone: if the server can't send, the app opens the phone's own SMS app with the message ready.
