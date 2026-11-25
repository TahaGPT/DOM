/**
 * Privacy filters for telemetry (F1.1; ARCHITECTURE §10–12). Pure functions, unit-tested.
 * Location, phone numbers, emails and contact data must never leave the phone in crash reports or analytics.
 */

/** Keys whose values are always removed (matched case-insensitively against the whole key). */
const SENSITIVE_KEY = /^(lat|lng|lon|long|latitude|longitude|coords?|coordinates|location|position|geo|address|phone|phone_?number|email|e164|contacts?|name|display_?name|ip|ip_address|token|access_?token|refresh_?token|password|polyline|path|route)$/i;
/** Values that look like coordinates, phone numbers or emails are masked even under innocent keys. */
const COORD_PAIR = /-?\d{1,3}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}/g;
const PHONE = /\+?\d[\d\s-]{8,}\d/g;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g;

export const REDACTED = '[redacted]';

export function redactString(s: string): string {
  return s.replace(EMAIL, REDACTED).replace(COORD_PAIR, REDACTED).replace(PHONE, REDACTED);
}

/** Deep-copies `value`, dropping sensitive keys and masking sensitive-looking strings. */
export function redact<T>(value: T, depth = 0): T {
  if (depth > 8) return REDACTED as unknown as T;
  if (typeof value === 'string') return redactString(value) as unknown as T;
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1)) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY.test(k)) continue;
      out[k] = redact(v, depth + 1);
    }
    return out as T;
  }
  return value;
}

type SentryLikeEvent = {
  user?: Record<string, unknown> & { id?: string | number };
  request?: unknown;
  extra?: Record<string, unknown>;
  contexts?: Record<string, unknown>;
  tags?: Record<string, unknown>;
  breadcrumbs?: { message?: string; data?: { [key: string]: unknown } }[];
  message?: string;
  exception?: { values?: { value?: string }[] };
};

/** Sentry `beforeSend`: keep only an opaque user id; scrub everything else. */
export function scrubEvent<E extends SentryLikeEvent>(event: E): E {
  const e = { ...event };
  if (e.user) e.user = e.user.id !== undefined ? { id: e.user.id } : {};
  delete e.request;
  if (e.extra) e.extra = redact(e.extra);
  if (e.contexts) e.contexts = redact(e.contexts);
  if (e.tags) e.tags = redact(e.tags);
  if (e.message) e.message = redactString(e.message);
  if (e.breadcrumbs) {
    e.breadcrumbs = e.breadcrumbs.map((b) => ({
      ...b,
      ...(b.message ? { message: redactString(b.message) } : {}),
      ...(b.data ? { data: redact(b.data) } : {}),
    }));
  }
  if (e.exception?.values) {
    e.exception = { ...e.exception, values: e.exception.values.map((v) => ({ ...v, ...(v.value ? { value: redactString(v.value) } : {}) })) };
  }
  return e;
}

/** Analytics properties: primitives only, sensitive keys dropped, strings masked. */
export function sanitizeProps(props: Record<string, unknown> = {}): Record<string, string | number | boolean | null> {
  const out: Record<string, string | number | boolean | null> = {};
  for (const [k, v] of Object.entries(props)) {
    if (SENSITIVE_KEY.test(k)) continue;
    if (v === null || typeof v === 'number' || typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string') out[k] = redactString(v);
  }
  return out;
}
