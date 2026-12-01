// F5.1 — clean up names, phone numbers and distances before places are stored.

/** Title-case a shouting or sloppy name: "  PSO   PETROL pump " → "PSO Petrol Pump". Short all-caps words (≤3) stay as they are. */
export function cleanName(raw: string | undefined): string | null {
  const s = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  const words = s.split(' ').map((w) => (w.length <= 3 && w === w.toUpperCase() ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()));
  return words.join(' ').slice(0, 120);
}

/** Pakistani numbers to E.164. Returns null when it cannot be read as a number (never guesses). */
export function toE164(raw: string | undefined, defaultCountry = '92'): string | null {
  if (!raw) return null;
  const first = raw.split(/[;,/]/)[0]!.trim(); // OSM lists several numbers separated by ;
  let d = first.replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  else if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = defaultCountry + d.slice(1);
  else if (d.length <= 10) d = defaultCountry + d;
  return /^[1-9]\d{7,14}$/.test(d) ? `+${d}` : null;
}

export const metresBetween = (a: { lat: number; lng: number }, b: { lat: number; lng: number }): number => {
  const R = 6371008.8;
  const rad = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
