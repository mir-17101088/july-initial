/**
 * Scroll-driven photographic backdrops: one black-and-white scene per story
 * date (a single image, or a 2x2 collage for the 22-28 week, 34 and 36),
 * living behind the Pixi stage. Crossfades ride the same morph timing as the
 * tile engine, and the zoom is a pure function of the spring-smoothed track
 * progress, so tiny and violent scrolls both move fluidly and everything is
 * scrubbable in both directions. Images fetch lazily in story order (the
 * reader's scene first) so old phones never pay for every photo up front.
 */
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { Segment } from "../story/pacing";
import { onFrame, type Frame } from "../story/frameLoop";
import { useStory } from "../store/useStory";

interface SceneDef {
  key: string;
  /** segments this scene stands behind */
  segIds: string[];
  /** file basenames inside /bg_image (1 = full bleed, 4 = 2x2 collage) */
  files: string[];
}

const single = (d: number): SceneDef => ({
  key: `d${d}`,
  segIds: [`day-${d}`],
  files: [`${d}_bg`],
});
const quad = (d: number, segIds: string[]): SceneDef => ({
  key: `d${d}`,
  segIds,
  files: [1, 2, 3, 4].map((n) => `${d}_bg_${n}`),
});

const SCENES: SceneDef[] = [
  single(16),
  single(17),
  single(18),
  single(19),
  single(20),
  single(21),
  quad(22, ["lull"]), // the silenced week, 22-28
  single(29),
  single(31),
  single(32),
  single(33),
  quad(34, ["day-34"]),
  single(35),
  quad(36, ["day-36", "climax"]), // stays (dimmed) behind the national map
];

/* -------------------------------------------------------------------------
 * TUNING KNOBS
 * BASE_OPACITY  how visible the background photos are: 0 = invisible,
 *               1 = full strength. This is the main dial to finetune.
 * CLIMAX_DIM    how much the backdrop dims behind the final red-bordered
 *               map: 0 = no dimming, 1 = fades fully to black.
 * The black-and-white grade (brightness/contrast) lives in
 * src/styles/global.css under `.bd-scene { filter: ... }`, and the dark
 * gradient that protects the text sits right below it in `.bd-scrim`.
 * ---------------------------------------------------------------------- */
const BASE_OPACITY = 0.62;
const CLIMAX_DIM = 0.5;

/**
 * Colour moments: certain scenes bloom from black-and-white into full colour
 * once their beat is on screen, and drain back when the reader scrolls away.
 * Each rule returns 0..1 colour progress as a pure function of the frame, so
 * the effect is scrubbable in both directions:
 *  - 22-28 collage: colour once the card has fully arrived (card is in by 0.18)
 *  - day 34 collage: colour once its card has fully arrived (in by 0.52)
 *  - day 36 collage: colour right after the map settles and fires its red
 *    pulse (the pulse triggers at ~0.49 of the climax segment)
 */
const COLOR_RULES: Record<string, (f: Frame) => number> = {
  d22: (f) => (f.segId === "lull" ? smoothstep(0.22, 0.38, f.segLocal) : 0),
  d34: (f) => (f.segId === "day-34" ? smoothstep(0.56, 0.72, f.segLocal) : 0),
  d36: (f) => (f.phase === "climax" ? smoothstep(0.52, 0.64, f.segLocal) : 0),
};
const ZOOM_START = 1.03;
const SINGLE_AMP = 0.14;
const QUAD_AMPS = [0.16, 0.23, 0.19, 0.26]; // each pane pushes in at its own pace
const QUAD_ORIGINS = ["62% 62%", "38% 62%", "62% 38%", "38% 38%"]; // toward the seam

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** sm/md/lg tier, chosen once at mount; collage panes render at half size */
function pickTier(cells: number): "sm" | "md" | "lg" {
  const w = window.innerWidth;
  if (cells > 1) return w < 768 ? "sm" : w < 2200 ? "md" : "lg";
  return w < 768 ? "sm" : w < 1600 ? "md" : "lg";
}

