import en from '../../locales/en/common.json';
import ur from '../../locales/ur/common.json';
import { initI18n, isRtl } from '../i18n';

const keys = (o: object, p = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`])).sort();

describe('i18n', () => {
  it('English and Urdu have exactly the same keys', () => {
    expect(keys(ur)).toEqual(keys(en));
  });

  it('no translation is empty', () => {
    const values = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'object' ? values(v) : [v]));
    for (const v of [...values(en), ...values(ur)]) expect(String(v).trim()).not.toBe('');
  });

  it('keeps interpolation placeholders identical across languages', () => {
    const ph = (s: string) => (s.match(/{{\w+}}/g) ?? []).sort();
    expect(ph(ur.welcome.environment)).toEqual(ph(en.welcome.environment));
  });

  it('falls back to English for a missing key and warns in dev', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const i18n = initI18n('ur');
    await i18n.changeLanguage('ur');
    expect(i18n.t('queue.sent')).toBe(ur.queue.sent);
    i18n.addResource('en', 'common', 'only.en', 'English only');
    expect(i18n.t('only.en')).toBe('English only');
    i18n.t('does.not.exist');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('does.not.exist'));
    warn.mockRestore();
  });

  it('Urdu is right-to-left, English is not', () => {
    expect(isRtl('ur')).toBe(true);
    expect(isRtl('en')).toBe(false);
  });
});
