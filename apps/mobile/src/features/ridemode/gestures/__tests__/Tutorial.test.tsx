/**
 * Tutorial.test.tsx (F2.3 §9)
 *
 * Tests GestureTutorial:
 * - practicing each card marks it done and fires onPractice
 * - skip calls onSkip
 * - finish calls onFinish
 * - replay starts with empty practiced list when initialPracticed is omitted
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { GestureTutorial, TUTORIAL_CARDS } from '../Tutorial';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));

jest.mock('@/design/theme', () => ({
  useTheme: () => ({
    colors: { brandInk: '#FC6B05', text1: '#fff', text2: '#aaa' },
    space: { 2: 8, 3: 12, 4: 16, 6: 24, 12: 48 },
  }),
}));

jest.mock('@/design/haptics', () => ({
  haptic: { success: jest.fn() },
}));

jest.mock('@/design/components', () => {
  const { Pressable, Text, View } = jest.requireActual('react-native');
  return {
    AppText: ({ children }: { children: React.ReactNode }) => <Text>{children}</Text>,
    Button: ({ label, onPress, testID }: { label: string; onPress: () => void; testID?: string }) => (
      <Pressable onPress={onPress} testID={testID}>
        <Text>{label}</Text>
      </Pressable>
    ),
    Card: ({ children, testID }: { children: React.ReactNode; testID?: string }) => (
      <View testID={testID}>{children}</View>
    ),
    Icon: () => <View />,
    StatusPill: ({ label, testID }: { label: string; testID?: string }) => (
      <Text testID={testID}>{label}</Text>
    ),
  };
});

describe('GestureTutorial', () => {
  it('marks each card as practiced when its practice button is pressed', async () => {
    const onPractice = jest.fn();
    const onFinish = jest.fn();
    const onSkip = jest.fn();

    await render(
      <GestureTutorial onPractice={onPractice} onFinish={onFinish} onSkip={onSkip} />,
    );

    for (const card of TUTORIAL_CARDS) {
      await fireEvent.press(screen.getByTestId(`gesture-practice-${card.id}`));
      expect(screen.getByTestId(`gesture-done-${card.id}`)).toBeTruthy();
    }

    expect(onPractice).toHaveBeenCalledTimes(TUTORIAL_CARDS.length);

    await fireEvent.press(screen.getByTestId('tutorial-finish'));
    expect(onFinish).toHaveBeenCalledWith(TUTORIAL_CARDS.map((c) => c.id));
  });

  it('calls onSkip when skip button is pressed', async () => {
    const onSkip = jest.fn();
    await render(<GestureTutorial onFinish={jest.fn()} onSkip={onSkip} />);

    await fireEvent.press(screen.getByTestId('tutorial-skip'));
    expect(onSkip).toHaveBeenCalledWith([]);
  });
});

