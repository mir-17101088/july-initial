/**
 * The single timeline driver (plan section 7.5). One rAF loop reads scrollY
 * (a frame read, never a scroll listener), spring-smooths it, maps it through
 * the pacing table, and pushes a Frame to subscribers. Subscribers mutate
 * their own DOM/Pixi state directly; React re-renders only on discrete changes.
 * The autoplay controller (T9b) will drive the same smoothed value.
 */
import { type Segment, morphPortionOf, CARD_IN, CARD_OUT, cumulativeAt, dayAggregate } from "./pacing";

export interface Frame {
  progress: number; // smoothed 0..1 across the whole track
  segIndex: number;
  segId: string;
  phase: string;
  segLocal: number; // 0..1 inside the segment
  /** the day whose number is on stage (lull ticks 22..28 across its segment) */
  displayDay: number | null;
  /** the previous segment's day: what the stage is morphing away FROM */
  prevDay: number | null;
  morphT: number; // 0..1 rearrange completion within a day segment (1 = settled)
  heroOpacity: number;
  cardOpacity: number;
  counter: number; // recorded deaths counted so far, ticks up as a day settles
}

type Sub = (f: Frame) => void;
const subs = new Set<Sub>();
export function onFrame(fn: Sub): () => void {
  subs.add(fn);
  return () => subs.delete(fn);
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function startFrameLoop(
  track: HTMLElement,
  segments: Segment[],
  reducedMotion: boolean,
): () => void {
  let top = 0;
  let scrollable = 1;
  // Re-measure lazily. Mobile browsers grow/shrink the layout viewport as the
  // URL bar collapses, often WITHOUT a window "resize" (only a visualViewport
  // event, or nothing). A stale `scrollable`/`top` desyncs the scroll->progress
  // mapping, which reads as the clunky, never-quite-settling scroll on phones.
  // We only flag here; the single layout read happens once at the top of the
  // next frame (see `tick`), so viewport flux never induces layout thrashing.
  let needsMeasure = false;
  const measure = () => {
    const rect = track.getBoundingClientRect();
    top = rect.top + window.scrollY;
    scrollable = Math.max(track.offsetHeight - window.innerHeight, 1);
  };
  measure();
  const flagMeasure = () => {
    needsMeasure = true;
  };
  window.addEventListener("resize", flagMeasure);
  window.addEventListener("orientationchange", flagMeasure);
  const vv = window.visualViewport;
  vv?.addEventListener("resize", flagMeasure);

  // per-segment death counts: counter interpolates fromCount -> toCount as the day settles
  const counts = segments.map((seg) => {
    if (seg.day == null) return { from: 0, to: 0 };
    const to = cumulativeAt(seg.day);
    const daily =
      seg.id === "day-31"
        ? (dayAggregate(31)?.dailyFatalities ?? 0) // day 30 (unrecorded) folds in, adds 0
        : seg.id === "lull"
          ? 0
          : (dayAggregate(seg.day)?.dailyFatalities ?? 0);
    return { from: to - daily, to };
  });

  let smooth = 0;
  let last = performance.now();
  let raf = 0;

  // One shared frame, mutated in place every tick. Every subscriber reads its
  // fields synchronously and none retain the object, so a single pooled frame
  // removes the only per-frame allocation on the hot path -> no GC sawtooth
  // during rapid scrolling or autoplay.
  const frame: Frame = {
    progress: 0,
    segIndex: 0,
    segId: "",
    phase: "",
    segLocal: 0,
    displayDay: null,
    prevDay: null,
    morphT: 1,
    heroOpacity: 0,
    cardOpacity: 0,
    counter: 0,
  };

  const tick = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (needsMeasure) {
      needsMeasure = false;
      measure();
    }
    const raw = clamp((window.scrollY - top) / scrollable);
    const speed = reducedMotion ? 1000 : 14; // reduced motion: follow instantly, no chase
    smooth += (raw - smooth) * Math.min(1, speed * dt);
    if (Math.abs(raw - smooth) < 0.0004) smooth = raw;

    let segIndex = segments.length - 1;
    for (let i = 0; i < segments.length; i++) {
      if (smooth < segments[i].end) {
        segIndex = i;
        break;
      }
    }
    const seg = segments[segIndex];
    const segLocal = clamp((smooth - seg.start) / (seg.end - seg.start));

    let displayDay = seg.day;
    let morphT = 1;
    let heroOpacity = 0;
    let cardOpacity = 0;
    let counter = counts[segIndex].to;

    if (seg.phase === "hero") {
      heroOpacity = 1 - smoothstep(0.12, 0.75, segLocal);
      displayDay = null;
      counter = 0;
    } else if (seg.id === "lull") {
      // the silenced week: dates tick past fast, number holds, one card all through
      displayDay = 22 + Math.min(6, Math.floor(segLocal * 7));
      morphT = 1;
      cardOpacity = smoothstep(0.06, 0.18, segLocal) * (1 - smoothstep(CARD_OUT, 1, segLocal));
      counter = counts[segIndex].to;
    } else if (seg.day != null && seg.phase !== "climax") {
      morphT = clamp(segLocal / morphPortionOf(seg.id));
      cardOpacity = smoothstep(CARD_IN, CARD_IN + 0.12, segLocal) * (1 - smoothstep(CARD_OUT, 1, segLocal));
      counter = Math.round(counts[segIndex].from + (counts[segIndex].to - counts[segIndex].from) * morphT);
    } else if (seg.phase === "climax") {
      morphT = clamp(segLocal / 0.5);
      cardOpacity = smoothstep(0.55, 0.7, segLocal);
      counter = counts[segIndex].to;
    }

    frame.progress = smooth;
    frame.segIndex = segIndex;
    frame.segId = seg.id;
    frame.phase = seg.phase;
    frame.segLocal = segLocal;
    frame.displayDay = displayDay;
    frame.prevDay = segIndex > 0 ? segments[segIndex - 1].day : null;
    frame.morphT = morphT;
    frame.heroOpacity = heroOpacity;
    frame.cardOpacity = cardOpacity;
    frame.counter = counter;
    for (const fn of subs) fn(frame);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", flagMeasure);
    window.removeEventListener("orientationchange", flagMeasure);
    vv?.removeEventListener("resize", flagMeasure);
  };
}
