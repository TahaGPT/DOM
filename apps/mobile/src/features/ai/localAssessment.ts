import { type RedFlag } from './safety';
import type { AssessmentReply } from './types';

type T = (k: string) => string;

/** The "stop riding" answer built on the phone from the red-flag rules: no AI, no network, no quota (matches the server's rule answer). */
export function localAssessment(flags: RedFlag[], t: T): AssessmentReply {
  return {
    type: 'assessment',
    urgency: 'stop_now',
    areas: flags.slice(0, 5).map((f) => ({ title: t(`ai.red.${f.id}.title`), why: t(`ai.red.${f.id}.why`) })),
    self_checks: [],
    provider_type: flags.some((f) => f.provider === 'mechanic') ? 'mechanic' : 'tyre',
    reminder_type: 'none',
    source: 'rules',
    flags: flags.map((f) => f.id),
  };
}
