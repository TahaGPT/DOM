import { parseDevLink } from '../devLinks';

it('maps each dom://dev link to its command', () => {
  expect(parseDevLink('dom://dev/menu', 'dev')).toEqual({ type: 'menu' });
  expect(parseDevLink('dom://dev/sim?gps=city-commute&speed=10', 'local')).toEqual({ type: 'gps', fixture: 'city-commute', speed: 10, loop: false });
  expect(parseDevLink('dom://dev/sim?gps=isb-murree-solo&speed=99&loop=1', 'dev')).toEqual({ type: 'gps', fixture: 'isb-murree-solo', speed: 20, loop: true });
  expect(parseDevLink('dom://dev/sim?gps=real', 'dev')).toEqual({ type: 'gps-real' });
  expect(parseDevLink('dom://dev/crash?trace=simulated-lowside', 'study')).toEqual({ type: 'crash', trace: 'simulated-lowside' });
  expect(parseDevLink('dom://dev/crash', 'dev')).toEqual({ type: 'crash', trace: 'simulated-lowside' });
  expect(parseDevLink('dom://dev/bots?n=4&route=isb-murree', 'dev')).toEqual({ type: 'bots', n: 4, route: 'isb-murree', me: null });
  expect(parseDevLink('dom://dev/bot/2/fall-behind?m=1500', 'dev')).toEqual({ type: 'bot', id: 2, action: 'fall-behind', metres: 1500 });
  expect(parseDevLink('/dev/reset', 'dev')).toEqual({ type: 'reset' });
});

it('rejects unknown fixtures, actions, routes and ids', () => {
  for (const bad of [
    'dom://dev/sim?gps=../../etc/passwd',
    'dom://dev/sim',
    'dom://dev/crash?trace=nope',
    'dom://dev/bots?n=50',
    'dom://dev/bots?route=moon',
    'dom://dev/bot/0/crash',
    'dom://dev/bot/x/crash',
    'dom://dev/bot/2/explode',
    'dom://dev/unknown',
    'dom://settings',
    'not a url at all %%%',
  ]) {
    expect(parseDevLink(bad, 'dev')).toBeNull();
  }
});

it('is ignored entirely in production builds', () => {
  expect(parseDevLink('dom://dev/menu', 'prod')).toBeNull();
  expect(parseDevLink('dom://dev/sim?gps=city-commute&speed=10', 'prod')).toBeNull();
  expect(parseDevLink('dom://dev/crash?trace=simulated-lowside', 'prod')).toBeNull();
});

describe('convoy bot commands (F4.5/F4.6)', () => {
  it('parses ride-as, say and ping links', () => {
    expect(parseDevLink('dom://dev/bots?n=4&route=isb-murree&me=4', 'dev')).toMatchObject({ type: 'bots', n: 4, me: 4 });
    expect(parseDevLink('dom://dev/bots?n=4', 'dev')).toMatchObject({ type: 'bots', n: 4, me: null });
    expect(parseDevLink('dom://dev/bots?n=2&me=7', 'dev')).toMatchObject({ me: null }); // no such bot
    expect(parseDevLink('dom://dev/bots/me?n=2', 'dev')).toEqual({ type: 'bots-me', me: 2 });
    expect(parseDevLink('dom://dev/bots/me?n=0', 'dev')).toEqual({ type: 'bots-me', me: null });
    expect(parseDevLink('dom://dev/bot/2/say?phrase=fuel_stop&to=lead', 'dev')).toEqual({ type: 'bot-say', id: 2, phrase: 'fuel_stop', to: 'lead' });
    expect(parseDevLink('dom://dev/bot/2/say?phrase=fuel_stop', 'dev')).toMatchObject({ to: 'all' });
    expect(parseDevLink('dom://dev/bot/3/ping?kind=pulling_over', 'dev')).toEqual({ type: 'bot-ping', id: 3, kind: 'pulling_over' });
  });
  it('refuses unknown phrases, pings and production builds', () => {
    expect(parseDevLink('dom://dev/bot/2/say?phrase=launch', 'dev')).toBeNull();
    expect(parseDevLink('dom://dev/bot/2/say', 'dev')).toBeNull();
    expect(parseDevLink('dom://dev/bot/2/ping?kind=boom', 'dev')).toBeNull();
    expect(parseDevLink('dom://dev/bot/2/say?phrase=fuel_stop', 'prod')).toBeNull();
  });
});
