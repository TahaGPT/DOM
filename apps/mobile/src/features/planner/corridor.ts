/**
 * The strip of country around a route (F7.6): the route widened by a few kilometres, cut into boxes small enough for one place
 * query each. Every point of the route is guaranteed to lie inside at least one box. Pure.
 */
import { bboxOf, haversineM, type Box, type LL } from './geo';

export const CORRIDOR_BUFFER_KM = 5;
export const MAX_BOX_KM = 40;

export function corridorBoxes(route: LL[], bufferKm = CORRIDOR_BUFFER_KM, maxBoxKm = MAX_BOX_KM): Box[] {
  if (route.length === 0) return [];
  const boxes: Box[] = [];
  let chunk: LL[] = [route[0]!];
  const flush = () => {
    const b = bboxOf(chunk);
    const lat = (b.minLat + b.maxLat) / 2;
    const dLat = bufferKm / 110.54;
    const dLng = bufferKm / (111.32 * Math.cos((lat * Math.PI) / 180));
    boxes.push({ minLng: b.minLng - dLng, minLat: b.minLat - dLat, maxLng: b.maxLng + dLng, maxLat: b.maxLat + dLat });
  };
  for (let i = 1; i < route.length; i++) {
    const next = [...chunk, route[i]!];
    const b = bboxOf(next);
    const diag = haversineM({ lat: b.minLat, lng: b.minLng }, { lat: b.maxLat, lng: b.maxLng }) / 1000;
    if (diag > maxBoxKm && chunk.length > 0) {
      flush();
      chunk = [route[i - 1]!, route[i]!]; // overlap by one point so there is no gap between boxes
    } else chunk = next;
  }
  flush();
  return boxes;
}

export const inBox = (b: Box, p: LL): boolean => p.lng >= b.minLng && p.lng <= b.maxLng && p.lat >= b.minLat && p.lat <= b.maxLat;
