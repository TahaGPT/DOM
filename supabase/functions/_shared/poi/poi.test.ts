import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { categorize, isEmergency, placeNote, AUTO_WORKSHOP_NOTE, CLINIC_NOTE } from './categorize.ts';
import { dedupe, similarity, type Candidate } from './dedupe.ts';
import { cleanName, metresBetween, toE164 } from './normalize.ts';

describe('categorize', () => {
  const cases: [string, Record<string, string>, string | null][] = [
    ['petrol pump', { amenity: 'fuel' }, 'fuel'],
    ['EV charger', { amenity: 'charging_station' }, 'ev'],
    ['EV charger that refuses motorcycles', { amenity: 'charging_station', motorcycle: 'no' }, null],
    ['hospital', { amenity: 'hospital' }, 'hospital'],
    ['clinic counts as hospital (ranked lower by the database)', { amenity: 'clinic' }, 'hospital'],
    ['police', { amenity: 'police' }, 'police'],
    ['tyre shop', { shop: 'tyres' }, 'tyre'],
    ['tyres as a service', { 'service:vehicle:tyres': 'yes', shop: 'car_repair' }, 'tyre'],
    ['motorcycle repair', { shop: 'motorcycle_repair' }, 'mechanic'],
    ['motorcycle shop that repairs', { shop: 'motorcycle', 'service:vehicle:repair': 'yes' }, 'mechanic'],
    ['motorcycle shop that only sells', { shop: 'motorcycle' }, null],
    ['car mechanic with a bike name', { craft: 'mechanic', name: 'Ali Bike Workshop' }, 'mechanic'],
    ['car repair shop is listed as a mechanic', { shop: 'car_repair', name: 'Ali Autos' }, 'mechanic'],
    ['puncture shop known only by its name', { name: 'Raja Puncture Shop' }, 'tyre'],
    ['Urdu puncture name', { name: 'علی پنکچر' }, 'tyre'],
    ['a cafe with tyre in the name is not a tyre shop', { amenity: 'cafe', name: 'Tyre Cafe' }, null],
    ['a word that only contains tire', { name: 'Retired Colonel Mess' }, null],
    ['unrelated', { amenity: 'cafe' }, null],
  ];
  for (const [label, tags, want] of cases) it(label, () => assert.equal(categorize(tags), want));
  it('only unlabelled auto workshops get the "may also repair bikes" note', () => {
    assert.equal(placeNote({ shop: 'car_repair', name: 'Ali Autos' }), AUTO_WORKSHOP_NOTE);
    assert.equal(placeNote({ shop: 'car_repair', name: 'Ali Bike Workshop' }), null);
    assert.equal(placeNote({ shop: 'motorcycle_repair' }), null);
    assert.equal(placeNote({ shop: 'tyres' }), null);
  });
  it('a hospital is emergency only when the map says so; clinics never, and they say they are clinics', () => {
    assert.equal(isEmergency({ amenity: 'hospital', emergency: 'yes' }), true);
    assert.equal(isEmergency({ amenity: 'hospital' }), false); // unknown is not yes
    assert.equal(placeNote({ amenity: 'clinic' }), CLINIC_NOTE);
    assert.equal(isEmergency({ amenity: 'hospital', emergency: 'no' }), false);
    assert.equal(isEmergency({ amenity: 'clinic' }), false);
  });
});

describe('normalize', () => {
  it('cleans names', () => {
    assert.equal(cleanName('  PSO   PETROL pump '), 'PSO Petrol Pump');
    assert.equal(cleanName('   '), null);
    assert.equal(cleanName(undefined), null);
    assert.equal(cleanName('x'.repeat(300))!.length, 120);
  });
  it('reads Pakistani numbers as E.164, and refuses what it cannot read', () => {
    assert.equal(toE164('0300-1234567'), '+923001234567');
    assert.equal(toE164('+92 51 1234567'), '+92511234567');
    assert.equal(toE164('0092 300 1234567'), '+923001234567');
    assert.equal(toE164('0300 1234567; 051 123456'), '+923001234567');
    assert.equal(toE164('12'), null);
    assert.equal(toE164('call us'), null);
    assert.equal(toE164(undefined), null);
  });
  it('measures distance', () => {
    const d = metresBetween({ lat: 33.7, lng: 73 }, { lat: 33.7, lng: 73.001 });
    assert.ok(d > 90 && d < 95, String(d));
  });
});

const c = (over: Partial<Candidate>): Candidate => ({
  source: 'osm', sourceId: 'a', category: 'fuel', name: 'PSO Petrol Pump', lat: 33.7, lng: 73, phone: null, address: null, openingHours: null, emergency: false, verifiedAt: '2026-01-01T00:00:00Z', ...over,
});

describe('dedupe', () => {
  it('similar names 30 m apart merge, keeping OSM position and adding the missing phone', () => {
    const out = dedupe([c({ source: 'fsq', sourceId: 'f', name: 'PSO Petrol Pump F-7', lat: 33.70027, phone: '+923001234567' }), c({})]);
    assert.equal(out.length, 1);
    assert.equal(out[0]!.source, 'osm');
    assert.equal(out[0]!.lat, 33.7);
    assert.equal(out[0]!.phone, '+923001234567');
  });
  it('different categories stay separate', () => assert.equal(dedupe([c({}), c({ source: 'fsq', category: 'tyre' })]).length, 2));
  it('60 m apart stay separate', () => assert.equal(dedupe([c({}), c({ source: 'fsq', lat: 33.70054 })]).length, 2));
  it('unrelated names close together stay separate', () => assert.equal(dedupe([c({}), c({ source: 'fsq', name: 'Shell Station' , lat: 33.70005})]).length, 2));
  it('similarity is symmetric and 1 for equal names', () => {
    assert.equal(similarity('PSO Pump', 'pso pump'), 1);
    assert.equal(similarity('abc', 'xyz'), 0);
  });
});
