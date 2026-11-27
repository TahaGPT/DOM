/** Applies a DevCommand to the harness (F1.7, dev builds only). Shared by the dev menu and the dom://dev links. */
import { botCommand, startBots, stopBots } from './bots';
import type { DevCommand } from './devLinks';
import { resetSim, setSim } from './simStore';

export function applyDevCommand(cmd: DevCommand) {
  switch (cmd.type) {
    case 'menu':
      return;
    case 'gps-real':
      return setSim((s) => ({ ...s, location: { mode: 'real' } }));
    case 'gps':
      return setSim((s) => ({ ...s, location: { mode: 'replay', fixture: cmd.fixture, speed: cmd.speed, loop: cmd.loop } }));
    case 'crash':
      return setSim((s) => ({ ...s, motion: { mode: 'replay', fixture: cmd.trace } }));
    case 'bots':
      return cmd.n === 0 ? stopBots() : startBots(cmd.n, cmd.route);
    case 'bot':
      botCommand(cmd.id, cmd.action, cmd.metres);
      return;
    case 'reset':
      stopBots();
      return resetSim();
  }
}