export default function Backdrop({ segments }: { segments: Segment[] }) {
  const reducedMotion = useStory((s) => s.reducedMotion);
  const assetsReady = useStory((s) => s.assetsReady);

  const sceneEls = useRef<(HTMLDivElement | null)[]>([]);
  const cellEls = useRef<(HTMLDivElement | null)[][]>(SCENES.map(() => []));
  const imgEls = useRef<(HTMLImageElement | null)[][]>(SCENES.map(() => []));
  const shown = useRef<boolean[]>(SCENES.map(() => false));
  const lastColor = useRef<number[]>(SCENES.map(() => 0));
  const started = useRef<Set<number>>(new Set());
  const focusRef = useRef(0);

  const tierSingle = useMemo(() => pickTier(1), []);
  const tierQuad = useMemo(() => pickTier(4), []);

  const { segToScene, ranges, focusBySeg } = useMemo(() => {
    const segToScene = new Map<string, number>();
    SCENES.forEach((sc, i) => sc.segIds.forEach((id) => segToScene.set(id, i)));
    // zoom range: one segment before first sight to one after departure, so a
    // scene is already moving while it fades in and never freezes on the way out
    const ranges = SCENES.map((sc) => {
      const idxs = sc.segIds
        .map((id) => segments.findIndex((s) => s.id === id))
        .filter((i) => i >= 0);
      const first = Math.min(...idxs);
      const last = Math.max(...idxs);
      const r0 = segments[Math.max(0, first - 1)].start;
      const r1 = segments[Math.min(segments.length - 1, last + 1)].end;
      return [r0, r1] as const;
    });
    // for segments without a scene (hero, day-29): the next scene downstream
    const focusBySeg = segments.map((_, si) => {
      for (let j = si; j < segments.length; j++) {
        const sc = segToScene.get(segments[j].id);
        if (sc != null) return sc;
      }
      return SCENES.length - 1;
    });
    return { segToScene, ranges, focusBySeg };
  }, [segments]);

  /** begin fetching a scene's images; resolves when they are decoded */
  const loadScene = useCallback((i: number): Promise<void> => {
    if (i < 0 || i >= SCENES.length || started.current.has(i)) return Promise.resolve();
    started.current.add(i);
    const jobs = (imgEls.current[i] ?? []).map((img) => {
      if (!img || !img.dataset.src) return Promise.resolve();
      img.src = img.dataset.src;
      return img.decode().catch(() => undefined); // no AVIF -> scene stays dark
    });
    return Promise.all(jobs).then(() => undefined);
  }, []);

  useEffect(
    () =>
      onFrame((f) => {
        const cur = segToScene.get(f.segId) ?? -1;
        const prevId = f.segIndex > 0 ? segments[f.segIndex - 1].id : null;
        const prev = prevId ? (segToScene.get(prevId) ?? -1) : -1;

        // crossfade clock: day segments reuse the tile morph; the lull eases in
        const tin = f.segId === "lull" ? smoothstep(0, 0.22, f.segLocal) : clamp01(f.morphT);
        const t = tin * tin * (3 - 2 * tin);

        for (let i = 0; i < SCENES.length; i++) {
          // colour progress: the scene's own rule while current; while it is
          // the outgoing scene it drains back to black-and-white as it fades
          const rule = COLOR_RULES[SCENES[i].key];
          let cT = 0;
          if (rule) {
            if (i === cur) cT = rule(f);
            else if (i === prev) cT = 1 - t;
          }

          let o = 0;
          if (i === cur) o = i === prev ? 1 : t;
          else if (i === prev) o = 1 - t;
          if (o > 0) {
            o *= BASE_OPACITY;
            if (f.phase === "climax") {
              // the dim relaxes as colour arrives, so the moment reads clearly
              o *= 1 - CLIMAX_DIM * smoothstep(0.1, 0.6, clamp01(f.morphT)) * (1 - 0.7 * cT);
            }
          }
          const el = sceneEls.current[i];
          if (!el) continue;
          const vis = o > 0.004;
          if (!vis && !shown.current[i]) continue; // never touch dormant scenes
          shown.current[i] = vis;
          el.style.opacity = vis ? o.toFixed(3) : "0";
          el.style.visibility = vis ? "visible" : "hidden";
          if (vis && Math.abs(cT - lastColor.current[i]) > 0.002) {
            lastColor.current[i] = cT;
            el.style.filter =
              `grayscale(${(1 - cT).toFixed(3)})` +
              ` brightness(${(0.88 + 0.12 * cT).toFixed(3)})` +
              ` contrast(${(1.08 - 0.08 * cT).toFixed(3)})`;
          }
          if (vis && !reducedMotion) {
            const [r0, r1] = ranges[i];
            const zt = clamp01((f.progress - r0) / Math.max(r1 - r0, 1e-4));
            const cells = cellEls.current[i];
            const isQuad = cells.length > 1;
            for (let c = 0; c < cells.length; c++) {
              const cell = cells[c];
              if (!cell) continue;
              const amp = isQuad ? QUAD_AMPS[c] : SINGLE_AMP;
              cell.style.transform = `scale(${(ZOOM_START + amp * zt).toFixed(4)})`;
            }
          }
        }

        // keep the loader pointed at the reader; fetch on arrival if outrun
        const focus = cur >= 0 ? cur : focusBySeg[f.segIndex];
        if (focus !== focusRef.current) {
          focusRef.current = focus;
          void loadScene(focus);
          void loadScene(focus + 1);
        }
      }),
    [segments, segToScene, ranges, focusBySeg, reducedMotion, loadScene],
  );

  // background prefetch: one scene at a time, nearest-ahead first, starting
  // only after the hero's own assets are decoded so it never competes
  useEffect(() => {
    if (!assetsReady) return;
    let alive = true;
    const pickNext = (): number | null => {
      const cur = focusRef.current;
      let best: number | null = null;
      let bestD = Infinity;
      for (let i = 0; i < SCENES.length; i++) {
        if (started.current.has(i)) continue;
        const d = i >= cur ? i - cur : cur - i + 0.5; // forward bias
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      return best;
    };
    (async () => {
      while (alive) {
        const next = pickNext();
        if (next == null) return;
        await loadScene(next);
        await new Promise((r) => setTimeout(r, 120)); // let the main thread breathe
      }
    })();
    return () => {
      alive = false;
    };
  }, [assetsReady, loadScene]);

  return (
    <div className="backdrop" aria-hidden="true">
      {SCENES.map((sc, i) => {
        const isQuad = sc.files.length > 1;
        const tier = isQuad ? tierQuad : tierSingle;
        return (
          <div
            key={sc.key}
            ref={(el) => {
              sceneEls.current[i] = el;
            }}
            className={isQuad ? "bd-scene bd-quad" : "bd-scene"}
          >
            {sc.files.map((f, c) => (
              <div
                key={f}
                ref={(el) => {
                  cellEls.current[i][c] = el;
                }}
                className="bd-cell"
                style={{ transformOrigin: isQuad ? QUAD_ORIGINS[c] : "50% 42%" }}
              >
                <img
                  ref={(el) => {
                    imgEls.current[i][c] = el;
                  }}
                  className="bd-img"
                  alt=""
                  decoding="async"
                  draggable={false}
                  data-src={`/bg_image/${f}_${tier}.avif`}
                  onLoad={(e) => e.currentTarget.classList.add("bd-loaded")}
                />
              </div>
            ))}
          </div>
        );
      })}
      <div className="bd-scrim" />
    </div>
  );
}
