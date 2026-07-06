/**
 * The mosaic engine (round 3): every date is a SOLID wall of the 48 martyr
 * photos, packed edge to edge inside the digit shapes. No ghost numeral.
 * Every transition is disintegrate-then-reform (the grammar of day 21):
 * the standing number loosens into a drifting cloud, then the cloud gathers
 * into the next date. Hero -> 16 flies the photos in from all directions.
 * The dim national map + accumulating embers stay behind everything.
 * Fully scrubbable: pure function of the shared frame loop.
 */
import {
  Application,
  Container,
  Graphics,
  ParticleContainer,
  Particle,
  BlurFilter,
  Rectangle,
  Sprite,
  Texture,
} from "pixi.js";
import { buildAtlas } from "./atlas";
import {
  sampleMosaicNumber,
  sampleMosaicSilhouette,
  drawNumberInto,
  drawRingsInto,
  maskFontPx,
  type MosaicLayout,
} from "./glyphSampler";
import { fitProjection, makeProject, national, divisions, type ProjectFn } from "../map/projection";
import { onFrame, type Frame } from "../story/frameLoop";

const STORY_DAYS = [16, 17, 18, 19, 20, 21, 29, 31, 32, 33, 34, 35, 36];
// fresh photo arrangement every visit (stable within a session so scrubbing
// back and forth always shows the same faces in the same cells)
const SESSION_SEED = (Math.random() * 0x7fffffff) | 0;
const MAX_TILES = 900;
const NAT_BASE_ALPHA = 0.85; // resting alpha of the red national border
const PULSE_MS = 1500; // one settle-pulse of that border
const SCATTER_END = 0.45; // morphT portion spent disintegrating before reforming
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeInOut = (t: number) => t * t * (3 - 2 * t);
const easeOut = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t);

function hash(i: number): number {
  let h = i ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97);
  return (h ^ (h >>> 15)) >>> 0;
}

interface IncidentLite {
  dayNumber: number;
  lat: number;
  lng: number;
  fatalities: number;
}

interface DayMosaic extends MosaicLayout {
  /** per cell: index into atlas.frames */
  tex: Uint16Array;
}

