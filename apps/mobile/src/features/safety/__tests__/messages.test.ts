import { buildMapLink, buildSafeFollowupText, buildSosSmsText } from '../messages';

describe('SOS message templates (F3.2)', () => {
  it('fills name, place, link, phone and emergency number within <= 2 SMS segments', () => {
    const link = buildMapLink(33.6844, 73.0479);
    const body = buildSosSmsText({
      language: 'en',
      name: 'Ali',
      place: 'Margalla Rd',
      link,
      phone: '+923001234567',
      emergencyNum: '1122',
    });

    expect(body).toContain('Ali');
    expect(body).toContain('Margalla Rd');
    expect(body).toContain('33.68440,73.04790');
    expect(body).toContain('+923001234567');
    expect(body).toContain('1122');
    expect(body.length).toBeLessThanOrEqual(306); // <= 2 GSM-7 segments
  });

  it('builds Urdu variant and safe follow-up', () => {
    const ur = buildSosSmsText({
      language: 'ur',
      name: 'Ali',
      place: 'F-7',
      link: 'https://dom.app/live/abc',
      phone: '+923001234567',
      emergencyNum: '1122',
    });
    expect(ur).toContain('DOM ALERT:');
    expect(ur).toContain('hadsa');

    const safeEn = buildSafeFollowupText({ language: 'en', name: 'Ali', timeLabel: '14:40' });
    expect(safeEn).toContain('14:40');
    expect(safeEn).toContain('safe');
  });
});


it('a rider without a phone number (email or Google sign-in) never produces a blank number', () => {
  for (const language of ['en', 'ur'] as const) {
    const body = buildSosSmsText({ language, name: 'Ali', place: 'F-7', link: 'https://x', phone: '', emergencyNum: '1122' });
    expect(body).toContain('Call Ali now.');
    expect(body).not.toContain(': -');
  }
});
