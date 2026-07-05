/**
 * Hero-as-loader (plan 2.1 #5): while the reader absorbs the opening card, decode
 * the photo pool and the mask font so the first scroll is already smooth.
 */
import imagesJson from "../data/images.json";

interface PoolImage {
  file: string;
  consent: string;
}

export async function preloadAssets(): Promise<void> {
  const pool = (imagesJson as unknown as { pool: PoolImage[] }).pool;

  // a font that fails to load must never block entry; the boot loader relies on
  // this resolving so it can hand off cleanly (with a safety timeout as backstop)
  const fontJobs = [
    document.fonts.load('400 200px "Archivo Black"').catch(() => undefined),
    document.fonts.load('500 40px "Newsreader"').catch(() => undefined),
    document.fonts.load('400 16px "Geist Sans"').catch(() => undefined),
  ];

  const imageJobs = pool.map((p) => {
    const img = new Image();
    img.src = `/${p.file}`;
    return img
      .decode()
      .catch(() => undefined); // a missing file falls back to embers; never block entry
  });

  await Promise.all([...fontJobs, ...imageJobs]);
}
