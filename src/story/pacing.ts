/**
 * Pacing model: every recorded day occupies the SAME scroll distance, so the
 * disintegrate-reform morph (which always fills the first MORPH_PORTION of a
 * segment) plays at an identical speed on every date and manual scrolling feels
 * uniform throughout. (Earlier the length scaled with the day's death toll,
 * which ran the morph up to ~4x faster on quiet days than on the worst days -
 * the lurching, uneven pacing.) The 22-28 blackout stays ONE fast interlude;
 * day 30 (also unrecorded) folds into day 31's beat.
 */
import timelineJson from "../data/timeline.json";

export type Phase = "hero" | "act1" | "lull" | "act2" | "climax" | "explore";

export interface Segment {
  id: string;
  phase: Phase;
  /** the day this segment lands on (for captions/cards); lull uses 28 (end of the silent span) */
  day: number | null;
  /** viewport-heights of scroll this segment occupies */
  screens: number;
  /** normalized [start, end) within the whole track, filled by buildTrack */
  start: number;
  end: number;
}

interface DayAgg {
  dayNumber: number;
  date: string;
  dailyFatalities: number;
  cumulativeFatalities: number;
  isCalm: boolean;
}

const timeline = (timelineJson as { timeline: DayAgg[] }).timeline;

// Uniform scroll distance for every date - this is the dial that makes the morph
// pace identically across all days. A touch tighter on phones, where a viewport
// screen is shorter and thumb-scrolling covers ground faster.
const DAY_SCREENS_DESKTOP = 1.8;
const DAY_SCREENS_MOBILE = 1.55;
const LULL_SCREENS = 1.4; // days 22-28, one held breath, passed fast
const HERO_SCREENS = 1.0;
const CLIMAX_SCREENS = 1.4;

export function buildTrack(isMobile: boolean): { segments: Segment[]; totalScreens: number } {
  const dayScreens = isMobile ? DAY_SCREENS_MOBILE : DAY_SCREENS_DESKTOP;
  const segments: Segment[] = [];

  segments.push({ id: "hero", phase: "hero", day: null, screens: HERO_SCREENS, start: 0, end: 0 });

  // Act I: 16-21 - every day the same length, so the morph paces identically
  for (let d = 16; d <= 21; d++) {
    segments.push({ id: `day-${d}`, phase: "act1", day: d, screens: dayScreens, start: 0, end: 0 });
  }
  // The silenced week: 22-28, one segment
  segments.push({ id: "lull", phase: "lull", day: 28, screens: LULL_SCREENS, start: 0, end: 0 });
  // 29, then 30 folds into 31: full-length beats, same room as any other day
  segments.push({ id: "day-29", phase: "lull", day: 29, screens: dayScreens, start: 0, end: 0 });
  segments.push({ id: "day-31", phase: "lull", day: 31, screens: dayScreens, start: 0, end: 0 });
  // Act II: 32-36
  for (let d = 32; d <= 36; d++) {
    segments.push({ id: `day-${d}`, phase: "act2", day: d, screens: dayScreens, start: 0, end: 0 });
  }
  segments.push({ id: "climax", phase: "climax", day: 36, screens: CLIMAX_SCREENS, start: 0, end: 0 });

  const totalScreens = segments.reduce((s, seg) => s + seg.screens, 0);
  let acc = 0;
  for (const seg of segments) {
    seg.start = acc / totalScreens;
    acc += seg.screens;
    seg.end = acc / totalScreens;
  }
  return { segments, totalScreens };
}

/** Within a day segment: the digit rearrange occupies the first ~35%, then a stable dwell. */
export const MORPH_PORTION = 0.35;

/**
 * Day 29 is the record reassembling after the silenced week: one long gather
 * instead of disintegrate-then-reform, so it earns a longer morph window.
 */
export const GATHER_PORTION = 0.45;
export function morphPortionOf(segId: string): number {
  return segId === "day-29" ? GATHER_PORTION : MORPH_PORTION;
}

/** Card visibility window inside a day segment (fade in after morph, out before next). */
export const CARD_IN = 0.4;
export const CARD_OUT = 0.94;

export function dayAggregate(day: number): DayAgg | undefined {
  return timeline.find((d) => d.dayNumber === day);
}

export function cumulativeAt(day: number): number {
  let cum = 0;
  for (const d of timeline) {
    if (d.dayNumber <= day) cum = d.cumulativeFatalities;
  }
  return cum;
}
