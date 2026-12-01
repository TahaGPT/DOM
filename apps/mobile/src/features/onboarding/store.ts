/**
 * Onboarding draft & step persistence (F1.3).
 * Stored in kv per user so killing the app mid-onboarding resumes at the exact same step with all entered data kept.
 */
import { create } from 'zustand';
import { kv } from '@/lib/kv';
import type { PermissionKind, PermissionStatus } from '@/lib/permissions';

export type OnboardingStep =
  | 'welcome'
  | 'profile'
  | 'bike'
  | 'contacts'
  | 'permissions'
  | 'crash'
  | 'tutorial'
  | 'ready';

export const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  'welcome',
  'profile',
  'bike',
  'contacts',
  'permissions',
  'crash',
  'tutorial',
  'ready',
];

export type BikeDraft = {
  make: string;
  model: string;
  year: string;
  fuelType: 'petrol' | 'ev';
  capacity: string; // tank litres (petrol) or range km (ev)
};

export type EmergencyContactDraft = {
  id: string;
  name: string;
  phone: string; // E.164
  relationship?: string;
};

export type CrashSensitivity = 'low' | 'medium' | 'high';

export type OnboardingDraft = {
  step: OnboardingStep;
  permissionIndex: number;
  displayName: string;
  /** own mobile number, national digits (only asked when the login has no number) */
  ownPhoneDigits: string;
  city: string;
  avatarUri: string | null;
  bike: BikeDraft | null;
  bikeSkipped: boolean;
  contacts: EmergencyContactDraft[];
  contactsSkipped: boolean;
  permissionStatuses: Partial<Record<PermissionKind, PermissionStatus>>;
  crashDetectionEnabled: boolean;
  sensitivity: CrashSensitivity;
  autoDialEnabled: boolean;
  practicedGestures: string[];
};

export function createEmptyDraft(): OnboardingDraft {
  return {
    step: 'welcome',
    permissionIndex: 0,
    displayName: '',
    ownPhoneDigits: '',
    city: '',
    avatarUri: null,
    bike: null,
    bikeSkipped: false,
    contacts: [],
    contactsSkipped: false,
    permissionStatuses: {},
    crashDetectionEnabled: true,
    sensitivity: 'medium',
    autoDialEnabled: false,
    practicedGestures: [],
  };
}

const draftKey = (uid: string) => `onboarding.draft.${uid}`;

type OnboardingStoreState = {
  userId: string | null;
  draft: OnboardingDraft;
};

export const useOnboardingStore = create<OnboardingStoreState>(() => ({
  userId: null,
  draft: createEmptyDraft(),
}));

export function loadOnboardingDraft(userId: string | null): OnboardingDraft {
  if (!userId) {
    const empty = createEmptyDraft();
    useOnboardingStore.setState({ userId: null, draft: empty });
    return empty;
  }
  const saved = kv.getJson<Partial<OnboardingDraft> | null>(draftKey(userId), null);
  const merged: OnboardingDraft = saved ? { ...createEmptyDraft(), ...saved } : createEmptyDraft();
  useOnboardingStore.setState({ userId, draft: merged });
  return merged;
}

export function updateOnboardingDraft(patch: Partial<OnboardingDraft>) {
  useOnboardingStore.setState((state) => {
    const next = { ...state.draft, ...patch };
    if (state.userId) kv.setJson(draftKey(state.userId), next);
    return { draft: next };
  });
}

export function clearOnboardingDraft(userId?: string | null) {
  const uid = userId ?? useOnboardingStore.getState().userId;
  if (uid) kv.remove(draftKey(uid));
  useOnboardingStore.setState({ draft: createEmptyDraft() });
}

export function stepRoute(step: OnboardingStep, permissionKinds: readonly PermissionKind[], permissionIndex = 0): string {
  if (step === 'permissions') {
    const kind = permissionKinds[Math.min(permissionIndex, Math.max(0, permissionKinds.length - 1))] ?? 'locationForeground';
    return `/(onboarding)/permissions/${kind}`;
  }
  return `/(onboarding)/${step}`;
}

export function stepNumber(step: OnboardingStep): number {
  const idx = ONBOARDING_STEPS.indexOf(step);
  return idx < 0 ? 1 : idx;
}

