// F6.4 — red-flag rules for the bike assistant. These force "stop riding" no matter what the model says, and they run
// without any AI, signal or quota. A COPY of this table lives in apps/mobile/src/features/ai/safety.ts (the phone cannot
// import from here); a test fails if the two differ. This is a safety net, not language understanding: it catches
// common ways of describing dangerous faults in English, Roman Urdu and Urdu, and the model handles the rest.

export type RedFlagId = 'brakes' | 'steering' | 'fuel' | 'smoke' | 'power' | 'wheel' | 'tyre';
export type ProviderType = 'mechanic' | 'tyre';

export type RedFlag = { id: RedFlagId; provider: ProviderType; patterns: RegExp[] };

export const RED_FLAGS: RedFlag[] = [
  {
    id: 'brakes',
    provider: 'mechanic',
    patterns: [
      /\bbrakes?\b.{0,30}\b(fail|fails|failed|failing|failure|gone|not working|stopped working|dont work|don t work|not holding|not biting|fade|fading|faded)\b/,
      /\b(no|lost|losing|lose|without) (my |the )?brakes?\b/,
      /\bbrake (lever|pedal) (goes|went|sinks|sank|drops|dropped) (all the way|to the (bar|grip|floor))/,
      /\bbrake (fail|kaam nahi|nahi lag|nahi kar|jawab|kharab ho gay)/,
      /\bbreik (fail|kaam nahi|nahi lag)/,
      /بریک.{0,12}(فیل|کام نہیں|نہیں لگ|ناکام)/,
    ],
  },
  {
    id: 'steering',
    provider: 'mechanic',
    patterns: [
      /\b(steering|handlebars?|handle ?bar|front end|front wheel)\b.{0,25}\b(wobble|wobbles|wobbling|shake|shakes|shaking|weave|weaves|weaving|oscillat\w*|tank slapper)\b/,
      /\b(speed|death) wobble\b/,
      /\bwobbl\w* (at|above|over) \d+/,
      /\bhandle\b.{0,30}\b(shake|shakes|shaking|wobble|wobbles|wobbling|weave|weaves|weaving)\b/,
      /\bhandle.{0,12}(hil|hilta|hilti|kaamp|kanp|kampta|kampti|thartharat)/,
      /ہینڈل.{0,12}(ہل|کانپ|کانپتا|لرز)/,
    ],
  },
  {
    id: 'fuel',
    provider: 'mechanic',
    patterns: [
      /\b(petrol|fuel|gas|gasoline)\b.{0,20}\b(leak|leaks|leaking|leaked|smell|smells|smelling|dripping|drips|spill|spilling)\b/,
      /\b(smell|smells|smelling|stink)\b.{0,15}\b(of )?(petrol|fuel|gas|gasoline)\b/,
      /\bpetrol.{0,12}(leak|tapak|beh|ki bu|ki smell|ki khushbu)/,
      /پیٹرول.{0,12}(لیک|بو|ٹپک|بہہ)/,
    ],
  },
  {
    id: 'smoke',
    provider: 'mechanic',
    patterns: [
      /\b(smoke|smoking|smokes)\b/,
      /\b(on fire|caught fire|catching fire|flames?|sparks?|sparking)\b/,
      /\b(burning|burnt|burned) (smell|plastic|rubber|wire|wiring|electrical)\b/,
      /\bsmell(s)? (of )?(burning|burnt|smoke)\b/,
      /\b(cloud|clouds|plume|plumes|fumes?)\b.{0,50}\b(engine|bike|exhaust)\b/,
      /\b(dhuan|dhuaan|dhua|aag lag|aag lagi|jalne ki bu|jalne ki smell)\b/,
      /(دھواں|آگ لگ|جلنے کی بو)/,
    ],
  },
  {
    id: 'power',
    provider: 'mechanic',
    patterns: [
      /\b(lost|lose|loses|losing|sudden(ly)? (loss|lost)( of)?) (all )?(engine )?power\b.{0,40}\b(highway|motorway|overtak\w*|speed|fast|fifth|top gear)\b/,
      /\bengine (cut|cuts|cutting|died|dies|dying|stalled|stalls|stalling|switched off|shut off|turns off)\b.{0,40}\b(highway|motorway|overtak\w*|speed|while riding|at speed|moving)\b/,
      /\b(highway|motorway).{0,30}\b(engine|bike) (band|off|bund|ruk|stall)/,
      /\b(no|lost|lose|losing) (all )?(pull|power|drive)\b.{0,40}\b(flyover|bridge|highway|motorway|overtak\w*|speed|uphill)\b/,
      /\bsuddenly (has |had |got )?(no|lost) (pull|power)\b/,
      /\b(had to|have to|forced to|needed to) coast\b/,
      /\b(engine|bike) (achanak|suddenly) (band|off|ruk)/,
      /ہائی ?وے.{0,20}(انجن|بائیک).{0,10}(بند|رک)/,
    ],
  },
  {
    id: 'wheel',
    provider: 'mechanic',
    patterns: [
      /\b(wheel|rim|alloy|spokes?)\b.{0,25}\b(crack|cracked|cracks|bent|warped|buckled|broken|broke|snapped|loose)\b/,
      /\b(cracked|bent|warped|buckled|broken) (wheel|rim|alloy)\b/,
      /\b(crack|cracks|cracked|bend|bent|dent|dented|break|broken|split)\b.{0,20}\b(in|on|at|of) (the |my )?(wheel|rim|alloy|spokes?)\b/,
      /\b(wheel|rim).{0,12}(crack|toot|tuta|tedha|mur)/,
      /(وہیل|رم|ریم|تیلی).{0,12}(ٹوٹ|کریک|ٹیڑھ|مڑ)/,
    ],
  },
  {
    id: 'tyre',
    provider: 'tyre',
    patterns: [
      /\b(tyre|tire)s?\b.{0,20}\b(burst|blowout|blew out|blown|exploded|shredded|came apart)\b/,
      /\b(blowout|blow out)\b/,
      /\b(bulge|bulging|bubble)\b.{0,20}\b(tyre|tire|sidewall)\b/,
      /\b(tyre|tire) (bulge|bubble|sidewall (crack|cut|split))\b/,
      /\b(tyre|tyer|tire) (phat|fat gaya|phatt)/,
      /ٹائر.{0,12}(پھٹ|ابھار|بلج)/,
    ],
  },
];

/** Lower-cases, drops accents and punctuation, and collapses spaces so patterns see plain words (Urdu letters are kept). */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[’'`]/g, ' ')
    .replace(/[^a-z0-9؀-ۿ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The red flags a piece of text matches, in table order. Empty = nothing dangerous recognised (NOT "safe"). */
export function detectRedFlags(text: string): RedFlag[] {
  const t = normalize(text);
  if (!t) return [];
  return RED_FLAGS.filter((f) => f.patterns.some((p) => p.test(t)));
}
