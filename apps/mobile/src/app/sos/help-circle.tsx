/**
 * /sos/help-circle route (F3.6 — replaces F3.3 placeholder).
 * Renders the full HelpCircleFlow with an optional pre-filled ?problem= param.
 */
import { useLocalSearchParams } from 'expo-router';
import { HelpCircleFlow } from '@/features/helpCircle/HelpCircleFlow';
import type { HelpProblem } from '@/features/helpCircle/problemToCategory';

const VALID_PROBLEMS = new Set<HelpProblem>([
  'puncture',
  'fuel',
  'wont_start',
  'battery',
  'lost',
  'other',
]);

export default function HelpCircleRoute() {
  const { problem } = useLocalSearchParams<{ problem?: string }>();
  const initialProblem: HelpProblem | undefined = VALID_PROBLEMS.has(problem as HelpProblem)
    ? (problem as HelpProblem)
    : undefined;

  return <HelpCircleFlow initialProblem={initialProblem} />;
}
