import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design/theme';
import { kv } from '@/lib/kv';
import { BeaconScreen, type BeaconHardwareDeps } from '../BeaconScreen';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), canGoBack: () => true, replace: jest.fn() },
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en' },
  }),
}));

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function makeHw(overrides: Partial<BeaconHardwareDeps> = {}): BeaconHardwareDeps {
  return {
    getBrightness: jest.fn().mockResolvedValue(0.4),
    setBrightness: jest.fn().mockResolvedValue(undefined),
    activateKeepAwake: jest.fn().mockResolvedValue(undefined),
    deactivateKeepAwake: jest.fn().mockResolvedValue(undefined),
    getBatteryPct: jest.fn().mockResolvedValue(46),
    isTorchSupported: jest.fn().mockResolvedValue(false),
    setTorch: jest.fn().mockResolvedValue(undefined),
    setTone: jest.fn().mockResolvedValue(undefined),
    isReduceMotionEnabled: jest.fn().mockResolvedValue(false),
    ...overrides,
  };
}

async function renderBeacon(hw: BeaconHardwareDeps = makeHw(), onStop?: () => void) {
  return await render(
    <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
      <ThemeProvider>
        <BeaconScreen hw={hw} onStop={onStop} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('BeaconScreen', () => {
  beforeEach(() => {
    (kv as unknown as { __clear: () => void }).__clear();
  });

  it('shows photosensitivity warning on first use and persists steady choice', async () => {
    const { getByText } = await renderBeacon();
    await waitFor(() => expect(getByText('beacon.warningTitle')).toBeTruthy());
    await fireEvent.press(getByText('beacon.warningSteady'));
    expect(kv.get('beacon.steadyMode')).toBe('1');
    expect(kv.get('beacon.warningAck')).toBe('1');
  });

  it('shows torch-unsupported notice and allows ticking checklist items', async () => {
    kv.set('beacon.warningAck', '1');
    const { getByTestId } = await renderBeacon();
    await waitFor(() => expect(getByTestId('torch-unsupported-note')).toBeTruthy());

    const item = getByTestId('checklist-offCarriageway');
    expect(item.props.accessibilityState?.checked).toBe(false);
    await fireEvent.press(item);
    expect(getByTestId('checklist-offCarriageway').props.accessibilityState?.checked).toBe(true);
  });

  it('restores previous brightness and turns off torch/tone/keep-awake on Stop', async () => {
    kv.set('beacon.warningAck', '1');
    const hw = makeHw({ isTorchSupported: jest.fn().mockResolvedValue(true) });
    const onStop = jest.fn();
    const { getByTestId } = await renderBeacon(hw, onStop);

    await waitFor(() => expect(hw.setBrightness).toHaveBeenCalledWith(1.0));
    await fireEvent.press(getByTestId('beacon-stop-button'));

    await waitFor(() => {
      expect(hw.setTorch).toHaveBeenCalledWith(false);
      expect(hw.setTone).toHaveBeenCalledWith(false);
      expect(hw.deactivateKeepAwake).toHaveBeenCalled();
      expect(hw.setBrightness).toHaveBeenCalledWith(0.4);
      expect(onStop).toHaveBeenCalled();
    });
  });
});

