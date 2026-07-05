/**
 * Hero-as-loader (plan 2.1 #5): while the reader absorbs the opening card, decode
 * the photo pool and the mask font so the first scroll is already smooth.
 * Entry is gated on the fonts + the first GATE photos only; a large drop-in
 * pool (49.png, 50.png, ...) keeps decoding in the background and must never
 * hold the boot loader hostage.
 */
import { resolvePool } from "../data/pool";

const GATE = 64;

export async function preloadAssets(): Promise<void> {
  // a font that fails to load must never block entry; the boot loader relies on
  // this resolving so it can hand off cleanly (with a safety timeout as backstop)
  const fontJobs = [
    document.fonts.load('400 200px "Archivo Black"').catch(() => undefined),
    document.fonts.load('500 40px "Newsreader"').catch(() => undefined),
    document.fonts.load('400 16px "Geist Sans"').catch(() => undefined),
  ];

  const pool = await resolvePool();
  const decode = (file: string) => {
    const img = new Image();
    img.src = `/${file}`;
    return img.decode().catch(() => undefined); // a missing file falls back to embers
  };
  const gateJobs = pool.slice(0, GATE).map((p) => decode(p.file));
  pool.slice(GATE).forEach((p) => void decode(p.file)); // warm the rest quietly

  await Promise.all([...fontJobs, ...gateJobs]);
}
