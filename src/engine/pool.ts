/**
 * T4: tile -> texture assignment (plan 9.3, "faces among embers").
 * Every death is one tile; most tiles are embers; each granted photo claims
 * FACE_REPEATS tile indices, anchored to that person's death day when the
 * manifest gives a date (29_1.png -> the first tile of day 16), else spread
 * deterministically across the story. Face tiles are placed at spread ranks
 * within a day so two faces are never adjacent.
 */
import type { Atlas } from "./atlas";

export const FACE_REPEATS = 3;

interface DayAgg {
  dayNumber: number;
  martyrIndices: number[];
}

export interface TileAssignment {
  /** per tile: index into atlas.frames */
  textureIdx: Uint16Array;
  /** per tile: 1 if a face tile */
  isFace: Uint8Array;
}

function hash(i: number): number {
  let h = i ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97);
  return (h ^ (h >>> 15)) >>> 0;
}

export function assignTiles(totalTiles: number, timeline: DayAgg[], atlas: Atlas): TileAssignment {
  const textureIdx = new Uint16Array(totalTiles);
  const isFace = new Uint8Array(totalTiles);

  // default: ember variant by hash (subtle variation, no visible repetition rhythm)
  for (let i = 0; i < totalTiles; i++) textureIdx[i] = hash(i) % atlas.emberCount;

  const days = timeline
    .filter((d) => d.dayNumber >= 16 && d.martyrIndices.length > 0)
    .sort((a, b) => a.dayNumber - b.dayNumber);
  if (days.length === 0) return { textureIdx, isFace };

  const dayFor = new Map<string, DayAgg>();
  for (const d of days) dayFor.set(String(d.dayNumber), d);

  const dated: number[] = [];
  const undated: number[] = [];
  atlas.pool.forEach((p, i) => {
    if (p.consent !== "granted" || p.role === "unknown") return; // unknown-ref never tiles as a face
    if (p.date) dated.push(i);
    else undated.push(i);
  });

  const taken = new Set<number>();
  const placeFace = (poolIdx: number, day: DayAgg) => {
    const list = day.martyrIndices;
    const fractions = [0.08, 0.5, 0.92];
    let placed = 0;
    for (const f of fractions) {
      if (placed >= FACE_REPEATS) break;
      let rank = Math.min(list.length - 1, Math.floor(f * list.length));
      // walk forward to a free, non-adjacent slot
      let guard = 0;
      while (guard < list.length && (taken.has(list[rank]) || taken.has(list[rank] - 1) || taken.has(list[rank] + 1))) {
        rank = (rank + 2) % list.length;
        guard += 2;
      }
      if (guard >= list.length) break;
      const tile = list[rank];
      taken.add(tile);
      textureIdx[tile] = atlas.emberCount + poolIdx;
      isFace[tile] = 1;
      placed++;
    }
  };

  // dated photos anchor to their day (day 16's first tile = the first person killed)
  for (const poolIdx of dated) {
    const dn = dayNumberFromDate(atlas.pool[poolIdx].date!);
    const day = dayFor.get(String(dn)) ?? days[0];
    placeFace(poolIdx, day);
  }
  // undated photos spread across the story so faces keep arriving
  undated.forEach((poolIdx, k) => {
    const day = days[k % days.length];
    placeFace(poolIdx, day);
  });

  return { textureIdx, isFace };
}

function dayNumberFromDate(iso: string): number {
  const [, m, d] = iso.split("-").map(Number);
  return m === 7 ? d : 31 + d;
}
