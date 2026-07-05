/**
 * The martyr photo pool = the 48 curated entries in images.json (which carry
 * names and consent) PLUS any photo simply dropped into public/images/ as
 * 49.png, 50.png, 51.png ... with no config edit needed. At boot we probe for
 * those numbered files in small parallel batches and stop at the first batch
 * where none exist, so adding photos is: name the file, refresh the page.
 * Small gaps inside a batch are tolerated (e.g. 52.png missing while 53.png
 * exists); a run of 12+ missing numbers ends the search.
 */
import imagesJson from "./images.json";

export interface PoolEntry {
  file: string;
  name: string | null;
  date: string | null;
  consent: "granted" | "unknown" | "withheld";
  role?: "unknown";
}

const PROBE_START = 49; // first drop-in number to look for
const PROBE_CAP = 1016; // hard ceiling: the largest pool the atlas can hold
const BATCH = 12; // probes fired at once; also the give-up gap size

const listed = (imagesJson as unknown as { pool: PoolEntry[] }).pool;

function probe(url: string): Promise<boolean> {
  const img = new Image();
  img.src = url;
  // decode() rejects on 404s AND on hosts that answer HTML for missing files
  return img.decode().then(
    () => true,
    () => false,
  );
}

let resolved: Promise<PoolEntry[]> | null = null;

/** the full pool, discovered once and shared by preload + atlas */
export function resolvePool(): Promise<PoolEntry[]> {
  if (!resolved) {
    resolved = (async () => {
      const extras: PoolEntry[] = [];
      for (let n = PROBE_START; n <= PROBE_CAP; n += BATCH) {
        const nums = Array.from({ length: BATCH }, (_, i) => n + i);
        const hits = await Promise.all(nums.map((k) => probe(`/images/${k}.png`)));
        hits.forEach((ok, i) => {
          if (ok) {
            extras.push({ file: `images/${nums[i]}.png`, name: null, date: null, consent: "granted" });
          }
        });
        if (!hits.some(Boolean)) break; // a whole batch missing = end of the run
      }
      console.info(
        `[pool] ${listed.length} listed + ${extras.length} drop-in photos = ${listed.length + extras.length}`,
      );
      return [...listed, ...extras];
    })();
  }
  return resolved;
}
