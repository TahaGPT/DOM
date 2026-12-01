/**
 * dom://dev/* links (F1.7, dev builds only) — how Maestro flows and testers drive the harness without tapping menus.
 *   dom://dev/menu                               open the Simulation menu
 *   dom://dev/sim?gps=city-commute&speed=10      replay a GPS fixture (gps=real → back to real GPS; &loop=1)
 *   dom://dev/crash?trace=simulated-lowside      play a sensor trace once (crash detector input)
 *   dom://dev/bots?n=4&route=isb-murree&me=4     start N bots (n=0 stops them); me=4 → this phone rides as bot 4
 *   dom://dev/bots/me?n=2                        change which bot this phone plays (n=0 → none)
 *   dom://dev/bot/2/say?phrase=fuel_stop&to=all  a bot sends a quick message (to=lead for Lead only)
 *   dom://dev/bot/2/ping?kind=regroup            a bot sends a ping: regroup | regroup_cancel | pulling_over
 *   dom://dev/bot/2/fall-behind?m=1500           bot command: fall-behind | surge-ahead | go-silent | resume | crash | regroup
 *   dom://dev/reset                              everything back to real sensors, bots stopped
 * parseDevLink is pure; it returns null for anything unknown or in a production build.
 */
import { clampSpeed, ROUTES } from '@dom/engine';
import type { AppEnv } from '@/lib/env';
import { isPhraseId, type PhraseId, type QuickTarget } from '@/features/convoy/quickMessages/phrases';
import type { PingKind } from '@/features/convoy/convoyStore';

export const GPS_FIXTURE_NAMES = ['isb-murree-solo', 'city-commute', 'stop-and-go', 'tunnel-gps-loss'] as const;
export const SENSOR_FIXTURE_NAMES = ['simulated-lowside', 'pothole-hit', 'phone-dropped-parked'] as const;
const BOT_ACTIONS = ['fall-behind', 'surge-ahead', 'go-silent', 'resume', 'crash', 'regroup'] as const;

export type DevCommand =
  | { type: 'menu' }
  | { type: 'gps-real' }
  | { type: 'gps'; fixture: string; speed: number; loop: boolean }
  | { type: 'crash'; trace: string }
  | { type: 'bots'; n: number; route: string; me?: number | null }
  | { type: 'bots-me'; me: number | null }
  | { type: 'bot-say'; id: number; phrase: PhraseId; to: QuickTarget }
  | { type: 'bot-ping'; id: number; kind: PingKind }
  | { type: 'bot'; id: number; action: (typeof BOT_ACTIONS)[number]; metres: number }
  | { type: 'voice'; say: string }
  | { type: 'reset' };

export function parseDevLink(link: string, env: AppEnv): DevCommand | null {
  if (env === 'prod') return null;
  let u: URL;
  try {
    // accept dom://dev/x, /dev/x and dev/x
    u = new URL(link.replace(/^dom:\/\//, 'https://dom.invalid/').replace(/^\/?dev\//, 'https://dom.invalid/dev/'));
  } catch {
    return null;
  }
  const parts = u.pathname.split('/').filter(Boolean);
  if (parts[0] !== 'dev') return null;
  const q = u.searchParams;
  const num = (k: string, d: number) => {
    const v = Number(q.get(k));
    return q.has(k) && Number.isFinite(v) ? v : d;
  };
  switch (parts[1]) {
    case 'menu':
      return { type: 'menu' };
    case 'reset':
      return { type: 'reset' };
    case 'sim': {
      const gps = q.get('gps');
      if (gps === 'real') return { type: 'gps-real' };
      if (!gps || !(GPS_FIXTURE_NAMES as readonly string[]).includes(gps)) return null;
      return { type: 'gps', fixture: gps, speed: clampSpeed(num('speed', 1)), loop: q.get('loop') === '1' };
    }
    case 'crash': {
      const trace = q.get('trace') ?? 'simulated-lowside';
      return (SENSOR_FIXTURE_NAMES as readonly string[]).includes(trace) ? { type: 'crash', trace } : null;
    }
    case 'bots': {
      const n = Math.round(num('n', 4));
      const route = q.get('route') ?? 'isb-murree';
      if (n < 0 || n > 8 || !(route in ROUTES)) return null;
      const me = Math.round(num('me', 0));
      if (parts[2] === 'me') return { type: 'bots-me', me: Math.round(num('n', 0)) >= 1 ? Math.round(num('n', 0)) : null };
      return { type: 'bots', n, route, me: me >= 1 && me <= n ? me : null };
    }
    case 'bot': {
      const id = Number(parts[2]);
      const action = parts[3] as (typeof BOT_ACTIONS)[number] | 'say' | 'ping';
      if (!Number.isInteger(id) || id < 1) return null;
      if (action === 'say') {
        const phrase = q.get('phrase');
        return isPhraseId(phrase) ? { type: 'bot-say', id, phrase, to: q.get('to') === 'lead' ? 'lead' : 'all' } : null;
      }
      if (action === 'ping') {
        const kind = q.get('kind');
        return kind === 'regroup' || kind === 'regroup_cancel' || kind === 'pulling_over' ? { type: 'bot-ping', id, kind } : null;
      }
      if (!BOT_ACTIONS.includes(action)) return null;
      return { type: 'bot', id, action, metres: Math.abs(num('m', 1500)) };
    }
    case 'voice': {
      const say = q.get('say')?.trim();
      if (!say) return null;
      return { type: 'voice', say };
    }
    default:
      return null;
  }
}
