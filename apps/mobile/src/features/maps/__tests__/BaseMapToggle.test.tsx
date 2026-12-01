import { fireEvent, screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { BaseMapToggle } from '../BaseMapToggle';
import { buildMapHtml } from '@/features/events/MapPicker';
import { buildConvoyHtml } from '@/features/convoy/ConvoyMap';

// the key lives inside the factory: modules read env while loading, before this file's own variables exist
jest.mock('@/lib/env', () => {
  const actual = jest.requireActual('@/lib/env');
  const state = { key: 'k' };
  return { ...actual, __state: state, config: new Proxy(actual.config, { get: (t, p) => (p === 'maptilerKey' ? state.key : (t as Record<string | symbol, unknown>)[p]) }) };
});
const mockEnv = (jest.requireMock('@/lib/env') as { __state: { key: string } }).__state;
jest.mock('react-native-webview', () => ({ WebView: () => null }));

describe('BaseMapToggle', () => {
  it('with a map key: two choices, the current one selected, and a change is reported', async () => {
    mockEnv.key = 'k';
    const onChange = jest.fn();
    await renderUI(<BaseMapToggle value="road" onChange={onChange} />);
    expect(screen.getByRole('radio', { name: 'Road' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Satellite' }));
    expect(onChange).toHaveBeenCalledWith('satellite');
  });
  it('without a key it is not shown at all (satellite cannot load, and we do not pretend)', async () => {
    mockEnv.key = '';
    await renderUI(<BaseMapToggle value="road" onChange={() => {}} />);
    expect(screen.queryByTestId('base-map')).toBeNull();
    expect(screen.queryByText('Satellite')).toBeNull();
  });
});

describe('map pages', () => {
  const opts = { styleUrl: 'https://x/style.json', brand: '#FC6B05', ink: '#64D2FF', center: { lat: 33.7, lng: 73 } };
  it('the picker page can switch style and puts the route back afterwards, with a casing so it reads on satellite imagery', () => {
    const html = buildMapHtml(opts);
    expect(html).toContain('window.setBase=function');
    expect(html).toContain('diff:false');
    expect(html).toContain("map.on('style.load'");
    expect(html).toContain("id:'rc'"); // casing layer under the route line
    expect(html).not.toContain('map.once(\'load\',apply)'); // the old wait-for-"load" that could drop an update
  });
  it('the convoy page can switch style too', () => {
    const html = buildConvoyHtml(opts);
    expect(html).toContain('window.setBase=function');
    expect(html).toContain('diff:false');
  });
});
