/**
 * "Open now" from OpenStreetMap opening_hours (F5.2). Handles the common shapes: 24/7, "Mo-Sa 09:00-19:00",
 * "Mo,We,Fr 08:00-12:00,14:00-18:00", overnight ranges (22:00-02:00), several rules joined by ";" and "Su off".
 * Anything it cannot read gives 'unknown' - never a guess (honest data). Times are Pakistan time (UTC+5, no daylight saving).
 */
export type OpenStatus =
  | { state: 'open'; closesAt: string | null } // null = open all day
  | { state: 'closed'; opensAt: string | null }
  | { state: 'unknown' };

const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const DAY = 1440;
const WEEK = 7 * DAY;
const PK_OFFSET_MIN = 5 * 60;

type Interval = [number, number]; // minutes from Monday 00:00, end may pass WEEK (wraps)

function parseDays(spec: string): number[] | null {
  const out = new Set<number>();
  for (const part of spec.split(',')) {
    const m = /^(Mo|Tu|We|Th|Fr|Sa|Su)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))?$/.exec(part.trim());
    if (!m) return null;
    const a = DAYS.indexOf(m[1]!);
    const b = m[2] ? DAYS.indexOf(m[2]) : a;
    for (let d = a; ; d = (d + 1) % 7) {
      out.add(d);
      if (d === b) break;
    }
  }
  return [...out];
}

function parseTimes(spec: string): Interval[] | null {
  const out: Interval[] = [];
  for (const part of spec.split(',')) {
    const m = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec(part.trim());
    if (!m) return null;
    const s = Number(m[1]) * 60 + Number(m[2]);
    const e = Number(m[3]) * 60 + Number(m[4]);
    if (s > DAY || e > DAY || Number(m[2]) > 59 || Number(m[4]) > 59) return null;
    out.push([s, e <= s ? e + DAY : e]); // 22:00-02:00 and 00:00-00:00 (all day) both run past midnight
  }
  return out;
}

export function parseHours(raw: string): Interval[] | null {
  const text = raw.trim();
  if (text === '24/7') return [[0, WEEK]];
  const byDay: Interval[][] = DAYS.map(() => []);
  let any = false;
  for (const ruleRaw of text.split(';')) {
    const rule = ruleRaw.trim();
    if (!rule) continue;
    const m = /^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?,?)+)?\s*(.*)$/.exec(rule);
    if (!m) return null;
    const days = m[1] ? parseDays(m[1]) : [0, 1, 2, 3, 4, 5, 6];
    const rest = m[2]!.trim();
    if (!days) return null;
    if (rest === 'off') {
      for (const d of days) byDay[d] = [];
      continue;
    }
    const times = rest === '24/7' || rest === '' ? [[0, DAY] as Interval] : parseTimes(rest);
    if (!times) return null;
    for (const d of days) byDay[d] = times.map(([s, e]) => [s, e] as Interval);
    any = true;
  }
  if (!any) return null;
  const out: Interval[] = [];
  byDay.forEach((list, d) => list.forEach(([s, e]) => out.push([d * DAY + s, d * DAY + e])));
  return out;
}

const pad = (n: number) => String(n).padStart(2, '0');
export function clock12(minuteOfDay: number): string {
  const m = ((minuteOfDay % DAY) + DAY) % DAY;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${mm ? `:${pad(mm)}` : ''} ${h < 12 ? 'am' : 'pm'}`;
}

/** Time of day; the weekday is added only when it is more than a day away ("opens Mo 9 am"). */
function label(weekMinute: number, nowMinute: number): string {
  const w = ((weekMinute % WEEK) + WEEK) % WEEK;
  const t = clock12(w % DAY);
  return weekMinute - nowMinute < DAY ? t : `${DAYS[Math.floor(w / DAY)]} ${t}`;
}

export function openStatus(hours: string | null | undefined, now: Date = new Date()): OpenStatus {
  if (!hours) return { state: 'unknown' };
  const intervals = parseHours(hours);
  if (!intervals) return { state: 'unknown' };
  const local = new Date(now.getTime() + PK_OFFSET_MIN * 60_000);
  const nowDay = (local.getUTCDay() + 6) % 7; // Monday = 0
  const t = nowDay * DAY + local.getUTCHours() * 60 + local.getUTCMinutes();
  // unroll one week either side so an interval running past Sunday midnight is found
  const all: Interval[] = intervals.flatMap(([s, e]) => [[s, e], [s + WEEK, e + WEEK], [s - WEEK, e - WEEK]] as Interval[]).sort((a, b) => a[0] - b[0]);
  const current = all.find(([s, e]) => s <= t && t < e);
  if (current) {
    let end = current[1];
    for (const [s, e] of all) if (s <= end && e > end) end = e; // adjacent or overlapping ranges extend the opening
    return { state: 'open', closesAt: end - t >= WEEK ? null : label(end, t) };
  }
  const next = all.find(([s]) => s > t);
  return { state: 'closed', opensAt: next ? label(next[0], t) : null };
}
