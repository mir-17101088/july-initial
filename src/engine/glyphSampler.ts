/**
 * T5: glyph sampling (plan 9.4). Renders each digit SLOT separately to an
 * offscreen canvas and returns K slot-tagged points inside the glyph, plus a
 * tile scale that shrinks as the toll grows (the number fills with the dead).
 * Also samples the projected country silhouette for the climax pour.
 */
export interface Layout {
  /** interleaved x,y in stage pixels */
  points: Float32Array;
  /** per point: 0 = tens slot, 1 = ones slot (silhouette: all 0) */
  slots: Uint8Array;
  /** sprite scale factor relative to the 64px atlas tile */
  tileScale: number;
  /** the digit characters, e.g. ["1","9"] (silhouette: null) */
  chars: [string, string] | null;
}

const SAMPLE_STEP = 3;

/**
 * Single source of truth for the numeral size: the Pixi tile glyph, the clip
 * mask, and the DOM day-card anchor all share it. Constrained by BOTH axes so
 * the two-digit date fills the stage on wide screens and stays large on phones.
 */
export function maskFontPx(w: number, h: number): number {
  return Math.min(w * 0.56, h * 0.48);
}
/** Vertical center of the numeral, as a fraction of stage height. */
export const MASK_CENTER_Y = 0.44;

function collectAlpha(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
): { xs: number[]; ys: number[] } {
  const data = g.getImageData(0, 0, w, h).data;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let y = 0; y < h; y += SAMPLE_STEP) {
    for (let x = 0; x < w; x += SAMPLE_STEP) {
      if (data[(y * w + x) * 4 + 3] > 128) {
        xs.push(x);
        ys.push(y);
      }
    }
  }
  return { xs, ys };
}

/**
 * Pick n well-spread candidates. Stride-picking row-major candidates aliases
 * into diagonal stripes (verified live), so: deterministic hash-shuffle for
 * uniform coverage, then re-sort the chosen set row-major so tile index ->
 * position stays stable frame to frame and day to day.
 */
function pick(
  xs: number[],
  ys: number[],
  n: number,
  out: (x: number, y: number, outIdx: number) => void,
): void {
  const len = xs.length;
  if (len === 0) return;
  const order: number[] = new Array(len);
  for (let i = 0; i < len; i++) order[i] = i;
  order.sort((a, b) => ((a * 2654435761) >>> 13) % 9973 - ((b * 2654435761) >>> 13) % 9973);
  const chosen = order.slice(0, Math.min(n, len));
  chosen.sort((a, b) => ys[a] - ys[b] || xs[a] - xs[b]);
  for (let j = 0; j < n; j++) {
    const ci = chosen[j % chosen.length];
    out(xs[ci], ys[ci], j);
  }
}

export function sampleNumber(dayText: string, w: number, h: number, count: number): Layout {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;

  const chars = dayText.split("") as unknown as [string, string];
  const fontSize = maskFontPx(w, h);
  g.font = `400 ${fontSize}px "Archivo Black", sans-serif`;
  g.textBaseline = "middle";
  const widths = chars.map((c) => g.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0);
  let cursor = (w - total) / 2;
  const slotCandidates: { xs: number[]; ys: number[] }[] = [];

  for (let s = 0; s < chars.length; s++) {
    g.clearRect(0, 0, w, h);
    g.font = `400 ${fontSize}px "Archivo Black", sans-serif`;
    g.textBaseline = "middle";
    g.fillStyle = "#fff";
    g.fillText(chars[s], cursor, h * MASK_CENTER_Y);
    cursor += widths[s];
    slotCandidates.push(collectAlpha(g, w, h));
  }

  const totalCandidates = slotCandidates.reduce((a, c) => a + c.xs.length, 0);
  const glyphArea = totalCandidates * SAMPLE_STEP * SAMPLE_STEP;
  const tilePx = Math.max(8, Math.min(54, Math.sqrt(glyphArea / Math.max(count, 1)) * 1.12));

  const points = new Float32Array(count * 2);
  const slots = new Uint8Array(count);
  // distribute count proportional to slot area
  const n0 = Math.max(1, Math.round((count * slotCandidates[0].xs.length) / Math.max(totalCandidates, 1)));
  const perSlot = [Math.min(n0, count - 1), 0];
  perSlot[1] = count - perSlot[0];

  let outIdx = 0;
  slotCandidates.forEach((cand, s) => {
    // deterministic jitter so grid sampling doesn't read as a lattice
    pick(cand.xs, cand.ys, perSlot[s], (x, y) => {
      const j = outIdx * 2;
      points[j] = x + ((outIdx * 7919) % 5) - 2;
      points[j + 1] = y + ((outIdx * 104729) % 5) - 2;
      slots[outIdx] = s;
      outIdx++;
    });
  });

  return { points, slots, tileScale: tilePx / 64, chars };
}

