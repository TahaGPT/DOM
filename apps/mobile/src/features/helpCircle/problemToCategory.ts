/**
 * Maps Help Circle problems to nearby search categories (F3.6).
 * Used to filter the open-now nearby list in the Sent screen.
 */
import type { IconName } from '@/design/components/icons';

export type HelpProblem = 'puncture' | 'fuel' | 'wont_start' | 'battery' | 'lost' | 'other';
export type NearbyCategory = 'tyre' | 'petrol' | 'mechanic' | 'ev_charger' | null;

export function problemToCategory(problem: HelpProblem): NearbyCategory {
  switch (problem) {
    case 'puncture':   return 'tyre';
    case 'fuel':       return 'petrol';
    case 'wont_start': return 'mechanic';
    case 'battery':    return 'ev_charger';
    case 'lost':       return null; // show map instead
    case 'other':      return 'mechanic';
  }
}

export const PROBLEM_LABELS: Record<HelpProblem, string> = {
  puncture:   'Puncture',
  fuel:       'Out of fuel',
  wont_start: "Won't start",
  battery:    'Battery / charge',
  lost:       'Lost',
  other:      'Other',
};

export const PROBLEM_ICONS: Record<HelpProblem, IconName> = {
  puncture:   'tyre',
  fuel:       'fuel',
  wont_start: 'mechanic',
  battery:    'ev',
  lost:       'location',
  other:      'alert',
};
