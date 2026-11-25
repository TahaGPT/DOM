/** Remote flags from public.app_config (F1.1). Validate before trusting server data. */
import { z } from 'zod';

export const crashDetectionFlag = z.object({
  enabled: z.boolean(),
  sensitivityOverride: z.enum(['low', 'med', 'high']).nullable(),
});
export type CrashDetectionFlag = z.infer<typeof crashDetectionFlag>;

/** Safe default when the flag is missing or malformed: crash detection stays ON (safety feature). */
export const CRASH_DETECTION_DEFAULT: CrashDetectionFlag = { enabled: true, sensitivityOverride: null };

export function parseCrashDetectionFlag(value: unknown): CrashDetectionFlag {
  const r = crashDetectionFlag.safeParse(value);
  return r.success ? r.data : CRASH_DETECTION_DEFAULT;
}