/**
 * MOSAIC MODE (user round 3): the number is a SOLID wall of photos. The glyph
 * is sampled as a packed square grid; every cell whose center is inside the
 * glyph gets a photo tile, edge to edge. Count is visual (fills the shape),
 * not data-driven; the death count lives in the counter card.
 */
export interface MosaicLayout {
  points: Float32Array; // cell centers, interleaved x,y
  count: number;
  cellPx: number;
  tileScale: number; // cellPx / 64 atlas tile
}

/**
 * Shared glyph painters: the SAME code draws the sampling canvas and the
 * runtime clip mask, so cells and clipping can never disagree.
 */
export function drawNumberInto(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  text: string,
): void {
  const fontSize = maskFontPx(w, h);
  g.font = `400 ${fontSize}px "Archivo Black", sans-serif`;
  g.textBaseline = "middle";
  g.textAlign = "center";
  g.fillStyle = "#fff";
  g.fillText(text, w / 2, h * MASK_CENTER_Y);
}

export function drawRingsInto(
  g: CanvasRenderingContext2D,
  rings: [number, number][][],
): void {
  g.fillStyle = "#fff";
  g.beginPath();
  for (const ring of rings) {
    ring.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
    g.closePath();
  }
  g.fill("evenodd");
}

/**
 * Coverage sampling: a cell joins the mosaic if ANY of five probe points is
 * inside the shape. Thin strokes (the bowls of 3 and 5) stay fully covered;
 * the runtime clip mask trims whatever overhangs, so inclusiveness costs
 * nothing in crispness.
 */
function gridSample(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  cellPx: number,
): { xs: number[]; ys: number[] } {
  const data = g.getImageData(0, 0, w, h).data;
  const xs: number[] = [];
  const ys: number[] = [];
  const half = cellPx / 2;
  const o = cellPx * 0.32;
  const probes: [number, number][] = [
    [0, 0],
    [-o, -o],
    [o, -o],
    [-o, o],
    [o, o],
  ];
  const hit = (x: number, y: number): boolean => {
    const px = Math.round(Math.min(w - 1, Math.max(0, x)));
    const py = Math.round(Math.min(h - 1, Math.max(0, y)));
    return data[(py * w + px) * 4 + 3] > 128;
  };
  for (let y = half; y < h; y += cellPx) {
    for (let x = half; x < w; x += cellPx) {
      if (probes.some(([dx, dy]) => hit(x + dx, y + dy))) {
        xs.push(x);
        ys.push(y);
      }
    }
  }
  return { xs, ys };
}

export function sampleMosaicNumber(dayText: string, w: number, h: number): MosaicLayout {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  drawNumberInto(g, w, h, dayText);

  const cellPx = Math.max(16, maskFontPx(w, h) * 0.088);
  const { xs, ys } = gridSample(g, w, h, cellPx);
  const points = new Float32Array(xs.length * 2);
  for (let i = 0; i < xs.length; i++) {
    points[i * 2] = xs[i];
    points[i * 2 + 1] = ys[i];
  }
  return { points, count: xs.length, cellPx, tileScale: cellPx / 64 };
}

export function sampleMosaicSilhouette(
  rings: [number, number][][],
  w: number,
  h: number,
): MosaicLayout {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  drawRingsInto(g, rings);

  const cellPx = Math.max(16, maskFontPx(w, h) * 0.08);
  const { xs, ys } = gridSample(g, w, h, cellPx);
  const points = new Float32Array(xs.length * 2);
  for (let i = 0; i < xs.length; i++) {
    points[i * 2] = xs[i];
    points[i * 2 + 1] = ys[i];
  }
  return { points, count: xs.length, cellPx, tileScale: cellPx / 64 };
}

export function sampleSilhouette(
  rings: [number, number][][],
  w: number,
  h: number,
  count: number,
): Layout {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.fillStyle = "#fff";
  g.beginPath();
  for (const ring of rings) {
    ring.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
    g.closePath();
  }
  g.fill("evenodd");

  const cand = collectAlpha(g, w, h);
  const area = cand.xs.length * SAMPLE_STEP * SAMPLE_STEP;
  const tilePx = Math.max(6, Math.min(40, Math.sqrt(area / Math.max(count, 1)) * 0.95));

  const points = new Float32Array(count * 2);
  const slots = new Uint8Array(count);
  pick(cand.xs, cand.ys, count, (x, y, j) => {
    points[j * 2] = x + ((j * 7919) % 5) - 2;
    points[j * 2 + 1] = y + ((j * 104729) % 5) - 2;
  });
  return { points, slots, tileScale: tilePx / 64, chars: null };
}
