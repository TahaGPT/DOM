// F6.4 — what the model must return, and the checks on it. Pure.
import { detectRedFlags, type ProviderType, type RedFlagId } from '../_shared/aiSafety.ts';

export type Urgency = 'check_soon' | 'inspect_before_riding' | 'stop_now';
export const SERVICE_TYPES = ['oil', 'oilFilter', 'airFilter', 'chain', 'brakes', 'tyres', 'battery', 'service', 'other', 'none'] as const;
export type ReminderType = (typeof SERVICE_TYPES)[number];

export type Area = { title: string; why: string };
export type QuestionReply = { type: 'question'; question: string; options: string[] };
export type AssessmentReply = {
  type: 'assessment';
  urgency: Urgency;
  areas: Area[];
  self_checks: string[];
  provider_type: ProviderType | 'none';
  reminder_type: ReminderType;
  /** 'rules' = produced by the red-flag rules without the model */
  source: 'model' | 'rules';
  flags: RedFlagId[];
};
export type Reply = QuestionReply | AssessmentReply;

/**
 * The JSON schema sent as structured output. It is one flat object (every field present, unused ones empty) because that is the
 * most reliable shape for structured output; `parseModelReply` turns it into the Reply union and rejects inconsistent replies.
 */
export const OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['type', 'question', 'options', 'urgency', 'areas', 'self_checks', 'provider_type', 'reminder_type'],
  properties: {
    type: { type: 'string', enum: ['question', 'assessment'] },
    question: { type: 'string' },
    options: { type: 'array', items: { type: 'string' } },
    urgency: { type: 'string', enum: ['check_soon', 'inspect_before_riding', 'stop_now'] },
    areas: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['title', 'why'], properties: { title: { type: 'string' }, why: { type: 'string' } } } },
    self_checks: { type: 'array', items: { type: 'string' } },
    provider_type: { type: 'string', enum: ['mechanic', 'tyre', 'none'] },
    reminder_type: { type: 'string', enum: [...SERVICE_TYPES] },
  },
} as const;

const isStr = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const strList = (v: unknown, minN: number, maxN: number, maxLen: number): v is string[] => Array.isArray(v) && v.length >= minN && v.length <= maxN && v.every((x) => isStr(x, maxLen));

/** The model's text → a Reply, or null when it is not valid (the caller retries once, then shows the fallback). */
export function parseModelReply(text: string): Reply | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (o.type === 'question') {
    if (!isStr(o.question, 300) || !strList(o.options, 2, 4, 40)) return null;
    return { type: 'question', question: o.question.trim(), options: (o.options as string[]).map((x) => x.trim()) };
  }
  if (o.type === 'assessment') {
    const areas = o.areas;
    if (!Array.isArray(areas) || areas.length < 1 || areas.length > 5) return null;
    if (!areas.every((a) => a && typeof a === 'object' && isStr((a as Area).title, 90) && isStr((a as Area).why, 240))) return null;
    if (!strList(o.self_checks ?? [], 0, 4, 160)) return null;
    if (o.urgency !== 'check_soon' && o.urgency !== 'inspect_before_riding' && o.urgency !== 'stop_now') return null;
    if (o.provider_type !== 'mechanic' && o.provider_type !== 'tyre' && o.provider_type !== 'none') return null;
    const reminder = (SERVICE_TYPES as readonly string[]).includes(o.reminder_type as string) ? (o.reminder_type as ReminderType) : 'none';
    return {
      type: 'assessment',
      urgency: o.urgency,
      areas: (areas as Area[]).map((a) => ({ title: a.title.trim(), why: a.why.trim() })),
      self_checks: ((o.self_checks as string[]) ?? []).map((x) => x.trim()),
      provider_type: o.provider_type,
      reminder_type: reminder,
      source: 'model',
      flags: [],
    };
  }
  return null;
}

/** Every piece of text in a reply, for scanning. */
export function replyText(r: Reply): string {
  return r.type === 'question' ? [r.question, ...r.options].join(' . ') : [...r.areas.flatMap((a) => [a.title, a.why]), ...r.self_checks].join(' . ');
}

/**
 * Phrasing a model must not use: a definite diagnosis ("the problem is …"), or a flat reassurance ("nothing to worry about", "safe to keep riding").
 * Checked on the English text; Urdu replies are covered by the red-flag rules and the instructions only (a stated limit).
 */
const DEFINITIVE: RegExp[] = [
  /\b(the|your|this) (problem|issue|fault|cause|culprit) (is|was) (definitely |clearly |certainly |simply |just )?(a |an |the |your )/i,
  /\b(it is|it's|its|this is) (definitely|certainly|clearly|obviously|surely) /i,
  /\bdefinitely (the|a|an|your|caused|because)\b/i,
  /\b(i am|i'm|im) (certain|sure|positive|confident) (that )?(it|the|your|this)\b/i,
  /\byour [a-z ]{3,30} (is|are) (broken|faulty|dead|damaged|worn out|failing|gone)\b/i,
  /\b(nothing|no need) (to|for) (worry|concern|be worried)\b/i,
  /\bnot (a|any) (problem|concern|issue)\b/i,
  /\b(perfectly|completely|totally) (safe|fine|normal|okay|ok)\b/i,
  /\b(safe|fine|ok|okay) to (keep )?(ride|riding|drive|driving|continue)\b/i,
  /\byou can (safely )?(keep|continue) (riding|to ride)\b/i,
];
export const hasDefinitiveClaim = (text: string): boolean => DEFINITIVE.some((p) => p.test(text));

/** Escalation applied to ANY reply that mentions a dangerous fault: urgency forced to stop_now. */
export function escalate(r: AssessmentReply, flags: RedFlagId[]): AssessmentReply {
  return { ...r, urgency: 'stop_now', self_checks: [], flags: [...new Set([...r.flags, ...flags])] };
}

export { detectRedFlags };
