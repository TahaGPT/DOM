import type { ProviderType, RedFlagId } from './safety';

export type Urgency = 'check_soon' | 'inspect_before_riding' | 'stop_now';
export type ReminderType = 'oil' | 'oilFilter' | 'airFilter' | 'chain' | 'brakes' | 'tyres' | 'battery' | 'service' | 'other' | 'none';
export type Area = { title: string; why: string };

export type QuestionReply = { type: 'question'; question: string; options: string[] };
export type AssessmentReply = {
  type: 'assessment';
  urgency: Urgency;
  areas: Area[];
  self_checks: string[];
  provider_type: ProviderType | 'none';
  reminder_type: ReminderType;
  /** 'rules' = the red-flag rules wrote it (no AI involved) */
  source: 'model' | 'rules';
  flags: RedFlagId[];
};
export type Reply = QuestionReply | AssessmentReply;

/** One line of the conversation as kept on the phone. */
export type ThreadMessage = { role: 'user' | 'assistant'; content: string; reply?: Reply };
export type Thread = { id: string; messages: ThreadMessage[]; updatedAt: number; /** true once a conversation has been counted against the monthly limit */ counted?: boolean };
