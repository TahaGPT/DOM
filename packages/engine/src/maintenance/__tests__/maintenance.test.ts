import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { bikeClass, defaultInterval, kmPerLitre, nextDue } from '../index.ts';

const base = { lastKm: 12000, lastDate: '2026-09-01', odometerKm: 12500, today: '2026-12-01' };

describe('nextDue', () => {
  it('km only: 500 km used of 1000 → due in 500, ok', () => {
    const r = nextDue({ ...base, intervalKm: 1000 });
    assert.deepEqual([r.status, r.dueKm, r.kmLeft, r.basis], ['ok', 13000, 500, 'km']);
  });
  it('soon = within 10% of the distance interval', () => {
    assert.equal(nextDue({ ...base, intervalKm: 1000, odometerKm: 12900 }).status, 'soon');
    assert.equal(nextDue({ ...base, intervalKm: 1000, odometerKm: 12899 }).status, 'ok');
  });
  it('due now at exactly the interval, overdue beyond it', () => {
    assert.equal(nextDue({ ...base, intervalKm: 1000, odometerKm: 13000 }).status, 'due');
    const r = nextDue({ ...base, intervalKm: 1000, odometerKm: 13200 });
    assert.deepEqual([r.status, r.kmLeft], ['overdue', -200]);
  });
  it('date only: 90 days after 1 Sep is 30 Nov, so 1 Dec is overdue by 1 day', () => {
    const r = nextDue({ ...base, intervalDays: 90 });
    assert.deepEqual([r.status, r.dueDate, r.daysLeft, r.basis], ['overdue', '2026-11-30', -1, 'date']);
  });
  it('soon = within 7 days of the date', () => {
    assert.equal(nextDue({ ...base, intervalDays: 97 }).status, 'soon'); // due 7 Dec: 6 days
    assert.equal(nextDue({ ...base, intervalDays: 105 }).status, 'ok');
  });
  it('whichever comes first wins: km still fine but the date has passed → overdue by date', () => {
    const r = nextDue({ ...base, intervalKm: 5000, intervalDays: 90 });
    assert.deepEqual([r.status, r.basis], ['overdue', 'date']);
  });
  it('whichever comes first wins: date fine but the km are used up → by km', () => {
    const r = nextDue({ ...base, intervalKm: 400, intervalDays: 365 });
    assert.deepEqual([r.status, r.basis, r.kmLeft], ['overdue', 'km', -100]);
  });
  it('no interval at all: nothing is ever due', () => {
    assert.equal(nextDue({ ...base }).status, 'ok');
    assert.equal(nextDue({ ...base, intervalKm: 0, intervalDays: null }).basis, null);
  });
  it('crosses a year end correctly', () => assert.equal(nextDue({ ...base, lastDate: '2026-12-20', today: '2027-01-02', intervalDays: 30 }).daysLeft, 17));
});

describe('kmPerLitre', () => {
  it('needs two full tanks', () => {
    assert.equal(kmPerLitre([]), null);
    assert.equal(kmPerLitre([{ odometerKm: 1000, litres: 8, fullTank: true }]), null);
  });
  it('full to full: 300 km on 6 litres put in after the first fill = 50 km/L', () => {
    assert.equal(kmPerLitre([{ odometerKm: 1000, litres: 8, fullTank: true }, { odometerKm: 1300, litres: 6, fullTank: true }]), 50);
  });
  it('partial fills in between add their litres but are not a measuring point', () => {
    const r = kmPerLitre([
      { odometerKm: 1000, litres: 8, fullTank: true },
      { odometerKm: 1150, litres: 2, fullTank: false },
      { odometerKm: 1300, litres: 4, fullTank: true },
    ]);
    assert.equal(r, 50); // 300 km / (2 + 4) litres
  });
  it('the first fill litres do not count (that fuel was burned before the start point)', () => {
    assert.equal(kmPerLitre([{ odometerKm: 0, litres: 50, fullTank: true }, { odometerKm: 100, litres: 2, fullTank: true }]), 50);
  });
  it('a trailing partial fill is ignored until the next full one', () => {
    const r = kmPerLitre([{ odometerKm: 1000, litres: 8, fullTank: true }, { odometerKm: 1300, litres: 6, fullTank: true }, { odometerKm: 1400, litres: 1, fullTank: false }]);
    assert.equal(r, 50);
  });
  it('order of entry does not matter', () => {
    assert.equal(kmPerLitre([{ odometerKm: 1300, litres: 6, fullTank: true }, { odometerKm: 1000, litres: 8, fullTank: true }]), 50);
  });
});

describe('defaults', () => {
  it('classes by engine size; EV by fuel', () => {
    assert.deepEqual([bikeClass(70, 'petrol'), bikeClass(null, 'petrol'), bikeClass(150, 'petrol'), bikeClass(250, 'petrol'), bikeClass(650, 'petrol'), bikeClass(null, 'ev')], ['small', 'small', 'small', 'mid', 'large', 'ev']);
  });
  it('a 125 cc commuter gets 1,000 km oil changes; an EV has no oil', () => {
    assert.deepEqual(defaultInterval('small', 'oil'), { intervalKm: 1000, intervalDays: 90 });
    assert.equal(defaultInterval('ev', 'oil'), null);
    assert.equal(defaultInterval('small', 'other'), null);
  });
});
