/**
 * VoiceSheet.test.tsx (F2.4 §9)
 *
 * Tests VoiceSheet UI states (listening, clarifying, error) and suggestion chips.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { VoiceSheet } from '../VoiceSheet';
import { injectVoicePhrase, setRecognizerAdapterForTests } from '../recognizer';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));

jest.mock('@/design/theme', () => ({
  useTheme: () => ({
    colors: {
      scrim: 'rgba(0,0,0,0.6)',
      surface: '#111',
      borderStrong: '#555',
      brand: '#FC6B05',
      onBrand: '#000',
      text2: '#aaa',
    },
    space: { 2: 8, 3: 12, 4: 16 },
  }),
}));

jest.mock('@/design/haptics', () => ({
  haptic: { light: jest.fn(), success: jest.fn(), warning: jest.fn(), error: jest.fn() },
}));

jest.mock('../tts', () => ({
  speak: jest.fn(),
}));

jest.mock('../settingsStore', () => ({
  useVoiceSettings: (sel: (s: { language: 'en' | 'ur' }) => unknown) => sel({ language: 'en' }),
}));

jest.mock('@/design/components', () => {
  const { Pressable, Text, View } = jest.requireActual('react-native');
  return {
    AppText: ({ children, testID }: { children: React.ReactNode; testID?: string }) => (
      <Text testID={testID}>{children}</Text>
    ),
    Chip: ({ label, onPress, testID }: { label: string; onPress: () => void; testID?: string }) => (
      <Pressable onPress={onPress} testID={testID}>
        <Text>{label}</Text>
      </Pressable>
    ),
    Icon: ({ name }: { name: string }) => <View testID={`icon-${name}`} />,
  };
});

describe('VoiceSheet', () => {
  beforeEach(() => {
    setRecognizerAdapterForTests({
      requestPermission: async () => true,
      listen: async () => null,
      stop: jest.fn(),
    });
  });

  afterEach(() => {
    setRecognizerAdapterForTests(null);
  });

  it('shows listening state and triggers intent when a suggestion chip is pressed', async () => {
    const onIntent = jest.fn();
    await render(<VoiceSheet visible onClose={jest.fn()} onIntent={onIntent} />);

    expect(screen.getByTestId('voice-sheet-status').props.children).toBe('voice.listening');

    await fireEvent.press(screen.getByTestId('voice-chip-fuel'));
    expect(onIntent).toHaveBeenCalledWith({ intent: 'find', slot: 'fuel', confidence: 0.9 });
  });

  it('switches to clarifying state when gibberish is injected', async () => {
    const onIntent = jest.fn();
    await render(<VoiceSheet visible onClose={jest.fn()} onIntent={onIntent} />);

    await act(async () => {
      injectVoicePhrase('xyzzy nonsense');
    });

    expect(screen.getByTestId('voice-sheet-status').props.children).toBe('voice.clarifyPrompt');
    expect(onIntent).not.toHaveBeenCalled();
  });

  it('shows error state when recognizer rejects', async () => {
    setRecognizerAdapterForTests({
      requestPermission: async () => true,
      listen: async () => {
        throw new Error('mic failed');
      },
      stop: jest.fn(),
    });

    await render(<VoiceSheet visible onClose={jest.fn()} onIntent={jest.fn()} />);
    expect(screen.getByTestId('voice-sheet-status').props.children).toBe('voice.micError');
  });
});

