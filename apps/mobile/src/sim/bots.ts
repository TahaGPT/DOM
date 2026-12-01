/**
 * Bot convoy runner (F1.7, dev builds only). Ticks the engine's BotConvoy once a second and mirrors the bot states
 * into the sim store (the dev menu shows them; F4.4 will also publish `broadcasts()` on the ride's Realtime channel
 * under fake rider ids so a second phone sees them as convoy members).
 */
import { BotConvoy, ROUTES, makeRoute, type RouteName } from '@dom/engine';
import { setSim } from './simStore';

/** While this phone plays a bot, its position comes from that bot; otherwise real GPS (unless a replay is chosen). */
function followMeBot() {
  setSim((s) => {
    const playing = s.bots.running && s.bots.me !== null;
    if (playing && s.location.mode !== 'bot') return { ...s, location: { mode: 'bot' } };
    if (!playing && s.location.mode === 'bot') return { ...s, location: { mode: 'real' } };
    return s;
  });
}

export const BOT_TICK_MS = 1000;
let convoy: BotConvoy | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

const publish = () => setSim((s) => ({ ...s, bots: { ...s.bots, states: convoy ? convoy.states() : [] } }));

export function startBots(count: number, route: string, speedKmh = 50, me: number | null = null) {
  stopBots();
  if (count <= 0) return;
  const points = ROUTES[route as RouteName] ?? ROUTES['isb-murree'];
  // start part-way along, so "fall behind 1.5 km" always has room (bots never go before the start of the route)
  const startM = Math.min(2500, makeRoute(points).length * 0.2);
  convoy = new BotConvoy(points, { count, speedKmh, startM });
  setSim((s) => ({ ...s, bots: { running: true, route, count, states: convoy!.states(), me: me !== null && me >= 1 && me <= count ? me : null } }));
  followMeBot();
  timer = setInterval(() => {
    convoy?.tick(BOT_TICK_MS);
    publish();
  }, BOT_TICK_MS);
}

export function stopBots() {
  if (timer) clearInterval(timer);
  timer = null;
  convoy = null;
  setSim((s) => (s.bots.running ? { ...s, bots: { ...s.bots, running: false, count: 0, states: [], me: null } } : s));
  followMeBot();
}

/** Which bot this phone plays; null = none. Takes effect at once. */
export function setMeBot(me: number | null) {
  setSim((s) => (s.bots.running && (me === null || (me >= 1 && me <= s.bots.count)) ? { ...s, bots: { ...s.bots, me } } : s));
  followMeBot();
}

export type BotAction = 'fall-behind' | 'surge-ahead' | 'go-silent' | 'resume' | 'crash' | 'regroup';

export function botCommand(id: number, action: BotAction, metres = 1500): boolean {
  if (!convoy) return false;
  try {
    if (action === 'fall-behind') convoy.fallBehind(id, metres);
    else if (action === 'surge-ahead') convoy.surgeAhead(id, metres);
    else if (action === 'go-silent') convoy.goSilent(id);
    else if (action === 'resume') convoy.resume(id);
    else if (action === 'crash') convoy.crash(id);
    else convoy.regroup(id);
  } catch {
    return false; // unknown bot id
  }
  publish();
  return true;
}
