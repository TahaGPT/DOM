/**
 * Official portals where a rider can CHECK or PAY dues (F6.6). DOM never reads these sites and never asks for a CNIC:
 * it only opens them in the browser. Every entry was opened and confirmed on its review date. Only links that were
 * confirmed are listed; a region without a confirmed link says so on screen instead of guessing.
 * A test fails when an entry is more than 6 months old, as a reminder to re-check.
 */
export type PortalKind = 'verify' | 'pay' | 'challan' | 'info';
export type Portal = { id: string; region: 'punjab' | 'ict'; kind: PortalKind; url: string; reviewed: string };

export const PORTALS: Portal[] = [
  { id: 'punjab-excise', region: 'punjab', kind: 'info', url: 'https://excise.punjab.gov.pk/', reviewed: '2026-12-01' },
  { id: 'punjab-verify', region: 'punjab', kind: 'verify', url: 'https://mtmis.excise.punjab.gov.pk/', reviewed: '2026-12-01' },
  { id: 'punjab-pay', region: 'punjab', kind: 'pay', url: 'https://epay.punjab.gov.pk/', reviewed: '2026-12-01' },
  { id: 'punjab-challan', region: 'punjab', kind: 'challan', url: 'https://echallan.psca.gop.pk/', reviewed: '2026-12-01' },
  // the ICT Administration page about vehicle registration (it describes the City Islamabad app for token tax; no web portal address was confirmed)
  { id: 'ict-info', region: 'ict', kind: 'info', url: 'https://ictadministration.gov.pk/?p=17', reviewed: '2026-12-01' },
];

/** Regions that have no confirmed portal link yet, shown to the rider as "not available yet". */
export const REGIONS_WITHOUT_LINKS = ['sindh', 'kp', 'balochistan'] as const;

// .gov.pk (federal and provincial departments) and .gop.pk (Government of Punjab agencies such as the Punjab Safe Cities Authority)
export const ALLOWED_HOST_SUFFIXES = ['.gov.pk', '.gop.pk'];

export const hostOf = (url: string): string => new URL(url).hostname;

const SIX_MONTHS_MS = 183 * 86_400_000;
export const isStale = (p: Portal, now: Date = new Date()): boolean => now.getTime() - Date.parse(p.reviewed) > SIX_MONTHS_MS;