export async function createEngine(
  host: HTMLElement,
  reducedMotion: boolean,
): Promise<{ destroy: () => void }> {
  const [{ incidents }, atlas] = await Promise.all([
    import("../data/incidents.json") as Promise<{ incidents: IncidentLite[] }>,
    buildAtlas(),
  ]);
  const photoCount = atlas.pool.length;

  const dpr = Math.min(window.devicePixelRatio, 2);
  const app = new Application();
  await app.init({
    backgroundAlpha: 0,
    width: Math.max(host.clientWidth, 1),
    height: Math.max(host.clientHeight, 1),
    resolution: dpr,
    autoDensity: true,
    // MSAA only pays for itself on true-1x screens (crisp map strokes); any
    // dpi scaling already softens edges, and full-screen MSAA is real GPU
    // cost on the integrated chips of small laptops and phones
    antialias: dpr <= 1,
    // dual-GPU laptops default the canvas to the integrated GPU; ask for the
    // discrete one, or morph frames stutter on otherwise-capable machines
    powerPreference: "high-performance",
  });
  host.appendChild(app.canvas);

  // Pixi's resizeTo only hears window.resize; the host can change size without
  // one (scrollbar appearing, mobile URL bar, dock/undock), which leaves the
  // glyph layouts sampled for a stale canvas. Observe the host itself, and
  // debounce: every renderer resize reallocates the canvas and resamples all
  // layouts, so doing it per-event during a resize gesture or URL-bar
  // animation stalls scrolling.
  let resizeTimer = 0;
  const applyHostSize = () => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (w < 1 || h < 1) return;
    if (Math.abs(app.screen.width - w) < 1 && Math.abs(app.screen.height - h) < 1) return;
    app.renderer.resize(w, h); // fires the renderer "resize" event -> rebuild()
  };
  const hostObserver = new ResizeObserver(() => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(applyHostSize, 150);
  });
  hostObserver.observe(host);

  // ---- scene graph -----------------------------------------------------------
  const mapLayer = new Graphics();
  app.stage.addChild(mapLayer);
  // the red national border lives on its own layer so it can pulse; a brighter
  // copy on pulseLayer expands out from the country's centre for the settle-pulse
  const nationalLayer = new Graphics();
  app.stage.addChild(nationalLayer);
  const pulseLayer = new Graphics();
  app.stage.addChild(pulseLayer);
  let natCx = 0;
  let natCy = 0;
  let pulseStart: number | null = null;
  let wasSettled = false;

  const emberField = new ParticleContainer({
    dynamicProperties: { position: false, scale: false, rotation: false, color: true },
  });
  app.stage.addChild(emberField);

  const tileWrap = new Container();
  const tileField = new ParticleContainer({
    dynamicProperties: { position: true, scale: true, rotation: true, color: true },
  });
  tileWrap.addChild(tileField);
  app.stage.addChild(tileWrap);

  // resolution 1: the blur pass renders at 1x regardless of DPR - invisible
  // for a blur, and it quarters the heaviest per-frame GPU cost of a morph
  const blur = new BlurFilter({ strength: 0, resolution: 1 });
  blur.enabled = false;
  tileWrap.filters = [blur];

  // Clip mask: when a number (or the final silhouette) is settled, edge tiles
  // are cut precisely at the glyph / national border, so the shape reads crisp
  // and nothing overflows the country. One reusable canvas-backed texture;
  // disabled while tiles are in flight.
  const maskCanvas = document.createElement("canvas");
  const maskCtx = maskCanvas.getContext("2d")!;
  const maskSprite = new Sprite(Texture.from(maskCanvas));
  maskSprite.renderable = false;
  app.stage.addChild(maskSprite);
  let maskKey: string | null = null;

  const tiles: Particle[] = [];
  const dirX = new Float32Array(MAX_TILES);
  const dirY = new Float32Array(MAX_TILES);
  const frac = new Float32Array(MAX_TILES);
  for (let i = 0; i < MAX_TILES; i++) {
    const a = (hash(i) / 0xffffffff) * Math.PI * 2;
    dirX[i] = Math.cos(a);
    dirY[i] = Math.sin(a);
    frac[i] = hash(i * 31 + 7) / 0xffffffff;
    const p = new Particle({
      texture: atlas.frames[atlas.emberCount],
      x: 0,
      y: 0,
      scaleX: 0.3,
      scaleY: 0.3,
      alpha: 0,
      anchorX: 0.5,
      anchorY: 0.5,
    });
    tiles.push(p);
    tileField.addParticle(p);
  }

  const fatal = incidents.filter((i) => i.fatalities > 0);
  const emberSprites: Particle[] = fatal.map((_, k) => {
    const p = new Particle({
      texture: atlas.frames[hash(k) % atlas.emberCount],
      x: 0,
      y: 0,
      scaleX: 0.22,
      scaleY: 0.22,
      alpha: 0,
      anchorX: 0.5,
      anchorY: 0.5,
    });
    emberField.addParticle(p);
    return p;
  });
  const emberAlpha = new Float32Array(fatal.length);

  // ---- projection + layouts (rebuilt on resize) --------------------------------
  let project: ProjectFn;
  const layoutCache = new Map<string, DayMosaic>();
  let W = 0;
  let H = 0;
  // the tile field is a pure function of (progress, layouts): when neither
  // changed since the last frame, the whole loop and buffer upload are no-ops
  let layoutsDirty = true;
  let lastProgress = -1;

  function ringsOf(fc: typeof national): [number, number][][] {
    const rings: [number, number][][] = [];
    for (const f of fc.features) {
      const geom = f.geometry as { type: string; coordinates: number[][][] | number[][][][] };
      const polys =
        geom.type === "Polygon"
          ? [geom.coordinates as number[][][]]
          : (geom.coordinates as number[][][][]);
      for (const poly of polys)
        for (const ring of poly)
          rings.push(ring.map(([lng, lat]) => project(lng, lat)) as [number, number][]);
    }
    return rings;
  }

  function rebuild(): void {
    W = app.screen.width;
    H = app.screen.height;
    const proj = fitProjection(W, H, Math.min(W, H) * 0.08);
    project = makeProject(proj);
    layoutCache.clear();
    // the DOM date caption anchors to the same glyph metrics as the tile field
    host.parentElement?.style.setProperty("--mask-px", `${maskFontPx(W, H)}px`);
    // ParticleContainers report no bounds from particle positions; without an
    // explicit boundsArea the BlurFilter renders a zero-sized region and the
    // whole field vanishes while morphing (verified live).
    tileWrap.boundsArea = new Rectangle(0, 0, W, H);

    fatal.forEach((inc, k) => {
      const [x, y] = project(inc.lng, inc.lat);
      emberSprites[k].x = x;
      emberSprites[k].y = y;
    });

    mapLayer.clear();
    for (const ring of ringsOf(divisions)) {
      mapLayer.poly(ring.flat()).stroke({ width: 1, color: 0x6e6a63, alpha: 0.07 });
    }
    // the outer border of the country in deep red, so the map stands apart;
    // pulseLayer carries a brighter copy that expands once when the nation settles
    nationalLayer.clear();
    pulseLayer.clear();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const ring of ringsOf(national)) {
      nationalLayer.poly(ring.flat()).stroke({ width: 2.6, color: 0xc81e1e, alpha: 1 });
      pulseLayer.poly(ring.flat()).stroke({ width: 3.6, color: 0xe04b4b, alpha: 1 });
      for (const [x, y] of ring) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
    nationalLayer.alpha = NAT_BASE_ALPHA;
    natCx = (minX + maxX) / 2;
    natCy = (minY + maxY) / 2;
    // scale the pulse copy about the country's centre
    pulseLayer.pivot.set(natCx, natCy);
    pulseLayer.position.set(natCx, natCy);
    pulseLayer.scale.set(1);
    pulseLayer.alpha = 0;
    pulseStart = null;
    wasSettled = false;

    maskCanvas.width = W;
    maskCanvas.height = H;
    maskKey = null; // force a mask redraw at the new size
    layoutsDirty = true; // tile positions must be re-applied at the new size
  }

  /** redraw + activate the clip mask for a settled state; null disables it */
  function setMask(key: string | null, day: number | null): void {
    if (key === maskKey) return;
    maskKey = key;
    if (!key) {
      tileWrap.mask = null;
      return;
    }
    maskCtx.clearRect(0, 0, W, H);
    if (key === "sil") drawRingsInto(maskCtx, ringsOf(national));
    else if (day != null) drawNumberInto(maskCtx, W, H, String(day));
    maskSprite.texture.source.update();
    tileWrap.mask = maskSprite;
  }

  /** per-day photo shuffle, re-seeded each visit: cells walk a random
   *  permutation of the WHOLE pool, so a face only repeats after every other
   *  photo has been used once - the bigger the pool, the rarer the repeats */
  function withTextures(layout: MosaicLayout, seed: number): DayMosaic {
    const perm: number[] = Array.from({ length: photoCount }, (_, i) => i);
    for (let i = perm.length - 1; i > 0; i--) {
      const j = hash((seed + SESSION_SEED) * 131 + i) % (i + 1);
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    const tex = new Uint16Array(layout.count);
    for (let c = 0; c < layout.count; c++) {
      tex[c] = atlas.emberCount + perm[c % photoCount];
    }
    return { ...layout, tex };
  }

  function mosaicFor(day: number): DayMosaic {
    const key = `m${day}-${W}x${H}`;
    let l = layoutCache.get(key);
    if (!l) {
      l = withTextures(sampleMosaicNumber(String(day), W, H), day);
      if (l.count > MAX_TILES) l = { ...l, count: MAX_TILES };
      layoutCache.set(key, l);
    }
    return l;
  }
  function silMosaic(): DayMosaic {
    const key = `sil-${W}x${H}`;
    let l = layoutCache.get(key);
    if (!l) {
      l = withTextures(sampleMosaicSilhouette(ringsOf(national), W, H), 77);
      if (l.count > MAX_TILES) l = { ...l, count: MAX_TILES };
      layoutCache.set(key, l);
    }
    return l;
  }

  rebuild();
  const onResize = () => rebuild();
  app.renderer.on("resize", onResize);

  const prevDayOf = (d: number): number | null => {
    const i = STORY_DAYS.indexOf(d);
    return i > 0 ? STORY_DAYS[i - 1] : null;
  };

  // ---- per-frame ----------------------------------------------------------------
  function applyFrame(f: Frame): void {
    // one-shot pulse of the national border the moment the faces settle into the
    // nation silhouette. Rising-edge triggered; re-arms if the reader scrolls
    // back out of the climax and returns. Always ticks (even in hero) so a
    // pulse in flight finishes cleanly.
    const settled = f.phase === "climax" && clamp(f.morphT) >= 0.985;
    if (settled && !wasSettled) pulseStart = performance.now();
    wasSettled = settled;
    if (pulseStart != null) {
      const t = (performance.now() - pulseStart) / PULSE_MS;
      if (t >= 1) {
        pulseStart = null;
        pulseLayer.alpha = 0;
        pulseLayer.scale.set(1);
        nationalLayer.alpha = NAT_BASE_ALPHA;
      } else {
        const e = easeOut(t);
        pulseLayer.scale.set(reducedMotion ? 1 : 1 + 0.08 * e);
        pulseLayer.alpha = (1 - t) * 0.85;
        nationalLayer.alpha = NAT_BASE_ALPHA + (1 - NAT_BASE_ALPHA) * Math.sin(Math.PI * t);
      }
    }

    // embers accumulate with the story; pulse while their day settles.
    // Once every ember has reached its target, skip the buffer upload.
    const eDay = f.displayDay ?? 0;
    let emberMoving = false;
    for (let k = 0; k < fatal.length; k++) {
      const d = fatal[k].dayNumber;
      let target = 0;
      if (f.phase !== "hero" && d <= eDay) {
        target = d === eDay ? 0.32 + 0.4 * (1 - f.morphT) : 0.3;
      }
      const delta = (target - emberAlpha[k]) * 0.12;
      if (Math.abs(delta) > 0.0004) {
        emberAlpha[k] += delta;
        emberSprites[k].alpha = emberAlpha[k];
        emberMoving = true;
      }
    }
    if (emberMoving) emberField.update();

    // scroll is idle and layouts unchanged: the tile field is already exact
    if (f.progress === lastProgress && !layoutsDirty) return;
    lastProgress = f.progress;
    layoutsDirty = false;

    if (f.phase === "hero") {
      for (let i = 0; i < MAX_TILES; i++) tiles[i].alpha = 0;
      tileField.update();
      blur.enabled = false;
      return;
    }

    let from: DayMosaic | null = null;
    let to: DayMosaic;
    let lullDisp = -1;
    let cameFromLull = false;

    if (f.segId === "lull") {
      to = mosaicFor(21);
      from = to;
      // the record loses its shape fast, then keeps drifting apart ever so
      // slowly for the rest of the silenced week (never a frozen frame), and
      // lands exactly at full dispersal so day 29 picks the cloud up seamlessly
      const spread = easeInOut(clamp(f.segLocal / 0.3));
      lullDisp = spread * (0.82 + 0.18 * easeInOut(clamp((f.segLocal - 0.3) / 0.7)));
    } else if (f.phase === "climax") {
      from = mosaicFor(36);
      to = silMosaic();
    } else if (f.displayDay != null) {
      to = mosaicFor(f.displayDay);
      const prev = prevDayOf(f.displayDay);
      from = prev ? mosaicFor(prev) : null;
      cameFromLull = f.segId === "day-29";
    } else {
      return;
    }

    const m = clamp(f.morphT);
    const morphing = m > 0 && m < 1 && lullDisp < 0;
    blur.enabled = !reducedMotion && morphing;
    if (blur.enabled) blur.strength = 4 * Math.sin(m * Math.PI);

    // clip only when the shape is standing still; in-flight tiles fly free
    if (lullDisp > 0.01) setMask(null, null);
    else if (m >= 0.985 && f.phase === "climax") setMask("sil", null);
    else if (m >= 0.985 && f.displayDay != null) setMask(`d${f.displayDay}`, f.displayDay);
    else setMask(null, null);

    const fromCount = from?.count ?? 0;
    const toCount = to.count;
    const maxCount = Math.max(fromCount, toCount);
    const fromCell = from?.cellPx ?? to.cellPx;
    const scatterAmp = fromCell * 3.0;
    const flyR = Math.min(W, H) * 0.55;

    for (let i = 0; i < MAX_TILES; i++) {
      const p = tiles[i];
      if (i >= maxCount) {
        p.alpha = 0;
        continue;
      }
      const hasTo = i < toCount;
      const hasFrom = from != null && i < fromCount;
      const tx = hasTo ? to.points[i * 2] : 0;
      const ty = hasTo ? to.points[i * 2 + 1] : 0;

      // held dispersal: the record loses its shape through the silenced week
      if (lullDisp >= 0) {
        p.texture = atlas.frames[to.tex[i]];
        p.x = tx + dirX[i] * lullDisp * scatterAmp;
        p.y = ty + dirY[i] * lullDisp * scatterAmp;
        p.alpha = 1 - 0.55 * lullDisp;
        p.rotation = 0;
        p.scaleX = p.scaleY = to.tileScale;
        continue;
      }

      if (reducedMotion) {
        if (hasTo) {
          p.texture = atlas.frames[to.tex[i]];
          p.x = tx;
          p.y = ty;
          p.alpha = m;
          p.scaleX = p.scaleY = to.tileScale;
        } else p.alpha = 0;
        continue;
      }

      // where this tile rests before the transition, and where its cloud is
      let fx = 0;
      let fy = 0;
      if (hasFrom) {
        fx = from!.points[i * 2];
        fy = from!.points[i * 2 + 1];
        if (cameFromLull) {
          fx += dirX[i] * from!.cellPx * 3.0;
          fy += dirY[i] * from!.cellPx * 3.0;
        }
      }
      // after the lull the cloud is ALREADY dispersed and dimmed: no second
      // scatter, no brightness pop - the whole morph is one continuous gather
      // that starts from the exact state the silenced week left behind
      const scatX = hasFrom
        ? cameFromLull
          ? fx
          : fx + dirX[i] * scatterAmp
        : tx + dirX[i] * flyR * (0.8 + 0.5 * frac[i]);
      const scatY = hasFrom
        ? cameFromLull
          ? fy
          : fy + dirY[i] * scatterAmp
        : ty + dirY[i] * flyR * (0.8 + 0.5 * frac[i]);
      const scatterEnd = cameFromLull ? 0 : SCATTER_END;
      const restAlpha = cameFromLull ? 0.45 : 0.4; // the lull cloud rests at 0.45

      if (m < scatterEnd) {
        // disintegrate: the standing date loosens into a cloud
        const s = easeInOut(m / SCATTER_END);
        p.texture = atlas.frames[hasFrom ? from!.tex[i] : to.tex[i]];
        if (hasFrom) {
          p.x = fx + (scatX - fx) * s;
          p.y = fy + (scatY - fy) * s;
          p.alpha = 1 - 0.6 * s;
          p.rotation = (hash(i) % 2 ? 1 : -1) * 0.07 * s;
          p.scaleX = p.scaleY = from!.tileScale * (1 - 0.1 * s);
        } else {
          p.alpha = 0; // incoming tiles wait for the reform phase
        }
      } else {
        // reform: the cloud gathers into the next date
        const s = (m - scatterEnd) / (1 - scatterEnd);
        if (hasTo) {
          const stag = frac[i] * 0.3;
          const tl = easeOut(clamp((s - stag) / (1 - stag)));
          // each tile keeps its old face until it starts flying, so the photo
          // swaps are staggered instead of one full-field flash
          p.texture = atlas.frames[hasFrom && tl <= 0 ? from!.tex[i] : to.tex[i]];
          p.x = scatX + (tx - scatX) * tl;
          p.y = scatY + (ty - scatY) * tl;
          p.alpha = hasFrom ? restAlpha + (1 - restAlpha) * tl : Math.min(1, tl * 1.5);
          // out of the lull, tiles rest untwisted: pick up a little tumble
          // mid-flight and settle flat, instead of starting mid-twist
          p.rotation =
            (hash(i) % 2 ? 1 : -1) * 0.07 * (cameFromLull ? Math.sin(Math.PI * tl) : 1 - tl);
          p.scaleX = p.scaleY = cameFromLull
            ? from!.tileScale + (to.tileScale - from!.tileScale) * tl
            : to.tileScale * (0.9 + 0.1 * tl);
        } else {
          // this tile has no seat in the next date: it drifts away and fades
          const e = easeOut(s);
          p.texture = atlas.frames[from!.tex[i]];
          p.x = scatX + dirX[i] * scatterAmp * e;
          p.y = scatY + dirY[i] * scatterAmp * e;
          p.alpha = restAlpha * (1 - e);
        }
      }
    }
    tileField.update();
  }

  const unsub = onFrame(applyFrame);

  return {
    destroy() {
      unsub();
      hostObserver.disconnect();
      window.clearTimeout(resizeTimer);
      app.renderer.off("resize", onResize);
      app.destroy(true, { children: true, texture: true });
    },
  };
}
