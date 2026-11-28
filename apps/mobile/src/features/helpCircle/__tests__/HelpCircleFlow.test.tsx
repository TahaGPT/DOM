import React from 'react';
import { act, render, fireEvent, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design/theme';
import { HelpCircleFlow } from '../HelpCircleFlow';
import type { UseHelpRequestDeps } from '../useHelpRequest';

// ── Mocks ─────────────────────────────────────────────────────────────────────

jest.mock('@/features/contacts/api', () => ({
  fetchContacts: jest.fn().mockResolvedValue([
    {
      id: 'c-bilal',
      userId: 'u1',
      name: 'Bilal',
      phoneE164: '+923001111111',
      relationship: 'Brother',
      sortOrder: 0,
      smsEnabled: true,
      helpCircle: true,
      deletedAt: null,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'c-ammi',
      userId: 'u1',
      name: 'Ammi',
      phoneE164: '+923002222222',
      relationship: 'Mother',
      sortOrder: 1,
      smsEnabled: true,
      helpCircle: true,
      deletedAt: null,
      createdAt: '',
      updatedAt: '',
    },
  ]),
}));

jest.mock('@/features/ride/rideStore', () => ({
  useRideStore: (sel: (s: { lastFix: null }) => unknown) => sel({ lastFix: null }),
}));

jest.mock('@/features/auth/session', () => ({
  useSession: (sel: (s: { userId: string }) => unknown) => sel({ userId: 'u1' }),
}));

jest.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: () => false,
  getSupabase: () => ({}),
}));

jest.mock('expo-sms', () => ({
  sendSMSAsync: jest.fn().mockResolvedValue({ result: 'sent' }),
}));

jest.mock('expo-router', () => ({
  router: { replace: jest.fn() },
  useLocalSearchParams: () => ({}),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) => {
      if (params) return `${key}:${JSON.stringify(params)}`;
      return key;
    },
    i18n: { language: 'en' },
  }),
}));

// ── Helpers ───────────────────────────────────────────────────────────────────

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function makeDeps(): UseHelpRequestDeps {
  return {
    invokeDispatch: jest.fn().mockResolvedValue({
      requestId: 'req-1',
      composerRecipients: [],
      smsBody: '',
    }),
    closeRequest: jest.fn().mockResolvedValue(undefined),
  };
}

async function renderFlow(deps: UseHelpRequestDeps = makeDeps()) {
  return await render(
    <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
      <ThemeProvider>
        <HelpCircleFlow deps={deps} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('HelpCircleFlow', () => {
  beforeEach(() => { jest.useFakeTimers(); });
  afterEach(() => { jest.useRealTimers(); });

  it('renders SelectPeople with contact tiles', async () => {
    const { getByTestId } = await renderFlow();
    await waitFor(() => expect(getByTestId('tile-c-bilal')).toBeTruthy());
    expect(getByTestId('tile-c-ammi')).toBeTruthy();
    expect(getByTestId('tile-everyone')).toBeTruthy();
  });

  it('Next button disabled until someone selected', async () => {
    const { getByTestId } = await renderFlow();
    await waitFor(() => getByTestId('tile-c-bilal'));
    const next = getByTestId('help-circle-next');
    expect(next).toBeDisabled();
    await fireEvent.press(getByTestId('tile-c-bilal'));
    expect(next).not.toBeDisabled();
  });

  it('3-tap flow: select person → Next → problem → countdown screen', async () => {
    const { getByTestId } = await renderFlow();
    // Screen 1
    await waitFor(() => getByTestId('tile-c-bilal'));
    await fireEvent.press(getByTestId('tile-c-bilal'));
    await fireEvent.press(getByTestId('help-circle-next'));

    // Screen 2
    await waitFor(() => getByTestId('problem-screen'));
    await fireEvent.press(getByTestId('problem-puncture'));

    // Screen 3: countdown
    await waitFor(() => getByTestId('countdown-screen'));
    expect(getByTestId('countdown-number')).toBeTruthy();
  });

  it('cancel during countdown returns to problem screen and sends nothing', async () => {
    const deps = makeDeps();
    const { getByTestId } = await renderFlow(deps);

    await waitFor(() => getByTestId('tile-c-bilal'));
    await fireEvent.press(getByTestId('tile-c-bilal'));
    await fireEvent.press(getByTestId('help-circle-next'));
    await waitFor(() => getByTestId('problem-screen'));
    await fireEvent.press(getByTestId('problem-fuel'));
    await waitFor(() => getByTestId('countdown-screen'));

    // Cancel
    await fireEvent.press(getByTestId('cancel-button'));
    await waitFor(() => getByTestId('problem-screen'));
    expect(deps.invokeDispatch).not.toHaveBeenCalled();
  });

  it('select Everyone selects all contacts', async () => {
    const { getByTestId } = await renderFlow();
    await waitFor(() => getByTestId('tile-everyone'));
    await fireEvent.press(getByTestId('tile-everyone'));
    const next = getByTestId('help-circle-next');
    expect(next).not.toBeDisabled();
  });

  it('after dispatch, shows sent screen', async () => {
    const deps = makeDeps();
    const { getByTestId } = await renderFlow(deps);

    await waitFor(() => getByTestId('tile-c-bilal'));
    await fireEvent.press(getByTestId('tile-c-bilal'));
    await fireEvent.press(getByTestId('help-circle-next'));
    await waitFor(() => getByTestId('problem-screen'));
    await fireEvent.press(getByTestId('problem-wont_start'));
    await waitFor(() => getByTestId('countdown-screen'));

    // Fast-forward past 5 s countdown
    await act(async () => {
      jest.advanceTimersByTime(6000);
      await Promise.resolve(); await Promise.resolve();
      await Promise.resolve(); await Promise.resolve();
      await Promise.resolve(); await Promise.resolve();
    });

    await waitFor(() => getByTestId('sent-screen'));
    expect(deps.invokeDispatch).toHaveBeenCalled();
  });

  it('I am moving closes the flow', async () => {
    const deps = makeDeps();
    const { getByTestId } = await renderFlow(deps);

    await waitFor(() => getByTestId('tile-c-bilal'));
    await fireEvent.press(getByTestId('tile-c-bilal'));
    await fireEvent.press(getByTestId('help-circle-next'));
    await waitFor(() => getByTestId('problem-screen'));
    await fireEvent.press(getByTestId('problem-lost'));
    await waitFor(() => getByTestId('countdown-screen'));

    await act(async () => {
      jest.advanceTimersByTime(6000);
      await Promise.resolve(); await Promise.resolve();
      await Promise.resolve(); await Promise.resolve();
      await Promise.resolve(); await Promise.resolve();
    });

    await waitFor(() => getByTestId('sent-screen'));
    await fireEvent.press(getByTestId('im-moving-button'));
    await waitFor(() => getByTestId('closed-screen'));
    expect(deps.closeRequest).toHaveBeenCalledWith('req-1', 'moving');
  });
});
