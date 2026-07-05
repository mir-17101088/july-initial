/**
 * T4: single-page texture atlas (plan 9.3). One 1024px page, 64px cells:
 * ~8 procedural ember variants + up to 200 duotoned faces. ParticleContainer
 * batching requires the single base texture; asserted here.
 */
import { Texture, Rectangle } from "pixi.js";
import imagesJson from "../data/images.json";

export const TILE = 64;
const PAGE = 1024;
const PER_ROW = PAGE / TILE; // 16
const MAX_SLOTS = PER_ROW * PER_ROW; // 256
export const EMBER_VARIANTS = 8;

export interface PoolEntry {
  file: string;
  name: string | null;
  date: string | null;
  consent: "granted" | "unknown" | "withheld";
  role?: "unknown";
}

export interface Atlas {
  /** frames[0..EMBER_VARIANTS-1] = embers; then one frame per pool entry, in pool order */
  frames: Texture[];
  pool: PoolEntry[];
  emberCount: number;
}

function cellRect(slot: number): [number, number] {
  return [(slot % PER_ROW) * TILE, Math.floor(slot / PER_ROW) * TILE];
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
  const pool = (imagesJson as unknown as { pool: PoolEntry[] }).pool.filter(
    (p) => p.consent !== "withheld",
  );
  if (EMBER_VARIANTS + pool.length > MAX_SLOTS) {
    throw new Error(
      `[atlas] ${pool.length} photos + ${EMBER_VARIANTS} embers exceed the single-page cap of ${MAX_SLOTS}`,
    );
  }

  const canvas = document.createElement("canvas");
  canvas.width = PAGE;
  canvas.height = PAGE;
  const g = canvas.getContext("2d")!;

  for (let v = 0; v < EMBER_VARIANTS; v++) {
    const [x, y] = cellRect(v);
    drawEmber(g, x, y, v);
  }

  const images = await Promise.all(pool.map((p) => loadImage(`/${p.file}`)));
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
    g.save();
    g.filter = "grayscale(100%) brightness(1.02) contrast(0.96)";
    g.drawImage(img, sx, sy, s, s, x, y, TILE, TILE);
    g.filter = "none";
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
