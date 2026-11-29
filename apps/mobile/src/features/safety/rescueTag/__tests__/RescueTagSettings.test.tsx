import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design/theme';
import { ToastProvider } from '@/design/components';
import { kv } from '@/lib/kv';
import { RescueTagSettings } from '../RescueTagSettings';

const mockUseContacts = jest.fn();

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), canGoBack: () => true, push: jest.fn() },
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
    i18n: { language: 'en' },
  }),
}));

jest.mock('@/features/contacts/useContacts', () => ({
  useContacts: () => mockUseContacts(),
}));

jest.mock('react-native-qrcode-svg', () => 'QRCode');
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn().mockResolvedValue('file:///tmp/qr.png') }));
jest.mock('expo-print', () => ({ printToFileAsync: jest.fn().mockResolvedValue({ uri: 'file:///tmp/tag.pdf' }) }));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn().mockResolvedValue(true),
  shareAsync: jest.fn().mockResolvedValue(undefined),
}));

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

async function renderScreen() {
  return await render(
    <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
      <ThemeProvider>
        <ToastProvider>
          <RescueTagSettings />
        </ToastProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('RescueTagSettings (F3.8)', () => {
  beforeEach(() => {
    (kv as unknown as { __clear: () => void }).__clear();
    mockUseContacts.mockReturnValue({
      contacts: [
        {
          id: 'c1',
          userId: 'u1',
          name: 'Ammi',
          phoneE164: '+923001111111',
          relationship: 'Mother',
          sortOrder: 0,
          smsEnabled: true,
          helpCircle: true,
          deletedAt: null,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'c2',
          userId: 'u1',
          name: 'Abbu',
          phoneE164: '+923002222222',
          relationship: 'Father',
          sortOrder: 1,
          smsEnabled: true,
          helpCircle: true,
          deletedAt: null,
          createdAt: '',
          updatedAt: '',
        },
      ],
      loading: false,
      error: null,
      atMaxLimit: false,
      testStatusById: {},
      reload: jest.fn(),
      add: jest.fn(),
      update: jest.fn(),
      softDelete: jest.fn(),
      restore: jest.fn(),
      move: jest.fn(),
      sendTest: jest.fn(),
    });
  });

  it('is off by default and shows no contacts in preview until toggled on', async () => {
    const { getByTestId, getByText, queryByTestId } = await renderScreen();
    await waitFor(() => expect(getByTestId('rescue-tag-active-toggle')).toBeTruthy());

    expect(getByTestId('rescue-tag-active-toggle').props.accessibilityState?.checked).toBe(false);
    expect(getByText('rescueTag.previewOffBadge')).toBeTruthy();
    expect(getByTestId('rescue-tag-preview-no-contacts')).toBeTruthy();
    expect(queryByTestId('rescue-tag-preview-contacts')).toBeNull();
  });

  it('updates preview to match contact toggles and medical note', async () => {
    const { getByTestId, getByText, queryByText } = await renderScreen();
    await waitFor(() => expect(getByTestId('rescue-tag-active-toggle')).toBeTruthy());

    await fireEvent.press(getByTestId('rescue-tag-active-toggle'));
    expect(getByText('rescueTag.previewActiveBadge')).toBeTruthy();

    await fireEvent.press(getByTestId('rescue-tag-contact-c1'));
    expect(getByText('rescueTag.publicCallBtn:{"name":"Ammi"}')).toBeTruthy();
    expect(queryByText('rescueTag.publicCallBtn:{"name":"Abbu"}')).toBeNull();

    await fireEvent.changeText(getByTestId('rescue-tag-medical-input'), 'O+ blood');
    expect(getByTestId('rescue-tag-preview-medical')).toBeTruthy();
    expect(getByText('O+ blood')).toBeTruthy();

    await fireEvent.press(getByTestId('rescue-tag-contact-c1'));
    expect(queryByText('rescueTag.publicCallBtn:{"name":"Ammi"}')).toBeNull();
  });

  it('shows empty state when rider has no emergency contacts', async () => {
    mockUseContacts.mockReturnValue({
      contacts: [],
      loading: false,
      error: null,
      atMaxLimit: false,
      testStatusById: {},
      reload: jest.fn(),
      add: jest.fn(),
      update: jest.fn(),
      softDelete: jest.fn(),
      restore: jest.fn(),
      move: jest.fn(),
      sendTest: jest.fn(),
    });
    const { getByTestId } = await renderScreen();
    await waitFor(() => expect(getByTestId('rescue-tag-empty')).toBeTruthy());
  });
});

