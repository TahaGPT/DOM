import { kv } from '@/lib/kv';
import {
  clearOnboardingDraft,
  loadOnboardingDraft,
  ONBOARDING_STEPS,
  stepRoute,
  updateOnboardingDraft,
  useOnboardingStore,
} from '../store';

describe('onboarding flow & persistence', () => {
  beforeEach(() => {
    (kv as unknown as { __clear?: () => void }).__clear?.();
    useOnboardingStore.setState({ userId: null });
    clearOnboardingDraft(null);
  });

  it('follows the expected step order and builds routes cleanly', () => {
    expect(ONBOARDING_STEPS).toEqual([
      'welcome',
      'profile',
      'bike',
      'contacts',
      'permissions',
      'crash',
      'tutorial',
      'ready',
    ]);
    expect(stepRoute('profile', ['locationForeground', 'notifications'], 0)).toBe('/(onboarding)/profile');
    expect(stepRoute('permissions', ['locationForeground', 'notifications'], 1)).toBe('/(onboarding)/permissions/notifications');
  });

  it('keeps entered data across steps and resumes at the saved step after restart', () => {
    loadOnboardingDraft('rider-1');
    updateOnboardingDraft({
      displayName: 'Ayesha',
      city: 'Islamabad',
      bike: { make: 'Honda', model: 'CG 125', year: '2024', fuelType: 'petrol', capacity: '9.2' },
      step: 'contacts',
    });

    // Simulate app kill by resetting in-memory store, then reloading from kv
    useOnboardingStore.setState({ userId: null });
    const resumed = loadOnboardingDraft('rider-1');

    expect(resumed.step).toBe('contacts');
    expect(resumed.displayName).toBe('Ayesha');
    expect(resumed.city).toBe('Islamabad');
    expect(resumed.bike?.model).toBe('CG 125');
  });
});

