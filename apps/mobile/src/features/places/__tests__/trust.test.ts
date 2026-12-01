import { agoShort, trustOf } from '../trust';
import { placeStatus } from '../status';

const now = new Date('2026-12-02T10:00:00Z');
const mins = (m: number) => new Date(now.getTime() - m * 60_000).toISOString();

describe('trust labels', () => {
  it('only community spots carry a trust label', () => {
    expect(trustOf({ source: 'osm', confirmCount: 9, lastConfirmedAt: null }, now)).toEqual({ kind: 'none' });
  });
  it('unverified until 3 different riders confirm', () => {
    expect(trustOf({ source: 'community', confirmCount: 0, lastConfirmedAt: null }, now)).toEqual({ kind: 'unverified' });
    expect(trustOf({ source: 'community', confirmCount: 2, lastConfirmedAt: mins(5) }, now)).toEqual({ kind: 'unverified' });
    expect(trustOf({ source: 'community', confirmCount: 3, lastConfirmedAt: mins(2 * 24 * 60) }, now)).toEqual({ kind: 'confirmed', count: 3, ago: '2 d' });
  });
  it('ages are short words', () => expect([agoShort(0), agoShort(8), agoShort(120), agoShort(3 * 1440)]).toEqual(['1 min', '8 min', '2 h', '3 d']));
});

describe('status precedence', () => {
  const hours = '24/7';
  it('a recent "closed" check-in beats the listed hours', () => {
    const s = placeStatus({ openingHours: hours, checkinState: 'closed', checkinAt: mins(120) }, now);
    expect(s).toMatchObject({ key: 'closedConfirmed', open: false, params: { ago: '2 h' } });
  });
  it('a recent "open" check-in beats hours that say closed', () => {
    const s = placeStatus({ openingHours: 'Mo-Su 20:00-23:00', checkinState: 'open', checkinAt: mins(8) }, now);
    expect(s).toMatchObject({ key: 'openConfirmed', open: true, params: { ago: '8 min' } });
  });
  it('a check-in older than 3 hours stops counting', () => {
    expect(placeStatus({ openingHours: hours, checkinState: 'closed', checkinAt: mins(200) }, now).key).toBe('open');
  });
});
