/**
 * T9b: autoplay. The Play button does not introduce a second animation driver:
 * it scrolls the page itself along the same track the reader would, so the
 * frame loop, morphs, cards and counter behave identically. Linear time within
 * a segment automatically yields the morph-then-dwell rhythm (the morph owns
 * the first 35% of every day segment by construction).
 *
 * Cancellation: the first deliberate wheel / touch / scroll-key press stops
 * playback exactly where it is. No scroll locking, no jumps.
 */
import type { Segment } from "../story/pacing";

/** seconds of autoplay per segment kind */
function durationOf(seg: Segment): number {
  if (seg.phase === "hero") return 1.6;
  if (seg.id === "lull") return 3.8;
  if (seg.phase === "climax") return 6.5;
  // day-29 and day-31 are full-length beats now, same rhythm as other days
  return 3.6; // day segments: ~1.25s rearrange + ~2.35s dwell
}

const CANCEL_KEYS = new Set([
  " ",
  "ArrowDown",
  "ArrowUp",
  "PageDown",
  "PageUp",
  "Home",
  "End",
  "Escape",
]);

export function startPlayback(
  track: HTMLElement,
  segments: Segment[],
  onStop: () => void,
): () => void {
  // top/scrollable describe the pixel geometry of the track. On phones the URL
  // bar can collapse mid-playback, changing innerHeight and therefore where each
  // progress fraction actually lives. We re-measure on viewport flux (folded
  // into the next tick, never mid-frame) so the scroll targets never drift and
  // the playback stays perfectly on the reader's track.
  let top = 0;
  let scrollable = 1;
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

  // piecewise timeline: [segment start time, duration, start frac, end frac]
  const pieces: { t0: number; dur: number; f0: number; f1: number }[] = [];
  let acc = 0;
  for (const seg of segments) {
    const dur = durationOf(seg);
    pieces.push({ t0: acc, dur, f0: seg.start, f1: seg.end });
    acc += dur;
  }
  const totalDur = acc;

  // resume from wherever the reader is
  const startFrac = Math.min(1, Math.max(0, (window.scrollY - top) / scrollable));
  let startTime = 0;
  for (const p of pieces) {
    if (startFrac < p.f1) {
      startTime = p.t0 + ((startFrac - p.f0) / Math.max(p.f1 - p.f0, 1e-6)) * p.dur;
      break;
    }
    startTime = p.t0 + p.dur;
  }

  let raf = 0;
  let stopped = false;
  const begin = performance.now();

  const stop = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(raf);
    window.removeEventListener("wheel", stop);
    window.removeEventListener("touchstart", stop);
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("resize", flagMeasure);
    window.removeEventListener("orientationchange", flagMeasure);
    vv?.removeEventListener("resize", flagMeasure);
    onStop();
  };
  const onKey = (e: KeyboardEvent) => {
    if (CANCEL_KEYS.has(e.key)) stop();
  };
  window.addEventListener("wheel", stop, { passive: true });
  window.addEventListener("touchstart", stop, { passive: true });
  window.addEventListener("keydown", onKey);

  const tick = (now: number) => {
    if (stopped) return;
    if (needsMeasure) {
      needsMeasure = false;
      measure();
    }
    const t = startTime + (now - begin) / 1000;
    if (t >= totalDur) {
      window.scrollTo(0, top + scrollable);
      stop();
      return;
    }
    let frac = 1;
    for (const p of pieces) {
      if (t < p.t0 + p.dur) {
        frac = p.f0 + ((t - p.t0) / p.dur) * (p.f1 - p.f0);
        break;
      }
    }
    window.scrollTo(0, top + frac * scrollable);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  return stop;
}
