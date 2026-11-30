/** The pack = the main group riding together (F4.5): riders split into clusters wherever the gap between neighbours exceeds PACK_GAP. */
export const PACK_GAP_M = 500;

export type Placed = { id: string; s: number };
export type Pack = { ids: string[]; minS: number; maxS: number };

export function findPack(riders: Placed[], leadId: string | null = null, gapM = PACK_GAP_M): Pack | null {
  if (riders.length === 0) return null;
  const sorted = [...riders].sort((a, b) => a.s - b.s);
  const clusters: Placed[][] = [[sorted[0]!]];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i]!.s - sorted[i - 1]!.s > gapM) clusters.push([]);
    clusters[clusters.length - 1]!.push(sorted[i]!);
  }
  const size = (c: Placed[]) => c.length;
  const biggest = Math.max(...clusters.map(size));
  const tied = clusters.filter((c) => size(c) === biggest);
  const chosen = (leadId && tied.find((c) => c.some((r) => r.id === leadId))) || tied[0]!;
  return { ids: chosen.map((r) => r.id), minS: chosen[0]!.s, maxS: chosen[chosen.length - 1]!.s };
}
