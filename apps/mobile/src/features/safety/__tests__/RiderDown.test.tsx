import { fireEvent, render, screen } from '@testing-library/react-native';
import { initI18n } from '@/lib/i18n';
import { ThemeProvider } from '@/design/theme';
import { RiderDownScreen } from '../RiderDownScreen';
import { resetTtsForTests, setTtsAdapterForTests } from '@/features/voice/tts';

beforeAll(() => {
  initI18n('en');
});

describe('RiderDownScreen (F3.5)', () => {
  const spoken: string[] = [];

  beforeEach(() => {
    spoken.length = 0;
    resetTtsForTests();
    setTtsAdapterForTests({
      speak: (text, opts) => {
        spoken.push(text);
        opts.onDone();
      },
      stop: () => {},
    });
  });

  afterEach(() => {
    setTtsAdapterForTests(null);
    resetTtsForTests();
  });

  it('shows distance/direction, speaks alert once, and sends "I\'m going" ping once', async () => {
    const onRespond = jest.fn();
    await render(
      <ThemeProvider>
        <RiderDownScreen
          incidentId="inc-rd-1"
          riderName="Ali"
          riderPhone="+923001112233"
          distanceKm={1.2}
          direction="behind"
          lat={33.6844}
          lng={73.0479}
          responders={['Hamza']}
          onRespond={onRespond}
        />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('rider-down-title').props.children).toBe('ALI MAY HAVE CRASHED');
    expect(screen.getByTestId('rider-down-distance').props.children).toBe('1.2 km behind you');
    expect(screen.getByTestId('rider-down-responders')).toBeTruthy();
    expect(spoken).toHaveLength(1);
    expect(spoken[0]).toContain('Ali may have crashed');

    const goingBtn = screen.getByTestId('rider-down-going');
    await fireEvent.press(goingBtn);
    await fireEvent.press(goingBtn);
    expect(onRespond).toHaveBeenCalledTimes(1);
  });
});

