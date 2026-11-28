import { problemToCategory, PROBLEM_LABELS } from '../problemToCategory';

describe('problemToCategory', () => {
  it('maps puncture → tyre', () => {
    expect(problemToCategory('puncture')).toBe('tyre');
  });
  it('maps fuel → petrol', () => {
    expect(problemToCategory('fuel')).toBe('petrol');
  });
  it('maps wont_start → mechanic', () => {
    expect(problemToCategory('wont_start')).toBe('mechanic');
  });
  it('maps battery → ev_charger', () => {
    expect(problemToCategory('battery')).toBe('ev_charger');
  });
  it('maps lost → null (show map)', () => {
    expect(problemToCategory('lost')).toBeNull();
  });
  it('maps other → mechanic', () => {
    expect(problemToCategory('other')).toBe('mechanic');
  });
  it('has labels for all problems', () => {
    const problems = ['puncture','fuel','wont_start','battery','lost','other'] as const;
    for (const p of problems) {
      expect(typeof PROBLEM_LABELS[p]).toBe('string');
    }
  });
});

