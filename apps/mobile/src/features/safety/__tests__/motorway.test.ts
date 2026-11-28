import { checkMotorway } from '../motorway';

describe('checkMotorway (F3.4)', () => {
  it('detects points inside M-2 and M-1 motorways', () => {
    expect(checkMotorway(32.92, 72.711)).toEqual({ onMotorway: true, name: 'M-2' });
    expect(checkMotorway(33.751, 72.597)).toEqual({ onMotorway: true, name: 'M-1' });
  });

  it('returns outside for Blue Area Islamabad', () => {
    expect(checkMotorway(33.7077, 73.0501)).toEqual({ onMotorway: false, name: null });
  });
});

