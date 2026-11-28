/**
 * buttonTwins.test.tsx (F2.3 §9)
 *
 * Tests that every gesture action is reachable through visible buttons
 * with proper accessibility labels when ButtonTwins is visible.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ButtonTwins } from '../ButtonTwins';
import type { GestureContext } from '../actions';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));

jest.mock('@/design/theme', () => ({
  useTheme: () => ({ space: { 2: 8, 4: 16 } }),
}));

jest.mock('@/design/components', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    Button: ({ label, onPress, testID }: { label: string; onPress: () => void; testID?: string }) => (
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} testID={testID}>
        <Text>{label}</Text>
      </Pressable>
    ),
  };
});

function makeCtx(): GestureContext {
  return {
    speak: jest.fn(),
    t: (k) => k,
    switchPanel: jest.fn(),
    triggerQuickFind: jest.fn(),
    triggerRegroup: jest.fn(),
    speakStatus: jest.fn(),
  };
}

describe('ButtonTwins', () => {
  it('renders nothing when visible is false', async () => {
    await render(<ButtonTwins visible={false} ctx={makeCtx()} />);
    expect(screen.queryByTestId('gesture-button-twins')).toBeNull();
  });

  it('triggers every gesture action through accessible buttons', async () => {
    const ctx = makeCtx();
    await render(<ButtonTwins visible ctx={ctx} />);

    await fireEvent.press(screen.getByTestId('twin-speak-status'));
    expect(ctx.speakStatus).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByTestId('twin-quick-find'));
    expect(ctx.triggerQuickFind).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByTestId('twin-regroup'));
    expect(ctx.triggerRegroup).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByTestId('twin-panel-prev'));
    expect(ctx.switchPanel).toHaveBeenCalledWith(-1);

    await fireEvent.press(screen.getByTestId('twin-panel-next'));
    expect(ctx.switchPanel).toHaveBeenCalledWith(1);
  });
});

