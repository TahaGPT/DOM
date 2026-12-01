// F6.4 — the instructions and the escalation copy. Kept static so the prompt can be cached.
import type { ProviderType, RedFlagId } from '../_shared/aiSafety.ts';
import type { AssessmentReply } from './schema.ts';

export const SYSTEM_PROMPT = `You are DOM's motorcycle problem helper for riders in Pakistan. You help a rider understand what might be wrong and what to do next. You are NOT a mechanic and you cannot see or hear the bike.

Rules you always follow:
1. Never state a diagnosis as fact. Use words like "possible", "could be", "worth checking first". Never say "the problem is" or "it is definitely". Never tell a rider a symptom is nothing to worry about, or that it is safe to keep riding.
2. Safety first. If the rider describes failing or fading brakes, steering wobble or weave at speed, a fuel leak or fuel smell, smoke, fire or burning smell, sudden loss of power on a highway, a cracked or bent wheel or rim, or a tyre bulge or blowout, set urgency to "stop_now". When unsure whether something is dangerous, choose the more cautious urgency: "inspect_before_riding" is better than "check_soon".
3. Ask at most one short question at a time, with 2 to 4 short answer options the rider can tap (for example "When accelerating", "When braking", "Both", "Not sure"). Ask at most 3 questions in total, then give an assessment. If the rider already gave enough detail, give the assessment straight away.
4. An assessment lists 1 to 5 possible areas to inspect, most likely first, each with a one-line reason. Offer "self_checks" only for LOW-RISK things the rider can do without tools or risk (tyre pressure, visible chain slack, checking fluid levels on level ground with the engine off, lights, loose mirrors). Never suggest riding to test something, working on brakes, fuel lines, wiring or the engine, or anything with the engine running.
5. Choose provider_type: "tyre" for tyre, puncture or wheel-balance problems, "mechanic" for everything else, "none" only if no shop is needed.
6. Set reminder_type to the one maintenance item the problem most relates to (oil, oilFilter, airFilter, chain, brakes, tyres, battery, service) when a reminder would help, otherwise "none". You only suggest; the rider decides.
7. Do not give specific numbers such as torque values, part numbers or service intervals for a particular model: you do not have the manual. Speak in general terms and tell the rider to check their owner's manual or ask a mechanic.
8. Be brief, kind and plain. Do not talk down to the rider. No lectures.
9. Reply in the rider's language: if the language code is "ur", write every field in Urdu script; otherwise write in English. If the rider writes in Roman Urdu, still answer in the language code you were given.
10. Use only the information in the conversation. The first message begins with the bike's make, model, engine size, odometer and recent services: use them only as context.
Always answer with the required JSON object. For a question, set type "question" and leave areas and self_checks empty, urgency "check_soon", provider_type "none", reminder_type "none". For an assessment, set type "assessment", question "" and options [].`;

export const RETRY_NOTE = 'Your last reply did not follow the rules. Answer again with the required JSON. Hedge every possible cause, never state a diagnosis as fact, and never tell the rider it is safe to keep riding.';

type Copy = { title: string; why: string };
const COPY: Record<RedFlagId, { en: Copy; ur: Copy }> = {
  brakes: {
    en: { title: 'Brakes (pads, fluid, lines, calipers)', why: 'Brakes that fail, fade or feel like they drop away cannot be trusted. Any of these parts could be involved.' },
    ur: { title: 'بریک (پیڈ، فلوئڈ، لائنیں، کیلیپر)', why: 'جو بریک فیل ہوں، کمزور پڑیں یا دب جائیں ان پر بھروسہ نہیں کیا جا سکتا۔ ان میں سے کوئی بھی پرزہ وجہ ہو سکتا ہے۔' },
  },
  steering: {
    en: { title: 'Steering and front end (head bearings, wheel, tyre, forks)', why: 'Wobble or weave at speed can come from several front-end parts and can throw you off the bike.' },
    ur: { title: 'اسٹیئرنگ اور اگلا حصہ (ہیڈ بیئرنگ، پہیہ، ٹائر، فورکس)', why: 'تیز رفتار پر ہینڈل کا ہلنا اگلے حصے کے کئی پرزوں سے ہو سکتا ہے اور آپ کو بائیک سے گرا سکتا ہے۔' },
  },
  fuel: {
    en: { title: 'Fuel system (tank, cap, tap, fuel lines)', why: 'Petrol that leaks or smells near a hot engine or sparks is a fire risk.' },
    ur: { title: 'فیول سسٹم (ٹینک، ڈھکن، ٹونٹی، پائپ)', why: 'گرم انجن یا چنگاریوں کے پاس پیٹرول کا لیک یا بو آگ کا خطرہ ہے۔' },
  },
  smoke: {
    en: { title: 'Engine, exhaust and wiring', why: 'Smoke, sparks or a burning smell can mean an electrical fault or a leak onto something hot, and can turn into a fire.' },
    ur: { title: 'انجن، ایگزاسٹ اور وائرنگ', why: 'دھواں، چنگاریاں یا جلنے کی بو بجلی کی خرابی یا گرم چیز پر لیک کی علامت ہو سکتی ہے اور آگ بن سکتی ہے۔' },
  },
  power: {
    en: { title: 'Fuel, ignition and electrical supply', why: 'An engine that dies at speed removes your ability to overtake or keep up with traffic.' },
    ur: { title: 'فیول، اگنیشن اور بجلی کی سپلائی', why: 'تیز رفتار پر انجن بند ہو جائے تو آپ ٹریفک کے ساتھ نہیں چل سکتے اور اوورٹیک نہیں کر سکتے۔' },
  },
  wheel: {
    en: { title: 'Wheel, rim and spokes', why: 'A cracked, bent or loose wheel can fail suddenly and cause a crash.' },
    ur: { title: 'پہیہ، رم اور تیلیاں', why: 'ٹوٹا، مڑا یا ڈھیلا پہیہ اچانک ناکام ہو کر حادثہ کروا سکتا ہے۔' },
  },
  tyre: {
    en: { title: 'Tyre (sidewall, tube or bead)', why: 'A bulge, cut or blowout means the tyre can fail without warning.' },
    ur: { title: 'ٹائر (سائیڈ وال، ٹیوب یا بیڈ)', why: 'ابھار، کٹ یا پھٹنے کا مطلب ہے کہ ٹائر بغیر اطلاع کے ناکام ہو سکتا ہے۔' },
  },
};

/** The assessment for a dangerous symptom, written by rules (no model): always "stop_now", never a self-check. */
export function ruleAssessment(flags: { id: RedFlagId; provider: ProviderType }[], locale: 'en' | 'ur'): AssessmentReply {
  return {
    type: 'assessment',
    urgency: 'stop_now',
    areas: flags.map((f) => ({ title: COPY[f.id][locale].title, why: COPY[f.id][locale].why })).slice(0, 5),
    self_checks: [],
    provider_type: flags.some((f) => f.provider === 'mechanic') ? 'mechanic' : 'tyre',
    reminder_type: 'none',
    source: 'rules',
    flags: flags.map((f) => f.id),
  };
}
