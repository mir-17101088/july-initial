/**
 * T0 KILL TEST (throwaway, dev-only): can Pixi v8 morph 1,522 textured tiles
 * between arbitrary point clouds at target FPS, with the scoped blur pass active?
 *
 * Simulates the real workload:
 *  - single-page 1024x1024 atlas, 221 distinct 64px cells (like 13..200 photos + embers)
 *  - 1,522 sprites in a ParticleContainer (position/scale/color dynamic)
 *  - per-tile critically-damped spring toward retargeted point clouds every 700ms
 *  - BlurFilter on the parent container during the first 350ms of each morph
 *  - DPR capped at 2
 *
 * Results land in window.__KILLTEST and the HUD. Pass bar: >=50fps under 6x CPU throttle.
 */
import {
  Application,
  Container,
  Texture,
  Rectangle,
  BlurFilter,
  ParticleContainer,
  Particle,
} from "pixi.js";

const COUNT = Number(new URLSearchParams(location.search).get("n")) || 1522;
const TILE = 64;
const ATLAS_SIZE = 1024;
const CELLS = Math.floor(ATLAS_SIZE / TILE) ** 2; // 256 slots, use 221
const MORPH_MS = 700;
const BLUR_MS = 350;

function buildAtlasCanvas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = ATLAS_SIZE;
  c.height = ATLAS_SIZE;
  const g = c.getContext("2d")!;
  g.fillStyle = "#0a0a0b";
  g.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
  const perRow = ATLAS_SIZE / TILE;
  for (let i = 0; i < Math.min(221, CELLS); i++) {
    const cx = (i % perRow) * TILE;
    const cy = Math.floor(i / perRow) * TILE;
    // ember-ish radial glow with varied warmth; a few "photo-ish" busy cells
    if (i % 17 === 0) {
      // busy cell (simulates a photo's texture-detail cost)
      for (let j = 0; j < 40; j++) {
        g.fillStyle = `hsl(${20 + Math.random() * 30}, ${30 + Math.random() * 40}%, ${20 + Math.random() * 60}%)`;
        g.fillRect(cx + Math.random() * TILE, cy + Math.random() * TILE, 6, 6);
      }
    } else {
      const r = TILE * (0.25 + (i % 7) * 0.04);
      const grad = g.createRadialGradient(cx + 32, cy + 32, 2, cx + 32, cy + 32, r);
      grad.addColorStop(0, `hsla(${34 + (i % 9)}, 78%, ${55 + (i % 5) * 4}%, 0.95)`);
      grad.addColorStop(1, "hsla(34, 78%, 40%, 0)");
      g.fillStyle = grad;
      g.fillRect(cx, cy, TILE, TILE);
    }
  }
  return c;
}

function randomCloud(w: number, h: number): Float32Array {
  const pts = new Float32Array(COUNT * 2);
  // clustered like a glyph: sample within a centered band, not the full screen
  const bx = w * 0.5, by = h * 0.5, rw = w * 0.32, rh = h * 0.36;
  for (let i = 0; i < COUNT; i++) {
    pts[i * 2] = bx + (Math.random() * 2 - 1) * rw;
    pts[i * 2 + 1] = by + (Math.random() * 2 - 1) * rh;
  }
  return pts;
}

async function main() {
  const hud = document.getElementById("hud")!;
  const app = new Application();
  await app.init({
    background: "#0a0a0b",
    resizeTo: window,
    resolution: Math.min(window.devicePixelRatio, 2),
    autoDensity: true,
    antialias: false,
  });
  document.body.appendChild(app.canvas);

  const base = Texture.from(buildAtlasCanvas());
  const frames: Texture[] = [];
  const perRow = ATLAS_SIZE / TILE;
  for (let i = 0; i < 221; i++) {
    frames.push(
      new Texture({
        source: base.source,
        frame: new Rectangle((i % perRow) * TILE, Math.floor(i / perRow) * TILE, TILE, TILE),
      }),
    );
  }

  const wrap = new Container();
  const pc = new ParticleContainer({
    dynamicProperties: { position: true, scale: true, rotation: false, color: true },
  });
  wrap.addChild(pc);
  app.stage.addChild(wrap);

  const blur = new BlurFilter({ strength: 3 });
  blur.enabled = false;
  wrap.filters = [blur];

  const W = app.screen.width, H = app.screen.height;
  const xs = new Float32Array(COUNT), ys = new Float32Array(COUNT);
  const vxs = new Float32Array(COUNT), vys = new Float32Array(COUNT);
  let targets = randomCloud(W, H);
  const particles: Particle[] = [];
  for (let i = 0; i < COUNT; i++) {
    xs[i] = Math.random() * W;
    ys[i] = Math.random() * H;
    const p = new Particle({
      texture: frames[(i * 7919) % 221], // pseudo blue-noise via prime hash
      x: xs[i],
      y: ys[i],
      scaleX: 0.28,
      scaleY: 0.28,
      alpha: 0.95,
    });
    particles.push(p);
    pc.addParticle(p);
  }

  // spring constants (per-frame, dt-scaled)
  const K = 120, DAMP = 18;
  let lastMorph = performance.now();

  // FPS bookkeeping
  let frameCount = 0, windowStart = performance.now();
  const samples: number[] = [];
  const startedAt = performance.now();
  const RUN_SECONDS = 30;

  app.ticker.add(() => {
    const now = performance.now();
    const dt = Math.min(app.ticker.deltaMS, 50) / 1000;

    if (now - lastMorph > MORPH_MS) {
      targets = randomCloud(W, H);
      lastMorph = now;
    }
    blur.enabled = now - lastMorph < BLUR_MS;

    for (let i = 0; i < COUNT; i++) {
      const tx = targets[i * 2], ty = targets[i * 2 + 1];
      vxs[i] = (vxs[i] + (tx - xs[i]) * K * dt) * Math.max(0, 1 - DAMP * dt);
      vys[i] = (vys[i] + (ty - ys[i]) * K * dt) * Math.max(0, 1 - DAMP * dt);
      xs[i] += vxs[i] * dt;
      ys[i] += vys[i] * dt;
      const p = particles[i];
      p.x = xs[i];
      p.y = ys[i];
    }
    pc.update();

    frameCount++;
    if (now - windowStart >= 1000) {
      const fps = (frameCount * 1000) / (now - windowStart);
      samples.push(fps);
      frameCount = 0;
      windowStart = now;
      const elapsed = ((now - startedAt) / 1000).toFixed(0);
      const min = Math.min(...samples).toFixed(1);
      const avg = (samples.reduce((a, b) => a + b, 0) / samples.length).toFixed(1);
      hud.textContent = `KILL TEST  ${elapsed}s / ${RUN_SECONDS}s\nsprites: ${COUNT}  atlas cells: 221  blur: scoped\nfps now: ${fps.toFixed(1)}  avg: ${avg}  min: ${min}`;
      (window as unknown as Record<string, unknown>).__KILLTEST = {
        done: samples.length >= RUN_SECONDS,
        sprites: COUNT,
        samples: [...samples],
        avg: Number(avg),
        min: Number(min),
        dpr: Math.min(window.devicePixelRatio, 2),
      };
    }
  });
}

main().catch((e) => {
  document.getElementById("hud")!.textContent = `KILL TEST FAILED TO BOOT:\n${e?.stack ?? e}`;
  (window as unknown as Record<string, unknown>).__KILLTEST = { bootError: String(e) };
});
