import { fireEvent, screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { BaseMapToggle } from '../BaseMapToggle';
import { MapLayersSheet } from '../MapLayersSheet';
import { buildMapHtml } from '@/features/events/MapPicker';
import { buildConvoyHtml } from '@/features/convoy/ConvoyMap';

// the key lives inside the factory: modules read env while loading, before this file's own variables exist
jest.mock('@/lib/env', () => {
  const actual = jest.requireActual('@/lib/env');
  const state = { key: 'k' };
  return {
    ...actual,
    __state: state,
    config: new Proxy(actual.config, {
      get: (t, p) => (p === 'maptilerKey' ? state.key : (t as Record<string | symbol, unknown>)[p]),
    }),
  };
});
const mockEnv = (jest.requireMock('@/lib/env') as { __state: { key: string } }).__state;
jest.mock('react-native-webview', () => ({ WebView: () => null }));

describe('BaseMapToggle', () => {
  it('shows Standard/Road, Satellite, and Hybrid choices when keyed and reports selection changes', async () => {
    mockEnv.key = 'k';
    const onChange = jest.fn();
    await renderUI(<BaseMapToggle value="road" onChange={onChange} />);
    expect(screen.getByRole('radio', { name: 'Road' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Satellite' }));
    expect(onChange).toHaveBeenCalledWith('satellite');
    await fireEvent.press(screen.getByRole('radio', { name: 'Hybrid' }));
    expect(onChange).toHaveBeenCalledWith('hybrid');
  });

  it('keeps Satellite and Hybrid unlocked and interactive even without a MapTiler key', async () => {
    mockEnv.key = '';
    const onChange = jest.fn();
    await renderUI(<BaseMapToggle value="road" onChange={onChange} />);
    expect(screen.getByTestId('base-map')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Satellite' }));
    expect(onChange).toHaveBeenCalledWith('satellite');
  });
});

describe('MapLayersSheet', () => {
  it('lets the user switch between Standard, Satellite, Hybrid, and 3D View', async () => {
    const onSelectBase = jest.fn();
    const onToggle3d = jest.fn();
    const onClose = jest.fn();
    await renderUI(
      <MapLayersSheet
        visible
        onClose={onClose}
        base="road"
        onSelectBase={onSelectBase}
        is3d={false}
        onToggle3d={onToggle3d}
      />,
    );
    await fireEvent.press(screen.getByTestId('layer-type-satellite'));
    expect(onSelectBase).toHaveBeenCalledWith('satellite');
    await fireEvent.press(screen.getByTestId('layer-type-hybrid'));
    expect(onSelectBase).toHaveBeenCalledWith('hybrid');
    await fireEvent.press(screen.getByTestId('layer-3d'));
    expect(onToggle3d).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByTestId('layers-sheet-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('map pages', () => {
  const opts = { styleUrl: 'https://x/style.json', brand: '#FC6B05', ink: '#64D2FF', center: { lat: 33.7, lng: 73 } };

  it('the picker page draws glowing orange route pattern layers, supports 3D pitch, and re-adds route on style switch', () => {
    const html = buildMapHtml(opts);
    expect(html).toContain('window.setBase=function');
    expect(html).toContain('window.setPitch=function');
    expect(html).toContain('diff:false');
    expect(html).toContain("map.on('style.load'");
    expect(html).toContain("id:'rg'");
    expect(html).toContain("id:'rc'");
    expect(html).toContain("id:'r'");
    expect(html).toContain("id:'rd'");
    expect(html).not.toContain("map.once('load',apply)");
  });

  it('the convoy page can switch style and 3D pitch too', () => {
    const html = buildConvoyHtml(opts);
    expect(html).toContain('window.setBase=function');
    expect(html).toContain('window.setPitch=function');
    expect(html).toContain('diff:false');
  });
});
