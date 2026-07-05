/**
 * T4: single-page texture atlas (plan 9.3). 64px cells on a page sized to the
 * pool: 1024px (256 slots) normally, growing to 2048px (1024 slots) when
 * enough photos are dropped into public/images/. ~8 procedural ember variants
 * + duotoned faces. ParticleContainer batching requires the single base texture.
 */
import { Texture, Rectangle } from "pixi.js";
import { resolvePool, type PoolEntry } from "../data/pool";

export type { PoolEntry };

export const TILE = 64;
export const EMBER_VARIANTS = 8;

export interface Atlas {
  /** frames[0..EMBER_VARIANTS-1] = embers; then one frame per pool entry, in pool order */
  frames: Texture[];
  pool: PoolEntry[];
  emberCount: number;
}

function makeCellRect(perRow: number) {
  return (slot: number): [number, number] => [
    (slot % perRow) * TILE,
    Math.floor(slot / perRow) * TILE,
  ];
}

function drawEmber(g: CanvasRenderingContext2D, x: number, y: number, variant: number): void {
  const cx = x + TILE / 2;
  const cy = y + TILE / 2;
  const r = TILE * (0.38 + (variant % 4) * 0.04);
  const hue = 32 + (variant % 5) * 2; // ember amber, slight variation
  // bright solid core + short falloff: reads as a lit point, not a fuzzy blur
  const grad = g.createRadialGradient(cx, cy, 1, cx, cy, r);
  grad.addColorStop(0, `hsla(${hue}, 82%, ${72 + (variant % 3) * 4}%, 1)`);
  grad.addColorStop(0.35, `hsla(${hue}, 76%, ${58 + (variant % 3) * 4}%, 0.92)`);
  grad.addColorStop(0.7, `hsla(${hue}, 70%, 46%, 0.35)`);
  grad.addColorStop(1, `hsla(${hue}, 70%, 40%, 0)`);
  g.fillStyle = grad;
  g.fillRect(x, y, TILE, TILE);
}

async function loadImage(src: string): Promise<HTMLImageElement | null> {
  const img = new Image();
  img.src = src;
  try {
    await img.decode();
    return img;
  } catch {
    return null; // missing file -> ember fallback, never a stock face
  }
}

export async function buildAtlas(): Promise<Atlas> {
  let pool = (await resolvePool()).filter((p) => p.consent !== "withheld");

  // page sized to fit: 16x16 cells normally, 32x32 once the pool outgrows it
  const page = EMBER_VARIANTS + pool.length <= 256 ? 1024 : 2048;
  const perRow = page / TILE;
  const maxSlots = perRow * perRow;
  if (EMBER_VARIANTS + pool.length > maxSlots) {
    console.warn(`[atlas] pool truncated to ${maxSlots - EMBER_VARIANTS} photos`);
    pool = pool.slice(0, maxSlots - EMBER_VARIANTS);
  }
  const cellRect = makeCellRect(perRow);

  const canvas = document.createElement("canvas");
  canvas.width = page;
  canvas.height = page;
  const g = canvas.getContext("2d")!;

  for (let v = 0; v < EMBER_VARIANTS; v++) {
    const [x, y] = cellRect(v);
    drawEmber(g, x, y, v);
  }

  const images = await Promise.all(pool.map((p) => loadImage(`/${p.file}`)));
  // iOS Safari silently ignores CanvasRenderingContext2D.filter, which used to
  // leak full-colour photos into the atlas; desaturate the pixels directly so
  // the duotone is identical on every browser.
  const tmp = document.createElement("canvas");
  tmp.width = TILE;
  tmp.height = TILE;
  const tg = tmp.getContext("2d", { willReadFrequently: true })!;
  images.forEach((img, i) => {
    const slot = EMBER_VARIANTS + i;
    const [x, y] = cellRect(slot);
    if (!img) {
      drawEmber(g, x, y, i % EMBER_VARIANTS); // fallback
      return;
    }
    // center-crop to square, duotone toward bone: grayscale + soft warm wash
    const s = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - s) / 2;
    const sy = (img.naturalHeight - s) / 2;
    tg.clearRect(0, 0, TILE, TILE);
    tg.drawImage(img, sx, sy, s, s, 0, 0, TILE, TILE);
    const data = tg.getImageData(0, 0, TILE, TILE);
    const px = data.data;
    for (let k = 0; k < px.length; k += 4) {
      // Rec. 601 luma with the old brightness(1.02) contrast(0.96) folded in
      let v = 0.299 * px[k] + 0.587 * px[k + 1] + 0.114 * px[k + 2];
      v = (v - 128) * 0.96 + 128;
      v = Math.min(255, Math.max(0, v * 1.02));
      px[k] = px[k + 1] = px[k + 2] = v;
    }
    tg.putImageData(data, 0, 0);
    g.save();
    g.drawImage(tmp, x, y);
    g.globalCompositeOperation = "overlay";
    g.fillStyle = "rgba(233, 200, 160, 0.28)"; // warm bone wash
    g.fillRect(x, y, TILE, TILE);
    g.globalCompositeOperation = "source-over";
    g.restore();
  });

  const base = Texture.from(canvas);
  const frames: Texture[] = [];
  for (let i = 0; i < EMBER_VARIANTS + pool.length; i++) {
    const [x, y] = cellRect(i);
    frames.push(new Texture({ source: base.source, frame: new Rectangle(x, y, TILE, TILE) }));
  }
  return { frames, pool, emberCount: EMBER_VARIANTS };
}
